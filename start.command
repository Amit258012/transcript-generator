#!/bin/zsh
set -e
cd "$(dirname "$0")"
port=${PORT:-8765}
if [[ -z "$NO_BROWSER" ]]; then
  (for i in {1..40}; do
    if curl -fs "http://127.0.0.1:$port/" >/dev/null; then
      open "http://127.0.0.1:$port/"
      break
    fi
    sleep .5
  done) &
fi
exec .venv/bin/python -m uvicorn app:app --host 127.0.0.1 --port "$port"
