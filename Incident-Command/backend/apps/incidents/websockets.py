import json
from urllib.parse import parse_qs
from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer
from django.contrib.auth import get_user_model
from django.urls import re_path
from rest_framework_simplejwt.authentication import JWTAuthentication
from apps.core.models import Organization
from .models import Incident

User = get_user_model()

class IncidentConsumer(AsyncJsonWebsocketConsumer):
    async def connect(self):
        self.incident_id = self.scope.get("url_route", {}).get("kwargs", {}).get("incident_id")
        params = self.scope.get("query_params")
        if params is None:
            raw = self.scope.get("query_string", b"").decode("utf-8")
            params = {key: values[0] for key, values in parse_qs(raw).items()}
        self.token = params.get("token")
        self.slug = params.get("organization")
        self.user = await self.authenticate_user()
        if not self.user:
            await self.close(code=4401)
            return
        self.organization = await self.resolve_organization()
        if not self.organization:
            await self.close(code=4403)
            return
        self.org_group = f"incident_org_{self.organization.slug}"
        await self.channel_layer.group_add(self.org_group, self.channel_name)
        self.incident_group = None
        if self.incident_id:
            allowed = await self.incident_allowed()
            if not allowed:
                await self.channel_layer.group_discard(self.org_group, self.channel_name)
                await self.close(code=4404)
                return
            self.incident_group = f"incident_id_{self.incident_id}"
            await self.channel_layer.group_add(self.incident_group, self.channel_name)
        await self.accept()
        await self.send_json({"type": "connected", "message": "Incident stream connected."})

    @database_sync_to_async
    def authenticate_user(self):
        if not self.token:
            return None
        try:
            validated = JWTAuthentication().get_validated_token(self.token)
            return JWTAuthentication().get_user(validated)
        except Exception:
            return None

    @database_sync_to_async
    def resolve_organization(self):
        if self.user.role == "super_admin" or self.user.is_superuser:
            if self.slug:
                return Organization.objects.filter(slug=self.slug).first()
            return self.user.organization
        if self.slug and self.user.organization and self.user.organization.slug == self.slug:
            return self.user.organization
        return self.user.organization if not self.slug else None

    @database_sync_to_async
    def incident_allowed(self):
        queryset = Incident.objects.filter(pk=self.incident_id)
        if self.user.role != "super_admin" and not self.user.is_superuser:
            queryset = queryset.filter(organization=self.organization)
        return queryset.exists()

    async def receive_json(self, content, **kwargs):
        if content.get("type") == "ping":
            await self.send_json({"type": "pong"})

    async def incident_event(self, event):
        await self.send_json(event.get("data", {}))

    async def disconnect(self, code):
        if getattr(self, "org_group", None):
            await self.channel_layer.group_discard(self.org_group, self.channel_name)
        if getattr(self, "incident_group", None):
            await self.channel_layer.group_discard(self.incident_group, self.channel_name)

websocket_urlpatterns = [
    re_path(r"^ws/incidents/(?P<incident_id>\d+)/$", IncidentConsumer.as_asgi()),
    re_path(r"^ws/incidents/$", IncidentConsumer.as_asgi()),
]
