"""Neural Networks and LLMs (Zero to Hero) lab.  Usage: python lab.py <command>
Each command lives in cmds/<command>.py and prints what the page quotes."""
import os, sys, time, math, random
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
COMMANDS = ["micrograd", "mlp", "bigram", "bengio", "init", "backprop", "wavenet", "attention", "gpt", "bpe", "debug", "position"]
cmd = sys.argv[1] if len(sys.argv) > 1 else ""
if cmd not in COMMANDS:
    print("usage: python lab.py " + "|".join(COMMANDS)); sys.exit(1)
os.chdir(HERE)
exec(compile(open(os.path.join(HERE, "cmds", cmd + ".py")).read(), cmd + ".py", "exec"))
