"""Embedders for vector memory.

- hash: deterministic feature hashing of word + character n-grams. No model,
  no download, works on any machine. Good enough for keyword-ish recall and
  for tests; not semantic.
- transformers: a sentence-embedding model run in-process (default
  intfloat/multilingual-e5-small, MIT, 384 dims, handles Indonesian).
- openai: any OpenAI-compatible /v1/embeddings, e.g. `vllm serve <model> --runner pooling`.

Every embedder is wrapped by CachedEmbedder so repeated texts cost nothing.
"""
from __future__ import annotations

import asyncio
import hashlib
import math
import re
from typing import Protocol

import httpx

from .cache import Cache, cache_key


class Embedder(Protocol):
    name: str
    dim: int

    async def embed(self, texts: list[str], kind: str = "passage") -> list[list[float]]: ...


def _normalize(v: list[float]) -> list[float]:
    n = math.sqrt(sum(x * x for x in v))
    return [x / n for x in v] if n else v


_WORD = re.compile(r"[\w']+", re.UNICODE)


class HashEmbedder:
    name = "hash"

    def __init__(self, dim: int = 384) -> None:
        self.dim = dim

    def _one(self, text: str) -> list[float]:
        v = [0.0] * self.dim
        words = [w.lower() for w in _WORD.findall(text)]
        feats = list(words) + [f"{a}_{b}" for a, b in zip(words, words[1:])]
        for w in words:
            padded = f"#{w}#"
            feats += [padded[i : i + 3] for i in range(max(1, len(padded) - 2))]
        for f in feats:
            h = hashlib.blake2b(f.encode("utf-8"), digest_size=8).digest()
            idx = int.from_bytes(h[:4], "little") % self.dim
            v[idx] += 1.0 if h[4] & 1 else -1.0
        return _normalize(v)

    async def embed(self, texts: list[str], kind: str = "passage") -> list[list[float]]:
        return [self._one(t) for t in texts]


class OpenAIEmbedder:
    name = "openai"

    def __init__(self, url: str, model: str, dim: int, key: str = "", client: httpx.AsyncClient | None = None) -> None:
        self.url = url.rstrip("/") + "/embeddings"
        self.model = model
        self.dim = dim
        self.key = key
        self._client = client or httpx.AsyncClient(timeout=60)

    async def embed(self, texts: list[str], kind: str = "passage") -> list[list[float]]:
        headers = {"Authorization": f"Bearer {self.key}"} if self.key else {}
        if "e5" in self.model.lower():  # OpenAI's API has no input type; E5 models take it as a text prefix
            texts = [f"{'query' if kind == 'query' else 'passage'}: {t}" for t in texts]
        r = await self._client.post(self.url, json={"model": self.model, "input": texts}, headers=headers)
        r.raise_for_status()
        data = sorted(r.json()["data"], key=lambda d: d["index"])
        out = [_normalize([float(x) for x in d["embedding"]]) for d in data]
        if any(len(v) != self.dim for v in out):
            raise ValueError(f"embedding dimension mismatch: expected {self.dim}")
        return out


class TransformersEmbedder:
    """Mean-pooled sentence embeddings with Hugging Face transformers (Apache-2.0).

    E5 models expect "query: " / "passage: " prefixes; they are added automatically.
    Remote code is never trusted.
    """

    name = "transformers"

    def __init__(self, model: str, device: str = "auto", cache_dir: str | None = None) -> None:
        import torch
        from transformers import AutoModel, AutoTokenizer

        self._torch = torch
        self.model_id = model
        self.tok = AutoTokenizer.from_pretrained(model, cache_dir=cache_dir, trust_remote_code=False)
        self.model = AutoModel.from_pretrained(model, cache_dir=cache_dir, trust_remote_code=False)
        if device == "auto":
            device = "cuda" if torch.cuda.is_available() else "cpu"
        self.device = device
        self.model.to(device).eval()
        self.dim = int(self.model.config.hidden_size)
        self._e5 = "e5" in model.lower()
        self._lock = asyncio.Lock()

    def _run(self, texts: list[str]) -> list[list[float]]:
        torch = self._torch
        with torch.no_grad():
            batch = self.tok(texts, padding=True, truncation=True, max_length=512, return_tensors="pt").to(self.device)
            hidden = self.model(**batch).last_hidden_state
            mask = batch["attention_mask"].unsqueeze(-1).to(hidden.dtype)
            pooled = (hidden * mask).sum(1) / mask.sum(1).clamp(min=1e-9)
            pooled = torch.nn.functional.normalize(pooled, p=2, dim=1)
        return pooled.float().cpu().tolist()

    async def embed(self, texts: list[str], kind: str = "passage") -> list[list[float]]:
        if self._e5:
            texts = [f"{'query' if kind == 'query' else 'passage'}: {t}" for t in texts]
        async with self._lock:  # one forward pass at a time keeps VRAM predictable
            return await asyncio.to_thread(self._run, texts)


class CachedEmbedder:
    def __init__(self, inner: Embedder, cache: Cache, ttl: int, model_label: str) -> None:
        self.inner = inner
        self.cache = cache
        self.ttl = ttl
        self.label = model_label
        self.name = inner.name
        self.dim = inner.dim

    async def embed(self, texts: list[str], kind: str = "passage") -> list[list[float]]:
        keys = [cache_key("emb", [self.name, self.label, kind, t]) for t in texts]
        found = await self.cache.get_many(keys)
        missing = [i for i, v in enumerate(found) if v is None]
        if missing:
            fresh = await self.inner.embed([texts[i] for i in missing], kind)
            for i, v in zip(missing, fresh):
                found[i] = v
                await self.cache.set(keys[i], v, self.ttl)
        return [list(v) for v in found]  # type: ignore[arg-type]


def make_embedder(backend: str, model: str, dim: int, url: str = "", key: str = "", cache_dir: str | None = None) -> Embedder:
    if backend == "transformers":
        return TransformersEmbedder(model, cache_dir=cache_dir)
    if backend == "openai":
        if not url:
            raise ValueError("ABUD_EMBED_URL is required for ABUD_EMBED_BACKEND=openai")
        return OpenAIEmbedder(url, model, dim, key)
    return HashEmbedder(dim)
