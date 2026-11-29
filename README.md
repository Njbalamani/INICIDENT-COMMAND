# INCIDENTCOMMAND

Enterprise incident response, business continuity, and disaster recovery workspace.

> Repository: [Njbalamani/INICIDENT-COMMAND](https://github.com/Njbalamani/INICIDENT-COMMAND)  
> Deployable application: [`Incident-Command/`](Incident-Command/README.md)  
> Author: n j bala manikantan

## Table of Contents

- [Overview](#overview)
- [Highlights](#highlights)
- [Architecture](#architecture)
- [Core Workflows](#core-workflows)
- [Application Source](#application-source)
- [Quick Start](#quick-start)
- [Documentation](#documentation)
- [Deployment](#deployment)
- [License](#license)
- [Author](#author)

## Overview

INCIDENTCOMMAND is an organization-scoped platform for reporting incidents, coordinating response, preserving evidence, maintaining business continuity plans, tracking recovery readiness, publishing communications, and reviewing outcomes. Every record is tenant-scoped, role-protected, and auditable.

This repository contains a professional landing README at the root and the complete deployable application inside the [`Incident-Command`](Incident-Command/README.md) directory.

## Highlights

- Incident lifecycle with timeline, severity, status transitions, and closure approval.
- Response coordination with assignments, tasks, persisted checklists, escalations, comments, and private evidence downloads.
- Business continuity with functions, dependencies, BIAs, RTO/RPO targets, versioned plans, and plan approval.
- Recovery management with plans, tasks, exercises, completion actions, and after-action reports.
- Communications with reusable templates, targeted audiences, notification preferences, and read tracking.
- Post-incident reviews, corrective actions, analytics, WebSocket collaboration, and CSV audit export.
- Docker Compose deployment plus a Windows verification script for backend and frontend checks.

## Architecture

```mermaid
flowchart LR
    Browser["React SPA"] --> Nginx["nginx :8080"]
    Nginx -->|"/api and /ws"| Daphne["Django ASGI :8000"]
    Daphne --> ORM["Django ORM"]
    ORM --> DB[("PostgreSQL 16")]
    Daphne --> Redis[("Redis 7")]
    Redis --> Worker["Celery worker and beat"]
    Worker --> DB
    Daphne --> Media["Private media volume"]
```

```mermaid
flowchart TD
    Auth["JWT + organization slug"] --> API["Organization-scoped REST API"]
    API --> RBAC["Role-based permissions"]
    RBAC --> Incidents["Incidents and response"]
    RBAC --> Continuity["Continuity and recovery"]
    RBAC --> Comms["Communications and notifications"]
    RBAC --> Assurance["Reviews, audit, analytics"]
    Incidents --> Audit["Audit trail"]
    Continuity --> Audit
    Comms --> Audit
    Assurance --> Audit
```

## Core Workflows

### Incident response

```mermaid
flowchart TD
    A["Report incident"] --> B["Acknowledge and triage"]
    B --> C["Assign responders"]
    C --> D["Coordinate tasks, evidence, comments"]
    D --> E{"Escalate?"}
    E -->|Yes| F["Record escalation"]
    F --> D
    E -->|No| G["Resolve incident"]
    G --> H["Close with approval"]
    H --> I["Post-incident review"]
    I --> J["Track corrective actions"]
```

### Continuity and recovery

```mermaid
flowchart TD
    A["Business function"] --> B["Business impact analysis"]
    B --> C["Versioned continuity plan"]
    C --> D["Approve plan"]
    D --> E["Recovery plan"]
    E --> F["Recovery tasks"]
    F --> G["Recovery exercise"]
    G --> H["Complete exercise"]
    H --> I["After-action report"]
    I --> J["Publish findings"]
```

## Application Source

Open [`Incident-Command/README.md`](Incident-Command/README.md) for the complete installation guide, environment contract, verification commands, API reference links, troubleshooting notes, and deployment instructions.

Inside that directory:

- `backend/` — Django REST Framework, Channels, Celery, models, migrations, and tests.
- `frontend/` — React/TypeScript SPA built with Vite and served by nginx.
- `docs/` — API, schema, architecture, installation, deployment, user, and security documentation.
- `verify.ps1` — full local verification script.
- `docker-compose.yml` — PostgreSQL, Redis, backend, Celery, and frontend stack.

## Quick Start

From the `Incident-Command` directory:

```powershell
Copy-Item .env.example .env
docker compose up -d --build
docker compose ps
```

Default local endpoints:

| Service | URL |
| --- | --- |
| Application | `http://localhost:8080` |
| Backend health | `http://localhost:8000/healthz` |
| Swagger UI | `http://localhost:8000/api/docs/` |
| OpenAPI schema | `http://localhost:8000/api/schema/` |

Replace every `CHANGE_ME` placeholder and set `BOOTSTRAP_ON_START=false` before non-demonstration use.

## Documentation

- [Full project README](Incident-Command/README.md)
- [API reference](Incident-Command/docs/api.md)
- [Database schema](Incident-Command/docs/database-schema.md)
- [Architecture](Incident-Command/docs/architecture.md)
- [Installation](Incident-Command/docs/installation.md)
- [Deployment](Incident-Command/docs/deployment.md)
- [User guide](Incident-Command/docs/user-guide.md)
- [Security](Incident-Command/docs/security.md)

## Deployment

```mermaid
flowchart LR
    A["Push to GitHub"] --> B["Clone repository"]
    B --> C["Create .env"]
    C --> D["docker compose up -d --build"]
    D --> E["Apply migrations automatically"]
    E --> F["Serve SPA on :8080"]
    E --> G["Serve API on :8000"]
    F --> H["Verify health and docs"]
    G --> H
```

Production checklist:

1. Generate a new `DJANGO_SECRET_KEY`.
2. Replace database, admin, and email placeholders.
3. Set `DJANGO_DEBUG=false` and update allowed hosts and CORS origins.
4. Disable bootstrap data with `BOOTSTRAP_ON_START=false`.
5. Mount persistent media, database, and static volumes.
6. Run `docker compose ps` and confirm health endpoints.
7. Export the audit trail and review role assignments.

## License

MIT. See [`LICENSE`](LICENSE).

## Author

n j bala manikantan
