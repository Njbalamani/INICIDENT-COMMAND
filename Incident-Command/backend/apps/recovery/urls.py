from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import RecoveryExerciseViewSet, RecoveryPlanViewSet, RecoveryReportViewSet, RecoveryTaskViewSet

router = DefaultRouter()
router.register("recovery-plans", RecoveryPlanViewSet, basename="recoveryplan")
router.register("recovery-tasks", RecoveryTaskViewSet, basename="recoverytask")
router.register("recovery-exercises", RecoveryExerciseViewSet, basename="recoveryexercise")
router.register("recovery-reports", RecoveryReportViewSet, basename="recoveryreport")

urlpatterns = [path("", include(router.urls))]
