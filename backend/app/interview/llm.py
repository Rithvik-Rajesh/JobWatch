"""A small structured-output client for the configured model (local Ollama, or Gemini when a key is set)."""

import json
from typing import Any

import httpx
from pydantic import BaseModel, ValidationError

from app.core.config import get_settings


class LlmUnavailable(Exception):
    """The model is off, unreachable or answered with something unusable."""


def provider() -> str:
    s = get_settings()
    if s.llm_provider == "auto":
        return "gemini" if s.gemini_api_key.get_secret_value() else "ollama"
    return s.llm_provider


async def chat_json[M: BaseModel](
    system: str, user: str, schema: type[M], *, wait_seconds: float | None = None
) -> tuple[M, str]:
    """Ask for JSON matching `schema`. Returns the parsed answer and a label for the model that wrote it."""
    s = get_settings()
    name = provider()
    if name == "disabled" or s.env == "test":
        raise LlmUnavailable("The language model is disabled")
    wait = wait_seconds or max(s.llm_timeout_seconds, 120.0)
    try:
        async with httpx.AsyncClient(timeout=wait) as client:
            if name == "gemini":
                text = await _gemini(client, system, user, schema.model_json_schema())
                label = f"gemini:{s.gemini_model}"
            else:
                text = await _ollama(client, system, user, schema.model_json_schema())
                label = f"ollama:{s.ollama_model}"
        return schema.model_validate(json.loads(text)), label
    except (httpx.HTTPError, KeyError, IndexError, ValueError, ValidationError) as e:
        raise LlmUnavailable(f"{name} did not answer: {str(e)[:200]}") from e


async def _ollama(client: httpx.AsyncClient, system: str, user: str, schema: dict[str, Any]) -> str:
    s = get_settings()
    response = await client.post(
        f"{s.ollama_url.rstrip('/')}/api/chat",
        json={
            "model": s.ollama_model,
            "stream": False,
            "format": schema,
            "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}],
            "options": {"temperature": 0.4},
        },
    )
    response.raise_for_status()
    return response.json()["message"]["content"]


async def _gemini(client: httpx.AsyncClient, system: str, user: str, schema: dict[str, Any]) -> str:
    s = get_settings()
    response = await client.post(
        f"https://generativelanguage.googleapis.com/v1beta/models/{s.gemini_model}:generateContent",
        headers={"x-goog-api-key": s.gemini_api_key.get_secret_value()},
        json={
            "systemInstruction": {"parts": [{"text": system}]},
            "contents": [{"role": "user", "parts": [{"text": user}]}],
            "generationConfig": {
                "temperature": 0.4,
                "responseMimeType": "application/json",
                "responseJsonSchema": schema,
            },
        },
    )
    response.raise_for_status()
    return response.json()["candidates"][0]["content"]["parts"][0]["text"]


async def chat_text(
    system: str, messages: list[dict[str, str]], *, wait_seconds: float | None = None
) -> tuple[str, str]:
    """A free-form reply to a conversation. `messages` alternate {"role": "user" | "assistant", "content": ...}."""
    s = get_settings()
    name = provider()
    if name == "disabled" or s.env == "test":
        raise LlmUnavailable("The language model is disabled")
    wait = wait_seconds or max(s.llm_timeout_seconds, 120.0)
    try:
        async with httpx.AsyncClient(timeout=wait) as client:
            if name == "gemini":
                response = await client.post(
                    f"https://generativelanguage.googleapis.com/v1beta/models/{s.gemini_model}:generateContent",
                    headers={"x-goog-api-key": s.gemini_api_key.get_secret_value()},
                    json={
                        "systemInstruction": {"parts": [{"text": system}]},
                        "contents": [
                            {"role": "model" if m["role"] == "assistant" else "user", "parts": [{"text": m["content"]}]}
                            for m in messages
                        ],
                        "generationConfig": {"temperature": 0.6},
                    },
                )
                response.raise_for_status()
                return response.json()["candidates"][0]["content"]["parts"][0][
                    "text"
                ].strip(), f"gemini:{s.gemini_model}"
            response = await client.post(
                f"{s.ollama_url.rstrip('/')}/api/chat",
                json={
                    "model": s.ollama_model,
                    "stream": False,
                    "messages": [{"role": "system", "content": system}, *messages],
                    "options": {"temperature": 0.6},
                },
            )
            response.raise_for_status()
            return response.json()["message"]["content"].strip(), f"ollama:{s.ollama_model}"
    except (httpx.HTTPError, KeyError, IndexError, ValueError) as e:
        raise LlmUnavailable(f"{name} did not answer: {str(e)[:200]}") from e
