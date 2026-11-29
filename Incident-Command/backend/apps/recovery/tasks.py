from datetime import date, timedelta
from celery import shared_task
from apps.communications.models import Notification
from .models import RecoveryExercise

@shared_task
def send_exercise_reminders():
    target = date.today() + timedelta(days=7)
    exercises = RecoveryExercise.objects.filter(status="planned", scheduled_at__date__lte=target)
    count = 0
    for exercise in exercises.select_related("recovery_plan", "organization"):
        owner = exercise.recovery_plan.owner
        if not owner:
            continue
        Notification.objects.create(
            organization=exercise.organization,
            user=owner,
            title="Recovery exercise upcoming",
            body=f"Exercise {exercise.title} is scheduled for {exercise.scheduled_at:%Y-%m-%d}.",
            category="recovery",
            severity="medium",
        )
        count += 1
    return count
