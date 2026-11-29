from celery import shared_task
from django.conf import settings
from django.core.mail import send_mail
from .models import Notification, NotificationPreference

@shared_task
def send_email_notification(notification_id):
    notification = Notification.objects.select_related("user").filter(pk=notification_id).first()
    if not notification or not notification.user.email:
        return False
    preference = NotificationPreference.for_user(notification.user)
    if not preference.allows(notification.category, "email"):
        return False
    send_mail(
        subject=notification.title,
        message=notification.body,
        from_email=settings.DEFAULT_FROM_EMAIL,
        recipient_list=[notification.user.email],
        fail_silently=False,
    )
    notification.email_sent = True
    notification.save(update_fields=["email_sent", "updated_at"])
    return True
