# ABUD Server: third-party components

ABUD Server (`server/`) is original ABUD code. It **uses** the projects below as dependencies or as
separate services. No source code from them is copied into this repository. The source archives the
owner supplied (FastAPI 0.165.0, pgvector master/0.8.7, LangChain core 1.8.5, Redis 8.12.0,
vLLM 0.34.0, transformers 5.24.1) were read to match their APIs and licenses.

| Component | How ABUD uses it | License | Notes |
|---|---|---|---|
| FastAPI 0.165.0 (+ Starlette, Pydantic, Uvicorn) | Python dependency: HTTP API | MIT / BSD-3 | |
| LangChain core 1.8.5 | Python dependency: chat model + retriever + RAG chain | MIT | Pulls `langsmith`; ABUD forces `LANGSMITH_TRACING=false`, nothing is sent to LangSmith. |
| pgvector 0.8.x | PostgreSQL extension in the `pgvector/pgvector` image | PostgreSQL License | Separate database service. |
| psycopg 3 | Python dependency: PostgreSQL driver | LGPL-3.0 | Used unmodified as an installed library. |
| Redis 8.x | Separate cache service (`redis:8-alpine` image), unmodified | RSALv2 / SSPLv1 / AGPLv3 (tri-license) | Not bundled in ABUD or its installers. Fine for the owner's own use; anyone offering ABUD Server to others as a hosted service should switch to Valkey (`REDIS_IMAGE=valkey/valkey:8-alpine`, BSD-3), which speaks the same protocol. |
| redis-py | Python dependency: cache client | MIT | Works with Redis and Valkey. |
| vLLM 0.34.0 | Separate inference service (`vllm/vllm-openai:v0.34.0` image), reached over its OpenAI-compatible HTTP API | Apache-2.0 | Linux + NVIDIA GPU only (Windows through WSL2). Usage stats disabled (`VLLM_NO_USAGE_STATS=1`). |
| transformers 5.24.1 (+ torch, accelerate, safetensors) | Optional Python dependency (`[transformers]` extra): in-process chat and embeddings | Apache-2.0 / BSD-3 | `trust_remote_code=False` always. |
| huggingface_hub | Python dependency: model hub downloads and cache listing | Apache-2.0 | Downloads only safetensors, configs and tokenizer files; telemetry disabled. |
| numpy, httpx | Python dependencies | BSD-3 | |

Models listed in the hub catalog have their own licenses (shown in the catalog): Qwen2.5/Qwen3 Apache-2.0,
multilingual-e5-small MIT, bge-m3 MIT.
