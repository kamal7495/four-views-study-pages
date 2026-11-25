#!/bin/sh
# Runs cmds/py314.py on the standard and the free-threaded Python 3.14 builds (installed with: UV_PYTHON_INSTALL_DIR=.tools/python .tools/uv/uv python install 3.14 3.14t) and prints both runs.
cd "$(dirname "$0")"
B=../../../.tools/python
echo "== standard build (python3.14)"; $B/cpython-3.14-macos-aarch64-none/bin/python3.14 cmds/py314.py 2>&1
echo "== free-threaded build (python3.14t)"; $B/cpython-3.14+freethreaded-macos-aarch64-none/bin/python3.14t cmds/py314.py 2>&1
