"""Run the runbook server over Streamable HTTP.   python serve_http.py [--auth] [--port 8781] [--stateless]"""
import argparse, sys
import uvicorn
from pydantic import AnyHttpUrl
from mcp.server.auth.settings import AuthSettings
import runbook_server, lab_auth

ap = argparse.ArgumentParser()
ap.add_argument("--auth", action="store_true"); ap.add_argument("--port", type=int, default=8781); ap.add_argument("--stateless", action="store_true")
a = ap.parse_args()
kwargs = {}
if a.auth:
    kwargs = dict(token_verifier=lab_auth.JwtVerifier(),
                  auth=AuthSettings(issuer_url=AnyHttpUrl(lab_auth.ISSUER), resource_server_url=AnyHttpUrl(lab_auth.RESOURCE), required_scopes=["runbook:read"], validate_token_resource=True))
server = runbook_server.build(**kwargs)
app = server.streamable_http_app(stateless_http=a.stateless)
print(f"runbook MCP server on http://127.0.0.1:{a.port}/mcp  auth={a.auth} stateless={a.stateless}", file=sys.stderr)
uvicorn.run(app, host="127.0.0.1", port=a.port, log_level="warning")
