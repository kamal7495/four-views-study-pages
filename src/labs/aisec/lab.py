"""AI security and evaluation lab.  Usage: python3 lab.py <command>.  Each command lives in cmds/<command>.py and prints what the page quotes.
Plain Python 3 standard library only; no network, no API key. Model behaviour is scripted or simulated from a seeded generator and labelled as such."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); os.chdir(HERE)
COMMANDS = ["grounded", "benchmark", "contamination", "leakage", "injection", "output", "guardrails", "abuse", "audit", "gate", "debug"]
cmd = sys.argv[1] if len(sys.argv) > 1 else ""
if cmd not in COMMANDS:
    print("usage: python3 lab.py " + "|".join(COMMANDS)); sys.exit(1)
exec(compile(open(os.path.join(HERE, "cmds", cmd + ".py")).read(), cmd + ".py", "exec"))
