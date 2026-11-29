import json
from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer

def publish_event(organization_slug, incident_id, event_type, message="", incident=None, extra=None):
    layer = get_channel_layer()
    if not layer:
        return
    data = {
        "type": event_type,
        "incident_id": incident_id,
        "incident": incident,
        "message": message,
        "timestamp": __import__("django.utils.timezone", fromlist=["now"]).now().isoformat(),
    }
    if extra:
        data.update(extra)
    payload = {"type": "incident.event", "data": data}
    groups = []
    if organization_slug:
        groups.append(f"incident_org_{organization_slug}")
    if incident_id:
        groups.append(f"incident_id_{incident_id}")
    for group in groups:
        async_to_sync(layer.group_send)(group, payload)
