import re
import traceback
import uuid

from .models import Incident

MAX_EXCEPTION_MESSAGE_LENGTH = 2000
MAX_STACK_TRACE_LENGTH = 10000
REDACTED = '[REDACTED]'

_URL_USERINFO_RE = re.compile(r'(://[^/\s:@]+:)[^/\s@]+(@)')
_BEARER_TOKEN_RE = re.compile(r'(?i)\b(bearer\s+)[^\s,;\]}"\']+')
_SENSITIVE_KV_RE = re.compile(
    r'(?i)'
    r'(?P<prefix>["\']?\b(?:[\w-]*(?:password|passwd|pwd|secret|token|api[-_\s]?key|private[-_\s]?key|authorization|set-cookie|cookie)[\w-]*)\b["\']?'
    r'\s*[:=]\s*)'
    r'(?:(?P<dquote>")(?:\\.|[^"\\])*"'
    r"|(?P<squote>')(?:\\.|[^'\\])*'"
    r'|(?P<auth_scheme>(?:basic|digest|token|bearer)\s+)?(?P<unquoted>\[REDACTED\]|[^\s&,;\]})]+))'
)


def _redact_sensitive_kv(match):
    prefix = match.group('prefix')
    if match.group('dquote'):
        return f'{prefix}"{REDACTED}"'
    if match.group('squote'):
        return f"{prefix}'{REDACTED}'"
    auth_scheme = match.group('auth_scheme') or ''
    return f'{prefix}{auth_scheme}{REDACTED}'


def sanitize_message_text(text, max_length=MAX_EXCEPTION_MESSAGE_LENGTH):
    """Return a redacted, length-limited text message."""
    if not text:
        return ''
    message = str(text)
    if not message:
        return ''
    message = _URL_USERINFO_RE.sub(rf'\1{REDACTED}\2', message)
    message = _BEARER_TOKEN_RE.sub(rf'\1{REDACTED}', message)
    message = _SENSITIVE_KV_RE.sub(_redact_sensitive_kv, message)
    return message[:max_length]


def sanitize_exception_message(exception, max_length=MAX_EXCEPTION_MESSAGE_LENGTH):
    """Return a redacted, length-limited exception message."""
    try:
        message = str(exception)
    except Exception:
        return ''
    return sanitize_message_text(message, max_length=max_length)


def extract_stack_trace(exception, max_length=MAX_STACK_TRACE_LENGTH):
    """Extract frame locations (filename, line, function) without locals or source."""
    tb = getattr(exception, '__traceback__', None)
    if tb is None:
        return ''

    try:
        extracted = traceback.extract_tb(tb)
    except Exception:
        return ''

    frames = [
        f'{frame.filename}:{frame.lineno} in {frame.name}'
        for frame in extracted
    ]
    return '\n'.join(frames)[:max_length]


def _get_resolved_route(request):
    """Return the resolved Django URL route template without query parameters."""
    resolver_match = getattr(request, 'resolver_match', None)
    if resolver_match is not None and resolver_match.route is not None:
        return resolver_match.route
    return 'unknown'


def _get_request_id(request):
    """Return a valid UUID from request.request_id, or None if unavailable."""
    raw_id = getattr(request, 'request_id', None)
    if not raw_id:
        return None
    if isinstance(raw_id, uuid.UUID):
        return raw_id
    try:
        return uuid.UUID(str(raw_id))
    except (ValueError, TypeError, AttributeError):
        return None


def format_stack_frames(frames):
    """Format validated structured frame dicts into sanitized frame-only text."""
    return '\n'.join(
        f"{sanitize_message_text(frame['filename'], max_length=500)}"
        f":{frame['lineno']} in "
        f"{sanitize_message_text(frame['function'], max_length=255)}"
        for frame in frames
    )


def create_ingested_incident(project, data):
    """Persist a sanitized Incident linked strictly to the authenticated Project."""
    method = data['method'].strip().upper()[:16]
    route = sanitize_message_text(data['route'].strip(), max_length=255)
    exception_type = data['exception_type'].strip()[:255]
    exception_message = sanitize_message_text(
        data['exception_message'],
        max_length=MAX_EXCEPTION_MESSAGE_LENGTH,
    )
    stack_trace = format_stack_frames(data['stack_trace'])[:MAX_STACK_TRACE_LENGTH]
    return Incident.objects.create(
        project=project,
        request_id=data.get('request_id'),
        method=method,
        route=route,
        exception_type=exception_type,
        exception_message=exception_message,
        stack_trace=stack_trace,
    )


def capture_incident(request, exception):
    """Create a sanitized Incident record for a captured exception."""
    request_id = _get_request_id(request)
    method = (getattr(request, 'method', '') or '')[:16]
    route = _get_resolved_route(request)[:255]
    exception_type = type(exception).__name__[:255]
    exception_message = sanitize_exception_message(exception)
    stack_trace = extract_stack_trace(exception)
    return Incident.objects.create(
        request_id=request_id,
        method=method,
        route=route,
        exception_type=exception_type,
        exception_message=exception_message,
        stack_trace=stack_trace,
    )
