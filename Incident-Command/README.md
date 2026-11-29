# INCIDENTCOMMAND

Enterprise Incident Response and Business Continuity Management Platform.

[Repository](https://github.com/Njbalamani/INICIDENT-COMMAND) · [API reference](docs/api.md) · [Installation](docs/installation.md) · [User guide](docs/user-guide.md)

## Table of Contents

- [Overview](#overview)
- [Feature Set](#feature-set)
- [Architecture](#architecture)
- [Workflow Diagrams](#workflow-diagrams)
- [Technology Stack](#technology-stack)
- [Repository Structure](#repository-structure)
- [Prerequisites](#prerequisites)
- [Installation Requirements and Commands](#installation-requirements-and-commands)
- [Environment Configuration](#environment-configuration)
- [Verification](#verification)
- [API and Documentation](#api-and-documentation)
- [Deployment](#deployment)
- [Security and Data Boundaries](#security-and-data-boundaries)
- [Troubleshooting](#troubleshooting)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [License](#license)
- [Author](#author)

## Overview

INCIDENTCOMMAND provides a single, organization-scoped workspace for incident intake and response, business continuity planning, recovery tracking, communications, post-incident review, analytics, and audit history.

All operational data is stored in PostgreSQL, scoped by organization, protected by role-based permissions, and recorded in the audit trail. Analytics are calculated from persisted records only. Recovery features plan and track work; they do not initiate real infrastructure recovery.

## Feature Set

| Domain | Capabilities |
| --- | --- |
| Incident lifecycle | Report, acknowledge, assign, escalate, resolve, and close with approval. |
| Response coordination | Timeline, severity, categories, persisted checklists, response tasks, team comments, escalations, and private evidence downloads. |
| Business continuity | Business functions with owners and dependencies, BIAs with financial/operational impact and RTO/RPO, versioned continuity plans, and plan approval. |
| Disaster recovery | Recovery plans, tasks, exercises, completion actions, after-action reports, publishing, and readiness analytics. |
| Communications | Reusable templates, incident-targeted messages, in-app/email channels, notification preferences, and read tracking. |
| Assurance | Post-incident reviews, corrective actions, filterable audit trail, and CSV audit export. |
| Collaboration | Authenticated WebSocket feeds for incident lists and individual incidents. |
| Administration | Role catalog-driven user management and self-service password changes. |

## Architecture

```mermaid
flowchart LR
    Browser["React 18 SPA"] --> Nginx["nginx reverse proxy :8080"]
    Nginx -->|"REST /api"| Daphne["Django ASGI :8000"]
    Nginx -->|"WebSocket /ws"| Daphne
    Daphne --> ORM["Django ORM and serializers"]
    ORM --> DB[("PostgreSQL 16")]
    Daphne --> Redis[("Redis 7")]
    Redis --> Channels["Channels layer"]
    Redis --> Celery["Celery worker and beat"]
    Celery --> DB
    Daphne --> Media["Private media volume"]
```

```mermaid
flowchart TD
    Request["Authenticated request"] --> Middleware["JWT + organization slug middleware"]
    Middleware --> Router["DRF router"]
    Router --> Permission["RoleBasedPermission"]
    Permission --> ViewSet["Tenant-scoped viewset"]
    ViewSet --> Serializer["Validating serializer"]
    Serializer --> Model["Tenant model"]
    Model --> Audit["AuditLog"]
    Model --> Response["JSON response"]
```

## Workflow Diagrams

### Incident response lifecycle

```mermaid
flowchart TD
    A["Report incident"] --> B["Acknowledge and triage"]
    B --> C["Assign commander and responders"]
    C --> D["Add timeline, tasks, evidence, and comments"]
    D --> E{"Escalation required?"}
    E -->|Yes| F["Record escalation"]
    F --> D
    E -->|No| G["Resolve with resolution notes"]
    G --> H["Close with approval"]
    H --> I["Create post-incident review"]
    I --> J["Track corrective actions to closure"]
```

### Business continuity and recovery

```mermaid
flowchart TD
    A["Define business function"] --> B["Set owner, criticality, RTO, RPO, dependencies"]
    B --> C["Create business impact analysis"]
    C --> D["Create versioned continuity plan"]
    D --> E["Approve continuity plan"]
    E --> F["Create recovery plan"]
    F --> G["Add recovery tasks"]
    G --> H["Schedule recovery exercise"]
    H --> I["Complete exercise and store results"]
    I --> J["Create after-action report"]
    J --> K["Publish findings and recommendations"]
```

### Deployment flow

```mermaid
flowchart LR
    A["Clone repository"] --> B["Copy .env.example to .env"]
    B --> C["Review secrets and bootstrap flags"]
    C --> D["docker compose up -d --build"]
    D --> E["Entrypoint waits for PostgreSQL"]
    E --> F["Migrations + collectstatic"]
    F --> G["Backend :8000 and frontend :8080"]
    G --> H["Run health and verification checks"]
```

## Technology Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 18, TypeScript, Vite 5, Chart.js, React Router, WebSocket client. |
| Backend | Django 6.1, Django REST Framework, SimpleJWT, drf-spectacular, Channels, Celery. |
| Data | PostgreSQL 16, Redis 7, private media volume. |
| Serving | nginx for the SPA and reverse proxy, Daphne for ASGI. |
| Testing | Django `TestCase`/`APITestCase`, SQLite test settings, TypeScript compiler, Vite production build. |
| Automation | Docker Compose, backend entrypoint, `verify.ps1`. |

## Repository Structure

```text
Incident-Command/
├── backend/
│   ├── apps/
│   │   ├── analytics/
│   │   ├── audit/
│   │   ├── communications/
│   │   ├── continuity/
│   │   ├── core/
│   │   ├── incidents/
│   │   ├── recovery/
│   │   └── reviews/
│   ├── config/
│   ├── manage.py
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── context/
│   │   ├── lib/
│   │   ├── pages/
│   │   └── styles.css
│   ├── package.json
│   └── package-lock.json
├── docs/
├── .env.example
├── docker-compose.yml
├── Dockerfile
├── backend-entrypoint.sh
├── verify.ps1
└── README.md
```

## Prerequisites

| Requirement | Version | Purpose |
| --- | --- | --- |
| Python | 3.12+ | Backend runtime and management commands. |
| Node.js | 20+ | Frontend dependency install and build. |
| npm | 10+ | Frontend package management. |
| PostgreSQL | 16+ | System of record for non-container installations. |
| Redis | 7+ | Celery broker, results, and Channels layer. |
| Docker Engine | 24+ with Compose v2 | Recommended deployment path. |
| Git | Any recent version | Clone and update the repository. |

## Installation Requirements and Commands

### Option A: Docker Compose (recommended)

```powershell
git clone https://github.com/Njbalamani/INICIDENT-COMMAND.git
cd INICIDENT-COMMAND\Incident-Command
Copy-Item .env.example .env
docker compose up -d --build
docker compose ps
```

Services:

| Service | URL or purpose |
| --- | --- |
| Application | `http://localhost:8080` |
| Frontend health | `http://localhost:8080/healthz` |
| Backend health | `http://localhost:8000/healthz` |
| Swagger UI | `http://localhost:8000/api/docs/` |
| OpenAPI schema | `http://localhost:8000/api/schema/` |

Stop the stack:

```powershell
docker compose down
```

Use `docker compose down -v` only when you intentionally want to delete named volumes and their data.

### Option B: Manual local setup

Create the Python environment and install backend requirements:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r backend\requirements.txt
```

On macOS or Linux:

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -r backend/requirements.txt
```

Prepare the environment and database:

```powershell
Copy-Item .env.example .env
$env:DJANGO_SETTINGS_MODULE='config.settings.test'
python backend\manage.py check --settings=config.settings.test
python backend\manage.py migrate
python backend\manage.py bootstrap
python backend\manage.py smoke_api
```

Run the backend:

```powershell
Push-Location backend
& ..\.venv\Scripts\daphne.exe -b 0.0.0.0 -p 8000 config.asgi:application
Pop-Location
```

Install and run the frontend:

```powershell
Push-Location frontend
npm ci
npm run dev
Pop-Location
```

The Vite dev server runs on `http://localhost:5173` and proxies `/api`, `/healthz`, and `/ws` to `http://localhost:8000` unless `VITE_API_PROXY_TARGET` is changed in `frontend/.env`.

## Environment Configuration

Copy `.env.example` to `.env` and replace every `CHANGE_ME` value.

| Variable | Purpose |
| --- | --- |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_HOST`, `POSTGRES_PORT` | PostgreSQL connection for Compose and backend. |
| `DJANGO_SECRET_KEY` | Django signing secret. Generate a fresh value for deployment. |
| `DJANGO_DEBUG`, `DJANGO_ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS` | Runtime security and browser access. |
| `REDIS_URL`, `CELERY_BROKER_URL`, `CELERY_RESULT_BACKEND`, `CHANNEL_LAYER` | Redis, Celery, and WebSocket channels. |
| `BOOTSTRAP_ON_START` | Enables demonstration seed data. Set to `false` in production. |
| `BOOTSTRAP_ORGANIZATION`, `BOOTSTRAP_ORGANIZATION_SLUG`, `BOOTSTRAP_ADMIN_*` | Demonstration organization and administrator details. |
| `EMAIL_*`, `DEFAULT_FROM_EMAIL` | Email delivery configuration. |
| `MAX_UPLOAD_SIZE_MB` | Evidence upload limit. |
| `PRIVATE_MEDIA_ROOT` | Private evidence storage path. |

Generate a secret key:

```powershell
& .\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_urlsafe(50))"
```

## Verification

From the `Incident-Command` directory:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\verify.ps1
```

The script performs:

1. Django system check.
2. Migration drift detection.
3. Automated backend tests with SQLite test settings.
4. Frontend TypeScript typecheck.
5. Frontend production build.

If PowerShell script execution is blocked, the `-ExecutionPolicy Bypass` form above is required.

## API and Documentation

- [API reference](docs/api.md)
- [Database schema](docs/database-schema.md)
- [Architecture](docs/architecture.md)
- [Installation](docs/installation.md)
- [Deployment](docs/deployment.md)
- [User guide](docs/user-guide.md)
- [Security](docs/security.md)

Interactive API docs are available at `/api/docs/` and the OpenAPI schema at `/api/schema/`.

## Deployment

Recommended production sequence:

1. Clone the repository into the deployment host.
2. Create `.env` from `.env.example`.
3. Generate a new `DJANGO_SECRET_KEY`.
4. Replace all database, admin, and email placeholders.
5. Set `DJANGO_DEBUG=false`.
6. Set `BOOTSTRAP_ON_START=false`.
7. Update `DJANGO_ALLOWED_HOSTS` and `CORS_ALLOWED_ORIGINS`.
8. Run `docker compose up -d --build`.
9. Confirm `docker compose ps` shows all services healthy.
10. Verify `/healthz`, `/api/docs/`, and the SPA login page.

```powershell
docker compose logs -f backend
docker compose logs -f celery-worker
docker compose restart backend
```

Persistent Compose volumes cover PostgreSQL data, private media, and static files. Do not delete them during routine redeploys.

## Security and Data Boundaries

- JWT access tokens and organization slugs scope every request.
- Roles are enforced by the backend; the UI reflects permissions but does not grant them.
- Evidence lives in private media and is served only through authenticated download endpoints.
- Audit logs record create, update, delete, send, approve, complete, and publish actions.
- Analytics report persisted records only; labeled demonstration data must not be treated as operational metrics.
- Continuity, recovery, and exercise features are planning tools. Real failover or infrastructure repair requires a separately authorized integration with its own credentials and audit trail.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Compose cannot find `.env` | Copy `.env.example` to `.env` in the application directory. |
| Backend health stays unhealthy | Run `docker compose logs backend`. |
| WebSocket fails | Confirm `CHANNEL_LAYER=redis`, Redis health, CORS origins, and nginx `/ws/` proxying. |
| Uploads fail | Confirm `MAX_UPLOAD_SIZE_MB` and private media volume permissions. |
| Tests fail locally | Ensure `DJANGO_SETTINGS_MODULE=config.settings.test` is selected. |
| PowerShell blocks scripts | Use `powershell -NoProfile -ExecutionPolicy Bypass -File .\verify.ps1`. |

## Roadmap

- CSV export for incidents, recovery tasks, and continuity plans.
- Departments and categories administration screens.
- Deep links for incident, evidence, and audit records.
- Expanded test coverage for configuration screens and reporting exports.

## Contributing

1. Fork the repository.
2. Create a feature branch.
3. Make focused changes with tests.
4. Run `powershell -NoProfile -ExecutionPolicy Bypass -File .\verify.ps1`.
5. Commit with a concise message.
6. Open a pull request describing the change and verification results.

## License

MIT. See [LICENSE](LICENSE).

Copyright (c) 2026 n j bala manikantan

## Author

n j bala manikantan
