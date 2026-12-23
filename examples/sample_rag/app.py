"""A small RAG app that reports to RAGSMITH. Keyword (BM25) retrieval, Groq answers.

Run from the repository root:
    uv run --project backend python examples/sample_rag/app.py "How do refunds work?"
Needs GROQ_API_KEY, LLM_MODEL and RAGSMITH_API_KEY in .env or the environment.
"""

import math
import os
import re
import sys
import time
from collections import Counter
from pathlib import Path

from dotenv import dotenv_values
from groq import Groq

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(ROOT / "sdk"))
import ragsmith  # noqa: E402

QUESTIONS = [
    "Can I get a refund after three weeks?",
    "What happens if I edit a note offline on two devices?",
    "Does Lumen Notes support end-to-end encryption?",
]


def tokens(text):
    return re.findall(r"[a-z0-9]+", text.lower())


def load_chunks():
    return [
        {"content": paragraph.strip(), "source": path.name}
        for path in sorted((HERE / "docs").glob("*.md"))
        for paragraph in path.read_text(encoding="utf-8").split("\n\n")
        if paragraph.strip()
    ]


def retrieve(query, chunks, top_k=3, k1=1.5, b=0.75):
    docs = [Counter(tokens(c["content"])) for c in chunks]
    average = sum(sum(d.values()) for d in docs) / len(docs)
    scored = []
    for chunk, doc in zip(chunks, docs):
        score = 0.0
        for term in set(tokens(query)):
            found = sum(term in d for d in docs)
            idf = math.log(1 + (len(docs) - found + 0.5) / (found + 0.5))
            tf = doc[term]
            score += idf * tf * (k1 + 1) / (tf + k1 * (1 - b + b * sum(doc.values()) / average))
        scored.append({**chunk, "score": round(score, 4)})
    return [c for c in sorted(scored, key=lambda c: -c["score"])[:top_k] if c["score"] > 0]


def main():
    config = {**os.environ, **{k: v for k, v in dotenv_values(ROOT / ".env").items() if v}}
    missing = [n for n in ("GROQ_API_KEY", "LLM_MODEL", "RAGSMITH_API_KEY") if not config.get(n)]
    if missing:
        sys.exit(f"Missing settings: {', '.join(missing)}")
    groq = Groq(api_key=config["GROQ_API_KEY"], timeout=30, max_retries=2)
    tracker = ragsmith.Client(config["RAGSMITH_API_KEY"])
    chunks = load_chunks()

    for question in sys.argv[1:] or QUESTIONS:
        started = time.perf_counter()
        found = retrieve(question, chunks)
        context = "\n\n".join(c["content"] for c in found)
        reply = groq.chat.completions.create(
            model=config["LLM_MODEL"],
            temperature=0,
            messages=[
                {"role": "system", "content": "Answer only from the context. If it is not there, say you don't know."},
                {"role": "user", "content": f"Context:\n{context}\n\nQuestion: {question}"},
            ],
        )
        answer = reply.choices[0].message.content
        run_id = tracker.log_run(
            question,
            answer,
            found,
            model=config["LLM_MODEL"],
            latency_ms=round((time.perf_counter() - started) * 1000, 1),
            input_tokens=reply.usage.prompt_tokens,
            output_tokens=reply.usage.completion_tokens,
            metadata={"retriever": "bm25", "top_k": 3},
        )
        print(f"Q: {question}\nA: {answer}\nrecorded: {run_id or 'no'}\n")


if __name__ == "__main__":
    main()
