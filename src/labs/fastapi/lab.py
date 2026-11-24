"""FastAPI lab.  Usage: python lab.py <command>  (needs src/labs/api/.venv: fastapi, uvicorn, httpx).
Each command starts tasks_app.py with uvicorn, sends real requests and stops it."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); os.chdir(HERE)
COMMANDS = ["params", "models", "deps", "concurrency", "background", "middleware", "streaming", "testing", "workers", "debug"]
cmd = sys.argv[1] if len(sys.argv) > 1 else ""
if cmd not in COMMANDS:
    print("usage: python lab.py " + "|".join(COMMANDS)); sys.exit(1)
from common import *
exec(compile(open(os.path.join(HERE, "cmds", cmd + ".py")).read(), cmd + ".py", "exec"))
