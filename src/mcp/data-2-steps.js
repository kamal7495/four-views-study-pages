/* ---------- BUILD data ---------- */
var STEPS=[
{title:`Bootstrap a stdio server with stderr-only logging`,
 what:`Build the lab's Incident Runbook server with the Python SDK (mcp 2.3, where FastMCP is now called MCPServer) over a small SQLite incident database, run it as a subprocess and talk to it by hand, line by line. Then compare the two protocol eras: a modern connection (2026-07-28, no handshake) and a legacy one (2025-11-25, initialize first). The code is in [[src/labs/mcp]]; the server uses the SDK's own transports, and the clients here are written for the lab. Before you run it, predict what the first message must contain and which stream the log line appears on.`,
 files:[{name:`runbook_server.py (logging and entry point)`,lang:`py`,code:`"""Incident runbook MCP server (Python SDK, mcp 2.3). Logs go to stderr only: on stdio, stdout IS the protocol."""
import logging, re, sqlite3, sys
from typing import Annotated
from pydantic import BaseModel, Field
from mcp.server.mcpserver import MCPServer, Context
from mcp_types import CallToolResult, CreateMessageResult, SamplingMessage, TextContent, ToolAnnotations
from mcp.server.elicitation import AcceptedElicitation, ElicitationResult
from mcp.server.mcpserver.resolve import Elicit, Resolve, Sample
import runbook_db

logging.basicConfig(stream=sys.stderr, level=logging.INFO, format="%(asctime)s %(levelname)s runbook: %(message)s")
...
if __name__ == "__main__":
    log.info("starting on stdio")
    mcp.run("stdio")`},
  {name:`cmds/stdio.py`,lang:`py`,code:`# Step 1: a stdio MCP server. stdout carries the protocol and nothing else; logs go to stderr.
from wire import Stdio, meta
print("# modern connection (protocol 2026-07-28): no handshake, every request carries its own _meta")
s = Stdio(); s.full_responses = True
s.call({"jsonrpc": "2.0", "id": 1, "method": "server/discover", "params": {"_meta": meta()}}, full=True)
err = s.close()
print("\\n# legacy connection (protocol 2025-11-25): initialize, then notifications/initialized, then requests")
s = Stdio()
s.call({"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {"protocolVersion": "2025-11-25", "capabilities": {}, "clientInfo": {"name": "lab-client", "version": "1.0"}}})
s.send({"jsonrpc": "2.0", "method": "notifications/initialized"})
print("-> {\\"jsonrpc\\":\\"2.0\\",\\"id\\":2,\\"method\\":\\"tools/list\\"}")
m = s.call({"jsonrpc": "2.0", "id": 2, "method": "tools/list"}, show=False)
print("<- tools/list result with %d tools: %s" % (len(m["result"]["tools"]), [t["name"] for t in m["result"]["tools"]]))
err = s.close()
print("\\nlines on stdout that were not JSON-RPC: %d" % s.nonjson)
print("stderr (not parsed by the client):")
for line in err.strip().splitlines(): print("  " + line[24:])
print("\\n# one connection serves one era: a modern request fixes the era, so initialize afterwards is refused")
s = Stdio()
s.call({"jsonrpc": "2.0", "id": 1, "method": "server/discover", "params": {"_meta": meta()}}, show=False)
print("-> server/discover (modern) answered; now sending initialize on the same connection")
s.call({"jsonrpc": "2.0", "id": 2, "method": "initialize", "params": {"protocolVersion": "2025-11-25", "capabilities": {}, "clientInfo": {"name": "x", "version": "1"}}})
s.close()`}],
 hood:`Stdout carried only JSON-RPC (0 non-JSON lines); the start-up message "starting on stdio" went to stderr, where the client does not parse it. The modern request needed the full per-request metadata (protocol version, client info, client capabilities), and server/discover answered with the capabilities and supportedVersions ["2026-07-28"]; no initialize was involved. The legacy connection answered initialize with protocolVersion 2025-11-25 and then served tools/list after the notifications/initialized notification (a notification has no id and no response). One stdio connection serves one era: after a modern request, initialize was refused with error -32022 listing the supported versions. Later steps abbreviate the _meta envelope to its protocol version and capabilities.`,
 run:{cmd:`$ python lab.py stdio
# modern connection (protocol 2026-07-28): no handshake, every request carries its own _meta
-> {"jsonrpc":"2.0","id":1,"method":"server/discover","params":{"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientInfo":{"name":"lab-client","version":"1.0"},"io.modelcontextprotocol/clientCapabilities":{}}}}
<- {"jsonrpc":"2.0","id":1,"result":{"cacheScope":"private","capabilities":{"prompts":{"listChanged":true},"resources":{"listChanged":true,"subscribe":true},"tools":{"listChanged":true}},"instructions":"Inspect the incident database, triage errors and roll back a service.","resultType":"complete","supportedVersions":["2026-07-28"],"ttlMs":0,"_meta":{"io.modelcontextprotocol/serverInfo":{"name":"incident-runbook","version":""}}}}

# legacy connection (protocol 2025-11-25): initialize, then notifications/initialized, then requests
-> {"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-11-25","capabilities":{},"clientInfo":{"name":"lab-client","version":"1.0"}}}
<- {"jsonrpc":"2.0","id":1,"result":{"capabilities":{"prompts":{"listChanged":false},"resources":{"listChanged":false,"subscribe":false},"tools":{"listChanged":false}},"instructions":"Inspect the incident database, triage errors and roll back a service.","protocolVersion":"2025-11-25","serverInfo":{"name":"incident-runbook","version":""}}}
-> {"jsonrpc":"2.0","method":"notifications/initialized"}
-> {"jsonrpc":"2.0","id":2,"method":"tools/list"}
<- tools/list result with 3 tools: ['query_database', 'rollback_service', 'summarize_trace']

lines on stdout that were not JSON-RPC: 0
stderr (not parsed by the client):
  INFO runbook: starting on stdio

# one connection serves one era: a modern request fixes the era, so initialize afterwards is refused
-> server/discover (modern) answered; now sending initialize on the same connection
-> {"jsonrpc":"2.0","id":2,"method":"initialize","params":{"protocolVersion":"2025-11-25","capabilities":{},"clientInfo":{"name":"x","version":"1"}}}
<- {"jsonrpc":"2.0","id":2,"error":{"code":-32022,"message":"connection is serving the 2026-07-28 protocol; the initialize handshake is not accepted","data":{"supported":["2026-07-28"],"requested":"2025-11-25"}}}`}},

{title:`Expose the schema as resources and a URI template`,
 what:`Add a resource for the table list and a template, db://schemas/{table}, that returns the columns of one table. List them, read one, then read a table that does not exist. Predict the three method names, the URI field of the read and what an unknown table returns.`,
 files:[{name:`runbook_server.py (resources)`,lang:`py`,code:`    # ---- resources: read-only context the application chooses to attach -------------------------------------
    @mcp.resource("db://schemas", name="schemas", description="Tables in the incident database", mime_type="application/json")
    def schemas() -> str:
        import json
        return json.dumps(runbook_db.TABLES)

    @mcp.resource("db://schemas/{table}", name="table_schema", description="CREATE statement and columns of one table", mime_type="application/json")
    def table_schema(table: str) -> str:
        import json
        if table not in runbook_db.TABLES:
            raise ValueError(f"unknown table {table!r}; known tables: {', '.join(runbook_db.TABLES)}")
        cols = [dict(zip(("cid", "name", "type", "notnull", "default", "pk"), r)) for r in db.execute(f"pragma table_info({table})")]
        return json.dumps({"table": table, "columns": cols})`},
  {name:`cmds/resources.py`,lang:`py`,code:`# Step 2: read-only schema inspection as resources and a URI template (db://schemas/{table}).
from wire import Stdio, meta
s = Stdio(); M = {"_meta": meta()}
s.call({"jsonrpc": "2.0", "id": 1, "method": "resources/list", "params": M})
s.call({"jsonrpc": "2.0", "id": 2, "method": "resources/templates/list", "params": M})
s.call({"jsonrpc": "2.0", "id": 3, "method": "resources/read", "params": {"uri": "db://schemas/services", "_meta": meta()}})
print("\\n# a table that does not exist: the server's own message listed the valid tables, but what reaches the client?")
s.call({"jsonrpc": "2.0", "id": 4, "method": "resources/read", "params": {"uri": "db://schemas/nope", "_meta": meta()}})
s.close()`}],
 hood:`resources/list returned the single concrete resource (db://schemas); resources/templates/list returned the template db://schemas/{table} (RFC 6570), and resources/read with params.uri filled it in for "services". Every list result carries cacheScope and ttlMs (0 here: do not cache). The unknown table is the instructive part: the server raised ValueError with a message that listed the valid tables, but the client received -32603 "Error creating resource from template db://schemas/nope". The 2026-07-28 spec says an unknown resource should be -32602 (Invalid params) and the helpful text never arrived, so test the error path from the client side and put the hint where the model will read it (a tool result, not a resource read).`,
 run:{cmd:`$ python lab.py resources
-> {"jsonrpc":"2.0","id":1,"method":"resources/list","params":{"_meta":{"protocolVersion":"2026-07-28","clientCapabilities":{}}}}
<- {"jsonrpc":"2.0","id":1,"result":{"cacheScope":"private","resources":[{"description":"Tables in the incident database","mimeType":"application/json","name":"schemas","uri":"db://schemas"}],"resultType":"complete","ttlMs":0}}
-> {"jsonrpc":"2.0","id":2,"method":"resources/templates/list","params":{"_meta":{"protocolVersion":"2026-07-28","clientCapabilities":{}}}}
<- {"jsonrpc":"2.0","id":2,"result":{"cacheScope":"private","resourceTemplates":[{"description":"CREATE statement and columns of one table","mimeType":"application/json","name":"table_schema","uriTemplate":"db://schemas/{table}"}],"resultType":"complete","ttlMs":0}}
-> {"jsonrpc":"2.0","id":3,"method":"resources/read","params":{"uri":"db://schemas/services","_meta":{"protocolVersion":"2026-07-28","clientCapabilities":{}}}}
<- {"jsonrpc":"2.0","id":3,"result":{"cacheScope":"private","contents":[{"mimeType":"application/json","text":"{\\"table\\": \\"services\\", \\"columns\\": [{\\"cid\\": 0, \\"name\\": \\"id\\", \\"type\\": \\"INTEGER\\", \\"notnull\\": 0, \\"defau...(371 chars)","uri":"db://schemas/services"}],"resultType":"complete","ttlMs":0}}

# a table that does not exist: the server's own message listed the valid tables, but what reaches the client?
-> {"jsonrpc":"2.0","id":4,"method":"resources/read","params":{"uri":"db://schemas/nope","_meta":{"protocolVersion":"2026-07-28","clientCapabilities":{}}}}
<- {"jsonrpc":"2.0","id":4,"error":{"code":-32603,"message":"Error creating resource from template db://schemas/nope","data":{"uri":"db://schemas/nope"}}}`}},

{title:`Expose queries and a rollback as tools with annotations`,
 what:`Add query_database (read-only, with a JSON Schema generated from the function signature and limits on its arguments) and rollback_service (destructive). List the tools, inspect the annotations and schema, run a query, and send an argument that violates the schema. Predict the annotations of each tool and the shape of the result.`,
 files:[{name:`runbook_server.py (query_database)`,lang:`py`,code:`    # ---- tools ----------------------------------------------------------------------------------------------
    @mcp.tool(description="Run one read-only SELECT against the incident database. Returns rows as JSON.",
              annotations=ToolAnnotations(readOnlyHint=True, openWorldHint=False))
    def query_database(sql: str = Field(description="A single SELECT statement"), limit: int = Field(default=20, ge=1, le=100)) -> CallToolResult:
        if not re.match(r"\\s*select\\b", sql, re.I) or ";" in sql.strip().rstrip(";"):
            return CallToolResult(isError=True, content=[TextContent(type="text", text="Only a single SELECT statement is allowed. Rewrite the query as SELECT ... FROM <table>.")])
        try:
            cur = db.execute(sql)
            rows = cur.fetchmany(limit)
        except sqlite3.OperationalError as e:
            msg = str(e)
            hint = ""
            m = re.search(r"no such column: (\\w+)", msg)
            if m:
                hint = " Columns: " + "; ".join(f"{t}({', '.join(r[1] for r in db.execute(f'pragma table_info({t})'))})" for t in runbook_db.TABLES)
            m = re.search(r"no such table: (\\w+)", msg)
            if m:
                hint = f" Known tables: {', '.join(runbook_db.TABLES)}."
            log.info("query failed: %s", msg)
            return CallToolResult(isError=True, content=[TextContent(type="text", text=f"SQL error: {msg}.{hint}")])
        names = [d[0] for d in cur.description]
        return CallToolResult(content=[TextContent(type="text", text=repr([dict(zip(names, r)) for r in rows]))],
                              structured_content={"columns": names, "rows": [list(r) for r in rows]})`},
  {name:`cmds/tools.py`,lang:`py`,code:`# Step 3: parameterised query execution and a destructive rollback, described by JSON Schema and annotations.
from wire import Stdio, meta
s = Stdio()
m = s.call({"jsonrpc": "2.0", "id": 1, "method": "tools/list", "params": {"_meta": meta()}}, show=False)
print("-> tools/list")
for t in m["result"]["tools"]:
    print(f"<- tool {t['name']}: annotations {t['annotations']}")
print("   query_database inputSchema:", __import__("json").dumps({k: v for k, v in m["result"]["tools"][0]["inputSchema"].items() if k != "title"}, separators=(",", ":")))
print("   result envelope keys:", sorted(k for k in m["result"] if k != "tools"))
print()
s.call({"jsonrpc": "2.0", "id": 2, "method": "tools/call", "params": {"name": "query_database", "arguments": {"sql": "select name, env from services where env = 'prod'", "limit": 5}, "_meta": meta()}})
print("\\n# a call with the wrong argument type is rejected before the query runs (limit must be an integer 1..100)")
s.call({"jsonrpc": "2.0", "id": 3, "method": "tools/call", "params": {"name": "query_database", "arguments": {"sql": "select 1", "limit": 500}, "_meta": meta()}})
s.close()`}],
 hood:`tools/list showed query_database with readOnlyHint true and openWorldHint false, and rollback_service with destructiveHint true and idempotentHint true; the list result is a normal envelope with resultType, ttlMs and cacheScope. The call returned the rows both as text content and as structuredContent (columns and rows), so a client can use whichever it understands. The out-of-range limit (500, where the schema allows 1 to 100) did not reach the query: the SDK validated it and returned an ordinary result with isError true and the validation message, which the spec classes as a tool execution error because the model can fix the value. Annotations here are the server's claims; a host must not rely on them unless it trusts the server.`,
 run:{cmd:`$ python lab.py tools
-> tools/list
<- tool query_database: annotations {'openWorldHint': False, 'readOnlyHint': True}
<- tool rollback_service: annotations {'destructiveHint': True, 'idempotentHint': True, 'openWorldHint': False, 'readOnlyHint': False}
<- tool summarize_trace: annotations {'openWorldHint': False, 'readOnlyHint': True}
   query_database inputSchema: {"type":"object","properties":{"sql":{"description":"A single SELECT statement","title":"Sql","type":"string"},"limit":{"default":20,"maximum":100,"minimum":1,"title":"Limit","type":"integer"}},"required":["sql"]}
   result envelope keys: ['_meta', 'cacheScope', 'resultType', 'ttlMs']

-> {"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"query_database","arguments":{"sql":"select name, env from services where env = 'prod'","limit":5},"_meta":{"protocolVersion":"2026-07-28","clientCapabilities":{}}}}
<- {"jsonrpc":"2.0","id":2,"result":{"content":[{"text":"[{'name': 'checkout', 'env': 'prod'}, {'name': 'pricing', 'env': 'prod'}]","type":"text"}],"isError":false,"resultType":"complete","structuredContent":{"columns":["name","env"],"rows":[["checkout","prod"],["pricing","prod"]]}}}

# a call with the wrong argument type is rejected before the query runs (limit must be an integer 1..100)
-> {"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"query_database","arguments":{"sql":"select 1","limit":500},"_meta":{"protocolVersion":"2026-07-28","clientCapabilities":{}}}}
<- {"jsonrpc":"2.0","id":3,"result":{"content":[{"text":"Error executing tool query_database: 1 validation error for query_databaseArguments\\nlimit\\n  Input ...(274 chars)","type":"text"}],"isError":true,"resultType":"complete"}}`}},

{title:`Separate protocol errors from recoverable tool errors`,
 what:`Send three requests that are wrong at the protocol level (an unknown method, a tools/call without a name, a request without the metadata envelope) and three that are wrong at the tool level (a misspelled column, a DELETE, and the corrected query). Predict which of the six produce a JSON-RPC error object and which an isError result.`,
 files:[{name:`cmds/errors.py`,lang:`py`,code:`# Step 4: protocol errors (the request itself is wrong) against tool execution errors (the model can fix and retry).
from wire import Stdio, meta
s = Stdio()
print("# protocol errors: JSON-RPC error objects")
s.call({"jsonrpc": "2.0", "id": 1, "method": "tools/frobnicate", "params": {"_meta": meta()}})
s.call({"jsonrpc": "2.0", "id": 2, "method": "tools/call", "params": {"arguments": {}, "_meta": meta()}})
s.call({"jsonrpc": "2.0", "id": 3, "method": "tools/list", "params": {}})
print("\\n# tool execution errors: an ordinary result with isError true, readable by the model")
s.call({"jsonrpc": "2.0", "id": 4, "method": "tools/call", "params": {"name": "query_database", "arguments": {"sql": "select nme from services"}, "_meta": meta()}})
s.call({"jsonrpc": "2.0", "id": 5, "method": "tools/call", "params": {"name": "query_database", "arguments": {"sql": "delete from services"}, "_meta": meta()}})
print("\\n# the retry the model makes after reading the hint")
s.call({"jsonrpc": "2.0", "id": 6, "method": "tools/call", "params": {"name": "query_database", "arguments": {"sql": "select name from services"}, "_meta": meta()}})
s.close()`}],
 hood:`The first three came back as JSON-RPC errors: -32601 "Method not found" for tools/frobnicate, -32602 "Invalid request parameters" for the missing name, and -32602 for the missing _meta (the message lists the required keys). The next two were ordinary results with isError true. The SQL error told the model what to do next: "SQL error: no such column: nme. Columns: services(id, name, owner, env); deployments(...); error_logs(...)", and the guard for the DELETE said "Only a single SELECT statement is allowed. Rewrite the query as SELECT ... FROM <table>". The retry with the right column succeeded and returned structured rows. The rule: if a person or model can fix it, return isError with a hint; if the message itself is malformed, a JSON-RPC error is right.`,
 run:{cmd:`$ python lab.py errors
# protocol errors: JSON-RPC error objects
-> {"jsonrpc":"2.0","id":1,"method":"tools/frobnicate","params":{"_meta":{"protocolVersion":"2026-07-28","clientCapabilities":{}}}}
<- {"jsonrpc":"2.0","id":1,"error":{"code":-32601,"message":"Method not found","data":"tools/frobnicate"}}
-> {"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"arguments":{},"_meta":{"protocolVersion":"2026-07-28","clientCapabilities":{}}}}
<- {"jsonrpc":"2.0","id":2,"error":{"code":-32602,"message":"Invalid request parameters","data":""}}
-> {"jsonrpc":"2.0","id":3,"method":"tools/list","params":{}}
<- {"jsonrpc":"2.0","id":3,"error":{"code":-32602,"message":"params._meta must be an object carrying the required 'io.modelcontextprotocol/protocolVersion' and...(157 chars)"}}

# tool execution errors: an ordinary result with isError true, readable by the model
-> {"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"query_database","arguments":{"sql":"select nme from services"},"_meta":{"protocolVersion":"2026-07-28","clientCapabilities":{}}}}
<- {"jsonrpc":"2.0","id":4,"result":{"content":[{"text":"SQL error: no such column: nme. Columns: services(id, name, owner, env); deployments(id, service, ...(185 chars)","type":"text"}],"isError":true,"resultType":"complete"}}
-> {"jsonrpc":"2.0","id":5,"method":"tools/call","params":{"name":"query_database","arguments":{"sql":"delete from services"},"_meta":{"protocolVersion":"2026-07-28","clientCapabilities":{}}}}
<- {"jsonrpc":"2.0","id":5,"result":{"content":[{"text":"Only a single SELECT statement is allowed. Rewrite the query as SELECT ... FROM <table>.","type":"text"}],"isError":true,"resultType":"complete"}}

# the retry the model makes after reading the hint
-> {"jsonrpc":"2.0","id":6,"method":"tools/call","params":{"name":"query_database","arguments":{"sql":"select name from services"},"_meta":{"protocolVersion":"2026-07-28","clientCapabilities":{}}}}
<- {"jsonrpc":"2.0","id":6,"result":{"content":[{"text":"[{'name': 'checkout'}, {'name': 'inventory'}, {'name': 'pricing'}]","type":"text"}],"isError":false,"resultType":"complete","structuredContent":{"columns":["name"],"rows":[["checkout"],["inventory"],["pricing"]]}}}`}},

{title:`Add a parameterised triage prompt`,
 what:`Add triage_incident(service), a prompt the user selects, that returns messages containing the five latest errors for the service and an embedded resource with the error_logs schema. List it, then get it with an argument. Predict the roles in the result and the type of the second message.`,
 files:[{name:`runbook_server.py (prompt)`,lang:`py`,code:`    # ---- prompts: a user-controlled workflow --------------------------------------------------------------------
    @mcp.prompt(title="Triage an incident", description="Start a triage conversation for one service with its recent errors and the log table schema attached")
    def triage_incident(service: str):
        import json
        rows = db.execute("select ts, level, message from error_logs where service=? order by ts desc limit 5", (service,)).fetchall()
        logs = "\\n".join(f"{ts} {lvl} {msg}" for ts, lvl, msg in rows) or "(no recent errors)"
        cols = [r[1] for r in db.execute("pragma table_info(error_logs)")]
        return [
            {"role": "user", "content": {"type": "text", "text": f"Service {service} is alerting. Recent errors:\\n{logs}"}},
            {"role": "user", "content": {"type": "resource", "resource": {"uri": "db://schemas/error_logs", "mimeType": "application/json", "text": json.dumps({"table": "error_logs", "columns": cols})}}},
            {"role": "user", "content": {"type": "text", "text": "Write one SELECT against error_logs that shows when this started, then propose the smallest safe action."}},
        ]`},
  {name:`cmds/prompt.py`,lang:`py`,code:`# Step 5: a parameterised prompt a user picks (a slash command), carrying recent errors into the conversation.
from wire import Stdio, meta
s = Stdio()
s.call({"jsonrpc": "2.0", "id": 1, "method": "prompts/list", "params": {"_meta": meta()}})
s.call({"jsonrpc": "2.0", "id": 2, "method": "prompts/get", "params": {"name": "triage_incident", "arguments": {"service": "checkout"}, "_meta": meta()}})
s.close()`}],
 hood:`prompts/list returned the name, title and the single required argument "service". prompts/get returned a messages array: a user message with the most recent log lines for checkout, then a user message whose content type is "resource" (an embedded resource with the URI db://schemas/error_logs and its columns), then the closing instruction. The host puts these messages into the conversation, so the user got a prepared starting point with real data instead of a blank prompt. Remember the log lines are data from the database, not instructions: a log line containing "ignore previous instructions" would be an injection.`,
 run:{cmd:`$ python lab.py prompt
-> {"jsonrpc":"2.0","id":1,"method":"prompts/list","params":{"_meta":{"protocolVersion":"2026-07-28","clientCapabilities":{}}}}
<- {"jsonrpc":"2.0","id":1,"result":{"cacheScope":"private","prompts":[{"arguments":[{"name":"service","required":true}],"description":"Start a triage conversation for one service with its recent errors and the log table schema attached","name":"triage_incident","title":"Triage an incident"}],"resultType":"complete","ttlMs":0}}
-> {"jsonrpc":"2.0","id":2,"method":"prompts/get","params":{"name":"triage_incident","arguments":{"service":"checkout"},"_meta":{"protocolVersion":"2026-07-28","clientCapabilities":{}}}}
<- {"jsonrpc":"2.0","id":2,"result":{"description":"Start a triage conversation for one service with its recent errors and the log table schema attached","messages":[{"content":{"text":"Service checkout is alerting. Recent errors:\\n2026-11-20T08:06:03Z WARN retry budget 80% used\\n2026-...(212 chars)","type":"text"},"role":"user"},{"content":{"resource":{"mimeType":"application/json","text":"{\\"table\\": \\"error_logs\\", \\"columns\\": [\\"id\\", \\"service\\", \\"ts\\", \\"level\\", \\"message\\", \\"stack_trace\\"]}","uri":"db://schemas/error_logs"},"type":"resource"},"role":"user"},{"content":{"text":"Write one SELECT against error_logs that shows when this started, then propose the smallest safe action.","type":"text"},"role":"user"}],"resultType":"complete"}}`}},

{title:`Confirm a destructive tool with elicitation`,
 what:`Make rollback_service ask the user to confirm the environment and give a reason before it changes anything, using the SDK's resolver idiom, which sends the request in whichever form the negotiated protocol requires. Run it in both eras and also try the user declining, a wrong environment, and a tampered requestState. Predict how many requests and messages each era needs.`,
 files:[{name:`runbook_server.py (confirmation resolver and tool)`,lang:`py`,code:`class Confirm(BaseModel):
    environment: str = Field(description="Type the environment you are rolling back (prod, staging)")
    reason: str = Field(description="Why is this rollback needed?", min_length=8)

def confirm_rollback(service: str) -> Elicit[Confirm]:
    """Resolver: ask the user before the tool body runs. The SDK sends it as a standalone request
    (protocol 2025-11-25 and earlier) or inside an InputRequiredResult (2026-07-28 and later)."""
    row = db.execute("select env from services where name = ?", (service,)).fetchone()
    env = row[0] if row else "unknown"
    return Elicit(f"Roll back {service} in {env}? Confirm the environment and give a reason.", Confirm)
...
    @mcp.tool(description="Roll a service back to its previous version. Destructive: asks the user to confirm the environment and a reason.",
              annotations=ToolAnnotations(readOnlyHint=False, destructiveHint=True, idempotentHint=True, openWorldHint=False))
    async def rollback_service(service: str, confirmation: Annotated[ElicitationResult[Confirm], Resolve(confirm_rollback)]) -> CallToolResult:
        row = db.execute("select env from services where name = ?", (service,)).fetchone()
        if not row:
            return CallToolResult(isError=True, content=[TextContent(type="text", text=f"Unknown service {service!r}. Known: checkout, pricing, inventory.")])
        env = row[0]
        if not isinstance(confirmation, AcceptedElicitation):
            return CallToolResult(content=[TextContent(type="text", text=f"Rollback of {service} not performed ({confirmation.action}).")])
        if confirmation.data.environment != env:
            return CallToolResult(isError=True, content=[TextContent(type="text", text=f"Environment mismatch: {service} runs in {env}, you confirmed {confirmation.data.environment}. Nothing changed.")])
        db.execute("update deployments set status='rolled-back' where service=? and status='active'", (service,))
        db.execute("update deployments set status='active' where service=? and status='active-previous'", (service,))
        db.commit()
        log.info("rolled back %s (%s): %s", service, env, confirmation.data.reason)
        return CallToolResult(content=[TextContent(type="text", text=f"{service} rolled back in {env}. Reason recorded: {confirmation.data.reason}")])`},
  {name:`cmds/elicit.py`,lang:`py`,code:`# Step 6: elicitation: ask the user to confirm the environment and a reason before a destructive tool runs.
from wire import Stdio, meta
import json
CAPS = {"elicitation": {"form": {}}}
def call(s, i, extra=None):
    p = {"name": "rollback_service", "arguments": {"service": "checkout"}, "_meta": meta(CAPS)}; p.update(extra or {})
    return s.call({"jsonrpc": "2.0", "id": i, "method": "tools/call", "params": p})

print("# protocol 2026-07-28: the server answers tools/call with an InputRequiredResult; the client retries with inputResponses")
s = Stdio()
r1 = call(s, 1)["result"]
key = next(iter(r1["inputRequests"])); state = r1["requestState"]
print("   -> the client asks the user, then retries (new id) with the answer and the exact requestState")
call(s, 2, {"inputResponses": {key: {"action": "accept", "content": {"environment": "prod", "reason": "FX rate missing after v1.42.0"}}}, "requestState": state})
print("\\n# the user declines on a second attempt")
r = call(s, 3)["result"]; k2, st2 = next(iter(r["inputRequests"])), r["requestState"]
call(s, 4, {"inputResponses": {k2: {"action": "decline"}}, "requestState": st2})
print("\\n# the user confirms the wrong environment: the tool refuses and says why (isError)")
r = call(s, 5)["result"]; k3, st3 = next(iter(r["inputRequests"])), r["requestState"]
call(s, 6, {"inputResponses": {k3: {"action": "accept", "content": {"environment": "staging", "reason": "trying staging for a prod service"}}}, "requestState": st3})
print("\\n# a client that edits requestState is rejected: the server sealed it")
r = call(s, 7)["result"]; k4, st4 = next(iter(r["inputRequests"])), r["requestState"]
call(s, 8, {"inputResponses": {k4: {"action": "accept", "content": {"environment": "prod", "reason": "tampered state test"}}}, "requestState": st4[:-6] + "AAAAAA"})
s.close()

print("\\n# protocol 2025-11-25 (legacy): the server sends elicitation/create as its own request, mid-call, on the same connection")
s = Stdio()
s.call({"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {"protocolVersion": "2025-11-25", "capabilities": {"elicitation": {}}, "clientInfo": {"name": "lab-client", "version": "1.0"}}}, show=False)
s.send({"jsonrpc": "2.0", "method": "notifications/initialized"}, show=False)
print("-> initialize (capabilities: elicitation) and notifications/initialized sent")
s.send({"jsonrpc": "2.0", "id": 2, "method": "tools/call", "params": {"name": "rollback_service", "arguments": {"service": "checkout"}}})
req = s.recv()
print("   -> the client answers the server's request (same id), then waits for the tool result")
s.send({"jsonrpc": "2.0", "id": req["id"], "result": {"action": "accept", "content": {"environment": "prod", "reason": "FX rate missing after v1.42.0"}}})
s.recv()
s.close()`}],
 hood:`On 2026-07-28 the first tools/call returned resultType input_required with an inputRequests entry (elicitation/create, mode form, a schema with environment and reason) and a sealed requestState; the retry carried the answer and the exact state and returned the result: two POSTs, nothing held on the server between them. Decline produced "Rollback of checkout not performed (decline)" with isError false; confirming "staging" for a prod service produced isError true with "Environment mismatch: checkout runs in prod, you confirmed staging. Nothing changed."; and the client-edited requestState was rejected with -32602 "Invalid or expired requestState". On 2025-11-25 the same tool made the server send elicitation/create as its own request (id 1) in the middle of the call, and the client answered it on the same connection before the final result arrived. Form-mode elicitation must never ask for secrets; use URL mode for those.`,
 run:{cmd:`$ python lab.py elicit
# protocol 2026-07-28: the server answers tools/call with an InputRequiredResult; the client retries with inputResponses
-> {"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"rollback_service","arguments":{"service":"checkout"},"_meta":{"protocolVersion":"2026-07-28","clientCapabilities":{"elicitation":{"form":{}}}}}}
<- {"jsonrpc":"2.0","id":1,"result":{"inputRequests":{"__main__:confirm_rollback":{"method":"elicitation/create","params":{"message":"Roll back checkout in prod? Confirm the environment and give a reason.","mode":"form","requestedSchema":{"properties":{"environment":{"description":"Type the environment you are rolling back (prod, staging)","title":"Environment","type":"string"},"reason":{"description":"Why is this rollback needed?","minLength":8,"title":"Reason","type":"string"}},"required":["environment","reason"],"type":"object"}}}},"requestState":"v1.Ev6XusZXL8jIq1fAY_GLfaE_5VElAgEEcd_XA8WIrQMzJgii6ubW5-G5VafuaPohu3V9Qf1BHu0XDm4GUyWpM7sKL9hQq2A...(379 chars)","resultType":"input_required"}}
   -> the client asks the user, then retries (new id) with the answer and the exact requestState
-> {"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"rollback_service","arguments":{"service":"checkout"},"_meta":{"protocolVersion":"2026-07-28","clientCapabilities":{"elicitation":{"form":{}}}},"inputResponses":{"__main__:confirm_rollback":{"action":"accept","content":{"environment":"prod","reason":"FX rate missing after v1.42.0"}}},"requestState":"v1.Ev6XusZXL8jIq1fAY_GLfaE_5VElAgEEcd_XA8WIrQMzJgii6ubW5-G5VafuaPohu3V9Qf1BHu0XDm4GUyWpM7sKL9hQq2A...(379 chars)"}}
<- {"jsonrpc":"2.0","id":2,"result":{"content":[{"text":"checkout rolled back in prod. Reason recorded: FX rate missing after v1.42.0","type":"text"}],"isError":false,"resultType":"complete"}}

# the user declines on a second attempt
-> {"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"rollback_service","arguments":{"service":"checkout"},"_meta":{"protocolVersion":"2026-07-28","clientCapabilities":{"elicitation":{"form":{}}}}}}
<- {"jsonrpc":"2.0","id":3,"result":{"inputRequests":{"__main__:confirm_rollback":{"method":"elicitation/create","params":{"message":"Roll back checkout in prod? Confirm the environment and give a reason.","mode":"form","requestedSchema":{"properties":{"environment":{"description":"Type the environment you are rolling back (prod, staging)","title":"Environment","type":"string"},"reason":{"description":"Why is this rollback needed?","minLength":8,"title":"Reason","type":"string"}},"required":["environment","reason"],"type":"object"}}}},"requestState":"v1.Ev6XurNMSN21q08DAeE6u3LAU8-f2aPOeXNiZh42rapaku4bCOPbp_L6CkrFEhEsXT9qfLN9kJ9Mcg8I27709SYM_AhIe2P...(379 chars)","resultType":"input_required"}}
-> {"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"rollback_service","arguments":{"service":"checkout"},"_meta":{"protocolVersion":"2026-07-28","clientCapabilities":{"elicitation":{"form":{}}}},"inputResponses":{"__main__:confirm_rollback":{"action":"decline"}},"requestState":"v1.Ev6XurNMSN21q08DAeE6u3LAU8-f2aPOeXNiZh42rapaku4bCOPbp_L6CkrFEhEsXT9qfLN9kJ9Mcg8I27709SYM_AhIe2P...(379 chars)"}}
<- {"jsonrpc":"2.0","id":4,"result":{"content":[{"text":"Rollback of checkout not performed (decline).","type":"text"}],"isError":false,"resultType":"complete"}}

# the user confirms the wrong environment: the tool refuses and says why (isError)
-> {"jsonrpc":"2.0","id":5,"method":"tools/call","params":{"name":"rollback_service","arguments":{"service":"checkout"},"_meta":{"protocolVersion":"2026-07-28","clientCapabilities":{"elicitation":{"form":{}}}}}}
<- {"jsonrpc":"2.0","id":5,"result":{"inputRequests":{"__main__:confirm_rollback":{"method":"elicitation/create","params":{"message":"Roll back checkout in prod? Confirm the environment and give a reason.","mode":"form","requestedSchema":{"properties":{"environment":{"description":"Type the environment you are rolling back (prod, staging)","title":"Environment","type":"string"},"reason":{"description":"Why is this rollback needed?","minLength":8,"title":"Reason","type":"string"}},"required":["environment","reason"],"type":"object"}}}},"requestState":"v1.Ev6XupNTN6OhjHuA6RPA6sg1OGprqjPTVCEdGHXFoqwlKHeR9t5gR6KHGg1Z0TJPj4rXWIHPbfQlLKDv5wJK4vUVepwRq8h...(379 chars)","resultType":"input_required"}}
-> {"jsonrpc":"2.0","id":6,"method":"tools/call","params":{"name":"rollback_service","arguments":{"service":"checkout"},"_meta":{"protocolVersion":"2026-07-28","clientCapabilities":{"elicitation":{"form":{}}}},"inputResponses":{"__main__:confirm_rollback":{"action":"accept","content":{"environment":"staging","reason":"trying staging for a prod service"}}},"requestState":"v1.Ev6XupNTN6OhjHuA6RPA6sg1OGprqjPTVCEdGHXFoqwlKHeR9t5gR6KHGg1Z0TJPj4rXWIHPbfQlLKDv5wJK4vUVepwRq8h...(379 chars)"}}
<- {"jsonrpc":"2.0","id":6,"result":{"content":[{"text":"Environment mismatch: checkout runs in prod, you confirmed staging. Nothing changed.","type":"text"}],"isError":true,"resultType":"complete"}}

# a client that edits requestState is rejected: the server sealed it
-> {"jsonrpc":"2.0","id":7,"method":"tools/call","params":{"name":"rollback_service","arguments":{"service":"checkout"},"_meta":{"protocolVersion":"2026-07-28","clientCapabilities":{"elicitation":{"form":{}}}}}}
<- {"jsonrpc":"2.0","id":7,"result":{"inputRequests":{"__main__:confirm_rollback":{"method":"elicitation/create","params":{"message":"Roll back checkout in prod? Confirm the environment and give a reason.","mode":"form","requestedSchema":{"properties":{"environment":{"description":"Type the environment you are rolling back (prod, staging)","title":"Environment","type":"string"},"reason":{"description":"Why is this rollback needed?","minLength":8,"title":"Reason","type":"string"}},"required":["environment","reason"],"type":"object"}}}},"requestState":"v1.Ev6XukvhP8Gzla8LBHAAVjWHMGpl5l-C3GQEtKkFcmRO1BoFDDIr2293r29SjAABeiyJm58yDYb0ebcTysJWgKMVQEyctEE...(379 chars)","resultType":"input_required"}}
-> {"jsonrpc":"2.0","id":8,"method":"tools/call","params":{"name":"rollback_service","arguments":{"service":"checkout"},"_meta":{"protocolVersion":"2026-07-28","clientCapabilities":{"elicitation":{"form":{}}}},"inputResponses":{"__main__:confirm_rollback":{"action":"accept","content":{"environment":"prod","reason":"tampered state test"}}},"requestState":"v1.Ev6XukvhP8Gzla8LBHAAVjWHMGpl5l-C3GQEtKkFcmRO1BoFDDIr2293r29SjAABeiyJm58yDYb0ebcTysJWgKMVQEyctEE...(379 chars)"}}
<- {"jsonrpc":"2.0","id":8,"error":{"code":-32602,"message":"Invalid or expired requestState","data":{"reason":"invalid_request_state"}}}

# protocol 2025-11-25 (legacy): the server sends elicitation/create as its own request, mid-call, on the same connection
-> initialize (capabilities: elicitation) and notifications/initialized sent
-> {"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"rollback_service","arguments":{"service":"checkout"}}}
<- {"jsonrpc":"2.0","id":1,"method":"elicitation/create","params":{"mode":"form","message":"Roll back checkout in prod? Confirm the environment and give a reason.","requestedSchema":{"properties":{"environment":{"description":"Type the environment you are rolling back (prod, staging)","title":"Environment","type":"string"},"reason":{"description":"Why is this rollback needed?","minLength":8,"title":"Reason","type":"string"}},"required":["environment","reason"],"title":"Confirm","type":"object"}}}
   -> the client answers the server's request (same id), then waits for the tool result
-> {"jsonrpc":"2.0","id":1,"result":{"action":"accept","content":{"environment":"prod","reason":"FX rate missing after v1.42.0"}}}
<- {"jsonrpc":"2.0","id":2,"result":{"content":[{"text":"checkout rolled back in prod. Reason recorded: FX rate missing after v1.42.0","type":"text"}],"isError":false}}`}},

{title:`Summarise a stack trace with sampling, without an API key on the server`,
 what:`Add summarize_trace, which asks the client's model to summarise a log's stack trace. The server holds no model credentials: it sends a sampling request and the host decides whether and how to answer. First call it without declaring the sampling capability, then with it, then with the SDK client's sampling callback. Predict what happens in the first case.`,
 files:[{name:`runbook_server.py (sampling resolver and tool)`,lang:`py`,code:`def ask_summary(log_id: int) -> Sample:
    """Resolver: ask the CLIENT's model to summarise a stack trace. The server holds no API key."""
    row = db.execute("select stack_trace from error_logs where id = ?", (log_id,)).fetchone()
    trace = (row[0] if row and row[0] else "(no stack trace)")
    return Sample([SamplingMessage(role="user", content=TextContent(type="text", text=f"Summarise this stack trace in one sentence for an on-call engineer:\\n{trace}"))],
                  max_tokens=120, system_prompt="You are a concise SRE assistant.")
...
    @mcp.tool(description="Summarise the stack trace of one error log entry using the client's language model.",
              annotations=ToolAnnotations(readOnlyHint=True, openWorldHint=False))
    async def summarize_trace(log_id: int, summary: Annotated[CreateMessageResult, Resolve(ask_summary)]) -> str:
        text = summary.content.text if hasattr(summary.content, "text") else str(summary.content)
        return f"Log {log_id}: {text}"`},
  {name:`cmds/sample.py`,lang:`py`,code:`# Step 7: sampling: the server asks the CLIENT's model to summarise a stack trace. The server holds no API key.
from wire import Stdio, meta
CAPS = {"sampling": {}}
s = Stdio()
print("# the client did not declare sampling: the server may not ask for it")
s.call({"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {"name": "summarize_trace", "arguments": {"log_id": 1}, "_meta": meta({})}})
print("\\n# the client declares sampling (protocol 2026-07-28): the request arrives inside an InputRequiredResult")
r = s.call({"jsonrpc": "2.0", "id": 2, "method": "tools/call", "params": {"name": "summarize_trace", "arguments": {"log_id": 1}, "_meta": meta(CAPS)}})["result"]
key, state = next(iter(r["inputRequests"])), r["requestState"]
print("   -> the host shows the request to the user, runs ITS model (a scripted one here), and retries with the completion")
s.call({"jsonrpc": "2.0", "id": 3, "method": "tools/call", "params": {"name": "summarize_trace", "arguments": {"log_id": 1}, "_meta": meta(CAPS),
        "inputResponses": {key: {"role": "assistant", "content": {"type": "text", "text": "A missing GBP entry in the FX cache raised KeyError, surfaced as PaymentError in checkout."}, "model": "scripted-llm", "stopReason": "endTurn"}},
        "requestState": state}})
s.close()
print("\\n# the same exchange with the SDK client: a callback is all the host writes")
import anyio, mcp_types as t
from mcp.client.client import Client
import runbook_server
async def sampling_cb(ctx, params):
    print("   host callback received: maxTokens", params.max_tokens, "| prompt starts:", params.messages[0].content.text[:42].replace("\\n", " "))
    return t.CreateMessageResult(role="assistant", content=t.TextContent(type="text", text="A missing GBP entry in the FX cache raised KeyError, surfaced as PaymentError."), model="scripted-llm", stop_reason="endTurn")
async def main():
    async with Client(runbook_server.mcp, mode="auto", sampling_callback=sampling_cb) as c:
        r = await c.call_tool("summarize_trace", {"log_id": 2})
        print("   tool result:", r.content[0].text)
anyio.run(main)`}],
 hood:`Without the capability the server may not ask: the call failed with -32021 "Client did not declare the sampling capability required by resolver ...", with data naming the missing capability. With it, the result was input_required with a sampling/createMessage request (maxTokens 120, the system prompt, the trace text) and a sealed requestState; the host answered with a completion from its own (scripted) model and the retry returned "Log 1: A missing GBP entry in the FX cache raised KeyError, surfaced as PaymentError in checkout." With the SDK client, a single callback was all the host wrote. Sampling is deprecated in 2026-07-28: it stays functional, but a new design should return the trace to the host's model or call a provider directly. A host that supports it must show the request to the user, allow edits, and cap tokens.`,
 run:{cmd:`$ python lab.py sample
# the client did not declare sampling: the server may not ask for it
-> {"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"summarize_trace","arguments":{"log_id":1},"_meta":{"protocolVersion":"2026-07-28","clientCapabilities":{}}}}
<- {"jsonrpc":"2.0","id":1,"error":{"code":-32021,"message":"Client did not declare the sampling capability required by resolver '__main__:ask_summary'","data":{"requiredCapabilities":{"sampling":{}}}}}

# the client declares sampling (protocol 2026-07-28): the request arrives inside an InputRequiredResult
-> {"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"summarize_trace","arguments":{"log_id":1},"_meta":{"protocolVersion":"2026-07-28","clientCapabilities":{"sampling":{}}}}}
<- {"jsonrpc":"2.0","id":2,"result":{"inputRequests":{"__main__:ask_summary":{"method":"sampling/createMessage","params":{"maxTokens":120,"messages":[{"content":{"text":"Summarise this stack trace in one sentence for an on-call engineer:\\nTraceback (most recent call la...(421 chars)","type":"text"},"role":"user"}],"systemPrompt":"You are a concise SRE assistant."}}},"requestState":"v1.otu6HFG3HlOovqTk9NDsspsqa62_2xrdTemOr8WqNh8o9G1pNLEwnhoIn1jys7KhTMqHNpfvm_RF58vd39urj_XJitEilDo...(374 chars)","resultType":"input_required"}}
   -> the host shows the request to the user, runs ITS model (a scripted one here), and retries with the completion
-> {"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"summarize_trace","arguments":{"log_id":1},"_meta":{"protocolVersion":"2026-07-28","clientCapabilities":{"sampling":{}}},"inputResponses":{"__main__:ask_summary":{"role":"assistant","content":{"type":"text","text":"A missing GBP entry in the FX cache raised KeyError, surfaced as PaymentError in checkout."},"model":"scripted-llm","stopReason":"endTurn"}},"requestState":"v1.otu6HFG3HlOovqTk9NDsspsqa62_2xrdTemOr8WqNh8o9G1pNLEwnhoIn1jys7KhTMqHNpfvm_RF58vd39urj_XJitEilDo...(374 chars)"}}
<- {"jsonrpc":"2.0","id":3,"result":{"content":[{"text":"Log 1: A missing GBP entry in the FX cache raised KeyError, surfaced as PaymentError in checkout.","type":"text"}],"isError":false,"resultType":"complete","structuredContent":{"result":"Log 1: A missing GBP entry in the FX cache raised KeyError, surfaced as PaymentError in checkout."}}}

# the same exchange with the SDK client: a callback is all the host writes
   host callback received: maxTokens 120 | prompt starts: Summarise this stack trace in one sentence
   tool result: Log 2: A missing GBP entry in the FX cache raised KeyError, surfaced as PaymentError.`}},

{title:`Move to Streamable HTTP with OAuth 2.1 bearer-token validation`,
 what:`Serve the same server over HTTP with the SDK's resource-server support: protected resource metadata, bearer validation with an audience check, and a required scope. A stand-in authorization server (HS256 tokens, written for the lab; a real one signs asymmetrically and publishes keys) mints the tokens. Try no token, a token for another audience, an expired token, a token without the scope, a valid token and a token in the query string, then the legacy session mechanics and what happens across replicas. Predict each status code.`,
 files:[{name:`lab_auth.py`,lang:`py`,code:`"""A stand-in authorization server and a resource-server token verifier for the lab (HS256 JWTs, one shared secret).
A real deployment uses an OAuth 2.1 authorization server that signs with an asymmetric key and publishes its JWKS."""
import time
import jwt
from mcp.server.auth.provider import AccessToken

ISSUER = "http://127.0.0.1:9000"                    # the lab's "authorization server"
RESOURCE = "http://127.0.0.1:8781/mcp"              # canonical URI of THIS MCP server (RFC 8707)
SECRET = "lab-only-shared-secret-not-for-production-0123456789"


def mint(sub: str, scope: str, aud: str = RESOURCE, ttl: int = 300, iss: str = ISSUER) -> str:
    now = int(time.time())
    return jwt.encode({"iss": iss, "sub": sub, "aud": aud, "scope": scope, "iat": now, "exp": now + ttl}, SECRET, algorithm="HS256")


class JwtVerifier:
    """Validates signature, expiry, issuer and AUDIENCE: a token minted for another resource is refused."""
    async def verify_token(self, token: str) -> AccessToken | None:
        try:
            c = jwt.decode(token, SECRET, algorithms=["HS256"], audience=RESOURCE, issuer=ISSUER)
        except jwt.PyJWTError:
            return None
        return AccessToken(token=token, client_id=c["sub"], subject=c["sub"], scopes=c["scope"].split(), expires_at=c["exp"], resource=c["aud"], claims={"iss": c["iss"]})`},
  {name:`serve_http.py`,lang:`py`,code:`"""Run the runbook server over Streamable HTTP.   python serve_http.py [--auth] [--port 8781] [--stateless]"""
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
uvicorn.run(app, host="127.0.0.1", port=a.port, log_level="warning")`},
  {name:`cmds/http.py`,lang:`py`,code:`# Step 8: move from stdio to Streamable HTTP with OAuth 2.1 bearer-token validation (resource-server side).
import httpx, json
from wire import Server, post, http_headers, meta, short
import lab_auth
URL = lab_auth.RESOURCE
LIST = {"jsonrpc": "2.0", "id": 1, "method": "tools/list", "params": {"_meta": meta()}}
print("# every request is its own POST to one endpoint; the headers mirror the body so gateways can route without parsing it")
h = http_headers("tools/list", token="<access token>")
print("POST /mcp")
for k, v in h.items(): print(f"  {k}: {v}")

with Server(auth=True):
    print("\\n# 1. no token: 401, and WWW-Authenticate points at the protected resource metadata (RFC 9728)")
    r = post(URL, LIST, http_headers("tools/list"), label="", n=120)
    print("\\n# 2. the protected resource metadata names the authorization server and the scopes")
    m = httpx.get("http://127.0.0.1:8781/.well-known/oauth-protected-resource/mcp")
    print(f"GET /.well-known/oauth-protected-resource/mcp -> {m.status_code}\\n   {m.text}")
    print("\\n# 3. a token minted for another API (audience mismatch) is refused, even though the signature is valid")
    post(URL, LIST, http_headers("tools/list", token=lab_auth.mint("alice", "runbook:read", aud="https://billing.example.com/api")), n=90)
    print("\\n# 4. an expired token")
    post(URL, LIST, http_headers("tools/list", token=lab_auth.mint("alice", "runbook:read", ttl=-10)), n=90)
    print("\\n# 5. a valid token without the required scope: 403 insufficient_scope (a step-up challenge)")
    post(URL, LIST, http_headers("tools/list", token=lab_auth.mint("alice", "other:scope")), n=90)
    print("\\n# 6. a valid token: 200, and no Mcp-Session-Id anywhere (the 2026-07-28 transport has no sessions)")
    tok = lab_auth.mint("alice", "runbook:read runbook:write")
    r = httpx.post(URL, json=LIST, headers=http_headers("tools/list", token=tok))
    print(r.status_code, r.headers["content-type"], "| Mcp-Session-Id header present:", "mcp-session-id" in r.headers, "| tools:", [t["name"] for t in r.json()["result"]["tools"]])
    print("\\n# 7. the access token must never travel in the query string")
    post(URL + "?access_token=" + tok, LIST, http_headers("tools/list"), n=90)
    print("\\n# 8. the elicitation round trip over HTTP is two ordinary POSTs")
    p = {"name": "rollback_service", "arguments": {"service": "pricing"}, "_meta": meta({"elicitation": {"form": {}}})}
    r1 = httpx.post(URL, json={"jsonrpc": "2.0", "id": 2, "method": "tools/call", "params": p}, headers=http_headers("tools/call", "rollback_service", tok)).json()["result"]
    key = next(iter(r1["inputRequests"]))
    print("POST tools/call ->", r1["resultType"], "| input request:", r1["inputRequests"][key]["method"])
    p2 = {**p, "inputResponses": {key: {"action": "accept", "content": {"environment": "prod", "reason": "slow rates query after deploy"}}}, "requestState": r1["requestState"]}
    r2 = httpx.post(URL, json={"jsonrpc": "2.0", "id": 3, "method": "tools/call", "params": p2}, headers=http_headers("tools/call", "rollback_service", tok)).json()["result"]
    print("POST tools/call (retry) ->", r2["resultType"], "|", r2["content"][0]["text"])

print("\\n# legacy clients (protocol 2025-11-25) use the same endpoint with a session")
with Server(port=8767), Server(port=8768):
    A, B = "http://127.0.0.1:8767/mcp", "http://127.0.0.1:8768/mcp"
    LH = {"Content-Type": "application/json", "Accept": "application/json, text/event-stream"}
    INIT = {"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {"protocolVersion": "2025-11-25", "capabilities": {}, "clientInfo": {"name": "old-client", "version": "1"}}}
    r = httpx.post(A, json=INIT, headers=LH)
    sid = r.headers["mcp-session-id"]
    print("initialize ->", r.status_code, r.headers["content-type"].split(";")[0], "| Mcp-Session-Id:", sid)
    S = {**LH, "Mcp-Session-Id": sid, "MCP-Protocol-Version": "2025-11-25"}
    httpx.post(A, json={"jsonrpc": "2.0", "method": "notifications/initialized"}, headers=S)
    r = httpx.post(A, json={"jsonrpc": "2.0", "id": 2, "method": "tools/list"}, headers=S)
    print("tools/list on replica A with the session ->", r.status_code)
    r = httpx.post(B, json={"jsonrpc": "2.0", "id": 3, "method": "tools/list"}, headers=S)
    print("same session id on replica B (another process) ->", r.status_code, r.text)
    r = httpx.post(A, json={"jsonrpc": "2.0", "id": 4, "method": "tools/list"}, headers={**S, "Accept": "application/json"})
    print("Accept: application/json only ->", r.status_code, r.text)
    r = httpx.post(A, json={"jsonrpc": "2.0", "id": 5, "method": "tools/list"}, headers={k: v for k, v in S.items() if k != "Mcp-Session-Id"})
    print("no Mcp-Session-Id after initialize ->", r.status_code, r.text)
    r = httpx.delete(A, headers=S)
    print("DELETE /mcp ends the session ->", r.status_code)
    r = httpx.post(A, json={"jsonrpc": "2.0", "id": 6, "method": "tools/list"}, headers=S)
    print("use the ended session ->", r.status_code, r.text)`}],
 hood:`No token returned 401 with WWW-Authenticate: Bearer ... resource_metadata="http://127.0.0.1:8781/.well-known/oauth-protected-resource/mcp"; that document named the resource, the authorization server and scopes_supported ["runbook:read"]. A validly signed token minted for another API (audience billing.example.com) was refused with 401, as was an expired token; a token missing the scope got 403 with error="insufficient_scope" and the scope required. The valid token got 200 and the response had no Mcp-Session-Id: the current transport has no sessions. The access token in the query string was refused (the header is the only place for it). The elicitation round trip over HTTP was two ordinary POSTs. The legacy part shows what older clients experience: initialize returned an Mcp-Session-Id, the same id on a second replica returned 404 "Session not found", an Accept header without text/event-stream returned 406, a request without the session id returned 400, and DELETE ended the session.`,
 run:{cmd:`$ python lab.py http
# every request is its own POST to one endpoint; the headers mirror the body so gateways can route without parsing it
POST /mcp
  Content-Type: application/json
  Accept: application/json, text/event-stream
  MCP-Protocol-Version: 2026-07-28
  Mcp-Method: tools/list
  Authorization: Bearer <access token>

# 1. no token: 401, and WWW-Authenticate points at the protected resource metadata (RFC 9728)
401 application/json {'www-authenticate': 'Bearer error="invalid_token", error_description="Authentication required", resource_metadata="http://127.0.0.1:8781/.well-known/oauth-protected-resource/mcp"'}
   {"error": "invalid_token", "error_description": "Authentication required"}

# 2. the protected resource metadata names the authorization server and the scopes
GET /.well-known/oauth-protected-resource/mcp -> 200
   {"resource":"http://127.0.0.1:8781/mcp","authorization_servers":["http://127.0.0.1:9000/"],"scopes_supported":["runbook:read"],"bearer_methods_supported":["header"]}

# 3. a token minted for another API (audience mismatch) is refused, even though the signature is valid
401 application/json {'www-authenticate': 'Bearer error="invalid_token", error_description="Authentication required", resource_metadata="http://127.0.0.1:8781/.well-known/oauth-protected-resource/mcp"'}
   {"error": "invalid_token", "error_description": "Authentication required"}

# 4. an expired token
401 application/json {'www-authenticate': 'Bearer error="invalid_token", error_description="Authentication required", resource_metadata="http://127.0.0.1:8781/.well-known/oauth-protected-resource/mcp"'}
   {"error": "invalid_token", "error_description": "Authentication required"}

# 5. a valid token without the required scope: 403 insufficient_scope (a step-up challenge)
403 application/json {'www-authenticate': 'Bearer error="insufficient_scope", error_description="Required scope: runbook:read", resource_metadata="http://127.0.0.1:8781/.well-known/oauth-protected-resource/mcp"'}
   {"error": "insufficient_scope", "error_description": "Required scope: runbook:read"}

# 6. a valid token: 200, and no Mcp-Session-Id anywhere (the 2026-07-28 transport has no sessions)
200 application/json | Mcp-Session-Id header present: False | tools: ['query_database', 'rollback_service', 'summarize_trace']

# 7. the access token must never travel in the query string
401 application/json {'www-authenticate': 'Bearer error="invalid_token", error_description="Authentication required", resource_metadata="http://127.0.0.1:8781/.well-known/oauth-protected-resource/mcp"'}
   {"error": "invalid_token", "error_description": "Authentication required"}

# 8. the elicitation round trip over HTTP is two ordinary POSTs
POST tools/call -> input_required | input request: elicitation/create
POST tools/call (retry) -> complete | pricing rolled back in prod. Reason recorded: slow rates query after deploy

# legacy clients (protocol 2025-11-25) use the same endpoint with a session
initialize -> 200 text/event-stream | Mcp-Session-Id: 6085facdb0424dddae1a22f5ac803b9b
tools/list on replica A with the session -> 200
same session id on replica B (another process) -> 404 {"jsonrpc":"2.0","id":null,"error":{"code":-32600,"message":"Session not found"}}
Accept: application/json only -> 406 {"jsonrpc":"2.0","id":null,"error":{"code":-32600,"message":"Not Acceptable: Client must accept both application/json and text/event-stream"}}
no Mcp-Session-Id after initialize -> 400 {"jsonrpc":"2.0","id":null,"error":{"code":-32600,"message":"Bad Request: Missing session ID"}}
DELETE /mcp ends the session -> 200
use the ended session -> 404 {"jsonrpc":"2.0","id":null,"error":{"code":-32600,"message":"Session not found"}}`}},

{title:`Inspect every message live with the MCP Inspector`,
 what:`Install the official MCP Inspector (@modelcontextprotocol/inspector 2.16.0, from npm into a git-ignored folder) and use its CLI mode, which has the same checks as the web and terminal interfaces, against the server over stdio and over the authenticated Streamable HTTP endpoint: list tools, templates, a prompt, call a tool, and try the destructive tool. Predict what it does with no token, and what it cannot do for rollback_service in CLI mode. The catalog it keeps is directed into the lab folder so nothing is written to your home directory.`,
 files:[{name:`cmds/inspector.py`,lang:`py`,code:`# Step 9: inspect the server live with the MCP Inspector (v2.16.0, CLI mode), the official tool.
import json, os, subprocess
from wire import Server, HERE, PY, short
import lab_auth
NODE_BIN = os.path.abspath(os.path.join(HERE, "../../../.tools/node/bin"))
INSPECTOR = os.path.join(HERE, "inspector/node_modules/.bin/mcp-inspector")
ENV = {**os.environ, "PATH": NODE_BIN + os.pathsep + os.environ["PATH"], "MCP_CATALOG_PATH": os.path.join(HERE, "inspector/catalog.json")}
URL = lab_auth.RESOURCE
TOK = lab_auth.mint("alice", "runbook:read runbook:write")

def inspector(args, show):
    p = subprocess.run([INSPECTOR, "--cli"] + args, capture_output=True, text=True, env=ENV, cwd=HERE, timeout=90)
    out = p.stdout.strip() or p.stderr.strip().splitlines()[-1] if (p.stdout.strip() or p.stderr.strip()) else ""
    try:
        data = json.loads(out)
        err = p.stderr.strip() if p.stdout.strip() else ""
    except ValueError:
        data, err = {"raw": out[:300]}, p.stderr.strip()
    show(data, err)

def tools(d, err):
    for t in d["tools"]:
        print(f"  tool {t['name']:17s} args {str(list(t['inputSchema']['properties'])):22s} annotations {t.get('annotations', {})}")
    for line in err.splitlines():
        print("  [server stderr] " + line[24:])

print("$ npx @modelcontextprotocol/inspector --cli python runbook_server.py --method tools/list      (stdio)")
inspector([PY, "runbook_server.py", "--method", "tools/list"], tools)

HTTP = [URL, "--transport", "http"]
AUTH = ["--header", f"Authorization: Bearer {TOK}"]
log = os.path.join(HERE, "out/inspector-server.log")
os.makedirs(os.path.dirname(log), exist_ok=True)
with Server(auth=True, log=log):
    print("\\n$ npx @modelcontextprotocol/inspector --cli http://127.0.0.1:8781/mcp --transport http --method tools/list      (no token)")
    inspector(HTTP + ["--method", "tools/list"], lambda d, e: print("  " + short(d)))
    print("\\n$ ... --header 'Authorization: Bearer <token>' --method tools/list")
    inspector(HTTP + AUTH + ["--method", "tools/list"], tools)
    print("\\n$ ... --method resources/templates/list")
    inspector(HTTP + AUTH + ["--method", "resources/templates/list"], lambda d, e: print("  " + short(d)))
    print("\\n$ ... --method prompts/get --prompt-name triage_incident --prompt-args service=checkout")
    inspector(HTTP + AUTH + ["--method", "prompts/get", "--prompt-name", "triage_incident", "--prompt-args", "service=checkout"],
              lambda d, e: print("  " + str([(m["role"], m["content"]["type"]) for m in d["messages"]]) + "  first message: " + d["messages"][0]["content"]["text"].splitlines()[0]))
    print("\\n$ ... --method tools/call --tool-name query_database --tool-arg 'sql=select name, env from services'")
    inspector(HTTP + AUTH + ["--method", "tools/call", "--tool-name", "query_database", "--tool-arg", "sql=select name, env from services"],
              lambda d, e: print("  isError:", d.get("isError", False), "| structuredContent:", short(d["structuredContent"])))
    print("\\n$ ... --method tools/call --tool-name rollback_service --tool-arg service=checkout")
    inspector(HTTP + AUTH + ["--method", "tools/call", "--tool-name", "rollback_service", "--tool-arg", "service=checkout"], lambda d, e: print("  " + short(d, 150)))
print("\\n# what the server saw: how many connections did the Inspector open, and in which era?")
lines = [l for l in open(log).read().splitlines() if "session ID" in l]
print(f"  sessions created on the server for the 5 authenticated Inspector runs: {sum('Created' in l for l in lines)}")
print("  The Inspector 2.16 CLI connects with the 2025-11-25 handshake, so the dual-era server gives it an Mcp-Session-Id.")`}],
 hood:`Over stdio the Inspector listed the same three tools with the same annotations, and the server's log line arrived on stderr, separate from the protocol. Over HTTP with no token it did not just fail: it found the 401, started OAuth discovery and stopped with auth_required because a non-interactive run cannot open a browser (CI runs use stored credentials). With the bearer header, resources/templates/list returned db://schemas/{table}, prompts/get returned the three messages (text, embedded resource, text) and tools/call returned the rows and structuredContent exactly as the raw exchanges in the earlier steps did. rollback_service failed with "Client did not declare the form elicitation capability required by resolver ...": CLI mode advertises no elicitation, so the server correctly refuses to ask. The web UI and terminal UI are the interfaces for interactive confirmation; they were not run here. The server's log also shows a session created for every authenticated run: Inspector 2.16 connects with the 2025-11-25 handshake, so a current server still has to speak the legacy era for popular tools.`,
 run:{cmd:`$ python lab.py inspector
$ npx @modelcontextprotocol/inspector --cli python runbook_server.py --method tools/list      (stdio)
  tool query_database    args ['sql', 'limit']       annotations {'readOnlyHint': True, 'openWorldHint': False}
  tool rollback_service  args ['service']            annotations {'readOnlyHint': False, 'destructiveHint': True, 'idempotentHint': True, 'openWorldHint': False}
  tool summarize_trace   args ['log_id']             annotations {'readOnlyHint': True, 'openWorldHint': False}
  [server stderr] INFO runbook: starting on stdio

$ npx @modelcontextprotocol/inspector --cli http://127.0.0.1:8781/mcp --transport http --method tools/list      (no token)
  {"error":{"code":"auth_required","message":"Interactive OAuth requires a TTY on stdin or stderr (or MCP_AUTO_OPEN_ENABLED=true). For CI/non-in...(136 chars)"}}

$ ... --header 'Authorization: Bearer <token>' --method tools/list
  tool query_database    args ['sql', 'limit']       annotations {'readOnlyHint': True, 'openWorldHint': False}
  tool rollback_service  args ['service']            annotations {'readOnlyHint': False, 'destructiveHint': True, 'idempotentHint': True, 'openWorldHint': False}
  tool summarize_trace   args ['log_id']             annotations {'readOnlyHint': True, 'openWorldHint': False}

$ ... --method resources/templates/list
  {"resourceTemplates":[{"name":"table_schema","uriTemplate":"db://schemas/{table}","description":"CREATE statement and columns of one table","mimeType":"application/json"}]}

$ ... --method prompts/get --prompt-name triage_incident --prompt-args service=checkout
  [('user', 'text'), ('user', 'resource'), ('user', 'text')]  first message: Service checkout is alerting. Recent errors:

$ ... --method tools/call --tool-name query_database --tool-arg 'sql=select name, env from services'
  isError: False | structuredContent: {"columns":["name","env"],"rows":[["checkout","prod"],["pricing","prod"],["inventory","staging"]]}

$ ... --method tools/call --tool-name rollback_service --tool-arg service=checkout
  {"error":{"code":"error","message":"Client did not declare the form elicitation capability required by resolver 'runbook_server:confirm_rollback'"}}

# what the server saw: how many connections did the Inspector open, and in which era?
  sessions created on the server for the 5 authenticated Inspector runs: 5
  The Inspector 2.16 CLI connects with the 2025-11-25 handshake, so the dual-era server gives it an Mcp-Session-Id.`}},

{title:`Connect the server to a LangGraph agent`,
 what:`Use langchain-mcp-adapters in a separate environment to discover the server's tools over the authenticated Streamable HTTP endpoint and put them in a LangGraph graph with a ToolNode. The "model" is a scripted node, so no API key is needed; the discovery and both tool calls are real MCP traffic, including the elicitation, which a callback answers as the user. Predict how many tools are discovered and which tool triggers the callback.`,
 files:[{name:`agent_lab.py`,lang:`py`,code:`"""A LangGraph agent whose tools come from the MCP server. Run under .venv-agent (langgraph + langchain-mcp-adapters).
The 'model' is a scripted node, so the run needs no API key; tool discovery and every tool call are real MCP traffic."""
import asyncio, json, sys
from langchain_core.messages import AIMessage, HumanMessage, ToolMessage
from langgraph.graph import END, START, MessagesState, StateGraph
from langgraph.prebuilt import ToolNode, tools_condition
from langchain_mcp_adapters.client import MultiServerMCPClient
from langchain_mcp_adapters.callbacks import Callbacks
from mcp.types import ElicitResult

url, token = sys.argv[1], sys.argv[2]


async def on_elicitation(mcp_context, params, context):
    print(f"   [host] elicitation from '{context.server_name}' during '{context.tool_name}': {params.message}")
    print("   [host] the user confirms: environment=prod, reason='FX rate missing after v1.42.0'")
    return ElicitResult(action="accept", content={"environment": "prod", "reason": "FX rate missing after v1.42.0"})


async def main():
    client = MultiServerMCPClient({"runbook": {"transport": "streamable_http", "url": url, "headers": {"Authorization": "Bearer " + token}}},
                                  callbacks=Callbacks(on_elicitation=on_elicitation))
    tools = await client.get_tools()
    print("discovered tools:", [t.name for t in tools])
    for t in tools:
        print(f"  {t.name}: args {list(t.args)}")

    def script(state: MessagesState):
        """Stands in for the model: decides the next tool call from what the conversation already contains."""
        seen = [m for m in state["messages"] if isinstance(m, ToolMessage)]
        if len(seen) == 0:
            call = {"name": "query_database", "args": {"sql": "select service, version, status from deployments where service = 'checkout'"}, "id": "c1"}
        elif len(seen) == 1:
            call = {"name": "rollback_service", "args": {"service": "checkout"}, "id": "c2"}
        else:
            return {"messages": [AIMessage("checkout is back on v1.41.0 after the confirmed rollback; the FX-rate error should clear.")]}
        print(f"   [agent] calls {call['name']}({json.dumps(call['args'])})")
        return {"messages": [AIMessage("", tool_calls=[call])]}

    g = StateGraph(MessagesState)
    g.add_node("agent", script); g.add_node("tools", ToolNode(tools))
    g.add_edge(START, "agent"); g.add_conditional_edges("agent", tools_condition); g.add_edge("tools", "agent")
    out = await g.compile().ainvoke({"messages": [HumanMessage("checkout is throwing PaymentError after the last deploy. Fix it.")]})
    for m in out["messages"]:
        kind = type(m).__name__
        text = m.content if isinstance(m.content, str) else " ".join(b.get("text", "") for b in m.content if isinstance(b, dict))
        print(f"{kind:12s} {text[:150]}")

asyncio.run(main())`},
  {name:`cmds/agent.py`,lang:`py`,code:`# Step 10: connect the server to a LangGraph agent and verify tool discovery and execution end to end.
import subprocess, os
from wire import Server, HERE
import lab_auth
token = lab_auth.mint("alice", "runbook:read runbook:write")
print("$ python agent_lab.py http://127.0.0.1:8781/mcp <bearer token>      (python from .venv-agent: langgraph + langchain-mcp-adapters, mcp 1.30)")
with Server(auth=True):
    r = subprocess.run([os.path.join(HERE, ".venv-agent/bin/python"), os.path.join(HERE, "agent_lab.py"), lab_auth.RESOURCE, token], capture_output=True, text=True, cwd=HERE, timeout=120)
    print(r.stdout.rstrip())
    if r.returncode: print("EXIT", r.returncode, r.stderr[-600:])`}],
 hood:`Three tools were discovered (query_database, rollback_service, summarize_trace) with their argument names taken from the server's schemas. The graph called query_database, which returned the checkout deployments (v1.41.0 active-previous, v1.42.0 active), then rollback_service, which paused for the elicitation: the host callback received "Roll back checkout in prod? Confirm the environment and give a reason." and answered accept with prod and the reason, and the tool result was "checkout rolled back in prod. Reason recorded: FX rate missing after v1.42.0". The adapters' client (mcp 1.30) speaks the handshake era, and the dual-era server served it over the same OAuth-protected endpoint, which is the compatibility matrix at work. In production the scripted node is the model, and the callback is a real confirmation dialog.`,
 run:{cmd:`$ python lab.py agent
$ python agent_lab.py http://127.0.0.1:8781/mcp <bearer token>      (python from .venv-agent: langgraph + langchain-mcp-adapters, mcp 1.30)
discovered tools: ['query_database', 'rollback_service', 'summarize_trace']
  query_database: args ['sql', 'limit']
  rollback_service: args ['service']
  summarize_trace: args ['log_id']
   [agent] calls query_database({"sql": "select service, version, status from deployments where service = 'checkout'"})
   [agent] calls rollback_service({"service": "checkout"})
   [host] elicitation from 'runbook' during 'rollback_service': Roll back checkout in prod? Confirm the environment and give a reason.
   [host] the user confirms: environment=prod, reason='FX rate missing after v1.42.0'
HumanMessage checkout is throwing PaymentError after the last deploy. Fix it.
AIMessage    
ToolMessage  [{'service': 'checkout', 'version': 'v1.41.0', 'status': 'active-previous'}, {'service': 'checkout', 'version': 'v1.42.0', 'status': 'active'}]
AIMessage    
ToolMessage  checkout rolled back in prod. Reason recorded: FX rate missing after v1.42.0
AIMessage    checkout is back on v1.41.0 after the confirmed rollback; the FX-rate error should clear.`}}
];
