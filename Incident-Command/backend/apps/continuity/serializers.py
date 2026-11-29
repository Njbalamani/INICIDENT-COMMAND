from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers
from apps.core.models import User
from apps.core.serializers import TenantSerializerMixin
from .models import BusinessFunction, BusinessImpactAnalysis, ContinuityPlan, CRITICALITY_CHOICES, IMPACT_LEVEL_CHOICES, PLAN_STATUS_CHOICES

class BusinessFunctionSerializer(TenantSerializerMixin, serializers.ModelSerializer):
    owner_name = serializers.CharField(source="owner.username", read_only=True)
    criticality_choices = serializers.SerializerMethodField()
    dependency_names = serializers.SerializerMethodField()

    class Meta:
        model = BusinessFunction
        fields = ["id", "name", "code", "description", "criticality", "criticality_choices", "owner", "owner_name", "rto_hours", "rpo_hours", "dependencies", "dependency_names", "is_demo", "created_at", "updated_at"]
        read_only_fields = ["id", "criticality_choices", "dependency_names", "is_demo", "created_at", "updated_at"]

    @extend_schema_field(OpenApiTypes.STR)
    def get_criticality_choices(self, obj):
        return [{"value": value, "label": label} for value, label in CRITICALITY_CHOICES]

    @extend_schema_field(OpenApiTypes.STR)
    def get_dependency_names(self, obj):
        return [item.name for item in obj.dependencies.all()]

    def validate_owner(self, value):
        request = self.context.get("request")
        if value and request and request.organization and value.organization_id != request.organization.id:
            raise serializers.ValidationError("Owner must belong to the current organization.")
        return value

    def validate_dependencies(self, value):
        request = self.context.get("request")
        if request and request.organization:
            for item in value:
                if item.organization_id != request.organization.id:
                    raise serializers.ValidationError("Dependencies must belong to the current organization.")
        return value

class BusinessImpactAnalysisSerializer(TenantSerializerMixin, serializers.ModelSerializer):
    business_function_name = serializers.CharField(source="business_function.name", read_only=True)
    impact_choices = serializers.SerializerMethodField()

    class Meta:
        model = BusinessImpactAnalysis
        fields = ["id", "business_function", "business_function_name", "impact_level", "impact_choices", "financial_impact", "operational_impact", "rto_hours", "rpo_hours", "assumptions", "reviewed_at", "is_demo", "created_at", "updated_at"]
        read_only_fields = ["id", "business_function_name", "impact_choices", "is_demo", "created_at", "updated_at"]

    @extend_schema_field(OpenApiTypes.STR)
    def get_impact_choices(self, obj):
        return [{"value": value, "label": label} for value, label in IMPACT_LEVEL_CHOICES]

    def validate_business_function(self, value):
        request = self.context.get("request")
        if value and request and request.organization and value.organization_id != request.organization.id:
            raise serializers.ValidationError("Business function must belong to the current organization.")
        return value

class ContinuityPlanSerializer(TenantSerializerMixin, serializers.ModelSerializer):
    business_function_name = serializers.CharField(source="business_function.name", read_only=True)
    approved_by_name = serializers.CharField(source="approved_by.username", read_only=True)
    status_choices = serializers.SerializerMethodField()

    class Meta:
        model = ContinuityPlan
        fields = ["id", "business_function", "business_function_name", "title", "version", "status", "status_choices", "strategy", "objectives", "review_date", "approved_by", "approved_by_name", "approved_at", "is_demo", "created_at", "updated_at"]
        read_only_fields = ["id", "business_function_name", "approved_by_name", "status_choices", "approved_at", "is_demo", "created_at", "updated_at"]

    @extend_schema_field(OpenApiTypes.STR)
    def get_status_choices(self, obj):
        return [{"value": value, "label": label} for value, label in PLAN_STATUS_CHOICES]

    def validate_business_function(self, value):
        request = self.context.get("request")
        if value and request and request.organization and value.organization_id != request.organization.id:
            raise serializers.ValidationError("Business function must belong to the current organization.")
        return value
