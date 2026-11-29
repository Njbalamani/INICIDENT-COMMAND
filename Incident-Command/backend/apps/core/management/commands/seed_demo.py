from datetime import timedelta
from django.conf import settings
from django.core.files.base import ContentFile
from django.core.management.base import BaseCommand
from django.utils import timezone
from apps.core.models import Department, Organization, User, ROLE_AUDITOR, ROLE_BUSINESS_CONTINUITY_MANAGER, ROLE_DEPARTMENT_MANAGER, ROLE_INCIDENT_COMMANDER, ROLE_INCIDENT_MANAGER, ROLE_RESPONSE_TEAM_MEMBER
from apps.incidents.models import CATEGORY_DEFAULTS, Incident, IncidentAssignment, IncidentCategory, IncidentEvidence, IncidentTimeline, ResponseChecklist, ResponseTask, Escalation
from apps.continuity.models import BusinessFunction, BusinessImpactAnalysis, ContinuityPlan
from apps.recovery.models import RecoveryPlan, RecoveryTask, RecoveryExercise, RecoveryReport
from apps.communications.models import Communication, Notification
from apps.reviews.models import PostIncidentReview, CorrectiveAction

class Command(BaseCommand):
    help = "Seed clearly labeled demonstration records into an existing organization"

    def add_arguments(self, parser):
        parser.add_argument("--slug", default=settings.BOOTSTRAP_ORGANIZATION_SLUG)
        parser.add_argument("--admin-username", default=settings.BOOTSTRAP_ADMIN_USERNAME)

    def handle(self, *args, **options):
        organization = Organization.objects.filter(slug=options["slug"]).first()
        if not organization:
            self.stderr.write(self.style.ERROR(f"Organization not found: {options['slug']}"))
            return
        admin = User.objects.filter(username=options["admin_username"], organization=organization).first()
        if not admin:
            self.stderr.write(self.style.ERROR(f"Administrator not found: {options['admin_username']}"))
            return
        password = "DemoPass123!"
        role_specs = [
            ("demo_commander", ROLE_INCIDENT_COMMANDER, "Incident Commander"),
            ("demo_manager", ROLE_INCIDENT_MANAGER, "Incident Manager"),
            ("demo_responder", ROLE_RESPONSE_TEAM_MEMBER, "Response Analyst"),
            ("demo_bcm", ROLE_BUSINESS_CONTINUITY_MANAGER, "Continuity Manager"),
            ("demo_dept", ROLE_DEPARTMENT_MANAGER, "Operations Manager"),
            ("demo_auditor", ROLE_AUDITOR, "Compliance Auditor"),
        ]
        users = {}
        for username, role, title in role_specs:
            user, created = User.objects.get_or_create(
                username=username,
                defaults={
                    "email": f"{username}@incidentcommand.local",
                    "organization": organization,
                    "role": role,
                    "job_title": title,
                    "is_demo": True,
                    "department": Department.objects.filter(organization=organization, name="Incident Response").first(),
                },
            )
            if created:
                user.set_password(password)
                user.save()
            users[username] = user
        categories = {}
        for name in CATEGORY_DEFAULTS:
            category, _ = IncidentCategory.objects.get_or_create(
                organization=organization,
                name=name,
                defaults={"code": name[:3].upper(), "is_active": True, "is_demo": True, "created_by": admin},
            )
            categories[name] = category
        if Incident.objects.filter(organization=organization, is_demo=True).exists():
            self.stdout.write("Demo incidents already exist; seed skipped.")
            return
        departments = {item.name: item for item in Department.objects.filter(organization=organization)}
        now = timezone.now()
        specs = [
            ("Credential stuffing against administration portal", "Cybersecurity", "critical", "investigating", "Information Technology", -6),
            ("Core switch failure in regional office", "Network Outage", "high", "resolved", "Information Technology", -52),
            ("Payroll batch job failed to complete", "IT Infrastructure", "medium", "acknowledged", "Human Resources", -26),
            ("CRM attachment uploads returning errors", "Software Failure", "low", "closed", "Customer Service", -120),
            ("Courier delay affecting order fulfilment", "Operational Disruption", "high", "contained", "Operations", -74),
            ("Manual approval queue backlog", "Business Process Failure", "medium", "reported", "Finance", -3),
        ]
        incidents = []
        for index, (title, category, severity, incident_status, department, hours_ago) in enumerate(specs, start=1):
            incident = Incident.objects.create(
                organization=organization,
                created_by=admin,
                title=title,
                description=f"DEMO DATA: {title} was created to demonstrate IncidentCommand workflows.",
                category=categories[category],
                severity=severity,
                status="reported",
                location="Headquarters" if index % 2 else "Regional Office",
                department=departments.get(department),
                owner=users["demo_commander"] if severity == "critical" else users["demo_manager"],
                reported_at=now + timedelta(hours=hours_ago),
                is_demo=True,
            )
            if incident_status in {"acknowledged", "investigating", "contained", "resolved", "closed"}:
                incident.acknowledged_at = incident.reported_at + timedelta(minutes=35)
            if incident_status in {"contained", "resolved", "closed"}:
                incident.contained_at = incident.reported_at + timedelta(hours=2)
            if incident_status in {"resolved", "closed"}:
                incident.resolved_at = incident.reported_at + timedelta(hours=4, minutes=20)
                incident.resolution = "DEMO DATA: Service restored and monitoring confirmed."
            if incident_status == "closed":
                incident.closed_at = incident.reported_at + timedelta(hours=5)
                incident.closure_approved_by = users["demo_commander"]
            incident.status = incident_status
            incident.save()
            incidents.append(incident)
            IncidentTimeline.objects.create(
                organization=organization, incident=incident, created_by=admin, actor=admin,
                event_type="created", title="Incident reported", description="DEMO DATA: Incident reported.", occurred_at=incident.reported_at, is_demo=True,
            )
            IncidentTimeline.objects.create(
                organization=organization, incident=incident, created_by=admin, actor=users["demo_manager"],
                event_type="triage", title="Incident triaged", description="DEMO DATA: Severity and ownership confirmed.", occurred_at=incident.reported_at + timedelta(minutes=20), is_demo=True,
            )
        primary = incidents[0]
        IncidentEvidence.objects.create(
            organization=organization, incident=primary, created_by=admin, uploaded_by=users["demo_responder"],
            file=ContentFile(b"DEMO DATA: indicative log extract", name="demo-log-extract.txt"),
            file_name="demo-log-extract.txt", description="DEMO DATA: Indicative log extract.", is_demo=True,
        )
        for username, role in [("demo_commander", "commander"), ("demo_responder", "responder"), ("demo_manager", "manager")]:
            if role == "manager":
                role = "investigator"
            IncidentAssignment.objects.get_or_create(
                organization=organization, incident=primary, user=users[username], role=role,
                defaults={"assigned_by": admin, "status": "assigned", "is_demo": True},
            )
        task_specs = [
            ("Contain affected accounts", "critical", "in_progress", "demo_commander"),
            ("Collect authentication logs", "high", "completed", "demo_responder"),
            ("Notify department owners", "medium", "open", "demo_manager"),
        ]
        for title, priority, task_status, assigned in task_specs:
            ResponseTask.objects.create(
                organization=organization, incident=primary, created_by=admin, title=title,
                description="DEMO DATA: demonstration response task.", priority=priority, status=task_status,
                assigned_to=users[assigned], due_at=now + timedelta(hours=8), is_demo=True,
            )
        for title in ["Confirm affected systems", "Preserve evidence", "Prepare stakeholder update"]:
            ResponseChecklist.objects.create(organization=organization, incident=primary, created_by=admin, title=title, is_demo=True)
        Escalation.objects.create(
            organization=organization, incident=primary, created_by=admin, initiated_by=users["demo_manager"],
            from_level="incident_manager", to_level="incident_commander", reason="DEMO DATA: Critical severity requires commander oversight.", is_demo=True,
        )
        functions = []
        for name, criticality, rto, rpo in [
            ("Order Management", "critical", 2, 1),
            ("Payroll Processing", "high", 8, 4),
            ("Customer Support", "medium", 12, 8),
        ]:
            function = BusinessFunction.objects.create(
                organization=organization, created_by=admin, name=name, code=name[:3].upper(),
                description="DEMO DATA: critical business function.", criticality=criticality,
                owner=users["demo_bcm"], rto_hours=rto, rpo_hours=rpo, is_demo=True,
            )
            functions.append(function)
        functions[1].dependencies.add(functions[0])
        for function in functions:
            BusinessImpactAnalysis.objects.create(
                organization=organization, created_by=admin, business_function=function,
                impact_level=function.criticality, financial_impact="25000.00",
                operational_impact="DEMO DATA: material operational disruption.",
                rto_hours=function.rto_hours, rpo_hours=function.rpo_hours, is_demo=True,
            )
            ContinuityPlan.objects.create(
                organization=organization, created_by=admin, business_function=function,
                title=f"{function.name} Continuity Plan", version="1.0", status="approved",
                strategy="DEMO DATA: documented alternate processing procedure.",
                objectives="Restore critical service within the approved RTO.",
                review_date=(now + timedelta(days=45)).date(), approved_by=users["demo_bcm"], approved_at=now, is_demo=True,
            )
        plans = []
        for title, status in [("Order Management Recovery", "active"), ("Payroll Systems Recovery", "draft")]:
            plan = RecoveryPlan.objects.create(
                organization=organization, created_by=admin, title=title,
                description="DEMO DATA: recovery plan for continuity exercises only.",
                status=status, owner=users["demo_bcm"], continuity_plan=ContinuityPlan.objects.filter(organization=organization, is_demo=True).first(), is_demo=True,
            )
            plans.append(plan)
        for index, status in enumerate(["completed", "in_progress", "planned"]):
            RecoveryTask.objects.create(
                organization=organization, created_by=admin, recovery_plan=plans[0],
                title=f"DEMO DATA recovery step {index + 1}", priority="high", status=status,
                assigned_to=users["demo_responder"], progress=100 if status == "completed" else 45 if status == "in_progress" else 0,
                due_at=now + timedelta(days=index + 1), is_demo=True,
            )
        exercise = RecoveryExercise.objects.create(
            organization=organization, created_by=admin, recovery_plan=plans[0], title="DEMO DATA tabletop exercise",
            scheduled_at=now + timedelta(days=10), status="planned", is_demo=True,
        )
        RecoveryReport.objects.create(
            organization=organization, created_by=admin, recovery_plan=plans[0], exercise=exercise,
            title="DEMO DATA recovery readiness report", summary="Planning-only demonstration report.",
            findings="No real infrastructure actions were executed.", recommendations="Continue quarterly exercises.", is_demo=True,
        )
        communication = Communication.objects.create(
            organization=organization, created_by=admin, incident=primary, channel="in_app", audience="response_team",
            subject="DEMO DATA: Critical incident update", body="DEMO DATA: containment is in progress.", status="sent", sent_at=now, is_demo=True,
        )
        Notification.objects.create(
            organization=organization, created_by=admin, user=users["demo_commander"], incident=primary,
            title="DEMO DATA: Critical incident assigned", body="You are the incident commander for this demonstration incident.",
            category="incident", severity="critical", sent_at=now, is_demo=True,
        )
        Notification.objects.create(
            organization=organization, created_by=admin, user=users["demo_bcm"],
            title="DEMO DATA: Continuity review", body="Review the demonstration continuity plans.",
            category="continuity", severity="info", sent_at=now, is_demo=True,
        )
        review = PostIncidentReview.objects.create(
            organization=organization, created_by=admin, incident=incidents[1], status="approved",
            root_cause="DEMO DATA: redundant path failure was not exercised.",
            impact_assessment="DEMO DATA: regional office connectivity was interrupted.",
            timeline_reconstruction="DEMO DATA: failure, triage, containment, restoration.",
            lessons_learned="DEMO DATA: alternate routing should be tested more frequently.",
            recommendations="DEMO DATA: add quarterly failover exercises.",
            final_report="DEMO DATA: final incident report.", approved_by=users["demo_commander"], approved_at=now, is_demo=True,
        )
        CorrectiveAction.objects.create(
            organization=organization, created_by=admin, incident=incidents[1], review=review,
            title="DEMO DATA: test alternate routing", description="Planning-only corrective action.",
            action_type="corrective", priority="high", status="open", assigned_to=users["demo_responder"], due_at=now + timedelta(days=30), is_demo=True,
        )
        self.stdout.write(self.style.SUCCESS("Demo seed complete. All seeded records are marked is_demo=True."))
