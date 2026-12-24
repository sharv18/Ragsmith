import uuid
from datetime import datetime
from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.run import ChunkIn

MAX_CASES = 200


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True, allow_inf_nan=False)


class CaseIn(Strict):
    question: str = Field(min_length=1, max_length=2_000)
    expected_answer: str | None = Field(default=None, max_length=8_000)
    expected_sources: list[str] = Field(default_factory=list, max_length=20)
    expects_refusal: bool = False
    forbidden: list[Annotated[str, Field(min_length=1, max_length=200)]] = Field(default_factory=list, max_length=10)

    @field_validator("question", "expected_answer", "expected_sources", "forbidden")
    @classmethod
    def no_nul(cls, value):
        if "\x00" in "".join(value or ""):
            raise ValueError("NUL characters are not allowed")
        return value


class CaseOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    question: str
    expected_answer: str | None
    expected_sources: list[str]
    expects_refusal: bool
    forbidden: list[str]


class DatasetOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    cases: list[CaseOut]


class IndexEvalIn(Strict):
    dataset_id: uuid.UUID
    index_id: uuid.UUID
    top_k: int = Field(default=3, ge=1, le=10)
    method: Literal["similarity", "mmr", "hybrid"] = "similarity"


class SubmittedResult(Strict):
    case_id: uuid.UUID
    answer: str | None = Field(default=None, max_length=32_000)
    chunks: list[ChunkIn] = Field(default_factory=list, max_length=20)
    latency_ms: float | None = Field(default=None, ge=0)
    error: str | None = Field(default=None, max_length=500)


class SubmittedEval(Strict):
    dataset_id: uuid.UUID
    label: str = Field(default="SDK run", min_length=1, max_length=120)
    results: list[SubmittedResult] = Field(min_length=1, max_length=MAX_CASES)


class EvalSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    dataset_name: str
    label: str
    summary: dict[str, Any]
    status: str
    judged: int
    is_baseline: bool
    source: str
    error: str | None
    created_at: datetime


class EvalOut(EvalSummary):
    results: list[dict[str, Any]]


class SubmittedOut(EvalSummary):
    regression: dict[str, Any] | None = None


class OptimizeIn(Strict):
    budget: int = Field(default=8, ge=1, le=20)


class OptimizationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    budget: int
    experiments: list[dict[str, Any]]
    best: int
    status: str
    stop_reason: str | None
