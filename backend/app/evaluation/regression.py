"""Compare a benchmark run with the baseline run of the same question set."""

# A drop larger than this counts as worse. Judged scores vary between runs, so they get more room.
TOLERANCE = {
    "hit_rate": 0.02,
    "recall": 0.02,
    "precision": 0.02,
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

    def failed(result: dict) -> bool:
        return any(both_judged or not r.startswith("Generation") for r in result["reasons"])

    before = {r["question"]: failed(r) for r in baseline.results}
    newly_failing = [r["question"] for r in current.results if failed(r) and before.get(r["question"]) is False]
    fixed = [r["question"] for r in current.results if not failed(r) and before.get(r["question"]) is True]
    return {
        "baseline_id": str(baseline.id),
        "baseline_label": baseline.label,
        "worse": bool(drops or newly_failing),
        "drops": drops,
        "newly_failing": newly_failing,
        "fixed": fixed,
    }
