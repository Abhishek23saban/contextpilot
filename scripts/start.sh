#!/bin/sh
set -eu
cd /app/server
alembic upgrade head
exec uvicorn contextpilot.main:app --host 0.0.0.0 --port "${PORT:-8000}" --no-proxy-headers

