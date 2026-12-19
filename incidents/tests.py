import ast
import importlib
import logging
import re
import uuid

import pytest
from datetime import datetime, timedelta, timezone as dt_timezone

from types import SimpleNamespace

from django.contrib.auth import get_user_model
from django.test import Client
from django.urls import clear_url_caches, reverse
from django.utils import timezone
from rest_framework.exceptions import APIException
from rest_framework.settings import api_settings
from rest_framework.test import APIClient, APIRequestFactory
from rest_framework.views import APIView

import config.urls
import sample_api.urls

from .exception_handlers import custom_exception_handler
from .middleware import RequestIDMiddleware
from .models import Incident
from .serializers import IncidentDetailSerializer, IncidentSerializer
from .services import (
    MAX_EXCEPTION_MESSAGE_LENGTH,
    MAX_STACK_TRACE_LENGTH,
    capture_incident,
    extract_stack_trace,
    sanitize_exception_message,
)
from .test_generator import generate_regression_test_draft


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


APPROVED_INCIDENT_FIELDS = {'id', 'occurred_at', 'method', 'route', 'exception_type'}
APPROVED_INCIDENT_DETAIL_FIELDS = APPROVED_INCIDENT_FIELDS | {
    'request_id',
    'exception_message',
    'stack_trace',
}


@pytest.fixture
def api_client():
    return APIClient()


@pytest.fixture
def authenticated_client(db, api_client):
    user = get_user_model().objects.create_user(
        username='developer',
        password='safe-test-password',
    )
    api_client.force_authenticate(user=user)
    return api_client


@pytest.mark.django_db
def test_authenticated_user_can_list_incidents(authenticated_client):
    incident = Incident.objects.create(
        method='GET',
        route='api/test-failure/',
        exception_type='RuntimeError',
    )

    response = authenticated_client.get(reverse('incident-list'))

    assert response.status_code == 200
    body = response.json()
    assert body['count'] == 1
    assert body['next'] is None
    assert body['previous'] is None
    assert len(body['results']) == 1
    assert body['results'][0]['id'] == incident.id
    assert set(body['results'][0].keys()) == APPROVED_INCIDENT_FIELDS


@pytest.mark.django_db
def test_authenticated_user_can_retrieve_incident(authenticated_client):
    incident = Incident.objects.create(
        method='POST',
        route='api/vendors/',
        exception_type='KeyError',
        exception_message='Missing key',
        stack_trace='/app/views.py:12 in post',
    )

    response = authenticated_client.get(
        reverse('incident-detail', kwargs={'pk': incident.id})
    )

    assert response.status_code == 200
    data = response.json()
    assert set(data.keys()) == APPROVED_INCIDENT_DETAIL_FIELDS
    assert data['id'] == incident.id
    assert data['method'] == 'POST'
    assert data['route'] == 'api/vendors/'
    assert data['exception_type'] == 'KeyError'
    assert data['exception_message'] == 'Missing key'
    assert data['stack_trace'] == '/app/views.py:12 in post'


@pytest.mark.django_db
def test_unauthenticated_requests_cannot_access_incidents(api_client):
    incident = Incident.objects.create(
        method='GET',
        route='api/test-failure/',
        exception_type='RuntimeError',
    )

    list_response = api_client.get(reverse('incident-list'))
    detail_response = api_client.get(
        reverse('incident-detail', kwargs={'pk': incident.id})
    )

    assert list_response.status_code == 403
    assert detail_response.status_code == 403


@pytest.mark.django_db
def test_list_incidents_ordered_newest_first(authenticated_client):
    now = timezone.now()
    older = Incident.objects.create(
        method='GET',
        route='api/older/',
        exception_type='ValueError',
    )
    middle = Incident.objects.create(
        method='GET',
        route='api/middle/',
        exception_type='KeyError',
    )
    newest = Incident.objects.create(
        method='GET',
        route='api/newest/',
        exception_type='RuntimeError',
    )
    Incident.objects.filter(pk=older.pk).update(occurred_at=now - timedelta(minutes=10))
    Incident.objects.filter(pk=middle.pk).update(occurred_at=now - timedelta(minutes=5))
    Incident.objects.filter(pk=newest.pk).update(occurred_at=now)

    response = authenticated_client.get(reverse('incident-list'))

    assert response.status_code == 200
    returned_ids = [item['id'] for item in response.json()['results']]
    assert returned_ids == [newest.id, middle.id, older.id]


@pytest.mark.django_db
def test_list_incidents_default_pagination(authenticated_client):
    Incident.objects.bulk_create(
        [
            Incident(
                method='GET',
                route=f'api/route-{index}/',
                exception_type='RuntimeError',
            )
            for index in range(25)
        ]
    )

    page_one = authenticated_client.get(reverse('incident-list'))
    assert page_one.status_code == 200
    body_one = page_one.json()
    assert body_one['count'] == 25
    assert len(body_one['results']) == 20
    assert body_one['next'] is not None
    assert body_one['previous'] is None

    page_two = authenticated_client.get(reverse('incident-list'), {'page': 2})
    assert page_two.status_code == 200
    body_two = page_two.json()
    assert body_two['count'] == 25
    assert len(body_two['results']) == 5
    assert body_two['next'] is None
    assert body_two['previous'] is not None


