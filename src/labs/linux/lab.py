"""Linux and shell lab.  Usage: python lab.py <command>  (needs the project-local Docker tools and a running Colima VM; see .tools/docker/env.sh).
Each command runs a bash script from scripts/ inside a debian:bookworm-slim container and prints its real output."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); os.chdir(HERE)
COMMANDS = ["files", "users", "text", "find", "processes", "pipes", "quoting", "proc", "network", "disk", "debug"]
cmd = sys.argv[1] if len(sys.argv) > 1 else ""
if cmd not in COMMANDS:
    print("usage: python lab.py " + "|".join(COMMANDS)); sys.exit(1)
from common import *
exec(compile(open(os.path.join(HERE, "cmds", cmd + ".py")).read(), cmd + ".py", "exec"))
