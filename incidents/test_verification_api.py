import json

import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from incidents.api_keys import generate_project_api_key
from incidents.models import Incident, Project, RegressionVerification

SHA_A = 'a' * 64
SHA_B = 'b' * 64


@pytest.fixture
def two_projects():
    key_a, prefix_a, hash_a = generate_project_api_key()
    proj_a = Project.objects.create(
        name='Project A',
        slug='project-a',
        key_prefix=prefix_a,
        key_hash=hash_a,
        is_active=True,
    )
    key_b, prefix_b, hash_b = generate_project_api_key()
    proj_b = Project.objects.create(
        name='Project B',
        slug='project-b',
        key_prefix=prefix_b,
        key_hash=hash_b,
        is_active=True,
    )
    inc_a = Incident.objects.create(
        project=proj_a,
        method='GET',
        route='api/orders/<int:pk>/unit-average/',
        exception_type='ZeroDivisionError',
        exception_message='division failed token=secret_should_redact',
        stack_trace='views.py:67 in get',
    )
    inc_b = Incident.objects.create(
        project=proj_b,
        method='POST',
        route='api/orders/<int:pk>/charge/',
        exception_type='PaymentGatewayUnavailable',
    )
    local_inc = Incident.objects.create(
        project=None,
        method='GET',
        route='api/local/',
        exception_type='RuntimeError',
    )
    return proj_a, key_a, inc_a, proj_b, key_b, inc_b, local_inc


@pytest.mark.django_db
def test_project_incident_detail_enforces_isolation_and_sanitizes(two_projects):
    proj_a, key_a, inc_a, _proj_b, key_b, inc_b, local_inc = two_projects
    client = APIClient()

    # Valid own-project fetch returns minimal sanitized metadata (no stack_trace).
    res = client.get(
        f'/api/project/incidents/{inc_a.id}/',
        HTTP_X_BFL_API_KEY=key_a,
    )
    assert res.status_code == 200
    assert res.data['id'] == inc_a.id
    assert res.data['project'] == proj_a.slug
    assert res.data['method'] == 'GET'
    assert res.data['route'] == 'api/orders/<int:pk>/unit-average/'
    assert res.data['exception_type'] == 'ZeroDivisionError'
    assert 'secret_should_redact' not in res.data['exception_message']
    assert 'stack_trace' not in res.data

    # Cross-project and local incidents return 404.
    assert (
        client.get(f'/api/project/incidents/{inc_b.id}/', HTTP_X_BFL_API_KEY=key_a).status_code
        == 404
    )
    assert (
        client.get(f'/api/project/incidents/{local_inc.id}/', HTTP_X_BFL_API_KEY=key_a).status_code
        == 404
    )

    # Project key cannot access dashboard incident API.
    assert (
        client.get(f'/api/incidents/{inc_a.id}/', HTTP_X_BFL_API_KEY=key_a).status_code
        in {401, 403}
    )

    # Invalid or missing credentials rejected.
    assert client.get(f'/api/project/incidents/{inc_a.id}/').status_code in {401, 403}
    assert (
        client.get(
            f'/api/project/incidents/{inc_a.id}/',
            HTTP_X_BFL_API_KEY='bfl_pk_deadbeef_' + 'x' * 43,
        ).status_code
        in {401, 403}
    )

    # Cross-project key B can fetch B, not A.
    assert (
        client.get(f'/api/project/incidents/{inc_b.id}/', HTTP_X_BFL_API_KEY=key_b).status_code
        == 200
    )