@pytest.mark.django_db
def test_list_incidents_caps_page_size_at_max(authenticated_client):
    Incident.objects.bulk_create(
        [
            Incident(
                method='GET',
                route=f'api/route-{index}/',
                exception_type='RuntimeError',
            )
            for index in range(105)
        ]
    )

    custom_page = authenticated_client.get(reverse('incident-list'), {'page_size': 5})
    assert custom_page.status_code == 200
    assert len(custom_page.json()['results']) == 5

    oversized_page = authenticated_client.get(
        reverse('incident-list'),
        {'page_size': 500},
    )
    assert oversized_page.status_code == 200
    assert oversized_page.json()['count'] == 105
    assert len(oversized_page.json()['results']) == 100


@pytest.mark.django_db
def test_nonexistent_incident_returns_404(authenticated_client):
    response = authenticated_client.get(
        reverse('incident-detail', kwargs={'pk': 999999})
    )

    assert response.status_code == 404


def test_incident_serializer_fields_are_read_only():
    serializer = IncidentSerializer()

    assert set(serializer.fields.keys()) == APPROVED_INCIDENT_FIELDS
    assert all(field.read_only for field in serializer.fields.values())


@pytest.mark.django_db
def test_incident_endpoints_reject_write_methods(authenticated_client):
    incident = Incident.objects.create(
        method='GET',
        route='api/test-failure/',
        exception_type='RuntimeError',
    )

    post_response = authenticated_client.post(reverse('incident-list'), {}, format='json')
    patch_response = authenticated_client.patch(
        reverse('incident-detail', kwargs={'pk': incident.id}),
        {'method': 'POST'},
        format='json',
    )
    delete_response = authenticated_client.delete(
        reverse('incident-detail', kwargs={'pk': incident.id})
    )

    assert post_response.status_code == 405
    assert patch_response.status_code == 405
    assert delete_response.status_code == 405


class _ServerFailureAPIView(APIView):
    def get(self, request):
        raise APIException('Internal failure')


def test_drf_exception_handler_is_registered():
    assert api_settings.EXCEPTION_HANDLER is custom_exception_handler


@pytest.mark.django_db
def test_drf_handled_5xx_exception_creates_incident():
    factory = APIRequestFactory()
    request = factory.get('/api/drf-500/?secret=do-not-store')
    request.resolver_match = SimpleNamespace(route='api/drf-500/')

    response = _ServerFailureAPIView.as_view()(request)

    assert response.status_code == 500
    assert response.data == {'detail': 'Internal failure'}
    assert Incident.objects.count() == 1

    incident = Incident.objects.get()
    assert incident.method == 'GET'
    assert incident.route == 'api/drf-500/'
    assert incident.exception_type == 'APIException'


@pytest.mark.django_db
def test_drf_validation_error_400_does_not_create_incident(api_client):
    response = api_client.post(
        reverse('organisation-list-create'),
        {'name': ''},
        format='json',
    )

    assert response.status_code == 400
    assert Incident.objects.count() == 0


@pytest.mark.django_db
def test_drf_not_found_error_404_does_not_create_incident(authenticated_client):
    response = authenticated_client.get(
        reverse('incident-detail', kwargs={'pk': 999999})
    )

    assert response.status_code == 404
    assert Incident.objects.count() == 0


@pytest.mark.django_db
def test_drf_handler_returns_none_for_unhandled_exception_without_capturing():
    factory = APIRequestFactory()
    request = factory.get('/api/unhandled/')
    request.resolver_match = SimpleNamespace(route='api/unhandled/')

    response = custom_exception_handler(
        RuntimeError('Unhandled DRF view error'),
        {'request': request},
    )

    assert response is None
    assert Incident.objects.count() == 0


@pytest.mark.django_db
def test_drf_5xx_preserves_response_when_capture_fails(monkeypatch, caplog):
    def broken_capture(request, exception):
        raise RuntimeError('Database unavailable')

    monkeypatch.setattr('incidents.exception_handlers.capture_incident', broken_capture)

    factory = APIRequestFactory()
    request = factory.get('/api/drf-500/')
    request.resolver_match = SimpleNamespace(route='api/drf-500/')

    with caplog.at_level(logging.ERROR, logger='incidents.exception_handlers'):
        response = _ServerFailureAPIView.as_view()(request)

    assert response.status_code == 500
    assert response.data == {'detail': 'Internal failure'}
    assert Incident.objects.count() == 0
    assert 'Failed to capture incident' in caplog.text


@pytest.mark.django_db
def test_unhandled_exception_captured_once_by_middleware(debug_urls, no_raise_client):
    response = no_raise_client.get('/api/test-failure/')

    assert response.status_code == 500
    assert Incident.objects.count() == 1
    incident = Incident.objects.get()
    assert incident.exception_type == 'RuntimeError'
    assert incident.exception_message == 'Controlled test failure.'
    assert 'in test_failure' in incident.stack_trace
    assert 'raise RuntimeError' not in incident.stack_trace


