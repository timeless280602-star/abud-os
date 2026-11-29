"""ABUD Server HTTP API (FastAPI, MIT).

OpenAI-compatible where it can be (/v1/chat/completions, /v1/embeddings,
/v1/models) so the desktop app, 9Router-style clients and LangChain can all use
it; ABUD-specific routes under /v1/memory, /v1/rag and /v1/hub.
"""
from __future__ import annotations

import os

# Orchestration must never phone home. Set before langchain_core is imported.
os.environ["LANGSMITH_TRACING"] = "false"
os.environ["LANGCHAIN_TRACING_V2"] = "false"

import hmac
import json
import logging
import time
from contextlib import asynccontextmanager
from dataclasses import asdict, dataclass, field
from typing import Any, AsyncIterator, Literal, Optional

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel, ConfigDict, Field, field_validator

from . import __version__
from .cache import Cache, cache_key, make_cache
from .config import Settings
from .embeddings import CachedEmbedder, Embedder, make_embedder
from .hub import ModelHub, catalog
from .inference import ChatBackend, ChatRouter, NoBackend, assemble, chunk
from .vectors import ID_RE, NAMESPACE_RE, Record, VectorStore, make_store

log = logging.getLogger("abud.server")


@dataclass
class Services:
    settings: Settings
    cache: Cache
    store: VectorStore
    embedder: Embedder
    router: ChatRouter
    hub: ModelHub
    started: float = field(default_factory=time.time)

    async def close(self) -> None:
        await self.router.close()
        await self.store.close()
        await self.cache.close()


async def build_services(s: Settings) -> Services:
    from .inference.openai_compat import OpenAICompatBackend

    cache = await make_cache(s.redis_url)
    hf_cache = os.environ.get("HF_HUB_CACHE") or None
    inner = make_embedder(s.embed_backend, s.embed_model, s.embed_dim, s.embed_url, s.embed_key, hf_cache)
    embedder = CachedEmbedder(inner, cache, s.cache_ttl * 30, s.embed_model if inner.name != "hash" else f"hash{inner.dim}")
    table = os.environ.get("ABUD_VECTOR_TABLE", "abud_memory")
    try:
        store = await make_store(s.database_url, embedder.dim, table)
    except Exception as e:  # noqa: BLE001 - the server still serves chat without a database
        log.error("pgvector unavailable (%s); vector memory falls back to RAM until restart", e)
        from .vectors import MemoryVectorStore

        store = MemoryVectorStore(embedder.dim)
    backends: list[ChatBackend] = []
    for name in s.chat_order:
        if name == "vllm" and s.vllm_url:
            backends.append(OpenAICompatBackend("vllm", s.vllm_url, s.vllm_model, s.vllm_key, timeout=s.request_timeout))
        elif name == "upstream" and s.upstream_url:
            backends.append(OpenAICompatBackend("upstream", s.upstream_url, s.upstream_model, s.upstream_key,
                                                pass_model=True, timeout=s.request_timeout))
        elif name == "transformers" and s.transformers_model:
            try:
                from .inference.hf_local import TransformersChatBackend

                backends.append(TransformersChatBackend(s.transformers_model, s.transformers_device, hf_cache))
            except Exception as e:  # noqa: BLE001 - torch missing or model not downloaded
                log.error("transformers backend disabled: %s", e)
    return Services(s, cache, store, embedder, ChatRouter(backends), ModelHub(hf_cache))


# ---------- request models ----------

class ChatRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")
    model: str = Field("abud-local", max_length=160)
    messages: list[dict[str, Any]] = Field(min_length=1, max_length=400)
    stream: bool = False
    tools: Optional[list[dict[str, Any]]] = Field(None, max_length=128)
    tool_choice: Any = None
    parallel_tool_calls: Optional[bool] = None
    temperature: Optional[float] = Field(None, ge=0, le=2)
    top_p: Optional[float] = Field(None, gt=0, le=1)
    max_tokens: Optional[int] = Field(None, ge=1, le=32768)
    max_completion_tokens: Optional[int] = Field(None, ge=1, le=32768)
    stop: Optional[list[str] | str] = None
    seed: Optional[int] = None
    response_format: Optional[dict[str, Any]] = None
    reasoning_effort: Optional[str] = Field(None, max_length=16)
    backend: Optional[Literal["vllm", "transformers", "upstream"]] = None  # ABUD extension: preferred backend

    @field_validator("messages")
    @classmethod
    def check_roles(cls, v: list[dict[str, Any]]) -> list[dict[str, Any]]:
        for m in v:
            if m.get("role") not in ("system", "user", "assistant", "tool", "developer"):
                raise ValueError("role pesan tidak dikenal")
        return v


class EmbeddingRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")
    model: str = Field("abud-embed", max_length=160)
    input: str | list[str]
    input_type: Literal["query", "passage"] = "passage"  # ABUD extension (E5-style prefixes)

    @field_validator("input")
    @classmethod
    def check_size(cls, v: str | list[str]) -> str | list[str]:
        items = [v] if isinstance(v, str) else v
        if not 1 <= len(items) <= 256 or any(len(t) > 8000 for t in items):
            raise ValueError("input: 1-256 teks, masing-masing paling banyak 8000 karakter")
        return v


def _namespace(v: str) -> str:
    if not NAMESPACE_RE.match(v):
        raise ValueError("namespace hanya huruf, angka, : _ . - (maks 64)")
    return v


class MemoryItem(BaseModel):
    id: str = Field(max_length=128)
    text: str = Field(min_length=1, max_length=20000)
    metadata: dict[str, Any] = Field(default_factory=dict)

    @field_validator("id")
    @classmethod
    def check_id(cls, v: str) -> str:
        if not ID_RE.match(v):
            raise ValueError("id tidak valid")
        return v

    @field_validator("metadata")
    @classmethod
    def check_meta(cls, v: dict[str, Any]) -> dict[str, Any]:
        if len(json.dumps(v)) > 4000:
            raise ValueError("metadata terlalu besar")
        return v


class _Namespaced(BaseModel):
    namespace: str

    @field_validator("namespace")
    @classmethod
    def check_namespace(cls, v: str) -> str:
        return _namespace(v)


class UpsertRequest(_Namespaced):
    items: list[MemoryItem] = Field(min_length=1, max_length=500)


class SearchRequest(_Namespaced):
    query: str = Field(min_length=1, max_length=8000)
    k: int = Field(5, ge=1, le=50)
    where: Optional[dict[str, Any]] = None
    min_score: float = Field(0.0, ge=-1, le=1)


class DeleteRequest(_Namespaced):
    ids: Optional[list[str]] = Field(None, max_length=1000)
    all: bool = False


class RagRequest(_Namespaced):
    question: str = Field(min_length=1, max_length=4000)
    k: int = Field(4, ge=1, le=12)
    min_score: float = Field(0.0, ge=-1, le=1)
    max_tokens: int = Field(800, ge=16, le=4096)


class PullRequest(BaseModel):
    repo_id: str = Field(max_length=200)
    revision: str = Field("main", max_length=64)


# ---------- app ----------

def _sse(obj: Any) -> bytes:
    return b"data: " + json.dumps(obj, ensure_ascii=False).encode("utf-8") + b"\n\n"


def _error(status: int, message: str, kind: str = "abud_error") -> JSONResponse:
    return JSONResponse({"error": {"message": message, "type": kind}}, status_code=status)


