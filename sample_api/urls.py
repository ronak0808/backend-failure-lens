from django.urls import path

from .views import (
    OrganisationListCreateView,
    VendorListCreateView,
    health_check,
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
