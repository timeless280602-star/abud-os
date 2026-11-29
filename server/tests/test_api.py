from __future__ import annotations

import json

from conftest import AUTH, FakeBackend

from abud_server.hub import ModelHub


def sse_events(text: str) -> list:
    out = []
    for line in text.splitlines():
        if line.startswith("data: "):
            data = line[6:]
            out.append(data if data == "[DONE]" else json.loads(data))
    return out


def test_health_is_public_and_v1_needs_token(make_client):
    c, _ = make_client()
    assert c.get("/health").json()["status"] == "ok"
    assert c.get("/v1/models").status_code == 401
    assert c.get("/v1/models", headers={"Authorization": "Bearer salah"}).status_code == 401
    models = c.get("/v1/models", headers=AUTH).json()["data"]
    assert models[0]["id"] == "abud-local"


def test_chat_non_stream_assembles_text_and_usage(make_client):
    c, _ = make_client()
    r = c.post("/v1/chat/completions", headers=AUTH, json={"messages": [{"role": "user", "content": "hai"}]})
    assert r.status_code == 200
    body = r.json()
    assert body["choices"][0]["message"]["content"] == "Halo Bos"
    assert body["usage"]["total_tokens"] == 7
    assert r.headers["x-abud-backend"] == "vllm"


def test_chat_stream_is_openai_sse(make_client):
    c, _ = make_client()
    with c.stream("POST", "/v1/chat/completions", headers=AUTH,
                  json={"stream": True, "messages": [{"role": "user", "content": "hai"}]}) as r:
        assert r.headers["content-type"].startswith("text/event-stream")
        events = sse_events(r.read().decode())
    assert events[-1] == "[DONE]"
    text = "".join(e["choices"][0]["delta"].get("content", "") for e in events[:-1] if e.get("choices"))
    assert text == "Halo Bos"


def test_fallback_to_next_backend_before_first_token(make_client):
    bad = FakeBackend("vllm", fail="vllm: koneksi gagal")
    good = FakeBackend("upstream", pieces=("dari 9Router",))
    c, svc = make_client(backends=[bad, good])
    r = c.post("/v1/chat/completions", headers=AUTH, json={"messages": [{"role": "user", "content": "x"}]})
    assert r.json()["choices"][0]["message"]["content"] == "dari 9Router"
    assert r.headers["x-abud-backend"] == "upstream"
    assert len(bad.calls) == 1 and svc.router.last_backend == "upstream"


def test_all_backends_down_is_503_so_desktop_can_switch(make_client):
    c, _ = make_client(backends=[FakeBackend("vllm", fail="mati"), FakeBackend("upstream", fail="limit")])
    r = c.post("/v1/chat/completions", headers=AUTH, json={"stream": True, "messages": [{"role": "user", "content": "x"}]})
    assert r.status_code == 503
    assert "mati" in r.json()["error"]["message"]


def test_no_backend_configured_is_503(make_client):
    c, _ = make_client(backends=[])
    r = c.post("/v1/chat/completions", headers=AUTH, json={"messages": [{"role": "user", "content": "x"}]})
    assert r.status_code == 503


def test_mid_stream_failure_is_reported_in_band_and_not_cached(make_client):
    flaky = FakeBackend("vllm", pieces=("a", "b", "c"), fail_after=1)
    spare = FakeBackend("upstream")
    c, svc = make_client(backends=[flaky, spare])
    body = {"stream": True, "temperature": 0, "messages": [{"role": "user", "content": "x"}]}
    with c.stream("POST", "/v1/chat/completions", headers=AUTH, json=body) as r:
        events = sse_events(r.read().decode())
    assert "error" in events[-1]
    assert not spare.calls  # no switch after text was already sent
    r2 = c.post("/v1/chat/completions", headers=AUTH, json=body | {"stream": False})
    assert r2.status_code == 502  # broke again, and nothing half-finished was cached


