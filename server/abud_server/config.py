from __future__ import annotations

import os
import secrets
from dataclasses import dataclass, field
from pathlib import Path


def _env(name: str, default: str = "") -> str:
    return os.environ.get(name, default).strip()


def _int(name: str, default: int) -> int:
    try:
        return int(_env(name, str(default)))
    except ValueError:
        return default


@dataclass
class Settings:
    """Everything comes from environment variables (see server/.env.example)."""

    host: str = "127.0.0.1"
    port: int = 8765
    token: str = ""
    data_dir: Path = field(default_factory=lambda: Path.home() / ".abud-server")
    database_url: str = ""          # postgresql://… with the pgvector extension; empty = in-memory store
    redis_url: str = ""             # redis://… ; empty = in-process cache
    # Inference backends, tried in this order; a backend is skipped when it is not configured.
    chat_order: tuple[str, ...] = ("vllm", "transformers", "upstream")
    vllm_url: str = ""              # e.g. http://vllm:8000/v1 (vllm serve, OpenAI-compatible)
    vllm_key: str = ""
    vllm_model: str = "Qwen/Qwen3-4B-AWQ"
    transformers_model: str = ""    # e.g. Qwen/Qwen2.5-0.5B-Instruct ; empty = off
    transformers_device: str = "auto"
    upstream_url: str = ""          # the owner's 9Router (or any OpenAI-compatible URL)
    upstream_key: str = ""
    upstream_model: str = "Abud-Combo"
    # Embeddings for vector memory.
    embed_backend: str = "hash"     # hash | transformers | openai
    embed_model: str = "intfloat/multilingual-e5-small"
    embed_url: str = ""             # OpenAI-compatible /v1 for embed_backend=openai (vLLM pooling runner)
    embed_key: str = ""
    embed_dim: int = 384
    cache_ttl: int = 86400
    max_body_bytes: int = 2_000_000
    request_timeout: float = 120.0

    @classmethod
    def from_env(cls) -> "Settings":
        s = cls()
        s.host = _env("ABUD_HOST", s.host)
        s.port = _int("ABUD_PORT", s.port)
        s.data_dir = Path(_env("ABUD_DATA_DIR", str(s.data_dir))).expanduser()
        s.database_url = _env("ABUD_DATABASE_URL")
        s.redis_url = _env("ABUD_REDIS_URL")
        order = _env("ABUD_CHAT_ORDER")
        if order:
            s.chat_order = tuple(x.strip() for x in order.split(",") if x.strip())
        s.vllm_url = _env("ABUD_VLLM_URL")
        s.vllm_key = _env("ABUD_VLLM_KEY")
        s.vllm_model = _env("ABUD_VLLM_MODEL", s.vllm_model)
        s.transformers_model = _env("ABUD_TRANSFORMERS_MODEL")
        s.transformers_device = _env("ABUD_TRANSFORMERS_DEVICE", s.transformers_device)
        s.upstream_url = _env("ABUD_UPSTREAM_URL")
        s.upstream_key = _env("ABUD_UPSTREAM_KEY")
        s.upstream_model = _env("ABUD_UPSTREAM_MODEL", s.upstream_model)
        s.embed_backend = _env("ABUD_EMBED_BACKEND", s.embed_backend)
        s.embed_model = _env("ABUD_EMBED_MODEL", s.embed_model)
        s.embed_url = _env("ABUD_EMBED_URL")
        s.embed_key = _env("ABUD_EMBED_KEY")
        s.embed_dim = _int("ABUD_EMBED_DIM", s.embed_dim)
        s.cache_ttl = _int("ABUD_CACHE_TTL", s.cache_ttl)
        s.token = _env("ABUD_SERVER_TOKEN") or s.load_or_create_token()
        return s

    def load_or_create_token(self) -> str:
        """A random token on first run, kept in <data_dir>/token (mode 0600)."""
        path = self.data_dir / "token"
        try:
            existing = path.read_text("utf-8").strip()
            if len(existing) >= 32:
                return existing
        except OSError:
            pass
        self.data_dir.mkdir(parents=True, exist_ok=True)
        token = secrets.token_urlsafe(32)
        path.write_text(token + "\n", "utf-8")
        try:
            path.chmod(0o600)
        except OSError:
            pass
        return token
