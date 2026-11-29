import tempfile
from unittest.mock import patch

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from channels.testing import WebsocketCommunicator
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TransactionTestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken
from config.asgi import application
from apps.communications.models import Communication, CommunicationTemplate, Notification, NotificationPreference
from apps.communications.tasks import send_email_notification
from apps.continuity.models import BusinessFunction, BusinessImpactAnalysis, ContinuityPlan
from apps.core.models import AuditLog, Department, Organization, User, ROLE_AUDITOR, ROLE_INCIDENT_COMMANDER, ROLE_INCIDENT_MANAGER, ROLE_RESPONSE_TEAM_MEMBER
from apps.incidents.models import Incident, IncidentCategory, IncidentComment, IncidentEvidence, IncidentTimeline, ResponseChecklist, ResponseTask
from apps.recovery.models import RecoveryExercise, RecoveryPlan, RecoveryReport, RecoveryTask

PASSWORD = "TestPass123!"

class PlatformTestBase(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.organization = Organization.objects.create(name="Test Organization", slug="test-org")
        cls.other_organization = Organization.objects.create(name="Other Organization", slug="other-org")
        cls.department = Department.objects.create(organization=cls.organization, name="Operations", code="OPS")
        cls.category = IncidentCategory.objects.create(organization=cls.organization, name="Cybersecurity", code="CYB", created_by=None)
        cls.manager = User.objects.create_user(username="manager", password=PASSWORD, organization=cls.organization, role=ROLE_INCIDENT_MANAGER, department=cls.department)
        cls.commander = User.objects.create_user(username="commander", password=PASSWORD, organization=cls.organization, role=ROLE_INCIDENT_COMMANDER, department=cls.department)
        cls.responder = User.objects.create_user(username="responder", password=PASSWORD, organization=cls.organization, role=ROLE_RESPONSE_TEAM_MEMBER, department=cls.department)
        cls.auditor = User.objects.create_user(username="auditor", password=PASSWORD, organization=cls.organization, role=ROLE_AUDITOR, department=cls.department)
        cls.other_user = User.objects.create_user(username="outsider", password=PASSWORD, organization=cls.other_organization, role=ROLE_INCIDENT_MANAGER)

    def setUp(self):
        self.client = APIClient()

    def authenticate(self, user=None, organization=None):
        user = user or self.manager
        token = str(RefreshToken.for_user(user).access_token)
        self.client.credentials(
            HTTP_AUTHORIZATION=f"Bearer {token}",
            HTTP_X_ORGANIZATION_SLUG=(organization or self.organization).slug,
        )

    def create_incident(self, **overrides):
        values = {
            "organization": self.organization,
            "created_by": self.manager,
            "title": "Test incident",
            "description": "Automated test incident.",
            "category": self.category,
            "severity": "high",
            "department": self.department,
            "owner": self.manager,
        }
        values.update(overrides)
        return Incident.objects.create(**values)

class AuthenticationTests(PlatformTestBase):
    def test_token_authentication_and_me(self):
        response = self.client.post("/api/auth/token/", {"username": "manager", "password": PASSWORD}, format="json")
        self.assertEqual(response.status_code, 200)
        access = response.data["access"]
        me = self.client.get("/api/auth/me/", HTTP_AUTHORIZATION=f"Bearer {access}", HTTP_X_ORGANIZATION_SLUG="test-org")
        self.assertEqual(me.status_code, 200)
        self.assertEqual(me.data["username"], "manager")

    def test_registration_creates_organization(self):
        response = self.client.post("/api/auth/register/", {
            "username": "newmanager",
            "password": "AnotherPass123!",
            "email": "newmanager@example.test",
            "organization_name": "New Organization",
            "organization_slug": "new-org",
        }, format="json")
        self.assertEqual(response.status_code, 201)
        self.assertTrue(Organization.objects.filter(slug="new-org").exists())
        self.assertTrue(User.objects.filter(username="newmanager", organization__slug="new-org").exists())

class PermissionTests(PlatformTestBase):
    def test_auditor_cannot_create_incident(self):
        self.authenticate(self.auditor)
        response = self.client.post("/api/incidents/", {"title": "Denied", "description": "Denied", "severity": "low"}, format="json")
        self.assertEqual(response.status_code, 403)

    def test_cross_organization_access_is_denied(self):
        incident = self.create_incident()
        self.authenticate(self.other_user, self.other_organization)
        response = self.client.get(f"/api/incidents/{incident.pk}/")
        self.assertEqual(response.status_code, 404)

class IncidentWorkflowTests(PlatformTestBase):
    def test_incident_registration_generates_number_and_timeline(self):
        self.authenticate()
        response = self.client.post("/api/incidents/", {
            "title": "Registered incident",
            "description": "Created through the API.",
            "category": self.category.pk,
            "severity": "critical",
            "department": self.department.pk,
        }, format="json")
        self.assertEqual(response.status_code, 201)
        incident = Incident.objects.get(pk=response.data["id"])
        self.assertTrue(incident.number.startswith("INC-"))
        self.assertEqual(incident.status, "reported")
        self.assertTrue(IncidentTimeline.objects.filter(incident=incident).exists())

    def test_status_changes_are_recorded(self):
        incident = self.create_incident()
        self.authenticate()
        acknowledged = self.client.post(f"/api/incidents/{incident.pk}/acknowledge/", {}, format="json")
        self.assertEqual(acknowledged.status_code, 200)
        incident.refresh_from_db()
        self.assertEqual(incident.status, "acknowledged")
        self.assertIsNotNone(incident.acknowledged_at)
        resolved = self.client.post(f"/api/incidents/{incident.pk}/resolve/", {"resolution": "Restored."}, format="json")
        self.assertEqual(resolved.status_code, 200)
        incident.refresh_from_db()
        self.assertEqual(incident.status, "resolved")
        closed = self.client.post(f"/api/incidents/{incident.pk}/close/", {"approval": True}, format="json")
        self.assertEqual(closed.status_code, 200)
        incident.refresh_from_db()
        self.assertEqual(incident.status, "closed")
        self.assertTrue(IncidentTimeline.objects.filter(incident=incident).count() >= 3)

    def test_response_assignment_and_task_creation(self):
        incident = self.create_incident()
        self.authenticate()
        assignment = self.client.post(f"/api/incidents/{incident.pk}/assign/", {"user_id": self.responder.pk, "role": "responder"}, format="json")
        self.assertEqual(assignment.status_code, 201)
        task = self.client.post("/api/response-tasks/", {
            "incident": incident.pk,
            "title": "Investigate logs",
            "priority": "high",
            "assigned_to": self.responder.pk,
        }, format="json")
        self.assertEqual(task.status_code, 201)
        self.assertTrue(ResponseTask.objects.filter(incident=incident, title="Investigate logs").exists())

class ContinuityAndRecoveryTests(PlatformTestBase):
    def test_continuity_plan_management(self):
        self.authenticate()
        function = BusinessFunction.objects.create(organization=self.organization, created_by=self.manager, name="Payroll", criticality="high")
        response = self.client.post("/api/continuity-plans/", {
            "business_function": function.pk,
            "title": "Payroll Continuity",
            "version": "1.0",
            "status": "draft",
            "review_date": "2027-01-01",
        }, format="json")
        self.assertEqual(response.status_code, 201)
        self.assertTrue(ContinuityPlan.objects.filter(title="Payroll Continuity").exists())

    def test_recovery_task_management(self):
        plan = RecoveryPlan.objects.create(organization=self.organization, created_by=self.manager, title="Recovery plan")
        self.authenticate()
        response = self.client.post("/api/recovery-tasks/", {
            "recovery_plan": plan.pk,
            "title": "Restore service",
            "priority": "high",
            "status": "in_progress",
            "progress": 40,
        }, format="json")
        self.assertEqual(response.status_code, 201)
        task = RecoveryTask.objects.get(pk=response.data["id"])
        self.assertEqual(task.progress, 40)
        completed = self.client.post(f"/api/recovery-tasks/{task.pk}/complete/", {}, format="json")
        self.assertEqual(completed.status_code, 200)
        task.refresh_from_db()
        self.assertEqual(task.status, "completed")
        self.assertEqual(task.progress, 100)

class NotificationTests(PlatformTestBase):
    def test_mark_all_read(self):
        Notification.objects.create(organization=self.organization, user=self.manager, title="Test", body="Test body", created_by=self.manager)
        self.authenticate()
        response = self.client.post("/api/notifications/mark-all-read/", {}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["updated"], 1)
        self.assertTrue(Notification.objects.filter(user=self.manager, is_read=True).exists())

    def test_communication_creates_notifications(self):
        self.authenticate()
        response = self.client.post("/api/communications/", {
            "channel": "in_app",
            "audience": "response_team",
            "subject": "Status update",
            "body": "Response team update.",
        }, format="json")
        self.assertEqual(response.status_code, 201)
        send = self.client.post(f"/api/communications/{response.data['id']}/send/", {}, format="json")
        self.assertEqual(send.status_code, 200)
        self.assertGreaterEqual(send.data["sent"], 3)

class AnalyticsTests(PlatformTestBase):
    def test_analytics_uses_real_records(self):
        now = timezone.now()
        incident = self.create_incident(reported_at=now - __import__("datetime").timedelta(hours=10))
        incident.acknowledged_at = incident.reported_at + __import__("datetime").timedelta(minutes=30)
        incident.resolved_at = incident.reported_at + __import__("datetime").timedelta(hours=5)
        incident.status = "resolved"
        incident.save()
        self.authenticate()
        response = self.client.get("/api/analytics/summary/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["total_incidents"], 1)
        self.assertEqual(response.data["resolved_incidents"], 1)
        self.assertEqual(response.data["mtta_hours"], 0.5)
        self.assertEqual(response.data["mttr_hours"], 5.0)

class IncidentCollaborationTests(PlatformTestBase):
    def test_comment_records_author_and_is_filtered_by_incident(self):
        incident = self.create_incident()
        self.create_incident(title="Unrelated incident")
        self.authenticate()
        response = self.client.post("/api/incident-comments/", {
            "incident": incident.pk,
            "body": "Commander update",
        }, format="json")
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["author"], self.manager.pk)
        listing = self.client.get(f"/api/incident-comments/?incident={incident.pk}")
        self.assertEqual(listing.status_code, 200)
        self.assertEqual(listing.data["count"], 1)
        self.assertEqual(listing.data["results"][0]["body"], "Commander update")

class EvidenceAccessTests(PlatformTestBase):
    def test_evidence_download_is_private_and_org_scoped(self):
        incident = self.create_incident()
        with tempfile.TemporaryDirectory() as temp_dir:
            with override_settings(MEDIA_ROOT=temp_dir):
                self.authenticate()
                uploaded = self.client.post("/api/incident-evidence/", {
                    "incident": incident.pk,
                    "file": SimpleUploadedFile("notes.txt", b"incident evidence", content_type="text/plain"),
                    "description": "Log extract",
                }, format="multipart")
                self.assertEqual(uploaded.status_code, 201)
                self.assertNotIn("file", uploaded.data)
                self.assertIn("/download/", uploaded.data["download_url"])

                download = self.client.get(uploaded.data["download_url"])
                self.assertEqual(download.status_code, 200)
                content = b"".join(download.streaming_content) if download.streaming else download.content
                self.assertIn(b"incident evidence", content)

                self.authenticate(self.other_user, self.other_organization)
                denied = self.client.get(f"/api/incident-evidence/{uploaded.data['id']}/download/")
                self.assertEqual(denied.status_code, 404)

class CommunicationFeatureTests(PlatformTestBase):
    def test_templates_are_tenant_scoped(self):
        self.authenticate()
        response = self.client.post("/api/communication-templates/", {
            "name": "Escalation notice",
            "subject": "Incident escalated",
            "body": "The incident has been escalated.",
            "channel": "in_app",
            "audience": "response_team",
        }, format="json")
        self.assertEqual(response.status_code, 201)
        listing = self.client.get("/api/communication-templates/")
        self.assertEqual(listing.status_code, 200)
        self.assertEqual(listing.data["count"], 1)

    def test_in_app_channel_creates_visible_notifications(self):
        self.authenticate()
        communication = self.client.post("/api/communications/", {
            "channel": "in_app",
            "audience": "all",
            "subject": "Status update",
            "body": "Response is underway.",
        }, format="json")
        self.assertEqual(communication.status_code, 201)
        sent = self.client.post(f"/api/communications/{communication.data['id']}/send/", {}, format="json")
        self.assertEqual(sent.status_code, 200)
        self.assertEqual(sent.data["sent"], 4)
        self.assertEqual(Notification.objects.filter(visible=True).count(), 4)

    def test_preferences_control_in_app_and_email_delivery(self):
        self.responder.email = "responder@example.test"
        self.responder.save(update_fields=["email"])
        preference = NotificationPreference.for_user(self.responder)
        preference.in_app_enabled = False
        preference.email_enabled = False
        preference.save()
        self.authenticate()
        first = self.client.post("/api/communications/", {
            "channel": "in_app",
            "audience": "all",
            "subject": "Status update",
            "body": "Response is underway.",
        }, format="json")
        self.assertEqual(first.status_code, 201)
        sent = self.client.post(f"/api/communications/{first.data['id']}/send/", {}, format="json")
        self.assertEqual(sent.status_code, 200)
        self.assertFalse(Notification.objects.filter(user=self.responder).exists())

        preference.email_enabled = True
        preference.save()
        with patch("apps.communications.views.send_email_notification.delay") as delay:
            second = self.client.post("/api/communications/", {
                "channel": "email",
                "audience": "all",
                "subject": "Resolution",
                "body": "The incident is resolved.",
            }, format="json")
            self.assertEqual(second.status_code, 201)
            sent = self.client.post(f"/api/communications/{second.data['id']}/send/", {}, format="json")
            self.assertEqual(sent.status_code, 200)
            self.assertTrue(delay.called)
        notification = Notification.objects.filter(user=self.responder).order_by("-created_at").first()
        self.assertIsNotNone(notification)
        self.assertFalse(notification.visible)

    def test_email_task_respects_category_preference(self):
        preference = NotificationPreference.for_user(self.responder)
        preference.incident = False
        preference.email_enabled = True
        preference.save()
        notification = Notification.objects.create(
            organization=self.organization,
            user=self.responder,
            title="Incident update",
            body="Body",
            category="incident",
            created_by=self.manager,
        )
        with patch("apps.communications.tasks.send_mail") as mail:
            self.assertFalse(send_email_notification(notification.pk))
            mail.assert_not_called()

class AuditExportTests(PlatformTestBase):
    def test_audit_export_respects_filters_and_organization(self):
        AuditLog.objects.create(organization=self.organization, action="create", entity_type="incident", user=self.manager)
        AuditLog.objects.create(organization=self.organization, action="delete", entity_type="incident", user=self.manager)
        AuditLog.objects.create(organization=self.other_organization, action="create", entity_type="incident", user=self.other_user)
        self.authenticate()
        response = self.client.get("/api/audit-logs/export/?action=create")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response["Content-Type"], "text/csv; charset=utf-8")
        rows = list(response.streaming_content) if response.streaming else [response.content]
        content = b"".join(rows).decode("utf-8")
        self.assertIn("create,incident", content)
        self.assertNotIn("delete,incident", content)

