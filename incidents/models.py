from django.core.exceptions import ValidationError
from django.db import models

RESERVED_PROJECT_SLUGS = frozenset({'none'})


class Project(models.Model):
    name = models.CharField(max_length=120)
    slug = models.SlugField(max_length=120, unique=True)
    key_prefix = models.CharField(max_length=16, unique=True, db_index=True)
    key_hash = models.CharField(max_length=64)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['id']

    def clean(self):
        super().clean()
        if self.slug and self.slug.lower() in RESERVED_PROJECT_SLUGS:
            raise ValidationError(
                {'slug': f"Project slug '{self.slug}' is reserved."}
            )

    def __str__(self):
        return f'{self.name} ({self.slug})'


class Incident(models.Model):
    project = models.ForeignKey(
        Project,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='incidents',
    )
    occurred_at = models.DateTimeField(auto_now_add=True)
    request_id = models.UUIDField(null=True, blank=True, editable=False)
    method = models.CharField(max_length=16)
    route = models.CharField(max_length=255, blank=True)
    exception_type = models.CharField(max_length=255)
    exception_message = models.TextField(blank=True, default='')
    stack_trace = models.TextField(blank=True, default='')

    class Meta:
        ordering = ['-occurred_at', '-id']

    def __str__(self):
        return f'{self.exception_type} on {self.method} {self.route}'


VERIFICATION_PHASE_CHOICES = [
    ('reproduction', 'Reproduction'),
    ('fixed', 'Fixed'),
    ('reintroduced', 'Reintroduced'),
]

VERIFICATION_RESULT_CHOICES = [
    ('passed', 'Passed'),
    ('failed', 'Failed'),
    ('blocked', 'Blocked'),
]

FAILURE_CATEGORIES = frozenset(
    {
        '',
        'none',
        'original_bug',
        'assertion_failure',
        'config_error',
        'fixture_error',
        'import_error',
        'dependency_error',
        'missing_recipe',
        'timeout',
        'tooling_error',
        'unexpected_exception',
    }
)

TOOLING_FAILURE_CATEGORIES = frozenset(
    {
        'config_error',
        'fixture_error',
        'import_error',
        'dependency_error',
        'missing_recipe',
        'timeout',
        'tooling_error',
    }
)


class RegressionVerification(models.Model):
    incident = models.ForeignKey(
        Incident,
        on_delete=models.CASCADE,
        related_name='verifications',
    )
    project = models.ForeignKey(
        Project,
        on_delete=models.CASCADE,
        related_name='verifications',
    )
    contract_id = models.CharField(max_length=80)
    test_sha256 = models.CharField(max_length=64)
    generator_version = models.CharField(max_length=32, default='1.0')
    phase = models.CharField(max_length=20, choices=VERIFICATION_PHASE_CHOICES)
    result = models.CharField(max_length=20, choices=VERIFICATION_RESULT_CHOICES)
    failure_category = models.CharField(max_length=64, blank=True, default='')
    failure_summary = models.TextField(blank=True, default='')
    verified_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-verified_at', '-id']

    def __str__(self):
        return (
            f'Incident #{self.incident_id} [{self.phase}:{self.result}] '
            f'({self.contract_id})'
        )
