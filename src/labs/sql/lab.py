"""PostgreSQL 17 ledger lab.  Usage: python lab.py <command>   (start the server first: ./start.sh)
Each command lives in cmds/<command>.py and prints what the page quotes."""
import os, sys, time, threading
import psycopg
from common import connect, rows, show, explain, timeit, exec_time, wait_quiet, DSN

COMMANDS = ["setup", "scan", "index", "stats", "patterns", "mvcc", "isolation", "locks", "partition", "vacuum", "ops", "replication"]
cmd = sys.argv[1] if len(sys.argv) > 1 else ""
if cmd not in COMMANDS:
    print("usage: python lab.py " + "|".join(COMMANDS))
    sys.exit(1)
exec(compile(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "cmds", cmd + ".py")).read(), cmd + ".py", "exec"))
