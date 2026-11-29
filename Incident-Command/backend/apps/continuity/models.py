from decimal import Decimal
from django.db import models
from apps.core.models import TenantModel

CRITICALITY_CHOICES = [("critical", "Critical"), ("high", "High"), ("medium", "Medium"), ("low", "Low")]
IMPACT_LEVEL_CHOICES = [("critical", "Critical"), ("high", "High"), ("medium", "Medium"), ("low", "Low")]
PLAN_STATUS_CHOICES = [("draft", "Draft"), ("active", "Active"), ("in_review", "In Review"), ("approved", "Approved"), ("archived", "Archived")]

class BusinessFunction(TenantModel):
    name = models.CharField(max_length=180)
    code = models.CharField(max_length=40, blank=True)
    description = models.TextField(blank=True)
    criticality = models.CharField(max_length=20, choices=CRITICALITY_CHOICES, default="high")
    owner = models.ForeignKey("core.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="owned_business_functions")
    rto_hours = models.PositiveIntegerField(default=0)
    rpo_hours = models.PositiveIntegerField(default=0)
    dependencies = models.ManyToManyField("self", blank=True, symmetrical=False, related_name="depended_on_by")
    is_demo = models.BooleanField(default=False)

    class Meta:
        ordering = ["name"]
        constraints = [models.UniqueConstraint(fields=["organization", "name"], name="uniq_business_function_org_name")]
        indexes = [models.Index(fields=["organization", "criticality"])]

    def __str__(self):
        return self.name

class BusinessImpactAnalysis(TenantModel):
    business_function = models.ForeignKey(BusinessFunction, on_delete=models.CASCADE, related_name="impact_analyses")
    impact_level = models.CharField(max_length=20, choices=IMPACT_LEVEL_CHOICES, default="high")
    financial_impact = models.DecimalField(max_digits=18, decimal_places=2, default=Decimal("0.00"))
    operational_impact = models.TextField(blank=True)
    rto_hours = models.PositiveIntegerField(default=0)
    rpo_hours = models.PositiveIntegerField(default=0)
    assumptions = models.TextField(blank=True)
    reviewed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["business_function", "impact_level"])]

class ContinuityPlan(TenantModel):
    business_function = models.ForeignKey(BusinessFunction, on_delete=models.CASCADE, related_name="continuity_plans")
    title = models.CharField(max_length=180)
    version = models.CharField(max_length=30, default="1.0")
    status = models.CharField(max_length=30, choices=PLAN_STATUS_CHOICES, default="draft")
    strategy = models.TextField(blank=True)
    objectives = models.TextField(blank=True)
    review_date = models.DateField(null=True, blank=True)
    approved_by = models.ForeignKey("core.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="approved_continuity_plans")
    approved_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [models.UniqueConstraint(fields=["organization", "business_function", "version"], name="uniq_continuity_plan_version")]
        indexes = [models.Index(fields=["organization", "status"]), models.Index(fields=["review_date"])]
