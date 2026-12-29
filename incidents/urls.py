from django.urls import path

from .views import (
    IncidentDetailView,
    IncidentInvestigateView,
    IncidentListView,
    IncidentRegressionTestView,
    ProjectListView,
)

urlpatterns = [
    path('', IncidentListView.as_view(), name='incident-list'),
    path('projects/', ProjectListView.as_view(), name='incident-project-list'),
    path('<int:pk>/', IncidentDetailView.as_view(), name='incident-detail'),
    path(
        '<int:pk>/regression-test/',
        IncidentRegressionTestView.as_view(),
        name='incident-regression-test',
    ),
    path(
        '<int:pk>/investigate/',
        IncidentInvestigateView.as_view(),
        name='incident-investigate',
    ),
]
