import uuid

from fastapi import APIRouter, Depends, Query
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.schemas.project import ProjectOut
from app.schemas.run import KeyCreate, KeyCreated, KeyOut, RunCreated, RunIn, RunOut, RunPage
from app.services import runs

router = APIRouter(prefix="/api/v1")
bearer = HTTPBearer(auto_error=False)


def ingest_project(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
) -> uuid.UUID:
    return runs.project_for_key(db, credentials.credentials if credentials else "")


@router.post("/ingest/runs", response_model=RunCreated, status_code=201)
def ingest_run(data: RunIn, project_id: uuid.UUID = Depends(ingest_project), db: Session = Depends(get_db)):
    return {"id": runs.create_run(db, project_id, data).id}


@router.get("/projects/{project_id}", response_model=ProjectOut)
def get_project(project_id: uuid.UUID, db: Session = Depends(get_db)):
    return runs.get_project(db, project_id)


@router.get("/projects/{project_id}/keys", response_model=list[KeyOut])
def list_keys(project_id: uuid.UUID, db: Session = Depends(get_db)):
    return runs.list_keys(db, project_id)


@router.post("/projects/{project_id}/keys", response_model=KeyCreated, status_code=201)
def create_key(project_id: uuid.UUID, data: KeyCreate, db: Session = Depends(get_db)):
    record, key = runs.create_key(db, project_id, data.name)
    return {**KeyOut.model_validate(record).model_dump(), "key": key}


@router.delete("/projects/{project_id}/keys/{key_id}", response_model=KeyOut)
def revoke_key(project_id: uuid.UUID, key_id: uuid.UUID, db: Session = Depends(get_db)):
    return runs.revoke_key(db, project_id, key_id)


@router.get("/projects/{project_id}/runs", response_model=RunPage)
def list_runs(
    project_id: uuid.UUID,
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    return runs.list_runs(db, project_id, limit, offset)


@router.get("/projects/{project_id}/runs/{run_id}", response_model=RunOut)
def get_run(project_id: uuid.UUID, run_id: uuid.UUID, db: Session = Depends(get_db)):
    return runs.get_run(db, project_id, run_id)
