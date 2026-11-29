import csv
import json

from django.contrib.auth import get_user_model
from django.http import HttpResponse
from django_ratelimit.decorators import ratelimit
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import status, viewsets
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.generics import CreateAPIView
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView
from django.utils.decorators import method_decorator
from .audit import record_audit
from .models import AuditLog, Department, Organization, ROLE_CHOICES
from .permissions import AuditorReadOnly, RoleBasedPermission
from .serializers import AuditLogSerializer, ChangePasswordSerializer, DepartmentSerializer, OrganizationSerializer, RegisterSerializer, RoleCatalogSerializer, UserSerializer

User = get_user_model()

class TenantViewSetMixin:
    def get_queryset(self):
        queryset = super().get_queryset()
        user = self.request.user
        if user.role == "super_admin" or user.is_superuser:
            return queryset
        return queryset.filter(organization=self.request.organization)

    def perform_create(self, serializer):
        organization = self.request.organization or self.request.user.organization
        instance = serializer.save(organization=organization, created_by=self.request.user)
        record_audit(self.request, "create", instance.__class__._meta.model_name, instance.pk, {"is_demo": instance.is_demo}, instance.is_demo)

    def perform_update(self, serializer):
        instance = serializer.save()
        record_audit(self.request, "update", instance.__class__._meta.model_name, instance.pk, {"is_demo": instance.is_demo}, instance.is_demo)

    def perform_destroy(self, instance):
        record_audit(self.request, "delete", instance.__class__._meta.model_name, instance.pk, {}, instance.is_demo)
        instance.delete()

class RegisterView(CreateAPIView):
    permission_classes = [AllowAny]
    serializer_class = RegisterSerializer

    @method_decorator(ratelimit(key="ip", rate="10/h", method="POST", block=True))
    def dispatch(self, request, *args, **kwargs):
        return super().dispatch(request, *args, **kwargs)

class MeView(viewsets.GenericViewSet):
    permission_classes = [IsAuthenticated]
    serializer_class = UserSerializer

    def get_queryset(self):
        return User.objects.none()

    def list(self, request):
        return Response(UserSerializer(request.user, context={"request": request}).data)

    @action(detail=False, methods=["patch"])
    def profile(self, request):
        serializer = UserSerializer(request.user, data=request.data, partial=True, context={"request": request})
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    @action(detail=False, methods=["post"], url_path="change-password")
    def change_password(self, request):
        serializer = ChangePasswordSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        request.user.set_password(serializer.validated_data["new_password"])
        request.user.save(update_fields=["password"])
        record_audit(request, "change_password", "user", request.user.pk, {}, False)
        return Response({"detail": "Password changed successfully."})

class UserViewSet(TenantViewSetMixin, viewsets.ModelViewSet):
    serializer_class = UserSerializer
    permission_classes = [RoleBasedPermission]
    filterset_fields = ["role", "department", "is_active"]
    search_fields = ["username", "email", "first_name", "last_name"]
    ordering_fields = ["username", "date_joined", "role"]
    allowed_roles = {"super_admin", "incident_commander", "incident_manager", "business_continuity_manager", "department_manager", "auditor"}
    write_roles = {"super_admin", "incident_commander", "incident_manager"}

    def get_queryset(self):
        if self.request.user.role == "super_admin" or self.request.user.is_superuser:
            return User.objects.all()
        return User.objects.filter(organization=self.request.organization)

    def perform_create(self, serializer):
        instance = serializer.save(organization=self.request.organization)
        record_audit(self.request, "create", "user", instance.pk, {}, False)

    def perform_update(self, serializer):
        instance = serializer.save()
        record_audit(self.request, "update", "user", instance.pk, {}, instance.is_demo)

class OrganizationViewSet(viewsets.ModelViewSet):
    serializer_class = OrganizationSerializer
    permission_classes = [RoleBasedPermission]
    search_fields = ["name", "slug"]
    allowed_roles = {"super_admin", "incident_commander", "incident_manager", "business_continuity_manager", "department_manager", "auditor"}
    write_roles = {"super_admin", "incident_commander", "incident_manager"}

    def get_queryset(self):
        if self.request.user.role == "super_admin" or self.request.user.is_superuser:
            return Organization.objects.all()
        return Organization.objects.filter(pk=self.request.user.organization_id)

    @action(detail=False, methods=["get", "patch"], url_path="current")
    def current(self, request):
        organization = request.organization or request.user.organization
        if not organization:
            return Response({"detail": "No organization is assigned to this account."}, status=status.HTTP_404_NOT_FOUND)
        if request.method == "PATCH":
            serializer = self.get_serializer(organization, data=request.data, partial=True)
            serializer.is_valid(raise_exception=True)
            serializer.save()
            record_audit(request, "update", "organization", organization.pk, {}, False)
            return Response(serializer.data)
        return Response(self.get_serializer(organization).data)

class DepartmentViewSet(TenantViewSetMixin, viewsets.ModelViewSet):
    serializer_class = DepartmentSerializer
    permission_classes = [RoleBasedPermission]
    filterset_fields = ["name", "manager"]
    search_fields = ["name", "code", "description"]
    ordering_fields = ["name", "created_at"]
    allowed_roles = {"super_admin", "incident_commander", "incident_manager", "business_continuity_manager", "department_manager", "auditor"}
    write_roles = {"super_admin", "incident_commander", "incident_manager", "business_continuity_manager"}

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return self.serializer_class.Meta.model.objects.none()
        return Department.objects.filter(organization=self.request.organization).select_related("manager")

class AuditLogViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = AuditLogSerializer
    permission_classes = [AuditorReadOnly]
    filterset_fields = ["action", "entity_type", "user"]
    search_fields = ["action", "entity_type", "entity_id"]
    ordering_fields = ["created_at"]
    allowed_roles = {"super_admin", "incident_commander", "incident_manager", "auditor", "business_continuity_manager", "department_manager"}

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return self.serializer_class.Meta.model.objects.none()
        return AuditLog.objects.filter(organization=self.request.organization).select_related("user")

    @action(detail=False, methods=["get"], url_path="export")
    def export(self, request):
        queryset = self.filter_queryset(self.get_queryset())
        count = queryset.count()
        response = HttpResponse(content_type="text/csv; charset=utf-8")
        response["Content-Disposition"] = 'attachment; filename="incidentcommand-audit-log.csv"'
        writer = csv.writer(response)
        writer.writerow(["id", "created_at", "user", "action", "entity_type", "entity_id", "ip_address", "metadata", "is_demo"])
        for entry in queryset.iterator():
            writer.writerow([
                entry.pk,
                entry.created_at.isoformat(),
                entry.user.username if entry.user else "",
                entry.action,
                entry.entity_type,
                entry.entity_id,
                entry.ip_address or "",
                json.dumps(entry.metadata, sort_keys=True),
                entry.is_demo,
            ])
        record_audit(request, "export", "auditlog", "", {"count": count}, False)
        return response

@extend_schema(responses=OpenApiTypes.OBJECT)
@api_view(["GET"])
@permission_classes([IsAuthenticated])
def role_catalog(request):
    return Response(RoleCatalogSerializer({"roles": [{"value": value, "label": label} for value, label in ROLE_CHOICES]}).data)

@method_decorator(ratelimit(key="ip", rate="20/m", method="POST", block=True), name="post")
class RateLimitedTokenView(TokenObtainPairView):
    pass
