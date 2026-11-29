from django.utils import timezone
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.generics import RetrieveUpdateAPIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from apps.core.audit import record_audit
from apps.core.models import User
from apps.core.permissions import RoleBasedPermission
from apps.core.views import TenantViewSetMixin
from apps.incidents.models import IncidentAssignment
from .models import Communication, CommunicationTemplate, Notification, NotificationPreference
from .serializers import CommunicationSerializer, CommunicationTemplateSerializer, NotificationPreferenceSerializer, NotificationSerializer
from .tasks import send_email_notification

ALL_READ = {"super_admin", "incident_commander", "incident_manager", "response_team_member", "business_continuity_manager", "department_manager", "auditor"}
ALL_WRITE = ALL_READ - {"auditor"}

class CommunicationViewSet(TenantViewSetMixin, viewsets.ModelViewSet):
    serializer_class = CommunicationSerializer
    permission_classes = [RoleBasedPermission]
    filterset_fields = ["incident", "channel", "audience", "status"]
    search_fields = ["subject", "body"]
    ordering_fields = ["created_at", "sent_at"]
    allowed_roles = ALL_READ
    write_roles = ALL_WRITE

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return self.serializer_class.Meta.model.objects.none()
        return Communication.objects.filter(organization=self.request.organization).select_related("incident", "created_by")

    def perform_create(self, serializer):
        communication = serializer.save(created_by=self.request.user)
        record_audit(self.request, "create", "communication", communication.pk, {}, communication.is_demo)

    @action(detail=True, methods=["post"])
    def send(self, request, pk=None):
        communication = self.get_object()
        recipients = User.objects.filter(organization=communication.organization, is_active=True)
        if communication.audience == "response_team":
            recipients = recipients.filter(role__in=["response_team_member", "incident_commander", "incident_manager"])
        elif communication.audience == "department" and communication.incident and communication.incident.department_id:
            recipients = recipients.filter(department_id=communication.incident.department_id)
        elif communication.audience == "incident_team" and communication.incident:
            user_ids = IncidentAssignment.objects.filter(incident=communication.incident).values_list("user_id", flat=True)
            recipients = recipients.filter(id__in=user_ids)
        created = 0
        for user in recipients.select_related("organization"):
            preference = NotificationPreference.for_user(user)
            category = "incident" if communication.incident else "system"
            in_app = communication.channel == "in_app" and preference.allows(category, "in_app")
            email = communication.channel == "email" and preference.allows(category, "email")
            if not in_app and not email:
                continue
            notification = Notification.objects.create(
                organization=communication.organization,
                user=user,
                incident=communication.incident,
                title=communication.subject,
                body=communication.body,
                category=category,
                severity="info",
                visible=in_app,
                created_by=request.user,
                sent_at=timezone.now(),
            )
            created += 1
            if email and user.email:
                send_email_notification.delay(notification.pk)
        communication.status = "sent"
        communication.sent_at = timezone.now()
        communication.save(update_fields=["status", "sent_at", "updated_at"])
        record_audit(request, "send", "communication", communication.pk, {"recipients": created}, communication.is_demo)
        return Response({"sent": created, "status": communication.status})

class CommunicationTemplateViewSet(TenantViewSetMixin, viewsets.ModelViewSet):
    serializer_class = CommunicationTemplateSerializer
    permission_classes = [RoleBasedPermission]
    filterset_fields = ["channel", "audience", "is_active"]
    search_fields = ["name", "subject", "body"]
    ordering_fields = ["name", "created_at"]
    allowed_roles = ALL_READ
    write_roles = ALL_WRITE

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return self.serializer_class.Meta.model.objects.none()
        return CommunicationTemplate.objects.filter(organization=self.request.organization)

class NotificationViewSet(viewsets.ModelViewSet):
    serializer_class = NotificationSerializer
    permission_classes = [RoleBasedPermission]
    filterset_fields = ["is_read", "category", "severity", "incident"]
    search_fields = ["title", "body"]
    ordering_fields = ["created_at"]
    allowed_roles = ALL_READ
    write_roles = ALL_WRITE

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return self.serializer_class.Meta.model.objects.none()
        return Notification.objects.filter(user=self.request.user, visible=True).select_related("incident")

    def perform_create(self, serializer):
        serializer.save(organization=self.request.user.organization)

    def perform_update(self, serializer):
        notification = serializer.save()
        if notification.is_read and not notification.read_at:
            notification.read_at = timezone.now()
            notification.save(update_fields=["read_at", "updated_at"])

    @action(detail=False, methods=["post"], url_path="mark-all-read")
    def mark_all_read(self, request):
        updated = Notification.objects.filter(user=request.user, visible=True, is_read=False).update(is_read=True, read_at=timezone.now())
        record_audit(request, "mark_all_read", "notification", "", {"updated": updated}, False)
        return Response({"updated": updated})

class NotificationPreferenceView(RetrieveUpdateAPIView):
    serializer_class = NotificationPreferenceSerializer
    permission_classes = [IsAuthenticated]

    def get_object(self):
        return NotificationPreference.for_user(self.request.user)
