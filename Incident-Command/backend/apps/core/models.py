from django.contrib.auth.models import AbstractUser
from django.db import models

ROLE_SUPER_ADMIN = "super_admin"
ROLE_INCIDENT_COMMANDER = "incident_commander"
ROLE_INCIDENT_MANAGER = "incident_manager"
ROLE_RESPONSE_TEAM_MEMBER = "response_team_member"
ROLE_BUSINESS_CONTINUITY_MANAGER = "business_continuity_manager"
ROLE_DEPARTMENT_MANAGER = "department_manager"
ROLE_AUDITOR = "auditor"

ROLE_CHOICES = [
    (ROLE_SUPER_ADMIN, "Super Administrator"),
    (ROLE_INCIDENT_COMMANDER, "Incident Commander"),
    (ROLE_INCIDENT_MANAGER, "Incident Manager"),
    (ROLE_RESPONSE_TEAM_MEMBER, "Response Team Member"),
    (ROLE_BUSINESS_CONTINUITY_MANAGER, "Business Continuity Manager"),
    (ROLE_DEPARTMENT_MANAGER, "Department Manager"),
    (ROLE_AUDITOR, "Auditor"),
]

ALL_ROLES = {value for value, _ in ROLE_CHOICES}
WRITE_ROLES = ALL_ROLES - {ROLE_AUDITOR}
INCIDENT_ROLES = {ROLE_SUPER_ADMIN, ROLE_INCIDENT_COMMANDER, ROLE_INCIDENT_MANAGER, ROLE_RESPONSE_TEAM_MEMBER, ROLE_DEPARTMENT_MANAGER}
CONTINUITY_ROLES = {ROLE_SUPER_ADMIN, ROLE_BUSINESS_CONTINUITY_MANAGER, ROLE_DEPARTMENT_MANAGER, ROLE_INCIDENT_COMMANDER}
COMMAND_ROLES = {ROLE_SUPER_ADMIN, ROLE_INCIDENT_COMMANDER, ROLE_INCIDENT_MANAGER}


class Organization(models.Model):
    name = models.CharField(max_length=180, unique=True)
    slug = models.SlugField(max_length=180, unique=True)
    description = models.TextField(blank=True)
    timezone = models.CharField(max_length=64, default="UTC")
    contact_email = models.EmailField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class User(AbstractUser):
    organization = models.ForeignKey(Organization, on_delete=models.SET_NULL, null=True, blank=True, related_name="users")
    department = models.ForeignKey("Department", on_delete=models.SET_NULL, null=True, blank=True, related_name="members")
    role = models.CharField(max_length=48, choices=ROLE_CHOICES, default=ROLE_RESPONSE_TEAM_MEMBER)
    job_title = models.CharField(max_length=120, blank=True)
    phone = models.CharField(max_length=40, blank=True)
    is_demo = models.BooleanField(default=False)

    class Meta:
        ordering = ["username"]

    @property
    def role_label(self):
        return dict(ROLE_CHOICES).get(self.role, self.role)


class Department(models.Model):
    organization = models.ForeignKey(Organization, on_delete=models.CASCADE, related_name="departments")
    name = models.CharField(max_length=120)
    code = models.CharField(max_length=30, blank=True)
    description = models.TextField(blank=True)
    manager = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="managed_departments")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    is_demo = models.BooleanField(default=False)

    class Meta:
        ordering = ["name"]
        constraints = [models.UniqueConstraint(fields=["organization", "name"], name="uniq_department_org_name")]
        indexes = [models.Index(fields=["organization", "name"])]

    def __str__(self):
        return self.name


class TenantModel(models.Model):
    organization = models.ForeignKey(Organization, on_delete=models.CASCADE)
    created_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    is_demo = models.BooleanField(default=False)

    class Meta:
        abstract = True

    def save(self, *args, **kwargs):
        if not self.organization_id and self.created_by_id:
            self.organization_id = self.created_by.organization_id
        super().save(*args, **kwargs)


class AuditLog(models.Model):
    organization = models.ForeignKey(Organization, on_delete=models.CASCADE, related_name="audit_logs")
    user = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="audit_logs")
    action = models.CharField(max_length=80)
    entity_type = models.CharField(max_length=80)
    entity_id = models.CharField(max_length=80, blank=True)
    metadata = models.JSONField(default=dict, blank=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    is_demo = models.BooleanField(default=False)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["organization", "created_at"]),
            models.Index(fields=["entity_type", "entity_id"]),
        ]

    def __str__(self):
        return f"{self.action} {self.entity_type} {self.entity_id}"
