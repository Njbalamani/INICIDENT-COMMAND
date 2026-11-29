from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers
from apps.core.serializers import TenantSerializerMixin
from .models import PostIncidentReview, CorrectiveAction, REVIEW_STATUS_CHOICES, ACTION_TYPE_CHOICES, ACTION_STATUS_CHOICES, ACTION_PRIORITY_CHOICES

class PostIncidentReviewSerializer(TenantSerializerMixin, serializers.ModelSerializer):
    incident_number = serializers.CharField(source="incident.number", read_only=True)
    incident_title = serializers.CharField(source="incident.title", read_only=True)
    status_choices = serializers.SerializerMethodField()

    class Meta:
        model = PostIncidentReview
        fields = ["id", "incident", "incident_number", "incident_title", "status", "status_choices", "root_cause", "impact_assessment", "timeline_reconstruction", "lessons_learned", "recommendations", "final_report", "created_by", "completed_at", "approved_by", "approved_at", "is_demo", "created_at", "updated_at"]
        read_only_fields = ["id", "incident_number", "incident_title", "status_choices", "created_by", "completed_at", "approved_by", "approved_at", "is_demo", "created_at", "updated_at"]

    @extend_schema_field(OpenApiTypes.STR)
    def get_status_choices(self, obj):
        return [{"value": value, "label": label} for value, label in REVIEW_STATUS_CHOICES]

    def validate_incident(self, value):
        request = self.context.get("request")
        if value and request and request.organization and value.organization_id != request.organization.id:
            raise serializers.ValidationError("Incident must belong to the current organization.")
        return value

class CorrectiveActionSerializer(TenantSerializerMixin, serializers.ModelSerializer):
    assigned_to_name = serializers.CharField(source="assigned_to.username", read_only=True)
    action_type_choices = serializers.SerializerMethodField()
    status_choices = serializers.SerializerMethodField()
    priority_choices = serializers.SerializerMethodField()

    class Meta:
        model = CorrectiveAction
        fields = ["id", "incident", "review", "title", "description", "action_type", "action_type_choices", "priority", "priority_choices", "status", "status_choices", "assigned_to", "assigned_to_name", "due_at", "completed_at", "verified_by", "is_demo", "created_at", "updated_at"]
        read_only_fields = ["id", "assigned_to_name", "action_type_choices", "status_choices", "priority_choices", "completed_at", "verified_by", "is_demo", "created_at", "updated_at"]

    @extend_schema_field(OpenApiTypes.STR)
    def get_action_type_choices(self, obj):
        return [{"value": value, "label": label} for value, label in ACTION_TYPE_CHOICES]

    @extend_schema_field(OpenApiTypes.STR)
    def get_status_choices(self, obj):
        return [{"value": value, "label": label} for value, label in ACTION_STATUS_CHOICES]

    @extend_schema_field(OpenApiTypes.STR)
    def get_priority_choices(self, obj):
        return [{"value": value, "label": label} for value, label in ACTION_PRIORITY_CHOICES]

    def validate_incident(self, value):
        request = self.context.get("request")
        if value and request and request.organization and value.organization_id != request.organization.id:
            raise serializers.ValidationError("Incident must belong to the current organization.")
        return value

    def validate_assigned_to(self, value):
        request = self.context.get("request")
        if value and request and request.organization and value.organization_id != request.organization.id:
            raise serializers.ValidationError("Assigned user must belong to the current organization.")
        return value
