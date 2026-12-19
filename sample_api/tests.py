import pytest
from django.urls import reverse
from rest_framework.test import APIClient

from .models import Organisation, Vendor


@pytest.fixture
def api_client():
    return APIClient()


def test_health_endpoint_returns_ok(api_client):
    response = api_client.get(reverse('health-check'))

    assert response.status_code == 200
    assert response.json() == {
        'status': 'ok',
        'service': 'backend-failure-lens',
    }


@pytest.mark.django_db
def test_create_organisation(api_client):
    response = api_client.post(
        reverse('organisation-list-create'),
        {'name': 'Acme Corp'},
        format='json',
    )

    assert response.status_code == 201
    data = response.json()
    assert data['name'] == 'Acme Corp'
    assert 'id' in data
    assert 'created_at' in data
    assert Organisation.objects.filter(id=data['id'], name='Acme Corp').exists()


@pytest.mark.django_db
def test_list_organisations(api_client):
    org_a = Organisation.objects.create(name='Acme Corp')
    org_b = Organisation.objects.create(name='Globex')

    response = api_client.get(reverse('organisation-list-create'))

    assert response.status_code == 200
    data = response.json()
    assert [item['id'] for item in data] == [org_a.id, org_b.id]
    assert [item['name'] for item in data] == ['Acme Corp', 'Globex']


@pytest.mark.django_db
@pytest.mark.parametrize('payload', [{}, {'name': ''}, {'name': '   '}])
def test_create_organisation_validation_errors(api_client, payload):
    response = api_client.post(
        reverse('organisation-list-create'),
        payload,
        format='json',
    )

    assert response.status_code == 400
    assert 'name' in response.json()
    assert Organisation.objects.count() == 0


@pytest.mark.django_db
def test_create_vendor(api_client):
    organisation = Organisation.objects.create(name='Acme Corp')

    response = api_client.post(
        reverse('vendor-list-create'),
        {
            'organisation': organisation.id,
            'name': 'Northwind Supplies',
            'email': 'billing@northwind.example',
        },
        format='json',
    )

    assert response.status_code == 201
    data = response.json()
    assert data['organisation'] == organisation.id
    assert data['name'] == 'Northwind Supplies'
    assert data['email'] == 'billing@northwind.example'
    assert 'id' in data
    assert 'created_at' in data
    assert Vendor.objects.filter(id=data['id'], organisation=organisation).exists()


@pytest.mark.django_db
def test_list_vendors(api_client):
    organisation = Organisation.objects.create(name='Acme Corp')
    vendor_a = Vendor.objects.create(
        organisation=organisation,
        name='Vendor One',
        email='one@example.com',
    )
    vendor_b = Vendor.objects.create(
        organisation=organisation,
        name='Vendor Two',
        email='two@example.com',
    )

    response = api_client.get(reverse('vendor-list-create'))

    assert response.status_code == 200
    data = response.json()
    assert [item['id'] for item in data] == [vendor_a.id, vendor_b.id]
    assert [item['email'] for item in data] == ['one@example.com', 'two@example.com']


@pytest.mark.django_db
@pytest.mark.parametrize(
    ('payload', 'expected_error_field'),
    [
        ({'name': 'No Org Vendor', 'email': 'a@example.com'}, 'organisation'),
        ({'organisation': 9999, 'name': 'Ghost Org', 'email': 'a@example.com'}, 'organisation'),
        ({'name': '', 'email': 'a@example.com'}, 'name'),
        ({'name': 'Bad Email', 'email': 'not-an-email'}, 'email'),
    ],
)
def test_create_vendor_validation_errors(api_client, payload, expected_error_field):
    organisation = Organisation.objects.create(name='Acme Corp')
    if 'organisation' not in payload:
        # Leave organisation missing only for the first case.
        if expected_error_field != 'organisation':
            payload = {**payload, 'organisation': organisation.id}

    response = api_client.post(
        reverse('vendor-list-create'),
        payload,
        format='json',
    )

    assert response.status_code == 400
    assert expected_error_field in response.json()
    assert Vendor.objects.count() == 0


@pytest.mark.django_db
def test_organisation_can_have_multiple_vendors_and_cascades_delete(api_client):
    org_response = api_client.post(
        reverse('organisation-list-create'),
        {'name': 'Acme Corp'},
        format='json',
    )
    assert org_response.status_code == 201
    organisation_id = org_response.json()['id']

    for name, email in [
        ('Cloud Host', 'cloud@example.com'),
        ('Payroll Co', 'payroll@example.com'),
    ]:
        vendor_response = api_client.post(
            reverse('vendor-list-create'),
            {'organisation': organisation_id, 'name': name, 'email': email},
            format='json',
        )
        assert vendor_response.status_code == 201

    organisation = Organisation.objects.get(id=organisation_id)
    assert organisation.vendors.count() == 2
    assert list(organisation.vendors.values_list('name', flat=True)) == [
        'Cloud Host',
        'Payroll Co',
    ]

    organisation.delete()
    assert Vendor.objects.count() == 0
