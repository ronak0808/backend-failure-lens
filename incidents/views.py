from rest_framework import generics
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import IsAuthenticated

from .models import Incident
from .serializers import IncidentDetailSerializer, IncidentSerializer


class IncidentPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = 'page_size'
    max_page_size = 100


class IncidentListView(generics.ListAPIView):
    queryset = Incident.objects.order_by('-occurred_at', '-id')
    serializer_class = IncidentSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = IncidentPagination


class IncidentDetailView(generics.RetrieveAPIView):
    queryset = Incident.objects.all()
    serializer_class = IncidentDetailSerializer
    permission_classes = [IsAuthenticated]
