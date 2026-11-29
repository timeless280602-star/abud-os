"""In-process inference with Hugging Face transformers (Apache-2.0).

Meant for small instruct models (0.5B to 4B) on the owner's GPU or CPU when vLLM
is not running, e.g. Windows without WSL. Tool calling is not offered here:
tools in the request are ignored and the model answers in text.
"""
from __future__ import annotations

import asyncio
import threading
from typing import Any, AsyncIterator

from .base import BackendError, chunk


def _text(content: Any) -> str:
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        return "\n".join(p.get("text", "") for p in content if isinstance(p, dict) and p.get("type") == "text")
    return ""


def _stops(value: Any) -> list[str]:
    items = [value] if isinstance(value, str) else value if isinstance(value, list) else []
    return [s for s in items if isinstance(s, str) and s][:4]


def to_plain_messages(messages: list[dict[str, Any]]) -> list[dict[str, str]]:
    out: list[dict[str, str]] = []
    for m in messages:
        role = m.get("role")
        text = _text(m.get("content"))
        if role == "tool":
            role, text = "user", f"[hasil alat]\n{text}"
        if role not in ("system", "user", "assistant") or not text:
            continue
        if out and out[-1]["role"] == role and role != "system":
            out[-1]["content"] += "\n\n" + text
        else:
            out.append({"role": role, "content": text})
    return out


class TransformersChatBackend:
    name = "transformers"

    def __init__(self, model: str, device: str = "auto", cache_dir: str | None = None, max_new_tokens: int = 1024) -> None:
        import torch
        from transformers import AutoModelForCausalLM, AutoTokenizer

        self._torch = torch
        self.model = model
        self.max_new_tokens = max_new_tokens
        self.tok = AutoTokenizer.from_pretrained(model, cache_dir=cache_dir, trust_remote_code=False)
        kwargs: dict[str, Any] = {"cache_dir": cache_dir, "trust_remote_code": False, "dtype": "auto"}
        if device == "auto" and torch.cuda.is_available():
            kwargs["device_map"] = "auto"
        self.lm = AutoModelForCausalLM.from_pretrained(model, **kwargs)
        if "device_map" not in kwargs:
            self.lm.to("cpu" if device == "auto" else device)
        self.lm.eval()
        self._lock = asyncio.Lock()

    async def stream(self, request: dict[str, Any]) -> AsyncIterator[dict[str, Any]]:
        from transformers import StoppingCriteria, StoppingCriteriaList, TextIteratorStreamer

        msgs = to_plain_messages(request.get("messages") or [])
        if not msgs:
            raise BackendError("transformers: pesan kosong", 400)
        max_new = int(request.get("max_tokens") or request.get("max_completion_tokens") or self.max_new_tokens)
        max_new = max(1, min(max_new, 4096))
        temperature = float(request.get("temperature") if request.get("temperature") is not None else 0.7)
        inputs = self.tok.apply_chat_template(msgs, add_generation_prompt=True, return_tensors="pt", return_dict=True)
        inputs = {k: v.to(self.lm.device) for k, v in inputs.items()}
        streamer = TextIteratorStreamer(self.tok, skip_prompt=True, skip_special_tokens=True, timeout=120)
        gen: dict[str, Any] = dict(inputs, streamer=streamer, max_new_tokens=max_new)
        if temperature > 0:
            gen.update(do_sample=True, temperature=temperature, top_p=float(request.get("top_p") or 0.9))
        else:
            gen.update(do_sample=False)
        errors: list[BaseException] = []
        stop = threading.Event()

        class _Cancelled(StoppingCriteria):  # lets a disconnected client end generation early
            def __call__(self, input_ids, scores, **kwargs) -> bool:
                return stop.is_set()

        gen["stopping_criteria"] = StoppingCriteriaList([_Cancelled()])

        def run() -> None:
            try:
                with self._torch.no_grad():
                    self.lm.generate(**gen)
            except BaseException as e:  # noqa: BLE001 - surfaced to the caller below
                errors.append(e)
                streamer.end()

        async with self._lock:
            worker = threading.Thread(target=run, daemon=True)
            worker.start()
            try:
                async for c in self._relay(streamer, inputs, max_new, errors, _stops(request.get("stop")), stop):
                    yield c
            finally:
                # Hold the lock until generate() has really returned, even when the client went away,
                # so two generations never share the model.
                stop.set()
                await asyncio.shield(asyncio.to_thread(worker.join))

    async def _relay(self, streamer, inputs, max_new: int, errors: list[BaseException], stops: list[str],
                     stop: threading.Event) -> AsyncIterator[dict[str, Any]]:
        cid = None
        prompt_tokens = int(inputs["input_ids"].shape[-1])
        produced = ""   # text sent to the client
        pending = ""    # held back while it could still be the start of a stop sequence
        hold = max((len(s) for s in stops), default=1) - 1
        hit = False
        it = iter(streamer)
        while True:
            piece = await asyncio.to_thread(next, it, None)
            if piece is None:
                break
            pending += piece
            cut = min((i for i in (pending.find(s) for s in stops) if i >= 0), default=-1)
            if cut >= 0:
                out, hit = pending[:cut], True
                stop.set()
            else:
                out = pending[: len(pending) - hold] if hold else pending
            pending = pending[len(out):]
            if out:
                produced += out
                c = chunk(self.model, {"content": out}, cid=cid)
                cid = c["id"]
                yield c
            if hit:
                break
        if pending and not hit:
            produced += pending
            c = chunk(self.model, {"content": pending}, cid=cid)
            cid = c["id"]
            yield c
        if errors and not hit:  # before any text the router falls back; after it, the stream is reported as broken
            raise BackendError(f"transformers: {type(errors[0]).__name__}: {errors[0]}")
        out_tokens = len(self.tok(produced, add_special_tokens=False)["input_ids"]) if produced else 0
        yield chunk(self.model, {}, finish="length" if out_tokens >= max_new and not hit else "stop", cid=cid)
        yield chunk(self.model, cid=cid, usage={"prompt_tokens": prompt_tokens, "completion_tokens": out_tokens,
                                                 "total_tokens": prompt_tokens + out_tokens})

    async def ping(self) -> bool:
        return True

    async def close(self) -> None:
        return None
