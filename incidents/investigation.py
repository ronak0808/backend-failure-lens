"""Input evidence builder and strict output validator for AI incident investigation."""

import json
from pathlib import Path, PurePosixPath
import re

from django.conf import settings

from .services import sanitize_exception_message

ALLOWED_EVIDENCE_FIELDS = frozenset(
    {
        'method',
        'route',
        'exception_type',
        'exception_message',
        'stack_trace',
    }
)

ALLOWED_CONFIDENCE_LEVELS = frozenset({'low', 'medium', 'high'})

# Input evidence size caps.
MAX_METHOD_LENGTH = 16
MAX_ROUTE_LENGTH = 255
MAX_EXCEPTION_TYPE_LENGTH = 255
MAX_EVIDENCE_MESSAGE_LENGTH = 1500
MAX_STACK_FRAMES = 30
MAX_STACK_FRAME_LENGTH = 300
MAX_STACK_TRACE_CHARS = 6000

# Model response validation caps.
MAX_RAW_RESPONSE_LENGTH = 50000
MAX_SUMMARY_LENGTH = 600
MAX_POSSIBLE_CAUSES = 5
MAX_CAUSE_LENGTH = 200
MAX_REASONING_LENGTH = 600
MAX_SUPPORTING_EVIDENCE = 5
MAX_OBSERVATION_LENGTH = 300
MAX_INVESTIGATION_STEPS = 8
MAX_STEP_LENGTH = 300
MAX_LIMITATIONS = 6
MAX_LIMITATION_LENGTH = 300

_TOP_LEVEL_KEYS = frozenset(
    {'summary', 'possible_causes', 'investigation_steps', 'limitations'}
)
_CAUSE_KEYS = frozenset(
    {'cause', 'reasoning', 'supporting_evidence', 'confidence'}
)
_EVIDENCE_ITEM_KEYS = frozenset({'field', 'observation'})

_FRAME_LINE_RE = re.compile(r'^(?P<path>.+?):(?P<lineno>\d+) in (?P<func>.+)$')
_SITE_PACKAGES_RE = re.compile(r'(?:^|/)((?:site|dist)-packages)/(?P<rel>.+)$')
_STDLIB_RE = re.compile(r'/lib/python\d+\.\d+/(?P<rel>.+)$')
_WINDOWS_ABS_RE = re.compile(r'^[A-Za-z]:[\\/]')


class InvestigationValidationError(ValueError):
    """Raised when an AI investigation response violates the strict JSON contract."""


def _normalize_frame_path(raw_path, base_dir=None):
    """Replace host-specific absolute paths with safe relative or symbolic prefixes."""
    path_str = str(raw_path or '').strip()
    if not path_str:
        return 'unknown'

    posix_path = path_str.replace('\\', '/')

    if base_dir is not None:
        base_posix = str(Path(base_dir).resolve()).replace('\\', '/').rstrip('/')
        if posix_path == base_posix:
            return '.'
        if posix_path.startswith(f'{base_posix}/'):
            return posix_path[len(base_posix) + 1 :]

    site_match = _SITE_PACKAGES_RE.search(posix_path)
    if site_match:
        return f"<site-packages>/{site_match.group('rel')}"

    stdlib_match = _STDLIB_RE.search(posix_path)
    if stdlib_match:
        return f"<stdlib>/{stdlib_match.group('rel')}"

    if posix_path.startswith('/') or _WINDOWS_ABS_RE.match(path_str):
        basename = PurePosixPath(posix_path).name or 'unknown'
        return f'<external>/{basename}'

    return posix_path


def _normalize_stack_trace(raw_stack_trace, base_dir=None):
    """Normalize frame paths and enforce frame-count and character limits.

    Keeps the most recent frames (closest to the raised exception) when truncating.
    """
    if not raw_stack_trace:
        return []

    raw_lines = [line.strip() for line in str(raw_stack_trace).splitlines() if line.strip()]
    if not raw_lines:
        return []

    normalized_frames = []
    for line in raw_lines:
        match = _FRAME_LINE_RE.match(line)
        if match:
            norm_path = _normalize_frame_path(match.group('path'), base_dir=base_dir)
            frame = f"{norm_path}:{match.group('lineno')} in {match.group('func')}"
        else:
            frame = sanitize_exception_message(line, max_length=MAX_STACK_FRAME_LENGTH)
        normalized_frames.append(frame[:MAX_STACK_FRAME_LENGTH])

    recent_frames = normalized_frames[-MAX_STACK_FRAMES:]
    selected = []
    total_chars = 0
    for frame in reversed(recent_frames):
        next_total = total_chars + len(frame)
        if selected and next_total > MAX_STACK_TRACE_CHARS:
            break
        selected.append(frame[:MAX_STACK_TRACE_CHARS])
        total_chars = next_total

    selected.reverse()
    return selected


