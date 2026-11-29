# INCIDENTCOMMAND Security

## Security model

INCIDENTCOMMAND uses organization-scoped data, JWT authentication, role-based authorization, private evidence storage, and audit logging. The backend is the enforcement point; the React frontend only reflects permissions and must not be treated as a security boundary.

Roles are Super Administrator, Incident Commander, Incident Manager, Response Team Member, Business Continuity Manager, Department Manager, and Auditor.

## Authentication and authorization

- Obtain tokens from `/api/auth/token/` and refresh them at `/api/auth/token/refresh/`.
- Send `Authorization: Bearer <access_token>` on protected API requests.
- Keep access tokens short-lived and refresh tokens protected.
- Enforce role checks and organization scoping on every API endpoint and queryset.
- Do not share administrator accounts; use named accounts so audit records remain attributable.
- Replace all bootstrap administrator credentials before any real use.

## WebSocket security

WebSockets connect to `/ws/incidents/` and `/ws/incidents/{id}/` with `token` and `organization` query parameters.

- Require TLS (`wss://`) in production.
- Validate the token and organization scope during connection establishment.
- Keep token lifetime short; query strings may be recorded in proxy logs.
- Avoid logging full WebSocket URLs that contain tokens.
- Use `CHANNEL_LAYER=redis` in multi-process or container deployments so group membership and authorization remain consistent.

## Transport and browser controls

- Terminate TLS at the frontend reverse proxy or load balancer.
- Set `DJANGO_DEBUG=false` in all non-local environments.
- Set `DJANGO_ALLOWED_HOSTS` to exact hostnames.
- Set `CORS_ALLOWED_ORIGINS` to exact trusted origins; avoid wildcards in production.
- Apply rate limiting at the ingress for authentication, registration, and upload endpoints.
- Keep Swagger UI and schema access restricted if the environment policy requires it.

## Secrets and configuration

- Copy `.env.example` to `.env`; never commit `.env` or real credentials.
- Generate a unique `DJANGO_SECRET_KEY` per environment with a cryptographically secure generator.
- Replace `POSTGRES_PASSWORD`, `BOOTSTRAP_ADMIN_PASSWORD`, and any email credentials.
- Use a secret manager in production where available.
- Rotate secrets after exposure or personnel changes.
- Do not place credentials in frontend build variables, source files, logs, documentation, or support tickets.

## Data protection

- Evidence is stored in the `PRIVATE_MEDIA_ROOT` path and must be served only through authenticated, organization-scoped API logic; serialized evidence records expose a download URL but not a public file URL.
- Do not expose the private media volume directly through nginx, a public bucket, or static file serving.
- Configure `MAX_UPLOAD_SIZE_MB` to bound request size and validate file types and metadata at the application boundary.
- Back up `postgres_data` and `private_media` with encryption and tested restoration.
- Apply retention policies to evidence, communications, notifications, and audit logs according to organizational requirements.

## Audit and monitoring

- Record significant actions in audit logs with actor, action, target, metadata, and timestamp, including evidence downloads and audit exports.
- Treat audit CSV exports as sensitive because they can contain actor, target, IP, and metadata details.
- Monitor `/healthz`, backend logs, Celery logs, Redis, database health, and disk usage.
- Alert on repeated authentication failures, unusual export activity, upload spikes, and worker failures.
- Preserve audit records for investigations and compliance reviews.

## Container and supply chain

- The backend image runs as a non-root user and installs pinned requirements from `backend/requirements.txt`.
- Keep base images, Python packages, and npm dependencies patched.
- Rebuild images from reviewed dependency updates.
- Restrict access to Docker sockets, Compose files, and deployment hosts.
- Do not mount the Docker socket into application containers.

## Recovery and integration boundary

Recovery plans, tasks, and exercises are planning and tracking features only. INCIDENTCOMMAND does not perform real infrastructure recovery actions. Any future recovery integration must be separately authorized, explicitly configured, least-privilege, and fully audited.

## Demonstration data

Bootstrap seed data is clearly labeled as demonstration data. It must not be used for real incident response, real continuity decisions, or operational metrics. Disable bootstrap or label and remove demonstration records before production use.
