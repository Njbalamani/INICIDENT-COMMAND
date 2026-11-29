from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers
from apps.core.serializers import TenantSerializerMixin
from .models import Communication, CommunicationTemplate, Notification, NotificationPreference, CHANNEL_CHOICES, AUDIENCE_CHOICES, STATUS_CHOICES, NOTIFICATION_CATEGORY_CHOICES, NOTIFICATION_SEVERITY_CHOICES

class CommunicationTemplateSerializer(TenantSerializerMixin, serializers.ModelSerializer):
    channel_choices = serializers.SerializerMethodField()
    audience_choices = serializers.SerializerMethodField()

    class Meta:
        model = CommunicationTemplate
        fields = ["id", "name", "subject", "body", "channel", "channel_choices", "audience", "audience_choices", "is_active", "is_demo", "created_at", "updated_at"]
        read_only_fields = ["id", "channel_choices", "audience_choices", "is_demo", "created_at", "updated_at"]

    @extend_schema_field(OpenApiTypes.STR)
    def get_channel_choices(self, obj):
        return [{"value": value, "label": label} for value, label in CHANNEL_CHOICES]

    @extend_schema_field(OpenApiTypes.STR)
    def get_audience_choices(self, obj):
        return [{"value": value, "label": label} for value, label in AUDIENCE_CHOICES]

class CommunicationSerializer(TenantSerializerMixin, serializers.ModelSerializer):
    incident_number = serializers.CharField(source="incident.number", read_only=True)
    created_by_name = serializers.CharField(source="created_by.username", read_only=True)
    channel_choices = serializers.SerializerMethodField()
    audience_choices = serializers.SerializerMethodField()

    class Meta:
        model = Communication
        fields = ["id", "incident", "incident_number", "channel", "channel_choices", "audience", "audience_choices", "subject", "body", "status", "created_by", "created_by_name", "sent_at", "is_demo", "created_at", "updated_at"]
        read_only_fields = ["id", "incident_number", "channel_choices", "audience_choices", "created_by_name", "sent_at", "is_demo", "created_at", "updated_at"]

    @extend_schema_field(OpenApiTypes.STR)
    def get_channel_choices(self, obj):
        return [{"value": value, "label": label} for value, label in CHANNEL_CHOICES]

    @extend_schema_field(OpenApiTypes.STR)
    def get_audience_choices(self, obj):
        return [{"value": value, "label": label} for value, label in AUDIENCE_CHOICES]

    def validate(self, attrs):
        attrs = super().validate(attrs)
        audience = attrs.get("audience", getattr(self.instance, "audience", None))
        incident = attrs.get("incident", getattr(self.instance, "incident", None))
        if audience in {"department", "incident_team"} and not incident:
            raise serializers.ValidationError("An incident is required for department and incident team audiences.")
        request = self.context.get("request")
        if incident and request and request.organization and incident.organization_id != request.organization.id:
            raise serializers.ValidationError("Incident must belong to the current organization.")
        return attrs

class NotificationSerializer(serializers.ModelSerializer):
    incident_number = serializers.CharField(source="incident.number", read_only=True)
    category_choices = serializers.SerializerMethodField()
    severity_choices = serializers.SerializerMethodField()

    class Meta:
        model = Notification
        fields = ["id", "user", "incident", "incident_number", "title", "body", "category", "category_choices", "severity", "severity_choices", "is_read", "read_at", "visible", "email_sent", "sent_at", "is_demo", "created_at"]
        read_only_fields = ["id", "incident_number", "category_choices", "severity_choices", "read_at", "visible", "email_sent", "sent_at", "is_demo", "created_at"]

    @extend_schema_field(OpenApiTypes.STR)
    def get_category_choices(self, obj):
        return [{"value": value, "label": label} for value, label in NOTIFICATION_CATEGORY_CHOICES]

    @extend_schema_field(OpenApiTypes.STR)
    def get_severity_choices(self, obj):
        return [{"value": value, "label": label} for value, label in NOTIFICATION_SEVERITY_CHOICES]

class NotificationPreferenceSerializer(serializers.ModelSerializer):
    category_choices = serializers.SerializerMethodField()

    class Meta:
        model = NotificationPreference
        fields = [
            "id", "user", "in_app_enabled", "email_enabled", "incident", "task", "escalation",
            "continuity", "recovery", "system", "category_choices", "updated_at",
        ]
        read_only_fields = ["id", "user", "category_choices", "updated_at"]

    @extend_schema_field(OpenApiTypes.STR)
    def get_category_choices(self, obj):
        return [{"value": value, "label": label} for value, label in NOTIFICATION_CATEGORY_CHOICES]
