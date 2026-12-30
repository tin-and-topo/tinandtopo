#!/usr/bin/env bash
# Build the studio site and serve dist/ on port 8080.
# Pass --background to detach, which the dev container uses on start.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

PORT="${PORT:-8080}"
HOST="${HOST:-0.0.0.0}"
PID_FILE="${TMPDIR:-/tmp}/tinandtopo-preview.pid"
LOG_FILE="${TMPDIR:-/tmp}/tinandtopo-preview.log"

bash "$ROOT/scripts/setup.sh"
REQUIRED="$(tr -d '[:space:]' < "$ROOT/.nvmrc")"
if [[ -x "$HOME/.local/node-v${REQUIRED}/bin/node" ]]; then
  export PATH="$HOME/.local/node-v${REQUIRED}/bin:$HOME/.local/bin:$PATH"
fi

node "$ROOT/scripts/build-studio-site.mjs"

already_running() {
  if [[ -f "$PID_FILE" ]]; then
    local pid
    pid="$(cat "$PID_FILE")"
    if [[ -n "$pid" ]] && kill -0 "$pid" >/dev/null 2>&1; then
      return 0
    fi
  fi
  return 1
}

if [[ "${1:-}" == "--background" ]]; then
  if already_running; then
    echo "Studio preview already running on port ${PORT}"
    exit 0
  fi
  HOST="$HOST" PORT="$PORT" nohup node "$ROOT/scripts/preview-server.mjs" >"$LOG_FILE" 2>&1 &
  echo $! >"$PID_FILE"
  echo "Studio preview: http://127.0.0.1:${PORT}/"
  exit 0
fi

exec env HOST="$HOST" PORT="$PORT" node "$ROOT/scripts/preview-server.mjs"
