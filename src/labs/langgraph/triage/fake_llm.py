"""A scripted chat model so the lab runs offline and gives the same output every time.

It behaves like a tool-calling model: it reads the last message and either asks for a tool or
writes a final answer, streaming the answer word by word.
"""
from __future__ import annotations

from typing import Any, Iterator

from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage, AIMessageChunk, BaseMessage, ToolMessage
from langchain_core.outputs import ChatGeneration, ChatGenerationChunk, ChatResult


class ScriptedSRE(BaseChatModel):
    """Policy: logs -> metrics -> (rollback if a deploy is the suspect) -> final answer."""

    allow_rollback: bool = True

    @property
    def _llm_type(self) -> str:
        return "scripted-sre"

    def bind_tools(self, tools: Any, **kwargs: Any) -> "ScriptedSRE":
        return self  # the policy already knows its tools

    # --- decide the next message --------------------------------------------------------
    def _next(self, messages: list[BaseMessage]) -> AIMessage:
        last = messages[-1]
        service = "checkout"
        for m in messages:
            text = str(m.content)
            if "service=" in text:
                service = text.split("service=")[1].split()[0].strip(".,")
                break
        n_ai = sum(isinstance(m, AIMessage) for m in messages)
        if isinstance(last, ToolMessage):
            if last.name == "query_logs":
                return self._call("query_metrics", {"service": service}, n_ai)
            if last.name == "query_metrics" and self.allow_rollback and "deploy" in str(last.content):
                return self._call("rollback_deployment", {"service": service, "version": "v2.31.0"}, n_ai)
            if last.name == "rollback_deployment":
                past = next((str(m.content).split(":")[0].split()[-1] for m in messages if "similar past incident" in str(m.content)), None)
                prefix = f"Same pattern as {past}. " if past else ""
                if "REJECTED" in str(last.content):
                    return AIMessage(content=f"{prefix}Rollback was rejected by the on-call engineer; leaving {service} as is and paging the service owner.")
                ver = str(last.content).split(" to ")[-1]
                return AIMessage(content=f"{prefix}Rolled {service} back to {ver}. Error rate is recovering; keep watching for 15 minutes.")
            return AIMessage(content=f"No deploy correlates with the errors on {service}. Escalating to the on-call owner.")
        return self._call("query_logs", {"service": service}, n_ai)

    @staticmethod
    def _call(name: str, args: dict, n: int) -> AIMessage:
        return AIMessage(content="", tool_calls=[{"name": name, "args": args, "id": f"call_{n + 1}"}])

    # --- BaseChatModel plumbing ---------------------------------------------------------
    def _generate(self, messages, stop=None, run_manager=None, **kwargs) -> ChatResult:
        return ChatResult(generations=[ChatGeneration(message=self._next(messages))])

    def _stream(self, messages, stop=None, run_manager=None, **kwargs) -> Iterator[ChatGenerationChunk]:
        msg = self._next(messages)
        if msg.tool_calls:
            yield ChatGenerationChunk(message=AIMessageChunk(content="", tool_calls=msg.tool_calls, id=msg.id))
            return
        words = str(msg.content).split(" ")
        for i, w in enumerate(words):
            piece = w + ("" if i == len(words) - 1 else " ")
            if run_manager:
                run_manager.on_llm_new_token(piece)
            yield ChatGenerationChunk(message=AIMessageChunk(content=piece, id=msg.id))
