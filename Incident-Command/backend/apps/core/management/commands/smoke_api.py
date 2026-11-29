from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.test import Client
from apps.core.models import Organization, User

class Command(BaseCommand):
    help = "Authenticate and call the primary API endpoints"

    def add_arguments(self, parser):
        parser.add_argument("--username", default=settings.BOOTSTRAP_ADMIN_USERNAME)
        parser.add_argument("--password", default=settings.BOOTSTRAP_ADMIN_PASSWORD)
        parser.add_argument("--slug", default=settings.BOOTSTRAP_ORGANIZATION_SLUG)

    def handle(self, *args, **options):
        organization = Organization.objects.filter(slug=options["slug"]).first()
        user = User.objects.filter(username=options["username"]).first()
        if not organization or not user or not user.check_password(options["password"]):
            raise CommandError("Smoke credentials or organization are invalid. Run bootstrap first.")
        client = Client()
        token_response = client.post("/api/auth/token/", {"username": options["username"], "password": options["password"]}, content_type="application/json")
        if token_response.status_code != 200:
            raise CommandError(f"Token endpoint failed: {token_response.status_code} {token_response.content.decode()}")
        access = token_response.json()["access"]
        headers = {"HTTP_AUTHORIZATION": f"Bearer {access}", "HTTP_X_ORGANIZATION_SLUG": options["slug"]}
        endpoints = [
            "/api/auth/me/",
            "/api/organizations/current/",
            "/api/departments/",
            "/api/incident-options/",
            "/api/incidents/",
            "/api/incidents/command-center/",
            "/api/incident-categories/",
            "/api/incident-timeline/",
            "/api/incident-evidence/",
            "/api/incident-assignments/",
            "/api/response-tasks/",
            "/api/response-checklists/",
            "/api/escalations/",
            "/api/business-functions/",
            "/api/business-impact-analyses/",
            "/api/continuity-plans/",
            "/api/recovery-plans/",
            "/api/recovery-tasks/",
            "/api/recovery-exercises/",
            "/api/recovery-reports/",
            "/api/communications/",
            "/api/notifications/",
            "/api/post-incident-reviews/",
            "/api/corrective-actions/",
            "/api/audit-logs/",
            "/api/analytics/summary/",
            "/api/analytics/trends/",
            "/api/analytics/departments/",
            "/api/analytics/recovery/",
            "/api/schema/",
            "/healthz",
        ]
        failures = []
        for endpoint in endpoints:
            response = client.get(endpoint, **headers)
            if response.status_code >= 400:
                failures.append(f"{endpoint} -> {response.status_code} {response.content.decode()[:200]}")
        if failures:
            raise CommandError("API smoke failures:\n" + "\n".join(failures))
        self.stdout.write(self.style.SUCCESS(f"API smoke passed: {len(endpoints)} endpoints."))
