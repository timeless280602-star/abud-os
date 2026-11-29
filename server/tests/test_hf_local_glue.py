"""Glue test for the in-process transformers backend with stand-in torch/transformers modules.

The real libraries (torch + transformers 5.24.1 + a downloaded model) are not available in CI, so
this only proves the threading/streaming/usage plumbing; real generation is checked on the owner's PC.
"""
from __future__ import annotations

import contextlib
import queue
import sys
import time
import types


class FakeTensor:
    def __init__(self, n: int) -> None:
        self.shape = (1, n)

    def to(self, device):
        return self


class FakeStreamer:
    def __init__(self, tok, skip_prompt=True, skip_special_tokens=True, timeout=None) -> None:
        self.q: queue.Queue = queue.Queue()

    def put_text(self, s: str) -> None:
        self.q.put(s)

    def end(self) -> None:
        self.q.put(None)

    def __iter__(self):
        while (item := self.q.get()) is not None:
            yield item


class FakeTok:
    def apply_chat_template(self, msgs, add_generation_prompt, return_tensors, return_dict):
        assert msgs[-1] == {"role": "user", "content": "halo"} and add_generation_prompt
        return {"input_ids": FakeTensor(7), "attention_mask": FakeTensor(7)}

    def __call__(self, text, add_special_tokens=False):
        return {"input_ids": text.split()}


class FakeLM:
    device = "cpu"

    def __init__(self, fail=False) -> None:
        self.fail = fail
        self.kwargs = None

    def generate(self, **kw):
        self.kwargs = kw
        if self.fail:
            raise RuntimeError("CUDA out of memory")
        for piece in getattr(self, "pieces", ("Halo ", "juga ", "Bos")):
            if any(c(None, None) for c in kw["stopping_criteria"]):
                break
            kw["streamer"].put_text(piece)
            time.sleep(getattr(self, "delay", 0))
        self.done = True
        kw["streamer"].end()


def install_fakes(monkeypatch):
    torch = types.ModuleType("torch")
    torch.no_grad = contextlib.nullcontext
    tr = types.ModuleType("transformers")
    tr.TextIteratorStreamer = FakeStreamer
    tr.StoppingCriteria = type("StoppingCriteria", (), {})
    tr.StoppingCriteriaList = list
    monkeypatch.setitem(sys.modules, "torch", torch)
    monkeypatch.setitem(sys.modules, "transformers", tr)
    return torch


def backend(monkeypatch, fail=False):
    from abud_server.inference.hf_local import TransformersChatBackend

    install_fakes(monkeypatch)
    b = TransformersChatBackend.__new__(TransformersChatBackend)
    import asyncio

    b._torch = sys.modules["torch"]
    b.model, b.max_new_tokens, b.tok, b.lm, b._lock = "Qwen/Qwen2.5-0.5B-Instruct", 64, FakeTok(), FakeLM(fail), asyncio.Lock()
    return b


async def test_streams_pieces_then_finish_and_usage(monkeypatch):
    b = backend(monkeypatch)
    parts = [p async for p in b.stream({"messages": [{"role": "user", "content": "halo"}], "temperature": 0, "max_tokens": 99999})]
    text = "".join(p["choices"][0]["delta"].get("content", "") for p in parts if p["choices"])
    assert text == "Halo juga Bos"
    assert parts[-2]["choices"][0]["finish_reason"] == "stop"
    assert parts[-1]["usage"] == {"prompt_tokens": 7, "completion_tokens": 3, "total_tokens": 10}
    assert b.lm.kwargs["do_sample"] is False and b.lm.kwargs["max_new_tokens"] == 4096  # clamped


async def test_generation_error_before_any_text_lets_router_fall_back(monkeypatch):
    import pytest

    from abud_server.inference import BackendError

    b = backend(monkeypatch, fail=True)
    with pytest.raises(BackendError, match="out of memory"):
        [p async for p in b.stream({"messages": [{"role": "user", "content": "halo"}]})]


async def test_error_after_partial_text_is_not_a_clean_answer(monkeypatch):
    import pytest

    from abud_server.inference import BackendError

    b = backend(monkeypatch)

    def half(**kw):
        kw["streamer"].put_text("Halo ")
        raise RuntimeError("CUDA out of memory")

    b.lm.generate = half
    with pytest.raises(BackendError, match="out of memory"):
        [p async for p in b.stream({"messages": [{"role": "user", "content": "halo"}]})]


async def test_hitting_the_token_limit_reports_length(monkeypatch):
    b = backend(monkeypatch)
    parts = [p async for p in b.stream({"messages": [{"role": "user", "content": "halo"}], "max_tokens": 3})]
    assert parts[-2]["choices"][0]["finish_reason"] == "length"


async def test_client_disconnect_stops_generation_and_holds_lock_until_it_ends(monkeypatch):
    b = backend(monkeypatch)
    b.lm.pieces, b.lm.delay = tuple(f"t{i} " for i in range(200)), 0.01
    agen = b.stream({"messages": [{"role": "user", "content": "halo"}]})
    first = await agen.__anext__()
    assert first["choices"][0]["delta"]["content"] == "t0 "
    await agen.aclose()  # what Starlette does when the client goes away
    assert getattr(b.lm, "done", False), "generate() returned before the lock was released"
    assert not b._lock.locked()


async def test_stop_sequence_ends_reply_even_across_pieces(monkeypatch):
    b = backend(monkeypatch)
    b.lm.pieces = ("Jawab: satu", " dua ##", "#END tiga", " empat")
    parts = [p async for p in b.stream({"messages": [{"role": "user", "content": "halo"}], "stop": ["###END"]})]
    text = "".join(p["choices"][0]["delta"].get("content", "") for p in parts if p["choices"])
    assert text == "Jawab: satu dua "
    assert parts[-2]["choices"][0]["finish_reason"] == "stop"
