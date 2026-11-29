# INCIDENTCOMMAND Database Schema

The backend owns the canonical schema through Django models and migrations. This document describes the logical data model; exact table names, field names, constraints, and indexes are defined by the migration files under `backend/`.

All operational records are organization-scoped. Access control is enforced in the API and should also be reflected in queryset scoping.

## Core entities

| Entity | Key fields | Relationships |
| --- | --- | --- |
| Organization | id, name, slug, timezone, contact_email, created_at | Root tenant for users, departments, categories, and plans. |
| User | id, username, email, role, is_active | Belongs to an organization; may be commander, manager, owner, or actor. |
| Department | id, name, organization_id, manager_id | Belongs to an organization and may own incidents and business functions. |
| Category | id, name, description, organization_id | Classifies incidents. |
| Incident | id, title, description, severity, status, category_id, department_id, commander_id, recognized_at, acknowledged_at, resolved_at, closed_at | Belongs to an organization, category, and optional department. |
| IncidentAssignment | id, incident_id, user_id, assigned_at, status | Assigns a user or team to an incident. |
| ResponseTask | id, incident_id, owner_id, title, status, due_at | Tracks incident response work. |
| ResponseChecklist | id, incident_id, title, items, is_done, completed_by_id, completed_at | Tracks repeatable response steps as persisted `{text, done}` JSON items. |
| TimelineEvent | id, incident_id, actor_id, event_type, message, occurred_at | Ordered incident history. |
| Evidence | id, incident_id, uploaded_by_id, file, mime_type, size_bytes, created_at | Private evidence metadata and stored file reference. |
| Escalation | id, incident_id, from_user_id, to_user_id, reason, created_at | Records escalation history. |
| IncidentComment | id, incident_id, author_id, body, edited_at, created_at | Team discussion attached to an incident. |

## Business continuity and recovery entities

| Entity | Key fields | Relationships |
| --- | --- | --- |
| BusinessFunction | id, organization_id, name, code, description, criticality, owner_id, rto_hours, rpo_hours | Describes a business capability and its dependencies. |
| BusinessImpactAnalysis | id, business_function_id, impact_level, financial_impact, operational_impact, assumptions, rto_hours, rpo_hours, reviewed_at | Assesses impact for a business function. |
| ContinuityPlan | id, organization_id, business_function_id, title, version, status, strategy, objectives, review_date, approved_by_id, approved_at | Versioned continuity strategy with approval metadata. |
| RecoveryPlan | id, continuity_plan_id, title, description, status, owner_id, last_tested_at | Planned recovery approach linked to continuity planning. |
| RecoveryTask | id, recovery_plan_id, assigned_to_id, title, description, priority, status, progress, due_at, started_at, completed_at, notes | Tracks recovery preparation and execution work. |
| RecoveryExercise | id, recovery_plan_id, title, scheduled_at, conducted_at, status, results, report | Records tests and outcomes. |
| RecoveryReport | id, recovery_plan_id, exercise_id, title, summary, findings, recommendations, prepared_by_id, published_at | After-action report with findings and publication state. |

Recovery records are planning and tracking artifacts. No table or API action performs real infrastructure recovery without a separately authorized integration.

## Communication, review, and audit entities

| Entity | Key fields | Relationships |
| --- | --- | --- |
| CommunicationTemplate | id, organization_id, name, subject, body, channel, audience, is_active | Reusable message copy, unique by organization and name. |
| Communication | id, incident_id, created_by_id, channel, audience, subject, body, status, sent_at | Announcement or incident communication and delivery state. |
| Notification | id, user_id, incident_id, title, body, category, severity, is_read, read_at, visible, email_sent, sent_at | In-app notification for a user with delivery and visibility state. |
| NotificationPreference | id, user_id, in_app_enabled, email_enabled, incident, task, escalation, continuity, recovery, system | Per-user channel and category delivery preferences. |
| PostIncidentReview | id, incident_id, summary, lessons_learned, created_at | Review for a closed or resolving incident. |
| CorrectiveAction | id, post_incident_review_id, title, owner_id, due_at, status | Follow-up work from a review. |
| AuditLog | id, organization_id, actor_id, action, target_type, target_id, metadata, created_at | Immutable-style record of significant actions. |

## Derived metrics

No metric table is required. Analytics are computed from persisted timestamps and relationships:

- Total incidents: count of incident records.
- Active incidents: incidents in non-closed states.
- Critical incidents: incidents with severity `critical`.
- Resolved incidents: incidents with a resolution timestamp.
- MTTA: elapsed time from incident recognition to acknowledgment.
- MTTR: elapsed time from incident recognition to resolution.
- Trends: incident counts grouped by time bucket.
- Department-wise incidents: incident counts grouped by department.
- Recovery performance: recovery task and exercise outcomes grouped by plan or period.

Demo seed data is labeled as demonstration data in the UI and exports where applicable. Production analytics must exclude or clearly identify it.

## Storage and indexing guidance

- Evidence files belong in the private media volume configured by `PRIVATE_MEDIA_ROOT`, and downloads require authenticated, organization-scoped API access.
- Static assets belong in the static volume populated by `collectstatic`.
- Index organization, incident, department, severity, status, and timestamp columns used by list filters and analytics.
- Preserve audit log entries for retention and investigations rather than editing or deleting them.

## Entity relationships

```mermaid
erDiagram
    ORGANIZATION ||--o{ USER : has
    ORGANIZATION ||--o{ DEPARTMENT : has
    ORGANIZATION ||--o{ CATEGORY : has
    ORGANIZATION ||--o{ INCIDENT : has
    DEPARTMENT ||--o{ INCIDENT : owns
    CATEGORY ||--o{ INCIDENT : classifies
    INCIDENT ||--o{ INCIDENT_ASSIGNMENT : has
    INCIDENT ||--o{ RESPONSE_TASK : has
    INCIDENT ||--o{ RESPONSE_CHECKLIST : has
    INCIDENT ||--o{ TIMELINE_EVENT : records
    INCIDENT ||--o{ EVIDENCE : stores
    INCIDENT ||--o{ ESCALATION : tracks
    INCIDENT ||--o{ INCIDENT_COMMENT : discusses
    INCIDENT ||--o{ COMMUNICATION : includes
    INCIDENT ||--o{ NOTIFICATION : generates
    INCIDENT ||--o{ POST_INCIDENT_REVIEW : reviewed_by
    POST_INCIDENT_REVIEW ||--o{ CORRECTIVE_ACTION : creates
    ORGANIZATION ||--o{ BUSINESS_FUNCTION : has
    DEPARTMENT ||--o{ BUSINESS_FUNCTION : owns
    BUSINESS_FUNCTION ||--o{ BUSINESS_IMPACT_ANALYSIS : assessed_by
    BUSINESS_FUNCTION ||--o{ CONTINUITY_PLAN : covered_by
    CONTINUITY_PLAN ||--o{ RECOVERY_PLAN : contains
    RECOVERY_PLAN ||--o{ RECOVERY_TASK : tracks
    RECOVERY_PLAN ||--o{ RECOVERY_EXERCISE : tested_by
    ORGANIZATION ||--o{ COMMUNICATION_TEMPLATE : provides
    USER ||--o| NOTIFICATION_PREFERENCE : configures
    ORGANIZATION ||--o{ AUDIT_LOG : records
```
