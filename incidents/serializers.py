from rest_framework import serializers

from .models import (
    FAILURE_CATEGORIES,
    TOOLING_FAILURE_CATEGORIES,
    Incident,
    Project,
    RegressionVerification,
)
from .services import (
    MAX_EXCEPTION_MESSAGE_LENGTH,
    MAX_STACK_TRACE_LENGTH,
    format_stack_frames,
    sanitize_message_text,
)

MAX_INGEST_STACK_FRAMES = 50
MAX_FRAME_FILENAME_LENGTH = 500
MAX_FRAME_FUNCTION_LENGTH = 255
MAX_FRAME_LINENO = 10_000_000
MAX_VERIFICATION_SUMMARY_LENGTH = 500

_INGEST_ALLOWED_FIELDS = frozenset(
    {
        'request_id',
        'method',
        'route',
        'exception_type',
        'exception_message',
        'stack_trace',
    }
)
_FRAME_ALLOWED_FIELDS = frozenset({'filename', 'lineno', 'function'})


class ProjectSummarySerializer(serializers.ModelSerializer):
    class Meta:
        model = Project
        fields = ['name', 'slug']
        read_only_fields = fields


class IncidentSerializer(serializers.ModelSerializer):
    project = ProjectSummarySerializer(read_only=True, allow_null=True)

    class Meta:
        model = Incident
        fields = [
            'id',
            'occurred_at',
            'project',
            'method',
            'route',
            'exception_type',
        ]
        read_only_fields = fields


class RegressionVerificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = RegressionVerification
        fields = [
            'id',
            'contract_id',
            'test_sha256',
            'generator_version',
            'phase',
            'result',
            'failure_category',
            'failure_summary',
            'verified_at',
        ]
        read_only_fields = fields


class IncidentDetailSerializer(IncidentSerializer):
    verification_summary = serializers.SerializerMethodField()

    class Meta(IncidentSerializer.Meta):
        fields = [
            *IncidentSerializer.Meta.fields,
            'request_id',
            'exception_message',
            'stack_trace',
            'verification_summary',
        ]
        read_only_fields = fields

    def get_verification_summary(self, obj):
        rows = list(obj.verifications.all()[:20])
        latest_by_phase = {
            'reproduction': None,
            'fixed': None,
            'reintroduced': None,
        }
        for row in rows:
            if row.phase in latest_by_phase and latest_by_phase[row.phase] is None:
                latest_by_phase[row.phase] = RegressionVerificationSerializer(row).data
        return {
            'has_verified_test': bool(rows),
            'latest_by_phase': latest_by_phase,
            'history': RegressionVerificationSerializer(rows[:10], many=True).data,
        }


class ProjectIncidentMetadataSerializer(serializers.ModelSerializer):
    project = serializers.CharField(source='project.slug', read_only=True)
    route = serializers.SerializerMethodField()
    exception_message = serializers.SerializerMethodField()

    class Meta:
        model = Incident
        fields = [
            'id',
            'project',
            'request_id',
            'occurred_at',
            'method',
            'route',
            'exception_type',
            'exception_message',
        ]
        read_only_fields = fields

    def get_route(self, obj):
        return sanitize_message_text(obj.route, max_length=255)

    def get_exception_message(self, obj):
        return sanitize_message_text(obj.exception_message, max_length=500)


class _StrictObjectSerializer(serializers.Serializer):
    allowed_fields = frozenset()

    def to_internal_value(self, data):
        if not isinstance(data, dict):
            raise serializers.ValidationError(
                {'non_field_errors': ['Expected a JSON object.']}
            )
        unknown = set(data.keys()) - self.allowed_fields
        if unknown:
            raise serializers.ValidationError(
                {'non_field_errors': ['Unexpected field(s) are not allowed.']}
            )
        return super().to_internal_value(data)


class _StrictCharField(serializers.CharField):
    """CharField that rejects non-string primitives such as ints, bools, or lists."""

    def to_internal_value(self, data):
        if not isinstance(data, str):
            raise serializers.ValidationError('Must be a string.')
        return super().to_internal_value(data)


class _StrictIntField(serializers.IntegerField):
    """IntegerField that rejects booleans and non-integer strings."""

    def to_internal_value(self, data):
        if isinstance(data, bool) or not isinstance(data, int):
            raise serializers.ValidationError('Must be an integer.')
        return super().to_internal_value(data)


class IngestStackFrameSerializer(_StrictObjectSerializer):
    allowed_fields = _FRAME_ALLOWED_FIELDS

    filename = _StrictCharField(
        allow_blank=False,
        trim_whitespace=True,
        max_length=MAX_FRAME_FILENAME_LENGTH,
    )
    lineno = _StrictIntField(min_value=1, max_value=MAX_FRAME_LINENO)
    function = _StrictCharField(
        allow_blank=False,
        trim_whitespace=True,
        max_length=MAX_FRAME_FUNCTION_LENGTH,
    )


