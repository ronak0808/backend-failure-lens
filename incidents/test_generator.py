"""Deterministic pytest regression-test draft generator for Incident records."""

import ast
from dataclasses import dataclass
import re
import uuid

_SAFE_IDENT_RE = re.compile(r'[^a-z0-9]+')
_PATH_CONVERTER_RE = re.compile(r'<[^>]+>')
_CONTROL_CHARS_RE = re.compile(r'[\x00-\x1f\x7f]+')

_READ_METHODS = frozenset({'GET', 'HEAD', 'OPTIONS'})
_PAYLOAD_METHODS = frozenset({'POST', 'PUT', 'PATCH'})
_WRITE_METHODS = _PAYLOAD_METHODS | frozenset({'DELETE'})
_SUPPORTED_METHODS = _READ_METHODS | _WRITE_METHODS

_MAX_COMMENT_VALUE_LENGTH = 200


@dataclass(frozen=True)
class RegressionTestDraft:
    filename: str
    code: str
    assumptions: tuple[str, ...]
    missing_data: tuple[str, ...]
    reproducibility: str


def _slugify(value, fallback='unknown', max_length=40):
    cleaned = _SAFE_IDENT_RE.sub('_', str(value or '').lower()).strip('_')
    return (cleaned or fallback)[:max_length].strip('_') or fallback


def _safe_comment_repr(value):
    """Format untrusted text as an escaped single-line literal safe for # comments."""
    single_line = _CONTROL_CHARS_RE.sub(' ', str(value or ''))
    if len(single_line) > _MAX_COMMENT_VALUE_LENGTH:
        single_line = single_line[:_MAX_COMMENT_VALUE_LENGTH]
    return repr(single_line)


def _normalize_request_id(raw_value):
    if not raw_value:
        return None
    if isinstance(raw_value, uuid.UUID):
        return str(raw_value)
    try:
        return str(uuid.UUID(str(raw_value)))
    except (ValueError, TypeError, AttributeError):
        return None


def _normalize_incident_id(raw_value):
    if isinstance(raw_value, int) and not isinstance(raw_value, bool):
        return raw_value
    return None


