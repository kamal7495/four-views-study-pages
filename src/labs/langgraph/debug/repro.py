import asyncio, operator, time, traceback
from typing import Annotated, TypedDict
from langgraph.graph import END, START, StateGraph
from langgraph.types import Command, Send, interrupt
from langgraph.checkpoint.memory import InMemorySaver

def run(title, fn):
    print(f"### {title}")
    try:
        fn()
    except Exception as e:
        print(f"{type(e).__name__}: {str(e).splitlines()[0][:300]}")
    print()

# 1: parallel Send branches write one key without a reducer
class S1(TypedDict):
    items: list[str]; out: str
def fan(s): return [Send("w", {"i": i}) for i in s["items"]]
def w(p): return {"out": p["i"]}
def d1():
    g = StateGraph(S1); g.add_node("w", w); g.add_conditional_edges(START, fan, ["w"]); g.add_edge("w", END)
    g.compile().invoke({"items": ["a", "b"], "out": ""})
run("InvalidUpdateError", d1)

# 2: list key overwritten instead of appended
class S2(TypedDict):
    notes: list[str]
def a(s): return {"notes": ["from a"]}
def b(s): return {"notes": ["from b"]}
def d2():
    g = StateGraph(S2); g.add_node("a", a); g.add_node("b", b); g.add_edge(START, "a"); g.add_edge("a", "b"); g.add_edge("b", END)
    print(g.compile().invoke({"notes": []}))
run("overwrite", d2)

# 3: no exit condition
class S3(TypedDict):
    n: int
def inc(s): return {"n": s["n"] + 1}
def always(s): return "inc"
def d3():
    g = StateGraph(S3); g.add_node("inc", inc); g.add_edge(START, "inc"); g.add_conditional_edges("inc", always, ["inc"])
    g.compile().invoke({"n": 0}, {"recursion_limit": 25})
run("GraphRecursionError", d3)

# 4: interrupt without a checkpointer
def ask(s): interrupt("ok?"); return {}
def d4():
    g = StateGraph(S3); g.add_node("ask", ask); g.add_edge(START, "ask"); g.add_edge("ask", END)
    g.compile().invoke({"n": 0})
run("interrupt without checkpointer", d4)

# 4b: get_state without a checkpointer
def d4b():
    g = StateGraph(S3); g.add_node("inc", inc); g.add_edge(START, "inc"); g.add_edge("inc", END)
    g.compile().get_state({"configurable": {"thread_id": "t"}})
run("get_state without checkpointer", d4b)

# 4c: checkpointer but no thread_id
def d4c():
    g = StateGraph(S3); g.add_node("inc", inc); g.add_edge(START, "inc"); g.add_edge("inc", END)
    g.compile(checkpointer=InMemorySaver()).invoke({"n": 0})
run("no thread_id", d4c)

# 5: subgraph state keys do not overlap with parent
class Sub(TypedDict):
    sub_result: str
class Parent(TypedDict):
    result: str
def sub_node(s): return {"sub_result": "done"}
def d5():
    sg = StateGraph(Sub); sg.add_node("n", sub_node); sg.add_edge(START, "n"); sg.add_edge("n", END)
    g = StateGraph(Parent); g.add_node("sub", sg.compile()); g.add_edge(START, "sub"); g.add_edge("sub", END)
    print(g.compile().invoke({"result": ""}))
run("no key overlap", d5)

# 6: blocking call inside async node
async def slow(s): time.sleep(1); return {"n": 1}
async def fast(s): await asyncio.sleep(1); return {"n": 1}
async def d6():
    for name, fn in (("blocking time.sleep", slow), ("await asyncio.sleep", fast)):
        g = StateGraph(S3); g.add_node("x", fn); g.add_edge(START, "x"); g.add_edge("x", END); app = g.compile()
        t = time.perf_counter(); await asyncio.gather(*[app.ainvoke({"n": 0}) for _ in range(5)])
        print(f"5 concurrent runs, {name}: {time.perf_counter() - t:.1f}s")
print("### blocking vs async"); asyncio.run(d6()); print()

# 7: duplicate side effect before interrupt
SENT = []
class S7(TypedDict):
    n: int
def notify(s):
    SENT.append("email")                       # side effect BEFORE interrupt
    ok = interrupt("approve?")
    return {"n": 1}
def d7():
    g = StateGraph(S7); g.add_node("notify", notify); g.add_edge(START, "notify"); g.add_edge("notify", END)
    app = g.compile(checkpointer=InMemorySaver()); cfg = {"configurable": {"thread_id": "t"}}
    app.invoke({"n": 0}, cfg); app.invoke(Command(resume=True), cfg)
    print("emails sent:", len(SENT))
run("duplicate side effect", d7)

# 8: Command.PARENT without a parent / unknown goto
def d8():
    def bad(s) -> Command: return Command(goto="nowhere")
    g = StateGraph(S3); g.add_node("bad", bad, destinations=("inc",)); g.add_node("inc", inc); g.add_edge(START, "bad")
    g.compile().invoke({"n": 0})
run("bad goto", d8)