@pytest.mark.django_db
def test_drf_5xx_populates_exception_message_and_stack_trace():
    factory = APIRequestFactory()
    request = factory.get('/api/drf-500/')
    request.resolver_match = SimpleNamespace(route='api/drf-500/')

    response = _ServerFailureAPIView.as_view()(request)

    assert response.status_code == 500
    incident = Incident.objects.get()
    assert incident.exception_message == 'Internal failure'
    assert 'in get' in incident.stack_trace
    assert 'raise APIException' not in incident.stack_trace


@pytest.mark.parametrize(
    ('raw_message', 'forbidden_value', 'expected_substring'),
    [
        ('Login failed for password=supersecret', 'supersecret', 'password=[REDACTED]'),
        ('Invalid {"password": "my secret pass"}', 'my secret pass', '"password": "[REDACTED]"'),
        ("token='tok_12345' rejected", 'tok_12345', "token='[REDACTED]'"),
        ('access_token=abc_def_ghi expired', 'abc_def_ghi', 'access_token=[REDACTED]'),
        ('secret=topsecret&user=alice', 'topsecret', 'secret=[REDACTED]&user=alice'),
        ('api_key=sk_live_12345 denied', 'sk_live_12345', 'api_key=[REDACTED]'),
        ('x-api-key: key-98765 invalid', 'key-98765', 'x-api-key: [REDACTED]'),
        ('api key: key-54321 invalid', 'key-54321', 'api key: [REDACTED]'),
        (
            'Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig',
            'eyJhbGciOiJIUzI1NiJ9',
            'Authorization: Bearer [REDACTED]',
        ),
        ('Authorization: Basic dXNlcjpwYXNz', 'dXNlcjpwYXNz', 'Authorization: Basic [REDACTED]'),
        ('authorization=raw_header_secret', 'raw_header_secret', 'authorization=[REDACTED]'),
        ('Failed with Bearer standalone.jwt.token', 'standalone.jwt.token', 'Bearer [REDACTED]'),
        ('SECRET_KEY=django-insecure-mysecret123', 'mysecret123', 'SECRET_KEY=[REDACTED]'),
        (
            'AWS_SECRET_ACCESS_KEY=wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
            'wJalrXUtnFEMI',
            'AWS_SECRET_ACCESS_KEY=[REDACTED]',
        ),
        ('private_key=-----BEGIN-SECRET-KEY-----', 'BEGIN-SECRET-KEY', 'private_key=[REDACTED]'),
        ('api_key_value=sk_test_999', 'sk_test_999', 'api_key_value=[REDACTED]'),
        (
            'Invalid {"password": "foo\\"bar_secret_leak"}',
            'bar_secret_leak',
            '"password": "[REDACTED]"',
        ),
        (
            'postgres://admin:super_db_pass@db.internal:5432/prod',
            'super_db_pass',
            'postgres://admin:[REDACTED]@db.internal:5432/prod',
        ),
        (
            'Cookie: sessionid=abc123sessionsecret',
            'abc123sessionsecret',
            'Cookie: [REDACTED]',
        ),
        (
            'Authorization: Bearer tok1; next=ok',
            'tok1',
            'Authorization: Bearer [REDACTED]; next=ok',
        ),
    ],
)
def test_sanitize_exception_message_redacts_sensitive_values(
    raw_message,
    forbidden_value,
    expected_substring,
):
    sanitized = sanitize_exception_message(RuntimeError(raw_message))

    assert forbidden_value not in sanitized
    assert expected_substring in sanitized


def test_extract_stack_trace_excludes_locals_and_source_lines():
    def inner_failing_function():
        local_secret_value = 'do-not-expose-local'
        raise RuntimeError(f'boom')

    try:
        inner_failing_function()
    except RuntimeError as exc:
        trace = extract_stack_trace(exc)

    assert 'tests.py:' in trace
    assert 'in inner_failing_function' in trace
    assert 'do-not-expose-local' not in trace
    assert 'local_secret_value' not in trace
    assert 'raise RuntimeError' not in trace


@pytest.mark.django_db
def test_capture_incident_handles_exception_without_traceback(rf):
    request = rf.get('/api/no-tb/')
    exc = ValueError('Exception without traceback')

    incident = capture_incident(request, exc)

    assert incident.exception_type == 'ValueError'
    assert incident.exception_message == 'Exception without traceback'
    assert incident.stack_trace == ''


def test_exception_message_and_stack_trace_length_limits():
    long_message = 'x' * (MAX_EXCEPTION_MESSAGE_LENGTH + 500)
    sanitized = sanitize_exception_message(RuntimeError(long_message))
    assert len(sanitized) == MAX_EXCEPTION_MESSAGE_LENGTH

    secret_at_boundary = ('a' * (MAX_EXCEPTION_MESSAGE_LENGTH - 12)) + 'password=boundarysecret'
    boundary_sanitized = sanitize_exception_message(RuntimeError(secret_at_boundary))
    assert len(boundary_sanitized) == MAX_EXCEPTION_MESSAGE_LENGTH
    assert 'boundarysecret' not in boundary_sanitized

    def recurse(depth):
        if depth == 0:
            raise RuntimeError('deep')
        return recurse(depth - 1)

    try:
        recurse(300)
    except RuntimeError as exc:
        trace = extract_stack_trace(exc)

    assert len(trace) <= MAX_STACK_TRACE_LENGTH
    assert trace.count('in recurse') > 1


