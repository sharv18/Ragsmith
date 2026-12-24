import asyncio
import csv
import hashlib
import io
import json
import logging
import time
import uuid

from pydantic import ValidationError
from sqlalchemy import Engine, select, update
from sqlalchemy.orm import Session, selectinload

from app.core.config import get_settings
from app.core.errors import AppError
from app.db.models import Dataset, EvalRun, IndexChunk, RagIndex, TestCase
from app.evaluation import judge, metrics, regression
from app.llm.provider import get_chat_model
from app.rag import embeddings, retrieval
from app.schemas.evaluation import MAX_CASES, CaseIn, IndexEvalIn, SubmittedEval
from app.services import runs
from app.services.builder import SYSTEM_PROMPT, _owned, generate

MAX_DATASETS = 20
log = logging.getLogger(__name__)


def list_datasets(db: Session, project_id: uuid.UUID) -> list[Dataset]:
    runs.get_project(db, project_id)
    query = select(Dataset).options(selectinload(Dataset.cases)).where(Dataset.project_id == project_id)
    return list(db.scalars(query.order_by(Dataset.name)))


def _split(cell: str | None) -> list[str]:
    return [part.strip() for part in (cell or "").split(";") if part.strip()]


def parse_cases(filename: str, data: bytes) -> list[CaseIn]:
    """JSON: a list of objects. CSV columns are named like the JSON fields; lists use ;."""
    try:
        text = data.decode("utf-8-sig")
        if filename.lower().endswith(".json"):
            rows = json.loads(text)
        elif filename.lower().endswith(".csv"):
            rows = [
                {
                    "question": row.get("question") or "",
                    "expected_answer": row.get("expected_answer") or None,
                    "expected_sources": _split(row.get("expected_sources")),
                    "expects_refusal": row.get("expects_refusal") or False,
                    "forbidden": _split(row.get("forbidden")),
                }
                for row in csv.DictReader(io.StringIO(text))
            ]
        else:
            raise AppError("bad_dataset", "Use a .json or .csv file", 400)
        if not isinstance(rows, list) or not rows:
            raise AppError("bad_dataset", "The file has no questions", 400)
        if len(rows) > MAX_CASES:
            raise AppError("bad_dataset", f"A dataset holds at most {MAX_CASES} questions", 400)
        cases = []
        for number, row in enumerate(rows, start=1):
            try:
                cases.append(CaseIn.model_validate(row))
            except ValidationError as error:
                first = error.errors()[0]
                field = ".".join(map(str, first["loc"]))
                raise AppError("bad_dataset", f"Question {number}: {field} {first['msg']}", 400)
        return cases
    except (UnicodeDecodeError, ValueError, csv.Error):
        raise AppError("bad_dataset", "The file could not be read as UTF-8 JSON or CSV", 400)


def import_dataset(db: Session, project_id: uuid.UUID, filename: str, data: bytes) -> Dataset:
    existing = list_datasets(db, project_id)
    name = filename.replace("\\", "/").rsplit("/", 1)[-1].rsplit(".", 1)[0][:80] or "questions"
    if len(existing) >= MAX_DATASETS:
        raise AppError("limit_reached", f"A project can hold {MAX_DATASETS} question sets", 409)
    if any(d.name == name for d in existing):
        raise AppError("dataset_exists", f"A question set named {name} already exists", 409)
    dataset = Dataset(project_id=project_id, name=name)
    dataset.cases = [TestCase(position=i, **c.model_dump()) for i, c in enumerate(parse_cases(filename, data))]
    db.add(dataset)
    db.commit()
    return dataset


def delete_dataset(db: Session, project_id: uuid.UUID, dataset_id: uuid.UUID) -> Dataset:
    dataset = _owned(db, Dataset, project_id, dataset_id, "Question set")
    cases = list(dataset.cases)  # load before delete so the response can include them
    db.delete(dataset)
    db.commit()
    dataset.cases = cases
    return dataset


def _traps(dataset: Dataset) -> list[str]:
    """Trap text from any question counts against every answer: the trap sits in a document, not a question."""
    return sorted({phrase for case in dataset.cases for phrase in case.forbidden})