def create_app(settings: Settings | None = None, services: Services | None = None) -> FastAPI:
    settings = settings or (services.settings if services else Settings.from_env())

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        app.state.svc = services or await build_services(settings)
        try:
            yield
        finally:
            if services is None:
                await app.state.svc.close()

    app = FastAPI(title="ABUD Server", version=__version__, lifespan=lifespan,
                  docs_url="/docs", redoc_url=None)

    @app.middleware("http")
    async def limit_body(request: Request, call_next):
        size = request.headers.get("content-length")
        if size is not None and (not size.isdigit() or int(size) > settings.max_body_bytes):
            return _error(413, "Permintaan terlalu besar")
        return await call_next(request)

    def svc(request: Request) -> Services:
        return request.app.state.svc

    def auth(request: Request) -> None:
        header = request.headers.get("authorization", "")
        given = header[7:].strip() if header.lower().startswith("bearer ") else ""
        if not given or not hmac.compare_digest(given.encode(), settings.token.encode()):
            raise HTTPException(status_code=401, detail="Token ABUD Server salah atau belum diisi")

    @app.get("/health")
    async def health(request: Request) -> dict[str, Any]:
        return {"status": "ok", "service": "abud-server", "version": __version__}

    @app.get("/v1/status", dependencies=[Depends(auth)])
    async def status(request: Request) -> dict[str, Any]:
        s = svc(request)
        backends = []
        for b in s.router.backends:
            backends.append({"name": b.name, "model": b.model, "ok": await b.ping()})
        return {
            "version": __version__,
            "uptime_s": int(time.time() - s.started),
            "cache": {"name": s.cache.name, "ok": await s.cache.ping()},
            "vectors": {"name": s.store.name, "ok": await s.store.ping(), "dim": s.store.dim},
            "embedder": {"name": s.embedder.name, "dim": s.embedder.dim},
            "backends": backends,
            "last_backend": s.router.last_backend,
        }

    @app.get("/v1/models", dependencies=[Depends(auth)])
    async def models(request: Request) -> dict[str, Any]:
        s = svc(request)
        data = [{"id": "abud-local", "object": "model", "owned_by": "abud", "backends": s.router.names()}]
        data += [{"id": b.model, "object": "model", "owned_by": b.name} for b in s.router.backends]
        return {"object": "list", "data": data}

    @app.post("/v1/chat/completions", dependencies=[Depends(auth)])
    async def chat(body: ChatRequest, request: Request):
        s = svc(request)
        req = body.model_dump(exclude_none=True, exclude={"stream", "backend"})
        cacheable = body.temperature == 0 and not body.tools
        key = cache_key("chat", [body.backend or "", req]) if cacheable else ""
        if cacheable:
            hit = await s.cache.get(key)
            if hit:
                headers = {"x-abud-cache": "hit", "x-abud-backend": hit.get("backend", "")}
                if not body.stream:
                    return JSONResponse(hit["completion"], headers=headers)
                comp = hit["completion"]
                msg = comp["choices"][0]["message"]

                async def replay() -> AsyncIterator[bytes]:
                    yield _sse(chunk(comp["model"], {"role": "assistant", "content": msg.get("content", "")}, cid=comp["id"]))
                    yield _sse(chunk(comp["model"], {}, finish=comp["choices"][0].get("finish_reason", "stop"), cid=comp["id"]))
                    if comp.get("usage"):
                        yield _sse(chunk(comp["model"], cid=comp["id"], usage=comp["usage"]))
                    yield b"data: [DONE]\n\n"

                return StreamingResponse(replay(), media_type="text/event-stream", headers=headers)

        agen = s.router.stream(req, prefer=body.backend)
        try:
            backend, first = await agen.__anext__()
        except NoBackend as e:
            return _error(503, "Semua backend inferensi gagal: " + str(e), "backend_unavailable")
        except StopAsyncIteration:
            return _error(502, "Backend tidak mengirim jawaban", "backend_unavailable")
        headers = {"x-abud-backend": backend, "x-abud-cache": "miss" if cacheable else "off"}

        async def collect() -> AsyncIterator[dict[str, Any]]:
            yield first
            async for _b, part in agen:
                yield part

        async def remember(parts: list[dict[str, Any]]) -> dict[str, Any]:
            completion = assemble(parts, parts[0].get("model") or body.model)
            if cacheable and completion["choices"][0]["message"].get("content"):
                await s.cache.set(key, {"backend": backend, "completion": completion}, s.settings.cache_ttl)
            return completion

        if not body.stream:
            try:
                parts = [p async for p in collect()]
            except Exception as e:  # noqa: BLE001
                log.warning("answer from %s broke: %s", backend, e)
                return _error(502, f"{backend}: jawaban terputus", "backend_error")
            return JSONResponse(await remember(parts), headers=headers)

        async def stream() -> AsyncIterator[bytes]:
            parts: list[dict[str, Any]] = []
            try:
                async for p in collect():
                    parts.append(p)
                    yield _sse(p)
            except Exception as e:  # noqa: BLE001 - mid-stream failure: tell the client in-band
                log.warning("stream from %s broke: %s", backend, e)
                yield _sse({"error": {"message": f"{backend}: stream terputus", "type": "backend_error"}})
                return
            await remember(parts)
            yield b"data: [DONE]\n\n"

        return StreamingResponse(stream(), media_type="text/event-stream", headers=headers)

    @app.post("/v1/embeddings", dependencies=[Depends(auth)])
    async def embeddings(body: EmbeddingRequest, request: Request) -> dict[str, Any]:
        s = svc(request)
        texts = [body.input] if isinstance(body.input, str) else body.input
        try:
            vecs = await s.embedder.embed(texts, body.input_type)
        except Exception as e:  # noqa: BLE001
            raise HTTPException(status_code=503, detail=f"Embedder gagal: {type(e).__name__}") from e
        tokens = sum(max(1, len(t) // 4) for t in texts)
        return {"object": "list", "model": s.settings.embed_model if s.embedder.name != "hash" else "abud-hash",
                "data": [{"object": "embedding", "index": i, "embedding": v} for i, v in enumerate(vecs)],
                "usage": {"prompt_tokens": tokens, "total_tokens": tokens}}

    @app.post("/v1/memory/upsert", dependencies=[Depends(auth)])
    async def memory_upsert(body: UpsertRequest, request: Request) -> dict[str, Any]:
        s = svc(request)
        vecs = await s.embedder.embed([i.text for i in body.items], "passage")
        n = await s.store.upsert(body.namespace, [Record(i.id, i.text, i.metadata) for i in body.items], vecs)
        return {"upserted": n, "store": s.store.name}

    @app.post("/v1/memory/search", dependencies=[Depends(auth)])
    async def memory_search(body: SearchRequest, request: Request) -> dict[str, Any]:
        s = svc(request)
        [vec] = await s.embedder.embed([body.query], "query")
        hits = await s.store.search(body.namespace, vec, body.k, body.where)
        return {"hits": [asdict(h) | {"score": round(h.score, 4)} for h in hits if h.score >= body.min_score],
                "store": s.store.name}

    @app.post("/v1/memory/delete", dependencies=[Depends(auth)])
    async def memory_delete(body: DeleteRequest, request: Request) -> dict[str, Any]:
        s = svc(request)
        if body.ids is None and not body.all:
            raise HTTPException(status_code=400, detail="Isi ids, atau all=true untuk menghapus seluruh namespace")
        return {"deleted": await s.store.delete(body.namespace, None if body.all else body.ids)}

    @app.get("/v1/memory/{namespace}/count", dependencies=[Depends(auth)])
    async def memory_count(namespace: str, request: Request) -> dict[str, Any]:
        if not NAMESPACE_RE.match(namespace):
            raise HTTPException(status_code=400, detail="namespace tidak valid")
        return {"namespace": namespace, "count": await svc(request).store.count(namespace)}

    @app.post("/v1/rag", dependencies=[Depends(auth)])
    async def rag(body: RagRequest, request: Request):
        from .orchestration import AbudChatModel, AbudRetriever, rag_chain

        s = svc(request)
        retriever = AbudRetriever(store=s.store, embedder=s.embedder, namespace=body.namespace, k=body.k, min_score=body.min_score)
        model = AbudChatModel(router=s.router, temperature=0.2, max_tokens=body.max_tokens)
        try:
            out = await rag_chain(model, retriever).ainvoke({"question": body.question})
        except NoBackend as e:
            return _error(503, "Semua backend inferensi gagal: " + str(e), "backend_unavailable")
        return {"answer": out["answer"], "backend": s.router.last_backend,
                "sources": [{"id": d.metadata.get("id"), "score": d.metadata.get("score"), "text": d.page_content[:500]}
                            for d in out["docs"]]}

    @app.get("/v1/hub/catalog", dependencies=[Depends(auth)])
    async def hub_catalog(vram_gb: Optional[float] = None, ram_gb: Optional[float] = None) -> dict[str, Any]:
        return {"models": catalog(vram_gb, ram_gb)}

    @app.get("/v1/hub/local", dependencies=[Depends(auth)])
    async def hub_local(request: Request) -> dict[str, Any]:
        return {"models": svc(request).hub.local()}

    @app.post("/v1/hub/pull", dependencies=[Depends(auth)], status_code=202)
    async def hub_pull(body: PullRequest, request: Request) -> dict[str, Any]:
        try:
            job = svc(request).hub.pull(body.repo_id, body.revision)
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e)) from e
        return asdict(job)

    @app.get("/v1/hub/jobs/{job_id}", dependencies=[Depends(auth)])
    async def hub_job(job_id: str, request: Request) -> dict[str, Any]:
        job = svc(request).hub.job(job_id)
        if not job:
            raise HTTPException(status_code=404, detail="job tidak ditemukan")
        return asdict(job)

    @app.delete("/v1/hub/local/{owner}/{name}", dependencies=[Depends(auth)])
    async def hub_delete(owner: str, name: str, request: Request) -> dict[str, Any]:
        try:
            return {"freed_bytes": svc(request).hub.delete(f"{owner}/{name}")}
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e)) from e

    return app
