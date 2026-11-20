"""Incident runbook MCP server (Python SDK, mcp 2.3). Logs go to stderr only: on stdio, stdout IS the protocol."""
import logging, re, sqlite3, sys
from typing import Annotated
from pydantic import BaseModel, Field
from mcp.server.mcpserver import MCPServer, Context
from mcp_types import CallToolResult, CreateMessageResult, SamplingMessage, TextContent, ToolAnnotations
from mcp.server.elicitation import AcceptedElicitation, ElicitationResult
from mcp.server.mcpserver.resolve import Elicit, Resolve, Sample
import runbook_db

logging.basicConfig(stream=sys.stderr, level=logging.INFO, format="%(asctime)s %(levelname)s runbook: %(message)s")
log = logging.getLogger("runbook")
db = runbook_db.connect()

class Confirm(BaseModel):
    environment: str = Field(description="Type the environment you are rolling back (prod, staging)")
    reason: str = Field(description="Why is this rollback needed?", min_length=8)

def confirm_rollback(service: str) -> Elicit[Confirm]:
    """Resolver: ask the user before the tool body runs. The SDK sends it as a standalone request
    (protocol 2025-11-25 and earlier) or inside an InputRequiredResult (2026-07-28 and later)."""
    row = db.execute("select env from services where name = ?", (service,)).fetchone()
    env = row[0] if row else "unknown"
    return Elicit(f"Roll back {service} in {env}? Confirm the environment and give a reason.", Confirm)


def ask_summary(log_id: int) -> Sample:
    """Resolver: ask the CLIENT's model to summarise a stack trace. The server holds no API key."""
    row = db.execute("select stack_trace from error_logs where id = ?", (log_id,)).fetchone()
    trace = (row[0] if row and row[0] else "(no stack trace)")
    return Sample([SamplingMessage(role="user", content=TextContent(type="text", text=f"Summarise this stack trace in one sentence for an on-call engineer:\n{trace}"))],
                  max_tokens=120, system_prompt="You are a concise SRE assistant.")


def build(**kwargs) -> MCPServer:
    mcp = MCPServer("incident-runbook", instructions="Inspect the incident database, triage errors and roll back a service.", **kwargs)

    # ---- resources: read-only context the application chooses to attach -------------------------------------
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
        return json.dumps({"table": table, "columns": cols})

    # ---- tools ----------------------------------------------------------------------------------------------
    @mcp.tool(description="Run one read-only SELECT against the incident database. Returns rows as JSON.",
              annotations=ToolAnnotations(readOnlyHint=True, openWorldHint=False))
    def query_database(sql: str = Field(description="A single SELECT statement"), limit: int = Field(default=20, ge=1, le=100)) -> CallToolResult:
        if not re.match(r"\s*select\b", sql, re.I) or ";" in sql.strip().rstrip(";"):
            return CallToolResult(isError=True, content=[TextContent(type="text", text="Only a single SELECT statement is allowed. Rewrite the query as SELECT ... FROM <table>.")])
        try:
            cur = db.execute(sql)
            rows = cur.fetchmany(limit)
        except sqlite3.OperationalError as e:
            msg = str(e)
            hint = ""
            m = re.search(r"no such column: (\w+)", msg)
            if m:
                hint = " Columns: " + "; ".join(f"{t}({', '.join(r[1] for r in db.execute(f'pragma table_info({t})'))})" for t in runbook_db.TABLES)
            m = re.search(r"no such table: (\w+)", msg)
            if m:
                hint = f" Known tables: {', '.join(runbook_db.TABLES)}."
            log.info("query failed: %s", msg)
            return CallToolResult(isError=True, content=[TextContent(type="text", text=f"SQL error: {msg}.{hint}")])
        names = [d[0] for d in cur.description]
        return CallToolResult(content=[TextContent(type="text", text=repr([dict(zip(names, r)) for r in rows]))],
                              structured_content={"columns": names, "rows": [list(r) for r in rows]})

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
        return CallToolResult(content=[TextContent(type="text", text=f"{service} rolled back in {env}. Reason recorded: {confirmation.data.reason}")])

    @mcp.tool(description="Summarise the stack trace of one error log entry using the client's language model.",
              annotations=ToolAnnotations(readOnlyHint=True, openWorldHint=False))
    async def summarize_trace(log_id: int, summary: Annotated[CreateMessageResult, Resolve(ask_summary)]) -> str:
        text = summary.content.text if hasattr(summary.content, "text") else str(summary.content)
        return f"Log {log_id}: {text}"

    # ---- prompts: a user-controlled workflow --------------------------------------------------------------------
    @mcp.prompt(title="Triage an incident", description="Start a triage conversation for one service with its recent errors and the log table schema attached")
    def triage_incident(service: str):
        import json
        rows = db.execute("select ts, level, message from error_logs where service=? order by ts desc limit 5", (service,)).fetchall()
        logs = "\n".join(f"{ts} {lvl} {msg}" for ts, lvl, msg in rows) or "(no recent errors)"
        cols = [r[1] for r in db.execute("pragma table_info(error_logs)")]
        return [
            {"role": "user", "content": {"type": "text", "text": f"Service {service} is alerting. Recent errors:\n{logs}"}},
            {"role": "user", "content": {"type": "resource", "resource": {"uri": "db://schemas/error_logs", "mimeType": "application/json", "text": json.dumps({"table": "error_logs", "columns": cols})}}},
            {"role": "user", "content": {"type": "text", "text": "Write one SELECT against error_logs that shows when this started, then propose the smallest safe action."}},
        ]

    return mcp

mcp = build()

if __name__ == "__main__":
    log.info("starting on stdio")
    mcp.run("stdio")
