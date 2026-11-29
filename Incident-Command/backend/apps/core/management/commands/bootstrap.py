import os
from django.conf import settings
from django.core.management import call_command
from django.core.management.base import BaseCommand
from apps.communications.models import CommunicationTemplate
from apps.core.models import Department, Organization, ROLE_SUPER_ADMIN, User
from apps.incidents.models import CATEGORY_DEFAULTS, IncidentCategory

class Command(BaseCommand):
    help = "Create the initial organization, administrator, departments, categories, and optional demo data"

    def add_arguments(self, parser):
        parser.add_argument("--no-demo", action="store_true")
        parser.add_argument("--force-password", action="store_true")

    def handle(self, *args, **options):
        organization, created = Organization.objects.get_or_create(
            slug=settings.BOOTSTRAP_ORGANIZATION_SLUG,
            defaults={
                "name": settings.BOOTSTRAP_ORGANIZATION,
                "description": "Initial organization created by IncidentCommand bootstrap.",
            },
        )
        user, user_created = User.objects.get_or_create(
            username=settings.BOOTSTRAP_ADMIN_USERNAME,
            defaults={
                "email": settings.BOOTSTRAP_ADMIN_EMAIL,
                "organization": organization,
                "role": ROLE_SUPER_ADMIN,
                "is_staff": True,
                "is_superuser": True,
                "first_name": "System",
                "last_name": "Administrator",
            },
        )
        if user_created or options["force_password"]:
            user.set_password(settings.BOOTSTRAP_ADMIN_PASSWORD)
            user.save()
        elif not user.organization_id:
            user.organization = organization
            user.role = ROLE_SUPER_ADMIN
            user.save()
        departments = [
            ("Incident Response", "IR"),
            ("Information Technology", "IT"),
            ("Operations", "OPS"),
            ("Customer Service", "CS"),
            ("Human Resources", "HR"),
            ("Finance", "FIN"),
        ]
        for name, code in departments:
            Department.objects.get_or_create(
                organization=organization,
                name=name,
                defaults={"code": code, "description": "Created by bootstrap.", "is_demo": False},
            )
        for name in CATEGORY_DEFAULTS:
            IncidentCategory.objects.get_or_create(
                organization=organization,
                name=name,
                defaults={"code": name[:3].upper(), "is_active": True, "is_demo": False, "created_by": user},
            )
        templates = [
            ("Incident opened", "Incident opened", "A new incident has been opened. Response coordination is now active.", "in_app", "response_team"),
            ("Status update", "Incident status update", "The response team is actively managing the incident. Further updates will follow.", "in_app", "all"),
            ("Resolution notice", "Incident resolved", "The incident has been resolved. Post-incident review activities will begin shortly.", "email", "all"),
        ]
        for name, subject, body, channel, audience in templates:
            CommunicationTemplate.objects.get_or_create(
                organization=organization,
                name=name,
                defaults={
                    "subject": subject,
                    "body": body,
                    "channel": channel,
                    "audience": audience,
                    "is_active": True,
                    "is_demo": False,
                    "created_by": user,
                },
            )
        self.stdout.write(self.style.SUCCESS(f"Bootstrap complete: {organization.name} / {user.username}"))
        if not options["no_demo"]:
            call_command(
                "seed_demo",
                slug=organization.slug,
                admin_username=user.username,
                verbosity=options.get("verbosity", 1),
            )
