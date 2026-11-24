"""Classical machine-learning lab.  Usage: python lab.py <command>  (numpy only; run with the Karpathy lab's Python).
Every algorithm is written from scratch in cmds and common.py; data is synthetic and seeded, so every number is reproducible."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); os.chdir(HERE)
COMMANDS = ["regress", "regularize", "classify", "trees", "cluster", "cv", "imbalance", "calibrate", "compare", "slices", "debug", "svm"]
cmd = sys.argv[1] if len(sys.argv) > 1 else ""
if cmd not in COMMANDS:
    print("usage: python lab.py " + "|".join(COMMANDS)); sys.exit(1)
exec(compile(open(os.path.join(HERE, "cmds", cmd + ".py")).read(), cmd + ".py", "exec"))