class WorkflowCompletenessTests(PlatformTestBase):
    def test_checklist_items_persist_and_toggle(self):
        incident = self.create_incident()
        self.authenticate()
        created = self.client.post("/api/response-checklists/", {
            "incident": incident.pk,
            "title": "Response steps",
            "items": [{"text": "Verify impact", "done": False}, {"text": "Notify stakeholders", "done": False}],
        }, format="json")
        self.assertEqual(created.status_code, 201)
        self.assertEqual(len(created.data["items"]), 2)

        updated_items = [{"text": "Verify impact", "done": True}, {"text": "Notify stakeholders", "done": True}]
        updated = self.client.patch(f"/api/response-checklists/{created.data['id']}/", {
            "items": updated_items,
            "is_done": True,
        }, format="json")
        self.assertEqual(updated.status_code, 200)
        checklist = ResponseChecklist.objects.get(pk=created.data["id"])
        self.assertTrue(checklist.is_done)
        self.assertTrue(all(item["done"] for item in checklist.items))

    def test_organization_contact_fields_persist(self):
        self.authenticate()
        response = self.client.patch("/api/organizations/current/", {
            "timezone": "America/New_York",
            "contact_email": "operations@example.test",
        }, format="json")
        self.assertEqual(response.status_code, 200)
        self.organization.refresh_from_db()
        self.assertEqual(self.organization.timezone, "America/New_York")
        self.assertEqual(self.organization.contact_email, "operations@example.test")

    def test_targeted_communication_requires_incident(self):
        self.authenticate()
        invalid = self.client.post("/api/communications/", {
            "channel": "email",
            "audience": "incident_team",
            "subject": "Team update",
            "body": "Please review.",
        }, format="json")
        self.assertEqual(invalid.status_code, 400)
        incident = self.create_incident()
        valid = self.client.post("/api/communications/", {
            "incident": incident.pk,
            "channel": "email",
            "audience": "incident_team",
            "subject": "Team update",
            "body": "Please review.",
        }, format="json")
        self.assertEqual(valid.status_code, 201)
        self.assertEqual(valid.data["incident"], incident.pk)

    def test_change_password_requires_current_password(self):
        self.authenticate()
        invalid = self.client.post("/api/auth/me/change-password/", {
            "current_password": "WrongPass123!",
            "new_password": "NewPass123!",
        }, format="json")
        self.assertEqual(invalid.status_code, 400)
        valid = self.client.post("/api/auth/me/change-password/", {
            "current_password": PASSWORD,
            "new_password": "NewPass123!",
        }, format="json")
        self.assertEqual(valid.status_code, 200)
        login = self.client.post("/api/auth/token/", {
            "username": "manager",
            "password": "NewPass123!",
        }, format="json")
        self.assertEqual(login.status_code, 200)

    def test_user_creation_uses_valid_role_values(self):
        self.authenticate()
        response = self.client.post("/api/auth/users/", {
            "username": "newresponder",
            "password": PASSWORD,
            "email": "newresponder@example.test",
            "role": ROLE_RESPONSE_TEAM_MEMBER,
            "first_name": "New",
            "last_name": "Responder",
            "department": self.department.pk,
        }, format="json")
        self.assertEqual(response.status_code, 201)
        created = User.objects.get(username="newresponder")
        self.assertEqual(created.organization_id, self.organization.pk)
        self.assertTrue(created.check_password(PASSWORD))

