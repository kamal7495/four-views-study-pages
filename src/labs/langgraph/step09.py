# Step 9: time travel. Find an old checkpoint, patch state, fork, replay.
from langchain_core.messages import AIMessage, HumanMessage
from langgraph.checkpoint.sqlite import SqliteSaver
from langgraph.types import Command

from triage.app import build
from triage.tools import CALLS

if __name__ == "__main__":
    cfg = {"configurable": {"thread_id": "INC-4024"}}
    with SqliteSaver.from_conn_string(":memory:") as saver:
        app = build(saver)
        app.invoke({"messages": [HumanMessage("Alert: service=checkout 5xx > 5%")]}, cfg)
        app.invoke(Command(resume={"approved": True}), cfg)
        print("original run side effects:", CALLS)

        print("\nhistory (newest first):")
        history = list(app.get_state_history(cfg))
        for s in history:
            print(f"  step {s.metadata['step']:>2}  next={str(s.next):<18} checkpoint_id={s.config['configurable']['checkpoint_id'][:12]}...")

        # the checkpoint just before the approval gate ran
        before_gate = next(s for s in history if s.next == ("approval_gate",))
        ai = before_gate.values["messages"][-1]
        patched = AIMessage(content="", id=ai.id, tool_calls=[{**ai.tool_calls[0], "args": {"service": "checkout", "version": "v2.30.0"}}])
        fork = app.update_state(before_gate.config, {"messages": [patched]})       # same message id -> replaces it, new checkpoint
        print("\nforked checkpoint:", fork["configurable"]["checkpoint_id"][:12] + "...", "| parent kept intact")

        print("fork.next after update_state:", app.get_state(fork).next, "(update_state follows static edges, not Command.goto)")
        out = app.invoke(Command(goto="approval_gate"), fork)   # replay from the fork: the gate asks again
        print("replay paused:", out["__interrupt__"][0].value["args"])
        out = app.invoke(Command(resume={"approved": True}), cfg)   # the thread's latest checkpoint is now the fork
        print("replay final:", out["messages"][-1].content)
        print("all side effects:", CALLS)
