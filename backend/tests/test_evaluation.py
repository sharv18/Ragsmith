import json

import pytest

import ragsmith
from app.evaluation import metrics
from tests.test_builder import fakes, upload  # noqa: F401  (fixture reuse)

CASES = [
    {"question": "refund?", "expected_sources": ["a.md"]},
    {"question": "sync?", "expected_sources": ["missing.md"]},
]


@pytest.fixture
def base(client):
    project = client.post("/api/v1/projects", json={"name": "p"}).json()["id"]
    return f"/api/v1/projects/{project}"


def add_set(client, base, name="set.json", body=None):
    data = body if body is not None else json.dumps(CASES).encode()
    return client.post(f"{base}/datasets", files={"file": (name, data)}, headers={"X-Requested-With": "x"})


def test_metrics():
    assert metrics.score(["A.md", "b.md"], ["docs/a.md", "c.md"]) == {"hit": True, "recall": 0.5, "precision": 0.5}
    assert metrics.score([], ["a.md"])["hit"] is None
    assert metrics.score(["a.md"], []) == {"hit": False, "recall": 0.0, "precision": 0.0}


def test_evaluate_index(client, base):
    upload(client, base)
    client.post(f"{base}/indexes", json={"name": "v1", "chunk_size": 40, "chunk_overlap": 0})
    index = client.get(f"{base}/indexes").json()[0]
    dataset = add_set(client, base).json()
    body = {"dataset_id": dataset["id"], "index_id": index["id"], "top_k": 2}
    run = client.post(f"{base}/evaluations", json=body).json()
    assert run["summary"]["questions"] == 2 and run["summary"]["failed"] == 1
    assert run["summary"]["hit_rate"] == 0.5
    assert client.get(f"{base}/evaluations/{run['id']}").json()["results"][1]["reasons"]
    assert client.delete(f"{base}/datasets/{dataset['id']}").status_code == 200
    assert client.get(f"{base}/evaluations").json()[0]["dataset_name"] == "set"


def test_csv_and_bad_files(client, base):
    csv = b"question,expected_answer,expected_sources\nq1,,a.md; b.md\n"
    assert add_set(client, base, "c.csv", csv).json()["cases"][0]["expected_sources"] == ["a.md", "b.md"]
    for name, body in [("x.json", b"{"), ("y.json", b"[]"), ("z.json", b'[{"nope": 1}]'), ("w.txt", b"q")]:
        assert add_set(client, base, name, body).status_code == 400


def test_sdk_evaluate(client, base):
    dataset = add_set(client, base).json()
    key = client.post(f"{base}/keys", json={"name": "k"}).json()["key"]
    sdk = ragsmith.Client(key)

    def call(path, payload=None):  # route the SDK through the test app
        headers = {"Authorization": f"Bearer {key}"}
        url = "/api/v1/ingest" + path
        response = client.get(url, headers=headers) if payload is None else client.post(url, json=payload, headers=headers)
        assert response.status_code < 300, response.text
        return response.json()

    sdk._call = call

    def rag(question):
        if question == "sync?":
            raise KeyError("boom")
        return {"chunks": [{"content": "c", "source": "a.md"}], "answer": "ok"}

    summary = sdk.evaluate(dataset["name"], rag)["summary"]
    assert summary["failed"] == 1 and summary["scored"] == 1
