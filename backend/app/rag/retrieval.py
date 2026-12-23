import numpy as np


def _unit(matrix: np.ndarray) -> np.ndarray:
    norms = np.linalg.norm(matrix, axis=-1, keepdims=True)
    return matrix / np.where(norms == 0, 1, norms)


def search(query: list[float], vectors: list[list[float]], top_k: int, method: str) -> list[tuple[int, float]]:
    """Return (position, cosine similarity) pairs. MMR trades some similarity for diversity."""
    docs = _unit(np.asarray(vectors, dtype=np.float32))
    similarity = docs @ _unit(np.asarray(query, dtype=np.float32))
    ranked = [int(i) for i in np.argsort(-similarity, kind="stable")]
    if method == "mmr":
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
