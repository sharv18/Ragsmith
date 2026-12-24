# RAGSMITH status

## Current phase
Phase 7 (regression checks and tracing): done. Phase 8 not yet planned. Improvement plan step 1 (answer checks, examples/college test set): built, not committed. Baseline partial (Groq daily limit), see examples/college/BASELINE.md.
Also done: planted-fault test of diagnosis (examples/college/DOCTOR.md, diagnoses waiting on Groq limit), hybrid search (kept: recall never below vector search on the college set), sidebar UI (Documents, Ask, Test, Improve, Connect app).
Also done: How it works page (bottom sidebar tab and home page link); explanations removed from the other screens; demo projects hidden with `projects.hidden` (data kept, API answers 404).

## Done
- FastAPI `/api/v1`: health, list/create projects, one error format, request IDs, secret redaction.
- SQLAlchemy `projects` table and Alembic migration `0001`.
- Groq/NVIDIA chat-model factory (`backend/app/llm/provider.py`); live Groq call verified (`openai/gpt-oss-20b`).
- Next.js shell, design tokens, Projects page.
- Project API keys (hashed, revocable), `POST /api/v1/ingest/runs`, stored runs and chunks (migration `0002`).
- Python SDK `sdk/ragsmith` (stdlib only, never raises), sample app `examples/sample_rag`.
- Project page (black on white): Workbench (documents, chunking, indexes, ask), History, Connect your app.
- Evaluate tab: JSON/CSV question sets, retrieval-only benchmark on an index, `Client.evaluate()` for connected apps, run comparison, hit rate / source recall / precision / latency (migration `0004`). Sample set: `examples/sample_rag/benchmark.json`.
- "Score answers": RAGAS faithfulness, answer relevancy and correctness via the configured provider, background progress, resumable, cached (migration `0005`). Failure thresholds 0.7 / 0.5 / 0.5.
- RAG Builder: upload PDF/TXT/MD, chunk preview, local embeddings (`bge-small-en-v1.5`, `backend/.models`), immutable indexes, similarity/MMR retrieval, Groq answers saved as query runs (migration `0003`).

- Failed questions have an Investigate button: LangGraph graph (`backend/app/workflows/diagnosis.py`) with code-collected evidence, 3 read-only tools for retrieval failures, structured hypotheses and a citation check with one retry (migration `0006`).

- Find better retrieval settings: a LangGraph loop (`backend/app/workflows/optimization.py`) changes one setting at a time within a budget, on in-memory indexes, with no LLM calls (migration `0007`). Embedding models are not compared, and there is no held-out question set.

- Baseline per question set with regression warnings (`backend/app/evaluation/regression.py`, migration `0008`); SDK results include `regression` for CI. No trend chart.

## Decisions
- Modular monolith; local PostgreSQL; Python 3.12 via `uv`.
- No Docker until Phase 7. pgvector added when first needed.
- Frontend proxies `/api` to the backend (no CORS). Both bind to 127.0.0.1.

## Layout
`backend/app/{api,core,db,schemas,services,llm}`, `backend/migrations`, `backend/tests`, `frontend/src/{app,components,lib}`, `sdk/`, `examples/sample_rag`, `.env` at the root.

## Run (PowerShell)
1. Copy `.env.example` to `.env` and fill it in; create the `ragsmith` database.
2. In `backend`: `uv run alembic upgrade head`, then `uv run uvicorn app.main:app --port 8000`
3. In `frontend`: `npm run dev`
4. Sample app: put a key from the UI in `.env` as `RAGSMITH_API_KEY`, then `uv run --project backend python examples/sample_rag/app.py`
5. Tests: `uv run pytest` in `backend`; `npm run lint` and `npm run build` in `frontend`.

## Known limitations
- PostgreSQL 17 runs locally (port 5432); migrations `0001`-`0008` applied. Unit tests use SQLite.
- `.env` values override environment variables.
- Diagnosis has no checkpointing or human-approval interrupts yet, and runs inside the request. LangSmith tracing is wired (`LANGSMITH_*` in `.env`, off by default) but not tested with a real key.
- No authentication: local use only.
- Judged scores are model judgements, can vary or be wrong, and use provider rate limit. NVIDIA judging is untested.
- Vectors are stored as arrays and searched in Python (fine up to 5,000 chunks; no pgvector).
- No OCR; chunk text positions can be off for documents with heavily repeated text.
- A free host may lack memory for the local embedding model.
- SDK is synchronous (3 s timeout), is not installable as a package yet, and does not retry.
- No LangChain/LlamaIndex adapters; no deleting of runs or projects.
- NVIDIA calls have no timeout or retry settings yet.

## Next
Plan Phase 8 (reports, export, Docker, deployment).

## Roadmap (restructured 2026-12-24)
1. Foundation (done)
2. RAG integration (done)
3. RAG Builder: upload, chunk, embed, retrieve, ask; UI upgrade (done)
4. Evaluation engine, for built and connected RAGs
5. Diagnosis (LangGraph)
6. Optimization: compare chunking/retrieval/embedding settings on the same benchmark
7. Observability and regression
8. Reports, export, Docker, deployment