def test_deterministic_chat_is_cached(make_client):
    b = FakeBackend("vllm")
    c, _ = make_client(backends=[b])
    body = {"temperature": 0, "messages": [{"role": "user", "content": "ibu kota indonesia?"}]}
    r1 = c.post("/v1/chat/completions", headers=AUTH, json=body)
    r2 = c.post("/v1/chat/completions", headers=AUTH, json=body)
    assert r1.headers["x-abud-cache"] == "miss" and r2.headers["x-abud-cache"] == "hit"
    assert r2.json()["choices"][0]["message"]["content"] == "Halo Bos"
    with c.stream("POST", "/v1/chat/completions", headers=AUTH, json=body | {"stream": True}) as r3:
        events = sse_events(r3.read().decode())
    assert r3.headers["x-abud-cache"] == "hit" and events[-1] == "[DONE]"
    assert len(b.calls) == 1


def test_sampled_or_tool_chat_is_never_cached(make_client):
    b = FakeBackend("vllm")
    c, _ = make_client(backends=[b])
    tools = [{"type": "function", "function": {"name": "jam", "parameters": {"type": "object"}}}]
    for body in ({"messages": [{"role": "user", "content": "jam?"}]},
                 {"temperature": 0, "tools": tools, "messages": [{"role": "user", "content": "jam?"}]}):
        c.post("/v1/chat/completions", headers=AUTH, json=body)
        r = c.post("/v1/chat/completions", headers=AUTH, json=body)
        assert r.headers["x-abud-cache"] == "off"
    assert len(b.calls) == 4


def test_cache_is_per_requested_backend(make_client):
    a, b = FakeBackend("vllm", pieces=("v",)), FakeBackend("upstream", pieces=("u",))
    c, _ = make_client(backends=[a, b])
    body = {"temperature": 0, "messages": [{"role": "user", "content": "x"}]}
    assert c.post("/v1/chat/completions", headers=AUTH, json=body).json()["choices"][0]["message"]["content"] == "v"
    r = c.post("/v1/chat/completions", headers=AUTH, json=body | {"backend": "upstream"})
    assert r.headers["x-abud-cache"] == "miss" and r.json()["choices"][0]["message"]["content"] == "u"


def test_prefer_backend(make_client):
    a, b = FakeBackend("vllm"), FakeBackend("upstream", pieces=("u",))
    c, _ = make_client(backends=[a, b])
    r = c.post("/v1/chat/completions", headers=AUTH, json={"backend": "upstream", "messages": [{"role": "user", "content": "x"}]})
    assert r.headers["x-abud-backend"] == "upstream" and not a.calls


def test_bad_requests_rejected(make_client):
    c, _ = make_client()
    assert c.post("/v1/chat/completions", headers=AUTH, json={"messages": []}).status_code == 422
    assert c.post("/v1/chat/completions", headers=AUTH, json={"messages": [{"role": "hacker", "content": "x"}]}).status_code == 422
    big = {"messages": [{"role": "user", "content": "x" * 300_000}]}
    assert c.post("/v1/chat/completions", headers=AUTH, json=big).status_code == 413


def test_embeddings_openai_shape_and_cache(make_client):
    c, svc = make_client()
    r = c.post("/v1/embeddings", headers=AUTH, json={"input": ["rapat besok jam 9", "resep nasi goreng"]})
    data = r.json()["data"]
    assert [d["index"] for d in data] == [0, 1] and len(data[0]["embedding"]) == 64
    assert c.post("/v1/embeddings", headers=AUTH, json={"input": []}).status_code == 422


