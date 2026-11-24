"""Docker lab.  Usage: python lab.py <command>  (needs the project-local Docker CLI and a running Colima VM; see .tools/docker/env.sh).
Every command runs real docker commands against the Colima VM and prints their output."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); os.chdir(HERE)
COMMANDS = ["run", "images", "sizes", "limits", "network", "volumes", "signals", "health", "compose", "startup", "security", "debug"]
cmd = sys.argv[1] if len(sys.argv) > 1 else ""
if cmd not in COMMANDS:
    print("usage: python lab.py " + "|".join(COMMANDS)); sys.exit(1)
from common import *
exec(compile(open(os.path.join(HERE, "cmds", cmd + ".py")).read(), cmd + ".py", "exec"))
