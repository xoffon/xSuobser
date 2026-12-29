#!/bin/bash
# Launch the real packaged Tauri binary with an isolated, empty archive.
# The .lock file can only appear after the frontend invokes open_archive.
set -euo pipefail
BIN="$1"
TESTDIR="$(mktemp -d "${TMPDIR:-/tmp}/xsuobser-smoke.XXXXXX")"
LOG="$TESTDIR/launch.log"
CINE_RUST_DATA_DIR="$TESTDIR/archive" "$BIN" > "$LOG" 2>&1 &
PID=$!
trap 'kill "$PID" 2>/dev/null || true; wait "$PID" 2>/dev/null || true' EXIT
for ((i=0;i<45;i++)); do
  if ! kill -0 "$PID" 2>/dev/null; then cat "$LOG"; echo "Application exited early"; exit 1; fi
  if [ -f "$TESTDIR/archive/.lock" ]; then
    echo "Native frontend → Rust open_archive IPC smoke PASS"
    exit 0
  fi
  sleep 1
done
cat "$LOG"; echo "Archive-open IPC not observed"; exit 1
