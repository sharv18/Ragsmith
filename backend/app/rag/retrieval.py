import math
import re
from collections import Counter

import numpy as np


def _unit(matrix: np.ndarray) -> np.ndarray:
    norms = np.linalg.norm(matrix, axis=-1, keepdims=True)
    return matrix / np.where(norms == 0, 1, norms)


def _words(text: str) -> list[str]:
    return re.findall(r"\w+", text.casefold())


def bm25(query: str, texts: list[str], k1: float = 1.5, b: float = 0.75) -> list[float]:
    """Keyword relevance: rare words that both share count for more."""
    counts = [Counter(_words(t)) for t in texts]
    average = sum(sum(c.values()) for c in counts) / max(len(counts), 1) or 1
    scores = [0.0] * len(counts)
    for term in set(_words(query)):
        found = sum(term in c for c in counts)
        rarity = math.log(1 + (len(counts) - found + 0.5) / (found + 0.5))
        for i, c in enumerate(counts):
            length = k1 * (1 - b + b * sum(c.values()) / average)
            scores[i] += rarity * c[term] * (k1 + 1) / (c[term] + length)
    return scores


def search(
    query: list[float], vectors: list[list[float]], top_k: int, method: str, text: str = "", texts: list[str] = []
) -> list[tuple[int, float]]:
    """Return (position, cosine similarity) pairs.

    "mmr" trades some similarity for diversity. "hybrid" merges the ranking by meaning with the
    ranking by keywords (reciprocal rank fusion) and needs `text` and `texts`.
    """
    docs = _unit(np.asarray(vectors, dtype=np.float32))
    similarity = docs @ _unit(np.asarray(query, dtype=np.float32))
    ranked = [int(i) for i in np.argsort(-similarity, kind="stable")]
    if method == "hybrid":
        keywords = bm25(text, texts)
        by_keyword = sorted((i for i in ranked if keywords[i] > 0), key=lambda i: -keywords[i])
        fused = {i: 1 / (60 + place) for place, i in enumerate(ranked)}
        for place, i in enumerate(by_keyword):
            fused[i] += 1 / (60 + place)
        ranked = sorted(ranked, key=lambda i: -fused[i])
    elif method == "mmr":
        pool, chosen = ranked[: top_k * 4], []
        while pool and len(chosen) < top_k:
            def value(i):
                redundancy = max((float(docs[i] @ docs[j]) for j in chosen), default=0.0)
                return 0.5 * float(similarity[i]) - 0.5 * redundancy

            best = max(pool, key=value)
            chosen.append(best)
            pool.remove(best)
        ranked = chosen
    return [(i, round(float(similarity[i]), 4)) for i in ranked[:top_k]]
