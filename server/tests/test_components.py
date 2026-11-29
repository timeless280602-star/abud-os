from __future__ import annotations

import json
import stat

import httpx
import pytest

from abud_server.cache import MemoryCache, cache_key
from abud_server.config import Settings
from abud_server.embeddings import CachedEmbedder, HashEmbedder, OpenAIEmbedder
from abud_server.inference import BackendError, ChatRouter, assemble
from abud_server.inference.hf_local import to_plain_messages
from abud_server.inference.openai_compat import OpenAICompatBackend
from abud_server.vectors import _cos


def vllm_like(request: httpx.Request) -> httpx.Response:
    """What `vllm serve --enable-auto-tool-choice` streams for a tool call."""
    body = json.loads(request.content)
    assert body["stream"] is True and body["stream_options"] == {"include_usage": True}
    assert "backend" not in body and "secret_field" not in body
    lines = [
        {"id": "c1", "model": body["model"], "choices": [{"index": 0, "delta": {"role": "assistant", "content": "Cek "}}]},
        {"id": "c1", "model": body["model"], "choices": [{"index": 0, "delta": {"tool_calls": [
            {"index": 0, "id": "call_1", "type": "function", "function": {"name": "jam", "arguments": "{\"tz\":"}}]}}]},
        {"id": "c1", "model": body["model"], "choices": [{"index": 0, "delta": {"tool_calls": [
            {"index": 0, "function": {"arguments": "\"WIB\"}"}}]}, "finish_reason": "tool_calls"}]},
        {"id": "c1", "model": body["model"], "choices": [], "usage": {"prompt_tokens": 9, "completion_tokens": 4, "total_tokens": 13}},
    ]
    text = "".join(f"data: {json.dumps(x)}\n\n" for x in lines) + "data: [DONE]\n\n"
    return httpx.Response(200, text=text, headers={"content-type": "text/event-stream"})


async def test_openai_compat_proxies_vllm_stream_with_tool_calls():
    seen = {}

    def handler(request: httpx.Request) -> httpx.Response:
        seen["url"] = str(request.url)
        seen["auth"] = request.headers.get("authorization")
        return vllm_like(request)

    b = OpenAICompatBackend("vllm", "http://vllm:8000/v1", "Qwen/Qwen3-4B-AWQ", "k1",
                            client=httpx.AsyncClient(transport=httpx.MockTransport(handler)))
    parts = [p async for p in b.stream({"model": "abud-local", "messages": [{"role": "user", "content": "jam?"}], "secret_field": 1})]
    assert seen == {"url": "http://vllm:8000/v1/chat/completions", "auth": "Bearer k1"}
    done = assemble(parts, "abud-local")
    msg = done["choices"][0]["message"]
    assert msg["content"] == "Cek " and msg["tool_calls"][0]["function"] == {"name": "jam", "arguments": "{\"tz\":\"WIB\"}"}
    assert done["choices"][0]["finish_reason"] == "tool_calls" and done["usage"]["total_tokens"] == 13
    assert parts[0]["model"] == "Qwen/Qwen3-4B-AWQ"  # vLLM gets its own model name, not the alias


async def test_upstream_keeps_requested_combo_name():
    models = []

    def handler(request):
        models.append(json.loads(request.content)["model"])
        return vllm_like(request)

    b = OpenAICompatBackend("upstream", "http://127.0.0.1:20128/v1", "Abud-Combo", pass_model=True,
                            client=httpx.AsyncClient(transport=httpx.MockTransport(handler)))
    [p async for p in b.stream({"model": "abud-local", "messages": [{"role": "user", "content": "x"}]})]
    [p async for p in b.stream({"model": "Combo-Lain", "messages": [{"role": "user", "content": "x"}]})]
    assert models == ["Abud-Combo", "Combo-Lain"]


async def test_openai_compat_errors_become_backend_errors():
    b = OpenAICompatBackend("vllm", "http://x/v1", "m", client=httpx.AsyncClient(
        transport=httpx.MockTransport(lambda r: httpx.Response(429, text="rate limited"))))
    with pytest.raises(BackendError) as e:
        [p async for p in b.stream({"messages": [{"role": "user", "content": "x"}]})]
    assert e.value.status == 429

    def boom(request):
        raise httpx.ConnectError("refused")

    b2 = OpenAICompatBackend("vllm", "http://x/v1", "m", client=httpx.AsyncClient(transport=httpx.MockTransport(boom)))
    with pytest.raises(BackendError, match="koneksi gagal"):
        [p async for p in b2.stream({"messages": [{"role": "user", "content": "x"}]})]
    assert await b2.ping() is False


async def test_router_raises_with_every_reason():
    from abud_server.inference import NoBackend

    class Dead:
        name, model = "vllm", "m"

        async def stream(self, request):
            raise BackendError("vllm: mati")
            yield  # pragma: no cover

    with pytest.raises(NoBackend, match="vllm: mati"):
        [p async for p in ChatRouter([Dead()]).stream({"messages": []})]


