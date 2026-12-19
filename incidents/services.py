import re
import traceback

from .models import Incident

MAX_EXCEPTION_MESSAGE_LENGTH = 2000
MAX_STACK_TRACE_LENGTH = 10000
REDACTED = '[REDACTED]'

_BEARER_TOKEN_RE = re.compile(r'(?i)\b(bearer\s+)[^\s,;\]}"\']+')
_SENSITIVE_KV_RE = re.compile(
    r'(?i)'
    r'(?P<prefix>["\']?\b(?:[\w-]*(?:password|passwd|secret|token|api[-_\s]?key|authorization))\b["\']?'
    r'\s*[:=]\s*)'
    r'(?:(?P<quote>["\'])(?P<quoted>[^"\']*)(?P=quote)'
    r'|(?P<auth_scheme>(?:basic|digest|token|bearer)\s+)?(?P<unquoted>[^\s&,;\]}]+))'
)


def _redact_sensitive_kv(match):
    prefix = match.group('prefix')
    quote = match.group('quote')
    if quote:
        return f'{prefix}{quote}{REDACTED}{quote}'
    auth_scheme = match.group('auth_scheme') or ''
    return f'{prefix}{auth_scheme}{REDACTED}'


def sanitize_exception_message(exception, max_length=MAX_EXCEPTION_MESSAGE_LENGTH):
    """Return a redacted, length-limited exception message."""
    message = str(exception)
    if not message:
        return ''
    message = _BEARER_TOKEN_RE.sub(rf'\1{REDACTED}', message)
    message = _SENSITIVE_KV_RE.sub(_redact_sensitive_kv, message)
    return message[:max_length]


def extract_stack_trace(exception, max_length=MAX_STACK_TRACE_LENGTH):
    """Extract frame locations (filename, line, function) without locals or source."""
    tb = getattr(exception, '__traceback__', None)
    if tb is None:
        return ''

    frames = [
        f'{frame.filename}:{frame.lineno} in {frame.name}'
        for frame in traceback.extract_tb(tb)
    ]
    return '\n'.join(frames)[:max_length]


def _get_resolved_route(request):
    """Return the resolved Django URL route template without query parameters."""
    resolver_match = getattr(request, 'resolver_match', None)
    if resolver_match is not None and resolver_match.route is not None:
        return resolver_match.route
    return 'unknown'


def capture_incident(request, exception):
    """Create a sanitized Incident record for a captured exception."""
    method = (getattr(request, 'method', '') or '')[:16]
    route = _get_resolved_route(request)[:255]
    exception_type = type(exception).__name__[:255]
    exception_message = sanitize_exception_message(exception)
    stack_trace = extract_stack_trace(exception)
    return Incident.objects.create(
        method=method,
        route=route,
        exception_type=exception_type,
        exception_message=exception_message,
        stack_trace=stack_trace,
    )
