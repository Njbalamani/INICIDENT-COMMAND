from django.contrib.auth import get_user_model
from rest_framework_simplejwt.authentication import JWTAuthentication
from .models import Organization, ROLE_SUPER_ADMIN

User = get_user_model()

class OrganizationMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        request.organization = None
        request.organization_denied = False
        slug = request.headers.get("X-Organization-Slug") or request.GET.get("organization")
        user = getattr(request, "user", None)
        if not user or not user.is_authenticated:
            authorization = request.headers.get("Authorization", "")
            if authorization.startswith("Bearer "):
                try:
                    validated = JWTAuthentication().get_validated_token(authorization.split(" ", 1)[1])
                    user = JWTAuthentication().get_user(validated)
                except Exception:
                    user = None
        if user and user.is_authenticated:
            if slug:
                if user.role == ROLE_SUPER_ADMIN or user.is_superuser:
                    request.organization = Organization.objects.filter(slug=slug).first()
                    if not request.organization:
                        request.organization_denied = True
                elif user.organization and user.organization.slug == slug:
                    request.organization = user.organization
                else:
                    request.organization_denied = True
            else:
                request.organization = user.organization
        return self.get_response(request)
