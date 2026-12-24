import logging
import os

from app.core.config import Settings

log = logging.getLogger(__name__)


def configure_tracing(settings: Settings) -> None:
    """Send LangChain and LangGraph traces to LangSmith only when explicitly turned on.

    Traces contain questions and document text, so the default is off.
    """
    key = settings.langsmith_api_key.get_secret_value()
    enabled = settings.langsmith_tracing and bool(key)
    os.environ["LANGSMITH_TRACING"] = "true" if enabled else "false"
    if enabled:
        os.environ["LANGSMITH_API_KEY"] = key
        os.environ["LANGSMITH_PROJECT"] = settings.langsmith_project
        log.info("LangSmith tracing is on")
    elif settings.langsmith_tracing:
        log.warning("LANGSMITH_TRACING is on but LANGSMITH_API_KEY is empty, so nothing is sent")
