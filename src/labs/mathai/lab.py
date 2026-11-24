"""Maths-for-AI lab.  Usage: python lab.py <command>  (numpy only; run with the Karpathy lab's Python).
Everything is computed here: seeded simulations and exact arithmetic, nothing downloaded."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); os.chdir(HERE)
COMMANDS = ["vectors", "matrices", "svd", "gradients", "optim", "prob", "dist", "stats", "numerics", "attention", "debug", "constrained"]
cmd = sys.argv[1] if len(sys.argv) > 1 else ""
if cmd not in COMMANDS:
    print("usage: python lab.py " + "|".join(COMMANDS)); sys.exit(1)
exec(compile(open(os.path.join(HERE, "cmds", cmd + ".py")).read(), cmd + ".py", "exec"))
