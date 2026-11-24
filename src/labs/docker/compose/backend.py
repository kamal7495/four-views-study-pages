import time, http.server
time.sleep(6)   # a slow start, like a database that is still initialising
http.server.HTTPServer(("", 8000), http.server.SimpleHTTPRequestHandler).serve_forever()
