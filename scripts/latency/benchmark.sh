#!/bin/sh
set -eu
if [ "${BENCH_GPU:-0}" = 1 ]; then
  exec node scripts/latency/run.mjs
fi
exec xvfb-run -a -s '-screen 0 1600x1000x24' node scripts/latency/run.mjs
