"""Fake infrastructure: log search, metrics, runbook, and one destructive action."""
from langchain_core.tools import tool

DEPLOYS = {"checkout": "v2.32.0", "payments": "v5.4.1", "search": "v1.9.9"}
LOGS = {
    "checkout": "412x 'NullPointerException at OrderMapper.map', first seen 14:02, deploy v2.32.0 at 14:01",
    "payments": "9x 'SocketTimeout calling card-gateway', first seen 13:20, no deploy since 09:15",
    "search": "2x 'slow query: products by tag', no errors above baseline",
}
METRICS = {
    "checkout": "error_rate 0.19 (baseline 0.004), p99 2.1s (baseline 0.3s), last deploy 14:01 -> deploy suspected",
    "payments": "error_rate 0.006 (baseline 0.005), p99 0.4s (baseline 0.4s), last deploy 09:15 -> normal",
    "search": "error_rate 0.001 (baseline 0.001), p99 0.2s (baseline 0.2s), last deploy 3 days ago -> normal",
}
CALLS: list[str] = []   # every real side effect lands here so the lab can count them


@tool
def query_logs(service: str) -> str:
    """Return the most frequent error lines for a service."""
    return f"{service}: {LOGS.get(service, 'no data')}"


@tool
def query_metrics(service: str) -> str:
    """Return error rate and latency for a service."""
    return f"{service}: {METRICS.get(service, 'no data')}"


@tool
def rollback_deployment(service: str, version: str) -> str:
    """Roll a service back to a previous version. DESTRUCTIVE: changes production."""
    CALLS.append(f"rollback {service}->{version}")
    return f"rolled back {service} to {version}"


TOOLS = [query_logs, query_metrics, rollback_deployment]
