# Deployment

## Deployment model

The production stack is defined in `docker-compose.yml`:

- `frontend`: nginx serves the built React application on port `8080` and proxies `/api/`, `/healthz`, and `/ws/` to the backend.
- `backend`: Daphne serves the Django ASGI application on port `8000`, including REST and WebSockets.
- `db`: PostgreSQL 16 stores all operational records in the `postgres_data` volume.
- `redis`: Redis 7 backs Celery and, when `CHANNEL_LAYER=redis`, the Channels layer.
- `celery-worker`: executes asynchronous tasks.
- `celery-beat`: schedules periodic tasks. Run one beat instance.

The backend image is non-root, installs `backend/requirements.txt`, copies `backend/`, and runs `backend-entrypoint.sh`. The entrypoint waits for PostgreSQL, runs `migrate --noinput`, runs `collectstatic --noinput`, and conditionally runs `python manage.py bootstrap`.

The authoring environment has no PostgreSQL or Docker installation. This deployment configuration is documented but was not executed here.

## Environment variable contract

Copy `.env.example` to `.env`, then set real values. Never commit `.env` or real secrets.

| Variable | Purpose |
| --- | --- |
| `POSTGRES_DB` | Database name created and used by PostgreSQL. |
| `POSTGRES_USER` | PostgreSQL role used by the application. |
| `POSTGRES_PASSWORD` | PostgreSQL password; replace the placeholder. |
| `POSTGRES_HOST` | Database hostname; `db` in Compose. |
| `POSTGRES_PORT` | Database port; `5432` by default. |
| `DJANGO_SECRET_KEY` | Django cryptographic signing key; generate uniquely per environment. |
| `DJANGO_DEBUG` | Must be `false` in production. |
| `DJANGO_ALLOWED_HOSTS` | Comma-separated hostnames accepted by Django. |
| `CORS_ALLOWED_ORIGINS` | Comma-separated browser origins allowed to call the API. |
| `REDIS_URL` | Redis database used by the Channels layer. |
| `CELERY_BROKER_URL` | Celery broker URL. |
| `CELERY_RESULT_BACKEND` | Celery result storage URL. |
| `CHANNEL_LAYER` | `redis` for production or `memory` for single-process experiments. |
| `BOOTSTRAP_ON_START` | `true` only when intentional bootstrap is required. |
| `BOOTSTRAP_ORGANIZATION` | Organization name used by bootstrap. |
| `BOOTSTRAP_ORGANIZATION_SLUG` | Organization slug used by bootstrap and WebSocket scoping. |
| `BOOTSTRAP_ADMIN_USERNAME` | Initial administrator username. |
| `BOOTSTRAP_ADMIN_EMAIL` | Initial administrator email. |
| `BOOTSTRAP_ADMIN_PASSWORD` | Initial administrator password; replace the placeholder. |
| `EMAIL_BACKEND` | Django email backend, for example SMTP or console. |
| `EMAIL_HOST` | SMTP host when using an SMTP backend. |
| `EMAIL_PORT` | SMTP port. |
| `EMAIL_HOST_USER` | SMTP username. |
| `EMAIL_HOST_PASSWORD` | SMTP password; store only in the environment or secret manager. |
| `DEFAULT_FROM_EMAIL` | Default sender address. |
| `MAX_UPLOAD_SIZE_MB` | Maximum evidence upload size in megabytes. |
| `PRIVATE_MEDIA_ROOT` | Private evidence storage path; must match the `private_media` volume mount. |

## Production checklist

1. Generate a unique `DJANGO_SECRET_KEY` and replace every `CHANGE_ME` value.
2. Set `DJANGO_DEBUG=false`.
3. Set `DJANGO_ALLOWED_HOSTS` and `CORS_ALLOWED_ORIGINS` to exact production hostnames.
4. Use `CHANNEL_LAYER=redis` and unique Redis database indexes for channel, broker, and result storage.
5. Set `BOOTSTRAP_ON_START=false` after the first intentional bootstrap, or keep it false and run `python manage.py bootstrap` manually.
6. Confirm bootstrap organization and admin values are production-approved; remove or clearly label demonstration data.
7. Terminate TLS at a trusted reverse proxy or load balancer and forward to frontend port `8080`. Use `wss://` for WebSockets.
8. Restrict direct public exposure of backend port `8000` unless required; the frontend already proxies API and WebSocket paths.
9. Back up the `postgres_data` and `private_media` volumes with a tested restore procedure.
10. Monitor `/healthz`, backend logs, worker logs, Redis, and disk usage.

## First boot

```powershell
Copy-Item .env.example .env
docker compose up -d --build
docker compose ps
docker compose logs -f backend
```

For a demonstration, `BOOTSTRAP_ON_START=true` seeds clearly labeled demonstration data. For production, either keep `BOOTSTRAP_ON_START=false` and run the bootstrap command deliberately, or disable bootstrap entirely after the initial organization and administrator are established.

## Migrations and upgrades

The backend container applies migrations automatically at startup. For controlled upgrades:

```powershell
docker compose pull
docker compose up -d --build
docker compose exec backend python manage.py migrate --noinput
docker compose exec backend python manage.py collectstatic --noinput
```

Because the entrypoint also performs these steps, duplicate execution is safe when migrations and static collection are idempotent. Confirm the image contains the required `daphne` package from `backend/requirements.txt`.

## Health checks

- `db`: `pg_isready`
- `redis`: `redis-cli ping`
- `backend`: HTTP GET `/healthz`
- `celery-worker`: process check for the Celery worker command
- `celery-beat`: process check for the Celery beat command
- `frontend`: HTTP GET of the nginx root page

Compose waits for healthy dependencies before starting dependent services.

## Volumes

| Volume | Mount | Contents |
| --- | --- | --- |
| `postgres_data` | `/var/lib/postgresql/data` | Durable database files. |
| `private_media` | `/app/backend/private_media` | Authenticated evidence uploads. |
| `static_data` | `/app/backend/staticfiles` | Collected static files. |

Never expose `private_media` directly through nginx or a public object store. Evidence access must pass through authenticated, organization-scoped API logic.

## Scaling

- Scale `backend` horizontally behind a load balancer when `CHANNEL_LAYER=redis`; WebSocket fan-out then works across processes.
- Scale `celery-worker` independently by increasing replicas or concurrency.
- Run exactly one `celery-beat` to avoid duplicate scheduled tasks.
- Keep `db` and `redis` highly available through infrastructure outside this Compose file for production-grade deployments.

## Data and recovery boundaries

Recovery plans, tasks, and exercises are planning and tracking features only. They do not perform real infrastructure recovery. Any real recovery execution requires a separately authorized integration, its own credentials, and its own audit trail.

Analytics are calculated only from persisted database records. If demonstration data exists, it must be labeled and excluded from operational interpretation.
