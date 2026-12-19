import logging

from rest_framework.views import exception_handler as drf_exception_handler

from .services import capture_incident

logger = logging.getLogger(__name__)


def custom_exception_handler(exc, context):
    """Wrap DRF's default handler to capture handled 5xx exceptions safely."""
    response = drf_exception_handler(exc, context)
    if response is None:
        return None

    if response.status_code >= 500:
        request = context.get('request') if context else None
        try:
            capture_incident(request, exc)
        except Exception:
            logger.exception('Failed to capture incident for DRF 5xx exception.')

    return response
