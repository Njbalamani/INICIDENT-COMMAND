# INCIDENTCOMMAND API

Base URL for the backend container: `http://localhost:8000`. When accessed through the frontend nginx proxy, API paths are available under `http://localhost:8080/api/`.

Interactive Swagger UI: `/api/docs/`
OpenAPI schema: `/api/schema/`
Health check: `/healthz`

The OpenAPI schema is the authoritative source for request bodies, filters, pagination, and exact status codes.

## Authentication

Obtain a JWT access/refresh pair, then send `Authorization: Bearer <access_token>` on protected requests.

| Endpoint | Methods | Purpose |
| --- | --- | --- |
| `/api/auth/token/` | POST | Obtain JWT access and refresh tokens. |
| `/api/auth/token/refresh/` | POST | Refresh an access token. |
| `/api/auth/register/` | POST | Register a user within the configured organization context. |
| `/api/auth/me/` | GET, PATCH | Read or update the current user profile. |
| `/api/auth/me/change-password/` | POST | Change the current user's password after validating the current password. |
| `/api/auth/users/` | GET, POST | List users visible to the caller or create an organization user. |
| `/api/auth/users/{id}/` | GET, PATCH, DELETE | Read, update, deactivate, or delete a user. |

Roles are Super Administrator, Incident Commander, Incident Manager, Response Team Member, Business Continuity Manager, Department Manager, and Auditor. Role permissions are enforced by the backend; the UI only reflects them.

## Organizations and departments

| Endpoint | Methods | Purpose |
| --- | --- | --- |
| `/api/organizations/current/` | GET, PATCH | Read or update the caller's current organization, including timezone and contact email. |
| `/api/roles/` | GET | Read the valid role values and labels used by user management. |
| `/api/departments/` | GET, POST | List or create departments. |
| `/api/departments/{id}/` | GET, PATCH, DELETE | Read, update, or delete a department. |

## Incidents and response

| Endpoint | Methods | Purpose |
| --- | --- | --- |
| `/api/incidents/` | GET, POST | List or report incidents. |
| `/api/incidents/{id}/` | GET, PATCH, DELETE | Read, update, or delete an incident. |
| `/api/incidents/{id}/acknowledge/` | POST | Record acknowledgment and MTTA start data. |
| `/api/incidents/{id}/assign/` | POST | Assign the incident to a user or team. |
| `/api/incidents/{id}/escalate/` | POST | Escalate the incident. |
| `/api/incidents/{id}/resolve/` | POST | Mark the incident resolved and record MTTR end data. |
| `/api/incidents/{id}/close/` | POST | Close the incident. |
| `/api/categories/` | GET, POST | List or create incident categories. |
| `/api/categories/{id}/` | GET, PATCH, DELETE | Read, update, or delete a category. |

Severity is `critical`, `high`, `medium`, or `low`. Categories are IT Infrastructure, Cybersecurity, Network Outage, Hardware Failure, Software Failure, Operational Disruption, Natural Disaster, and Business Process Failure.

### Incident detail resources

| Endpoint | Methods | Purpose |
| --- | --- | --- |
| `/api/incident-options/` | GET | Read severity, status, priority, assignment role, and category choice values. |
| `/api/incident-timeline/?incident={id}` | GET, POST | List or add ordered incident timeline events. |
| `/api/incident-comments/?incident={id}` | GET, POST | List or add team discussion comments. |
| `/api/incident-evidence/?incident={id}` | GET, POST | List or upload evidence with metadata. |
| `/api/incident-evidence/{id}/` | GET, PATCH, DELETE | Read, update, or remove an evidence record. |
| `/api/incident-evidence/{id}/download/` | GET | Stream the private evidence file with authentication and organization scoping. |
| `/api/incident-assignments/?incident={id}` | GET, POST | List or create response assignments. |
| `/api/response-tasks/?incident={id}` | GET, POST | List or create response tasks. |
| `/api/response-checklists/?incident={id}` | GET, POST | List or create checklists with persisted `items` (`text`/`done`). |
| `/api/escalations/?incident={id}` | GET | List recorded escalations. |

Evidence is stored in the private media volume and is not exposed as a public file URL. Upload size is bounded by `MAX_UPLOAD_SIZE_MB`; downloads require a valid JWT and matching organization.

## Business continuity

| Endpoint | Methods | Purpose |
| --- | --- | --- |
| `/api/business-functions/` | GET, POST | List or create business functions with `criticality`, `owner`, `rto_hours`, `rpo_hours`, and `dependencies`. |
| `/api/business-functions/{id}/` | GET, PATCH, DELETE | Read, update, or delete a business function. |
| `/api/business-impact-analyses/` | GET, POST | List or create BIAs with `business_function`, `impact_level`, `financial_impact`, `operational_impact`, `assumptions`, `rto_hours`, and `rpo_hours`. |
| `/api/business-impact-analyses/{id}/` | GET, PATCH, DELETE | Read, update, or delete a BIA. |
| `/api/continuity-plans/` | GET, POST | List or create continuity plans with `business_function`, `title`, `version`, `status`, `strategy`, `objectives`, and `review_date`. |
| `/api/continuity-plans/{id}/` | GET, PATCH, DELETE | Read, update, or delete a continuity plan. |
| `/api/continuity-plans/{id}/approve/` | POST | Approve a plan and record `approved_by` and `approved_at`; restricted to continuity managers and commanders. |

