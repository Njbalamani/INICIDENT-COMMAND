from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import CommunicationTemplateViewSet, CommunicationViewSet, NotificationPreferenceView, NotificationViewSet

router = DefaultRouter()
router.register("communications", CommunicationViewSet, basename="communication")
router.register("communication-templates", CommunicationTemplateViewSet, basename="communicationtemplate")
router.register("notifications", NotificationViewSet, basename="notification")

urlpatterns = [
    path("notification-preferences/", NotificationPreferenceView.as_view(), name="notification-preference"),
    path("", include(router.urls)),
]
