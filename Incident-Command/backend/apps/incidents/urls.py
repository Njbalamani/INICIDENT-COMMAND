from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import command_center, incident_options, EscalationViewSet, IncidentAssignmentViewSet, IncidentCategoryViewSet, IncidentCommentViewSet, IncidentEvidenceViewSet, IncidentTimelineViewSet, IncidentViewSet, ResponseChecklistViewSet, ResponseTaskViewSet

router = DefaultRouter()
router.register("incident-categories", IncidentCategoryViewSet, basename="incidentcategory")
router.register("incidents", IncidentViewSet, basename="incident")
router.register("incident-timeline", IncidentTimelineViewSet, basename="incidenttimeline")
router.register("incident-comments", IncidentCommentViewSet, basename="incidentcomment")
router.register("incident-evidence", IncidentEvidenceViewSet, basename="incidentevidence")
router.register("incident-assignments", IncidentAssignmentViewSet, basename="incidentassignment")
router.register("response-tasks", ResponseTaskViewSet, basename="responsetask")
router.register("response-checklists", ResponseChecklistViewSet, basename="responsechecklist")
router.register("escalations", EscalationViewSet, basename="escalation")

urlpatterns = [
    path("incidents/command-center/", command_center, name="command-center"),
    path("incident-options/", incident_options, name="incident-options"),
    path("", include(router.urls)),
]
