import os

from app.core.config import Settings
from app.core.tracing import configure_tracing
from tests.test_builder import fakes, upload  # noqa: F401
from tests.test_evaluation import add_set, base  # noqa: F401

HEADER = {"X-Requested-With": "x"}


def test_baseline_flags_worse_run(client, base):  # noqa: F811
    upload(client, base)
    client.post(f"{base}/indexes", json={"name": "v1", "chunk_size": 40, "chunk_overlap": 0})
    index = client.get(f"{base}/indexes").json()[0]
    dataset = add_set(client, base).json()
    body = {"dataset_id": dataset["id"], "index_id": index["id"], "top_k": 5}
    good = client.post(f"{base}/evaluations", json=body).json()
    url = f"{base}/evaluations/{good['id']}"
    assert client.get(f"{url}/regression").json() is None
    assert client.post(f"{url}/baseline", headers=HEADER).json()["is_baseline"]
    assert client.get(f"{url}/regression").json() is None  # nothing to compare with itself

    same = client.post(f"{base}/evaluations", json=body).json()
    report = client.get(f"{base}/evaluations/{same['id']}/regression").json()
    assert report["worse"] is False and report["drops"] == []

    assert client.post(f"{base}/evaluations/{same['id']}/baseline", headers=HEADER).status_code == 200
    assert client.get(url).json()["is_baseline"] is False  # only one baseline per set


def test_compare_reports_drops_and_new_failures():
    from types import SimpleNamespace as Run

    from app.evaluation.regression import compare

    old = Run(id=1, label="a", judged=0, summary={"recall": 1.0}, results=[{"question": "q", "reasons": []}])
    new = Run(
        id=2,
        label="b",
        judged=0,
        summary={"recall": 0.5},
        results=[{"question": "q", "reasons": ["Retrieval: missed"]}],
    )
    report = compare(old, new)
    assert report["worse"] and report["newly_failing"] == ["q"] and report["drops"][0]["metric"] == "recall"
    assert compare(new, old)["fixed"] == ["q"] and compare(new, old)["worse"] is False


def test_tracing_needs_flag_and_key(monkeypatch):
    for name in ("LANGSMITH_TRACING", "LANGSMITH_API_KEY", "LANGSMITH_PROJECT"):
        monkeypatch.setenv(name, "")
    configure_tracing(Settings(_env_file=None, langsmith_tracing=True))
    assert os.environ["LANGSMITH_TRACING"] == "false"
    configure_tracing(Settings(_env_file=None, langsmith_tracing=True, langsmith_api_key="k"))
    assert os.environ["LANGSMITH_TRACING"] == "true"
