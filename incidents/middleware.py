import logging
import uuid

from .services import capture_incident

logger = logging.getLogger(__name__)


class RequestIDMiddleware:
    """Attach a server-generated UUID to every request and X-Request-ID header."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        request_id = str(uuid.uuid4())
        request.request_id = request_id
        response = self.get_response(request)
        response['X-Request-ID'] = request_id
        return response


class IncidentCaptureMiddleware:
    """Capture unhandled view exceptions without altering Django's response."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        return self.get_response(request)

    def process_exception(self, request, exception):
        try:
            capture_incident(request, exception)
        except Exception as capture_error:
            logger.error(
                'Failed to capture incident for unhandled exception (%s).',
                type(capture_error).__name__,
            )
        return None
