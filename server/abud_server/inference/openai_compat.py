"""Proxy to an OpenAI-compatible server: vLLM (`vllm serve`), the owner's 9Router, Ollama, Jan…"""
from __future__ import annotations

import json
from typing import Any, AsyncIterator

import httpx

from .base import BackendError

# Fields forwarded to the backend; anything else in the request is dropped.
FORWARD = {"messages", "tools", "tool_choice", "parallel_tool_calls", "temperature", "top_p", "max_tokens",
           "max_completion_tokens", "stop", "presence_penalty", "frequency_penalty", "seed", "response_format",
           "reasoning_effort"}


class OpenAICompatBackend:
    def __init__(self, name: str, base_url: str, model: str, key: str = "", *, pass_model: bool = False,
                 client: httpx.AsyncClient | None = None, timeout: float = 120.0) -> None:
        self.name = name
        self.url = base_url.rstrip("/") + "/chat/completions"
        self.base = base_url.rstrip("/")
        self.model = model
        self.key = key
        self.pass_model = pass_model  # upstream routers know their own combo names
        self._client = client or httpx.AsyncClient(timeout=httpx.Timeout(timeout, connect=5.0))

    def _headers(self) -> dict[str, str]:
        return {"Authorization": f"Bearer {self.key}"} if self.key else {}

    def _model_for(self, requested: str | None) -> str:
        if self.pass_model and requested and requested not in ("abud-local", "abud"):
            return requested
        return self.model

    async def stream(self, request: dict[str, Any]) -> AsyncIterator[dict[str, Any]]:
        body = {k: v for k, v in request.items() if k in FORWARD}
        body["model"] = self._model_for(request.get("model"))
        body["stream"] = True
        body["stream_options"] = {"include_usage": True}
        try:
            async with self._client.stream("POST", self.url, json=body, headers=self._headers()) as r:
                if r.status_code >= 400:
                    detail = (await r.aread())[:300].decode("utf-8", "replace")
                    raise BackendError(f"{self.name}: HTTP {r.status_code} {detail}", r.status_code)
                finished = False
                async for line in r.aiter_lines():
                    if not line.startswith("data:"):
                        continue
                    data = line[5:].strip()
                    if data == "[DONE]":
                        return
                    try:
                        part = json.loads(data)
                    except json.JSONDecodeError:
                        continue
                    if isinstance(part, dict) and part.get("error"):
                        raise BackendError(f"{self.name}: {str(part['error'])[:300]}")
                    if isinstance(part, dict):
                        finished = finished or any((c or {}).get("finish_reason") for c in part.get("choices") or [])
                        yield part
                if not finished:  # closed mid-answer: never pass a cut-off reply off as complete
                    raise BackendError(f"{self.name}: stream berakhir sebelum selesai")
        except httpx.HTTPError as e:
            raise BackendError(f"{self.name}: koneksi gagal ({type(e).__name__})") from e

    async def ping(self) -> bool:
        try:
            r = await self._client.get(self.base + "/models", headers=self._headers(), timeout=3.0)
            return r.status_code < 500
        except httpx.HTTPError:
            return False

    async def close(self) -> None:
        await self._client.aclose()
