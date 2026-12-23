from langchain_core.language_models import BaseChatModel

from app.core.config import Settings, get_settings
from app.core.errors import AppError


def get_chat_model(settings: Settings | None = None) -> BaseChatModel:
    s = settings or get_settings()
    key = (s.groq_api_key if s.llm_provider == "groq" else s.nvidia_api_key).get_secret_value()
    if not key or not s.llm_model:
        raise AppError(
            "llm_not_configured",
            f"Set LLM_MODEL and {s.llm_provider.upper()}_API_KEY in .env",
            503,
        )
    if s.llm_provider == "groq":
        from langchain_groq import ChatGroq

        return ChatGroq(
            model=s.llm_model,
            api_key=key,
            temperature=0,
            timeout=s.llm_timeout_seconds,
            max_retries=s.llm_max_retries,
        )
    from langchain_nvidia_ai_endpoints import ChatNVIDIA

    # ChatNVIDIA takes no timeout/retry arguments here; callers must bound NVIDIA calls.
    return ChatNVIDIA(model=s.llm_model, api_key=key, temperature=0)
