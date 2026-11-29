from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import CorrectiveActionViewSet, PostIncidentReviewViewSet

router = DefaultRouter()
router.register("post-incident-reviews", PostIncidentReviewViewSet, basename="postincidentreview")
router.register("corrective-actions", CorrectiveActionViewSet, basename="correctiveaction")

urlpatterns = [path("", include(router.urls))]
