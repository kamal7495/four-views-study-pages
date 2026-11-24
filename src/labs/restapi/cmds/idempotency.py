import httpx
c = client(); reset(c)
body = {"customer": "Acme", "items": [{"sku": "WIDGET", "qty": 1}]}
print("== a POST whose response is lost ==")
print("the server needs 1.0 s to answer; the client gives up after 0.3 s and retries")
short = httpx.Client(base_url=BASE, timeout=0.3)
def attempt(headers):
    try: short.post("/v1/orders", json=body, headers=headers); return "answered"
    except httpx.ReadTimeout: return "timed out"
n0 = len(c.get("/v1/orders", headers=H(), params={"limit": 50}).json()["items"])
print("without a key: attempt 1 %s, attempt 2 %s" % (attempt(H(**{"X-Debug-Delay": "1.0"})), attempt(H(**{"X-Debug-Delay": "1.0"}))))
import time; time.sleep(2.2)
n1 = len(c.get("/v1/orders", headers=H(), params={"limit": 50}).json()["items"])
print("orders created by the two attempts: %d (the customer is charged twice)" % (n1 - n0))
print()
print("== the same retry with an Idempotency-Key ==")
key = {"Idempotency-Key": "order-7f3a"}
print("attempt 1 %s, attempt 2 %s" % (attempt(H(**key, **{"X-Debug-Delay": "1.0"})), attempt(H(**key, **{"X-Debug-Delay": "1.0"}))))
time.sleep(2.2)
n2 = len(c.get("/v1/orders", headers=H(), params={"limit": 50}).json()["items"])
print("orders created by the two attempts: %d" % (n2 - n1))
r = c.post("/v1/orders", json=body, headers=H(**key)); print("a third request with the same key: %s" % show(r))
print()
print("== a key reused with a different body is an error ==")
print(show(c.post("/v1/orders", json={"customer": "Other", "items": [{"sku": "GADGET", "qty": 5}]}, headers=H(**key))))
print("a key is scoped to the caller: bob sends the same key and creates his own order: %s" % show(c.post("/v1/orders", json=body, headers=H("bob", **key)), keys=("location", "idempotent-replay")))
