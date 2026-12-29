from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError
from django.core.validators import validate_slug
from django.db import IntegrityError

from incidents.api_keys import generate_project_api_key
from incidents.models import RESERVED_PROJECT_SLUGS, Project

_MAX_PREFIX_ATTEMPTS = 5


class Command(BaseCommand):
    help = 'Create an external Project and print its one-time API key.'

    def add_arguments(self, parser):
        parser.add_argument(
            '--name',
            required=True,
            help='Human-readable project name (max 120 characters).',
        )
        parser.add_argument(
            '--slug',
            required=True,
            help='Unique project slug (max 120 characters).',
        )

    def handle(self, *args, **options):
        name = options['name'].strip()
        slug = options['slug'].strip()

        if not name:
            raise CommandError('Project name cannot be empty.')
        if len(name) > 120:
            raise CommandError('Project name cannot exceed 120 characters.')

        if not slug:
            raise CommandError('Project slug cannot be empty.')
        if len(slug) > 120:
            raise CommandError('Project slug cannot exceed 120 characters.')
        try:
            validate_slug(slug)
        except ValidationError as exc:
            raise CommandError(
                'Project slug must contain only letters, numbers, underscores, or hyphens.'
            ) from exc

        if slug.lower() in RESERVED_PROJECT_SLUGS:
            raise CommandError(
                f"Project slug '{slug}' is reserved for filtering local incidents."
            )

        if Project.objects.filter(slug=slug).exists():
            raise CommandError(f"Project with slug '{slug}' already exists.")

        project = None
        full_key = None
        for _ in range(_MAX_PREFIX_ATTEMPTS):
            candidate_key, key_prefix, key_hash = generate_project_api_key()
            if Project.objects.filter(key_prefix=key_prefix).exists():
                continue
            try:
                project = Project.objects.create(
                    name=name,
                    slug=slug,
                    key_prefix=key_prefix,
                    key_hash=key_hash,
                )
                full_key = candidate_key
                break
            except IntegrityError as exc:
                if Project.objects.filter(slug=slug).exists():
                    raise CommandError(
                        f"Project with slug '{slug}' already exists."
                    ) from exc

        if project is None or full_key is None:
            raise CommandError('Failed to allocate a unique API key prefix.')

        self.stdout.write(
            self.style.SUCCESS(
                f"Created project '{project.name}' (slug: {project.slug}, prefix: {project.key_prefix})."
            )
        )
        self.stdout.write(f'API key: {full_key}')
        self.stdout.write(
            self.style.WARNING(
                'Store this API key securely now. It will not be shown again.'
            )
        )
