from datetime import timedelta
from django.db.models import Avg, Count, F, Q
from django.db.models.functions import TruncMonth
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response
from apps.core.permissions import RoleBasedPermission
from apps.core.models import ROLE_CHOICES
from apps.incidents.models import Incident
from apps.recovery.models import RecoveryPlan

ACTIVE_STATUSES = ["reported", "acknowledged", "investigating", "contained"]
CLOSED_STATUSES = ["resolved", "closed"]

def hours_between(start_field, end_field):
    queryset = Incident.objects.filter(**{f"{start_field}__isnull": False, f"{end_field}__isnull": False})
    aggregate = queryset.annotate(duration=F(end_field) - F(start_field)).aggregate(average=Avg("duration"))
    value = aggregate.get("average")
    return round(value.total_seconds() / 3600, 2) if isinstance(value, timedelta) else 0

@extend_schema(responses=OpenApiTypes.OBJECT)
@api_view(["GET"])
@permission_classes([RoleBasedPermission])
def summary(request):
    incidents = Incident.objects.filter(organization=request.organization)
    return Response({
        "total_incidents": incidents.count(),
        "active_incidents": incidents.filter(status__in=ACTIVE_STATUSES).count(),
        "critical_incidents": incidents.filter(severity="critical").exclude(status__in=["resolved", "closed", "cancelled"]).count(),
        "resolved_incidents": incidents.filter(status__in=CLOSED_STATUSES).count(),
        "mtta_hours": hours_between("reported_at", "acknowledged_at"),
        "mttr_hours": hours_between("reported_at", "resolved_at"),
        "demo_records": incidents.filter(is_demo=True).count(),
        "generated_at": timezone.now().isoformat(),
    })

@extend_schema(responses=OpenApiTypes.OBJECT)
@api_view(["GET"])
@permission_classes([RoleBasedPermission])
def trends(request):
    now = timezone.now()
    start = (now.replace(day=1) - timedelta(days=330)).replace(day=1)
    rows = (
        Incident.objects.filter(organization=request.organization, reported_at__gte=start)
        .annotate(month=TruncMonth("reported_at"))
        .values("month")
        .annotate(count=Count("id"))
        .order_by("month")
    )
    return Response([{"label": row["month"].strftime("%Y-%m"), "count": row["count"]} for row in rows if row["month"]])

@extend_schema(responses=OpenApiTypes.OBJECT)
@api_view(["GET"])
@permission_classes([RoleBasedPermission])
def departments(request):
    rows = (
        Incident.objects.filter(organization=request.organization, department__isnull=False)
        .values("department__name")
        .annotate(count=Count("id"))
        .order_by("-count")
    )
    return Response([{"department": row["department__name"], "count": row["count"]} for row in rows])

@extend_schema(responses=OpenApiTypes.OBJECT)
@api_view(["GET"])
@permission_classes([RoleBasedPermission])
def recovery(request):
    plans = (
        RecoveryPlan.objects.filter(organization=request.organization)
        .annotate(total=Count("tasks"), completed=Count("tasks", filter=Q(tasks__status="completed")))
        .order_by("title")
    )
    data = []
    for plan in plans:
        progress = round(plan.completed * 100 / plan.total) if plan.total else 0
        data.append({"plan": plan.title, "progress": progress, "tasks": plan.completed, "total": plan.total})
    return Response(data)

@extend_schema(responses=OpenApiTypes.OBJECT)
@api_view(["GET"])
@permission_classes([RoleBasedPermission])
def catalogs(request):
    return Response({"roles": [{"value": value, "label": label} for value, label in ROLE_CHOICES]})
