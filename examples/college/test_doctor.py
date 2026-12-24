"""Plant known faults, let RAGSMITH diagnose the failures they cause, and count correct causes.

Run from backend/ with the API running and the college test project set up:
    uv run python ../examples/college/test_doctor.py
Retrieval runs are free. Each diagnosis uses model requests; finished ones are kept, so run it again
after a rate limit. Questions that already fail without the fault are left out.
"""

import sys
import time
from pathlib import Path

import httpx

HERE = Path(__file__).parent
PROJECT = "Hillcrest College (test set)"
NO_DOC_PROJECT = "Hillcrest College (missing document)"
REMOVED = "library.md"
api = httpx.Client(base_url="http://127.0.0.1:8000/api/v1", headers={"X-Requested-With": "doctor"}, timeout=300)


def ok(response):
    if response.is_error:
        sys.exit(f"{response.request.url.path}: {response.status_code} {response.text[:200]}")
    return response.json()


def project(name):
    found = next((p for p in ok(api.get("/projects")) if p["name"] == name), None)
    return f"/projects/{(found or ok(api.post('/projects', json={'name': name})))['id']}"


def datasets(base):
    sets = {d["name"]: d for d in ok(api.get(f"{base}/datasets"))}
    for name in ("tuning", "heldout"):
        if name not in sets:
            data = (HERE / f"{name}.json").read_bytes()
            sets[name] = ok(api.post(f"{base}/datasets", files={"file": (f"{name}.json", data)}))
    return sets


def index(base, name, size, overlap):
    found = next((i for i in ok(api.get(f"{base}/indexes")) if i["name"] == name), None)
    if not found:
        ok(api.post(f"{base}/indexes", json={"name": name, "chunk_size": size, "chunk_overlap": overlap}))
    while (found := next(i for i in ok(api.get(f"{base}/indexes")) if i["name"] == name))["status"] == "building":
        time.sleep(1)
    return found["id"]


def benchmark(base, dataset, index_id, top_k):
    """Reuse an earlier identical run, so saved diagnoses stay attached to it."""
    wanted = {"dataset_id": dataset["id"], "index_id": index_id, "top_k": top_k}
    name = next(i["name"] for i in ok(api.get(f"{base}/indexes")) if i["id"] == index_id)
    label = f"{name}, top {top_k} similar"
    for run in ok(api.get(f"{base}/evaluations")):
        if run["dataset_name"] == dataset["name"] and run["label"] == label and not run["judged"]:
            full = ok(api.get(f"{base}/evaluations/{run['id']}"))
            if not any(r["answer"] for r in full["results"]):
                return full
    return ok(api.post(f"{base}/evaluations", json=wanted))


def main():
    base = project(PROJECT)
    healthy_index = index(base, "200 tokens, 30 overlap", 200, 30)
    other = project(NO_DOC_PROJECT)
    have = {d["filename"] for d in ok(api.get(f"{other}/documents"))}
    for doc in sorted((HERE / "docs").glob("*.md")):
        if doc.name != REMOVED and doc.name not in have:
            ok(api.post(f"{other}/documents", files={"file": (doc.name, doc.read_bytes())}))

    faults = [
        ("only 1 chunk retrieved", "top_k_too_small", base, healthy_index, 1),
        ("tiny chunks", "poor_chunk_boundaries", base, index(base, "planted: 30 tokens", 30, 0), 3),
        ("document missing", "missing_relevant_chunk", other, index(other, "200 tokens, 30 overlap", 200, 30), 3),
    ]
    cases = []
    for split, set_name in (("development", "tuning"), ("hidden", "heldout")):
        healthy = benchmark(base, datasets(base)[set_name], healthy_index, 3)
        fine = {r["question"] for r in healthy["results"] if not r["reasons"]}
        for fault, expected, where, index_id, top_k in faults:
            run = benchmark(where, datasets(where)[set_name], index_id, top_k)
            broken = [r for r in run["results"] if r["reasons"] and r["question"] in fine]
            print(f"{split}: {fault}: {len(broken)} new failures")
            cases += [(split, fault, expected, where, run["id"], r) for r in broken[:2]]

    rows, limited = [], False
    for split, fault, expected, where, run_id, result in cases:
        path = f"{where}/evaluations/{run_id}/diagnoses"
        saved = next((d for d in ok(api.get(path)) if d["case_id"] == result["case_id"]), None)
        if not saved and not limited:
            response = api.post(f"{path}/{result['case_id']}")
            limited = response.status_code == 429
            saved = None if limited else ok(response)
        causes = [h["cause"] for h in saved["hypotheses"]] if saved else None
        rows.append((split, fault, expected, result["question"], causes))

    lines = ["# Testing the doctor", "", "Each fault was planted on purpose, with the correct cause fixed in advance.", ""]
    for split in ("development", "hidden"):
        done = [r for r in rows if r[0] == split and r[4] is not None]
        total = sum(r[0] == split for r in rows)
        first = sum(bool(r[4]) and r[4][0] == r[2] for r in done)
        anywhere = sum(r[2] in r[4] for r in done)
        lines.append(f"- {split}: {len(done)} of {total} diagnosed; right cause first in {first}, listed in {anywhere}")
    lines += ["", "| Set | Planted fault | Correct cause | Question | Diagnosed causes |", "|---|---|---|---|---|"]
    lines += [f"| {s} | {f} | {e} | {q} | {', '.join(c) if c else 'not run yet'} |" for s, f, e, q, c in rows]
    (HERE / "DOCTOR.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("\n".join(lines[4:6]), "\nstopped by the rate limit" if limited else "")


main()
