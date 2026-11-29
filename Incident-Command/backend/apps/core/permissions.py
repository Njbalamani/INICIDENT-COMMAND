from rest_framework.permissions import BasePermission
from .models import ALL_ROLES, ROLE_AUDITOR, ROLE_SUPER_ADMIN, WRITE_ROLES

class IsSameOrganization(BasePermission):
    def has_permission(self, request, view):
        user = request.user
        if not user or not user.is_authenticated:
            return False
        if user.role == ROLE_SUPER_ADMIN or user.is_superuser:
            return True
        return bool(request.organization) and not request.organization_denied

    def has_object_permission(self, request, view, obj):
        if request.user.role == ROLE_SUPER_ADMIN or request.user.is_superuser:
            return True
        organization = getattr(obj, "organization", None)
        return bool(request.organization) and organization_id_matches(organization, request.organization)

def organization_id_matches(organization, expected):
    return getattr(organization, "id", None) == getattr(expected, "id", None) and expected is not None

class RoleBasedPermission(IsSameOrganization):
    allowed_roles = ALL_ROLES
    write_roles = WRITE_ROLES

    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False
        user = request.user
        if user.role == ROLE_SUPER_ADMIN or user.is_superuser:
            return True
        roles = self.write_roles if request.method not in {"GET", "HEAD", "OPTIONS"} else self.allowed_roles
        allowed = getattr(view, "allowed_roles", self.allowed_roles)
        write_allowed = getattr(view, "write_roles", self.write_roles)
        roles = write_allowed if request.method not in {"GET", "HEAD", "OPTIONS"} else allowed
        return user.role in roles

class AuditorReadOnly(RoleBasedPermission):
    allowed_roles = ALL_ROLES
    write_roles = ALL_ROLES - {ROLE_AUDITOR}
