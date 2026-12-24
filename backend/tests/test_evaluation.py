import json

import pytest
from langchain_core.language_models.fake_chat_models import FakeListChatModel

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


def test_score_answers(client, base, monkeypatch):
    from app.evaluation import judge
    from app.services import evaluation

    calls = []

    def make_scorer():
        async def score(question, answer, contexts, reference):
            calls.append(question)
            return {"faithfulness": 0.2, "relevancy": 0.9, "correctness": None}, []

        return score

    monkeypatch.setattr(judge, "make_scorer", make_scorer)
    monkeypatch.setattr(evaluation, "get_chat_model", lambda: FakeListChatModel(responses=["made up"]))
    upload(client, base)
    client.post(f"{base}/indexes", json={"name": "v1", "chunk_size": 40, "chunk_overlap": 0})
    index = client.get(f"{base}/indexes").json()[0]
    dataset = add_set(client, base).json()
    body = {"dataset_id": dataset["id"], "index_id": index["id"]}
    header = {"X-Requested-With": "x"}
    for _ in range(2):  # the second run is served from the cache
        run = client.post(f"{base}/evaluations", json=body).json()
        assert client.post(f"{base}/evaluations/{run['id']}/score", headers=header).status_code == 202
        scored = client.get(f"{base}/evaluations/{run['id']}").json()
        assert scored["status"] == "done" and scored["judged"] == 2
        assert scored["summary"]["faithfulness"] == 0.2 and scored["summary"]["correctness"] is None
        assert scored["results"][0]["answer"] == "made up"
        assert any("Generation" in r for r in scored["results"][0]["reasons"])
    assert len(calls) == 2


def test_rate_limit_is_fatal_through_wrappers():
    from app.evaluation import judge

    inner = Exception("429")
    inner.status_code = 429
    outer = RuntimeError("wrapped")
    outer.__cause__ = inner
    assert judge.is_fatal(outer) and not judge.is_fatal(ValueError("bad json"))
