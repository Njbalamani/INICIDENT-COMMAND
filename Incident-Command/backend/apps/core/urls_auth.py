from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView
from .views import MeView, RateLimitedTokenView, RegisterView

urlpatterns = [
    path("token/", RateLimitedTokenView.as_view(), name="token"),
    path("token/refresh/", TokenRefreshView.as_view(), name="token-refresh"),
    path("register/", RegisterView.as_view(), name="register"),
    path("me/", MeView.as_view({"get": "list", "patch": "profile"}), name="me"),
    path("me/change-password/", MeView.as_view({"post": "change_password"}), name="me-change-password"),
]
