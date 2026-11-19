# Step 5: durable state with a checkpointer. SQLite here; PostgresSaver is the production swap.
import sys

from langchain_core.messages import HumanMessage
from langgraph.checkpoint.sqlite import SqliteSaver

from step04 import build

DB = "incidents.db"
config = {"configurable": {"thread_id": "INC-4021"}}

if __name__ == "__main__":
    with SqliteSaver.from_conn_string(DB) as saver:
        app = build(checkpointer=saver)
        if sys.argv[1] == "run":
            app.invoke({"messages": [HumanMessage("Alert: service=checkout 5xx > 5%")]}, config)
            print("process 1 finished")
        else:   # a brand-new process reads the same thread
            snap = app.get_state(config)
            print("process 2 sees", len(snap.values["messages"]), "messages; next =", snap.next)
            print("last:", snap.values["messages"][-1].content)
            app.invoke({"messages": [HumanMessage("Any update?")]}, config)
            print("after follow-up:", len(app.get_state(config).values["messages"]), "messages")
