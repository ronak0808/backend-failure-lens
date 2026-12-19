from django.urls import path

from .views import (
    IncidentDetailView,
    IncidentListView,
    IncidentRegressionTestView,
)

urlpatterns = [
    path('', IncidentListView.as_view(), name='incident-list'),
    path('<int:pk>/', IncidentDetailView.as_view(), name='incident-detail'),
    path(
        '<int:pk>/regression-test/',
        IncidentRegressionTestView.as_view(),
        name='incident-regression-test',
    ),
]
