"""Deterministic retrieval metrics. No LLM is involved."""


def _name(source: str) -> str:
    return source.replace("\\", "/").rsplit("/", 1)[-1].strip().lower()


def score(expected: list[str], retrieved: list[str | None]) -> dict:
    """Metrics are None when the test case does not say which sources are expected."""
    if not expected:
        return {"hit": None, "recall": None, "precision": None}
    wanted = {_name(s) for s in expected}
    got = [_name(s) if s else "" for s in retrieved]
    found = wanted & set(got)
    return {
        "hit": bool(found),
        "recall": round(len(found) / len(wanted), 4),
        "precision": round(sum(s in wanted for s in got) / len(got), 4) if got else 0.0,
    }


def judge(result: dict) -> list[str]:
    """Why a question failed; an empty list means it did not."""
    if result["hit"] is False:
        return ["No expected source was retrieved"]
    if result["recall"] is not None and result["recall"] < 1:
        return ["Some expected sources were missed"]
    return []


def summarize(results: list[dict]) -> dict:
    def mean(key):
        values = [r[key] for r in results if r[key] is not None]
        return round(sum(values) / len(values), 4) if values else None

    return {
        "questions": len(results),
        "scored": sum(r["hit"] is not None for r in results),
        "failed": sum(bool(r["reasons"]) for r in results),
        "hit_rate": mean("hit"),
        "recall": mean("recall"),
        "precision": mean("precision"),
        "latency_ms": mean("latency_ms"),
    }
