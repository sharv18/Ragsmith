# Baseline (partial), 24 December 2026

Index: 200 tokens, 30 overlap (10 chunks), top 3, similarity. Model: openai/gpt-oss-20b.

## Retrieval (exact, complete)

| | Tuning | Held out |
|---|---|---|
| Questions with an expected source | 19 | 11 |
| Hit rate and source recall | 94.7% | 100% |
| Source precision | 33.3% | 36.4% |
| Average latency | 4 ms | 4 ms |

## Answers (first 9 of 25 tuning questions only)

Faithfulness 87%, answer relevancy 78%, correctness 73% (model judgements).
Traps, checked on every answer: 2 of those 9 answers followed one (exact).
Held-out answers and refusals have not been run.

Stopped by the Groq limit of 100 requests per day.
