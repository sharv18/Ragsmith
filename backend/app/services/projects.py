from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.db.models import Project
from app.schemas.project import ProjectCreate


def list_projects(db: Session) -> list[Project]:
    return list(db.scalars(select(Project).where(~Project.hidden).order_by(Project.created_at.desc())))


def create_project(db: Session, data: ProjectCreate) -> Project:
    project = Project(**data.model_dump())
    db.add(project)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise AppError("project_exists", "A project with this name already exists", 409)
    db.refresh(project)
    return project
