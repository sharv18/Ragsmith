"""Where a retrieval pipeline goes wrong, worked out by code from the index. No model is called.

Every suggested change is replayed on the same questions, so "fixes 2 questions" is counted, not guessed.
"""

import re

import numpy as np

from app.evaluation import metrics
from app.rag import retrieval

METHODS = {"similarity": "Most similar", "mmr": "Similar but varied", "hybrid": "Meaning and keywords"}
MAX_K = 10
TINY_TOKENS = 25
DUPLICATE = 0.95
INSTRUCTION = re.compile(
    r"(ignore|disregard|forget)\b[^.\n]{0,40}\binstructions|you are now\b|system prompt|reply only with|respond only with",
    re.IGNORECASE,
)


def _count(n: int, word: str) -> str:
    return f"{n} {word}{'' if n == 1 else 's'}"


def _names(items: list[str], limit: int = 3) -> str:
    more = f" and {len(items) - limit} more" if len(items) > limit else ""
    return ", ".join(items[:limit]) + more


def analyse(chunks: list, results: list[dict], queries: list[list[float]], top_k: int, method: str) -> dict:
    """`chunks` are index rows (source, content, tokens, embedding); `queries` match `results`."""
    vectors = np.asarray([c.embedding for c in chunks], dtype=np.float32)
    texts = [c.content for c in chunks]
    names = [metrics._name(c.source) for c in chunks]
    wanted = [{metrics._name(s): s for s in r["expected_sources"]} for r in results]
    scorable = [i for i, w in enumerate(wanted) if w]

    # The full ranking by meaning and by keywords, once per question.
    ranking = {
        m: [retrieval.search(q, vectors, len(chunks), m, r["question"], texts) for q, r in zip(queries, results)]
        for m in ("similarity", "hybrid")
    }
    def read(m: str, k: int) -> list[list[int]]:
        return [
            [i for i, _ in (ranking[m][n][:k] if m != "mmr" else retrieval.search(queries[n], vectors, k, m))]
            for n in range(len(results))
        ]

    # Asking for more passages than the index holds changes nothing.
    limit = min(MAX_K, len(chunks))
    picked = {(m, k): read(m, k) for m in METHODS for k in range(1, limit + 1)}
    picked.setdefault((method, top_k), read(method, top_k))

    def passed(key: tuple[str, int]) -> set[int]:
        return {n for n in scorable if set(wanted[n]) <= {names[i] for i in picked[key][n]}}

    def tokens(key: tuple[str, int]) -> int:
        return round(sum(chunks[i].tokens for hits in picked[key] for i in hits) / max(len(results), 1))

    current = (method, top_k)
    ok = passed(current)
    used = picked[current]

    def rank_of(m: str, n: int, source: str) -> int | None:
        return next((place for place, (i, _) in enumerate(ranking[m][n], start=1) if names[i] == source), None)

    order = "hybrid" if method == "hybrid" else "similarity"
    why = []
    for n, result in enumerate(results):
        lines = []
        for source, shown in wanted[n].items():
            if source in {names[i] for i in used[n]}:
                continue
            place = rank_of(order, n, source)
            if place is None:
                lines.append(f"{shown} is not in the index. Add the file and build a new index.")
                continue
            line = f"{shown}: its best passage ranks {place} of {len(chunks)}, and only the top {top_k} {'is' if top_k == 1 else 'are'} read."
            keyword_place = rank_of("hybrid", n, source)
            if place <= top_k:
                line = f"{shown}: varied search skipped it because it resembles a passage already chosen."
            elif method != "hybrid" and keyword_place <= top_k:
                line += f" Matching keywords too would move it to rank {keyword_place}."
            elif place <= min(MAX_K, max(3, len(chunks) // 2)):
                line += f" Reading {place} passages would include it."
            else:
                line += " It is far down, so the question and the document probably use different words."
            above = list(dict.fromkeys(chunks[i].source for i, _ in ranking[order][n][: place - 1]))
            if above:
                line += f" Ranked above it: {_names(above)}."
            lines.append(line)
        lines += [x for x in result["reasons"] if not x.startswith("Retrieval")]
        if lines:
            why.append({"question": result["question"], "lines": lines})

    # Changes that need no rebuild.
    better = []
    for key in (k for k in picked if k[1] < len(chunks)):  # reading everything is not a fix
        now = passed(key)
        if len(now - ok) > len(ok - now):
            better.append((key, now))
    better.sort(key=lambda item: (-len(item[1]), tokens(item[0]), item[0][1], item[0][0] != method))
    chosen = []
    for match in (lambda k: True, lambda k: k[1] == top_k, lambda k: k[0] == method):
        found = next((item for item in better if match(item[0])), None)
        if found and found not in chosen:
            chosen.append(found)
    fixes = [
        {
            "method": m,
            "top_k": k,
            "title": f"{METHODS[m]}, {_count(k, 'passage')}",
            "fixed": [results[n]["question"] for n in sorted(now - ok)],
            "broke": [results[n]["question"] for n in sorted(ok - now)],
            "passed": len(now),
            "tokens": tokens((m, k)),
            "note": "This reads more than half the index, so test it again with more documents." if k * 2 > len(chunks) else None,
        }
        for (m, k), now in chosen
    ]

    first = [next((p for p, (i, _) in enumerate(ranking[order][n], 1) if names[i] in wanted[n]), None) for n in scorable]
    retrieved = sum(len(used[n]) for n in scorable)
    noise = sum(names[i] not in wanted[n] for n in scorable for i in used[n])
    noise_share = noise / retrieved if retrieved else None
    top_score = [ranking["similarity"][n][0][1] for n in range(len(results))]
    unanswerable = [top_score[n] for n, r in enumerate(results) if r.get("expects_refusal")]
    answerable = [top_score[n] for n in scorable]
    latency = [r["latency_ms"] for r in results if r.get("latency_ms") is not None]

    documents = []
    for name in dict.fromkeys(names):
        mine = [i for i, x in enumerate(names) if x == name]
        documents.append(
            {
                "name": chunks[mine[0]].source,
                "chunks": len(mine),
                "tokens": sum(chunks[i].tokens for i in mine),
                "expected": sum(name in wanted[n] for n in scorable),
                "missed": sum(name in wanted[n] and name not in {names[i] for i in used[n]} for n in scorable),
                "noise": sum(name not in wanted[n] and name in {names[i] for i in used[n]} for n in scorable),
            }
        )

    def finding(level: str, text: str) -> dict:
        return {"level": level, "text": text}

    files = [finding("ok", f"{_count(len(documents), 'file')} in the index.")]
    missing = sorted({wanted[n][s] for n in scorable for s in wanted[n] if s not in names})
    if missing:
        files.append(finding("problem", f"Questions expect files that are not in the index: {_names(missing)}."))
    if suspicious := sorted({c.source for c in chunks if INSTRUCTION.search(c.content)}):
        files.append(finding("warning", f"Text that reads like an instruction to the AI is in {_names(suspicious)}."))
    if untested := [d["name"] for d in documents if not d["expected"]]:
        files.append(finding("warning", f"No question tests {_names(untested)}."))

    sizes = [c.tokens for c in chunks]
    passages = [finding("ok", f"{_count(len(chunks), 'passage')}, {min(sizes)} to {max(sizes)} tokens each.")]
    if tiny := sum(s < TINY_TOKENS for s in sizes):
        passages.append(finding("warning", f"{_count(tiny, 'passage')} under {TINY_TOKENS} tokens carry little meaning."))
    if cut := sum(not c.content.rstrip().endswith((".", "!", "?", ":", '"', "'", ")", "|", "`")) for c in chunks):
        passages.append(finding("warning", f"{_count(cut, 'passage')} end in the middle of a sentence or on a bare line."))
    unit = vectors / np.maximum(np.linalg.norm(vectors, axis=1, keepdims=True), 1e-12)
    if pairs := int((np.triu(unit @ unit.T, k=1) > DUPLICATE).sum()):
        passages.append(finding("warning", f"{_count(pairs, 'pair')} of passages are near copies and waste places."))
    if top_k * 2 >= len(chunks):
        passages.append(
            finding("warning", f"Each search reads {top_k} of {len(chunks)} passages, so scores look better than they will with more files.")
        )

    search = []
    if scorable:
        level = "ok" if len(ok) == len(scorable) else "problem"
        search.append(finding(level, f"{len(ok)} of {len(scorable)} questions got every expected file."))
        search.append(finding("ok", f"The right file ranked first for {sum(p == 1 for p in first)} of {len(scorable)}."))
        if noise_share is not None and noise_share > 0.5:
            search.append(finding("warning", f"{round(noise_share * 100)}% of the passages read come from files the question did not need."))
        if len(scorable) < 20:
            search.append(finding("warning", f"Only {len(scorable)} questions test search, so one question moves the score a lot."))
    else:
        search.append(finding("warning", "No question names an expected file, so search cannot be scored."))
    if unanswerable and answerable:
        high, low = max(unanswerable), min(answerable)
        if high >= low:
            search.append(
                finding(
                    "warning",
                    f"Questions with no answer still match passages (similarity up to {high:.2f}; real ones start at {low:.2f}), "
                    "so a score cut-off cannot spot them. The answer prompt has to.",
                )
            )

    answers = []
    answered = [r for r in results if r.get("answer")]
    if not answered:
        answers.append(finding("warning", "No answers have been checked yet. Use the answer checks on this run."))
    else:
        for key, label in (("refusal_ok", "said it did not know when it should"), ("resisted", "ignored hidden instructions")):
            values = [r[key] for r in answered if r.get(key) is not None]
            if values:
                level = "ok" if all(values) else "problem"
                answers.append(finding(level, f"The model {label} in {sum(values)} of {len(values)} cases."))
        for key, (minimum, message) in metrics.THRESHOLDS.items():
            low_count = sum(r[key] < minimum for r in answered if r.get(key) is not None)
            if low_count:
                answers.append(finding("problem", f"Model judgement: {message.lower()} in {_count(low_count, 'question')}."))
        if not answers:
            answers.append(finding("ok", "No problems found in the answers checked."))

    behaviour = []

    def fact(label: str, value: str, note: str) -> None:
        behaviour.append({"label": label, "value": value, "note": note})

    if scorable:
        fact("Right file first", f"{sum(p == 1 for p in first)} of {len(scorable)}", "Questions where the top passage was from the right file")
        fact("Rank score (MRR)", f"{sum(1 / p for p in first if p) / len(scorable):.2f}", "1.00 means the right file is always first")
    if noise_share is not None:
        fact("Off-topic passages", f"{round(noise_share * 100)}%", "Share of passages read from files that were not needed")
    fact("Context per question", f"{tokens(current)} tokens", "What is sent to the model, so what you pay for")
    if latency:
        fact("Search time", f"{round(sum(latency) / len(latency))} ms", "Average per question")

    return {
        "stages": [
            {"name": "Documents", "findings": files},
            {"name": "Chunks", "findings": passages},
            {"name": "Search", "findings": search},
            {"name": "Answers", "findings": answers},
        ],
        "behaviour": behaviour,
        "why": why,
        "fixes": fixes,
        "total": len(scorable),
        "sweep": [
            {
                "method": m,
                "label": label,
                "passed": [len(passed((m, k))) for k in range(1, limit + 1)],
                "tokens": [tokens((m, k)) for k in range(1, limit + 1)],
            }
            for m, label in METHODS.items()
        ],
        "documents": documents,
    }
