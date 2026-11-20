# Step 9: inspect the server live. The MCP Inspector was not installed for this lab, so a small probe of our own does the job.
import subprocess, sys, os
from wire import Server, HERE, PY
import lab_auth
tok = lab_auth.mint("alice", "runbook:read runbook:write")
print("$ python probe.py http://127.0.0.1:8781/mcp --token $TOKEN")
with Server(auth=True):
    out = subprocess.run([PY, os.path.join(HERE, "probe.py"), lab_auth.RESOURCE, "--token", tok], capture_output=True, text=True, cwd=HERE)
    print(out.stdout.rstrip(), out.stderr.rstrip()[-300:])
    print("\n$ python probe.py http://127.0.0.1:8781/mcp --token $TOKEN --call query_database '{\"sql\": \"select count(*) as n from error_logs\"}'")
    out = subprocess.run([PY, os.path.join(HERE, "probe.py"), lab_auth.RESOURCE, "--token", tok, "--call", "query_database", '{"sql": "select count(*) as n from error_logs"}'], capture_output=True, text=True, cwd=HERE)
    print("\n".join(out.stdout.rstrip().splitlines()[-1:]))
    print("\n$ the same probe without a token")
    out = subprocess.run([PY, os.path.join(HERE, "probe.py"), lab_auth.RESOURCE], capture_output=True, text=True, cwd=HERE)
    print(out.stdout.rstrip())
