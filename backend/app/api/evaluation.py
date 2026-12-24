import uuid

from fastapi import APIRouter, BackgroundTasks, Depends, Header, UploadFile
from sqlalchemy.orm import Session

from app.api.runs import ingest_project
from app.core.errors import AppError
from app.db.session import get_db
from app.schemas.evaluation import (
    DatasetOut,
    EvalOut,
    EvalSummary,
    IndexEvalIn,
    OptimizationOut,
    OptimizeIn,
    SubmittedEval,
    SubmittedOut,
)
from app.services import diagnosis, evaluation, optimization, report

router = APIRouter(prefix="/api/v1")


@router.get("/projects/{project_id}/datasets", response_model=list[DatasetOut])
def list_datasets(project_id: uuid.UUID, db: Session = Depends(get_db)):
    return evaluation.list_datasets(db, project_id)


@router.post("/projects/{project_id}/datasets", response_model=DatasetOut, status_code=201)
def import_dataset(
    project_id: uuid.UUID,
    file: UploadFile,
    x_requested_with: str = Header(),  # forces a CORS preflight, as for document uploads
    db: Session = Depends(get_db),
):
    data = file.file.read(1_000_001)
    if len(data) > 1_000_000:
        raise AppError("payload_too_large", "Question files are limited to 1 MB", 413)
    return evaluation.import_dataset(db, project_id, file.filename or "", data)


@router.delete("/projects/{project_id}/datasets/{dataset_id}", response_model=DatasetOut)
def delete_dataset(project_id: uuid.UUID, dataset_id: uuid.UUID, db: Session = Depends(get_db)):
    return evaluation.delete_dataset(db, project_id, dataset_id)


@router.get("/projects/{project_id}/evaluations", response_model=list[EvalSummary])
def list_evals(project_id: uuid.UUID, db: Session = Depends(get_db)):
    return evaluation.list_evals(db, project_id)


@router.post("/projects/{project_id}/evaluations", response_model=EvalOut, status_code=201)
def evaluate_index(project_id: uuid.UUID, data: IndexEvalIn, db: Session = Depends(get_db)):
    return evaluation.evaluate_index(db, project_id, data)


@router.get("/projects/{project_id}/evaluations/{eval_id}", response_model=EvalOut)
def get_eval(project_id: uuid.UUID, eval_id: uuid.UUID, db: Session = Depends(get_db)):
    return evaluation.get_eval(db, project_id, eval_id)


@router.post("/projects/{project_id}/evaluations/{eval_id}/score", response_model=EvalSummary, status_code=202)
def score_answers(
    project_id: uuid.UUID,
    eval_id: uuid.UUID,
    tasks: BackgroundTasks,
    checks_only: bool = False,
    x_requested_with: str = Header(),  # body-less POST: the header blocks cross-site requests
    db: Session = Depends(get_db),
):
    run = evaluation.start_judging(db, project_id, eval_id, checks_only)
    tasks.add_task(evaluation.judge_run, db.get_bind(), run.id, checks_only)
    return run


@router.get("/projects/{project_id}/evaluations/{eval_id}/report")
def get_report(project_id: uuid.UUID, eval_id: uuid.UUID, db: Session = Depends(get_db)):
    return report.report(db, project_id, eval_id)


@router.get("/projects/{project_id}/evaluations/{eval_id}/diagnoses")
def list_diagnoses(project_id: uuid.UUID, eval_id: uuid.UUID, db: Session = Depends(get_db)):
    return diagnosis.list_diagnoses(db, project_id, eval_id)


@router.post("/projects/{project_id}/evaluations/{eval_id}/diagnoses/{case_id}", status_code=201)
def diagnose(
    project_id: uuid.UUID,
    eval_id: uuid.UUID,
    case_id: uuid.UUID,
    x_requested_with: str = Header(),
    db: Session = Depends(get_db),
):
    return diagnosis.diagnose(db, project_id, eval_id, str(case_id))


@router.get("/projects/{project_id}/evaluations/{eval_id}/optimization", response_model=OptimizationOut | None)
def get_optimization(project_id: uuid.UUID, eval_id: uuid.UUID, db: Session = Depends(get_db)):
    return optimization.latest(db, project_id, eval_id)


@router.post(
    "/projects/{project_id}/evaluations/{eval_id}/optimization", response_model=OptimizationOut, status_code=202
)
def start_optimization(
    project_id: uuid.UUID,
    eval_id: uuid.UUID,
    data: OptimizeIn,
    tasks: BackgroundTasks,
    db: Session = Depends(get_db),
):
    record = optimization.start(db, project_id, eval_id, data.budget)
    tasks.add_task(optimization.run, db.get_bind(), record.id)
    return record


@router.post("/projects/{project_id}/evaluations/{eval_id}/baseline", response_model=EvalSummary)
def set_baseline(
    project_id: uuid.UUID,
    eval_id: uuid.UUID,
    x_requested_with: str = Header(),
    db: Session = Depends(get_db),
):
    return evaluation.set_baseline(db, project_id, eval_id)


@router.get("/projects/{project_id}/evaluations/{eval_id}/regression")
def get_regression(project_id: uuid.UUID, eval_id: uuid.UUID, db: Session = Depends(get_db)):
    return evaluation.regression_report(db, evaluation.get_eval(db, project_id, eval_id))


@router.get("/ingest/datasets/{name}", response_model=DatasetOut)
def dataset_for_sdk(name: str, project_id: uuid.UUID = Depends(ingest_project), db: Session = Depends(get_db)):
    for dataset in evaluation.list_datasets(db, project_id):
        if dataset.name == name:
            return dataset
    raise AppError("not_found", "Question set not found", 404)


@router.post("/ingest/evaluations", response_model=SubmittedOut, status_code=201)
def submit_eval(data: SubmittedEval, project_id: uuid.UUID = Depends(ingest_project), db: Session = Depends(get_db)):
    run = evaluation.evaluate_submitted(db, project_id, data)
    out = SubmittedOut.model_validate(run)
    out.regression = evaluation.regression_report(db, run)
    return out
