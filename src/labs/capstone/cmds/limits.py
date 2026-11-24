from fastapi.testclient import TestClient
from service import create_app
t = [0.0]; lim = guard.Limiter(per_minute=3, budget=5, clock=lambda: t[0])
c = TestClient(create_app(limiter=lim))
def ask(client): return c.post("/chat", json={"question": "How long is the warranty?"}, headers={"x-client": client}).status_code
print("client A, 5 quick requests (limit 3 per minute):", [ask("A") for _ in range(5)])
t[0] += 61; print("61 seconds later, client A:", ask("A"))
print("client B is limited separately:", [ask("B") for _ in range(3)], "<- but the shared daily budget of 5 is now used up")
print("budget used:", lim.used, "of", lim.budget)
print("== why limits matter: cost of a runaway client")
price_in, price_out = 3.0, 15.0   # illustrative dollars per million tokens
per_call = 800 * price_in / 1e6 + 300 * price_out / 1e6
print(f"illustrative call: 800 input + 300 output tokens at {price_in}/{price_out} per million = ${per_call:.4f}")
print(f"a loop of 10 requests per second for an hour = ${per_call * 10 * 3600:,.0f}; with 3 per minute per client = ${per_call * 3 * 60:.2f}")
