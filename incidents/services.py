from .models import Incident


def _get_resolved_route(request):
    """Return the resolved Django URL route template without query parameters."""
    resolver_match = getattr(request, 'resolver_match', None)
    if resolver_match is not None and resolver_match.route is not None:
        return resolver_match.route
    return 'unknown'


def capture_incident(request, exception):
    """Create a minimal Incident record for an unhandled view exception."""
    method = (getattr(request, 'method', '') or '')[:16]
    route = _get_resolved_route(request)[:255]
    exception_type = type(exception).__name__[:255]
    return Incident.objects.create(
        method=method,
        route=route,
        exception_type=exception_type,
    )
