from django.utils import timezone
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from apps.core.audit import record_audit
from apps.core.permissions import RoleBasedPermission
from apps.core.views import TenantViewSetMixin
from .models import RecoveryPlan, RecoveryTask, RecoveryExercise, RecoveryReport
from .serializers import RecoveryPlanSerializer, RecoveryTaskSerializer, RecoveryExerciseSerializer, RecoveryReportSerializer

RECOVERY_READ = {"super_admin", "incident_commander", "incident_manager", "business_continuity_manager", "department_manager", "auditor"}
RECOVERY_WRITE = RECOVERY_READ - {"auditor"}

class RecoveryPlanViewSet(TenantViewSetMixin, viewsets.ModelViewSet):
    serializer_class = RecoveryPlanSerializer
    permission_classes = [RoleBasedPermission]
    filterset_fields = ["status", "owner"]
    search_fields = ["title", "description"]
    ordering_fields = ["title", "created_at", "last_tested_at"]
    allowed_roles = RECOVERY_READ
    write_roles = RECOVERY_WRITE

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return self.serializer_class.Meta.model.objects.none()
        return RecoveryPlan.objects.filter(organization=self.request.organization).select_related("owner", "continuity_plan")

class RecoveryTaskViewSet(TenantViewSetMixin, viewsets.ModelViewSet):
    serializer_class = RecoveryTaskSerializer
    permission_classes = [RoleBasedPermission]
    filterset_fields = ["recovery_plan", "status", "priority", "assigned_to"]
    search_fields = ["title", "description", "notes"]
    ordering_fields = ["due_at", "created_at", "progress"]
    allowed_roles = RECOVERY_READ
    write_roles = RECOVERY_WRITE

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return self.serializer_class.Meta.model.objects.none()
        return RecoveryTask.objects.filter(organization=self.request.organization).select_related("recovery_plan", "assigned_to")

    def perform_update(self, serializer):
        task = serializer.save()
        if task.status == "in_progress" and not task.started_at:
            task.started_at = timezone.now()
        if task.status == "completed":
            task.completed_at = task.completed_at or timezone.now()
        task.save(update_fields=["started_at", "completed_at", "updated_at"])
        record_audit(self.request, "update", "recovery_task", task.pk, {"status": task.status, "progress": task.progress}, task.is_demo)

    @action(detail=True, methods=["post"])
    def complete(self, request, pk=None):
        task = self.get_object()
        task.status = "completed"
        task.progress = 100
        task.completed_at = task.completed_at or timezone.now()
        task.save(update_fields=["status", "progress", "completed_at", "updated_at"])
        record_audit(request, "complete", "recovery_task", task.pk, {}, task.is_demo)
        return Response(self.get_serializer(task).data)

class RecoveryExerciseViewSet(TenantViewSetMixin, viewsets.ModelViewSet):
    serializer_class = RecoveryExerciseSerializer
    permission_classes = [RoleBasedPermission]
    filterset_fields = ["recovery_plan", "status"]
    search_fields = ["title", "results", "report"]
    ordering_fields = ["scheduled_at", "conducted_at", "created_at"]
    allowed_roles = RECOVERY_READ
    write_roles = RECOVERY_WRITE

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return self.serializer_class.Meta.model.objects.none()
        return RecoveryExercise.objects.filter(organization=self.request.organization).select_related("recovery_plan")

    def perform_create(self, serializer):
        exercise = serializer.save(created_by=self.request.user)
        record_audit(self.request, "create", "recovery_exercise", exercise.pk, {}, exercise.is_demo)

    @action(detail=True, methods=["post"])
    def complete(self, request, pk=None):
        exercise = self.get_object()
        exercise.status = "completed"
        exercise.conducted_at = exercise.conducted_at or timezone.now()
        exercise.results = request.data.get("results", exercise.results)
        exercise.report = request.data.get("report", exercise.report)
        exercise.save(update_fields=["status", "conducted_at", "results", "report", "updated_at"])
        plan = exercise.recovery_plan
        plan.last_tested_at = exercise.conducted_at
        plan.save(update_fields=["last_tested_at", "updated_at"])
        record_audit(request, "complete", "recovery_exercise", exercise.pk, {}, exercise.is_demo)
        return Response(self.get_serializer(exercise).data)

class RecoveryReportViewSet(TenantViewSetMixin, viewsets.ModelViewSet):
    serializer_class = RecoveryReportSerializer
    permission_classes = [RoleBasedPermission]
    filterset_fields = ["recovery_plan", "exercise"]
    search_fields = ["title", "summary", "findings", "recommendations"]
    ordering_fields = ["created_at", "published_at"]
    allowed_roles = RECOVERY_READ
    write_roles = RECOVERY_WRITE

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return self.serializer_class.Meta.model.objects.none()
        return RecoveryReport.objects.filter(organization=self.request.organization).select_related("recovery_plan", "exercise", "prepared_by")

    def perform_create(self, serializer):
        report = serializer.save(prepared_by=self.request.user)
        record_audit(self.request, "create", "recovery_report", report.pk, {}, report.is_demo)

    @action(detail=True, methods=["post"])
    def publish(self, request, pk=None):
        report = self.get_object()
        report.published_at = timezone.now()
        report.save(update_fields=["published_at", "updated_at"])
        record_audit(request, "publish", "recovery_report", report.pk, {}, report.is_demo)
        return Response(self.get_serializer(report).data)
