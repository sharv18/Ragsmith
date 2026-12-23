import json
import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

MAX_METADATA_BYTES = 10_000


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


class Metadata(Strict):
    metadata: dict[str, Any] = Field(default_factory=dict)

    @field_validator("metadata")
    @classmethod
    def small_metadata(cls, value):
        if len(json.dumps(value, allow_nan=False).encode()) > MAX_METADATA_BYTES:
            raise ValueError(f"metadata exceeds {MAX_METADATA_BYTES} bytes")
        return value


class ChunkIn(Metadata):
    content: str = Field(min_length=1, max_length=20_000)
    source: str | None = Field(default=None, max_length=500)
    score: float | None = None


class RunIn(Metadata):
    query: str = Field(min_length=1, max_length=8_000)
    answer: str | None = Field(default=None, max_length=32_000)
    model: str | None = Field(default=None, max_length=200)
    latency_ms: float | None = Field(default=None, ge=0)
    input_tokens: int | None = Field(default=None, ge=0, le=10_000_000)
    output_tokens: int | None = Field(default=None, ge=0, le=10_000_000)
    chunks: list[ChunkIn] = Field(default_factory=list, max_length=50)

    @model_validator(mode="after")
    def no_nul_characters(self):
        # PostgreSQL text and jsonb cannot store NUL.
        if "\\u0000" in json.dumps(self.model_dump()):
            raise ValueError("NUL characters are not allowed")
        return self


class RunCreated(BaseModel):
    id: uuid.UUID


class RunSummary(BaseModel):
    id: uuid.UUID
    query: str
    latency_ms: float | None
    chunk_count: int
    created_at: datetime


class RunPage(BaseModel):
    items: list[RunSummary]
    total: int


class ChunkOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    rank: int
    content: str
    source: str | None
    score: float | None
    metadata: dict[str, Any] = Field(validation_alias="meta")


class RunOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    query: str
    answer: str | None
    model: str | None
    latency_ms: float | None
    input_tokens: int | None
    output_tokens: int | None
    metadata: dict[str, Any] = Field(validation_alias="meta")
    created_at: datetime
    chunks: list[ChunkOut]


class KeyCreate(Strict):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    name: str = Field(min_length=1, max_length=80)


class KeyOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    prefix: str
    created_at: datetime
    revoked_at: datetime | None


class KeyCreated(KeyOut):
    key: str
