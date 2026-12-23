import pytest
from langchain_core.language_models.fake_chat_models import FakeListChatModel

from app.rag import embeddings, retrieval
from app.services import builder

WORDS = ["refund", "sync", "encrypt"]
UPLOAD = {"X-Requested-With": "ragsmith"}


@pytest.fixture(autouse=True)
def fakes(monkeypatch):
    vector = lambda text: [float(text.lower().count(w)) + 0.01 for w in WORDS]
    monkeypatch.setattr(embeddings, "count_tokens", lambda text: len(text.split()))
    monkeypatch.setattr(embeddings, "embed_documents", lambda texts: [vector(t) for t in texts])
    monkeypatch.setattr(embeddings, "embed_query", vector)
    monkeypatch.setattr(builder, "get_chat_model", lambda: FakeListChatModel(responses=["14 days"]))


@pytest.fixture
def base(client):
    project = client.post("/api/v1/projects", json={"name": "p"}).json()["id"]
    return f"/api/v1/projects/{project}"


def upload(client, base, name="a.md", data=None, headers=UPLOAD):
    text = data or ("refund policy " * 40 + "\n\n" + "sync rules " * 40).encode()
    return client.post(f"{base}/documents", files={"file": (name, text)}, headers=headers)


def test_upload_build_ask(client, base):
    document = upload(client, base).json()
    preview = client.post(
        f"{base}/preview", json={"document_id": document["id"], "chunk_size": 40, "chunk_overlap": 10}
    ).json()
    assert len(preview["chunks"]) > 2
    assert all(c["start"] >= 0 and c["tokens"] <= 40 for c in preview["chunks"])

    created = client.post(f"{base}/indexes", json={"name": "v1", "chunk_size": 40, "chunk_overlap": 10})
    assert created.status_code == 202
    index = client.get(f"{base}/indexes").json()[0]
    assert index["status"] == "ready" and index["embedded_count"] == index["chunk_count"] == len(preview["chunks"])

    run = client.post(f"{base}/indexes/{index['id']}/ask", json={"question": "refund?", "top_k": 2}).json()
    assert run["answer"] == "14 days" and "refund" in run["chunks"][0]["content"]
    assert run["metadata"]["top_k"] == 2
    assert client.get(f"{base}/runs").json()["total"] == 1
    assert client.delete(f"{base}/indexes/{index['id']}").status_code == 200


def test_rejects_bad_uploads(client, base):
    assert upload(client, base, headers={}).status_code == 422
    assert upload(client, base, "a.exe").status_code == 400
    assert upload(client, base, "a.pdf", b"not a pdf").status_code == 400
    assert upload(client, base, "a.txt", b"\xff\xfe\xfa").status_code == 400
    assert upload(client, base).status_code == 201
    assert upload(client, base).status_code == 409


def test_index_needs_documents_and_sane_overlap(client, base):
    body = {"name": "v", "chunk_size": 100, "chunk_overlap": 10}
    assert client.post(f"{base}/indexes", json=body).status_code == 409
    assert client.post(f"{base}/indexes", json={**body, "chunk_overlap": 60}).status_code == 422


def test_mmr_prefers_diversity():
    vectors = [[0.8, 0.6], [0.8, 0.6], [0.7, -0.714]]
    assert [i for i, _ in retrieval.search([1, 0], vectors, 2, "similarity")] == [0, 1]
    assert [i for i, _ in retrieval.search([1, 0], vectors, 2, "mmr")] == [0, 2]
