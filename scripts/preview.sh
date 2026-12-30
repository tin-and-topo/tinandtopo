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
PREVIEW_SCRIPT="$ROOT/scripts/preview-server.mjs"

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

is_node_process() {
  local pid="$1"
  local exe base
  exe="$(readlink "/proc/$pid/exe" 2>/dev/null || true)"
  exe="${exe% (deleted)}"
  base="$(basename "${exe:-}")"
  [[ "$base" == "node" || "$base" == "nodejs" ]]
}

arg_is_our_preview_script() {
  local pid="$1"
  local arg="$2"
  local cwd candidate resolved expected
  expected="$(readlink -f "$PREVIEW_SCRIPT")"
  [[ -n "$arg" && -n "$expected" ]] || return 1
  if [[ "$arg" == /* ]]; then
    candidate="$arg"
  else
    cwd="$(readlink "/proc/$pid/cwd" 2>/dev/null || true)"
    [[ -n "$cwd" ]] || return 1
    candidate="$cwd/$arg"
  fi
  resolved="$(readlink -f "$candidate" 2>/dev/null || printf '%s' "$candidate")"
  [[ "$resolved" == "$expected" ]]
}

is_our_preview() {
  local pid="$1"
  local arg
  [[ "$pid" =~ ^[0-9]+$ ]] || return 1
  kill -0 "$pid" >/dev/null 2>&1 || return 1
  is_node_process "$pid" || return 1
  [[ -r "/proc/$pid/cmdline" ]] || return 1
  while IFS= read -r -d '' arg || [[ -n "${arg:-}" ]]; do
    if arg_is_our_preview_script "$pid" "$arg"; then
      return 0
    fi
  done < "/proc/$pid/cmdline"
  return 1
}

# PIDs listening on PORT, from /proc so stop works without ss or lsof.
pids_listening_on_port() {
  local port="$1"
  local hex_port inode pid fd target proc
  local -a inodes=()
  hex_port="$(printf '%04X' "$port")"
  [[ -r /proc/net/tcp ]] || return 0

  while IFS= read -r inode; do
    [[ -n "$inode" ]] && inodes+=("$inode")
  done < <(
    awk -v port="$hex_port" '
      FNR > 1 && $4 == "0A" {
        split($2, addr, ":")
        if (toupper(addr[2]) == port) print $10
      }
    ' /proc/net/tcp /proc/net/tcp6 2>/dev/null | sort -u
  )
  [[ ${#inodes[@]} -gt 0 ]] || return 0

  for proc in /proc/[0-9]*; do
    pid="${proc#/proc/}"
    for fd in "$proc"/fd/[0-9]*; do
      [[ -e "$fd" || -L "$fd" ]] || continue
      target="$(readlink "$fd" 2>/dev/null || true)"
      for inode in "${inodes[@]}"; do
        if [[ "$target" == "socket:[$inode]" ]]; then
          printf '%s\n' "$pid"
        fi
      done
    done
  done | sort -u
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
    while IFS= read -r pid; do
      [[ -n "$pid" ]] || continue
      if is_our_preview "$pid"; then
        stop_pid "$pid"
      fi
    done < <(pids_listening_on_port "$PORT")
  fi
  rm -f "$PID_FILE"
}

wait_for_preview() {
  local pid="$1"
  for _ in $(seq 1 80); do
    if is_our_preview "$pid" && preview_healthy "$pid"; then
      return 0
    fi
    # The child can still be nohup before it execs node, so a live pid is not a failure yet.
    if ! kill -0 "$pid" >/dev/null 2>&1; then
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
