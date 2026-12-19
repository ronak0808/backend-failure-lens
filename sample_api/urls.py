from django.conf import settings
from django.urls import path

from .views import (
    OrganisationListCreateView,
    VendorListCreateView,
    health_check,
    test_failure,
)

urlpatterns = [
    path('health/', health_check, name='health-check'),
    path(
        'organisations/',
        OrganisationListCreateView.as_view(),
        name='organisation-list-create',
    ),
    path(
        'vendors/',
        VendorListCreateView.as_view(),
        name='vendor-list-create',
    ),
]

if settings.DEBUG:
    urlpatterns.append(
        path('test-failure/', test_failure, name='test-failure'),
    )
