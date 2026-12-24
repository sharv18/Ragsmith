import logging
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import AppError
from app.db.models import Diagnosis, IndexChunk, RagIndex
from app.llm.provider import get_chat_model
from app.services.evaluation import get_eval
from app.workflows.diagnosis import Corpus, diagnose_result

log = logging.getLogger(__name__)


def _corpus(db: Session, project_id: uuid.UUID, config: dict | None) -> Corpus | None:
    """The index the run used, if it still exists. SDK runs and deleted indexes have none."""
    if not config:
        return None
    index = db.get(RagIndex, uuid.UUID(config["index_id"]))
    if index is None or index.project_id != project_id or index.embedding_model != get_settings().embedding_model:
        return None
    query = select(IndexChunk).where(IndexChunk.index_id == index.id).order_by(IndexChunk.ordinal)
    return Corpus(list(db.scalars(query)), config["top_k"], config["method"])


def _out(record: Diagnosis) -> dict:
    return {"case_id": record.case_id, "created_at": record.created_at, **record.report}


def list_diagnoses(db: Session, project_id: uuid.UUID, eval_id: uuid.UUID) -> list[dict]:
    get_eval(db, project_id, eval_id)
    return [_out(d) for d in db.scalars(select(Diagnosis).where(Diagnosis.eval_id == eval_id))]


def diagnose(db: Session, project_id: uuid.UUID, eval_id: uuid.UUID, case_id: str) -> dict:
    run = get_eval(db, project_id, eval_id)
    result = next((r for r in run.results if r["case_id"] == case_id), None)
    if result is None:
        raise AppError("not_found", "Question not found in this evaluation", 404)
    if not result["reasons"]:
        raise AppError("not_failed", "This question did not fail, so there is nothing to investigate", 409)
    llm = get_chat_model()
    corpus = _corpus(db, project_id, run.config)
    try:
        report = diagnose_result(llm, corpus, result)
    except Exception as error:
        log.exception("Diagnosis failed")
        if getattr(error, "status_code", None) == 429:
            raise AppError("rate_limited", "The model provider's rate limit was hit. Try again in a minute", 429)
        raise AppError("llm_error", "The investigation could not be completed. Try again", 502)
    report["index_available"] = corpus is not None
    report["model"] = get_settings().llm_model
    record = db.scalar(select(Diagnosis).where(Diagnosis.eval_id == eval_id, Diagnosis.case_id == case_id))
    if record is None:
        record = Diagnosis(eval_id=eval_id, case_id=case_id)
        db.add(record)
    record.report = report
    db.commit()
    db.refresh(record)
    return _out(record)
