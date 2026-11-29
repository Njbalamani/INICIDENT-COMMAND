from django.http import JsonResponse
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView

def healthz(request):
    return JsonResponse({"status": "ok", "service": "IncidentCommand"})

urlpatterns = [
    path("healthz", healthz),
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="swagger-ui"),
    path("api/auth/", include("apps.core.urls_auth")),
    path("api/", include("apps.core.urls")),
    path("api/", include("apps.incidents.urls")),
    path("api/", include("apps.continuity.urls")),
    path("api/", include("apps.recovery.urls")),
    path("api/", include("apps.communications.urls")),
    path("api/", include("apps.reviews.urls")),
    path("api/", include("apps.analytics.urls")),
]
