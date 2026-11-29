from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import BusinessFunctionViewSet, BusinessImpactAnalysisViewSet, ContinuityPlanViewSet

router = DefaultRouter()
router.register("business-functions", BusinessFunctionViewSet, basename="businessfunction")
router.register("business-impact-analyses", BusinessImpactAnalysisViewSet, basename="businessimpactanalysis")
router.register("continuity-plans", ContinuityPlanViewSet, basename="continuityplan")

urlpatterns = [path("", include(router.urls))]
