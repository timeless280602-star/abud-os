"""Cache layer: Redis when ABUD_REDIS_URL is set, otherwise an in-process LRU with TTL.

Only derived data is cached (embeddings, deterministic chat answers, hub
catalog). Nothing in the cache is the only copy of anything, so a cache that
is down simply means a slower answer, never a failed one.
"""
from __future__ import annotations

import hashlib
import json
import logging
import time
from collections import OrderedDict
from typing import Any, Protocol

log = logging.getLogger("abud.cache")


def cache_key(kind: str, payload: Any) -> str:
    raw = json.dumps(payload, sort_keys=True, ensure_ascii=False, separators=(",", ":"))
    return f"abud:{kind}:" + hashlib.sha256(raw.encode("utf-8")).hexdigest()


class Cache(Protocol):
    name: str

    async def get(self, key: str) -> Any | None: ...
    async def set(self, key: str, value: Any, ttl: int) -> None: ...
    async def get_many(self, keys: list[str]) -> list[Any | None]: ...
    async def ping(self) -> bool: ...
    async def close(self) -> None: ...


class MemoryCache:
    name = "memory"

    def __init__(self, max_items: int = 5000, clock=time.monotonic) -> None:
        self._data: OrderedDict[str, tuple[float, str]] = OrderedDict()
        self._max = max_items
        self._clock = clock

    async def get(self, key: str) -> Any | None:
        item = self._data.get(key)
        if item is None:
            return None
        expires, raw = item
        if expires and expires < self._clock():
            self._data.pop(key, None)
            return None
        self._data.move_to_end(key)
        return json.loads(raw)

    async def set(self, key: str, value: Any, ttl: int) -> None:
        self._data[key] = (self._clock() + ttl if ttl > 0 else 0.0, json.dumps(value, ensure_ascii=False))
        self._data.move_to_end(key)
        while len(self._data) > self._max:
            self._data.popitem(last=False)

    async def get_many(self, keys: list[str]) -> list[Any | None]:
        return [await self.get(k) for k in keys]

    async def ping(self) -> bool:
        return True

    async def close(self) -> None:
        self._data.clear()


class RedisCache:
    """redis-py asyncio client. Errors are logged and treated as a miss."""

    name = "redis"

    def __init__(self, url: str) -> None:
        import redis.asyncio as redis  # MIT-licensed client; speaks RESP to Redis or Valkey

        self._r = redis.from_url(url, decode_responses=True, socket_timeout=2, socket_connect_timeout=2)

    async def get(self, key: str) -> Any | None:
        try:
            raw = await self._r.get(key)
        except Exception as e:  # noqa: BLE001 - a cache must never break a request
            log.warning("redis get failed: %s", e)
            return None
        return None if raw is None else json.loads(raw)

    async def set(self, key: str, value: Any, ttl: int) -> None:
        try:
            await self._r.set(key, json.dumps(value, ensure_ascii=False), ex=ttl if ttl > 0 else None)
        except Exception as e:  # noqa: BLE001
            log.warning("redis set failed: %s", e)

    async def get_many(self, keys: list[str]) -> list[Any | None]:
        if not keys:
            return []
        try:
            raws = await self._r.mget(keys)
        except Exception as e:  # noqa: BLE001
            log.warning("redis mget failed: %s", e)
            return [None] * len(keys)
        return [None if r is None else json.loads(r) for r in raws]

    async def ping(self) -> bool:
        try:
            return bool(await self._r.ping())
        except Exception:  # noqa: BLE001
            return False

    async def close(self) -> None:
        try:
            await self._r.aclose()
        except Exception:  # noqa: BLE001
            pass


async def make_cache(url: str) -> Cache:
    if not url:
        return MemoryCache()
    cache = RedisCache(url)
    if await cache.ping():
        return cache
    log.warning("Redis at ABUD_REDIS_URL is not reachable; using the in-process cache")
    await cache.close()
    return MemoryCache()