def build_investigation_evidence(incident):
    """Build the minimal, re-sanitized, size-limited evidence payload for Gemini.

    Excludes correlation and host metadata such as ``id``, ``request_id``,
    ``occurred_at``, and absolute local filesystem paths.
    """
    base_dir = getattr(settings, 'BASE_DIR', None)
    method = str(getattr(incident, 'method', '') or '').strip()[:MAX_METHOD_LENGTH]
    raw_route = str(getattr(incident, 'route', '') or '').strip()
    route = sanitize_exception_message(raw_route, max_length=MAX_ROUTE_LENGTH)
    exception_type = str(getattr(incident, 'exception_type', '') or '').strip()[
        :MAX_EXCEPTION_TYPE_LENGTH
    ]
    raw_message = getattr(incident, 'exception_message', '') or ''
    exception_message = sanitize_exception_message(
        raw_message,
        max_length=MAX_EVIDENCE_MESSAGE_LENGTH,
    )
    raw_stack_trace = getattr(incident, 'stack_trace', '') or ''
    stack_trace = _normalize_stack_trace(raw_stack_trace, base_dir=base_dir)

    return {
        'method': method,
        'route': route,
        'exception_type': exception_type,
        'exception_message': exception_message,
        'stack_trace': stack_trace,
    }


def _reject_duplicate_keys(pairs):
    obj = {}
    for key, value in pairs:
        if key in obj:
            raise InvestigationValidationError('Duplicate JSON key in response.')
        obj[key] = value
    return obj


def _reject_non_standard_constants(value):
    raise InvestigationValidationError(f'Unsupported JSON constant: {value}.')


def _validate_exact_keys(mapping, expected_keys, context):
    if not isinstance(mapping, dict):
        raise InvestigationValidationError(f'{context} must be a JSON object.')
    actual_keys = set(mapping.keys())
    missing = sorted(expected_keys - actual_keys)
    extra = sorted(actual_keys - expected_keys)
    if missing:
        raise InvestigationValidationError(
            f'{context} missing required key(s): {", ".join(missing)}.'
        )
    if extra:
        raise InvestigationValidationError(
            f'{context} contains unexpected key(s): {", ".join(extra)}.'
        )


def _validate_string(value, max_length, field_name, *, allow_empty=False):
    if not isinstance(value, str):
        raise InvestigationValidationError(f'{field_name} must be a string.')
    cleaned = value.strip()
    if not allow_empty and not cleaned:
        raise InvestigationValidationError(f'{field_name} must not be empty.')
    if len(cleaned) > max_length:
        raise InvestigationValidationError(
            f'{field_name} exceeds maximum length of {max_length} characters.'
        )
    return cleaned


def _validate_string_list(value, min_items, max_items, max_item_length, field_name):
    if not isinstance(value, list):
        raise InvestigationValidationError(f'{field_name} must be a list.')
    if len(value) < min_items or len(value) > max_items:
        raise InvestigationValidationError(
            f'{field_name} must contain between {min_items} and {max_items} item(s).'
        )
    return [
        _validate_string(item, max_item_length, f'{field_name}[{index}]')
        for index, item in enumerate(value)
    ]


