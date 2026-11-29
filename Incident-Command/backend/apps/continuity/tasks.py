from datetime import date, timedelta
from celery import shared_task
from apps.communications.models import Notification
from .models import ContinuityPlan

@shared_task
def send_review_reminders():
    target = date.today() + timedelta(days=7)
    plans = ContinuityPlan.objects.filter(review_date__lte=target, status__in=["active", "approved"])
    count = 0
    for plan in plans.select_related("business_function", "organization"):
        recipients = plan.business_function.owner
        if not recipients:
            continue
        Notification.objects.create(
            organization=plan.organization,
            user=recipients,
            title="Continuity plan review due",
            body=f"Review is due for {plan.title} version {plan.version}.",
            category="continuity",
            severity="medium",
        )
        count += 1
    return count