class ContinuityRecoveryWorkflowTests(PlatformTestBase):
    def test_business_impact_analysis_and_plan_approval(self):
        source = BusinessFunction.objects.create(organization=self.organization, created_by=self.manager, name="Identity provider", criticality="high")
        self.authenticate()
        function = self.client.post("/api/business-functions/", {
            "name": "Payroll",
            "code": "PAY",
            "description": "Salary processing",
            "criticality": "critical",
            "owner": self.manager.pk,
            "rto_hours": 4,
            "rpo_hours": 1,
            "dependencies": [source.pk],
        }, format="json")
        self.assertEqual(function.status_code, 201)

        analysis = self.client.post("/api/business-impact-analyses/", {
            "business_function": function.data["id"],
            "impact_level": "critical",
            "financial_impact": "12500.50",
            "operational_impact": "Payroll would be delayed",
            "assumptions": "Vendor support is available",
            "rto_hours": 4,
            "rpo_hours": 1,
        }, format="json")
        self.assertEqual(analysis.status_code, 201)

        plan = self.client.post("/api/continuity-plans/", {
            "business_function": function.data["id"],
            "title": "Payroll continuity plan",
            "version": "1.0",
            "status": "draft",
            "strategy": "Manual payroll process",
            "objectives": "Pay staff within two business days",
            "review_date": "2027-01-01",
        }, format="json")
        self.assertEqual(plan.status_code, 201)

        self.authenticate(self.commander)
        approved = self.client.post(f"/api/continuity-plans/{plan.data['id']}/approve/", {}, format="json")
        self.assertEqual(approved.status_code, 200)
        approved_plan = ContinuityPlan.objects.get(pk=plan.data["id"])
        self.assertEqual(approved_plan.status, "approved")
        self.assertEqual(approved_plan.approved_by, self.commander)
        self.assertIsNotNone(approved_plan.approved_at)
        saved_analysis = BusinessImpactAnalysis.objects.get(pk=analysis.data["id"])
        self.assertEqual(str(saved_analysis.financial_impact), "12500.50")

    def test_recovery_exercise_completion_updates_plan_and_reports_publish(self):
        self.authenticate()
        plan = self.client.post("/api/recovery-plans/", {
            "title": "Restore payroll",
            "description": "Restore payroll from backup",
            "status": "active",
            "owner": self.manager.pk,
        }, format="json")
        self.assertEqual(plan.status_code, 201)

        exercise = self.client.post("/api/recovery-exercises/", {
            "recovery_plan": plan.data["id"],
            "title": "Quarterly restore exercise",
            "scheduled_at": timezone.now().isoformat(),
            "status": "planned",
        }, format="json")
        self.assertEqual(exercise.status_code, 201)

        completed = self.client.post(f"/api/recovery-exercises/{exercise.data['id']}/complete/", {
            "results": "Restored in 25 minutes",
            "report": "No major gaps found",
        }, format="json")
        self.assertEqual(completed.status_code, 200)
        saved_exercise = RecoveryExercise.objects.get(pk=exercise.data["id"])
        self.assertEqual(saved_exercise.status, "completed")
        self.assertIsNotNone(saved_exercise.conducted_at)
        self.assertEqual(saved_exercise.results, "Restored in 25 minutes")
        saved_plan = RecoveryPlan.objects.get(pk=plan.data["id"])
        self.assertEqual(saved_plan.last_tested_at, saved_exercise.conducted_at)

        report = self.client.post("/api/recovery-reports/", {
            "recovery_plan": plan.data["id"],
            "exercise": exercise.data["id"],
            "title": "Payroll restore after-action report",
            "summary": "Exercise met its objective",
            "findings": "Backup restore succeeded",
            "recommendations": "Repeat next quarter",
        }, format="json")
        self.assertEqual(report.status_code, 201)
        published = self.client.post(f"/api/recovery-reports/{report.data['id']}/publish/", {}, format="json")
        self.assertEqual(published.status_code, 200)
        saved_report = RecoveryReport.objects.get(pk=report.data["id"])
        self.assertIsNotNone(saved_report.published_at)

class WebSocketTests(TransactionTestCase):
    def test_incident_stream_broadcasts_events(self):
        organization = Organization.objects.create(name="Socket Org", slug="socket-org")
        user = User.objects.create_user(username="socketuser", password=PASSWORD, organization=organization, role=ROLE_INCIDENT_COMMANDER)
        token = str(RefreshToken.for_user(user).access_token)
        incident = Incident.objects.create(
            organization=organization, created_by=user, title="Socket incident", description="WebSocket test", severity="critical", owner=user,
        )
        communicator = WebsocketCommunicator(application, f"/ws/incidents/?token={token}&organization=socket-org")

        async def run():
            connected, _ = await communicator.connect()
            assert connected
            greeting = await communicator.receive_json_from()
            assert greeting["type"] == "connected"
            layer = get_channel_layer()
            await layer.group_send(
                f"incident_org_{organization.slug}",
                {"type": "incident.event", "data": {"type": "incident.test", "incident_id": incident.pk, "message": "hello"}},
            )
            payload = await communicator.receive_json_from()
            assert payload["type"] == "incident.test"
            assert payload["message"] == "hello"
            await communicator.disconnect()

        async_to_sync(run)()
