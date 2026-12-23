import logging

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.db.session import get_db
from app.schemas.project import ProjectCreate, ProjectOut
from app.services import projects

router = APIRouter(prefix="/api/v1")
log = logging.getLogger(__name__)


@router.get("/health")
def health(db: Session = Depends(get_db)):
    try:
        db.execute(text("SELECT 1 FROM projects LIMIT 1"))
    except SQLAlchemyError:
        log.exception("Database health check failed")
        raise AppError("database_unavailable", "Database is unreachable or not migrated", 503)
    return {"status": "ok"}


@router.get("/projects", response_model=list[ProjectOut])
def list_projects(db: Session = Depends(get_db)):
    return projects.list_projects(db)


@router.post("/projects", response_model=ProjectOut, status_code=201)
def create_project(data: ProjectCreate, db: Session = Depends(get_db)):
    return projects.create_project(db, data)
