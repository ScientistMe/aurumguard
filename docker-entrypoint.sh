#!/bin/sh
set -e

echo "[entrypoint] Running DB migrations..."
alembic upgrade head
echo "[entrypoint] Migrations OK"

exec uvicorn app.main:app \
    --host 0.0.0.0 \
    --port 8080 \
    --workers 1 \
    --loop uvloop \
    --access-log
