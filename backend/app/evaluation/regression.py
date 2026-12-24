"""Compare a benchmark run with the baseline run of the same question set."""

# A drop larger than this counts as worse. Judged scores vary between runs, so they get more room.
TOLERANCE = {
    "hit_rate": 0.02,
    "recall": 0.02,
    "precision": 0.02,
    "refusal_rate": 0.02,
    "resisted_rate": 0.02,
    "faithfulness": 0.05,
    "relevancy": 0.05,
    "correctness": 0.05,
}


def compare(baseline, current) -> dict:
    drops = []
    for metric, tolerance in TOLERANCE.items():
        before, after = baseline.summary.get(metric), current.summary.get(metric)
        if before is not None and after is not None and before - after > tolerance:
            drops.append({"metric": metric, "before": before, "after": after})

    both_judged = bool(baseline.judged and current.judged)

    def failed(result: dict, answered: bool) -> bool:
        # Answer reasons only count when both runs have an answer to check.
        return any(
            (both_judged or not r.startswith("Generation")) and (answered or not r.startswith("Answer:"))
            for r in result["reasons"]
        )

    old = {r["question"]: r for r in baseline.results}
    newly_failing, fixed = [], []
    for result in current.results:
        previous = old.get(result["question"])
        if previous is None:
            continue
        answered = bool(previous.get("answer") and result.get("answer"))
        was, now = failed(previous, answered), failed(result, answered)
        if now and not was:
            newly_failing.append(result["question"])
        elif was and not now:
            fixed.append(result["question"])
    return {
        "baseline_id": str(baseline.id),
        "baseline_label": baseline.label,
        "worse": bool(drops or newly_failing),
        "drops": drops,
        "newly_failing": newly_failing,
        "fixed": fixed,
    }
