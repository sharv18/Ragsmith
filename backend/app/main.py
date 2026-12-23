import logging
import uuid

from fastapi import FastAPI, Request
from sqlalchemy.exc import OperationalError, ProgrammingError
from starlette.middleware.trustedhost import TrustedHostMiddleware

from app.api.routes import router
from app.api.runs import router as runs_router
from app.core.errors import error_response, register_error_handlers
from app.core.logging import request_id, setup_logging

setup_logging()
log = logging.getLogger("app")

app = FastAPI(title="RAGSMITH API")
# No authentication yet: accept local hostnames only (blocks DNS rebinding).
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost", "testserver"])
register_error_handlers(app)
app.include_router(router)
app.include_router(runs_router)

MAX_BODY_BYTES = 1_500_000


@app.middleware("http")
async def limit_body(request: Request, call_next):
    if request.method == "POST":
        length = request.headers.get("content-length", "")
        if not length.isdigit():
            return error_response(411, "length_required", "Content-Length is required")
        if int(length) > MAX_BODY_BYTES:
            return error_response(413, "payload_too_large", f"Request body exceeds {MAX_BODY_BYTES} bytes")
    return await call_next(request)


@app.middleware("http")
async def add_request_id(request: Request, call_next):
    token = request_id.set(uuid.uuid4().hex[:12])
    try:
        try:
            response = await call_next(request)
        except (OperationalError, ProgrammingError):
            log.exception("Database error")
            response = error_response(503, "database_unavailable", "Database is unreachable or not migrated")
        except Exception:
            log.exception("Unhandled error")
            response = error_response(500, "internal_error", "Unexpected server error")
        response.headers["X-Request-ID"] = request_id.get()
        return response
    finally:
        request_id.reset(token)
