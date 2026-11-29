from django.utils import timezone
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from apps.core.audit import record_audit
from apps.core.permissions import RoleBasedPermission
from apps.core.views import TenantViewSetMixin
from .models import PostIncidentReview, CorrectiveAction
from .serializers import PostIncidentReviewSerializer, CorrectiveActionSerializer

REVIEW_READ = {"super_admin", "incident_commander", "incident_manager", "response_team_member", "business_continuity_manager", "department_manager", "auditor"}
REVIEW_WRITE = REVIEW_READ - {"auditor"}

class PostIncidentReviewViewSet(TenantViewSetMixin, viewsets.ModelViewSet):
    serializer_class = PostIncidentReviewSerializer
    permission_classes = [RoleBasedPermission]
    filterset_fields = ["incident", "status"]
    search_fields = ["root_cause", "impact_assessment", "lessons_learned", "recommendations", "incident__title"]
    ordering_fields = ["created_at", "completed_at"]
    allowed_roles = REVIEW_READ
    write_roles = REVIEW_WRITE

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return self.serializer_class.Meta.model.objects.none()
        return PostIncidentReview.objects.filter(organization=self.request.organization).select_related("incident", "created_by", "approved_by")

    def perform_create(self, serializer):
        review = serializer.save(created_by=self.request.user)
        record_audit(self.request, "create", "post_incident_review", review.pk, {}, review.is_demo)

    @action(detail=True, methods=["post"])
    def complete(self, request, pk=None):
        review = self.get_object()
        review.status = "completed"
        review.completed_at = timezone.now()
        review.final_report = request.data.get("final_report", review.final_report)
        review.save(update_fields=["status", "completed_at", "final_report", "updated_at"])
        record_audit(request, "complete", "post_incident_review", review.pk, {}, review.is_demo)
        return Response(self.get_serializer(review).data)

    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        review = self.get_object()
        if request.user.role not in {"super_admin", "incident_commander", "incident_manager"} and not request.user.is_superuser:
            return Response({"detail": "Only commanders and managers may approve reviews."}, status=403)
        review.status = "approved"
        review.approved_by = request.user
        review.approved_at = timezone.now()
        review.save(update_fields=["status", "approved_by", "approved_at", "updated_at"])
        record_audit(request, "approve", "post_incident_review", review.pk, {}, review.is_demo)
        return Response(self.get_serializer(review).data)

class CorrectiveActionViewSet(TenantViewSetMixin, viewsets.ModelViewSet):
    serializer_class = CorrectiveActionSerializer
    permission_classes = [RoleBasedPermission]
    filterset_fields = ["incident", "review", "action_type", "status", "priority", "assigned_to"]
    search_fields = ["title", "description"]
    ordering_fields = ["due_at", "created_at", "priority"]
    allowed_roles = REVIEW_READ
    write_roles = REVIEW_WRITE

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return self.serializer_class.Meta.model.objects.none()
        return CorrectiveAction.objects.filter(organization=self.request.organization).select_related("incident", "review", "assigned_to")

    @action(detail=True, methods=["post"])
    def complete(self, request, pk=None):
        action = self.get_object()
        action.status = "completed"
        action.completed_at = timezone.now()
        action.save(update_fields=["status", "completed_at", "updated_at"])
        record_audit(request, "complete", "corrective_action", action.pk, {}, action.is_demo)
        return Response(self.get_serializer(action).data)

    @action(detail=True, methods=["post"])
    def verify(self, request, pk=None):
        action = self.get_object()
        if request.user.role not in {"super_admin", "incident_commander", "incident_manager", "auditor"} and not request.user.is_superuser:
            return Response({"detail": "Only commanders, managers, and auditors may verify actions."}, status=403)
        action.status = "verified"
        action.verified_by = request.user
        action.save(update_fields=["status", "verified_by", "updated_at"])
        record_audit(request, "verify", "corrective_action", action.pk, {}, action.is_demo)
        return Response(self.get_serializer(action).data)
