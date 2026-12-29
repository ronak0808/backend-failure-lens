"""Dedicated DRF authentication and permission classes for project API keys."""

from django.contrib.auth.models import AnonymousUser
from rest_framework.authentication import BaseAuthentication
from rest_framework.exceptions import AuthenticationFailed
from rest_framework.permissions import BasePermission

from .api_keys import (
    API_KEY_HEADER,
    extract_api_key_from_request,
    verify_project_api_key,
)
from .models import Project


class ProjectAPIKeyAuthentication(BaseAuthentication):
    """Authenticate external ingestion requests using X-BFL-API-Key only.

    Places the authenticated Project on ``request.auth`` and leaves
    ``request.user`` as ``AnonymousUser`` so project keys can never masquerade
    as authenticated dashboard users.
    """

    def authenticate_header(self, request):
        return API_KEY_HEADER

    def authenticate(self, request):
        raw_key = extract_api_key_from_request(request)
        if raw_key is None:
            return None

        project = verify_project_api_key(raw_key)
        if project is None:
            raise AuthenticationFailed('Invalid or inactive project API key.')

        return (AnonymousUser(), project)


class HasAuthenticatedProject(BasePermission):
    """Allow access only when ProjectAPIKeyAuthentication verified an active Project."""

    message = 'A valid active project API key is required.'

    def has_permission(self, request, view):
        project = getattr(request, 'auth', None)
        return isinstance(project, Project) and project.is_active