def test_incident_detail_serializer_fields_are_read_only():
    serializer = IncidentDetailSerializer()

    assert set(serializer.fields.keys()) == APPROVED_INCIDENT_DETAIL_FIELDS
    assert all(field.read_only for field in serializer.fields.values())


@pytest.mark.django_db
def test_incident_list_remains_compact_while_detail_includes_evidence(
    authenticated_client,
):
    incident = Incident.objects.create(
        method='GET',
        route='api/test-failure/',
        exception_type='RuntimeError',
        exception_message='Redacted detail message',
        stack_trace='/app/sample_api/views.py:25 in test_failure',
    )

    list_response = authenticated_client.get(reverse('incident-list'))
    detail_response = authenticated_client.get(
        reverse('incident-detail', kwargs={'pk': incident.id})
    )

    assert list_response.status_code == 200
    assert set(list_response.json()['results'][0].keys()) == APPROVED_INCIDENT_FIELDS

    assert detail_response.status_code == 200
    detail_data = detail_response.json()
    assert set(detail_data.keys()) == APPROVED_INCIDENT_DETAIL_FIELDS
    assert detail_data['exception_message'] == 'Redacted detail message'
    assert detail_data['stack_trace'] == '/app/sample_api/views.py:25 in test_failure'


def test_drf_capture_failure_log_does_not_leak_exception_secrets(monkeypatch, caplog):
    def broken_capture(request, exception):
        raise RuntimeError('internal db secret details')

    monkeypatch.setattr('incidents.exception_handlers.capture_incident', broken_capture)

    with caplog.at_level(logging.ERROR, logger='incidents.exception_handlers'):
        try:
            raise APIException('Login failed password=ULTRA_SECRET_VALUE')
        except APIException as exc:
            response = custom_exception_handler(exc, {'request': None})

    assert response.status_code == 500
    assert 'ULTRA_SECRET_VALUE' not in caplog.text
    assert 'internal db secret details' not in caplog.text
    assert 'RuntimeError' in caplog.text


@pytest.mark.django_db
def test_middleware_capture_failure_log_does_not_leak_error_details(
    debug_urls,
    no_raise_client,
    monkeypatch,
    caplog,
):
    def broken_capture(request, exception):
        raise RuntimeError('internal db secret details')

    monkeypatch.setattr('incidents.middleware.capture_incident', broken_capture)

    with caplog.at_level(logging.ERROR, logger='incidents.middleware'):
        response = no_raise_client.get('/api/test-failure/')

    assert response.status_code == 500
    assert 'internal db secret details' not in caplog.text
    assert 'RuntimeError' in caplog.text


def test_sanitize_and_extract_handle_unusual_exception_and_traceback():
    class BrokenMessageError(Exception):
        def __str__(self):
            raise RuntimeError('cannot stringify')

    assert sanitize_exception_message(BrokenMessageError()) == ''

    unusual_exc = SimpleNamespace(__traceback__=SimpleNamespace(bad='traceback'))
    assert extract_stack_trace(unusual_exc) == ''


def test_every_request_receives_unique_valid_uuid_header(no_raise_client):
    first = no_raise_client.get('/api/health/')
    second = no_raise_client.get('/api/health/')

    assert first.status_code == 200
    assert second.status_code == 200

    first_id = uuid.UUID(first['X-Request-ID'])
    second_id = uuid.UUID(second['X-Request-ID'])
    assert first_id.version == 4
    assert second_id.version == 4
    assert first_id != second_id


def test_client_supplied_request_id_is_not_reused(no_raise_client):
    spoofed_id = '11111111-1111-4111-8111-111111111111'
    response = no_raise_client.get('/api/health/', HTTP_X_REQUEST_ID=spoofed_id)

    assert response.status_code == 200
    header_id = response['X-Request-ID']
    assert header_id != spoofed_id
    assert uuid.UUID(header_id).version == 4


@pytest.mark.django_db
def test_middleware_captured_incident_stores_matching_request_id(debug_urls, no_raise_client):
    response = no_raise_client.get('/api/test-failure/')

    assert response.status_code == 500
    header_id = response['X-Request-ID']
    assert uuid.UUID(header_id).version == 4

    incident = Incident.objects.get()
    assert str(incident.request_id) == header_id


@pytest.mark.django_db
def test_drf_captured_incident_stores_matching_request_id():
    middleware = RequestIDMiddleware(lambda req: _ServerFailureAPIView.as_view()(req))
    factory = APIRequestFactory()
    request = factory.get('/api/drf-500/')
    request.resolver_match = SimpleNamespace(route='api/drf-500/')

    response = middleware(request)

    assert response.status_code == 500
    header_id = response['X-Request-ID']
    assert uuid.UUID(header_id).version == 4

    incident = Incident.objects.get()
    assert str(incident.request_id) == header_id


