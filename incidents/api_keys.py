"""Project API key generation, hashing, and constant-time verification helpers."""

import hashlib
import hmac
import re
import secrets

from .models import Project

API_KEY_HEADER = 'X-BFL-API-Key'
_API_KEY_RE = re.compile(
    r'^bfl_pk_(?P<prefix>[0-9a-f]{8})_(?P<secret>[A-Za-z0-9_-]{43})$'
)
_PREFIX_RE = re.compile(r'^[0-9a-f]{8}$')


def hash_api_key(raw_key):
    """Return the SHA-256 hex digest for an API key string."""
    return hashlib.sha256(raw_key.encode('utf-8')).hexdigest()


def extract_key_prefix(raw_key):
    """Extract the non-secret 8-hex-character prefix from a valid API key."""
    if not isinstance(raw_key, str):
        return None
    match = _API_KEY_RE.fullmatch(raw_key.strip())
    if match is None:
        return None
    return match.group('prefix')


def generate_project_api_key(prefix=None):
    """Generate a high-entropy project API key returning (full_key, prefix, hash)."""
    if prefix is None:
        key_prefix = secrets.token_hex(4)
    elif isinstance(prefix, str) and _PREFIX_RE.fullmatch(prefix):
        key_prefix = prefix
    else:
        raise ValueError('Key prefix must be 8 lowercase hexadecimal characters.')

    secret_part = secrets.token_urlsafe(32)
    full_key = f'bfl_pk_{key_prefix}_{secret_part}'
    return full_key, key_prefix, hash_api_key(full_key)


def extract_api_key_from_request(request):
    """Read an API key from the X-BFL-API-Key header only (never query params)."""
    headers = getattr(request, 'headers', None)
    if headers is None:
        return None
    raw_value = headers.get(API_KEY_HEADER)
    if not isinstance(raw_value, str):
        return None
    stripped = raw_value.strip()
    return stripped or None


def verify_project_api_key(raw_key):
    """Verify a raw API key and return its active Project, or None if invalid."""
    prefix = extract_key_prefix(raw_key)
    if prefix is None:
        return None

    project = Project.objects.filter(key_prefix=prefix).first()
    if project is None or not project.is_active:
        return None

    candidate_hash = hash_api_key(raw_key.strip())
    if not hmac.compare_digest(project.key_hash, candidate_hash):
        return None

    return project
