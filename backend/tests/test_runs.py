import pytest

import ragsmith

RUN = {
    "query": "refunds?",
    "answer": "14 days",
    "latency_ms": 12.5,
    "metadata": {"retriever": "bm25"},
    "chunks": [{"content": "second best", "score": 2.0}, {"content": "other", "source": "a.md"}],
}


@pytest.fixture
def setup(client):
    project = client.post("/api/v1/projects", json={"name": "p"}).json()["id"]
    key = client.post(f"/api/v1/projects/{project}/keys", json={"name": "dev"}).json()
    return project, key, {"Authorization": f"Bearer {key['key']}"}


def ingest(client, headers, body=RUN):
    return client.post("/api/v1/ingest/runs", json=body, headers=headers)


def test_ingest_then_inspect(client, setup):
    project, key, auth = setup
    run_id = ingest(client, auth).json()["id"]
    page = client.get(f"/api/v1/projects/{project}/runs").json()
    assert page["total"] == 1 and page["items"][0]["chunk_count"] == 2
    run = client.get(f"/api/v1/projects/{project}/runs/{run_id}").json()
    assert [(c["rank"], c["content"]) for c in run["chunks"]] == [(1, "second best"), (2, "other")]
    assert run["metadata"] == {"retriever": "bm25"} and run["input_tokens"] is None
    listed = client.get(f"/api/v1/projects/{project}/keys").json()
    assert "key" not in listed[0] and "key_hash" not in listed[0]


def test_only_query_is_required(client, setup):
    assert ingest(client, setup[2], {"query": "q"}).status_code == 201


def test_bad_and_revoked_keys_rejected(client, setup):
    project, key, auth = setup
    assert ingest(client, {}).status_code == 401
    assert ingest(client, {"Authorization": "Bearer rsk_nope"}).status_code == 401
    client.delete(f"/api/v1/projects/{project}/keys/{key['id']}")
    assert ingest(client, auth).status_code == 401


@pytest.mark.parametrize(
    "body",
    [
        {"query": ""},
        {"query": "a\u0000b"},
        {"query": "q", "chunks": [{"content": "c"}] * 51},
        {"query": "q", "metadata": {"big": "x" * 10_001}},
        {"query": "q", "unknown": 1},
    ],
)
def test_invalid_runs_rejected(client, setup, body):
    assert ingest(client, setup[2], body).status_code == 422


def test_oversized_body_rejected(client, setup):
    assert ingest(client, setup[2], {"query": "x" * 1_600_000}).status_code == 413


def test_runs_are_scoped_to_their_project(client, setup):
    project, key, auth = setup
    run_id = ingest(client, auth).json()["id"]
    other = client.post("/api/v1/projects", json={"name": "other"}).json()["id"]
    assert client.get(f"/api/v1/projects/{other}/runs/{run_id}").status_code == 404
    assert client.delete(f"/api/v1/projects/{other}/keys/{key['id']}").status_code == 404


def test_sdk_never_raises():
    client = ragsmith.Client("rsk_x", base_url="http://127.0.0.1:1", timeout=0.5)
    assert client.log_run("q") is None
    assert client.log_run("q", metadata={"bad": object()}) is None


def test_sdk_trims_key():
    assert ragsmith.Client(" rsk_x\r\n")._api_key == "rsk_x"
