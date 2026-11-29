from django.db import models
from apps.core.models import TenantModel

CHANNEL_CHOICES = [("in_app", "In-App"), ("email", "Email")]
AUDIENCE_CHOICES = [
    ("all", "All Organization Users"),
    ("response_team", "Response Team"),
    ("department", "Department"),
    ("incident_team", "Incident Team"),
]
STATUS_CHOICES = [("draft", "Draft"), ("sent", "Sent")]
NOTIFICATION_CATEGORY_CHOICES = [
    ("incident", "Incident"), ("task", "Task"), ("escalation", "Escalation"),
    ("continuity", "Continuity"), ("recovery", "Recovery"), ("system", "System"),
]
NOTIFICATION_SEVERITY_CHOICES = [("info", "Info"), ("warning", "Warning"), ("critical", "Critical")]

class CommunicationTemplate(TenantModel):
    name = models.CharField(max_length=120)
    subject = models.CharField(max_length=200)
    body = models.TextField()
    channel = models.CharField(max_length=20, choices=CHANNEL_CHOICES, default="in_app")
    audience = models.CharField(max_length=40, choices=AUDIENCE_CHOICES, default="all")
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["name"]
        constraints = [models.UniqueConstraint(fields=["organization", "name"], name="uniq_communication_template_org_name")]

    def __str__(self):
        return self.name

class Communication(TenantModel):
    incident = models.ForeignKey("incidents.Incident", on_delete=models.SET_NULL, null=True, blank=True, related_name="communications")
    channel = models.CharField(max_length=20, choices=CHANNEL_CHOICES, default="in_app")
    audience = models.CharField(max_length=40, choices=AUDIENCE_CHOICES, default="all")
    subject = models.CharField(max_length=200)
    body = models.TextField()
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="draft")
    created_by = models.ForeignKey("core.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="communications")
    sent_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["organization", "status"]), models.Index(fields=["incident", "created_at"])]

class Notification(TenantModel):
    user = models.ForeignKey("core.User", on_delete=models.CASCADE, related_name="notifications")
    incident = models.ForeignKey("incidents.Incident", on_delete=models.SET_NULL, null=True, blank=True, related_name="notifications")
    title = models.CharField(max_length=200)
    body = models.TextField()
    category = models.CharField(max_length=40, choices=NOTIFICATION_CATEGORY_CHOICES, default="system")
    severity = models.CharField(max_length=20, choices=NOTIFICATION_SEVERITY_CHOICES, default="info")
    is_read = models.BooleanField(default=False)
    read_at = models.DateTimeField(null=True, blank=True)
    visible = models.BooleanField(default=True)
    email_sent = models.BooleanField(default=False)
    sent_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["user", "is_read"]), models.Index(fields=["organization", "created_at"])]

class NotificationPreference(TenantModel):
    user = models.OneToOneField("core.User", on_delete=models.CASCADE, related_name="notification_preference")
    in_app_enabled = models.BooleanField(default=True)
    email_enabled = models.BooleanField(default=True)
    incident = models.BooleanField(default=True)
    task = models.BooleanField(default=True)
    escalation = models.BooleanField(default=True)
    continuity = models.BooleanField(default=True)
    recovery = models.BooleanField(default=True)
    system = models.BooleanField(default=True)

    @classmethod
    def for_user(cls, user):
        preference, _ = cls.objects.get_or_create(
            user=user,
            defaults={"organization_id": user.organization_id, "created_by": user},
        )
        return preference

    def allows(self, category, channel):
        if channel == "email" and not self.email_enabled:
            return False
        if channel == "in_app" and not self.in_app_enabled:
            return False
        return bool(getattr(self, category, True))
