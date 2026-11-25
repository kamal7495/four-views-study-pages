"""Python fundamentals lab.  Usage: python lab.py <command>  (standard library only; run with any Python 3.12).
Every number comes from running the code here; timings and memory vary a little between runs."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); os.chdir(HERE)
COMMANDS = ["names", "defaults", "generators", "speed", "closures", "exceptions", "classes", "concurrency", "profiling", "testing", "debug", "modern", "py314"]
cmd = sys.argv[1] if len(sys.argv) > 1 else ""
if __name__ == "__main__" and cmd not in COMMANDS:
    print("usage: python lab.py " + "|".join(COMMANDS)); sys.exit(1)
if __name__ == "__main__":
    exec(compile(open(os.path.join(HERE, "cmds", cmd + ".py")).read(), cmd + ".py", "exec"))
