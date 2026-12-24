import logging
import time
import uuid

from sqlalchemy import Engine, select, update
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.db.models import Diagnosis, Optimization, RagIndex
from app.evaluation import metrics
from app.rag import chunking, embeddings, retrieval
from app.services.builder import MAX_CHUNKS, list_documents
from app.services.evaluation import get_eval
from app.workflows.optimization import optimize

log = logging.getLogger(__name__)


def latest(db: Session, project_id: uuid.UUID, eval_id: uuid.UUID) -> Optimization | None:
    get_eval(db, project_id, eval_id)
    query = select(Optimization).where(Optimization.eval_id == eval_id).order_by(Optimization.created_at.desc())
    return db.scalars(query.limit(1)).first()


def start(db: Session, project_id: uuid.UUID, eval_id: uuid.UUID, budget: int) -> Optimization:
    run = get_eval(db, project_id, eval_id)
    config = run.config
    index = db.get(RagIndex, uuid.UUID(config["index_id"])) if config else None
    if index is None or index.project_id != project_id:
        raise AppError("no_index", "This needs a benchmark run on an index that still exists", 409)
    if not any(r["expected_sources"] for r in run.results):
        raise AppError("not_scorable", "Add expected sources to the questions so results can be compared", 409)
    if not list_documents(db, project_id):
        raise AppError("no_documents", "The project has no documents", 409)
    running = select(Optimization.id).where(Optimization.project_id == project_id, Optimization.status == "running")
    if db.scalar(running):
        raise AppError("optimization_running", "An optimization is already running", 409)
    record = Optimization(
        project_id=project_id,
        eval_id=eval_id,
        budget=budget,
        start={
            "chunk_size": index.chunk_size,
            "chunk_overlap": index.chunk_overlap,
            "headings": index.headings,
            "top_k": config["top_k"],
            "method": config["method"],
        },
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return record


def _evaluator(documents: list, cases: list[dict]):
    """Score settings on an in-memory index. Nothing the user built is changed."""
    indexes: dict[tuple, tuple] = {}
    queries: dict[str, list[float]] = {}

    def index_for(size: int, overlap: int, headings: bool):
        key = (size, overlap, headings)
        if key not in indexes:
            chunks = []
            for d in documents:
                split = chunking.split(d.content, size, overlap)
                if headings:
                    split = chunking.add_headings(d.content, d.filename, split)
                chunks += [(d.filename, c) for c in split]
            if len(chunks) > MAX_CHUNKS:
                raise ValueError(f"More than {MAX_CHUNKS} chunks")
            indexes[key] = (chunks, embeddings.embed_documents([c.content for _, c in chunks]))
        return indexes[key]

    def evaluate(config: dict) -> dict:
        chunks, vectors = index_for(config["chunk_size"], config["chunk_overlap"], config.get("headings", False))
        results, context = [], []
        for case in cases:
            question = case["question"]
            if question not in queries:
                queries[question] = embeddings.embed_query(question)
            started = time.perf_counter()
            hits = retrieval.search(
                queries[question], vectors, config["top_k"], config["method"], question, [c.content for _, c in chunks]
            )
            latency = (time.perf_counter() - started) * 1000
            score = metrics.score(case["expected_sources"], [chunks[i][0] for i, _ in hits])
            result = score | {"latency_ms": latency}
            results.append(result | {"reasons": metrics.judge(result)})
            context.append(sum(chunks[i][1].tokens for i, _ in hits))
        return metrics.summarize(results) | {"context_tokens": round(sum(context) / len(context))}

    return evaluate


def run(engine: Engine, optimization_id: uuid.UUID) -> None:
    """Background task. Saves after every experiment."""
    with Session(engine) as db:
        record = db.get(Optimization, optimization_id)
        if record is None:
            return
        try:
            source = get_eval(db, record.project_id, record.eval_id)
            cases = [r for r in source.results if r["expected_sources"]]
            causes = [
                h["cause"]
                for d in db.scalars(select(Diagnosis).where(Diagnosis.eval_id == record.eval_id))
                for h in d.report["hypotheses"]
            ]

            def report(experiments: list) -> None:
                record.experiments = list(experiments)
                db.commit()

            outcome = optimize(
                _evaluator(list_documents(db, record.project_id), cases),
                record.start,
                record.budget,
                causes,
                report,
            )
            record.experiments = outcome["experiments"]
            record.best, record.stop_reason, record.status = outcome["best"], outcome["stop"], "done"
            db.commit()
        except Exception:
            log.exception("Optimization failed")
            db.rollback()
            record.status, record.stop_reason = "failed", "The experiments could not be completed. See the server log"
            db.commit()


def fail_interrupted(engine: Engine) -> None:
    with Session(engine) as db:
        db.execute(
            update(Optimization)
            .where(Optimization.status == "running")
            .values(status="failed", stop_reason="Interrupted by a server restart")
        )
        db.commit()
