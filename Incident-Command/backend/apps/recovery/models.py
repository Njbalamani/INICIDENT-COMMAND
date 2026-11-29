from django.db import models
from apps.core.models import TenantModel

PLAN_STATUS_CHOICES = [("draft", "Draft"), ("active", "Active"), ("approved", "Approved"), ("archived", "Archived")]
TASK_PRIORITY_CHOICES = [("critical", "Critical"), ("high", "High"), ("medium", "Medium"), ("low", "Low")]
TASK_STATUS_CHOICES = [("planned", "Planned"), ("in_progress", "In Progress"), ("blocked", "Blocked"), ("completed", "Completed")]
EXERCISE_STATUS_CHOICES = [("planned", "Planned"), ("in_progress", "In Progress"), ("completed", "Completed"), ("cancelled", "Cancelled")]

class RecoveryPlan(TenantModel):
    title = models.CharField(max_length=180)
    description = models.TextField(blank=True)
    status = models.CharField(max_length=30, choices=PLAN_STATUS_CHOICES, default="draft")
    owner = models.ForeignKey("core.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="owned_recovery_plans")
    continuity_plan = models.ForeignKey("continuity.ContinuityPlan", on_delete=models.SET_NULL, null=True, blank=True, related_name="recovery_plans")
    last_tested_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["organization", "status"])]

    def __str__(self):
        return self.title

class RecoveryTask(TenantModel):
    recovery_plan = models.ForeignKey(RecoveryPlan, on_delete=models.CASCADE, related_name="tasks")
    title = models.CharField(max_length=180)
    description = models.TextField(blank=True)
    priority = models.CharField(max_length=20, choices=TASK_PRIORITY_CHOICES, default="medium")
    status = models.CharField(max_length=30, choices=TASK_STATUS_CHOICES, default="planned")
    assigned_to = models.ForeignKey("core.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="recovery_tasks")
    progress = models.PositiveSmallIntegerField(default=0)
    due_at = models.DateTimeField(null=True, blank=True)
    started_at = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    notes = models.TextField(blank=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["recovery_plan", "status"]), models.Index(fields=["assigned_to", "status"])]

    def save(self, *args, **kwargs):
        self.progress = min(100, max(0, int(self.progress or 0)))
        if self.status == "completed":
            self.progress = 100
        super().save(*args, **kwargs)

class RecoveryExercise(TenantModel):
    recovery_plan = models.ForeignKey(RecoveryPlan, on_delete=models.CASCADE, related_name="exercises")
    title = models.CharField(max_length=180)
    scheduled_at = models.DateTimeField()
    conducted_at = models.DateTimeField(null=True, blank=True)
    status = models.CharField(max_length=30, choices=EXERCISE_STATUS_CHOICES, default="planned")
    results = models.TextField(blank=True)
    report = models.TextField(blank=True)
    created_by = models.ForeignKey("core.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="created_recovery_exercises")

    class Meta:
        ordering = ["-scheduled_at"]
        indexes = [models.Index(fields=["recovery_plan", "status"]), models.Index(fields=["scheduled_at"])]

class RecoveryReport(TenantModel):
    recovery_plan = models.ForeignKey(RecoveryPlan, on_delete=models.CASCADE, related_name="reports")
    exercise = models.ForeignKey(RecoveryExercise, on_delete=models.SET_NULL, null=True, blank=True, related_name="reports")
    title = models.CharField(max_length=180)
    summary = models.TextField(blank=True)
    findings = models.TextField(blank=True)
    recommendations = models.TextField(blank=True)
    prepared_by = models.ForeignKey("core.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="prepared_recovery_reports")
    published_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
