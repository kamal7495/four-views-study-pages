# Step 10: connect the server to a LangGraph agent and verify tool discovery and execution end to end.
import subprocess, os
from wire import Server, HERE
import lab_auth
token = lab_auth.mint("alice", "runbook:read runbook:write")
print("$ python agent_lab.py http://127.0.0.1:8781/mcp <bearer token>      (python from .venv-agent: langgraph + langchain-mcp-adapters, mcp 1.30)")
with Server(auth=True):
    r = subprocess.run([os.path.join(HERE, ".venv-agent/bin/python"), os.path.join(HERE, "agent_lab.py"), lab_auth.RESOURCE, token], capture_output=True, text=True, cwd=HERE, timeout=120)
    print(r.stdout.rstrip())
    if r.returncode: print("EXIT", r.returncode, r.stderr[-600:])
