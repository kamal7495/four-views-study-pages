"""REST lab.  Usage: python lab.py <command>  (needs fastapi, uvicorn, httpx: src/labs/api/.venv).
Starts the Orders API (app.py) on port 8791, runs the command's real HTTP requests against it, and stops it."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); os.chdir(HERE)
COMMANDS = ["verbs", "errors", "idempotency", "paging", "caching", "versioning", "auth", "ratelimit", "contract", "debug", "statuses"]
cmd = sys.argv[1] if len(sys.argv) > 1 else ""
if cmd not in COMMANDS:
    print("usage: python lab.py " + "|".join(COMMANDS)); sys.exit(1)
from common import *
start_server()
exec(compile(open(os.path.join(HERE, "cmds", cmd + ".py")).read(), cmd + ".py", "exec"))
