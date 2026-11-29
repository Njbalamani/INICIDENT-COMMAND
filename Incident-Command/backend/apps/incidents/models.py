import uuid
from django.db import models
from django.utils import timezone
from apps.core.models import TenantModel

SEVERITY_CHOICES = [("critical", "Critical"), ("high", "High"), ("medium", "Medium"), ("low", "Low")]
STATUS_CHOICES = [
    ("reported", "Reported"),
    ("acknowledged", "Acknowledged"),
    ("investigating", "Investigating"),
    ("contained", "Contained"),
    ("resolved", "Resolved"),
    ("closed", "Closed"),
    ("cancelled", "Cancelled"),
]
PRIORITY_CHOICES = [("critical", "Critical"), ("high", "High"), ("medium", "Medium"), ("low", "Low")]
ASSIGNMENT_ROLE_CHOICES = [
    ("commander", "Incident Commander"),
    ("investigator", "Lead Investigator"),
    ("responder", "Response Team Member"),
    ("communicator", "Communications Lead"),
    ("approver", "Closure Approver"),
]

CATEGORY_DEFAULTS = [
    "IT Infrastructure",
    "Cybersecurity",
    "Network Outage",
    "Hardware Failure",
    "Software Failure",
    "Operational Disruption",
    "Natural Disaster",
    "Business Process Failure",
]

def evidence_upload_path(instance, filename):
    return f"evidence/{uuid.uuid4().hex}/{filename}"

class IncidentCategory(TenantModel):
    name = models.CharField(max_length=120)
    code = models.CharField(max_length=30, blank=True)
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["name"]
        constraints = [models.UniqueConstraint(fields=["organization", "name"], name="uniq_incident_category_org_name")]
        indexes = [models.Index(fields=["organization", "is_active"])]

    def __str__(self):
        return self.name

class Incident(TenantModel):
    number = models.CharField(max_length=40, blank=True)
    title = models.CharField(max_length=220)
    description = models.TextField()
    category = models.ForeignKey(IncidentCategory, on_delete=models.SET_NULL, null=True, blank=True, related_name="incidents")
    severity = models.CharField(max_length=20, choices=SEVERITY_CHOICES, default="medium")
    status = models.CharField(max_length=30, choices=STATUS_CHOICES, default="reported")
    location = models.CharField(max_length=220, blank=True)
    department = models.ForeignKey("core.Department", on_delete=models.SET_NULL, null=True, blank=True, related_name="incidents")
    owner = models.ForeignKey("core.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="owned_incidents")
    reported_at = models.DateTimeField(default=timezone.now)
    acknowledged_at = models.DateTimeField(null=True, blank=True)
    contained_at = models.DateTimeField(null=True, blank=True)
    resolved_at = models.DateTimeField(null=True, blank=True)
    closed_at = models.DateTimeField(null=True, blank=True)
    resolution = models.TextField(blank=True)
    closure_approved_by = models.ForeignKey("core.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="approved_incident_closures")

    class Meta:
        ordering = ["-reported_at"]
        constraints = [models.UniqueConstraint(fields=["organization", "number"], name="uniq_incident_org_number")]
        indexes = [
            models.Index(fields=["organization", "status"]),
            models.Index(fields=["organization", "severity"]),
            models.Index(fields=["organization", "reported_at"]),
            models.Index(fields=["status", "severity"]),
        ]

    def save(self, *args, **kwargs):
        if not self.organization_id and self.created_by_id:
            self.organization_id = self.created_by.organization_id
        if not self.number and self.organization_id:
            year = timezone.now().year
            prefix = f"INC-{year}-"
            count = Incident.objects.filter(organization_id=self.organization_id, number__startswith=prefix).count()
            self.number = f"{prefix}{count + 1:04d}"
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.number} {self.title}"

class IncidentEvidence(TenantModel):
    incident = models.ForeignKey(Incident, on_delete=models.CASCADE, related_name="evidence")
    file = models.FileField(upload_to=evidence_upload_path)
    file_name = models.CharField(max_length=255)
    description = models.TextField(blank=True)
    uploaded_by = models.ForeignKey("core.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="uploaded_evidence")

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["incident", "created_at"])]

    def save(self, *args, **kwargs):
        if self.file and not self.file_name:
            self.file_name = self.file.name.split("/")[-1]
        super().save(*args, **kwargs)

class IncidentTimeline(TenantModel):
    incident = models.ForeignKey(Incident, on_delete=models.CASCADE, related_name="timeline")
    event_type = models.CharField(max_length=60, default="update")
    title = models.CharField(max_length=180)
    description = models.TextField(blank=True)
    actor = models.ForeignKey("core.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="timeline_events")
    occurred_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["-occurred_at"]
        indexes = [models.Index(fields=["incident", "occurred_at"])]

class IncidentComment(TenantModel):
    incident = models.ForeignKey(Incident, on_delete=models.CASCADE, related_name="comments")
    body = models.TextField()
    author = models.ForeignKey("core.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="incident_comments")
    edited_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["created_at"]
        indexes = [models.Index(fields=["incident", "created_at"])]

class IncidentAssignment(TenantModel):
    incident = models.ForeignKey(Incident, on_delete=models.CASCADE, related_name="assignments")
    user = models.ForeignKey("core.User", on_delete=models.CASCADE, related_name="incident_assignments")
    role = models.CharField(max_length=40, choices=ASSIGNMENT_ROLE_CHOICES, default="responder")
    status = models.CharField(max_length=30, default="assigned")
    assigned_by = models.ForeignKey("core.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="made_assignments")
    assigned_at = models.DateTimeField(default=timezone.now)
    accepted_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-assigned_at"]
        constraints = [models.UniqueConstraint(fields=["incident", "user", "role"], name="uniq_incident_assignment")]
        indexes = [models.Index(fields=["incident", "status"])]

class ResponseTask(TenantModel):
    incident = models.ForeignKey(Incident, on_delete=models.CASCADE, related_name="response_tasks")
    assignment = models.ForeignKey(IncidentAssignment, on_delete=models.SET_NULL, null=True, blank=True, related_name="tasks")
    title = models.CharField(max_length=180)
    description = models.TextField(blank=True)
    priority = models.CharField(max_length=20, choices=PRIORITY_CHOICES, default="medium")
    status = models.CharField(max_length=30, default="open")
    assigned_to = models.ForeignKey("core.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="response_tasks")
    due_at = models.DateTimeField(null=True, blank=True)
    started_at = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["incident", "status"]),
            models.Index(fields=["assigned_to", "status"]),
            models.Index(fields=["due_at"]),
        ]

class ResponseChecklist(TenantModel):
    incident = models.ForeignKey(Incident, on_delete=models.CASCADE, related_name="checklists")
    title = models.CharField(max_length=180)
    description = models.TextField(blank=True)
    items = models.JSONField(default=list, blank=True)
    is_done = models.BooleanField(default=False)
    completed_by = models.ForeignKey("core.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="completed_checklists")
    completed_at = models.DateTimeField(null=True, blank=True)
    sort_order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["sort_order", "id"]

class Escalation(TenantModel):
    incident = models.ForeignKey(Incident, on_delete=models.CASCADE, related_name="escalations")
    from_level = models.CharField(max_length=40, default="incident_manager")
    to_level = models.CharField(max_length=40, default="incident_commander")
    reason = models.TextField()
    initiated_by = models.ForeignKey("core.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="initiated_escalations")

    class Meta:
        ordering = ["-created_at"]