@pytest.mark.django_db
def test_verification_create_preserves_history_and_surfaces_in_dashboard(two_projects):
    _proj_a, key_a, inc_a, _proj_b, key_b, _inc_b, _local_inc = two_projects
    client = APIClient()
    url = f'/api/project/incidents/{inc_a.id}/verifications/'

    # Phase 1: reproduction passed (caught ZeroDivisionError).
    res1 = client.post(
        url,
        data=json.dumps(
            {
                'contract_id': 'order-unit-average-zero-div',
                'test_sha256': SHA_A,
                'generator_version': '1.0',
                'phase': 'reproduction',
                'result': 'passed',
                'failure_category': 'original_bug',
                'failure_summary': 'ZeroDivisionError api_key=sk_test_fake_secret_1234',
            }
        ),
        content_type='application/json',
        HTTP_X_BFL_API_KEY=key_a,
    )
    assert res1.status_code == 201
    assert 'sk_test_fake_secret_1234' not in res1.data['failure_summary']
    assert '[REDACTED]' in res1.data['failure_summary']

    # Phase 2: fixed passed with same SHA.
    res2 = client.post(
        url,
        data=json.dumps(
            {
                'contract_id': 'order-unit-average-zero-div',
                'test_sha256': SHA_A,
                'generator_version': '1.0',
                'phase': 'fixed',
                'result': 'passed',
                'failure_category': 'none',
                'failure_summary': 'Test passed against fixed code.',
            }
        ),
        content_type='application/json',
        HTTP_X_BFL_API_KEY=key_a,
    )
    assert res2.status_code == 201

    # Another report for same phase appends history instead of overwriting.
    res3 = client.post(
        url,
        data=json.dumps(
            {
                'contract_id': 'order-unit-average-zero-div',
                'test_sha256': SHA_B,
                'generator_version': '1.0',
                'phase': 'reintroduced',
                'result': 'passed',
                'failure_category': 'original_bug',
                'failure_summary': 'Reintroduced bug caught.',
            }
        ),
        content_type='application/json',
        HTTP_X_BFL_API_KEY=key_a,
    )
    assert res3.status_code == 201
    assert RegressionVerification.objects.filter(incident=inc_a).count() == 3

    # Cross-project submission rejected with 404.
    assert (
        client.post(
            url,
            data=json.dumps(
                {
                    'contract_id': 'order-unit-average-zero-div',
                    'test_sha256': SHA_A,
                    'phase': 'fixed',
                    'result': 'passed',
                }
            ),
            content_type='application/json',
            HTTP_X_BFL_API_KEY=key_b,
        ).status_code
        == 404
    )

    # Dashboard user sees verification_summary with all three phases + history.
    user = get_user_model().objects.create_user(username='dev', password='pw')
    dash = APIClient()
    dash.force_authenticate(user=user)
    detail = dash.get(f'/api/incidents/{inc_a.id}/')
    assert detail.status_code == 200
    vs = detail.data['verification_summary']
    assert vs['has_verified_test'] is True
    assert vs['latest_by_phase']['reproduction']['result'] == 'passed'
    assert vs['latest_by_phase']['fixed']['result'] == 'passed'
    assert vs['latest_by_phase']['reintroduced']['test_sha256'] == SHA_B
    assert len(vs['history']) == 3


@pytest.mark.django_db
def test_verification_rejects_malformed_oversized_and_dishonest_payloads(two_projects):
    _proj_a, key_a, inc_a, *_ = two_projects
    client = APIClient()
    url = f'/api/project/incidents/{inc_a.id}/verifications/'

    # Extra field (e.g., generated test code / file path) rejected.
    extra = client.post(
        url,
        data=json.dumps(
            {
                'contract_id': 'safe-id',
                'test_sha256': SHA_A,
                'phase': 'reproduction',
                'result': 'passed',
                'code': 'import os; os.system("id")',
            }
        ),
        content_type='application/json',
        HTTP_X_BFL_API_KEY=key_a,
    )
    assert extra.status_code == 400

    # Tooling failure cannot be marked passed.
    dishonest = client.post(
        url,
        data=json.dumps(
            {
                'contract_id': 'safe-id',
                'test_sha256': SHA_A,
                'phase': 'reproduction',
                'result': 'passed',
                'failure_category': 'import_error',
            }
        ),
        content_type='application/json',
        HTTP_X_BFL_API_KEY=key_a,
    )
    assert dishonest.status_code == 400

    # Duplicate JSON keys rejected.
    dup = client.post(
        url,
        data='{"contract_id":"safe-id","contract_id":"safe-id","test_sha256":"'
        + SHA_A
        + '","phase":"fixed","result":"passed"}',
        content_type='application/json',
        HTTP_X_BFL_API_KEY=key_a,
    )
    assert dup.status_code == 400

    # Oversized payload rejected (> 8,192 bytes).
    huge = client.post(
        url,
        data=json.dumps(
            {
                'contract_id': 'safe-id',
                'test_sha256': SHA_A,
                'phase': 'fixed',
                'result': 'failed',
                'failure_summary': 'x' * 9000,
            }
        ),
        content_type='application/json',
        HTTP_X_BFL_API_KEY=key_a,
    )
    assert huge.status_code == 413
