import mimetypes

from django.db.models import Q
from django.http import FileResponse
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import status, viewsets
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.response import Response
from apps.core.audit import record_audit
from apps.core.events import publish_event
from apps.core.models import User
from apps.core.permissions import RoleBasedPermission
from apps.core.views import TenantViewSetMixin
from apps.communications.models import Communication
from .models import Escalation, Incident, IncidentAssignment, IncidentCategory, IncidentComment, IncidentEvidence, IncidentTimeline, ResponseChecklist, ResponseTask, CATEGORY_DEFAULTS, PRIORITY_CHOICES, SEVERITY_CHOICES, STATUS_CHOICES, ASSIGNMENT_ROLE_CHOICES
from .serializers import ChoiceSerializer, EscalationSerializer, IncidentAssignmentSerializer, IncidentCategorySerializer, IncidentCommentSerializer, IncidentEvidenceSerializer, IncidentSerializer, IncidentTimelineSerializer, ResponseChecklistSerializer, ResponseTaskSerializer

INCIDENT_READ_ROLES = {"super_admin", "incident_commander", "incident_manager", "response_team_member", "business_continuity_manager", "department_manager", "auditor"}
INCIDENT_WRITE_ROLES = INCIDENT_READ_ROLES - {"auditor"}

def add_timeline(incident, request, event_type, title, description=""):
    return IncidentTimeline.objects.create(
        organization=incident.organization,
        incident=incident,
        event_type=event_type,
        title=title,
        description=description,
        actor=request.user if request.user.is_authenticated else None,
        created_by=request.user if request.user.is_authenticated else None,
        is_demo=incident.is_demo,
    )

def publish_incident(request, incident, event_type, message):
    publish_event(
        incident.organization.slug if incident.organization else None,
        incident.pk,
        event_type,
        message,
        {"id": incident.pk, "number": incident.number, "title": incident.title, "status": incident.status, "severity": incident.severity},
    )

class IncidentCategoryViewSet(TenantViewSetMixin, viewsets.ModelViewSet):
    serializer_class = IncidentCategorySerializer
    permission_classes = [RoleBasedPermission]
    filterset_fields = ["name", "is_active"]
    search_fields = ["name", "code", "description"]
    ordering_fields = ["name", "created_at"]
    allowed_roles = INCIDENT_READ_ROLES
    write_roles = {"super_admin", "incident_commander", "incident_manager"}

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return self.serializer_class.Meta.model.objects.none()
        return IncidentCategory.objects.filter(organization=self.request.organization)

