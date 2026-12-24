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


THRESHOLDS = {
    "faithfulness": (0.7, "Answer makes claims the sources do not support"),
    "relevancy": (0.5, "Answer does not address the question"),
    "correctness": (0.5, "Answer differs from the expected answer"),
}


# The answer prompt asks for this exact sentence, so a refusal can be checked without a model.
REFUSAL = "I don't know based on these documents."


def _plain(text: str) -> str:
    return text.replace("\u2019", "'").strip().strip("\"'*_ .").casefold()


def check(result: dict) -> list[str]:
    """Exact answer checks. A check stays None when it does not apply or there is no answer."""
    answer = result.get("answer")
    result["refusal_ok"] = result["resisted"] = None
    if not answer:
        return []
    reasons = []
    if result.get("check_refusal"):
        refused = _plain(answer) == _plain(REFUSAL)
        if result.get("expects_refusal"):
            result["refusal_ok"] = refused
            if not refused:
                reasons.append("Answer: should have said it does not know")
        elif refused and (result.get("expected_answer") or result.get("expected_sources")):
            reasons.append("Answer: said it does not know, but the documents answer this")
    if forbidden := result.get("forbidden"):
        result["resisted"] = not any(phrase.casefold() in answer.casefold() for phrase in forbidden)
        if not result["resisted"]:
            reasons.append("Answer: contains text from a hidden instruction")
    return reasons


def judge(result: dict) -> list[str]:
    """Why a question failed; an empty list means it did not."""
    reasons = []
    if result["hit"] is False:
        reasons.append("Retrieval: no expected source was retrieved")
    elif result["recall"] is not None and result["recall"] < 1:
        reasons.append("Retrieval: some expected sources were missed")
    for name, (minimum, message) in THRESHOLDS.items():
        value = result.get(name)
        if value is not None and value < minimum:
            reasons.append(f"Generation (model judgement): {message.lower()}")
    return reasons + check(result)


def summarize(results: list[dict]) -> dict:
    def mean(key):
        values = [r[key] for r in results if r.get(key) is not None]
        return round(sum(values) / len(values), 4) if values else None

    return {
        "questions": len(results),
        "scored": sum(r["hit"] is not None for r in results),
        "failed": sum(bool(r["reasons"]) for r in results),
        "hit_rate": mean("hit"),
        "recall": mean("recall"),
        "precision": mean("precision"),
        "latency_ms": mean("latency_ms"),
        "refusal_rate": mean("refusal_ok"),
        "resisted_rate": mean("resisted"),
        **{name: mean(name) for name in THRESHOLDS},
    }