@pytest.mark.django_db
def test_existing_incident_without_request_id_remains_valid(rf, authenticated_client):
    # Direct service call with no RequestIDMiddleware attached.
    incident = capture_incident(rf.get('/api/no-id/'), ValueError('missing id'))
    assert incident.request_id is None

    # Invalid request_id attribute is handled safely without breaking capture.
    bad_request = rf.get('/api/bad-id/')
    bad_request.request_id = 'not-a-uuid'
    bad_incident = capture_incident(bad_request, ValueError('invalid id'))
    assert bad_incident.request_id is None

    detail_response = authenticated_client.get(
        reverse('incident-detail', kwargs={'pk': incident.id})
    )
    assert detail_response.status_code == 200
    assert detail_response.json()['request_id'] is None


@pytest.mark.django_db
def test_filter_incidents_by_request_id(authenticated_client):
    target_id = uuid.uuid4()
    other_id = uuid.uuid4()
    target = Incident.objects.create(
        request_id=target_id,
        method='GET',
        route='api/a/',
        exception_type='RuntimeError',
    )
    Incident.objects.create(
        request_id=other_id,
        method='GET',
        route='api/b/',
        exception_type='RuntimeError',
    )

    response = authenticated_client.get(
        reverse('incident-list'),
        {'request_id': str(target_id)},
    )

    assert response.status_code == 200
    data = response.json()
    assert data['count'] == 1
    assert [item['id'] for item in data['results']] == [target.id]
    assert set(data['results'][0].keys()) == APPROVED_INCIDENT_FIELDS


@pytest.mark.django_db
def test_filter_incidents_by_exception_type_exact_match(authenticated_client):
    runtime = Incident.objects.create(
        method='GET',
        route='api/a/',
        exception_type='RuntimeError',
    )
    Incident.objects.create(
        method='GET',
        route='api/b/',
        exception_type='ValueError',
    )

    exact = authenticated_client.get(
        reverse('incident-list'),
        {'exception_type': 'RuntimeError'},
    )
    wrong_case = authenticated_client.get(
        reverse('incident-list'),
        {'exception_type': 'runtimeerror'},
    )

    assert exact.status_code == 200
    assert [item['id'] for item in exact.json()['results']] == [runtime.id]
    assert wrong_case.status_code == 200
    assert wrong_case.json()['count'] == 0
    assert wrong_case.json()['results'] == []


@pytest.mark.django_db
@pytest.mark.parametrize('query_method', ['get', 'GET', 'Get'])
def test_filter_incidents_by_method_case_insensitive(authenticated_client, query_method):
    get_incident = Incident.objects.create(
        method='GET',
        route='api/a/',
        exception_type='RuntimeError',
    )
    Incident.objects.create(
        method='POST',
        route='api/b/',
        exception_type='RuntimeError',
    )

    response = authenticated_client.get(
        reverse('incident-list'),
        {'method': query_method},
    )

    assert response.status_code == 200
    assert [item['id'] for item in response.json()['results']] == [get_incident.id]


@pytest.mark.django_db
def test_filter_incidents_by_occurred_after_and_before_with_timezones(authenticated_client):
    t1 = datetime(2026, 12, 19, 10, 0, 0, tzinfo=dt_timezone.utc)
    t2 = datetime(2026, 12, 19, 11, 0, 0, tzinfo=dt_timezone.utc)
    t3 = datetime(2026, 12, 19, 12, 0, 0, tzinfo=dt_timezone.utc)

    first = Incident.objects.create(method='GET', route='api/1/', exception_type='RuntimeError')
    second = Incident.objects.create(method='GET', route='api/2/', exception_type='RuntimeError')
    third = Incident.objects.create(method='GET', route='api/3/', exception_type='RuntimeError')
    Incident.objects.filter(pk=first.pk).update(occurred_at=t1)
    Incident.objects.filter(pk=second.pk).update(occurred_at=t2)
    Incident.objects.filter(pk=third.pk).update(occurred_at=t3)

    # 16:30+05:30 equals 11:00Z (inclusive lower bound).
    after_resp = authenticated_client.get(
        reverse('incident-list'),
        {'occurred_after': '2026-12-19T16:30:00+05:30'},
    )
    assert after_resp.status_code == 200
    assert [item['id'] for item in after_resp.json()['results']] == [third.id, second.id]

    # 11:00Z inclusive upper bound.
    before_resp = authenticated_client.get(
        reverse('incident-list'),
        {'occurred_before': '2026-12-19T11:00:00Z'},
    )
    assert before_resp.status_code == 200
    assert [item['id'] for item in before_resp.json()['results']] == [second.id, first.id]

    # Naive ISO datetime is treated as UTC cleanly.
    range_resp = authenticated_client.get(
        reverse('incident-list'),
        {
            'occurred_after': '2026-12-19T10:30:00',
            'occurred_before': '2026-12-19T11:30:00Z',
        },
    )
    assert range_resp.status_code == 200
    assert [item['id'] for item in range_resp.json()['results']] == [second.id]


