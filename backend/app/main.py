import logging
import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from sqlalchemy.exc import OperationalError, ProgrammingError
from starlette.middleware.trustedhost import TrustedHostMiddleware

from app.api.builder import router as builder_router
from app.api.evaluation import router as evaluation_router
from app.api.routes import router
from app.api.runs import router as runs_router
from app.core.config import get_settings
from app.core.tracing import configure_tracing
from app.core.errors import error_response, register_error_handlers
from app.core.logging import request_id, setup_logging
from app.db.session import get_engine
from app.services.builder import fail_interrupted_builds
from app.services.evaluation import fail_interrupted_scoring
from app.services.optimization import fail_interrupted

setup_logging()
log = logging.getLogger("app")



@asynccontextmanager
async def lifespan(_: FastAPI):
    configure_tracing(get_settings())
    try:
        fail_interrupted_builds(get_engine())
        fail_interrupted_scoring(get_engine())
        fail_interrupted(get_engine())
    except Exception:
        log.warning("Could not check for interrupted builds; is the database migrated?")
    yield


app = FastAPI(title="RAGSMITH API", lifespan=lifespan)
# No authentication yet: accept local hostnames only (blocks DNS rebinding).
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost", "testserver"])
register_error_handlers(app)
app.include_router(router)
app.include_router(runs_router)
app.include_router(builder_router)
app.include_router(evaluation_router)

MAX_BODY_BYTES = 1_500_000
MAX_UPLOAD_BYTES = 4_100_000


@app.middleware("http")
async def limit_body(request: Request, call_next):
    if request.method == "POST":
        length = request.headers.get("content-length", "")
        if not length.isdigit():
            return error_response(411, "length_required", "Content-Length is required")
        limit = MAX_UPLOAD_BYTES if request.url.path.endswith("/documents") else MAX_BODY_BYTES
        if int(length) > limit:
            return error_response(413, "payload_too_large", f"Request body exceeds {limit} bytes")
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
