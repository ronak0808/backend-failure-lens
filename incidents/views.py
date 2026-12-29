import json
import uuid
from datetime import timezone as dt_timezone

from django.conf import settings
from django.http import UnreadablePostError
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from rest_framework import generics, status
from rest_framework.exceptions import ValidationError
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .gemini_client import (
    GeminiConfigurationError,
    GeminiInvalidResponseError,
    GeminiRateLimitError,
    GeminiTimeoutError,
    GeminiUpstreamError,
    investigate_evidence,
)
from .investigation import build_investigation_evidence
from .models import Incident, Project, RegressionVerification
from .project_auth import HasAuthenticatedProject, ProjectAPIKeyAuthentication
from .serializers import (
    IncidentDetailSerializer,
    IncidentIngestSerializer,
    IncidentSerializer,
    ProjectIncidentMetadataSerializer,
    ProjectSummarySerializer,
    RegressionVerificationCreateSerializer,
    RegressionVerificationSerializer,
)
from .services import create_ingested_incident
from .test_generator import generate_regression_test_draft

MAX_INGEST_BODY_BYTES = 65_536
MAX_VERIFICATION_BODY_BYTES = 8_192
_INGEST_READ_CHUNK_BYTES = 8_192


def _parse_iso_datetime(raw_value):
    """Parse an ISO 8601 datetime string into a timezone-aware datetime."""
    if 'T' not in raw_value and 't' not in raw_value and ' ' not in raw_value:
        return None
    try:
        parsed = parse_datetime(raw_value)
    except ValueError:
        return None
    if parsed is None:
        return None
    if timezone.is_naive(parsed):
        return timezone.make_aware(parsed, dt_timezone.utc)
    return parsed


class IncidentPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = 'page_size'
    max_page_size = 100


class ProjectListView(generics.ListAPIView):
    """Read-only list of project names and slugs for dashboard filtering."""

    queryset = Project.objects.order_by('name', 'slug')
    serializer_class = ProjectSummarySerializer
    permission_classes = [IsAuthenticated]


class IncidentListView(generics.ListAPIView):
    queryset = Incident.objects.select_related('project').order_by('-occurred_at', '-id')
    serializer_class = IncidentSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = IncidentPagination

    def get_queryset(self):
        queryset = super().get_queryset()
        params = self.request.query_params
        errors = {}

        project_slug = params.get('project')
        if project_slug:
            if project_slug == 'none':
                queryset = queryset.filter(project__isnull=True)
            else:
                queryset = queryset.filter(project__slug=project_slug)

        request_id = params.get('request_id')
        if request_id:
            try:
                parsed_request_id = uuid.UUID(request_id)
            except ValueError:
                errors['request_id'] = ['Must be a valid UUID.']
            else:
                queryset = queryset.filter(request_id=parsed_request_id)

        exception_type = params.get('exception_type')
        if exception_type:
            queryset = queryset.filter(exception_type=exception_type)

        method = params.get('method')
        if method:
            queryset = queryset.filter(method__iexact=method)

        occurred_after = params.get('occurred_after')
        if occurred_after:
            parsed_after = _parse_iso_datetime(occurred_after)
            if parsed_after is None:
                errors['occurred_after'] = ['Must be a valid ISO 8601 datetime.']
            else:
                queryset = queryset.filter(occurred_at__gte=parsed_after)

        occurred_before = params.get('occurred_before')
        if occurred_before:
            parsed_before = _parse_iso_datetime(occurred_before)
            if parsed_before is None:
                errors['occurred_before'] = ['Must be a valid ISO 8601 datetime.']
            else:
                queryset = queryset.filter(occurred_at__lte=parsed_before)

        if errors:
            raise ValidationError(errors)

        return queryset


class IncidentDetailView(generics.RetrieveAPIView):
    queryset = Incident.objects.select_related('project').prefetch_related('verifications')
    serializer_class = IncidentDetailSerializer
    permission_classes = [IsAuthenticated]


