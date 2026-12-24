"""Send RAG query executions to RAGSMITH. Standard library only."""

import json
import logging
import time
import urllib.error
import urllib.parse
import urllib.request

__all__ = ["Client"]

log = logging.getLogger("ragsmith")


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    # Never forward the API key to another location.
    def redirect_request(self, *args, **kwargs):
        return None


class Client:
    def __init__(self, api_key: str, base_url: str = "http://127.0.0.1:8000", timeout: float = 3):
        if not base_url.startswith(("http://", "https://")):
            raise ValueError("base_url must start with http:// or https://")
        self._api_key = api_key.strip()  # copied keys often carry a newline
        self._base = base_url.rstrip("/") + "/api/v1/ingest"
        self._url = self._base + "/runs"
        self._timeout = timeout
        self._opener = urllib.request.build_opener(_NoRedirect)

    def log_run(
        self,
        query: str,
        answer: str | None = None,
        chunks: list[dict] | None = None,
        *,
        model: str | None = None,
        latency_ms: float | None = None,
        input_tokens: int | None = None,
        output_tokens: int | None = None,
        metadata: dict | None = None,
    ) -> str | None:
        """Return the run ID, or None if it could not be recorded. Never raises.

        Each chunk is a dict with "content" and optionally "source", "score" and "metadata".
        The call is synchronous and waits at most about `timeout` seconds.
        """
        payload = {
            "query": query,
            "answer": answer,
            "chunks": chunks or [],
            "model": model,
            "latency_ms": latency_ms,
            "input_tokens": input_tokens,
            "output_tokens": output_tokens,
            "metadata": metadata or {},
        }
        try:
            request = urllib.request.Request(
                self._url,
                data=json.dumps(payload, allow_nan=False).encode(),
                headers={"Authorization": f"Bearer {self._api_key}", "Content-Type": "application/json"},
                method="POST",
            )
            with self._opener.open(request, timeout=self._timeout) as response:
                return json.load(response)["id"]
        except urllib.error.HTTPError as error:
            log.warning("RAGSMITH rejected the run: %s %s", error.code, error.read(500).decode(errors="replace"))
        except Exception as error:
            log.warning("RAGSMITH run not recorded: %s", type(error).__name__)
        return None

    def evaluate(self, dataset: str, rag, label: str = "SDK run") -> dict:
        """Run your app on every question of a set and have RAGSMITH score it.

        `rag(question)` returns {"chunks": [...], "answer": "..."}. Returns the run summary.
        If the set has a baseline, result["regression"]["worse"] says whether this run is worse, for use in CI.
        Unlike log_run this raises on failure, because you asked for a result.
        """
        data = self._call("/datasets/" + urllib.parse.quote(dataset, safe=""))
        results = []
        for case in data["cases"]:
            started = time.perf_counter()
            try:
                output = rag(case["question"])
                result = {"answer": output.get("answer"), "chunks": output.get("chunks") or []}
            except Exception as error:
                result = {"error": type(error).__name__}
            result["latency_ms"] = round((time.perf_counter() - started) * 1000, 1)
            results.append({"case_id": case["id"], **result})
        return self._call("/evaluations", {"dataset_id": data["id"], "label": label, "results": results})

    def _call(self, path: str, payload: dict | None = None) -> dict:
        request = urllib.request.Request(
            self._base + path,
            data=None if payload is None else json.dumps(payload, allow_nan=False).encode(),
            headers={"Authorization": f"Bearer {self._api_key}", "Content-Type": "application/json"},
        )
        try:
            with self._opener.open(request, timeout=30) as response:
                return json.load(response)
        except urllib.error.HTTPError as error:
            raise RuntimeError(f"RAGSMITH {error.code}: {error.read(500).decode(errors='replace')}") from None
