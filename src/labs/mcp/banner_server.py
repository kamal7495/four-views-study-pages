"""d01: the same runbook server, but a start-up banner is printed to STDOUT (the protocol channel)."""
import runbook_server
print("Incident Runbook MCP server v1.0 ready", flush=True)          # look here: stdout is reserved for JSON-RPC
runbook_server.mcp.run("stdio")
