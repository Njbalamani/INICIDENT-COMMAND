# INCIDENTCOMMAND Architecture

INCIDENTCOMMAND is a containerized web application with a React frontend, a Django REST Framework and Channels backend, PostgreSQL for durable records, Redis for Celery and channel layers, and nginx for frontend delivery and reverse proxying.

## Runtime components

| Component | Technology | Responsibility |
| --- | --- | --- |
| Frontend | React, TypeScript, Vite, nginx | Application UI, API proxy, WebSocket proxy, static delivery. |
| Backend | Django 6, DRF, Simple JWT, Daphne | REST API, ASGI WebSockets, business rules, RBAC, audit events, analytics. |
| Database | PostgreSQL 16 | System of record for incidents, continuity, recovery, notifications, reviews, and audit logs. |
| Broker/results | Redis 7 | Celery broker and result backend. |
| Channel layer | Redis or in-memory | WebSocket fan-out. Use Redis for multi-worker and container deployments. |
| Celery worker | Celery 5 | Asynchronous background work. |
| Celery beat | Celery 5 | Scheduled periodic work; run a single instance. |

## Deployment flow

```mermaid
flowchart LR
    User["User browser"] --> Nginx["nginx frontend :8080"]
    Nginx -->|"/api/* and /healthz"| Daphne["Daphne ASGI :8000"]
    Nginx <-->|"/ws/* WebSocket"| Daphne
    Daphne --> Django["Django REST API"]
    Django --> Postgres[("PostgreSQL 16")]
    Django --> Redis[("Redis 7")]
    Beat["Celery beat"] --> Redis
    Redis --> Worker["Celery worker"]
    Worker --> Django
    Django --> Audit["Audit log in PostgreSQL"]
    Django --> Metrics["Database-backed analytics"]
```

## Compose topology

```mermaid
flowchart TB
    subgraph Compose["docker compose stack"]
        FE["frontend nginx :8080"]
        BE["backend Daphne :8000"]
        CW["celery-worker"]
        CB["celery-beat"]
        DB[("db postgres:16-alpine")]
        RD[("redis redis:7-alpine")]
        PV[("volume: private_media")]
        SV[("volume: static_data")]
        DV[("volume: postgres_data")]
        FE --> BE
        BE --> DB
        BE --> RD
        CW --> DB
        CW --> RD
        CB --> RD
        BE --- PV
        BE --- SV
        BE --- DV
        DB --- DV
    end
```

## Request and WebSocket flow

```mermaid
sequenceDiagram
    participant Client as React client
    participant Nginx as nginx
    participant API as Daphne/Django
    participant DB as PostgreSQL
    participant Redis as Redis
    participant Worker as Celery worker

    Client->>Nginx: REST request with Bearer token
    Nginx->>API: Proxy /api/
    API->>API: Authenticate and enforce role and organization scope
    API->>DB: Read or write tenant-scoped records
    API-->>Client: JSON response

    Client->>Nginx: WebSocket with token and organization query params
    Nginx->>API: Upgrade /ws/
    API->>Redis: Register channel and group with CHANNEL_LAYER
    API-->>Client: Connection accepted

    API->>DB: Incident state change
    API->>Redis: Publish event to organization and incident groups
    Redis-->>API: Fan-out event
    API-->>Client: Live update

    API->>Redis: Enqueue background task
    Redis-->>Worker: Deliver task
    Worker->>DB: Update task state
```

## Incident lifecycle

1. An incident is reported with severity and category.
2. The incident is acknowledged, establishing MTTA data.
3. The incident is assigned and worked through response tasks, checklists, evidence, communications, and escalations.
4. The incident is resolved, establishing MTTR data.
5. The incident is closed.
6. A post-incident review and corrective actions capture follow-up work.
7. Significant actions are written to the audit log.

All analytics are calculated from these persisted records. There are no synthetic or estimated metrics.

## Continuity and recovery boundary

Business functions, BIAs, continuity plans, recovery plans, recovery tasks, and recovery exercises support planning, tracking, and exercise reporting. INCIDENTCOMMAND does not start, stop, or repair real infrastructure through these features. Real recovery execution requires a separately authorized integration with its own controls and audit trail.

## Health and observability

- `/healthz` is used by Compose health checks and can be used by external load balancers.
- `/api/schema/` and `/api/docs/` describe and exercise the REST API.
- Audit logs record significant user and administrative actions.
- Demo seed data is clearly labeled as demonstration data and must not be interpreted as production telemetry.

## Local environment note

The authoring environment has no PostgreSQL or Docker installation. Docker deployment is documented and supplied in Compose form but was not executed here. Automated local tests use `config.settings.test` with SQLite test settings rather than PostgreSQL.
