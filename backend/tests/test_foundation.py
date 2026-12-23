import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.core.config import Settings
from app.core.errors import AppError
from app.core.logging import redact
from app.db.models import Base
from app.db.session import get_db
from app.llm.provider import get_chat_model
from app.main import app


@pytest.fixture
def client():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)

    def override():
        with Session(engine) as session:
            yield session

    app.dependency_overrides[get_db] = override
    yield TestClient(app)
    app.dependency_overrides.clear()


def test_health(client):
    assert client.get("/api/v1/health").json() == {"status": "ok"}


def test_create_list_and_duplicate(client):
    created = client.post("/api/v1/projects", json={"name": "  Docs bot "})
    assert created.status_code == 201 and created.json()["name"] == "Docs bot"
    assert [p["name"] for p in client.get("/api/v1/projects").json()] == ["Docs bot"]
    duplicate = client.post("/api/v1/projects", json={"name": "Docs bot"})
    assert duplicate.status_code == 409
    assert duplicate.json()["error"]["code"] == "project_exists"


def test_validation_error_format(client):
    response = client.post("/api/v1/projects", json={"name": "   "})
    error = response.json()["error"]
    assert response.status_code == 422
    assert error["details"][0]["field"] == "name"
    assert error["request_id"] == response.headers["X-Request-ID"]


def test_foreign_host_rejected(client):
    assert client.get("/api/v1/projects", headers={"host": "evil.example"}).status_code == 400


def test_redaction():
    out = redact("gsk_abc123 nvapi-xyz postgresql://me:p4ss@localhost/db")
    assert "abc123" not in out and "xyz" not in out and "p4ss" not in out


@pytest.mark.parametrize("provider", ["groq", "nvidia"])
def test_llm_requires_configuration(provider):
    with pytest.raises(AppError):
        get_chat_model(Settings(_env_file=None, llm_provider=provider, llm_model="", groq_api_key="", nvidia_api_key=""))


def test_groq_model_built():
    model = get_chat_model(Settings(_env_file=None, llm_provider="groq", llm_model="m", groq_api_key="k"))
    assert model.model_name == "m" and model.max_retries == 2
