"""Model hub: a curated catalog sized for the owner's hardware, the local
Hugging Face cache, and background downloads (safetensors only, never pickles,
never remote code)."""
from __future__ import annotations

import asyncio
import re
import time
import uuid
from dataclasses import asdict, dataclass, field
from typing import Any

REPO_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.-]{0,95}/[A-Za-z0-9][A-Za-z0-9_.-]{0,95}$")
REV_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_./-]{0,63}$")
SAFE_PATTERNS = ["*.json", "*.safetensors", "*.txt", "*.model", "*.tiktoken", "*.jinja", "tokenizer*", "*.md"]


@dataclass(frozen=True)
class CatalogModel:
    repo_id: str
    kind: str              # chat | embedding
    runtime: str           # vllm | transformers | both
    vram_gb: float         # rough need incl. a small KV cache; 0 = CPU is fine
    ram_gb: float
    license: str
    note: str
    vllm_args: tuple[str, ...] = ()


CATALOG: tuple[CatalogModel, ...] = (
    CatalogModel("Qwen/Qwen3-4B-AWQ", "chat", "vllm", 6.5, 8, "Apache-2.0",
                 "Rekomendasi untuk RTX 3060 Ti 8 GB: cepat, bisa tool calling, bahasa Indonesia baik.",
                 ("--max-model-len", "8192", "--gpu-memory-utilization", "0.85", "--enable-auto-tool-choice",
                  "--tool-call-parser", "hermes")),
    CatalogModel("Qwen/Qwen2.5-7B-Instruct-AWQ", "chat", "vllm", 7.6, 12, "Apache-2.0",
                 "Lebih pintar, tapi pas-pasan di 8 GB: konteks dibatasi 4096 token.",
                 ("--max-model-len", "4096", "--gpu-memory-utilization", "0.92", "--enable-auto-tool-choice",
                  "--tool-call-parser", "hermes")),
    CatalogModel("Qwen/Qwen2.5-1.5B-Instruct", "chat", "transformers", 4.0, 6, "Apache-2.0",
                 "Untuk transformers tanpa vLLM (Windows native, GPU kecil)."),
    CatalogModel("Qwen/Qwen2.5-0.5B-Instruct", "chat", "transformers", 0, 3, "Apache-2.0",
                 "Untuk VPS tanpa GPU. Lambat tapi jalan di CPU."),
    CatalogModel("intfloat/multilingual-e5-small", "embedding", "both", 0, 1.5, "MIT",
                 "Embedding default memori vektor (384 dimensi, mendukung bahasa Indonesia)."),
    CatalogModel("BAAI/bge-m3", "embedding", "both", 2.5, 4, "MIT",
                 "Embedding lebih kuat (1024 dimensi). Pakai tabel vektor baru bila berganti model."),
)


def catalog(vram_gb: float | None = None, ram_gb: float | None = None) -> list[dict[str, Any]]:
    out = []
    for m in CATALOG:
        d = asdict(m)
        d["vllm_args"] = list(m.vllm_args)
        if vram_gb is not None or ram_gb is not None:
            fits_gpu = vram_gb is not None and m.vram_gb <= vram_gb
            fits_cpu = m.vram_gb == 0 and (ram_gb is None or m.ram_gb <= ram_gb)
            d["fits"] = fits_gpu or fits_cpu
        out.append(d)
    return out


@dataclass
class PullJob:
    id: str
    repo_id: str
    revision: str
    status: str = "queued"     # queued | running | done | failed
    path: str = ""
    error: str = ""
    started: float = field(default_factory=time.time)
    finished: float = 0.0


class ModelHub:
    def __init__(self, cache_dir: str | None = None, downloader=None, scanner=None) -> None:
        self.cache_dir = cache_dir
        self.jobs: dict[str, PullJob] = {}
        self._downloader = downloader
        self._scanner = scanner
        self._tasks: set[asyncio.Task] = set()

    def _download(self, repo_id: str, revision: str) -> str:
        if self._downloader:
            return self._downloader(repo_id=repo_id, revision=revision, cache_dir=self.cache_dir, allow_patterns=SAFE_PATTERNS)
        from huggingface_hub import snapshot_download

        return snapshot_download(repo_id=repo_id, revision=revision, cache_dir=self.cache_dir, allow_patterns=SAFE_PATTERNS)

    def _scan(self):
        if self._scanner:
            return self._scanner(self.cache_dir)
        from huggingface_hub import scan_cache_dir

        return scan_cache_dir(self.cache_dir)

    def local(self) -> list[dict[str, Any]]:
        try:
            info = self._scan()
        except Exception:  # noqa: BLE001 - an empty or missing cache is not an error
            return []
        out = []
        for repo in info.repos:
            out.append({
                "repo_id": repo.repo_id,
                "type": repo.repo_type,
                "size_bytes": repo.size_on_disk,
                "revisions": sorted(r.commit_hash for r in repo.revisions),
            })
        return sorted(out, key=lambda r: r["repo_id"])

    def delete(self, repo_id: str) -> int:
        if not REPO_RE.match(repo_id):
            raise ValueError("repo_id tidak valid")
        info = self._scan()
        hashes = [r.commit_hash for repo in info.repos if repo.repo_id == repo_id for r in repo.revisions]
        if not hashes:
            return 0
        strategy = info.delete_revisions(*hashes)
        freed = strategy.expected_freed_size
        strategy.execute()
        return int(freed)

    def pull(self, repo_id: str, revision: str = "main") -> PullJob:
        if not REPO_RE.match(repo_id) or ".." in repo_id:
            raise ValueError("repo_id tidak valid, contoh: Qwen/Qwen3-4B-AWQ")
        if not REV_RE.match(revision) or ".." in revision:
            raise ValueError("revision tidak valid")
        for j in self.jobs.values():
            if j.repo_id == repo_id and j.revision == revision and j.status in ("queued", "running"):
                return j
        job = PullJob(uuid.uuid4().hex[:12], repo_id, revision)
        self.jobs[job.id] = job

        async def run() -> None:
            job.status = "running"
            try:
                job.path = await asyncio.to_thread(self._download, repo_id, revision)
                job.status = "done"
            except Exception as e:  # noqa: BLE001
                job.status, job.error = "failed", f"{type(e).__name__}: {str(e)[:300]}"
            job.finished = time.time()

        task = asyncio.get_running_loop().create_task(run())
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)
        return job

    def job(self, job_id: str) -> PullJob | None:
        return self.jobs.get(job_id)
