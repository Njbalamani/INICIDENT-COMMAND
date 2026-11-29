from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers
from apps.core.serializers import TenantSerializerMixin
from .models import RecoveryPlan, RecoveryTask, RecoveryExercise, RecoveryReport, PLAN_STATUS_CHOICES, TASK_PRIORITY_CHOICES, TASK_STATUS_CHOICES, EXERCISE_STATUS_CHOICES

class RecoveryPlanSerializer(TenantSerializerMixin, serializers.ModelSerializer):
    owner_name = serializers.CharField(source="owner.username", read_only=True)
    continuity_plan_name = serializers.CharField(source="continuity_plan.title", read_only=True)
    task_count = serializers.IntegerField(source="tasks.count", read_only=True)
    status_choices = serializers.SerializerMethodField()

    class Meta:
        model = RecoveryPlan
        fields = ["id", "title", "description", "status", "status_choices", "owner", "owner_name", "continuity_plan", "continuity_plan_name", "last_tested_at", "task_count", "is_demo", "created_at", "updated_at"]
        read_only_fields = ["id", "owner_name", "continuity_plan_name", "task_count", "status_choices", "is_demo", "created_at", "updated_at"]

    @extend_schema_field(OpenApiTypes.STR)
    def get_status_choices(self, obj):
        return [{"value": value, "label": label} for value, label in PLAN_STATUS_CHOICES]

class RecoveryTaskSerializer(TenantSerializerMixin, serializers.ModelSerializer):
    assigned_to_name = serializers.CharField(source="assigned_to.username", read_only=True)
    priority_choices = serializers.SerializerMethodField()
    status_choices = serializers.SerializerMethodField()

    class Meta:
        model = RecoveryTask
        fields = ["id", "recovery_plan", "title", "description", "priority", "priority_choices", "status", "status_choices", "assigned_to", "assigned_to_name", "progress", "due_at", "started_at", "completed_at", "notes", "is_demo", "created_at", "updated_at"]
        read_only_fields = ["id", "assigned_to_name", "priority_choices", "status_choices", "started_at", "completed_at", "is_demo", "created_at", "updated_at"]

    @extend_schema_field(OpenApiTypes.STR)
    def get_priority_choices(self, obj):
        return [{"value": value, "label": label} for value, label in TASK_PRIORITY_CHOICES]

    @extend_schema_field(OpenApiTypes.STR)
    def get_status_choices(self, obj):
        return [{"value": value, "label": label} for value, label in TASK_STATUS_CHOICES]

class RecoveryExerciseSerializer(TenantSerializerMixin, serializers.ModelSerializer):
    recovery_plan_name = serializers.CharField(source="recovery_plan.title", read_only=True)
    status_choices = serializers.SerializerMethodField()

    class Meta:
        model = RecoveryExercise
        fields = ["id", "recovery_plan", "recovery_plan_name", "title", "scheduled_at", "conducted_at", "status", "status_choices", "results", "report", "is_demo", "created_at", "updated_at"]
        read_only_fields = ["id", "recovery_plan_name", "status_choices", "is_demo", "created_at", "updated_at"]

    @extend_schema_field(OpenApiTypes.STR)
    def get_status_choices(self, obj):
        return [{"value": value, "label": label} for value, label in EXERCISE_STATUS_CHOICES]

class RecoveryReportSerializer(TenantSerializerMixin, serializers.ModelSerializer):
    recovery_plan_name = serializers.CharField(source="recovery_plan.title", read_only=True)
    prepared_by_name = serializers.CharField(source="prepared_by.username", read_only=True)

    class Meta:
        model = RecoveryReport
        fields = ["id", "recovery_plan", "recovery_plan_name", "exercise", "title", "summary", "findings", "recommendations", "prepared_by", "prepared_by_name", "published_at", "is_demo", "created_at", "updated_at"]
        read_only_fields = ["id", "recovery_plan_name", "prepared_by_name", "is_demo", "created_at", "updated_at"]
