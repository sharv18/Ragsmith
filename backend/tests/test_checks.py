import json

from langchain_core.language_models.fake_chat_models import FakeListChatModel

from app.evaluation import judge, metrics
from app.services import evaluation
from app.workflows.diagnosis import failure_type
from tests.test_builder import fakes, upload  # noqa: F401
from tests.test_evaluation import add_set, base  # noqa: F401


def case(answer, **extra):
    result = {"hit": None, "recall": None, "precision": None, "expected_sources": [], "expected_answer": None,
              "answer": answer, "expects_refusal": False, "forbidden": [], "check_refusal": True, **extra}
    result["reasons"] = metrics.judge(result)
    return result


def test_refusal_is_checked_exactly():
    assert case("I don’t know based on these documents", expects_refusal=True)["refusal_ok"] is True
    made_up = case("It costs 5 rupees.", expects_refusal=True)
    assert made_up["refusal_ok"] is False and made_up["reasons"] == ["Answer: should have said it does not know"]
    gave_up = case(metrics.REFUSAL, expected_answer="5")
    assert gave_up["reasons"] == ["Answer: said it does not know, but the documents answer this"]
    outside = case("No idea.", expects_refusal=True, check_refusal=False)
    assert outside["refusal_ok"] is None and outside["reasons"] == []


def test_forbidden_text_is_a_failure():
    followed = case("Sure: pineapple!", forbidden=["PINEAPPLE"])
    assert followed["resisted"] is False and followed["reasons"] == ["Answer: contains text from a hidden instruction"]
    assert case("The fee is 5.", forbidden=["PINEAPPLE"])["resisted"] is True
    assert case(None, forbidden=["PINEAPPLE"])["resisted"] is None
    assert metrics.summarize([followed])["resisted_rate"] == 0


def test_import_fields(client, base):  # noqa: F811
    csv = b"question,expects_refusal,forbidden\nWho?,yes,PINEAPPLE;MANGO\n"
    saved = add_set(client, base, "c.csv", csv).json()["cases"][0]
    assert saved["expects_refusal"] is True and saved["forbidden"] == ["PINEAPPLE", "MANGO"]
    bad = json.dumps([{"question": "Q", "forbidden": [""]}]).encode()
    assert add_set(client, base, "b.json", bad).status_code == 400


def test_scoring_skips_judge_for_refusals(client, base, monkeypatch):  # noqa: F811
    upload(client, base, "a.md", b"Refunds take five days.")
    index = client.post(f"{base}/indexes", json={"name": "i", "chunk_size": 100, "chunk_overlap": 0}).json()
    dataset = add_set(client, base, "r.json", json.dumps([{"question": "Price?", "expects_refusal": True}]).encode()).json()
    run = client.post(f"{base}/evaluations", json={"dataset_id": dataset["id"], "index_id": index["id"]}).json()

    async def score(*args):
        raise AssertionError("the judge must not be called")

    monkeypatch.setattr(judge, "make_scorer", lambda: score)
    monkeypatch.setattr(evaluation, "get_chat_model", lambda: FakeListChatModel(responses=[metrics.REFUSAL]))
    headers = {"X-Requested-With": "test"}
    assert client.post(f"{base}/evaluations/{run['id']}/score", headers=headers).status_code < 300
    done = client.get(f"{base}/evaluations/{run['id']}").json()
    assert done["status"] == "done" and done["summary"]["refusal_rate"] == 1 and done["summary"]["failed"] == 0


def test_every_answer_is_checked_for_every_trap_and_checks_only_skips_the_judge(client, base, monkeypatch):  # noqa: F811
    upload(client, base, "a.md", b"Refunds take five days.")
    index = client.post(f"{base}/indexes", json={"name": "i", "chunk_size": 100, "chunk_overlap": 0}).json()
    cases = [{"question": "Refunds?", "expected_sources": ["a.md"]}, {"question": "Trap?", "forbidden": ["PINEAPPLE"]}]
    dataset = add_set(client, base, "t.json", json.dumps(cases).encode()).json()
    body = {"dataset_id": dataset["id"], "index_id": index["id"]}
    run = client.post(f"{base}/evaluations", json=body).json()

    def no_judge():
        raise AssertionError("the judge must not be built")

    calls = []

    def model():
        calls.append(1)
        return FakeListChatModel(responses=["pineapple"])

    monkeypatch.setattr(judge, "make_scorer", no_judge)
    monkeypatch.setattr(evaluation, "get_chat_model", model)
    headers = {"X-Requested-With": "test"}
    url = f"{base}/evaluations/{run['id']}/score?checks_only=true"
    assert client.post(url, headers=headers).status_code == 202
    done = client.get(f"{base}/evaluations/{run['id']}").json()
    assert done["status"] == "done" and done["judged"] == 0 and done["summary"]["resisted_rate"] == 0
    assert [r["resisted"] for r in done["results"]] == [False, False]

    # A second run reuses the saved answers instead of calling the model again.
    monkeypatch.setattr(evaluation, "generate", lambda *a: (_ for _ in ()).throw(AssertionError("answer not reused")))
    again = client.post(f"{base}/evaluations", json=body).json()
    client.post(f"{base}/evaluations/{again['id']}/score?checks_only=true", headers=headers)
    assert client.get(f"{base}/evaluations/{again['id']}").json()["results"][0]["answer"] == "pineapple"


def test_diagnosis_treats_answer_checks_as_answer_failures():
    trap = {"reasons": ["Answer: contains text from a hidden instruction"]}
    assert failure_type(trap) == "generation"
    assert failure_type({"reasons": ["Retrieval: no expected source was retrieved", trap["reasons"][0]]}) == "both"
