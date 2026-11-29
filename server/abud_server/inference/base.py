from __future__ import annotations

import time
import uuid
from typing import Any, AsyncIterator, Protocol


class BackendError(Exception):
    def __init__(self, message: str, status: int | None = None) -> None:
        super().__init__(message)
        self.status = status


class ChatBackend(Protocol):
    """Yields OpenAI `chat.completion.chunk` dicts for an OpenAI-style request."""

    name: str
    model: str

    def stream(self, request: dict[str, Any]) -> AsyncIterator[dict[str, Any]]: ...
    async def ping(self) -> bool: ...
    async def close(self) -> None: ...


def chunk(model: str, delta: dict[str, Any] | None = None, finish: str | None = None, cid: str | None = None,
          usage: dict[str, Any] | None = None) -> dict[str, Any]:
    out: dict[str, Any] = {
        "id": cid or "chatcmpl-" + uuid.uuid4().hex[:24],
        "object": "chat.completion.chunk",
        "created": int(time.time()),
        "model": model,
        "choices": [] if delta is None and finish is None else [{"index": 0, "delta": delta or {}, "finish_reason": finish}],
    }
    if usage:
        out["usage"] = usage
    return out


def assemble(chunks: list[dict[str, Any]], model: str) -> dict[str, Any]:
    """Turns streamed chunks into one `chat.completion` (for stream=false callers)."""
    text = ""
    finish = None
    usage = None
    calls: dict[int, dict[str, Any]] = {}
    for c in chunks:
        usage = c.get("usage") or usage
        for ch in c.get("choices") or []:
            d = ch.get("delta") or {}
            if isinstance(d.get("content"), str):
                text += d["content"]
            for t in d.get("tool_calls") or []:
                i = int(t.get("index", 0))
                cur = calls.setdefault(i, {"id": "", "type": "function", "function": {"name": "", "arguments": ""}})
                cur["id"] += t.get("id") or ""
                fn = t.get("function") or {}
                cur["function"]["name"] += fn.get("name") or ""
                cur["function"]["arguments"] += fn.get("arguments") or ""
            finish = ch.get("finish_reason") or finish
    message: dict[str, Any] = {"role": "assistant", "content": text}
    if calls:
        message["tool_calls"] = [calls[i] for i in sorted(calls)]
    out = {
        "id": chunks[0]["id"] if chunks else "chatcmpl-" + uuid.uuid4().hex[:24],
        "object": "chat.completion",
        "created": int(time.time()),
        "model": model,
        "choices": [{"index": 0, "message": message, "finish_reason": finish or ("tool_calls" if calls else "stop")}],
    }
    if usage:
        out["usage"] = usage
    return out
