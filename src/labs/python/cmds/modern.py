import asyncio, sys
async def ok(n, d): await asyncio.sleep(d); return n
async def bad(): await asyncio.sleep(0.01); raise ValueError("boom")
async def main():
    try:
        async with asyncio.TaskGroup() as tg:
            tg.create_task(ok(1, 0.2)); tg.create_task(bad()); t3 = tg.create_task(ok(3, 0.2))
    except* ValueError as eg:
        print("python", sys.version.split()[0], "| TaskGroup raised an ExceptionGroup with", len(eg.exceptions), "ValueError:", eg.exceptions[0], "| sibling task cancelled:", t3.cancelled())
asyncio.run(main())
async def t():
    try:
        async with asyncio.timeout(0.05): await asyncio.sleep(1)
    except TimeoutError: print("asyncio.timeout(0.05) raised TimeoutError")
asyncio.run(t())
def f(x):
    match x:
        case {"op": "add", "args": [a, b]}: return a + b
        case [first, *rest]: return (first, len(rest))
        case _: return None
print("match on a dict, a list and another value:", f({"op": "add", "args": [2, 3]}), f([9, 8, 7]), f(5))
