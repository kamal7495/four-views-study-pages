"""A SCRIPTED planner (no LLM): it picks tools by keyword, so the loop, the tool schemas and the guards can be examined."""
idx = Index(DOCS)
ORDERS = {"A100": {"status": "shipped", "days": 2}, "A200": {"status": "delivered", "days": 40}}
def lookup_order(order_id):
    if order_id not in ORDERS: raise KeyError("unknown order " + order_id)
    return ORDERS[order_id]
def search_handbook(q): return [(s, c[0]) for s, c in idx.search(q, 2)]
TOOLS = {"lookup_order": lookup_order, "search_handbook": search_handbook}
def plan(task, memory):
    import re
    m = re.search(r"\b[A-Z]\d{3}\b", task)
    if m and "order" not in memory: return ("lookup_order", m.group())
    if "handbook" not in memory: return ("search_handbook", "how long do I have to return something" if "return" in task.lower() else task)
    return ("finish", None)
def run(task, max_steps=4):
    memory, trace = {}, []
    for step in range(max_steps):
        tool, arg = plan(task, memory)
        if tool == "finish": trace.append("finish"); break
        try: res = TOOLS[tool](arg)
        except Exception as e: res = "error: " + str(e)
        memory["order" if tool == "lookup_order" else "handbook"] = res; trace.append(f"{tool}({arg!r}) -> {str(res)[:48]}")
    else: trace.append("STOPPED: step limit reached")
    return memory, trace
mem, tr = run("Can I return order A200?"); print("task: Can I return order A200?"); [print("  ", t) for t in tr]
order = mem["order"]; rule = mem["handbook"][0][1]
print("   decision (code, not the model):", "outside the 30-day window" if order["days"] > 30 else "within the window", f"| order is {order['days']} days old")
mem, tr = run("Can I return order Z999?"); print("task: Can I return order Z999?"); [print("  ", t) for t in tr]
mem, tr = run("What are the opening hours?"); print("task: What are the opening hours?"); [print("  ", t) for t in tr]
mem, tr = run("Return order A100", max_steps=1); print("with max_steps=1:"); [print("  ", t) for t in tr]
print("tool arguments come from user text, so validate them: lookup_order('A100; DROP TABLE') ->", end=" ")
try: lookup_order("A100; DROP TABLE")
except KeyError as e: print("KeyError", e)
