import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class ChunkParams(Strict):
    chunk_size: int = Field(ge=30, le=500)
    chunk_overlap: int = Field(ge=0, le=250)

    @model_validator(mode="after")
    def overlap_below_half(self):
        if self.chunk_overlap > self.chunk_size // 2:
            raise ValueError("Overlap can be at most half the chunk size")
        return self


class PreviewIn(ChunkParams):
    document_id: uuid.UUID


class IndexIn(ChunkParams):
    name: str = Field(min_length=1, max_length=80)
    headings: bool = False


class AskIn(Strict):
    question: str = Field(min_length=1, max_length=2_000)
    top_k: int = Field(default=4, ge=1, le=10)
    method: Literal["similarity", "mmr", "hybrid"] = "similarity"


class Out(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class DocumentOut(Out):
    id: uuid.UUID
    filename: str
    char_count: int
    created_at: datetime


class SpanOut(Out):
    content: str
    start: int
    end: int
    tokens: int


class PreviewOut(BaseModel):
    text_length: int
    chunks: list[SpanOut]


class IndexOut(Out):
    id: uuid.UUID
    name: str
    chunk_size: int
    chunk_overlap: int
    headings: bool
    embedding_model: str
    status: str
    error: str | None
    chunk_count: int
    embedded_count: int
    token_count: int
    build_ms: float | None
