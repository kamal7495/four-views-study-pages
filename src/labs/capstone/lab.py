"""AI capstone lab: a small help-bot (retrieval + scripted generator + guards + service + evaluation). No LLM is called.
Usage: python lab.py <command>  (needs fastapi and httpx: use ../api/.venv/bin/python)"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); os.chdir(HERE)
COMMANDS = ["chunking", "retrieval", "grounding", "service", "injection", "limits", "evaluation", "regression", "agent", "deploy"]
cmd = sys.argv[1] if len(sys.argv) > 1 else ""
if cmd not in COMMANDS: print("usage: python lab.py " + "|".join(COMMANDS)); sys.exit(1)
from common import *
exec(compile(open(os.path.join(HERE, "cmds", cmd + ".py")).read(), cmd + ".py", "exec"))
