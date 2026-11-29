"""Vector memory: pgvector (PostgreSQL) when ABUD_DATABASE_URL is set, otherwise in memory.

Schema: one table, rows keyed by (namespace, id). Cosine distance with an HNSW
index (pgvector >= 0.5). Namespaces keep owners/devices/purposes apart, e.g.
"owner:chats" or "owner:notes".
"""
from __future__ import annotations

import json
import logging
import math
import re
from dataclasses import dataclass, field
from typing import Any, Protocol

log = logging.getLogger("abud.vectors")

NAMESPACE_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9:_.-]{0,63}$")
ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9:_.@/-]{0,127}$")


@dataclass
class Record:
    id: str
    text: str
    metadata: dict[str, Any] = field(default_factory=dict)


@dataclass
class Hit:
    id: str
    text: str
    metadata: dict[str, Any]
    score: float  # cosine similarity, 1 = identical


class VectorStore(Protocol):
    name: str
    dim: int

    async def upsert(self, namespace: str, records: list[Record], vectors: list[list[float]]) -> int: ...
    async def search(self, namespace: str, vector: list[float], k: int, where: dict[str, Any] | None = None) -> list[Hit]: ...
    async def delete(self, namespace: str, ids: list[str] | None) -> int: ...
    async def count(self, namespace: str) -> int: ...
    async def ping(self) -> bool: ...
    async def close(self) -> None: ...


def _cos(a: list[float], b: list[float]) -> float:
    dot = sum(x * y for x, y in zip(a, b))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(y * y for y in b))
    return dot / (na * nb) if na and nb else 0.0


def _matches(meta: dict[str, Any], where: dict[str, Any] | None) -> bool:
    return not where or all(meta.get(k) == v for k, v in where.items())


class MemoryVectorStore:
    name = "memory"

    def __init__(self, dim: int) -> None:
        self.dim = dim
        self._rows: dict[str, dict[str, tuple[Record, list[float]]]] = {}

    async def upsert(self, namespace: str, records: list[Record], vectors: list[list[float]]) -> int:
        ns = self._rows.setdefault(namespace, {})
        for r, v in zip(records, vectors):
            ns[r.id] = (r, v)
        return len(records)

    async def search(self, namespace: str, vector: list[float], k: int, where: dict[str, Any] | None = None) -> list[Hit]:
        rows = self._rows.get(namespace, {}).values()
        scored = [Hit(r.id, r.text, r.metadata, _cos(vector, v)) for r, v in rows if _matches(r.metadata, where)]
        scored.sort(key=lambda h: h.score, reverse=True)
        return scored[:k]

    async def delete(self, namespace: str, ids: list[str] | None) -> int:
        ns = self._rows.get(namespace, {})
        if ids is None:
            n = len(ns)
            self._rows.pop(namespace, None)
            return n
        return sum(1 for i in ids if ns.pop(i, None) is not None)

    async def count(self, namespace: str) -> int:
        return len(self._rows.get(namespace, {}))

    async def ping(self) -> bool:
        return True

    async def close(self) -> None:
        return None


def _vec_literal(v: list[float]) -> str:
    return "[" + ",".join(repr(float(x)) for x in v) + "]"