async def test_hash_embedder_is_deterministic_and_topical():
    e = HashEmbedder(256)
    a, b, c = await e.embed(["rapat proyek hari senin", "jadwal rapat proyek", "resep sambal terasi"])
    assert a == (await e.embed(["rapat proyek hari senin"]))[0]
    assert _cos(a, b) > _cos(a, c)
    assert abs(sum(x * x for x in a) - 1) < 1e-9


async def test_cached_embedder_calls_model_once_per_text():
    calls = []

    class Counting(HashEmbedder):
        async def embed(self, texts, kind="passage"):
            calls.append(list(texts))
            return await super().embed(texts, kind)

    ce = CachedEmbedder(Counting(32), MemoryCache(), 60, "m")
    await ce.embed(["a", "b"])
    await ce.embed(["b", "c"])
    await ce.embed(["c"], "query")  # query and passage are cached apart (E5 prefixes differ)
    assert calls == [["a", "b"], ["c"], ["c"]]


async def test_stream_closed_before_finish_is_not_a_complete_answer():
    def cut(request):
        part = {"id": "c", "choices": [{"index": 0, "delta": {"content": "setengah"}}]}
        return httpx.Response(200, text=f"data: {json.dumps(part)}\n\n", headers={"content-type": "text/event-stream"})

    b = OpenAICompatBackend("upstream", "http://x/v1", "m", client=httpx.AsyncClient(transport=httpx.MockTransport(cut)))
    with pytest.raises(BackendError, match="sebelum selesai"):
        [p async for p in b.stream({"messages": [{"role": "user", "content": "x"}]})]


async def test_openai_embedder_prefixes_e5_query_and_passage():
    sent = []

    def handler(request):
        body = json.loads(request.content)
        sent.append(body["input"])
        return httpx.Response(200, json={"data": [{"index": i, "embedding": [1, 0]} for i in range(len(body["input"]))]})

    e = OpenAIEmbedder("http://v/v1", "intfloat/multilingual-e5-small", 2, client=httpx.AsyncClient(transport=httpx.MockTransport(handler)))
    await e.embed(["kapan rapat"], "query")
    await e.embed(["rapat senin"], "passage")
    assert sent == [["query: kapan rapat"], ["passage: rapat senin"]]


async def test_openai_embedder_checks_dimension():
    def handler(request):
        return httpx.Response(200, json={"data": [{"index": 1, "embedding": [0, 1]}, {"index": 0, "embedding": [3, 4]}]})

    e = OpenAIEmbedder("http://vllm-embed:8000/v1", "e5", 2, client=httpx.AsyncClient(transport=httpx.MockTransport(handler)))
    v = await e.embed(["x", "y"])
    assert v[0] == [0.6, 0.8] and v[1] == [0.0, 1.0]
    e.dim = 3
    with pytest.raises(ValueError):
        await e.embed(["x", "y"])


async def test_memory_cache_ttl_and_lru():
    now = [0.0]
    c = MemoryCache(max_items=2, clock=lambda: now[0])
    await c.set("a", 1, 10)
    await c.set("b", 2, 0)
    now[0] = 11
    assert await c.get("a") is None and await c.get("b") == 2
    await c.set("c", 3, 0)
    await c.set("d", 4, 0)
    assert await c.get("b") is None and await c.get_many(["c", "d"]) == [3, 4]
    assert cache_key("x", {"b": 1, "a": 2}) == cache_key("x", {"a": 2, "b": 1})


def test_plain_messages_for_transformers():
    msgs = to_plain_messages([
        {"role": "system", "content": "kamu ABUD"},
        {"role": "user", "content": [{"type": "text", "text": "halo"}, {"type": "image_url", "image_url": {}}]},
        {"role": "assistant", "content": None, "tool_calls": [{}]},
        {"role": "tool", "content": "13:00"},
        {"role": "user", "content": "jadi?"},
    ])
    assert msgs == [{"role": "system", "content": "kamu ABUD"},
                    {"role": "user", "content": "halo\n\n[hasil alat]\n13:00\n\njadi?"}]


def test_token_created_once_with_private_mode(tmp_path):
    s = Settings(data_dir=tmp_path)
    t1 = s.load_or_create_token()
    assert len(t1) >= 32 and Settings(data_dir=tmp_path).load_or_create_token() == t1
    assert stat.S_IMODE((tmp_path / "token").stat().st_mode) == 0o600


async def test_langchain_model_streams_through_router():
    from conftest import FakeBackend
    from langchain_core.messages import HumanMessage

    from abud_server.orchestration import AbudChatModel

    m = AbudChatModel(router=ChatRouter([FakeBackend("vllm", fail="x"), FakeBackend("upstream", pieces=("satu", " dua"))]))
    pieces = [c.content async for c in m.astream([HumanMessage("hai")]) if c.content]
    assert pieces == ["satu", " dua"]
    out = await m.ainvoke([HumanMessage("hai")])
    assert out.content == "satu dua" and out.response_metadata["backend"] == "upstream"
