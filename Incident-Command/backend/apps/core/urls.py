from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import AuditLogViewSet, DepartmentViewSet, OrganizationViewSet, UserViewSet, role_catalog

router = DefaultRouter()
router.register("organizations", OrganizationViewSet, basename="organization")
router.register("departments", DepartmentViewSet, basename="department")
router.register("auth/users", UserViewSet, basename="user")
router.register("audit-logs", AuditLogViewSet, basename="auditlog")

urlpatterns = [
    path("roles/", role_catalog, name="roles"),
    path("", include(router.urls)),
]