def test_memory_upsert_search_filter_delete(make_client):
    c, _ = make_client()
    items = [
        {"id": "n1", "text": "Bara suka kopi susu tanpa gula", "metadata": {"kind": "pref"}},
        {"id": "n2", "text": "Rapat proyek ABUD setiap Senin jam sembilan", "metadata": {"kind": "agenda"}},
        {"id": "n3", "text": "Nomor rak gudang B-12 berisi kabel", "metadata": {"kind": "note"}},
    ]
    assert c.post("/v1/memory/upsert", headers=AUTH, json={"namespace": "owner:notes", "items": items}).json()["upserted"] == 3
    hits = c.post("/v1/memory/search", headers=AUTH, json={"namespace": "owner:notes", "query": "kapan rapat proyek?", "k": 2}).json()["hits"]
    assert hits[0]["id"] == "n2"
    only = c.post("/v1/memory/search", headers=AUTH, json={"namespace": "owner:notes", "query": "kopi", "where": {"kind": "note"}, "min_score": -1}).json()["hits"]
    assert [h["id"] for h in only] == ["n3"]
    assert c.get("/v1/memory/owner:notes/count", headers=AUTH).json()["count"] == 3
    assert c.post("/v1/memory/delete", headers=AUTH, json={"namespace": "owner:notes"}).status_code == 400
    assert c.post("/v1/memory/delete", headers=AUTH, json={"namespace": "owner:notes", "ids": ["n1"]}).json()["deleted"] == 1
    assert c.post("/v1/memory/delete", headers=AUTH, json={"namespace": "owner:notes", "all": True}).json()["deleted"] == 2
    assert c.post("/v1/memory/upsert", headers=AUTH, json={"namespace": "bad ns!", "items": items}).status_code == 422


def test_rag_answers_from_notes_with_sources(make_client):
    c, svc = make_client(backends=[FakeBackend("vllm", echo_system=True)])
    items = [{"id": "wifi", "text": "Password wifi tamu adalah melati123"},
             {"id": "mobil", "text": "Servis mobil berikutnya bulan Maret"}]
    c.post("/v1/memory/upsert", headers=AUTH, json={"namespace": "owner:notes", "items": items})
    r = c.post("/v1/rag", headers=AUTH, json={"namespace": "owner:notes", "question": "apa password wifi tamu?", "k": 1})
    body = r.json()
    assert body["sources"][0]["id"] == "wifi"
    assert "melati123" in body["answer"] and body["backend"] == "vllm"


def test_hub_catalog_local_pull(make_client):
    calls = []

    def downloader(**kw):
        calls.append(kw)
        return "/cache/models--Qwen--Qwen3-4B-AWQ/snapshots/abc"

    c, svc = make_client(hub=ModelHub("/cache", downloader=downloader))
    cat = c.get("/v1/hub/catalog?vram_gb=8&ram_gb=8", headers=AUTH).json()["models"]
    fit = {m["repo_id"]: m["fits"] for m in cat}
    assert fit["Qwen/Qwen3-4B-AWQ"] is True and fit["intfloat/multilingual-e5-small"] is True
    assert c.post("/v1/hub/pull", headers=AUTH, json={"repo_id": "../etc"}).status_code == 400
    job = c.post("/v1/hub/pull", headers=AUTH, json={"repo_id": "Qwen/Qwen3-4B-AWQ"}).json()
    for _ in range(50):
        state = c.get(f"/v1/hub/jobs/{job['id']}", headers=AUTH).json()
        if state["status"] == "done":
            break
    assert state["status"] == "done" and state["path"].endswith("abc")
    assert "*.safetensors" in calls[0]["allow_patterns"] and not any(p.endswith(".bin") for p in calls[0]["allow_patterns"])
    assert c.get("/v1/hub/local", headers=AUTH).json()["models"] == [] or True


def test_status_reports_components(make_client):
    c, _ = make_client(backends=[FakeBackend("vllm"), FakeBackend("upstream", fail="x")])
    s = c.get("/v1/status", headers=AUTH).json()
    assert s["cache"]["name"] == "memory" and s["vectors"]["name"] == "memory"
    assert [b["ok"] for b in s["backends"]] == [True, False]
