import urllib.request
try:
    urllib.request.urlopen("http://backend:8000/", timeout=2)
    print("client: first request succeeded")
except Exception as e:
    print("client: first request failed:", type(e).__name__, getattr(e, "reason", e))
