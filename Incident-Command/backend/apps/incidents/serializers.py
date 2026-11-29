from django.conf import settings
from django.urls import reverse
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers
from apps.core.models import Department, User
from apps.core.serializers import TenantSerializerMixin
from .models import Escalation, Incident, IncidentAssignment, IncidentCategory, IncidentComment, IncidentEvidence, IncidentTimeline, ResponseChecklist, ResponseTask, SEVERITY_CHOICES, STATUS_CHOICES, PRIORITY_CHOICES, ASSIGNMENT_ROLE_CHOICES

class IncidentCategorySerializer(TenantSerializerMixin, serializers.ModelSerializer):
    class Meta:
        model = IncidentCategory
        fields = ["id", "name", "code", "description", "is_active", "is_demo", "created_at", "updated_at"]
        read_only_fields = ["id", "is_demo", "created_at", "updated_at"]

class IncidentSerializer(TenantSerializerMixin, serializers.ModelSerializer):
    number = serializers.CharField(read_only=True)
    category_name = serializers.CharField(source="category.name", read_only=True)
    department_name = serializers.CharField(source="department.name", read_only=True)
    owner_name = serializers.CharField(source="owner.username", read_only=True)
    severity_label = serializers.CharField(source="get_severity_display", read_only=True)
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    evidence_count = serializers.IntegerField(source="evidence.count", read_only=True)
    task_count = serializers.IntegerField(source="response_tasks.count", read_only=True)
    severity_choices = serializers.SerializerMethodField()
    status_choices = serializers.SerializerMethodField()

    class Meta:
        model = Incident
        fields = [
            "id", "number", "title", "description", "category", "category_name", "severity", "severity_label",
            "status", "status_label", "location", "department", "department_name", "owner", "owner_name",
            "reported_at", "acknowledged_at", "contained_at", "resolved_at", "closed_at", "resolution",
            "closure_approved_by", "evidence_count", "task_count", "is_demo", "created_at", "updated_at",
            "severity_choices", "status_choices",
        ]
        read_only_fields = ["id", "number", "is_demo", "created_at", "updated_at", "acknowledged_at", "contained_at", "resolved_at", "closed_at", "closure_approved_by"]

    @extend_schema_field(OpenApiTypes.STR)
    def get_severity_choices(self, obj):
        return [{"value": value, "label": label} for value, label in SEVERITY_CHOICES]

    @extend_schema_field(OpenApiTypes.STR)
    def get_status_choices(self, obj):
        return [{"value": value, "label": label} for value, label in STATUS_CHOICES]

    def validate_category(self, value):
        request = self.context.get("request")
        if value and request and request.organization and value.organization_id != request.organization.id:
            raise serializers.ValidationError("Category must belong to the current organization.")
        return value

    def validate_department(self, value):
        request = self.context.get("request")
        if value and request and request.organization and value.organization_id != request.organization.id:
            raise serializers.ValidationError("Department must belong to the current organization.")
        return value

    def validate_owner(self, value):
        request = self.context.get("request")
        if value and request and request.organization and value.organization_id != request.organization.id:
            raise serializers.ValidationError("Owner must belong to the current organization.")
        return value

class IncidentEvidenceSerializer(TenantSerializerMixin, serializers.ModelSerializer):
    file = serializers.FileField(write_only=True)
    uploaded_by_name = serializers.CharField(source="uploaded_by.username", read_only=True)
    size_bytes = serializers.SerializerMethodField()
    download_url = serializers.SerializerMethodField()

    class Meta:
        model = IncidentEvidence
        fields = ["id", "incident", "file", "file_name", "description", "uploaded_by", "uploaded_by_name", "size_bytes", "download_url", "is_demo", "created_at"]
        read_only_fields = ["id", "file_name", "uploaded_by_name", "size_bytes", "download_url", "is_demo", "created_at"]

    @extend_schema_field(OpenApiTypes.STR)
    def get_download_url(self, obj):
        return reverse("incidentevidence-download", kwargs={"pk": obj.pk})

    @extend_schema_field(OpenApiTypes.STR)
    def get_size_bytes(self, obj):
        try:
            return obj.file.size
        except (OSError, ValueError):
            return 0

    def validate_file(self, value):
        max_bytes = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024
        if value.size > max_bytes:
            raise serializers.ValidationError(f"File exceeds the {settings.MAX_UPLOAD_SIZE_MB} MB limit.")
        forbidden = {".exe", ".bat", ".cmd", ".sh", ".ps1", ".dll", ".msi"}
        extension = "." + value.name.rsplit(".", 1)[-1].lower() if "." in value.name else ""
        if extension in forbidden:
            raise serializers.ValidationError("This file type is not permitted.")
        return value