class IncidentIngestSerializer(_StrictObjectSerializer):
    allowed_fields = _INGEST_ALLOWED_FIELDS

    request_id = serializers.UUIDField(required=False, allow_null=True, default=None)
    method = _StrictCharField(allow_blank=False, trim_whitespace=True, max_length=16)
    route = _StrictCharField(allow_blank=False, trim_whitespace=True, max_length=255)
    exception_type = _StrictCharField(
        allow_blank=False,
        trim_whitespace=True,
        max_length=255,
    )
    exception_message = _StrictCharField(
        allow_blank=True,
        trim_whitespace=False,
        max_length=MAX_EXCEPTION_MESSAGE_LENGTH,
    )
    stack_trace = serializers.ListField(
        child=IngestStackFrameSerializer(),
        allow_empty=True,
        max_length=MAX_INGEST_STACK_FRAMES,
    )

    def to_internal_value(self, data):
        if isinstance(data, dict) and 'request_id' in data:
            raw_id = data['request_id']
            if raw_id is not None and not isinstance(raw_id, str):
                raise serializers.ValidationError(
                    {'request_id': ['Must be a valid UUID string or null.']}
                )
        if isinstance(data, dict) and 'stack_trace' in data:
            if not isinstance(data['stack_trace'], list):
                raise serializers.ValidationError(
                    {'stack_trace': ['Must be a list of frame objects.']}
                )
        return super().to_internal_value(data)

    def validate_stack_trace(self, frames):
        formatted = format_stack_frames(frames)
        if len(formatted) > MAX_STACK_TRACE_LENGTH:
            raise serializers.ValidationError(
                f'Formatted stack trace exceeds {MAX_STACK_TRACE_LENGTH} characters.'
            )
        return frames


_VERIFICATION_ALLOWED_FIELDS = frozenset(
    {
        'contract_id',
        'test_sha256',
        'generator_version',
        'phase',
        'result',
        'failure_category',
        'failure_summary',
    }
)
_SHA256_RE = None
_CONTRACT_ID_RE = None


def _is_valid_sha256(value):
    global _SHA256_RE
    if _SHA256_RE is None:
        import re

        _SHA256_RE = re.compile(r'^[0-9a-f]{64}$')
    return bool(_SHA256_RE.fullmatch(value))


def _is_valid_contract_id(value):
    global _CONTRACT_ID_RE
    if _CONTRACT_ID_RE is None:
        import re

        _CONTRACT_ID_RE = re.compile(r'^[a-z0-9][a-z0-9_-]{1,79}$')
    return bool(_CONTRACT_ID_RE.fullmatch(value))


class RegressionVerificationCreateSerializer(_StrictObjectSerializer):
    allowed_fields = _VERIFICATION_ALLOWED_FIELDS

    contract_id = _StrictCharField(allow_blank=False, trim_whitespace=True, max_length=80)
    test_sha256 = _StrictCharField(allow_blank=False, trim_whitespace=True, max_length=64)
    generator_version = _StrictCharField(
        allow_blank=False,
        trim_whitespace=True,
        max_length=32,
        required=False,
        default='1.0',
    )
    phase = _StrictCharField(allow_blank=False, trim_whitespace=True, max_length=20)
    result = _StrictCharField(allow_blank=False, trim_whitespace=True, max_length=20)
    failure_category = _StrictCharField(
        allow_blank=True,
        trim_whitespace=True,
        max_length=64,
        required=False,
        default='',
    )
    failure_summary = _StrictCharField(
        allow_blank=True,
        trim_whitespace=True,
        max_length=MAX_VERIFICATION_SUMMARY_LENGTH,
        required=False,
        default='',
    )

    def validate_contract_id(self, value):
        if not _is_valid_contract_id(value):
            raise serializers.ValidationError('Must be a valid contract identifier.')
        return value

    def validate_test_sha256(self, value):
        lowered = value.lower()
        if not _is_valid_sha256(lowered):
            raise serializers.ValidationError('Must be a 64-character hex SHA-256 digest.')
        return lowered

    def validate_phase(self, value):
        if value not in {'reproduction', 'fixed', 'reintroduced'}:
            raise serializers.ValidationError(
                "Must be one of 'reproduction', 'fixed', or 'reintroduced'."
            )
        return value

    def validate_result(self, value):
        if value not in {'passed', 'failed', 'blocked'}:
            raise serializers.ValidationError(
                "Must be one of 'passed', 'failed', or 'blocked'."
            )
        return value

    def validate_failure_category(self, value):
        if value not in FAILURE_CATEGORIES:
            raise serializers.ValidationError('Unsupported failure category.')
        return value

    def validate_failure_summary(self, value):
        if '\x00' in value:
            raise serializers.ValidationError('Must not contain null bytes.')
        return sanitize_message_text(value, max_length=MAX_VERIFICATION_SUMMARY_LENGTH)

    def validate(self, attrs):
        result = attrs.get('result')
        category = attrs.get('failure_category', '')
        if result == 'passed' and category in TOOLING_FAILURE_CATEGORIES:
            raise serializers.ValidationError(
                {'result': ['Tooling or blocked failures cannot be marked as passed.']}
            )
        if category == 'missing_recipe' and result != 'blocked':
            raise serializers.ValidationError(
                {'result': ['Missing recipe reports must have result=blocked.']}
            )
        return attrs
