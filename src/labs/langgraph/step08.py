# Step 8: stream tokens, state updates and custom progress events together
from langchain_core.messages import HumanMessage
from langgraph.checkpoint.sqlite import SqliteSaver
from langgraph.types import Command

from step07 import NS, store
from triage.app import build

if __name__ == "__main__":
    store.put(NS, "INC-3310", {"summary": "checkout 5xx after deploy, NullPointerException in OrderMapper", "fix": "rollback checkout to previous version"})
    cfg = {"configurable": {"thread_id": "INC-4023"}}
    with SqliteSaver.from_conn_string(":memory:") as saver:
        app = build(saver, store)
        inputs = {"messages": [HumanMessage("checkout errors started right after a deployment. service=checkout")]}
        tokens = []

        def show(stream):
            for mode, chunk in stream:
                if mode == "custom":
                    print("custom  :", chunk)
                elif mode == "updates":
                    for node in chunk:
                        if node != "__interrupt__":
                            print("updates :", node)
                        else:
                            print("updates : __interrupt__ ->", chunk[node][0].value["action"])
                elif mode == "messages":
                    msg, meta = chunk
                    if msg.type == "AIMessageChunk" and msg.content:
                        tokens.append(msg.content)

        show(app.stream(inputs, cfg, stream_mode=["updates", "messages", "custom"]))
        show(app.stream(Command(resume={"approved": True}), cfg, stream_mode=["updates", "messages", "custom"]))
        print("tokens  :", tokens[:6], "...", len(tokens), "chunks ->", "".join(tokens))
