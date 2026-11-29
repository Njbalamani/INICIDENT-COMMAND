#!/bin/sh
set -eu

python - <<'PY'
import os
import socket
import time

host = os.environ.get("POSTGRES_HOST", "db")
port = int(os.environ.get("POSTGRES_PORT", "5432"))

for _ in range(60):
    try:
        with socket.create_connection((host, port), timeout=1):
            break
    except OSError:
        time.sleep(1)
else:
    raise SystemExit(f"PostgreSQL at {host}:{port} is not available")
PY

python manage.py migrate --noinput
python manage.py collectstatic --noinput

if [ "${BOOTSTRAP_ON_START:-false}" = "true" ]; then
    python manage.py bootstrap
fi

exec "$@"
