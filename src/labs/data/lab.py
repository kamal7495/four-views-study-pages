"""Data engineering lab (NumPy and pandas).  Usage: python lab.py <command>   Data are synthetic, generated with fixed seeds."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); os.chdir(HERE)
COMMANDS = ["arrays", "dtypes", "messy", "clean", "merge", "groupby", "speed", "features", "leakage", "pipeline", "copies", "timeseries"]
cmd = sys.argv[1] if len(sys.argv) > 1 else ""
if cmd not in COMMANDS:
    print("usage: python lab.py " + "|".join(COMMANDS)); sys.exit(1)
import time, io, warnings
warnings.simplefilter("ignore")
import numpy as np, pandas as pd
pd.set_option("display.width", 120); pd.set_option("display.max_columns", 20)
from common import *
if __name__ == "__main__":
    exec(compile(open(os.path.join(HERE, "cmds", cmd + ".py")).read(), cmd + ".py", "exec"))
