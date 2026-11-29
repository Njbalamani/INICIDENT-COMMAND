from django.utils import timezone
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from apps.core.audit import record_audit
from apps.core.permissions import RoleBasedPermission
from apps.core.views import TenantViewSetMixin
from .models import BusinessFunction, BusinessImpactAnalysis, ContinuityPlan
from .serializers import BusinessFunctionSerializer, BusinessImpactAnalysisSerializer, ContinuityPlanSerializer

CONTINUITY_READ = {"super_admin", "incident_commander", "incident_manager", "business_continuity_manager", "department_manager", "auditor"}
CONTINUITY_WRITE = CONTINUITY_READ - {"auditor"}

class BusinessFunctionViewSet(TenantViewSetMixin, viewsets.ModelViewSet):
    serializer_class = BusinessFunctionSerializer
    permission_classes = [RoleBasedPermission]
    filterset_fields = ["criticality", "owner"]
    search_fields = ["name", "code", "description"]
    ordering_fields = ["name", "criticality", "created_at"]
    allowed_roles = CONTINUITY_READ
    write_roles = CONTINUITY_WRITE

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return self.serializer_class.Meta.model.objects.none()
        return BusinessFunction.objects.filter(organization=self.request.organization).prefetch_related("dependencies")

class BusinessImpactAnalysisViewSet(TenantViewSetMixin, viewsets.ModelViewSet):
    serializer_class = BusinessImpactAnalysisSerializer
    permission_classes = [RoleBasedPermission]
    filterset_fields = ["business_function", "impact_level"]
    search_fields = ["business_function__name", "operational_impact", "assumptions"]
    ordering_fields = ["created_at", "reviewed_at", "rto_hours", "rpo_hours"]
    allowed_roles = CONTINUITY_READ
    write_roles = CONTINUITY_WRITE

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return self.serializer_class.Meta.model.objects.none()
        return BusinessImpactAnalysis.objects.filter(organization=self.request.organization).select_related("business_function")

class ContinuityPlanViewSet(TenantViewSetMixin, viewsets.ModelViewSet):
    serializer_class = ContinuityPlanSerializer
    permission_classes = [RoleBasedPermission]
    filterset_fields = ["business_function", "status"]
    search_fields = ["title", "strategy", "objectives"]
    ordering_fields = ["review_date", "created_at", "version"]
    allowed_roles = CONTINUITY_READ
    write_roles = CONTINUITY_WRITE

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return self.serializer_class.Meta.model.objects.none()
        return ContinuityPlan.objects.filter(organization=self.request.organization).select_related("business_function", "approved_by")

    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        plan = self.get_object()
        if request.user.role not in {"super_admin", "business_continuity_manager", "incident_commander"} and not request.user.is_superuser:
            return Response({"detail": "Only continuity managers and commanders may approve plans."}, status=403)
        plan.status = "approved"
        plan.approved_by = request.user
        plan.approved_at = timezone.now()
        plan.save(update_fields=["status", "approved_by", "approved_at", "updated_at"])
        record_audit(request, "approve", "continuity_plan", plan.pk, {"version": plan.version}, plan.is_demo)
        return Response(self.get_serializer(plan).data)
