#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

resolve_python() {
  local cand
  for cand in "${PRINTOPS_PYTHON:-}" python3 python; do
    [[ -n "$cand" ]] || continue
    if command -v "$cand" >/dev/null 2>&1; then
      if "$cand" -B -c 'import sys; raise SystemExit(0 if sys.version_info >= (3, 9) else 1)' >/dev/null 2>&1; then
        printf '%s\n' "$cand"
        return 0
      fi
    fi
  done
  return 1
}

if ! PY_BIN="$(resolve_python)"; then
  echo "[PrintOps] Python 3.9+ not found. Please install Python 3.9+ or set PRINTOPS_PYTHON." >&2
  exit 1
fi

exec "$PY_BIN" -B -m printops.desktop.launcher "$@"
