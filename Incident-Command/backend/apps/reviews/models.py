from django.db import models
from apps.core.models import TenantModel

REVIEW_STATUS_CHOICES = [("draft", "Draft"), ("in_progress", "In Progress"), ("completed", "Completed"), ("approved", "Approved")]
ACTION_TYPE_CHOICES = [("corrective", "Corrective"), ("preventive", "Preventive")]
ACTION_STATUS_CHOICES = [("open", "Open"), ("in_progress", "In Progress"), ("completed", "Completed"), ("verified", "Verified")]
ACTION_PRIORITY_CHOICES = [("critical", "Critical"), ("high", "High"), ("medium", "Medium"), ("low", "Low")]

class PostIncidentReview(TenantModel):
    incident = models.ForeignKey("incidents.Incident", on_delete=models.CASCADE, related_name="reviews")
    status = models.CharField(max_length=30, choices=REVIEW_STATUS_CHOICES, default="draft")
    root_cause = models.TextField(blank=True)
    impact_assessment = models.TextField(blank=True)
    timeline_reconstruction = models.TextField(blank=True)
    lessons_learned = models.TextField(blank=True)
    recommendations = models.TextField(blank=True)
    final_report = models.TextField(blank=True)
    created_by = models.ForeignKey("core.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="created_reviews")
    completed_at = models.DateTimeField(null=True, blank=True)
    approved_by = models.ForeignKey("core.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="approved_reviews")
    approved_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [models.UniqueConstraint(fields=["organization", "incident"], name="uniq_review_per_incident")]
        indexes = [models.Index(fields=["organization", "status"])]

class CorrectiveAction(TenantModel):
    incident = models.ForeignKey("incidents.Incident", on_delete=models.CASCADE, null=True, blank=True, related_name="corrective_actions")
    review = models.ForeignKey(PostIncidentReview, on_delete=models.CASCADE, null=True, blank=True, related_name="corrective_actions")
    title = models.CharField(max_length=180)
    description = models.TextField(blank=True)
    action_type = models.CharField(max_length=20, choices=ACTION_TYPE_CHOICES, default="corrective")
    priority = models.CharField(max_length=20, choices=ACTION_PRIORITY_CHOICES, default="medium")
    status = models.CharField(max_length=30, choices=ACTION_STATUS_CHOICES, default="open")
    assigned_to = models.ForeignKey("core.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="corrective_actions")
    due_at = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    verified_by = models.ForeignKey("core.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="verified_corrective_actions")

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["organization", "status"]), models.Index(fields=["assigned_to", "status"])]
