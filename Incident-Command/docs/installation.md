# Installation

## Environment note

The authoring environment for this repository has no PostgreSQL or Docker installation. Docker deployment is documented and supplied in `docker-compose.yml`, but it was not executed here. Automated local tests use `config.settings.test` with SQLite test settings.

## Prerequisites

- Python 3.12
- Node.js 20 and npm
- Docker Engine with Compose v2 for the containerized stack
- A generated Django secret key and real credentials for any non-demonstration environment

## Configure the environment

```powershell
Copy-Item .env.example .env
& .\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_urlsafe(50))"
```

Replace `DJANGO_SECRET_KEY` in `.env` with the generated value. Replace every `CHANGE_ME` placeholder. For Docker Compose, keep `POSTGRES_HOST=db`, `REDIS_URL=redis://redis:6379/0`, and `CHANNEL_LAYER=redis`.

## Docker Compose installation

```powershell
docker compose up -d --build
docker compose ps
docker compose logs -f backend
docker compose logs -f celery-worker
```

Services and endpoints:

| Service | URL or purpose |
| --- | --- |
| frontend | `http://localhost:8080` |
| backend | `http://localhost:8000` |
| backend health | `http://localhost:8000/healthz` |
| Swagger UI | `http://localhost:8000/api/docs/` |
| OpenAPI schema | `http://localhost:8000/api/schema/` |

Compose creates `postgres_data`, `private_media`, and `static_data` volumes. The backend entrypoint waits for PostgreSQL, applies migrations, collects static files, and runs the bootstrap command when `BOOTSTRAP_ON_START=true`.

The example configuration enables bootstrap with a `Demonstration Organization` and a password placeholder. This seed data is labeled as demonstration data and is intended only for evaluation. Set `BOOTSTRAP_ON_START=false` for real deployments.

Stop the stack:

```powershell
docker compose down
```

Add `-v` only when you intentionally want to delete the named volumes and all data.

## Local backend setup

A local PostgreSQL instance is required for full non-container backend operation. If PostgreSQL is unavailable, use the SQLite test settings through `verify.ps1`.

```powershell
& .\.venv\Scripts\python.exe -m pip install -r .\backend\requirements.txt
$env:DJANGO_SETTINGS_MODULE='config.settings.test'
Push-Location .\backend
& ..\.venv\Scripts\python.exe manage.py check --settings=config.settings.test
& ..\.venv\Scripts\python.exe manage.py migrate
& ..\.venv\Scripts\python.exe manage.py bootstrap
& ..\.venv\Scripts\daphne.exe -b 0.0.0.0 -p 8000 config.asgi:application
Pop-Location
```

Use the environment variable contract from `.env.example` for database, Redis, Celery, CORS, allowed hosts, email, upload size, and bootstrap behavior.

## Local frontend setup

```powershell
Push-Location .\frontend
npm.cmd ci
npm.cmd run dev
Pop-Location
```

The Vite dev server runs on `http://localhost:5173` and proxies `/api`, `/healthz`, and `/ws` to `http://localhost:8000` unless `VITE_API_PROXY_TARGET` is changed in `frontend/.env`.

## Verification

From the project root:

```powershell
.\verify.ps1
```

This runs Django check, migration drift detection, tests with `config.settings.test`, frontend typecheck, and frontend build.

## Troubleshooting

- If Compose cannot find `.env`, copy `.env.example` to `.env` first.
- If the backend health check stays unhealthy, inspect `docker compose logs backend`.
- If uploads fail, confirm `MAX_UPLOAD_SIZE_MB` and that the `private_media` volume is writable.
- If WebSocket connections fail, confirm `CHANNEL_LAYER=redis`, Redis health, `CORS_ALLOWED_ORIGINS`, and nginx `/ws/` proxying.
- If tests fail locally because PostgreSQL is unavailable, confirm `config.settings.test` is selected; it uses SQLite test settings.