## Recovery planning and tracking

| Endpoint | Methods | Purpose |
| --- | --- | --- |
| `/api/recovery-plans/` | GET, POST | List or create recovery plans with `title`, `description`, `status`, `owner`, and optional `continuity_plan`. |
| `/api/recovery-plans/{id}/` | GET, PATCH, DELETE | Read, update, or delete a recovery plan. |
| `/api/recovery-tasks/` | GET, POST | List or create recovery tasks with `recovery_plan`, `title`, `priority`, `status`, `progress`, `notes`, and optional assignment. |
| `/api/recovery-tasks/{id}/` | GET, PATCH, DELETE | Read, update, or delete a recovery task. |
| `/api/recovery-tasks/{id}/complete/` | POST | Mark a task completed with 100% progress and a completion timestamp. |
| `/api/recovery-exercises/` | GET, POST | List or create recovery exercises with `recovery_plan`, `title`, `scheduled_at`, `status`, `results`, and `report`. |
| `/api/recovery-exercises/{id}/` | GET, PATCH, DELETE | Read, update, or delete a recovery exercise. |
| `/api/recovery-exercises/{id}/complete/` | POST | Complete an exercise, store results/report, and update the recovery plan's `last_tested_at`. |
| `/api/recovery-reports/` | GET, POST | List or create after-action reports with `recovery_plan`, optional `exercise`, `title`, `summary`, `findings`, and `recommendations`. |
| `/api/recovery-reports/{id}/` | GET, PATCH, DELETE | Read, update, or delete an after-action report. |
| `/api/recovery-reports/{id}/publish/` | POST | Publish a report by setting `published_at`. |

These endpoints plan and track continuity work only. They do not trigger real infrastructure recovery actions. Real recovery actions require a separately authorized integration.

## Communications and notifications

| Endpoint | Methods | Purpose |
| --- | --- | --- |
| `/api/communications/` | GET, POST | List or record communications with `subject`, `body`, `channel`, and `audience`. |
| `/api/communications/{id}/` | GET, PATCH, DELETE | Read, update, or delete a communication. |
| `/api/communications/{id}/send/` | POST | Deliver a communication to recipients and return the recipient count. |
| `/api/communication-templates/` | GET, POST | List or create reusable message templates. |
| `/api/communication-templates/{id}/` | GET, PATCH, DELETE | Read, update, or delete a template. |
| `/api/notification-preferences/` | GET, PATCH | Read or update the current user's channel and category preferences. |
| `/api/notifications/` | GET | List visible notifications for the current user. |
| `/api/notifications/{id}/` | GET, PATCH | Read or update a notification, including read state. |
| `/api/notifications/mark-all-read/` | POST | Mark all visible notifications for the current user as read. |

Channels are `in_app` and `email`. Audiences are `all`, `response_team`, `department`, and `incident_team`; `department` and `incident_team` require a linked incident. Notification categories are `incident`, `task`, `escalation`, `continuity`, `recovery`, and `system`.

## Post-incident review

| Endpoint | Methods | Purpose |
| --- | --- | --- |
| `/api/post-incident-reviews/` | GET, POST | List or create post-incident reviews. |
| `/api/post-incident-reviews/{id}/` | GET, PATCH, DELETE | Read, update, or delete a review. |
| `/api/corrective-actions/` | GET, POST | List or create corrective actions. |
| `/api/corrective-actions/{id}/` | GET, PATCH, DELETE | Read, update, or delete a corrective action. |

## Audit and analytics

| Endpoint | Methods | Purpose |
| --- | --- | --- |
| `/api/audit-logs/` | GET | Read organization-scoped audit events. Filter by `action`, `entity_type`, `user`, `search`, and `ordering`. |
| `/api/audit-logs/export/` | GET | Export the current filtered audit trail as CSV. |
| `/api/analytics/summary/` | GET | Real database-backed totals and MTTA/MTTR. |
| `/api/analytics/trends/` | GET | Incident trends derived from stored records. |
| `/api/analytics/departments/` | GET | Department-wise incident counts derived from stored records. |
| `/api/analytics/recovery/` | GET | Recovery performance derived from stored recovery plans, tasks, and exercises. |

Analytics report only real persisted data. Demo seed data, when present, is labeled as demonstration data and must not be treated as operational metrics.

## WebSockets

| Endpoint | Purpose |
| --- | --- |
| `/ws/incidents/` | Organization-scoped incident list updates. |
| `/ws/incidents/{id}/` | Live updates for one incident, including timeline and state changes. |

Connect with the JWT and organization identifier as query parameters, for example:

`/ws/incidents/?token=<access_token>&organization=<organization_slug>`

`/ws/incidents/123/?token=<access_token>&organization=<organization_slug>`

Use `wss://` in production. Query-string tokens can appear in proxy and browser history artifacts, so they should be short-lived and TLS-protected. The backend enforces both authentication and organization scope on the socket connection.
