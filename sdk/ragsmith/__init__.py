"""Send RAG query executions to RAGSMITH. Standard library only."""

import json
import logging
import urllib.error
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
        self._url = base_url.rstrip("/") + "/api/v1/ingest/runs"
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