class PgVectorStore:
    """psycopg 3 async pool + pgvector. Vectors are sent as text literals cast to ::vector."""

    name = "pgvector"

    def __init__(self, url: str, dim: int, table: str = "abud_memory") -> None:
        if not re.fullmatch(r"[a-z_][a-z0-9_]{0,40}", table):
            raise ValueError("invalid table name")
        self.url = url
        self.dim = dim
        self.table = table
        self._conn = None

    async def open(self) -> None:
        import psycopg

        self._conn = await psycopg.AsyncConnection.connect(self.url, autocommit=True)
        async with self._conn.cursor() as cur:
            await cur.execute("CREATE EXTENSION IF NOT EXISTS vector")
            await cur.execute(
                f"""CREATE TABLE IF NOT EXISTS {self.table} (
                    namespace text NOT NULL,
                    id text NOT NULL,
                    text text NOT NULL,
                    metadata jsonb NOT NULL DEFAULT '{{}}'::jsonb,
                    embedding vector({self.dim}) NOT NULL,
                    updated_at timestamptz NOT NULL DEFAULT now(),
                    PRIMARY KEY (namespace, id))"""
            )
            await cur.execute(
                f"CREATE INDEX IF NOT EXISTS {self.table}_hnsw ON {self.table} USING hnsw (embedding vector_cosine_ops)"
            )
            await cur.execute(f"CREATE INDEX IF NOT EXISTS {self.table}_meta ON {self.table} USING gin (metadata)")
            # Refuse to mix dimensions: a different embedding model needs its own table.
            await cur.execute(
                "SELECT atttypmod FROM pg_attribute WHERE attrelid = %s::regclass AND attname = 'embedding'",
                (self.table,),
            )
            row = await cur.fetchone()
            if row and row[0] not in (-1, self.dim):
                raise RuntimeError(
                    f"table {self.table} stores {row[0]}-dim vectors but the embedder makes {self.dim}; "
                    "set ABUD_VECTOR_TABLE to a new table or re-embed"
                )

    async def _c(self):
        """The shared connection, reopened if PostgreSQL restarted."""
        if self._conn is None or self._conn.closed:
            import psycopg

            self._conn = await psycopg.AsyncConnection.connect(self.url, autocommit=True)
        return self._conn

    async def upsert(self, namespace: str, records: list[Record], vectors: list[list[float]]) -> int:
        async with (await self._c()).cursor() as cur:
            await cur.executemany(
                f"""INSERT INTO {self.table} (namespace, id, text, metadata, embedding, updated_at)
                    VALUES (%s, %s, %s, %s::jsonb, %s::vector, now())
                    ON CONFLICT (namespace, id) DO UPDATE SET text = EXCLUDED.text,
                      metadata = EXCLUDED.metadata, embedding = EXCLUDED.embedding, updated_at = now()""",
                [(namespace, r.id, r.text, json.dumps(r.metadata, ensure_ascii=False), _vec_literal(v))
                 for r, v in zip(records, vectors)],
            )
        return len(records)

    async def search(self, namespace: str, vector: list[float], k: int, where: dict[str, Any] | None = None) -> list[Hit]:
        sql = f"SELECT id, text, metadata, 1 - (embedding <=> %s::vector) AS score FROM {self.table} WHERE namespace = %s"
        args: list[Any] = [_vec_literal(vector), namespace]
        if where:
            sql += " AND metadata @> %s::jsonb"
            args.append(json.dumps(where, ensure_ascii=False))
        sql += " ORDER BY embedding <=> %s::vector LIMIT %s"
        args += [_vec_literal(vector), k]
        async with (await self._c()).cursor() as cur:
            await cur.execute(sql, args)
            rows = await cur.fetchall()
        return [Hit(r[0], r[1], r[2] or {}, float(r[3])) for r in rows]

    async def delete(self, namespace: str, ids: list[str] | None) -> int:
        async with (await self._c()).cursor() as cur:
            if ids is None:
                await cur.execute(f"DELETE FROM {self.table} WHERE namespace = %s", (namespace,))
            else:
                await cur.execute(f"DELETE FROM {self.table} WHERE namespace = %s AND id = ANY(%s)", (namespace, ids))
            return cur.rowcount

    async def count(self, namespace: str) -> int:
        async with (await self._c()).cursor() as cur:
            await cur.execute(f"SELECT count(*) FROM {self.table} WHERE namespace = %s", (namespace,))
            row = await cur.fetchone()
        return int(row[0]) if row else 0

    async def ping(self) -> bool:
        try:
            async with (await self._c()).cursor() as cur:
                await cur.execute("SELECT 1")
            return True
        except Exception:  # noqa: BLE001
            return False

    async def close(self) -> None:
        if self._conn is not None:
            await self._conn.close()
            self._conn = None


async def make_store(url: str, dim: int, table: str = "abud_memory") -> VectorStore:
    if not url:
        return MemoryVectorStore(dim)
    store = PgVectorStore(url, dim, table)
    await store.open()
    return store