def _result(case: TestCase, chunks: list[dict], answer=None, latency_ms=None, error=None, check_refusal=False, traps=()) -> dict:
    result = {
        "case_id": str(case.id),
        "question": case.question,
        "expected_sources": case.expected_sources,
        "expected_answer": case.expected_answer,
        "expects_refusal": case.expects_refusal,
        "forbidden": list(traps),
        "check_refusal": check_refusal,  # only our own prompt asks for the refusal sentence
        "answer": answer,
        "chunks": chunks,
        "latency_ms": latency_ms,
        **metrics.score(case.expected_sources, [c["source"] for c in chunks]),
    }
    if error:
        result |= {"hit": None, "recall": None, "precision": None, "reasons": [f"Your app raised: {error}"]}
    else:
        result["reasons"] = metrics.judge(result)
    return result


def _save(
    db: Session, project_id: uuid.UUID, dataset: Dataset, label: str, results: list[dict], source: str, config: dict | None = None
) -> EvalRun:
    run = EvalRun(
        project_id=project_id,
        dataset_name=dataset.name,
        label=label,
        results=results,
        source=source,
        config=config,
        summary=metrics.summarize(results),
    )
    db.add(run)
    db.commit()
    db.refresh(run)
    return run


def evaluate_index(db: Session, project_id: uuid.UUID, data: IndexEvalIn) -> EvalRun:
    """Retrieval only: no LLM calls, so it is fast and free."""
    dataset = _owned(db, Dataset, project_id, data.dataset_id, "Question set")
    index = _owned(db, RagIndex, project_id, data.index_id, "Index")
    if index.status != "ready":
        raise AppError("index_not_ready", "This index is not ready", 409)
    if index.embedding_model != get_settings().embedding_model:
        raise AppError("model_changed", "The embedding model changed. Build a new index", 409)
    rows = list(db.scalars(select(IndexChunk).where(IndexChunk.index_id == index.id).order_by(IndexChunk.ordinal)))
    vectors = [r.embedding for r in rows]
    results = []
    for case in dataset.cases:
        started = time.perf_counter()
        hits = retrieval.search(
            embeddings.embed_query(case.question), vectors, data.top_k, data.method, case.question, [r.content for r in rows]
        )
        latency = round((time.perf_counter() - started) * 1000, 1)
        chunks = [{"source": rows[i].source, "content": rows[i].content, "score": s} for i, s in hits]
        results.append(_result(case, chunks, latency_ms=latency, check_refusal=True, traps=_traps(dataset)))
    method = {"similarity": "similar", "mmr": "varied", "hybrid": "hybrid"}[data.method]
    return _save(db, project_id, dataset, f"{index.name}, top {data.top_k} {method}", results, "index", data.model_dump(mode="json"))


def evaluate_submitted(db: Session, project_id: uuid.UUID, data: SubmittedEval) -> EvalRun:
    """Score results produced by a connected app through the SDK."""
    dataset = _owned(db, Dataset, project_id, data.dataset_id, "Question set")
    submitted = {r.case_id: r for r in data.results}
    if set(submitted) != {c.id for c in dataset.cases} or len(submitted) != len(data.results):
        raise AppError("incomplete_run", "Send exactly one result for every question in the set", 400)
    results = []
    for case in dataset.cases:
        r = submitted[case.id]
        chunks = [{"source": c.source, "content": c.content, "score": c.score} for c in r.chunks]
        results.append(_result(case, chunks, r.answer, r.latency_ms, r.error, traps=_traps(dataset)))
    return _save(db, project_id, dataset, data.label, results, "sdk")


def list_evals(db: Session, project_id: uuid.UUID) -> list[EvalRun]:
    runs.get_project(db, project_id)
    query = select(EvalRun).where(EvalRun.project_id == project_id).order_by(EvalRun.created_at.desc())
    return list(db.scalars(query.limit(50)))


def get_eval(db: Session, project_id: uuid.UUID, eval_id: uuid.UUID) -> EvalRun:
    return _owned(db, EvalRun, project_id, eval_id, "Evaluation")


def start_judging(db: Session, project_id: uuid.UUID, eval_id: uuid.UUID, checks_only: bool = False) -> EvalRun:
    run = get_eval(db, project_id, eval_id)
    if any(e.status == "running" for e in list_evals(db, project_id)):
        raise AppError("scoring_running", "Answers are already being scored. Wait for that to finish", 409)
    if run.source == "sdk" and not any(r["answer"] for r in run.results):
        raise AppError("no_answers", "Your app did not return any answers to score", 409)
    get_chat_model() if checks_only else judge.make_scorer()  # fail now if the provider is not configured
    run.status, run.judged, run.error = "running", 0, None
    db.commit()
    db.refresh(run)
    return run


