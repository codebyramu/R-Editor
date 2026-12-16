#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PORT="${PORT:-4173}"
HOST="${HOST:-127.0.0.1}"

cd "$ROOT_DIR"

echo "Starting ramu_editor on http://${HOST}:${PORT}/"
if [[ "${1:-}" == "--open" ]] && command -v xdg-open >/dev/null 2>&1; then
  (sleep 1 && xdg-open "http://${HOST}:${PORT}/" >/dev/null 2>&1) &
fi

if command -v node >/dev/null 2>&1; then
  exec env PORT="$PORT" HOST="$HOST" node "$ROOT_DIR/server.mjs"
elif command -v python3 >/dev/null 2>&1; then
  echo "Node.js not found; falling back to python3 http.server (byte-range seeking disabled)."
  exec python3 -m http.server "$PORT" --bind "$HOST"
else
  echo "Error: Neither node nor python3 was found in PATH." >&2
  exit 1
fi
