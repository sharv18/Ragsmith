from app.workflows.optimization import neighbours, optimize
from tests.test_builder import fakes, upload  # noqa: F401
from tests.test_evaluation import add_set, base  # noqa: F401

START = {"chunk_size": 100, "chunk_overlap": 10, "top_k": 1, "method": "similarity"}


def summary(config):
    found = min(1.0, config["top_k"] / 3)
    return {"recall": found, "hit_rate": found, "precision": 0.5, "context_tokens": config["top_k"] * 100}


def test_loop_improves_and_respects_budget():
    saved = []
    out = optimize(summary, START, 4, ["top_k_too_small"], saved.append)
    assert len(out["experiments"]) == 5 and "Budget" in out["stop"]
    assert out["experiments"][1]["knob"] == "top_k" and out["experiments"][1]["improved"]
    assert out["experiments"][out["best"]]["config"]["top_k"] >= 3
    assert len({str(e["config"]) for e in out["experiments"]}) == 5 and len(saved) == 5


def test_stops_when_perfect():
    perfect = lambda c: {"recall": 1, "hit_rate": 1, "precision": 1, "context_tokens": 1}
    out = optimize(perfect, START, 5, [], lambda e: None)
    assert len(out["experiments"]) == 1


def test_neighbours_stay_in_limits():
    for _, _, config in neighbours({"chunk_size": 500, "chunk_overlap": 250, "top_k": 10, "method": "mmr"}):
        assert 30 <= config["chunk_size"] <= 500 and config["chunk_overlap"] <= config["chunk_size"] // 2
        assert 1 <= config["top_k"] <= 10


def test_optimize_endpoint(client, base):  # noqa: F811
    upload(client, base)
    client.post(f"{base}/indexes", json={"name": "v1", "chunk_size": 40, "chunk_overlap": 0})
    index = client.get(f"{base}/indexes").json()[0]
    dataset = add_set(client, base).json()
    run = client.post(f"{base}/evaluations", json={"dataset_id": dataset["id"], "index_id": index["id"]}).json()
    url = f"{base}/evaluations/{run['id']}/optimization"
    assert client.get(url).json() is None
    assert client.post(url, json={"budget": 3}).status_code == 202
    done = client.get(url).json()
    assert done["status"] == "done" and len(done["experiments"]) == 4
    assert len(client.get(f"{base}/indexes").json()) == 1  # experiments leave the user's indexes alone
