# RAGSMITH status

## Current phase
Phase 1 (foundation): complete.

## Done
- FastAPI `/api/v1`: health, list/create projects, one error format, request IDs, secret redaction.
- SQLAlchemy `projects` table and Alembic migration `0001`.
- Groq/NVIDIA chat-model factory (`backend/app/llm/provider.py`); live Groq call verified (`openai/gpt-oss-20b`).
- Next.js shell, design tokens, Projects page.

## Decisions
- Modular monolith; local PostgreSQL; Python 3.12 via `uv`.
- No Docker until Phase 7. pgvector added when first needed.
- Frontend proxies `/api` to the backend (no CORS). Both bind to 127.0.0.1.

## Layout
`backend/app/{api,core,db,schemas,services,llm}`, `backend/migrations`, `backend/tests`, `frontend/src/{app,components,lib}`, `.env` at the root.

## Run (PowerShell)
1. Copy `.env.example` to `.env` and fill it in; create the `ragsmith` database.
2. In `backend`: `uv run alembic upgrade head`, then `uv run uvicorn app.main:app --port 8000`
3. In `frontend`: `npm run dev`
4. Tests: `uv run pytest` in `backend`; `npm run lint` and `npm run build` in `frontend`.

## Known limitations
- PostgreSQL 17 runs locally (port 5432); migration `0001` applied. Unit tests use SQLite.
- `.env` values override environment variables.
- No authentication: local use only.
- NVIDIA calls have no timeout or retry settings yet.

## Next
Phase 2 plan awaiting approval.