@pytest.mark.django_db
def test_filter_incidents_combined_and_empty_results(authenticated_client):
    target_id = uuid.uuid4()
    ts = datetime(2026, 12, 19, 10, 0, 0, tzinfo=dt_timezone.utc)
    match = Incident.objects.create(
        request_id=target_id,
        method='POST',
        route='api/match/',
        exception_type='KeyError',
    )
    wrong_method = Incident.objects.create(
        request_id=uuid.uuid4(),
        method='GET',
        route='api/wrong-method/',
        exception_type='KeyError',
    )
    Incident.objects.filter(pk__in=[match.pk, wrong_method.pk]).update(occurred_at=ts)

    combined = authenticated_client.get(
        reverse('incident-list'),
        {
            'request_id': str(target_id),
            'exception_type': 'KeyError',
            'method': 'post',
            'occurred_after': '2026-12-19T09:59:00Z',
            'occurred_before': '2026-12-19T10:01:00Z',
        },
    )
    assert combined.status_code == 200
    assert [item['id'] for item in combined.json()['results']] == [match.id]

    empty = authenticated_client.get(
        reverse('incident-list'),
        {'exception_type': 'KeyError', 'method': 'DELETE'},
    )
    assert empty.status_code == 200
    assert empty.json()['count'] == 0
    assert empty.json()['results'] == []


@pytest.mark.django_db
@pytest.mark.parametrize(
    ('params', 'expected_error_keys'),
    [
        ({'request_id': 'not-a-uuid'}, {'request_id'}),
        ({'occurred_after': 'not-a-datetime'}, {'occurred_after'}),
        ({'occurred_after': '2026-12-19'}, {'occurred_after'}),
        ({'occurred_before': '2026-99-99T00:00:00Z'}, {'occurred_before'}),
        (
            {'request_id': 'bad-id', 'occurred_after': 'bad-dt', 'occurred_before': 'bad-dt'},
            {'request_id', 'occurred_after', 'occurred_before'},
        ),
    ],
)
def test_filter_incidents_invalid_params_return_400(
    authenticated_client,
    params,
    expected_error_keys,
):
    response = authenticated_client.get(reverse('incident-list'), params)

    assert response.status_code == 400
    assert expected_error_keys <= set(response.json().keys())
    assert Incident.objects.count() == 0


@pytest.mark.django_db
def test_filter_incidents_preserves_ordering_and_pagination(authenticated_client):
    now = timezone.now()
    matching = Incident.objects.bulk_create(
        [
            Incident(
                method='POST',
                route=f'api/match-{index}/',
                exception_type='RuntimeError',
            )
            for index in range(25)
        ]
    )
    Incident.objects.bulk_create(
        [
            Incident(
                method='GET',
                route=f'api/other-{index}/',
                exception_type='ValueError',
            )
            for index in range(5)
        ]
    )
    for idx, incident in enumerate(matching):
        Incident.objects.filter(pk=incident.pk).update(
            occurred_at=now + timedelta(seconds=idx)
        )

    page_one = authenticated_client.get(
        reverse('incident-list'),
        {'method': 'post', 'exception_type': 'RuntimeError'},
    )
    assert page_one.status_code == 200
    body_one = page_one.json()
    assert body_one['count'] == 25
    assert len(body_one['results']) == 20
    assert body_one['next'] is not None
    assert body_one['results'][0]['id'] == matching[-1].id

    page_two = authenticated_client.get(
        reverse('incident-list'),
        {'method': 'post', 'exception_type': 'RuntimeError', 'page': 2},
    )
    assert page_two.status_code == 200
    body_two = page_two.json()
    assert body_two['count'] == 25
    assert len(body_two['results']) == 5
    assert body_two['next'] is None
    assert body_two['results'][-1]['id'] == matching[0].id


@pytest.mark.django_db
def test_filter_incidents_still_requires_authentication(api_client):
    response = api_client.get(reverse('incident-list'), {'method': 'GET'})

    assert response.status_code == 403


def _assert_draft_safety(draft, incident):
    """Verify every draft parses cleanly and obeys safety/honesty invariants."""
    tree = ast.parse(draft.code)
    assert 'DRAFT ONLY' in draft.code
    assert 'NOT a guaranteed reproduction' in draft.code
    assert 'pytest.skip(' in draft.code
    assert 'TODO:' in draft.code
    assert 'status_code < 500' not in draft.code
    assert re.fullmatch(r'test_incident_[a-z0-9_]+\.py', draft.filename)

    func_defs = [node for node in tree.body if isinstance(node, ast.FunctionDef)]
    assert len(func_defs) == 1
    assert re.fullmatch(r'test_[a-z0-9_]+', func_defs[0].name)

    # Safety gate must be the first executable statement so drafts never fire requests.
    first_stmt = func_defs[0].body[0]
    assert isinstance(first_stmt, ast.Expr)
    assert isinstance(first_stmt.value, ast.Call)
    assert isinstance(first_stmt.value.func, ast.Attribute)
    assert isinstance(first_stmt.value.func.value, ast.Name)
    assert first_stmt.value.func.value.id == 'pytest'
    assert first_stmt.value.func.attr == 'skip'

    if getattr(incident, 'exception_message', ''):
        assert incident.exception_message not in draft.code
    if getattr(incident, 'stack_trace', ''):
        assert incident.stack_trace not in draft.code


