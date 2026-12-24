import hashlib
import secrets
import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.core.errors import AppError
from app.db.models import ApiKey, Project, QueryRun, RetrievedChunk
from app.schemas.run import RunIn


def get_project(db: Session, project_id: uuid.UUID) -> Project:
    project = db.get(Project, project_id)
    if project is None or project.hidden:
        raise AppError("not_found", "Project not found", 404)
    return project


def _hash(key: str) -> str:
    # Keys are 256-bit random values, so a fast hash is sufficient.
    return hashlib.sha256(key.encode()).hexdigest()


def create_key(db: Session, project_id: uuid.UUID, name: str) -> tuple[ApiKey, str]:
    get_project(db, project_id)
    key = "rsk_" + secrets.token_urlsafe(32)
    record = ApiKey(project_id=project_id, name=name, prefix=key[:12], key_hash=_hash(key))
    db.add(record)
    db.commit()
    db.refresh(record)
    return record, key


def list_keys(db: Session, project_id: uuid.UUID) -> list[ApiKey]:
    get_project(db, project_id)
    query = select(ApiKey).where(ApiKey.project_id == project_id).order_by(ApiKey.created_at.desc())
    return list(db.scalars(query))


def revoke_key(db: Session, project_id: uuid.UUID, key_id: uuid.UUID) -> ApiKey:
    record = db.get(ApiKey, key_id)
    if record is None or record.project_id != project_id:
        raise AppError("not_found", "API key not found", 404)
    if record.revoked_at is None:
        record.revoked_at = func.now()
        db.commit()
        db.refresh(record)
    return record


def project_for_key(db: Session, key: str) -> uuid.UUID:
    project_id = db.scalar(
        select(ApiKey.project_id).where(ApiKey.key_hash == _hash(key), ApiKey.revoked_at.is_(None))
    )
    if project_id is None:
        raise AppError("invalid_api_key", "Missing, unknown or revoked API key", 401)
    return project_id


def create_run(db: Session, project_id: uuid.UUID, data: RunIn) -> QueryRun:
    fields = data.model_dump(exclude={"chunks", "metadata"})
    run = QueryRun(project_id=project_id, meta=data.metadata, **fields)
    run.chunks = [
        RetrievedChunk(rank=rank, meta=c.metadata, **c.model_dump(exclude={"metadata"}))
        for rank, c in enumerate(data.chunks, start=1)
    ]
    db.add(run)
    db.commit()
    return run


def list_runs(db: Session, project_id: uuid.UUID, limit: int, offset: int) -> dict:
    get_project(db, project_id)
    chunk_count = (
        select(func.count()).where(RetrievedChunk.run_id == QueryRun.id).scalar_subquery()
    )
    rows = db.execute(
        select(
            QueryRun.id,
            QueryRun.query,
            QueryRun.latency_ms,
            chunk_count.label("chunk_count"),
            QueryRun.created_at,
        )
        .where(QueryRun.project_id == project_id)
        .order_by(QueryRun.created_at.desc(), QueryRun.id)
        .limit(limit)
        .offset(offset)
    )
    total = db.scalar(select(func.count()).where(QueryRun.project_id == project_id))
    return {"items": [dict(r._mapping) for r in rows], "total": total}


def get_run(db: Session, project_id: uuid.UUID, run_id: uuid.UUID) -> QueryRun:
    run = db.scalar(
        select(QueryRun)
        .options(selectinload(QueryRun.chunks))
        .where(QueryRun.id == run_id, QueryRun.project_id == project_id)
    )
    if run is None:
        raise AppError("not_found", "Query run not found", 404)
    return run
