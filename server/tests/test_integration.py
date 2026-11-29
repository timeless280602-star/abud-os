"""Runs against real PostgreSQL+pgvector and Redis when their URLs are given:

    ABUD_TEST_DATABASE_URL=postgresql://abud@127.0.0.1:54329/abud \
    ABUD_TEST_REDIS_URL=redis://127.0.0.1:63799/0 pytest tests/test_integration.py
"""
from __future__ import annotations

import uuid

import pytest
from conftest import AUTH, FakeBackend, env
from fastapi.testclient import TestClient

from abud_server.app import Services, create_app
from abud_server.cache import RedisCache, make_cache
from abud_server.config import Settings
from abud_server.embeddings import CachedEmbedder, HashEmbedder
from abud_server.hub import ModelHub
from abud_server.inference import ChatRouter
from abud_server.vectors import PgVectorStore, Record

DB = env("ABUD_TEST_DATABASE_URL")
REDIS = env("ABUD_TEST_REDIS_URL")
needs_db = pytest.mark.skipif(not DB, reason="ABUD_TEST_DATABASE_URL not set")
needs_redis = pytest.mark.skipif(not REDIS, reason="ABUD_TEST_REDIS_URL not set")


@needs_db
async def test_pgvector_roundtrip_with_hnsw_and_filter():
    table = "t_" + uuid.uuid4().hex[:10]
    store = PgVectorStore(DB, 3, table)
    await store.open()
    try:
        await store.upsert("owner:a", [Record("x", "satu", {"k": "p"}), Record("y", "dua", {"k": "q"})],
                           [[1, 0, 0], [0, 1, 0]])
        await store.upsert("owner:a", [Record("x", "satu baru", {"k": "p"})], [[0.9, 0.1, 0]])  # upsert replaces
        await store.upsert("owner:b", [Record("z", "lain", {})], [[1, 0, 0]])
        hits = await store.search("owner:a", [1, 0, 0], 5)
        assert [h.id for h in hits] == ["x", "y"] and hits[0].text == "satu baru" and hits[0].score > 0.9
        assert [h.id for h in await store.search("owner:a", [1, 0, 0], 5, {"k": "q"})] == ["y"]
        assert await store.count("owner:a") == 2 and await store.count("owner:b") == 1
        assert await store.delete("owner:a", ["y"]) == 1 and await store.delete("owner:a", None) == 1
        idx = await store._conn.execute("SELECT indexdef FROM pg_indexes WHERE tablename = %s", (table,))
        assert any("hnsw" in r[0] and "vector_cosine_ops" in r[0] for r in await idx.fetchall())
        wrong = PgVectorStore(DB, 5, table)
        with pytest.raises(RuntimeError, match="3-dim"):
            await wrong.open()
        await wrong.close()
    finally:
        await store._conn.execute(f"DROP TABLE IF EXISTS {table}")
        await store.close()


@needs_redis
async def test_redis_cache_roundtrip_and_ttl():
    c = await make_cache(REDIS)
    assert isinstance(c, RedisCache)
    k = "abud:test:" + uuid.uuid4().hex
    await c.set(k, {"v": [1, 2]}, 30)
    assert await c.get(k) == {"v": [1, 2]} and await c.get_many([k, k + "x"]) == [{"v": [1, 2]}, None]
    assert 0 < await c._r.ttl(k) <= 30
    await c._r.delete(k)
    await c.close()


async def test_unreachable_redis_falls_back_to_memory():
    c = await make_cache("redis://127.0.0.1:1/0")
    assert c.name == "memory"


@needs_db
@needs_redis
def test_full_server_on_real_pgvector_and_redis():
    import asyncio

    table = "t_" + uuid.uuid4().hex[:10]

    async def build():
        cache = await make_cache(REDIS)
        store = PgVectorStore(DB, 128, table)
        await store.open()
        return cache, store

    cache, store = asyncio.run(build())
    svc = Services(Settings(token=AUTH["Authorization"][7:]), cache, store,
                   CachedEmbedder(HashEmbedder(128), cache, 60, "hash128"),
                   ChatRouter([FakeBackend("vllm", echo_system=True)]), ModelHub())
    with TestClient(create_app(services=svc)) as c:
        assert c.get("/v1/status", headers=AUTH).json()["vectors"] == {"name": "pgvector", "ok": True, "dim": 128}
        items = [{"id": "kunci", "text": "Kunci cadangan rumah ada di laci meja kerja"},
                 {"id": "dokter", "text": "Jadwal dokter gigi tanggal 12 Desember"}]
        c.post("/v1/memory/upsert", headers=AUTH, json={"namespace": "owner:notes", "items": items})
        rag = c.post("/v1/rag", headers=AUTH, json={"namespace": "owner:notes", "question": "di mana kunci cadangan rumah?", "k": 1}).json()
        assert rag["sources"][0]["id"] == "kunci" and "laci meja" in rag["answer"]
        body = {"temperature": 0, "messages": [{"role": "user", "content": "uji cache redis " + table}]}
        assert c.post("/v1/chat/completions", headers=AUTH, json=body).headers["x-abud-cache"] == "miss"
        assert c.post("/v1/chat/completions", headers=AUTH, json=body).headers["x-abud-cache"] == "hit"

    async def cleanup():
        await (await store._c()).execute(f"DROP TABLE IF EXISTS {table}")
        await store.close()
        await cache.close()

    asyncio.run(cleanup())
