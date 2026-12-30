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

preview_pid() {
  if [[ -f "$PID_FILE" ]]; then
    tr -d '[:space:]' < "$PID_FILE"
  fi
}

is_our_preview() {
  local pid="$1"
  [[ -n "$pid" ]] || return 1
  kill -0 "$pid" >/dev/null 2>&1 || return 1
  if [[ -r "/proc/$pid/cmdline" ]]; then
    tr '\0' ' ' < "/proc/$pid/cmdline" | grep -q 'preview-server.mjs' || return 1
  fi
  return 0
}

preview_healthy() {
  local pid="$1"
  local headers
  headers="$(curl -fsSI --max-time 2 "http://127.0.0.1:${PORT}/" | tr -d '\r' || true)"
  printf '%s\n' "$headers" | grep -qi '^X-Studio-Preview: tinandtopo$' || return 1
  printf '%s\n' "$headers" | grep -qi "^X-Studio-Preview-Pid: ${pid}$"
}

stop_pid() {
  local pid="$1"
  if is_our_preview "$pid"; then
    kill "$pid" >/dev/null 2>&1 || true
    for _ in 1 2 3 4 5 6 7 8 9 10; do
      if ! kill -0 "$pid" >/dev/null 2>&1; then
        break
      fi
      sleep 0.1
    done
  fi
}

stop_our_preview() {
  local pid
  pid="$(preview_pid)"
  stop_pid "$pid"
  if [[ -d /proc ]]; then
    for proc in /proc/[0-9]*; do
      pid="${proc#/proc/}"
      if is_our_preview "$pid"; then
        stop_pid "$pid"
      fi
    done
  fi
  rm -f "$PID_FILE"
}

wait_for_preview() {
  local pid="$1"
  for _ in $(seq 1 80); do
    if is_our_preview "$pid" && preview_healthy "$pid"; then
      return 0
    fi
    if ! is_our_preview "$pid"; then
      echo "Studio preview failed to start. See ${LOG_FILE}" >&2
      if [[ -f "$LOG_FILE" ]]; then
        cat "$LOG_FILE" >&2
      fi
      return 1
    fi
    sleep 0.25
  done
  echo "Studio preview did not become ready on port ${PORT}" >&2
  return 1
}

if [[ "${1:-}" == "--background" ]]; then
  stop_our_preview
  node "$ROOT/scripts/build-studio-site.mjs"
  HOST="$HOST" PORT="$PORT" nohup node "$ROOT/scripts/preview-server.mjs" >"$LOG_FILE" 2>&1 &
  pid=$!
  echo "$pid" >"$PID_FILE"
  wait_for_preview "$pid"
  echo "Studio preview: http://127.0.0.1:${PORT}/"
  exit 0
fi

node "$ROOT/scripts/build-studio-site.mjs"
exec env HOST="$HOST" PORT="$PORT" node "$ROOT/scripts/preview-server.mjs"