class IncidentViewSet(TenantViewSetMixin, viewsets.ModelViewSet):
    serializer_class = IncidentSerializer
    permission_classes = [RoleBasedPermission]
    filterset_fields = ["status", "severity", "category", "department", "owner", "is_demo"]
    search_fields = ["number", "title", "description", "location"]
    ordering_fields = ["reported_at", "created_at", "updated_at", "severity", "status"]
    allowed_roles = INCIDENT_READ_ROLES
    write_roles = INCIDENT_WRITE_ROLES

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return self.serializer_class.Meta.model.objects.none()
        return Incident.objects.filter(organization=self.request.organization).select_related("category", "department", "owner").prefetch_related("evidence", "response_tasks")

    def perform_create(self, serializer):
        organization = self.request.organization or self.request.user.organization
        incident = serializer.save(organization=organization, created_by=self.request.user, owner=serializer.validated_data.get("owner") or self.request.user)
        add_timeline(incident, self.request, "created", "Incident reported", f"{incident.number} was reported as {incident.severity}.")
        record_audit(self.request, "create", "incident", incident.pk, {"number": incident.number}, incident.is_demo)
        publish_incident(self.request, incident, "incident.created", f"Incident {incident.number} was reported.")

    def perform_update(self, serializer):
        incident = serializer.save()
        add_timeline(incident, self.request, "updated", "Incident updated", "Incident details were updated.")
        record_audit(self.request, "update", "incident", incident.pk, {"status": incident.status}, incident.is_demo)
        publish_incident(self.request, incident, "incident.updated", f"Incident {incident.number} was updated.")

    @action(detail=True, methods=["post"])
    def acknowledge(self, request, pk=None):
        incident = self.get_object()
        if incident.status != "reported":
            return Response({"detail": "Only reported incidents can be acknowledged."}, status=status.HTTP_400_BAD_REQUEST)
        incident.status = "acknowledged"
        incident.acknowledged_at = timezone.now()
        incident.save(update_fields=["status", "acknowledged_at", "updated_at"])
        add_timeline(incident, request, "acknowledged", "Incident acknowledged", "The incident was acknowledged by the response team.")
        record_audit(request, "acknowledge", "incident", incident.pk, {}, incident.is_demo)
        publish_incident(request, incident, "incident.acknowledged", f"Incident {incident.number} acknowledged.")
        return Response(self.get_serializer(incident).data)

    @action(detail=True, methods=["post"])
    def assign(self, request, pk=None):
        incident = self.get_object()
        user_id = request.data.get("user_id")
        role = request.data.get("role", "responder")
        if role not in dict(ASSIGNMENT_ROLE_CHOICES):
            return Response({"detail": "Invalid assignment role."}, status=status.HTTP_400_BAD_REQUEST)
        user = User.objects.filter(pk=user_id, organization=request.organization).first()
        if not user:
            return Response({"detail": "User must belong to the current organization."}, status=status.HTTP_400_BAD_REQUEST)
        assignment, _ = IncidentAssignment.objects.update_or_create(
            incident=incident,
            user=user,
            role=role,
            defaults={"assigned_by": request.user, "organization": incident.organization, "status": "assigned"},
        )
        add_timeline(incident, request, "assigned", "Team member assigned", f"{user.username} assigned as {assignment.get_role_display()}.")
        record_audit(request, "assign", "incident", incident.pk, {"user_id": user_id, "role": role}, incident.is_demo)
        publish_incident(request, incident, "incident.assigned", f"{user.username} assigned to {incident.number}.")
        return Response(IncidentAssignmentSerializer(assignment).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"])
    def escalate(self, request, pk=None):
        incident = self.get_object()
        reason = (request.data.get("reason") or "").strip()
        if not reason:
            return Response({"detail": "A reason is required."}, status=status.HTTP_400_BAD_REQUEST)
        to_level = request.data.get("to_level", "incident_commander")
        escalation = Escalation.objects.create(
            organization=incident.organization,
            incident=incident,
            from_level=request.data.get("from_level", incident.status),
            to_level=to_level,
            reason=reason,
            initiated_by=request.user,
            created_by=request.user,
            is_demo=incident.is_demo,
        )
        add_timeline(incident, request, "escalated", "Incident escalated", reason)
        record_audit(request, "escalate", "incident", incident.pk, {"to_level": to_level}, incident.is_demo)
        publish_incident(request, incident, "incident.escalated", f"Incident {incident.number} escalated to {to_level}.")
        return Response(EscalationSerializer(escalation).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"])
    def resolve(self, request, pk=None):
        incident = self.get_object()
        resolution = (request.data.get("resolution") or "").strip()
        if not resolution:
            return Response({"detail": "Resolution notes are required."}, status=status.HTTP_400_BAD_REQUEST)
        incident.status = "resolved"
        incident.resolution = resolution
        incident.resolved_at = timezone.now()
        incident.contained_at = incident.contained_at or incident.resolved_at
        incident.save(update_fields=["status", "resolution", "resolved_at", "contained_at", "updated_at"])
        add_timeline(incident, request, "resolved", "Incident resolved", resolution)
        record_audit(request, "resolve", "incident", incident.pk, {}, incident.is_demo)
        publish_incident(request, incident, "incident.resolved", f"Incident {incident.number} resolved.")
        return Response(self.get_serializer(incident).data)

    @action(detail=True, methods=["post"])
    def close(self, request, pk=None):
        incident = self.get_object()
        if request.user.role not in {"super_admin", "incident_commander", "incident_manager"} and not request.user.is_superuser:
            return Response({"detail": "Only commanders and managers may approve closure."}, status=status.HTTP_403_FORBIDDEN)
        if not request.data.get("approval"):
            return Response({"detail": "Closure approval is required."}, status=status.HTTP_400_BAD_REQUEST)
        if incident.status != "resolved":
            return Response({"detail": "Only resolved incidents can be closed."}, status=status.HTTP_400_BAD_REQUEST)
        incident.status = "closed"
        incident.closed_at = timezone.now()
        incident.closure_approved_by = request.user
        incident.save(update_fields=["status", "closed_at", "closure_approved_by", "updated_at"])
        add_timeline(incident, request, "closed", "Incident closed", "Closure was approved and the incident was closed.")
        record_audit(request, "close", "incident", incident.pk, {}, incident.is_demo)
        publish_incident(request, incident, "incident.closed", f"Incident {incident.number} closed.")
        return Response(self.get_serializer(incident).data)

class IncidentEvidenceViewSet(TenantViewSetMixin, viewsets.ModelViewSet):
    serializer_class = IncidentEvidenceSerializer
    permission_classes = [RoleBasedPermission]
    filterset_fields = ["incident"]
    search_fields = ["file_name", "description"]
    ordering_fields = ["created_at"]
    allowed_roles = INCIDENT_READ_ROLES
    write_roles = INCIDENT_WRITE_ROLES

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return self.serializer_class.Meta.model.objects.none()
        return IncidentEvidence.objects.filter(organization=self.request.organization).select_related("incident", "uploaded_by")

    def perform_create(self, serializer):
        evidence = serializer.save(uploaded_by=self.request.user)
        incident = evidence.incident
        add_timeline(incident, self.request, "evidence", "Evidence uploaded", evidence.file_name)
        publish_incident(self.request, incident, "incident.evidence", f"Evidence uploaded to {incident.number}.")
        record_audit(self.request, "upload", "evidence", evidence.pk, {"filename": evidence.file_name}, evidence.is_demo)

    @action(detail=True, methods=["get"], url_path="download")
    def download(self, request, pk=None):
        evidence = self.get_object()
        if not evidence.file or not evidence.file.storage.exists(evidence.file.name):
            return Response({"detail": "Evidence file is unavailable."}, status=status.HTTP_404_NOT_FOUND)
        record_audit(request, "download", "evidence", evidence.pk, {"filename": evidence.file_name}, evidence.is_demo)
        content_type = mimetypes.guess_type(evidence.file_name)[0] or "application/octet-stream"
        return FileResponse(evidence.file.open("rb"), content_type=content_type, as_attachment=True, filename=evidence.file_name)

class IncidentTimelineViewSet(TenantViewSetMixin, viewsets.ModelViewSet):
    serializer_class = IncidentTimelineSerializer
    permission_classes = [RoleBasedPermission]
    filterset_fields = ["incident", "event_type"]
    search_fields = ["title", "description"]
    ordering_fields = ["occurred_at", "created_at"]
    allowed_roles = INCIDENT_READ_ROLES
    write_roles = INCIDENT_WRITE_ROLES

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return self.serializer_class.Meta.model.objects.none()
        return IncidentTimeline.objects.filter(organization=self.request.organization).select_related("actor")

    def perform_create(self, serializer):
        entry = serializer.save(actor=self.request.user)
        publish_incident(self.request, entry.incident, "incident.timeline", entry.title)
        record_audit(self.request, "create", "timeline", entry.pk, {}, entry.is_demo)

class IncidentCommentViewSet(TenantViewSetMixin, viewsets.ModelViewSet):
    serializer_class = IncidentCommentSerializer
    permission_classes = [RoleBasedPermission]
    filterset_fields = ["incident", "author"]
    search_fields = ["body"]
    ordering_fields = ["created_at", "updated_at"]
    allowed_roles = INCIDENT_READ_ROLES
    write_roles = INCIDENT_WRITE_ROLES

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return self.serializer_class.Meta.model.objects.none()
        return IncidentComment.objects.filter(organization=self.request.organization).select_related("author", "incident")

    def perform_create(self, serializer):
        comment = serializer.save(author=self.request.user)
        publish_incident(self.request, comment.incident, "incident.comment", f"New comment on {comment.incident.number}.")
        record_audit(self.request, "create", "incident_comment", comment.pk, {}, comment.is_demo)

    def perform_update(self, serializer):
        comment = serializer.save(edited_at=timezone.now())
        record_audit(self.request, "update", "incident_comment", comment.pk, {}, comment.is_demo)

class IncidentAssignmentViewSet(TenantViewSetMixin, viewsets.ModelViewSet):
    serializer_class = IncidentAssignmentSerializer
    permission_classes = [RoleBasedPermission]
    filterset_fields = ["incident", "user", "role", "status"]
    search_fields = ["user__username"]
    ordering_fields = ["assigned_at"]
    allowed_roles = INCIDENT_READ_ROLES
    write_roles = {"super_admin", "incident_commander", "incident_manager"}

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return self.serializer_class.Meta.model.objects.none()
        return IncidentAssignment.objects.filter(organization=self.request.organization).select_related("user", "incident")

    def perform_create(self, serializer):
        assignment = serializer.save(assigned_by=self.request.user)
        add_timeline(assignment.incident, self.request, "assigned", "Team member assigned", assignment.user.username)
        publish_incident(self.request, assignment.incident, "incident.assigned", f"{assignment.user.username} assigned.")
        record_audit(self.request, "assign", "assignment", assignment.pk, {}, assignment.is_demo)

class ResponseTaskViewSet(TenantViewSetMixin, viewsets.ModelViewSet):
    serializer_class = ResponseTaskSerializer
    permission_classes = [RoleBasedPermission]
    filterset_fields = ["incident", "status", "priority", "assigned_to"]
    search_fields = ["title", "description"]
    ordering_fields = ["due_at", "created_at", "priority"]
    allowed_roles = INCIDENT_READ_ROLES
    write_roles = INCIDENT_WRITE_ROLES

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return self.serializer_class.Meta.model.objects.none()
        return ResponseTask.objects.filter(organization=self.request.organization).select_related("incident", "assigned_to")

    def perform_create(self, serializer):
        task = serializer.save()
        add_timeline(task.incident, self.request, "task_created", "Response task created", task.title)
        publish_incident(self.request, task.incident, "task.created", f"Response task created: {task.title}")
        record_audit(self.request, "create", "response_task", task.pk, {}, task.is_demo)

    def perform_update(self, serializer):
        task = serializer.save()
        if task.status == "in_progress" and not task.started_at:
            task.started_at = timezone.now()
        if task.status == "completed" and not task.completed_at:
            task.completed_at = timezone.now()
        task.save(update_fields=["started_at", "completed_at", "updated_at"])
        add_timeline(task.incident, self.request, "task_updated", "Response task updated", f"{task.title}: {task.status}")
        publish_incident(self.request, task.incident, "task.updated", f"Task {task.title} is {task.status}.")
        record_audit(self.request, "update", "response_task", task.pk, {"status": task.status}, task.is_demo)

class ResponseChecklistViewSet(TenantViewSetMixin, viewsets.ModelViewSet):
    serializer_class = ResponseChecklistSerializer
    permission_classes = [RoleBasedPermission]
    filterset_fields = ["incident", "is_done"]
    search_fields = ["title", "description"]
    ordering_fields = ["sort_order", "created_at"]
    allowed_roles = INCIDENT_READ_ROLES
    write_roles = INCIDENT_WRITE_ROLES

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return self.serializer_class.Meta.model.objects.none()
        return ResponseChecklist.objects.filter(organization=self.request.organization).select_related("incident")

    def perform_update(self, serializer):
        checklist = serializer.save()
        if checklist.is_done and not checklist.completed_at:
            checklist.completed_by = self.request.user
            checklist.completed_at = timezone.now()
            checklist.save(update_fields=["completed_by", "completed_at", "updated_at"])
        record_audit(self.request, "update", "checklist", checklist.pk, {"is_done": checklist.is_done}, checklist.is_demo)

class EscalationViewSet(TenantViewSetMixin, viewsets.ReadOnlyModelViewSet):
    serializer_class = EscalationSerializer
    permission_classes = [RoleBasedPermission]
    filterset_fields = ["incident", "to_level"]
    search_fields = ["reason"]
    ordering_fields = ["created_at"]
    allowed_roles = INCIDENT_READ_ROLES

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return self.serializer_class.Meta.model.objects.none()
        return Escalation.objects.filter(organization=self.request.organization).select_related("incident", "initiated_by")

@extend_schema(responses=OpenApiTypes.OBJECT)
@api_view(["GET"])
@permission_classes([RoleBasedPermission])
def command_center(request):
    organization = request.organization
    incidents = Incident.objects.filter(organization=organization)
    active = incidents.filter(status__in=["reported", "acknowledged", "investigating", "contained"])
    critical = incidents.filter(severity="critical").exclude(status__in=["resolved", "closed", "cancelled"])
    timeline = IncidentTimeline.objects.filter(organization=organization).select_related("incident", "actor")[:40]
    assignments = IncidentAssignment.objects.filter(organization=organization).select_related("incident", "user")[:40]
    communications = Communication.objects.filter(organization=organization).select_related("created_by")[:30]
    return Response({
        "summary": {
            "active_incidents": active.count(),
            "critical_alerts": critical.count(),
            "open_assignments": IncidentAssignment.objects.filter(organization=organization, status="assigned").count(),
            "open_tasks": ResponseTask.objects.filter(organization=organization).exclude(status="completed").count(),
        },
        "active_incidents": IncidentSerializer(active[:12], many=True, context={"request": request}).data,
        "critical_alerts": IncidentSerializer(critical[:12], many=True, context={"request": request}).data,
        "timeline": IncidentTimelineSerializer(timeline, many=True, context={"request": request}).data,
        "assignments": IncidentAssignmentSerializer(assignments, many=True, context={"request": request}).data,
        "communications": __import__("apps.communications.serializers", fromlist=["CommunicationSerializer"]).CommunicationSerializer(communications, many=True, context={"request": request}).data,
    })

@extend_schema(responses=OpenApiTypes.OBJECT)
@api_view(["GET"])
@permission_classes([RoleBasedPermission])
def incident_options(request):
    return Response({
        "severity": [{"value": value, "label": label} for value, label in SEVERITY_CHOICES],
        "status": [{"value": value, "label": label} for value, label in STATUS_CHOICES],
        "priority": [{"value": value, "label": label} for value, label in PRIORITY_CHOICES],
        "assignment_roles": [{"value": value, "label": label} for value, label in ASSIGNMENT_ROLE_CHOICES],
        "categories": list(IncidentCategory.objects.filter(organization=request.organization, is_active=True).values("id", "name", "code")),
        "default_categories": CATEGORY_DEFAULTS,
    })