@pytest.mark.django_db
def test_generate_draft_for_static_get_route():
    req_id = uuid.uuid4()
    incident = Incident.objects.create(
        request_id=req_id,
        method='GET',
        route='api/test-failure/',
        exception_type='RuntimeError',
        exception_message='SECRET_MESSAGE_DO_NOT_EMBED',
        stack_trace='/secret/path/views.py:10 in boom',
    )

    draft = generate_regression_test_draft(incident)

    _assert_draft_safety(draft, incident)
    assert draft.reproducibility == 'limited_scaffold'
    assert f'# Incident ID: {incident.id}' in draft.code
    assert f'# Request ID: {req_id}' in draft.code
    assert "path = '/api/test-failure/'" in draft.code
    assert 'response = client.get(path)' in draft.code
    assert draft.code.index('pytest.skip(') < draft.code.index('client = APIClient()')
    assert draft.code.index('pytest.skip(') < draft.code.index('response = client.get(path)')
    assert 'complete all TODOs' in draft.code
    assert 'review the' in draft.code
    assert 'deliberately remove this safety gate' in draft.code
    assert draft.assumptions
    assert draft.missing_data


@pytest.mark.django_db
@pytest.mark.parametrize('method', ['POST', 'PUT', 'PATCH', 'DELETE'])
def test_generate_draft_for_write_methods_identifies_missing_data(method):
    incident = Incident.objects.create(
        request_id=uuid.uuid4(),
        method=method,
        route='api/vendors/',
        exception_type='KeyError',
        exception_message='internal key detail',
        stack_trace='/app/views.py:42 in handle',
    )

    draft = generate_regression_test_draft(incident)

    _assert_draft_safety(draft, incident)
    assert draft.reproducibility == 'insufficient_evidence'
    missing_text = ' '.join(draft.missing_data)
    assert 'database state' in missing_text
    if method in {'POST', 'PUT', 'PATCH'}:
        request_call = f"client.{method.lower()}(path, payload, format='json')"
        assert 'Request body payload' in missing_text
        assert 'payload = {}' in draft.code
        assert request_call in draft.code
        assert draft.code.index('pytest.skip(') < draft.code.index('client = APIClient()')
        assert draft.code.index('pytest.skip(') < draft.code.index(request_call)
    else:
        assert 'payload = {}' not in draft.code
        assert 'client.delete(path)' in draft.code
        assert draft.code.index('pytest.skip(') < draft.code.index('client = APIClient()')
        assert draft.code.index('pytest.skip(') < draft.code.index('client.delete(path)')


@pytest.mark.django_db
def test_generate_draft_for_parameterized_route():
    incident = Incident.objects.create(
        request_id=uuid.uuid4(),
        method='GET',
        route='api/incidents/<int:pk>/',
        exception_type='RuntimeError',
    )

    draft = generate_regression_test_draft(incident)

    _assert_draft_safety(draft, incident)
    assert draft.reproducibility == 'insufficient_evidence'
    assert any('<int:pk>' in item for item in draft.missing_data)
    assert 'path = None' in draft.code
    assert "client.get('/api/incidents/<int:pk>/')" not in draft.code
    assert draft.code.index('pytest.skip(') < draft.code.index('client = APIClient()')
    assert draft.code.index('pytest.skip(') < draft.code.index('# response = client.get(path)')


@pytest.mark.django_db
@pytest.mark.parametrize('route', ['unknown', ''])
def test_generate_draft_for_unknown_route(route):
    incident = Incident.objects.create(
        request_id=uuid.uuid4(),
        method='GET',
        route=route,
        exception_type='RuntimeError',
    )

    draft = generate_regression_test_draft(incident)

    _assert_draft_safety(draft, incident)
    assert draft.reproducibility == 'insufficient_evidence'
    assert any('Resolved URL route' in item for item in draft.missing_data)
    assert 'response = client.get(' not in '\n'.join(
        line for line in draft.code.splitlines() if not line.lstrip().startswith('#')
    )


@pytest.mark.django_db
def test_generate_draft_for_missing_request_id():
    incident = Incident.objects.create(
        request_id=None,
        method='GET',
        route='api/health/',
        exception_type='RuntimeError',
    )

    draft = generate_regression_test_draft(incident)

    _assert_draft_safety(draft, incident)
    assert '# Request ID: not recorded' in draft.code
    assert any('Request correlation ID' in item for item in draft.missing_data)


def test_generate_draft_for_empty_evidence():
    incident = SimpleNamespace(
        id=None,
        request_id=None,
        method='',
        route='',
        exception_type='',
        exception_message='DO_NOT_LEAK_MESSAGE',
        stack_trace='DO_NOT_LEAK_TRACE',
    )

    draft = generate_regression_test_draft(incident)

    _assert_draft_safety(draft, incident)
    assert draft.reproducibility == 'insufficient_evidence'
    assert '# Incident ID: unknown' in draft.code
    assert '# Request ID: not recorded' in draft.code
    missing_text = ' '.join(draft.missing_data)
    assert 'Valid HTTP method' in missing_text
    assert 'Resolved URL route' in missing_text


