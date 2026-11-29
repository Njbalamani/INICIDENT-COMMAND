from celery import shared_task
from django.utils import timezone
from apps.communications.models import Notification
from apps.core.events import publish_event
from .models import ResponseTask

@shared_task
def process_overdue_tasks():
    due = ResponseTask.objects.filter(due_at__lt=timezone.now()).exclude(status__in=["completed", "cancelled", "overdue"])
    count = 0
    for task in due.select_related("incident", "organization", "assigned_to"):
        task.status = "overdue"
        task.save(update_fields=["status", "updated_at"])
        if task.assigned_to:
            Notification.objects.create(
                organization=task.organization,
                user=task.assigned_to,
                title="Response task overdue",
                body=f"Task {task.title} is overdue for incident {task.incident.number}.",
                category="task",
                severity="high",
                incident=task.incident,
            )
        publish_event(
            task.organization.slug,
            task.incident_id,
            "task.overdue",
            f"Task {task.title} is overdue.",
            {"id": task.incident_id, "number": task.incident.number, "title": task.incident.title, "status": task.incident.status, "severity": task.incident.severity},
        )
        count += 1
    return count
