"""Fine-tuning lab.  Usage: .venv-python lab.py <command>  (uses the PyTorch CPU environment of the Karpathy lab).
Each command lives in cmds/<command>.py and prints what the page quotes. Toy scale: a 211,777-parameter character-level GPT."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); os.chdir(HERE)
COMMANDS = ["base", "sft", "lora", "lrate", "data", "quant", "memory", "seeds", "adapters", "gate", "debug"]
cmd = sys.argv[1] if len(sys.argv) > 1 else ""
if cmd not in COMMANDS:
    print("usage: python lab.py " + "|".join(COMMANDS)); sys.exit(1)
exec(compile(open(os.path.join(HERE, "cmds", cmd + ".py")).read(), cmd + ".py", "exec"))
