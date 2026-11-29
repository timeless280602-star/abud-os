"""Ordered fallback over chat backends, like the desktop's provider router:
switch to the next backend only while nothing has been streamed yet."""
from __future__ import annotations

import logging
from typing import Any, AsyncIterator

from .base import BackendError, ChatBackend

log = logging.getLogger("abud.inference")


class NoBackend(Exception):
    def __init__(self, reasons: list[str]) -> None:
        super().__init__("; ".join(reasons) or "tidak ada backend inferensi yang dikonfigurasi")
        self.reasons = reasons


class ChatRouter:
    def __init__(self, backends: list[ChatBackend]) -> None:
        self.backends = backends
        self.last_backend: str | None = None

    def names(self) -> list[str]:
        return [b.name for b in self.backends]

    async def stream(self, request: dict[str, Any], prefer: str | None = None) -> AsyncIterator[tuple[str, dict[str, Any]]]:
        order = sorted(self.backends, key=lambda b: 0 if b.name == prefer else 1) if prefer else self.backends
        reasons: list[str] = []
        for backend in order:
            started = False
            try:
                async for part in backend.stream(request):
                    started = True
                    self.last_backend = backend.name
                    yield backend.name, part
                if started:
                    return
                reasons.append(f"{backend.name}: respons kosong")
            except BackendError as e:
                if started:
                    raise
                log.warning("backend %s failed before streaming: %s", backend.name, e)
                reasons.append(str(e))
        raise NoBackend(reasons)

    async def close(self) -> None:
        for b in self.backends:
            try:
                await b.close()
            except Exception:  # noqa: BLE001
                pass
