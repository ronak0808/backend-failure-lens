import importlib
import logging

import pytest
from django.test import Client
from django.urls import clear_url_caches

import config.urls
import sample_api.urls

from .models import Incident
from .services import capture_incident


def _reload_urls():
    importlib.reload(sample_api.urls)
    importlib.reload(config.urls)
    clear_url_caches()


@pytest.fixture
def debug_urls(settings):
    """Enable DEBUG=True and reload URLconfs so /api/test-failure/ is mounted."""
    settings.DEBUG = True
    _reload_urls()
    try:
        yield
    finally:
        settings.DEBUG = False
        _reload_urls()


@pytest.fixture
def no_raise_client():
    """Django test client configured to return HTTP 500 instead of re-raising."""
    return Client(raise_request_exception=False)


@pytest.mark.django_db
def test_unhandled_exception_returns_500_and_captures_incident(debug_urls, no_raise_client):
    response = no_raise_client.get('/api/test-failure/?secret=do-not-store')

    assert response.status_code == 500
    assert Incident.objects.count() == 1

    incident = Incident.objects.get()
    assert incident.method == 'GET'
    assert incident.route == 'api/test-failure/'
    assert incident.exception_type == 'RuntimeError'
    assert incident.occurred_at is not None


@pytest.mark.django_db
def test_successful_health_request_does_not_create_incident(no_raise_client):
    response = no_raise_client.get('/api/health/')

    assert response.status_code == 200
    assert Incident.objects.count() == 0


@pytest.mark.django_db
def test_capture_failure_does_not_replace_original_500(
    debug_urls,
    no_raise_client,
    monkeypatch,
    caplog,
):
    def broken_capture(request, exception):
        raise RuntimeError('Database unavailable')

    monkeypatch.setattr('incidents.middleware.capture_incident', broken_capture)

    with caplog.at_level(logging.ERROR, logger='incidents.middleware'):
        response = no_raise_client.get('/api/test-failure/')

    assert response.status_code == 500
    assert Incident.objects.count() == 0
    assert 'Failed to capture incident' in caplog.text


@pytest.mark.django_db
def test_test_failure_endpoint_unavailable_when_debug_false(settings, no_raise_client):
    settings.DEBUG = False
    _reload_urls()

    response = no_raise_client.get('/api/test-failure/')

    assert response.status_code == 404
    assert Incident.objects.count() == 0


@pytest.mark.django_db
def test_capture_incident_service_handles_missing_resolver_match(rf):
    request = rf.get('/unmatched/?token=secret')

    incident = capture_incident(request, ValueError('sensitive message'))

    assert incident.method == 'GET'
    assert incident.route == 'unknown'
    assert incident.exception_type == 'ValueError'
