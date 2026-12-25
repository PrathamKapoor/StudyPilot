#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
umask 077
if command -v uv >/dev/null; then
    uv venv --python 3.12 --allow-existing .venv
    uv pip install --python .venv/bin/python --no-cache -r requirements.txt
else
    python3 -c 'import sys; assert sys.version_info>=(3,11), "Use Python 3.11 or newer"'
    python3 -m venv .venv
    .venv/bin/python -m pip install --no-cache-dir -r requirements.txt
fi
.venv/bin/python install.py
