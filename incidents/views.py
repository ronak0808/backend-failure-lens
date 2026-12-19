import uuid
from datetime import timezone as dt_timezone

from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from rest_framework import generics
from rest_framework.exceptions import ValidationError
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Incident
from .serializers import IncidentDetailSerializer, IncidentSerializer
from .test_generator import generate_regression_test_draft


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


class IncidentListView(generics.ListAPIView):
    queryset = Incident.objects.order_by('-occurred_at', '-id')
    serializer_class = IncidentSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = IncidentPagination

    def get_queryset(self):
        queryset = super().get_queryset()
        params = self.request.query_params
        errors = {}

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
    queryset = Incident.objects.all()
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
