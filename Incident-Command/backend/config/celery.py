import os

from celery import Celery

os.environ.setdefault("DJANGO_SETTINGS_MODULE", os.getenv("DJANGO_SETTINGS_MODULE", "config.settings.dev"))

app = Celery("incidentcommand")
app.config_from_object("django.conf:settings", namespace="CELERY")
app.autodiscover_tasks()

app.conf.beat_schedule = {
    "process-overdue-response-tasks": {
        "task": "apps.incidents.tasks.process_overdue_tasks",
        "schedule": 3600.0,
    },
    "send-continuity-review-reminders": {
        "task": "apps.continuity.tasks.send_review_reminders",
        "schedule": 86400.0,
    },
    "send-recovery-exercise-reminders": {
        "task": "apps.recovery.tasks.send_exercise_reminders",
        "schedule": 86400.0,
    },
}
