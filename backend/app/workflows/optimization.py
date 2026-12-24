"""LangGraph loop that searches for better retrieval settings on a fixed benchmark.

    baseline -> plan -> run -> decide -> plan ... until the budget, a perfect score or no ideas are left

Every experiment is one change to the best settings so far. No LLM is called.
"""

from typing import Callable, TypedDict

from langgraph.graph import END, START, StateGraph

KNOBS = ("chunk_size", "chunk_overlap", "top_k", "method", "headings")
# Which knob to try first for each diagnosed cause.
HINTS = {
    "top_k_too_small": "top_k",
    "missing_relevant_chunk": "top_k",
    "irrelevant_retrieval": "method",
    "poor_chunk_boundaries": "chunk_size",
    "embedding_mismatch": "headings",
}


class State(TypedDict):
    start: dict
    experiments: list[dict]
    best: int
    next: dict | None
    stop: str | None


def neighbours(config: dict) -> list[tuple[str, str, dict]]:
    """(knob, description, new config) for every single change worth trying."""
    size, overlap, k = config["chunk_size"], config["chunk_overlap"], config["top_k"]
    changes = [("top_k", {"top_k": value}) for value in (k + 2, k - 1, k + 1) if 1 <= value <= 10]
    changes += [("method", {"method": m}) for m in ("hybrid", "similarity", "mmr") if m != config["method"]]
    for value in (min(500, size * 2), max(30, size // 2)):
        if value != size:
            changes.append(("chunk_size", {"chunk_size": value, "chunk_overlap": min(overlap, value // 2)}))
    for value in (0, size // 4):
        if value != overlap:
            changes.append(("chunk_overlap", {"chunk_overlap": value}))
    changes.append(("headings", {"headings": not config.get("headings", False)}))
    labels = {"chunk_size": "chunk size", "chunk_overlap": "overlap", "top_k": "chunks retrieved", "method": "method"}
    def describe(knob: str, change: dict) -> str:
        if knob == "headings":
            return "add headings to chunks" if change["headings"] else "remove headings from chunks"
        return f"{labels[knob]} {config[knob]} to {change[knob]}"

    return [(knob, describe(knob, change), config | change) for knob, change in changes]


def rank(summary: dict) -> tuple:
    """Higher is better: find the sources first, then less noise, then less context to pay for."""
    return (summary["recall"] or 0, summary["hit_rate"] or 0, summary["precision"] or 0, -summary["context_tokens"])


def build_graph(evaluate: Callable[[dict], dict], budget: int, causes: list[str], report: Callable[[list], None]):
    preferred = [HINTS[c] for c in causes if c in HINTS]

    def experiment(config: dict, change: str) -> dict:
        try:
            return {"change": change, "config": config, "summary": evaluate(config), "error": None}
        except ValueError as error:  # for example too many chunks
            return {"change": change, "config": config, "summary": None, "error": str(error)}

    def baseline(state: State):
        first = experiment(state["start"], "Baseline") | {"improved": False}
        if first["error"]:
            raise ValueError(first["error"])
        report([first])
        return {"experiments": [first], "best": 0}

    def plan(state: State):
        best = state["experiments"][state["best"]]
        perfect = best["summary"]["recall"] == 1 and best["summary"]["precision"] == 1
        if perfect:
            return {"next": None, "stop": "Every expected source is found with no unrelated chunks"}
        if len(state["experiments"]) > budget:
            return {"next": None, "stop": f"Budget of {budget} experiments used"}
        tried = [e["config"] for e in state["experiments"]]
        options = [o for o in neighbours(best["config"]) if o[2] not in tried]
        options.sort(key=lambda o: preferred.index(o[0]) if o[0] in preferred else len(preferred))
        if not options:
            return {"next": None, "stop": "No untried changes are left"}
        # Rotate between knobs, so one setting cannot use the whole budget.
        counts = {knob: sum(e.get("knob") == knob for e in state["experiments"]) for knob in KNOBS}
        knob, change, config = min(options, key=lambda o: counts[o[0]])
        return {"next": {"knob": knob, "change": change, "config": config}}

    def run(state: State):
        chosen = state["next"]
        result = experiment(chosen["config"], chosen["change"]) | {"knob": chosen["knob"]}
        return {"next": result}

    def decide(state: State):
        result, best = state["next"], state["best"]
        improved = bool(result["summary"]) and rank(result["summary"]) > rank(state["experiments"][best]["summary"])
        experiments = state["experiments"] + [result | {"improved": improved}]
        report(experiments)
        return {"experiments": experiments, "best": len(experiments) - 1 if improved else best}

    graph = StateGraph(State)
    for name, node in (("baseline", baseline), ("plan", plan), ("run", run), ("decide", decide)):
        graph.add_node(name, node)
    graph.add_edge(START, "baseline")
    graph.add_edge("baseline", "plan")
    graph.add_conditional_edges("plan", lambda s: END if s["next"] is None else "run", ["run", END])
    graph.add_edge("run", "decide")
    graph.add_edge("decide", "plan")
    return graph.compile()


def optimize(evaluate, start: dict, budget: int, causes: list[str], report) -> dict:
    state = build_graph(evaluate, budget, causes, report).invoke(
        {"start": start, "experiments": [], "best": 0, "next": None, "stop": None},
        {"recursion_limit": budget * 3 + 10, "run_name": "ragsmith-optimization"},
    )
    return {"experiments": state["experiments"], "best": state["best"], "stop": state["stop"]}
