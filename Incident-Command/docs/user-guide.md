# INCIDENTCOMMAND User Guide

## Sign in and profile

Sign in with an organization account. JWT access tokens are obtained through `/api/auth/token/` and refreshed through `/api/auth/token/refresh/`. Use **Me** to review or update your profile and **Settings** to change your password after confirming the current one. **Users** lists accounts available to your role and allows authorized roles to add, edit, deactivate, or delete users.

If bootstrap is enabled, the initial administrator comes from `BOOTSTRAP_ADMIN_*` environment variables. Demo seed data is labeled as demonstration data and is not operational incident history.

## Roles

| Role | Typical responsibility |
| --- | --- |
| Super Administrator | Platform-wide configuration, users, organizations, and oversight. |
| Incident Commander | Owns the incident response and coordinates decisions. |
| Incident Manager | Manages incident progress, assignments, and communications. |
| Response Team Member | Works assigned tasks, adds evidence, and updates status. |
| Business Continuity Manager | Maintains business functions, BIAs, continuity plans, and recovery plans. |
| Department Manager | Oversees department incidents, functions, and plans. |
| Auditor | Reads incidents, reviews, and audit logs for assurance. |

## Incident severity and categories

Severity values are `critical`, `high`, `medium`, and `low`.

Categories are IT Infrastructure, Cybersecurity, Network Outage, Hardware Failure, Software Failure, Operational Disruption, Natural Disaster, and Business Process Failure.

## Incident lifecycle

1. **Report** an incident with title, description, severity, category, and optional department.
2. **Acknowledge** the incident to record response start data used for MTTA.
3. **Assign** responders with a valid assignment role, then create response tasks and checklist items.
4. **Add evidence**, timeline notes, and team comments as the incident develops.
5. **Escalate** when additional authority or teams are needed.
6. Record **communications** from reusable templates and review **notifications**.
7. **Resolve** the incident to record resolution data used for MTTR.
8. **Close** the incident after response work is complete.
9. Complete a **post-incident review** and track **corrective actions**.

The incident list and incident detail views update live through `/ws/incidents/` and `/ws/incidents/{id}/` when connected with a valid token and organization identifier.

## Working with incidents

- Use the incident list to filter and prioritize active work by status, severity, category, department, and owner.
- Use the incident detail timeline to understand what happened and when.
- Keep response tasks and checklists current so progress is auditable; checklist item completion is saved to the backend.
- Upload evidence only when it is appropriate for the incident record; it is stored in private media and must be opened through the authenticated **Download** action.
- Use the **Team discussion** thread for working comments that should stay with the incident record.
- Use escalations to document why and when responsibility changed.
- Mark notifications as read with the mark-all-read action once they have been reviewed.

## Business continuity workflow

1. Define **business functions** with criticality, owner, RTO/RPO targets, and dependency links.
2. Complete **business impact analyses** with impact level, financial and operational impact, assumptions, and RTO/RPO values.
3. Maintain versioned **continuity plans** for covered functions, then use **Approve** when the plan is ready.
4. Create **recovery plans** and **recovery tasks**; set task status directly or use **Complete** to record 100% progress.
5. Schedule **recovery exercises** and use **Complete** to store results and update the plan's last tested date.
6. Create and publish **after-action reports** so findings and recommendations remain with the recovery record.

Recovery features support planning, tracking, and exercise reporting. They do not start, stop, or repair real systems. Real infrastructure recovery requires a separately authorized integration.

## Communications and notifications

1. Open **Communications** to review announcements and notifications.
2. Create reusable templates for incident open, status update, and resolution messages.
3. Use a template to populate a new communication, then choose a channel and audience. Link an incident when using department or incident team audiences.
4. Send the communication and confirm the delivered recipient count.
5. Open **Settings** to control in-app and email delivery globally and by notification category, update organization timezone and contact email, and change your password.

Muted categories suppress both in-app and email notifications. Individual notification preferences are per user and do not change what other team members receive.

## Analytics

The analytics screens show real database-backed values only:

- Total, active, critical, and resolved incidents
- MTTA and MTTR
- Incident trends
- Department-wise incidents
- Recovery performance

Do not interpret labeled demonstration data as operational performance.

## Audit and assurance

Auditors can open **Audit Trail** to filter activity by action, entity type, or search term, and export the filtered trail as CSV. Audit history should be used with incident timelines, evidence metadata, post-incident reviews, and corrective actions to understand accountability and follow-up.

## Helpful endpoints

- Health: `/healthz`
- Swagger UI: `/api/docs/`
- OpenAPI schema: `/api/schema/`