def _validate_supporting_evidence(value, context, evidence=None):
    if not isinstance(value, list):
        raise InvestigationValidationError(f'{context} must be a list.')
    if len(value) < 1 or len(value) > MAX_SUPPORTING_EVIDENCE:
        raise InvestigationValidationError(
            f'{context} must contain between 1 and {MAX_SUPPORTING_EVIDENCE} item(s).'
        )

    validated = []
    for index, item in enumerate(value):
        item_ctx = f'{context}[{index}]'
        _validate_exact_keys(item, _EVIDENCE_ITEM_KEYS, item_ctx)
        field = item['field']
        if not isinstance(field, str) or field not in ALLOWED_EVIDENCE_FIELDS:
            raise InvestigationValidationError(
                f'{item_ctx}.field must be one of: {", ".join(sorted(ALLOWED_EVIDENCE_FIELDS))}.'
            )
        if evidence is not None and not evidence.get(field):
            raise InvestigationValidationError(
                f'{item_ctx}.field "{field}" is empty in the provided evidence.'
            )
        observation = _validate_string(
            item['observation'],
            MAX_OBSERVATION_LENGTH,
            f'{item_ctx}.observation',
        )
        validated.append({'field': field, 'observation': observation})
    return validated


def validate_investigation_response(raw_text, evidence=None):
    """Parse and strictly validate Gemini's JSON investigation response.

    Raises ``InvestigationValidationError`` on malformed JSON, missing or extra
    keys, invalid types, disallowed confidence/evidence fields, or size violations.
    """
    if not isinstance(raw_text, str):
        raise InvestigationValidationError('Model response must be a JSON string.')
    if not raw_text.strip():
        raise InvestigationValidationError('Model response must not be empty.')
    if len(raw_text) > MAX_RAW_RESPONSE_LENGTH:
        raise InvestigationValidationError(
            f'Model response exceeds maximum length of {MAX_RAW_RESPONSE_LENGTH} characters.'
        )

    try:
        parsed = json.loads(
            raw_text,
            object_pairs_hook=_reject_duplicate_keys,
            parse_constant=_reject_non_standard_constants,
        )
    except InvestigationValidationError:
        raise
    except (json.JSONDecodeError, TypeError, ValueError) as exc:
        raise InvestigationValidationError('Model response is not valid JSON.') from exc

    _validate_exact_keys(parsed, _TOP_LEVEL_KEYS, 'response')

    summary = _validate_string(parsed['summary'], MAX_SUMMARY_LENGTH, 'summary')

    raw_causes = parsed['possible_causes']
    if not isinstance(raw_causes, list):
        raise InvestigationValidationError('possible_causes must be a list.')
    if len(raw_causes) < 1 or len(raw_causes) > MAX_POSSIBLE_CAUSES:
        raise InvestigationValidationError(
            f'possible_causes must contain between 1 and {MAX_POSSIBLE_CAUSES} item(s).'
        )

    possible_causes = []
    for index, raw_cause in enumerate(raw_causes):
        cause_ctx = f'possible_causes[{index}]'
        _validate_exact_keys(raw_cause, _CAUSE_KEYS, cause_ctx)
        confidence = raw_cause['confidence']
        if not isinstance(confidence, str) or confidence not in ALLOWED_CONFIDENCE_LEVELS:
            raise InvestigationValidationError(
                f'{cause_ctx}.confidence must be one of: high, low, medium.'
            )
        possible_causes.append(
            {
                'cause': _validate_string(
                    raw_cause['cause'], MAX_CAUSE_LENGTH, f'{cause_ctx}.cause'
                ),
                'reasoning': _validate_string(
                    raw_cause['reasoning'], MAX_REASONING_LENGTH, f'{cause_ctx}.reasoning'
                ),
                'supporting_evidence': _validate_supporting_evidence(
                    raw_cause['supporting_evidence'],
                    f'{cause_ctx}.supporting_evidence',
                    evidence=evidence,
                ),
                'confidence': confidence,
            }
        )

    investigation_steps = _validate_string_list(
        parsed['investigation_steps'],
        min_items=1,
        max_items=MAX_INVESTIGATION_STEPS,
        max_item_length=MAX_STEP_LENGTH,
        field_name='investigation_steps',
    )
    limitations = _validate_string_list(
        parsed['limitations'],
        min_items=0,
        max_items=MAX_LIMITATIONS,
        max_item_length=MAX_LIMITATION_LENGTH,
        field_name='limitations',
    )

    return {
        'summary': summary,
        'possible_causes': possible_causes,
        'investigation_steps': investigation_steps,
        'limitations': limitations,
    }
