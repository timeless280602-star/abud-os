"""ABUD Server: the optional backend layer for the ABUD desktop assistant.

The desktop app works fully without it. When it runs (on the owner's PC through
WSL2/Docker, or on a VPS) it adds: an OpenAI-compatible API (FastAPI), vector
memory (pgvector), a cache (Redis), inference (vLLM or transformers, with the
owner's 9Router as upstream fallback), a model hub and LangChain orchestration.
"""

__version__ = "0.1.0"
