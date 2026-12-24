import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import AppError
from app.db.models import IndexChunk, RagIndex
from app.evaluation import analysis
from app.rag import embeddings
from app.services.evaluation import get_eval


def report(db: Session, project_id: uuid.UUID, eval_id: uuid.UUID) -> dict:
    run = get_eval(db, project_id, eval_id)
    config = run.config
    index = db.get(RagIndex, uuid.UUID(config["index_id"])) if config else None
    if index is None or index.project_id != project_id or index.embedding_model != get_settings().embedding_model:
        raise AppError("no_index", "The analysis needs a run on an index that still exists", 409)
    chunks = list(db.scalars(select(IndexChunk).where(IndexChunk.index_id == index.id).order_by(IndexChunk.ordinal)))
    queries = [embeddings.embed_query(r["question"]) for r in run.results]
    return analysis.analyse(chunks, run.results, queries, config["top_k"], config["method"]) | {"config": config}
