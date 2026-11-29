from __future__ import annotations

import os
import sys
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from abud_server.app import Services, create_app  # noqa: E402
from abud_server.cache import MemoryCache  # noqa: E402
from abud_server.config import Settings  # noqa: E402
from abud_server.embeddings import CachedEmbedder, HashEmbedder  # noqa: E402
from abud_server.hub import ModelHub  # noqa: E402
from abud_server.inference import BackendError, ChatRouter, chunk  # noqa: E402
from abud_server.vectors import MemoryVectorStore  # noqa: E402

TOKEN = "t" * 43
AUTH = {"Authorization": f"Bearer {TOKEN}"}


class FakeBackend:
    def __init__(self, name: str, pieces=("Halo", " Bos"), fail: str | None = None, fail_after: int | None = None,
                 echo_system: bool = False) -> None:
        self.name = name
        self.model = f"{name}-model"
        self.pieces = pieces
        self.fail = fail
        self.fail_after = fail_after
        self.echo_system = echo_system
        self.calls: list[dict[str, Any]] = []

    async def stream(self, request: dict[str, Any]):
        self.calls.append(request)
        if self.fail:
            raise BackendError(self.fail, 503)
        pieces = self.pieces
        if self.echo_system:
            system = next((m["content"] for m in request["messages"] if m["role"] == "system"), "")
            pieces = ("Dari catatan: ", system.split("Catatan:\n", 1)[-1])
        cid = None
        for i, p in enumerate(pieces):
            if self.fail_after is not None and i == self.fail_after:
                raise BackendError("putus", 500)
            c = chunk(self.model, {"content": p}, cid=cid)
            cid = c["id"]
            yield c
        yield chunk(self.model, {}, finish="stop", cid=cid)
        yield chunk(self.model, cid=cid, usage={"prompt_tokens": 5, "completion_tokens": 2, "total_tokens": 7})

    async def ping(self) -> bool:
        return not self.fail

    async def close(self) -> None:
        return None


def make_services(backends=None, hub: ModelHub | None = None) -> Services:
    settings = Settings(token=TOKEN, max_body_bytes=200_000)
    cache = MemoryCache()
    embedder = CachedEmbedder(HashEmbedder(64), cache, 3600, "hash64")
    return Services(settings, cache, MemoryVectorStore(64), embedder,
                    ChatRouter(list(backends if backends is not None else [FakeBackend("vllm")])), hub or ModelHub())


@pytest.fixture
def make_client():
    clients = []

    def factory(**kw) -> tuple[TestClient, Services]:
        svc = make_services(**kw)
        c = TestClient(create_app(services=svc))
        c.__enter__()
        clients.append(c)
        return c, svc

    yield factory
    for c in clients:
        c.__exit__(None, None, None)


def env(name: str) -> str:
    return os.environ.get(name, "").strip()
