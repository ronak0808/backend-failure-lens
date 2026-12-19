from django.views.decorators.http import require_GET
from rest_framework import generics, status
from rest_framework.decorators import api_view
from rest_framework.response import Response

from .models import Organisation, Vendor
from .serializers import OrganisationSerializer, VendorSerializer


@api_view(['GET'])
def health_check(request):
    """Simple health check confirming the Django/DRF backend is running."""
    return Response(
        {'status': 'ok', 'service': 'backend-failure-lens'},
        status=status.HTTP_200_OK,
    )


class OrganisationListCreateView(generics.ListCreateAPIView):
    queryset = Organisation.objects.all()
    serializer_class = OrganisationSerializer


class VendorListCreateView(generics.ListCreateAPIView):
    queryset = Vendor.objects.select_related('organisation').all()
    serializer_class = VendorSerializer


@require_GET
def test_failure(request):
    """Controlled GET-only endpoint for verifying unhandled exception capture."""
    raise RuntimeError('Controlled test failure.')