class IncidentRegressionTestView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        incident = get_object_or_404(Incident, pk=pk)
        draft = generate_regression_test_draft(incident)
        return Response(
            {
                'filename': draft.filename,
                'code': draft.code,
                'assumptions': list(draft.assumptions),
                'missing_data': list(draft.missing_data),
                'reproducibility': draft.reproducibility,
            }
        )


class IncidentInvestigateView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        incident = get_object_or_404(Incident, pk=pk)
        evidence = build_investigation_evidence(incident)
        raw_model = getattr(settings, 'GEMINI_MODEL', None)
        model_name = raw_model.strip() if isinstance(raw_model, str) else ''

        try:
            analysis = investigate_evidence(evidence, model=model_name)
        except GeminiConfigurationError:
            return Response(
                {'detail': 'AI investigation is not configured.'},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        except GeminiRateLimitError:
            return Response(
                {'detail': 'AI investigation rate limit exceeded. Try again later.'},
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )
        except GeminiTimeoutError:
            return Response(
                {'detail': 'AI investigation timed out. Try again later.'},
                status=status.HTTP_504_GATEWAY_TIMEOUT,
            )
        except GeminiInvalidResponseError:
            return Response(
                {'detail': 'AI investigation returned an invalid response.'},
                status=status.HTTP_502_BAD_GATEWAY,
            )
        except GeminiUpstreamError:
            return Response(
                {'detail': 'AI investigation service request failed.'},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        return Response(
            {
                'incident_id': incident.id,
                'request_id': (
                    str(incident.request_id)
                    if incident.request_id is not None
                    else None
                ),
                'source': 'gemini_ai',
                'model': model_name,
                'verified': False,
                'observed_evidence': evidence,
                'analysis': analysis,
            },
            status=status.HTTP_200_OK,
        )


class _PayloadTooLarge(Exception):
    """Raised when an ingestion request body exceeds MAX_INGEST_BODY_BYTES."""


def _reject_duplicate_json_keys(pairs):
    obj = {}
    for key, value in pairs:
        if key in obj:
            raise ValueError('Duplicate JSON key.')
        obj[key] = value
    return obj


def _reject_json_constant(value):
    raise ValueError('Invalid JSON constant.')


def _read_bounded_body(django_request, max_bytes=MAX_INGEST_BODY_BYTES):
    """Read at most max_bytes + 1 from the underlying request before JSON parsing.

    Checks Content-Length when present, cached ``_body`` when already read, and
    reads in bounded chunks so missing or misleading headers cannot bypass the cap.
    """
    raw_content_length = django_request.META.get('CONTENT_LENGTH')
    if raw_content_length not in (None, ''):
        try:
            declared_length = int(raw_content_length)
        except (ValueError, TypeError):
            declared_length = None
        if declared_length is not None and declared_length > max_bytes:
            raise _PayloadTooLarge()

    if hasattr(django_request, '_body'):
        cached = django_request._body
        if len(cached) > max_bytes:
            raise _PayloadTooLarge()
        return cached

    buffer = bytearray()
    while True:
        remaining = (max_bytes + 1) - len(buffer)
        chunk = django_request.read(min(_INGEST_READ_CHUNK_BYTES, remaining))
        if not chunk:
            break
        buffer.extend(chunk)
        if len(buffer) > max_bytes:
            raise _PayloadTooLarge()
    return bytes(buffer)


class IncidentIngestView(APIView):
    """Accept sanitized external incident reports authenticated via X-BFL-API-Key."""

    authentication_classes = [ProjectAPIKeyAuthentication]
    permission_classes = [HasAuthenticatedProject]
    # Disable DRF's default JSONParser so body size is enforced before parsing.
    parser_classes = []

    def post(self, request):
        content_type = (request.content_type or '').split(';', 1)[0].strip().lower()
        if content_type and content_type != 'application/json':
            return Response(
                {'detail': 'Content-Type must be application/json.'},
                status=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            )

        try:
            raw_body = _read_bounded_body(request._request, MAX_INGEST_BODY_BYTES)
        except _PayloadTooLarge:
            return Response(
                {'detail': f'Request body exceeds {MAX_INGEST_BODY_BYTES} bytes.'},
                status=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            )
        except UnreadablePostError:
            return Response(
                {'detail': 'Unable to read request body.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not raw_body:
            return Response(
                {'detail': 'Request body must be valid JSON.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            payload = json.loads(
                raw_body.decode('utf-8'),
                object_pairs_hook=_reject_duplicate_json_keys,
                parse_constant=_reject_json_constant,
            )
        except (UnicodeDecodeError, ValueError):
            return Response(
                {'detail': 'Request body must be valid JSON.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not isinstance(payload, dict):
            return Response(
                {'detail': 'Request body must be a JSON object.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = IncidentIngestSerializer(data=payload)
        if not serializer.is_valid():
            return Response(
                {
                    'detail': 'Invalid incident payload.',
                    'errors': serializer.errors,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        project = request.auth
        incident = create_ingested_incident(project, serializer.validated_data)
        return Response(
            {
                'id': incident.id,
                'project': project.slug,
                'received_at': incident.occurred_at.isoformat().replace('+00:00', 'Z'),
                'request_id': (
                    str(incident.request_id)
                    if incident.request_id is not None
                    else None
                ),
            },
            status=status.HTTP_201_CREATED,
        )


class ProjectIncidentDetailView(APIView):
    """Return minimal sanitized incident metadata strictly for the owning project."""

    authentication_classes = [ProjectAPIKeyAuthentication]
    permission_classes = [HasAuthenticatedProject]

    def get(self, request, pk):
        project = request.auth
        incident = get_object_or_404(
            Incident.objects.select_related('project'),
            pk=pk,
            project=project,
        )
        return Response(ProjectIncidentMetadataSerializer(incident).data)


class ProjectIncidentVerificationCreateView(APIView):
    """Persist a bounded, append-only verification report for the owning project."""

    authentication_classes = [ProjectAPIKeyAuthentication]
    permission_classes = [HasAuthenticatedProject]
    parser_classes = []

    def post(self, request, pk):
        project = request.auth
        incident = get_object_or_404(Incident, pk=pk, project=project)

        content_type = (request.content_type or '').split(';', 1)[0].strip().lower()
        if content_type and content_type != 'application/json':
            return Response(
                {'detail': 'Content-Type must be application/json.'},
                status=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            )

        try:
            raw_body = _read_bounded_body(request._request, MAX_VERIFICATION_BODY_BYTES)
        except _PayloadTooLarge:
            return Response(
                {'detail': f'Request body exceeds {MAX_VERIFICATION_BODY_BYTES} bytes.'},
                status=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            )
        except UnreadablePostError:
            return Response(
                {'detail': 'Unable to read request body.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not raw_body:
            return Response(
                {'detail': 'Request body must be valid JSON.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            payload = json.loads(
                raw_body.decode('utf-8'),
                object_pairs_hook=_reject_duplicate_json_keys,
                parse_constant=_reject_json_constant,
            )
        except (UnicodeDecodeError, ValueError):
            return Response(
                {'detail': 'Request body must be valid JSON.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not isinstance(payload, dict):
            return Response(
                {'detail': 'Request body must be a JSON object.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = RegressionVerificationCreateSerializer(data=payload)
        if not serializer.is_valid():
            return Response(
                {
                    'detail': 'Invalid verification payload.',
                    'errors': serializer.errors,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        data = serializer.validated_data
        record = RegressionVerification.objects.create(
            incident=incident,
            project=project,
            contract_id=data['contract_id'],
            test_sha256=data['test_sha256'],
            generator_version=data['generator_version'],
            phase=data['phase'],
            result=data['result'],
            failure_category=data['failure_category'],
            failure_summary=data['failure_summary'],
        )
        return Response(
            {
                **RegressionVerificationSerializer(record).data,
                'incident_id': incident.id,
                'project': project.slug,
            },
            status=status.HTTP_201_CREATED,
        )