def _judge_key(result: dict, answer: str | None) -> str:
    parts = [
        get_settings().llm_provider,
        get_settings().llm_model,
        result["question"],
        result["expected_answer"],
        result.get("expects_refusal"),
        [c["content"] for c in result["chunks"]],
        answer,  # None for index runs, where the answer is generated from the chunks
        SYSTEM_PROMPT if answer is None else None,  # a new prompt must not reuse old answers
    ]
    return hashlib.sha256(json.dumps(parts).encode()).hexdigest()


def judge_run(engine: Engine, eval_id: uuid.UUID, checks_only: bool = False) -> None:
    """Background task. Saves after every question, so a stopped job can be resumed."""
    with Session(engine) as db:
        run = db.get(EvalRun, eval_id)
        if run is None:
            return
        try:
            asyncio.run(_judge_all(db, run, checks_only))
            run.status = "done"
        except Exception as error:
            log.exception("Scoring stopped")
            db.rollback()
            run.status = "failed"
            run.error = (
                "Stopped: the provider refused or rate limited the request. Press the button again to continue"
                if judge.is_fatal(error)
                else "Scoring failed. See the server log"
            )
        db.commit()


async def _judge_all(db: Session, run: EvalRun, checks_only: bool) -> None:
    """With checks_only, only generate missing answers (one request each) and run the exact checks."""
    score = None if checks_only else judge.make_scorer()
    llm = get_chat_model() if run.source == "index" else None
    saved_results = [r for other in list_evals(db, run.project_id) for r in other.results]
    cache = {r["judge_key"]: r for r in saved_results if r.get("judge_key")}
    answers = {r["answer_key"]: r["answer"] for r in saved_results if r.get("answer_key")}
    results = [dict(r) for r in run.results]
    for position, result in enumerate(results):
        key = _judge_key(result, None if llm else result["answer"])
        contexts = [c["content"] for c in result["chunks"]]
        if key in cache:
            saved = cache[key]
            result |= {k: saved.get(k) for k in ("answer", "faithfulness", "relevancy", "correctness", "judge_key")}
        else:
            if llm and not result["answer"]:
                result["answer"] = answers.get(key) or str(generate(llm, result["question"], contexts).content)[:32_000]
                result["answer_key"] = key
                answers[key] = result["answer"]
                run.results = [dict(r) for r in results]  # keep the answer even if judging is rate limited
                db.commit()
            if checks_only:
                pass
            elif result["answer"] and result.get("expects_refusal"):
                result["judge_key"] = key  # checked exactly; judged scores would penalise a refusal
                cache[key] = result
            elif result["answer"]:
                scores, errors = await score(result["question"], result["answer"], contexts, result["expected_answer"])
                result |= scores | {"judge_errors": errors}
                if not errors:  # incomplete scores are retried next time
                    result["judge_key"] = key
                    cache[key] = result
        if not any(x.startswith("Your app raised") for x in result["reasons"]):
            result["reasons"] = metrics.judge(result)
        run.results = [dict(r) for r in results]  # reassign so the JSON column is saved
        run.summary = metrics.summarize(results)
        run.judged = position + 1
        db.commit()
    if checks_only:
        run.judged = 0  # nothing was judged, so scoring stays available


def fail_interrupted_scoring(engine: Engine) -> None:
    with Session(engine) as db:
        db.execute(
            update(EvalRun)
            .where(EvalRun.status == "running")
            .values(status="failed", error="Interrupted by a server restart. Press Score answers to continue")
        )
        db.commit()


def _baseline(db: Session, run: EvalRun) -> EvalRun | None:
    query = select(EvalRun).where(
        EvalRun.project_id == run.project_id, EvalRun.dataset_name == run.dataset_name, EvalRun.is_baseline
    )
    return db.scalars(query).first()


def set_baseline(db: Session, project_id: uuid.UUID, eval_id: uuid.UUID) -> EvalRun:
    """One baseline per question set."""
    run = get_eval(db, project_id, eval_id)
    old = _baseline(db, run)
    if old:
        old.is_baseline = False
    run.is_baseline = True
    db.commit()
    db.refresh(run)
    return run


def regression_report(db: Session, run: EvalRun) -> dict | None:
    """None when there is nothing to compare with."""
    baseline = _baseline(db, run)
    if baseline is None or baseline.id == run.id:
        return None
    return regression.compare(baseline, run)
