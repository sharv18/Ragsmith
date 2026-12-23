import uuid

from fastapi import APIRouter, BackgroundTasks, Depends, Header, UploadFile
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.db.session import get_db
from app.schemas.builder import AskIn, DocumentOut, IndexIn, IndexOut, PreviewIn, PreviewOut
from app.schemas.run import RunOut
from app.services import builder

router = APIRouter(prefix="/api/v1/projects/{project_id}")
MAX_FILE_BYTES = 4_000_000


@router.get("/documents", response_model=list[DocumentOut])
def list_documents(project_id: uuid.UUID, db: Session = Depends(get_db)):
    return builder.list_documents(db, project_id)


@router.post("/documents", response_model=DocumentOut, status_code=201)
def upload_document(
    project_id: uuid.UUID,
    file: UploadFile,
    # A custom header forces a CORS preflight, so other websites cannot upload to this local API.
    x_requested_with: str = Header(),
    db: Session = Depends(get_db),
):
    data = file.file.read(MAX_FILE_BYTES + 1)
    if len(data) > MAX_FILE_BYTES:
        raise AppError("payload_too_large", "Files are limited to 4 MB", 413)
    return builder.add_document(db, project_id, file.filename or "", data)


@router.delete("/documents/{document_id}", response_model=DocumentOut)
def delete_document(project_id: uuid.UUID, document_id: uuid.UUID, db: Session = Depends(get_db)):
    return builder.delete_document(db, project_id, document_id)


@router.post("/preview", response_model=PreviewOut)
def preview(project_id: uuid.UUID, data: PreviewIn, db: Session = Depends(get_db)):
    return builder.preview(db, project_id, data.document_id, data.chunk_size, data.chunk_overlap)


@router.get("/indexes", response_model=list[IndexOut])
def list_indexes(project_id: uuid.UUID, db: Session = Depends(get_db)):
    return builder.list_indexes(db, project_id)


@router.post("/indexes", response_model=IndexOut, status_code=202)
def create_index(project_id: uuid.UUID, data: IndexIn, tasks: BackgroundTasks, db: Session = Depends(get_db)):
    index = builder.create_index(db, project_id, data)
    tasks.add_task(builder.build_index, db.get_bind(), index.id)
    return index


@router.delete("/indexes/{index_id}", response_model=IndexOut)
def delete_index(project_id: uuid.UUID, index_id: uuid.UUID, db: Session = Depends(get_db)):
    return builder.delete_index(db, project_id, index_id)


@router.post("/indexes/{index_id}/ask", response_model=RunOut, status_code=201)
def ask(project_id: uuid.UUID, index_id: uuid.UUID, data: AskIn, db: Session = Depends(get_db)):
    return builder.ask(db, project_id, index_id, data)
