#!/bin/sh
# Starts the local PostgreSQL 17 used by the lab (binaries in ../../../.tools/pg17, data in ./.pgdata, port 54317).
set -e
cd "$(dirname "$0")"
PG="$(cd ../../.. && pwd)/.tools/pg17"
D="$PWD/.pgdata"
if [ ! -d "$D" ]; then
  "$PG/bin/initdb" -D "$D" -U postgres --auth=trust -E UTF8 --locale=C >/dev/null
fi
if ! "$PG/bin/pg_ctl" -D "$D" status >/dev/null 2>&1; then
  "$PG/bin/pg_ctl" -D "$D" -l "$PWD/pg.log" -w \
    -o "-p 54317 -c listen_addresses=127.0.0.1 -c unix_socket_directories=/tmp -c shared_preload_libraries=pg_stat_statements -c shared_buffers=256MB -c max_connections=50 -c log_lock_waits=on -c track_io_timing=on" start >/dev/null
fi
echo "PostgreSQL ready on 127.0.0.1:54317"
