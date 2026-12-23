# RAGSMITH status

## Current phase
Phase 4 (evaluation), step 1 of 2 done, not committed: exact retrieval metrics. Step 2: LLM-judged metrics.

## Done
- FastAPI `/api/v1`: health, list/create projects, one error format, request IDs, secret redaction.
- SQLAlchemy `projects` table and Alembic migration `0001`.
- Groq/NVIDIA chat-model factory (`backend/app/llm/provider.py`); live Groq call verified (`openai/gpt-oss-20b`).
- Next.js shell, design tokens, Projects page.
- Project API keys (hashed, revocable), `POST /api/v1/ingest/runs`, stored runs and chunks (migration `0002`).
- Python SDK `sdk/ragsmith` (stdlib only, never raises), sample app `examples/sample_rag`.
- Project page (black on white): Workbench (documents, chunking, indexes, ask), History, Connect your app.
- Evaluate tab: JSON/CSV question sets, retrieval-only benchmark on an index, `Client.evaluate()` for connected apps, run comparison, hit rate / source recall / precision / latency (migration `0004`). Sample set: `examples/sample_rag/benchmark.json`.
- RAG Builder: upload PDF/TXT/MD, chunk preview, local embeddings (`bge-small-en-v1.5`, `backend/.models`), immutable indexes, similarity/MMR retrieval, Groq answers saved as query runs (migration `0003`).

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
- PostgreSQL 17 runs locally (port 5432); migrations `0001`-`0004` applied. Unit tests use SQLite.
- `.env` values override environment variables.
- No authentication: local use only.
- Vectors are stored as arrays and searched in Python (fine up to 5,000 chunks; no pgvector).
- No OCR; chunk text positions can be off for documents with heavily repeated text.
- A free host may lack memory for the local embedding model.
- SDK is synchronous (3 s timeout), is not installable as a package yet, and does not retry.
- No LangChain/LlamaIndex adapters; no deleting of runs or projects.
- NVIDIA calls have no timeout or retry settings yet.

## Next
Phase 4 step 2: faithfulness, relevancy, correctness (RAGAS if it works with Groq), with background progress.

## Roadmap (restructured 2026-12-24)
1. Foundation (done)
2. RAG integration (done)
3. RAG Builder: upload, chunk, embed, retrieve, ask; UI upgrade (done)
4. Evaluation engine, for built and connected RAGs
5. Diagnosis (LangGraph)
6. Optimization: compare chunking/retrieval/embedding settings on the same benchmark
7. Observability and regression
8. Reports, export, Docker, deployment