def generate_regression_test_draft(incident):
    """Generate a conservative, unexecuted pytest draft from stored Incident data.

    Intentionally excludes ``exception_message`` and ``stack_trace`` so unredacted
    or free-form error details are never embedded in generated code.
    """
    incident_id = _normalize_incident_id(getattr(incident, 'id', None))
    request_id = _normalize_request_id(getattr(incident, 'request_id', None))
    method = str(getattr(incident, 'method', '') or '').strip().upper()
    raw_route = str(getattr(incident, 'route', '') or '').strip()
    exception_type = (
        str(getattr(incident, 'exception_type', '') or '').strip()
        or 'UnknownException'
    )

    is_unknown_route = not raw_route or raw_route.lower() == 'unknown'
    path_converters = _PATH_CONVERTER_RE.findall(raw_route) if not is_unknown_route else []
    is_parameterized_route = bool(path_converters) or '<' in raw_route or '>' in raw_route
    is_supported_method = method in _SUPPORTED_METHODS
    is_write_method = method in _WRITE_METHODS
    is_payload_method = method in _PAYLOAD_METHODS

    assumptions = [
        'Draft uses DRF APIClient against an isolated pytest-django test database.',
        'Assumes no authentication, cookies, custom headers, or query parameters unless added manually.',
        'This draft is NOT a guaranteed reproduction and has not been executed automatically.',
    ]

    missing_data = []
    if request_id is None:
        missing_data.append('Request correlation ID (not recorded on this incident).')
    if not is_supported_method:
        missing_data.append('Valid HTTP method (missing or unsupported on this incident).')
    if is_unknown_route:
        missing_data.append('Resolved URL route (not recorded or marked unknown).')
    elif is_parameterized_route:
        if path_converters:
            converter_list = ', '.join(_safe_comment_repr(c) for c in path_converters)
            missing_data.append(
                f'Concrete URL path parameter value(s) for {converter_list}.'
            )
        else:
            missing_data.append('Concrete URL path parameter value(s).')
    if is_payload_method:
        missing_data.append('Request body payload and Content-Type header (not captured).')
    if is_write_method:
        missing_data.append('Required database state / fixtures before sending the write request.')
    missing_data.extend(
        [
            'Authentication / user permission context (not captured).',
            'Query parameters and allowlisted request headers (not captured).',
            'Expected post-fix HTTP status code and response assertions.',
        ]
    )

    can_scaffold_static_read = (
        is_supported_method
        and not is_write_method
        and not is_unknown_route
        and not is_parameterized_route
    )
    reproducibility = (
        'limited_scaffold' if can_scaffold_static_read else 'insufficient_evidence'
    )

    id_slug = str(incident_id) if incident_id is not None else 'unpersisted'
    method_slug = _slugify(method, fallback='method', max_length=12)
    exc_slug = _slugify(exception_type, fallback='exception', max_length=32)

    filename = f'test_incident_{id_slug}_{exc_slug}.py'
    func_name = f'test_regression_incident_{id_slug}_{method_slug}_{exc_slug}'

    static_path = f'/{raw_route.lstrip("/")}' if (not is_unknown_route and not is_parameterized_route) else None

    lines = [
        '# DRAFT ONLY - Manual developer review required before running.',
        '# This draft is NOT a guaranteed reproduction of the original failure.',
        f'# Incident ID: {incident_id if incident_id is not None else "unknown"}',
        f'# Request ID: {request_id if request_id is not None else "not recorded"}',
        f'# Observed HTTP method: {_safe_comment_repr(method or "unknown")}',
        f'# Observed route template: {_safe_comment_repr(raw_route or "unknown")}',
        f'# Observed exception type: {_safe_comment_repr(exception_type)}',
        '# Note: exception_message and stack_trace are intentionally excluded.',
        '',
        'import pytest',
        'from rest_framework.test import APIClient',
        '',
        '',
        '@pytest.mark.django_db',
        f'def {func_name}():',
        '    pytest.skip(',
        "        'Incomplete regression-test draft: complete all TODOs, review the '",
        "        'request and assertions, and deliberately remove this safety gate '",
        "        'before running the test.'",
        '    )',
        '',
        '    # TODO: Confirm whether this endpoint requires authentication or fixtures.',
        '    # TODO: Add any required query parameters, headers, or database setup.',
        '    client = APIClient()',
        '',
    ]

    if not is_supported_method or is_unknown_route:
        lines.extend(
            [
                '    # TODO: Supply the missing HTTP method and/or concrete endpoint path.',
                '    # Example: response = client.get("/api/your-endpoint/")',
            ]
        )
    elif is_parameterized_route:
        lines.extend(
            [
                f'    # TODO: Replace route template {_safe_comment_repr(raw_route)} with a concrete path.',
                '    path = None',
            ]
        )
        if is_payload_method:
            lines.extend(
                [
                    '    # TODO: Supply the request payload (not captured on this incident).',
                    '    payload = {}',
                    f'    # response = client.{method.lower()}(path, payload, format=\'json\')',
                ]
            )
        else:
            lines.append(f'    # response = client.{method.lower()}(path)')
    else:
        lines.append(f'    path = {static_path!r}')
        if is_payload_method:
            lines.extend(
                [
                    '    # TODO: Supply the request payload (not captured on this incident).',
                    '    payload = {}',
                    f'    response = client.{method.lower()}(path, payload, format=\'json\')',
                ]
            )
        else:
            lines.append(f'    response = client.{method.lower()}(path)')

    lines.extend(
        [
            '    # TODO: Replace with exact expected post-fix status and response assertions.',
            '    # Avoid generic status checks alone; assert the real contract.',
            '',
        ]
    )

    code = '\n'.join(lines)

    # Guarantee generated source is syntactically valid Python before returning.
    ast.parse(code)

    return RegressionTestDraft(
        filename=filename,
        code=code,
        assumptions=tuple(assumptions),
        missing_data=tuple(missing_data),
        reproducibility=reproducibility,
    )
