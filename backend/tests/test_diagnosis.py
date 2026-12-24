from types import SimpleNamespace

from langchain_core.messages import AIMessage

from app.workflows.diagnosis import Corpus, Diagnosis, Hypothesis, diagnose_result
from tests.test_builder import fakes  # noqa: F401  (fake embeddings)


class StubModel:
    """Calls one tool, then cites a missing ID first and a real one on the retry."""

    def __init__(self):
        self.diagnoses, self.turns = 0, 0

    def bind_tools(self, tools):
        def invoke(messages):
            self.turns += 1
            call = {"name": "search_whole_index", "args": {"query": "refund"}, "id": f"c{self.turns}"}
            return AIMessage("", tool_calls=[call] if self.turns == 1 else [])

        return SimpleNamespace(invoke=invoke)

    def with_structured_output(self, schema, include_raw):
        def invoke(messages):
            self.diagnoses += 1
            cited = ["E99"] if self.diagnoses == 1 else ["E1"]
            h = Hypothesis(cause="top_k_too_small", explanation="x", evidence=cited, experiment="y")
            return {"parsed": Diagnosis(hypotheses=[h]), "raw": AIMessage("")}

        return SimpleNamespace(invoke=invoke)


def result(reason):
    return {
        "question": "refund?",
        "reasons": [reason],
        "chunks": [{"source": "a.md", "score": 0.5, "content": "c"}],
        "expected_sources": ["b.md"],
    }


def corpus():
    chunk = SimpleNamespace(source="b.md", content="refund", embedding=[1.0, 0.0, 0.0])
    return Corpus([chunk], top_k=1, method="similarity")


def test_retrieval_failure_uses_tools_and_rejects_bad_citations():
    model = StubModel()
    report = diagnose_result(model, corpus(), result("Retrieval: no expected source was retrieved"))
    assert report["failure_type"] == "retrieval" and model.diagnoses == 2 and report["rejected"] == 1
    assert [h["evidence"] for h in report["hypotheses"]] == [["E1"]]
    assert any(e["kind"] == "tool" for e in report["evidence"])
    assert any("ranks 1 of 1" in e["text"] for e in report["evidence"])


def test_answer_failure_skips_the_investigation():
    model = StubModel()
    report = diagnose_result(model, corpus(), result("Generation (model judgement): unsupported"))
    assert report["failure_type"] == "generation" and model.turns == 0
