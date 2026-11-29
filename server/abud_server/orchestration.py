"""Orchestration with LangChain core (MIT): ABUD's inference router as a
LangChain chat model, pgvector memory as a retriever, and a RAG chain that
answers from the owner's stored notes with sources.

LangSmith tracing is forced off in app.py: nothing leaves the server.
"""
from __future__ import annotations

from operator import itemgetter
from typing import Any, AsyncIterator, Optional

from langchain_core.callbacks import AsyncCallbackManagerForLLMRun, AsyncCallbackManagerForRetrieverRun, CallbackManagerForRetrieverRun
from langchain_core.documents import Document
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage, AIMessageChunk, BaseMessage
from langchain_core.output_parsers import StrOutputParser
from langchain_core.outputs import ChatGeneration, ChatGenerationChunk, ChatResult
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.retrievers import BaseRetriever
from langchain_core.runnables import Runnable, RunnableLambda, RunnablePassthrough
from pydantic import ConfigDict

from .embeddings import Embedder
from .inference import ChatRouter
from .vectors import VectorStore

_ROLE = {"human": "user", "ai": "assistant", "system": "system", "tool": "tool"}


def to_openai(messages: list[BaseMessage]) -> list[dict[str, Any]]:
    out = []
    for m in messages:
        role = _ROLE.get(m.type, "user")
        item: dict[str, Any] = {"role": role, "content": m.content if isinstance(m.content, str) else str(m.content)}
        if role == "tool":
            item["tool_call_id"] = getattr(m, "tool_call_id", "")
        out.append(item)
    return out


class AbudChatModel(BaseChatModel):
    """Every LangChain call goes through the same ordered fallback (vLLM → transformers → 9Router)."""

    model_config = ConfigDict(arbitrary_types_allowed=True)
    router: Any
    model: str = "abud-local"
    temperature: Optional[float] = None
    max_tokens: int = 1024

    @property
    def _llm_type(self) -> str:
        return "abud-router"

    def _request(self, messages: list[BaseMessage], stop: Optional[list[str]]) -> dict[str, Any]:
        req: dict[str, Any] = {"model": self.model, "messages": to_openai(messages), "max_tokens": self.max_tokens}
        if self.temperature is not None:
            req["temperature"] = self.temperature
        if stop:
            req["stop"] = stop
        return req

    def _generate(self, messages, stop=None, run_manager=None, **kwargs):  # pragma: no cover - server is async-only
        raise NotImplementedError("AbudChatModel hanya dipakai secara async (ainvoke/astream)")

    async def _astream(self, messages: list[BaseMessage], stop: Optional[list[str]] = None,
                       run_manager: Optional[AsyncCallbackManagerForLLMRun] = None, **kwargs: Any) -> AsyncIterator[ChatGenerationChunk]:
        router: ChatRouter = self.router
        async for backend, part in router.stream(self._request(messages, stop)):
            for ch in part.get("choices") or []:
                text = (ch.get("delta") or {}).get("content")
                if isinstance(text, str) and text:
                    gen = ChatGenerationChunk(message=AIMessageChunk(content=text, response_metadata={"backend": backend}))
                    if run_manager:
                        await run_manager.on_llm_new_token(text, chunk=gen)
                    yield gen

    async def _agenerate(self, messages: list[BaseMessage], stop: Optional[list[str]] = None,
                         run_manager: Optional[AsyncCallbackManagerForLLMRun] = None, **kwargs: Any) -> ChatResult:
        text = ""
        router: ChatRouter = self.router
        async for _backend, part in router.stream(self._request(messages, stop)):
            for ch in part.get("choices") or []:
                piece = (ch.get("delta") or {}).get("content")
                if isinstance(piece, str):
                    text += piece
        return ChatResult(generations=[ChatGeneration(message=AIMessage(content=text, response_metadata={"backend": router.last_backend}))])


class AbudRetriever(BaseRetriever):
    model_config = ConfigDict(arbitrary_types_allowed=True)
    store: Any
    embedder: Any
    namespace: str
    k: int = 4
    min_score: float = 0.0
    where: Optional[dict[str, Any]] = None

    def _get_relevant_documents(self, query: str, *, run_manager: CallbackManagerForRetrieverRun) -> list[Document]:  # pragma: no cover
        raise NotImplementedError("AbudRetriever hanya dipakai secara async")

    async def _aget_relevant_documents(self, query: str, *, run_manager: AsyncCallbackManagerForRetrieverRun) -> list[Document]:
        embedder: Embedder = self.embedder
        store: VectorStore = self.store
        [vec] = await embedder.embed([query], "query")
        hits = await store.search(self.namespace, vec, self.k, self.where)
        return [Document(page_content=h.text, metadata={**h.metadata, "id": h.id, "score": round(h.score, 4)})
                for h in hits if h.score >= self.min_score]


RAG_SYSTEM = (
    "Kamu ABUD, asisten pribadi. Jawab pertanyaan pemilik HANYA dari catatan di bawah. "
    "Kalau catatan tidak memuat jawabannya, katakan terus terang bahwa kamu tidak menemukannya di catatan. "
    "Sebut nomor catatan yang kamu pakai, misalnya [1]. Jawab dalam bahasa yang dipakai pemilik.\n\n"
    "Catatan:\n{context}"
)


def format_docs(docs: list[Document]) -> str:
    if not docs:
        return "(tidak ada catatan yang relevan)"
    return "\n\n".join(f"[{i}] {d.page_content}" for i, d in enumerate(docs, 1))


def rag_chain(model: BaseChatModel, retriever: BaseRetriever) -> Runnable:
    """{"question": str} -> {"question", "docs", "answer"}"""
    prompt = ChatPromptTemplate.from_messages([("system", RAG_SYSTEM), ("human", "{question}")])
    answer = (
        {"context": itemgetter("docs") | RunnableLambda(format_docs), "question": itemgetter("question")}
        | prompt
        | model
        | StrOutputParser()
    )
    return RunnablePassthrough.assign(docs=itemgetter("question") | retriever).assign(answer=answer)
