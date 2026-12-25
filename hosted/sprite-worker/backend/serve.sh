#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
umask 077
exec .venv/bin/python -m uvicorn api:app --host 0.0.0.0 --port 8080 --workers 1 --no-access-log --no-proxy-headers --limit-concurrency 16 --timeout-keep-alive 3
