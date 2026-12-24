"""LLM-as-a-judge metrics (RAGAS). These are model judgements, not measurements."""

import logging
import os

from app.core.config import get_settings
from app.core.errors import AppError
from app.rag import embeddings

os.environ.setdefault("RAGAS_DO_NOT_TRACK", "true")  # no usage telemetry from RAGAS
log = logging.getLogger(__name__)

BASE_URLS = {"groq": "https://api.groq.com/openai/v1", "nvidia": "https://integrate.api.nvidia.com/v1"}
FATAL = (401, 403, 404, 429)  # stop the job instead of failing every question


def make_scorer():
    """Return `async score(question, answer, contexts, reference) -> (scores, errors)`."""
    from openai import AsyncOpenAI
    from ragas.embeddings.base import BaseRagasEmbedding
    from ragas.llms import llm_factory
    from ragas.metrics.collections import AnswerCorrectness, AnswerRelevancy, Faithfulness

    class Local(BaseRagasEmbedding):
        def embed_text(self, text, **kwargs):
            return embeddings.embed_query(text)

        async def aembed_text(self, text, **kwargs):
            return self.embed_text(text)

    s = get_settings()
    key = (s.groq_api_key if s.llm_provider == "groq" else s.nvidia_api_key).get_secret_value()
    if not key or not s.llm_model:
        raise AppError("llm_not_configured", "Set LLM_MODEL and the provider API key in .env", 503)
    client = AsyncOpenAI(api_key=key, base_url=BASE_URLS[s.llm_provider], max_retries=6, timeout=60)
    llm = llm_factory(s.llm_model, client=client, temperature=0, max_tokens=2048)
    faithfulness = Faithfulness(llm=llm)
    relevancy = AnswerRelevancy(llm=llm, embeddings=Local(), strictness=1)
    correctness = AnswerCorrectness(llm=llm, embeddings=Local())

    async def score(question, answer, contexts, reference):
        calls = {"relevancy": lambda: relevancy.ascore(user_input=question, response=answer)}
        if contexts:
            calls["faithfulness"] = lambda: faithfulness.ascore(
                user_input=question, response=answer, retrieved_contexts=contexts
            )
        if reference:
            calls["correctness"] = lambda: correctness.ascore(user_input=question, response=answer, reference=reference)
        scores = {"faithfulness": None, "relevancy": None, "correctness": None}
        errors = []
        for name, call in calls.items():
            try:
                value = float((await call()).value)
                scores[name] = round(value, 4) if value == value else None  # NaN means no score
            except Exception as error:
                if is_fatal(error):
                    raise
                log.warning("Judge failed for %s: %s", name, type(error).__name__)
                errors.append(f"{name} could not be scored")
        return scores, errors

    return score


def is_fatal(error: BaseException) -> bool:
    """RAGAS/instructor wrap provider errors, so follow the cause chain."""
    while error is not None:
        if getattr(error, "status_code", None) in FATAL:
            return True
        error = error.__cause__ or error.__context__
    return False