def test_generate_draft_prevents_quote_newline_and_code_injection():
    malicious_route = "api/x/'; import os; os.system('id')\n\"\"\"\nassert True #"
    malicious_exc = "BoomError\nimport subprocess\n'''\ndef evil(): pass"
    malicious_method = "GET\nimport sys"
    incident = SimpleNamespace(
        id=99,
        request_id='not-a-valid-uuid\nimport os',
        method=malicious_method,
        route=malicious_route,
        exception_type=malicious_exc,
        exception_message="secret_token='abc'\nimport shutil",
        stack_trace='/tmp/evil.py:1 in x\nimport os',
    )

    draft = generate_regression_test_draft(incident)

    _assert_draft_safety(draft, incident)
    tree = ast.parse(draft.code)
    imports = [
        node for node in ast.walk(tree)
        if isinstance(node, (ast.Import, ast.ImportFrom))
    ]
    imported_names = {
        alias.name
        for node in imports
        for alias in node.names
    }
    assert imported_names == {'pytest', 'APIClient'}
    # No injected statements exist in executable AST nodes.
    assert not any(isinstance(node, ast.Assert) for node in ast.walk(tree))
    all_func_names = [
        node.name for node in ast.walk(tree) if isinstance(node, ast.FunctionDef)
    ]
    assert len(all_func_names) == 1
    assert all_func_names[0].startswith('test_regression_incident_99_')
    # Every comment line mentioning malicious input remains single-line escaped.
    for line in draft.code.splitlines():
        if line.startswith('# Observed '):
            assert '\\n' not in line
    assert "secret_token='abc'" not in draft.code
    assert '/tmp/evil.py' not in draft.code


@pytest.mark.django_db
def test_regression_test_endpoint_returns_expected_fields_and_does_not_mutate_db(
    authenticated_client,
):
    req_id = uuid.uuid4()
    incident = Incident.objects.create(
        request_id=req_id,
        method='GET',
        route='api/test-failure/',
        exception_type='RuntimeError',
        exception_message='SECRET_DETAIL_MESSAGE',
        stack_trace='/secret/views.py:10 in test_failure',
    )
    snapshot_before = Incident.objects.values().get(pk=incident.pk)

    response = authenticated_client.get(
        reverse('incident-regression-test', kwargs={'pk': incident.pk})
    )

    assert response.status_code == 200
    data = response.json()
    assert set(data.keys()) == {
        'filename',
        'code',
        'assumptions',
        'missing_data',
        'reproducibility',
    }
    assert data['reproducibility'] == 'limited_scaffold'
    assert isinstance(data['assumptions'], list) and data['assumptions']
    assert isinstance(data['missing_data'], list) and data['missing_data']
    assert '# DRAFT ONLY' in data['code']
    assert 'pytest.skip(' in data['code']
    assert 'SECRET_DETAIL_MESSAGE' not in data['code']
    assert '/secret/views.py' not in data['code']

    assert Incident.objects.count() == 1
    assert Incident.objects.values().get(pk=incident.pk) == snapshot_before


@pytest.mark.django_db
def test_regression_test_endpoint_requires_authentication(api_client):
    incident = Incident.objects.create(
        method='GET',
        route='api/test-failure/',
        exception_type='RuntimeError',
    )

    response = api_client.get(
        reverse('incident-regression-test', kwargs={'pk': incident.pk})
    )

    assert response.status_code == 403


@pytest.mark.django_db
def test_regression_test_endpoint_returns_404_for_missing_incident(authenticated_client):
    response = authenticated_client.get(
        reverse('incident-regression-test', kwargs={'pk': 999999})
    )

    assert response.status_code == 404
    assert Incident.objects.count() == 0


@pytest.mark.django_db
def test_regression_test_endpoint_does_not_execute_generated_code(
    authenticated_client,
    monkeypatch,
):
    incident = Incident.objects.create(
        method='GET',
        route='api/test-failure/',
        exception_type='RuntimeError',
    )

    def fail_if_called(*args, **kwargs):
        raise AssertionError('Generated test code must not be executed')

    monkeypatch.setattr('subprocess.run', fail_if_called)
    monkeypatch.setattr('subprocess.Popen', fail_if_called)
    monkeypatch.setattr('builtins.exec', fail_if_called)
    monkeypatch.setattr('builtins.eval', fail_if_called)

    response = authenticated_client.get(
        reverse('incident-regression-test', kwargs={'pk': incident.pk})
    )

    assert response.status_code == 200
    assert 'pytest.skip(' in response.json()['code']


@pytest.mark.django_db
def test_regression_test_endpoint_rejects_write_methods(authenticated_client):
    incident = Incident.objects.create(
        method='GET',
        route='api/test-failure/',
        exception_type='RuntimeError',
    )
    url = reverse('incident-regression-test', kwargs={'pk': incident.pk})

    assert authenticated_client.post(url, {}, format='json').status_code == 405
    assert authenticated_client.delete(url).status_code == 405