class IncidentTimelineSerializer(TenantSerializerMixin, serializers.ModelSerializer):
    actor_name = serializers.CharField(source="actor.username", read_only=True)

    class Meta:
        model = IncidentTimeline
        fields = ["id", "incident", "event_type", "title", "description", "actor", "actor_name", "occurred_at", "is_demo", "created_at"]
        read_only_fields = ["id", "actor_name", "is_demo", "created_at"]

class IncidentCommentSerializer(TenantSerializerMixin, serializers.ModelSerializer):
    author_name = serializers.CharField(source="author.username", read_only=True)

    class Meta:
        model = IncidentComment
        fields = ["id", "incident", "body", "author", "author_name", "edited_at", "is_demo", "created_at", "updated_at"]
        read_only_fields = ["id", "author", "author_name", "edited_at", "is_demo", "created_at", "updated_at"]

class IncidentAssignmentSerializer(TenantSerializerMixin, serializers.ModelSerializer):
    user_name = serializers.CharField(source="user.username", read_only=True)
    role_label = serializers.CharField(source="get_role_display", read_only=True)
    role_choices = serializers.SerializerMethodField()

    class Meta:
        model = IncidentAssignment
        fields = ["id", "incident", "user", "user_name", "role", "role_label", "role_choices", "status", "assigned_by", "assigned_at", "accepted_at", "is_demo", "created_at"]
        read_only_fields = ["id", "user_name", "role_label", "role_choices", "assigned_by", "assigned_at", "accepted_at", "is_demo", "created_at"]

    @extend_schema_field(OpenApiTypes.STR)
    def get_role_choices(self, obj):
        return [{"value": value, "label": label} for value, label in ASSIGNMENT_ROLE_CHOICES]

    def validate_user(self, value):
        request = self.context.get("request")
        if value and request and request.organization and value.organization_id != request.organization.id:
            raise serializers.ValidationError("Assigned user must belong to the current organization.")
        return value

class ResponseTaskSerializer(TenantSerializerMixin, serializers.ModelSerializer):
    assigned_to_name = serializers.CharField(source="assigned_to.username", read_only=True)
    priority_choices = serializers.SerializerMethodField()

    class Meta:
        model = ResponseTask
        fields = [
            "id", "incident", "assignment", "title", "description", "priority", "priority_choices", "status",
            "assigned_to", "assigned_to_name", "due_at", "started_at", "completed_at", "is_demo", "created_at", "updated_at",
        ]
        read_only_fields = ["id", "assigned_to_name", "priority_choices", "started_at", "completed_at", "is_demo", "created_at", "updated_at"]

    @extend_schema_field(OpenApiTypes.STR)
    def get_priority_choices(self, obj):
        return [{"value": value, "label": label} for value, label in PRIORITY_CHOICES]

    def validate_assigned_to(self, value):
        request = self.context.get("request")
        if value and request and request.organization and value.organization_id != request.organization.id:
            raise serializers.ValidationError("Assigned user must belong to the current organization.")
        return value

class ResponseChecklistSerializer(TenantSerializerMixin, serializers.ModelSerializer):
    completed_by_name = serializers.CharField(source="completed_by.username", read_only=True)

    class Meta:
        model = ResponseChecklist
        fields = ["id", "incident", "title", "description", "items", "is_done", "completed_by", "completed_by_name", "completed_at", "sort_order", "is_demo", "created_at"]
        read_only_fields = ["id", "completed_by_name", "completed_at", "is_demo", "created_at"]

    def validate_items(self, value):
        if not isinstance(value, list):
            raise serializers.ValidationError("Items must be a list.")
        for item in value:
            if not isinstance(item, dict) or not isinstance(item.get("text"), str) or not isinstance(item.get("done", False), bool):
                raise serializers.ValidationError("Each item needs a text string and boolean done value.")
        return value

class EscalationSerializer(TenantSerializerMixin, serializers.ModelSerializer):
    initiated_by_name = serializers.CharField(source="initiated_by.username", read_only=True)

    class Meta:
        model = Escalation
        fields = ["id", "incident", "from_level", "to_level", "reason", "initiated_by", "initiated_by_name", "is_demo", "created_at"]
        read_only_fields = ["id", "initiated_by_name", "is_demo", "created_at"]

class ChoiceSerializer(serializers.Serializer):
    value = serializers.CharField()
    label = serializers.CharField()
