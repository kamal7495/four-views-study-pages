"""A small incident database for the runbook server: services, deployments, error logs."""
import sqlite3

SCHEMA = """
create table services    (id integer primary key, name text unique not null, owner text not null, env text not null);
create table deployments (id integer primary key, service text not null, version text not null, deployed_at text not null, status text not null);
create table error_logs  (id integer primary key, service text not null, ts text not null, level text not null, message text not null, stack_trace text);
"""
SERVICES = [(1, "checkout", "payments-team", "prod"), (2, "pricing", "markets-team", "prod"), (3, "inventory", "supply-team", "staging")]
DEPLOYMENTS = [
    (1, "checkout", "v1.41.0", "2026-11-18T09:12:00Z", "active-previous"),
    (2, "checkout", "v1.42.0", "2026-11-20T08:03:00Z", "active"),
    (3, "pricing", "v7.8.1", "2026-11-19T14:40:00Z", "active"),
    (4, "inventory", "v2.3.0", "2026-11-20T07:30:00Z", "active"),
]
TRACE = """Traceback (most recent call last):
  File "checkout/payment.py", line 88, in charge
    rate = rates_cache[currency]
KeyError: 'GBP'
During handling of the above exception, another exception occurred:
  File "checkout/payment.py", line 91, in charge
    raise PaymentError("no FX rate for GBP") from exc
checkout.payment.PaymentError: no FX rate for GBP"""
LOGS = [
    (1, "checkout", "2026-11-20T08:05:11Z", "ERROR", "PaymentError: no FX rate for GBP", TRACE),
    (2, "checkout", "2026-11-20T08:05:42Z", "ERROR", "PaymentError: no FX rate for GBP", TRACE),
    (3, "checkout", "2026-11-20T08:06:03Z", "WARN", "retry budget 80% used", None),
    (4, "pricing", "2026-11-20T07:58:20Z", "WARN", "slow query 1.9 s on rates", None),
]


def connect() -> sqlite3.Connection:
    """An in-memory database, rebuilt per process, opened read-only for queries by the tool layer."""
    db = sqlite3.connect(":memory:", check_same_thread=False)
    db.executescript(SCHEMA)
    db.executemany("insert into services values (?,?,?,?)", SERVICES)
    db.executemany("insert into deployments values (?,?,?,?,?)", DEPLOYMENTS)
    db.executemany("insert into error_logs values (?,?,?,?,?,?)", LOGS)
    db.commit()
    return db


TABLES = ["services", "deployments", "error_logs"]
