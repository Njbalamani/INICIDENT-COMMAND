from .models import AuditLog

def record_audit(request, action, entity_type, entity_id="", metadata=None, is_demo=False):
    if not request or not getattr(request, "user", None) or not request.user.is_authenticated:
        return None
    organization = getattr(request, "organization", None) or request.user.organization
    if not organization:
        return None
    return AuditLog.objects.create(
        organization=organization,
        user=request.user,
        action=action,
        entity_type=entity_type,
        entity_id=str(entity_id or ""),
        metadata=metadata or {},
        ip_address=request.META.get("REMOTE_ADDR") or None,
        is_demo=is_demo,
    )
