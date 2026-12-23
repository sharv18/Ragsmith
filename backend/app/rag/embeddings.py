"""Local embedding model (runs on CPU, no API key). Downloaded once, then cached."""

from functools import lru_cache
from pathlib import Path

from tokenizers import Tokenizer

from app.core.config import get_settings

CACHE = str(Path(__file__).resolve().parents[2] / ".models")
BATCH = 32


@lru_cache
def _model():
    from fastembed import TextEmbedding

    return TextEmbedding(get_settings().embedding_model, cache_dir=CACHE)


@lru_cache
def _tokenizer() -> Tokenizer:
    tokenizer = Tokenizer.from_str(_model().model.tokenizer.to_str())
    tokenizer.no_truncation()
    tokenizer.no_padding()
    return tokenizer


def count_tokens(text: str) -> int:
    return len(_tokenizer().encode(text, add_special_tokens=False).ids)


def embed_documents(texts: list[str]) -> list[list[float]]:
    return [v.tolist() for v in _model().embed(texts, batch_size=BATCH)]


def embed_query(text: str) -> list[float]:
    return next(iter(_model().query_embed(text))).tolist()
