// Structured technical reference articles for /docs/*.
// Every command, flag, field, and limitation matches the verified implementation.

export const DOC_ARTICLES = {
  '': {
    title: 'Introduction',
    lead: 'Backend Failure Lens (BFL) turns real Django/DRF backend failures into locally verified pytest regression tests.',
    blocks: [
      {
        type: 'p',
        text: 'Use these docs to understand how BFL captures sanitized failures, separates optional AI investigation from deterministic test generation, executes regression tests strictly on your machine, and records structured verification proof.',
      },
      {
        type: 'callout',
        tone: 'info',
        title: 'GitHub Releases status',
        text: 'bfl-sdk v0.1.0 and bfl-local v0.1.2 are published on GitHub Releases as wheel and source distributions. Neither package is published on PyPI yet.',
      },
      {
        type: 'h2',
        text: 'Where to start',
      },
      {
        type: 'list',
        items: [
          'New to the workflow? Read What is BFL? and Installation & setup.',
          'Evaluating design trade-offs? Explore System architecture and Engineering Decisions.',
          'Inspecting benchmark evidence? Jump to All 10 benchmark cases and Verification results.',
          'Prefer a quick visual walkthrough? Open the Product Demo (/demo).',
        ],
      },
    ],
  },

  'getting-started/what-is-bfl': {
    title: 'What is BFL?',
    lead: 'A three-part developer workflow focused on verified regression proof rather than noisy error alerts.',
    blocks: [
      {
        type: 'p',
        text: 'Error trackers tell you something crashed. BFL goes one step further: it captures sanitized failure metadata, lets you optionally investigate the traceback, and helps your local tooling produce an executable regression test that proves your fix works and catches the bug if it returns.',
      },
      {
        type: 'h2',
        text: 'Core components',
      },
      {
        type: 'table',
        headers: ['Component', 'Runs where', 'Responsibility'],
        rows: [
          ['backend-failure-lens', 'Central server', 'Incident ingestion, project isolation, dashboard, optional ephemeral AI investigation, verification receipt history.'],
          ['bfl-sdk', 'Host Django app', 'Zero-dependency runtime capture (middleware, DRF handler, explicit helper) and project-key API client.'],
          ['bfl-local', 'Developer machine', 'Read-only static analyzer, draft builder, JSON recipe approval store, deterministic pytest generator, JUnit XML verifier.'],
        ],
      },
      {
        type: 'h2',
        text: 'AI is supporting context, not the product',
      },
      {
        type: 'p',
        text: 'Optional Gemini-powered investigation summarizes observed evidence and suggests hypotheses to speed up debugging. Executable regression tests never come from raw LLM output — they are generated deterministically from reviewed JSON recipes.',
      },
    ],
  },

  'getting-started/installation': {
    title: 'Installation & setup',
    lead: 'Install bfl-sdk v0.1.0 and bfl-local v0.1.2 into your Django project virtual environment from GitHub Releases or local checkouts.',
    blocks: [
      {
        type: 'callout',
        tone: 'warn',
        title: 'Install from GitHub Releases (not PyPI)',
        text: 'Neither package is published on PyPI yet. Download release wheels from https://github.com/ronak0808/bfl-sdk/releases/tag/v0.1.0 and https://github.com/ronak0808/bfl-local/releases/tag/v0.1.2, and verify SHA-256 checksums before installing.',
      },
      {
        type: 'h2',
        text: '1. Create a project API key on the BFL server',
      },
      {
        type: 'code',
        title: 'BFL server',
        code: 'python manage.py create_project_key --name "My App" --slug my-app',
      },
      {
        type: 'p',
        text: 'Store the printed bfl_pk_... key in an environment variable. BFL hashes it with SHA-256 and never stores or displays the plaintext key again.',
      },
      {
        type: 'h2',
        text: '2. Install the SDK and local tooling',
      },
      {
        type: 'code',
        title: 'Host Django app venv',
        code: `# From downloaded GitHub Release wheels (offline bfl-local only):
pip install /path/to/bfl_local-0.1.2-py3-none-any.whl

# Full workflow (fetches incidents and submits verification receipts):
pip install /path/to/bfl_sdk-0.1.0-py3-none-any.whl /path/to/bfl_local-0.1.2-py3-none-any.whl

# Or from local source checkouts:
pip install -e /path/to/bfl-sdk
pip install -e /path/to/bfl-local`,
      },
      {
        type: 'p',
        text: 'Release pages: bfl-sdk v0.1.0 (https://github.com/ronak0808/bfl-sdk/releases/tag/v0.1.0) and bfl-local v0.1.2 (https://github.com/ronak0808/bfl-local/releases/tag/v0.1.2). Both packages require Python >=3.11 and declare zero mandatory third-party runtime dependencies; Django REST Framework is optional for plain Django projects.',
      },
      {
        type: 'h2',
        text: '3. Export environment variables',
      },
      {
        type: 'code',
        title: 'Shell environment',
        code: `export BFL_INGEST_URL="http://127.0.0.1:8000/api/ingest/incidents/"
export BFL_API_KEY="bfl_pk_..."
export BFL_ENABLED="true"
export BFL_DELIVERY_MODE="sync"`,
      },
      {
        type: 'h2',
        text: '4. Add optional .bfl/config.json (no secrets)',
      },
      {
        type: 'code',
        title: '.bfl/config.json',
        code: `{
  "settings": "config.settings",
  "pythonpath": [".", "backend"],
  "base_dir": "backend",
  "store": ".bfl/approved_contracts.json",
  "out_dir": "generated_tests",
  "bootstrap_django": true
}`,
      },
    ],
  },

  'architecture/system': {
    title: 'System architecture',
    lead: 'Three loosely coupled repositories keep runtime reporting, central incident storage, and local test execution strictly separated.',
    blocks: [
      {
        type: 'p',
        text: 'The BFL server never clones your repository, never imports your Django models, and never executes pytest against your code. Communication between components uses small, strictly validated JSON contracts.',
      },
      {
        type: 'table',
        headers: ['Interface', 'Auth', 'Purpose'],
        rows: [
          ['POST /api/ingest/incidents/', 'X-BFL-API-Key', 'Store sanitized runtime failure under the active project.'],
          ['GET /api/project/incidents/<id>/', 'X-BFL-API-Key', 'Fetch minimal incident metadata strictly for the owning project.'],
          ['POST /api/project/incidents/<id>/verifications/', 'X-BFL-API-Key', 'Append a compact verification receipt (max 8 KB).'],
          ['GET /api/incidents/ & /<id>/', 'Dashboard auth', 'Read incidents, project filter, and verification summaries.'],
          ['POST /api/incidents/<id>/investigate/', 'Dashboard auth', 'Run optional ephemeral AI investigation (never persisted).'],
        ],
      },
    ],
  },

  'architecture/pipeline': {
    title: 'SDK → Server → Local tooling',
    lead: 'End-to-end flow from a backend exception to an append-only verification receipt.',
    blocks: [
      {
        type: 'list',
        ordered: true,
        items: [
          'Host app raises an unhandled exception, a DRF 5xx APIException, or calls capture_django_exception(exc, request).',
          'bfl-sdk extracts strictly 6 allowlisted fields, redacts credential-like patterns, enforces payload caps, and sends JSON to POST /api/ingest/incidents/.',
          'BFL server authenticates the project API key, re-sanitizes the payload, rejects duplicate JSON keys, and persists an Incident linked to the Project.',
          'Developer runs bfl-local analyze and bfl-local draft --incident-id <id> locally.',
          'Developer reviews discovered facts and approves a declarative JSON recipe in .bfl/approved_contracts.json.',
          'bfl-local generate emits deterministic AST-validated pytest code for reproduce or regression mode.',
          'bfl-local verify runs pytest locally, parses structured JUnit XML, and posts only the compact verification receipt back to BFL.',
        ],
      },
    ],
  },

  'architecture/security-boundaries': {
    title: 'Security & data boundaries',
    lead: 'BFL minimizes what leaves your application and keeps test execution strictly inside your local environment.',
    blocks: [
      {
        type: 'table',
        headers: ['Data category', 'Sent to BFL?', 'Notes'],
        rows: [
          ['HTTP method & route template', 'Yes', 'Uses resolver_match.route; query strings stripped.'],
          ['Request ID (UUID)', 'Yes', 'Server-generated or validated UUID v4.'],
          ['Exception type & message', 'Yes (redacted)', 'Redacted locally and again on the server before storage.'],
          ['Stack trace frames', 'Yes (normalized)', 'Up to 50 frames: filename, lineno, function only — no locals or source lines.'],
          ['Request bodies, headers, cookies, GET params', 'No', 'Never read by bfl-sdk.'],
          ['Uploaded files & image bytes', 'No', 'Never read by bfl-sdk.'],
          ['Source code, fixtures, generated pytest files', 'No', 'Remain strictly on the developer machine.'],
          ['Verification receipts', 'Yes (summary)', 'contract_id, test_sha256, phase, result, category, redacted summary (<= 8 KB).'],
        ],
      },
      {
        type: 'h2',
        text: 'Transport & key hygiene',
      },
      {
        type: 'list',
        items: [
          'HTTPS is required for non-loopback ingestion URLs; plain HTTP is permitted only on localhost, 127.0.0.1, and ::1.',
          'Redirects are disabled to prevent leaking X-BFL-API-Key headers.',
          'Project keys are stored only as SHA-256 hashes and verified with hmac.compare_digest().',
          '.bfl/config.json explicitly rejects credential keys such as api_key, secret, token, password, and url.',
        ],
      },
    ],
  },

  'reference/sdk': {
    title: 'SDK reference',
    lead: 'bfl-sdk v0.1.0 is a zero-dependency Python 3.11+ package with optional Django and DRF adapters.',
    blocks: [
      {
        type: 'p',
        text: 'Published on GitHub Releases at https://github.com/ronak0808/bfl-sdk/releases/tag/v0.1.0 (MIT License, not yet on PyPI). Install the wheel or local checkout into your Django project environment.',
      },
      {
        type: 'h2',
        text: 'Environment variables & settings.BFL',
      },
      {
        type: 'table',
        headers: ['Variable', 'settings.BFL key', 'Default', 'Description'],
        rows: [
          ['BFL_INGEST_URL', 'url', '""', 'Full /api/ingest/incidents/ URL (HTTPS required off loopback; no userinfo, query strings, or fragments).'],
          ['BFL_API_KEY', 'api_key', '""', 'Project API key (bfl_pk_...). Masked in repr().'],
          ['BFL_ENABLED', 'enabled', 'true', 'No-op when false or when URL/key is missing.'],
          ['BFL_TIMEOUT_SECONDS', 'timeout', '2.0', 'Positive finite HTTP timeout in seconds.'],
          ['BFL_DELIVERY_MODE', 'delivery_mode', 'sync', 'sync (inline) or async (bounded queue + daemon worker).'],
          ['BFL_MAX_QUEUE_SIZE', 'max_queue_size', '100', 'Queue capacity in async mode.'],
        ],
      },
      {
        type: 'p',
        text: 'Explicit BFLConfig arguments take precedence over environment variables. In async mode, a full queue drops new reports safely (reason="queue_full"), shutdown prevents new enqueues (reason="shutting_down") and clears pending items after timeout, and single-attempt delivery uses no retries.',
      },
      {
        type: 'h2',
        text: 'Django & DRF configuration',
      },
      {
        type: 'code',
        title: 'settings.py',
        code: `MIDDLEWARE = [
    # ... existing middleware ...
    "bfl_sdk.django.middleware.BFLCaptureMiddleware",  # keep last
]

REST_FRAMEWORK = {
    "EXCEPTION_HANDLER": "bfl_sdk.django.drf.bfl_exception_handler",
}`,
      },
      {
        type: 'h2',
        text: 'Explicit helper for caught exceptions',
      },
      {
        type: 'code',
        title: 'views.py',
        code: `from bfl_sdk.django import capture_django_exception

except Exception as exc:
    logger.exception("Request failed")
    capture_django_exception(exc, request)
    return Response({"error": "Unable to process request."}, status=502)`,
      },
      {
        type: 'p',
        text: 'capture_django_exception() reuses extract_request_metadata() and BFLClient.report(), never raises into application code, and is reused internally by BFLCaptureMiddleware.process_exception().',
      },
    ],
  },

  'reference/incident-capture': {
    title: 'Incident capture',
    lead: 'Three complementary capture paths cover escaping errors, handled DRF 5xx responses, and custom catch blocks.',
    blocks: [
      {
        type: 'list',
        items: [
          'BFLCaptureMiddleware.process_exception(): captures unhandled exceptions escaping Django views and returns None so normal error handling stays unchanged.',
          'bfl_exception_handler(): wraps DRF’s default handler, reports handled 5xx APIExceptions, ignores ordinary 4xx responses, and returns None on unhandled exceptions so middleware captures them once (no duplicates).',
          'capture_django_exception(exc, request): reports exceptions caught inside try/except blocks that return custom JSON responses (such as HTTP 422 or 502).',
        ],
      },
      {
        type: 'p',
        text: 'Ingestion requests targeting the configured BFL ingest route are ignored automatically to avoid recursive reporting loops.',
      },
    ],
  },

  'reference/local-tooling': {
    title: 'Local tooling (bfl-local)',
    lead: 'Standalone v0.1.2 CLI and Python package for analysis, guided wizard approval, drafting, generation, and JUnit XML verification.',
    blocks: [
      {
        type: 'p',
        text: 'Published on GitHub Releases at https://github.com/ronak0808/bfl-local/releases/tag/v0.1.2 (MIT License, not yet on PyPI). Requires Python >=3.11 with zero mandatory runtime dependencies; Django REST Framework is optional for plain Django projects.',
      },
      {
        type: 'code',
        title: 'bfl-local CLI commands',
        code: `bfl-local analyze
bfl-local draft --incident-id <id>
bfl-local approve --incident-id <id> --decisions-json decisions.json --approve
bfl-local generate --incident-id <id> --mode regression
bfl-local verify --incident-id <id> --phase reproduction
bfl-local verify --incident-id <id> --phase fixed
bfl-local verify --incident-id <id> --phase reintroduced
bfl-local wizard --incident-id <id> --test-db sqlite`,
      },
      {
        type: 'h2',
        text: 'Interactive wizard (bfl-local wizard)',
      },
      {
        type: 'p',
        text: 'For common Django endpoints (including plain Django projects without DRF or a custom WorkflowConfig), wizard runs a guided approval flow, saves the recipe, generates both reproduce and regression test files, and runs the reproduction phase.',
      },
      {
        type: 'table',
        headers: ['Flag', 'Purpose'],
        rows: [
          ['--incident-id / --incident-json', 'Fetch minimal incident metadata via bfl-sdk or load an offline JSON file (mutually exclusive, required).'],
          ['--config / --settings / --pythonpath / --base-dir', 'Override .bfl/config.json defaults and Django project paths.'],
          ['--store / --out-dir / --timeout / --bootstrap-django', 'Override approved recipe store, generated test directory, pytest timeout, or explicit Django bootstrap.'],
          ['--workflow-config', 'Optional module.path:ATTR_NAME pointing to a custom WorkflowConfig.'],
          ['--test-db {default,sqlite}', 'Use host DB settings or an ephemeral in-memory SQLite settings shim.'],
          ['--expected-status', 'Supply expected post-fix HTTP status code (integer).'],
          ['--replace / --yes / --no-submit', 'Allow replacing an existing recipe, skip interactive prompts, or skip submitting the reproduction receipt to BFL.'],
        ],
      },
      {
        type: 'h2',
        text: 'SQLite test database option (--test-db sqlite)',
      },
      {
        type: 'p',
        text: 'Both verify and wizard accept --test-db sqlite. It writes an ephemeral _bfl_test_settings.py shim inside a temporary directory (applied before django.setup() and during pytest execution) and never modifies your host settings.py.',
      },
      {
        type: 'list',
        items: [
          'Before running pytest, check_sqlite_compatibility() inspects Django models and fails loudly if PostgreSQL-only fields are present (ArrayField, HStoreField, CICharField, CIEmailField, CITextField, range fields, search fields, or any django.contrib.postgres.* field).',
          'Limitations: --test-db sqlite cannot reproduce PostgreSQL-specific behavior, PostgreSQL-only migrations, or raw SQL.',
        ],
      },
      {
        type: 'p',
        text: 'All five incident commands accept either --incident-id <id> (fetches via optional bfl-sdk) or --incident-json <path> (offline fallback). CLI flags override .bfl/config.json, which overrides built-in defaults. bfl-local --help and <command> --help work without Django installed.',
      },
    ],
  },

  'reference/analysis-generation': {
    title: 'Analysis & test generation',
    lead: 'Static discovery feeds a deterministic generator validated with Python AST checks.',
    blocks: [
      {
        type: 'h2',
        text: 'What the analyzer inspects today',
      },
      {
        type: 'list',
        items: [
          'Django URL patterns, HTTP methods (unrestricted FBVs default to GET; explicit method decorators are respected), url_name values, and CBV/FBV handlers.',
          'Authentication decorators and mixins (@login_required and LoginRequiredMixin) exposed as endpoint.requires_login.',
          'DRF configuration, default authentication/permission classes, and class-level serializer_class.',
          'Model definitions (including primary_key flags), unique constraints, JSONField accesses, project db_engine, and direct transaction.atomic usage inside handlers.',
          'Test configuration files, conftest.py, fixtures, and seed management commands inside BASE_DIR.',
        ],
      },
      {
        type: 'h2',
        text: 'Test clients, authentication & path kwargs',
      },
      {
        type: 'list',
        items: [
          'test_client ("auto", "drf", or "django"): "auto" chooses django.test.Client when rest_framework is not importable and DRF APIClient when DRF is installed. Plain Django JSON tests use json.dumps(payload), content_type="application/json", and response.json().',
          'auth_mode ("none", "test_user", or "fixture"): "test_user" requires requires_db=true and emits client.force_login(create_test_user()) with an unusable password (enforced by the AST validator; raises RuntimeError if a custom user model has REQUIRED_FIELDS other than "email"). "fixture" requires auth_user_ctx_key and a custom fixture builder.',
          'Declarative path_kwargs: strictly validated JSON object mapping identifier keys to non-empty strings (<=200 chars) or non-boolean ints without control characters. Draft builder infers {"<param>": "not-a-uuid"} when a <str:param> route references a model with a UUIDField primary key on ValidationError.',
          'Generated test filename format: test_incident_<id>_<contract_slug>_<mode>.py (uses "unpersisted" when incident id is null).',
        ],
      },
      {
        type: 'h2',
        text: 'Deterministic generator guarantees',
      },
      {
        type: 'list',
        items: [
          'Outputs valid Python parsed with ast.parse() and checked against forbidden calls (eval, exec, compile, __import__, os.system, subprocess) and pytest.skip().',
          'Invalid-UUID URL generation: when a route defines <uuid:param> and path_kwargs[param] is not a strict lowercase Django UUID, emits a URL-encoded literal path (rejecting missing/extra keys, "."/".." traversal segments, unresolved placeholders, control chars, and "//" prefixes) so the request reaches Django’s URL resolver instead of raising NoReverseMatch. Valid UUIDs and <str:param> routes keep using reverse().',
          'Supports optional requires_db: false (omits @pytest.mark.django_db and pytest-django’s settings fixture).',
          'Supports constrained declarative synthetic PNG multipart_upload specs encoded with Python stdlib (struct + zlib).',
          'Supports optional pre_fix_status_code for drf_response contracts where buggy and fixed HTTP status codes differ.',
          'Restricts exception imports to django.db, django.core.exceptions, rest_framework.exceptions, explicit SAFE_EXCEPTION_IMPORTS (currently PIL.Image.DecompressionBombError), and host-injected model allowlists.',
        ],
      },
    ],
  },

  'reference/approval-verification': {
    title: 'Approval & verification',
    lead: 'Approved recipes live in .bfl/approved_contracts.json and drive strict 3-phase JUnit XML verification.',
    blocks: [
      {
        type: 'p',
        text: 'Recipes are strictly validated JSON objects with explicit provenance (discovered, inferred, or developer_approved). Duplicate JSON keys, control characters, unknown fields, and secret-like literals are rejected on load and save.',
      },
      {
        type: 'h2',
        text: 'Three verification phases',
      },
      {
        type: 'table',
        headers: ['Phase', 'Generated mode', 'Passes when'],
        rows: [
          ['reproduction', 'reproduce', 'Pytest exits 0: original exception or pre-fix DRF response (status + forbidden pattern) actually reproduced. Requires exact route match.'],
          ['fixed', 'regression', 'Pytest exits 0: corrected expected_status and assertions pass against patched code.'],
          ['reintroduced', 'regression (same file)', 'Structured JUnit XML confirms the exact expected exception, forbidden-pattern failure, or pre_fix_status_code == expected_status mismatch.'],
        ],
      },
      {
        type: 'h2',
        text: 'Route-drift protection & narrow converter tightening',
      },
      {
        type: 'p',
        text: 'verify_contract_url() checks that the saved url_name still exists in Django’s URLconf and matches the approved route template. Only during regression verification for ValidationError incidents does it allow strict unidirectional <str:name> → <uuid:name> converter tightening when literal segments, segment count, trailing slash, parameter names, and parameter order are unchanged.',
      },
      {
        type: 'p',
        text: 'Accepted tightening is printed visibly on stderr and noted in a # Effective route: comment in the generated test, and invalid-UUID URLs are generated from the live route. Reproduction mode and every unrelated route change (renamed literals or params, trailing slash changes, other converters, or reverse tightening) still fail with route drift.',
      },
    ],
  },

  'benchmark/overview': {
    title: 'Benchmark overview',
    lead: 'An independent Django/DRF Orders & Inventory API with 10 intentional backend failures and 3 negative controls.',
    blocks: [
      {
        type: 'p',
        text: 'bfl-benchmark-app is a separate repository with its own virtual environment, SQLite database, and seed command (python manage.py seed_benchmark). It tests whether BFL accurately captures real failures, ignores normal requests, and verifies regression tests across all three phases.',
      },
      {
        type: 'h2',
        text: 'Negative controls (must create zero incidents)',
      },
      {
        type: 'negativeControls',
      },
    ],
  },

  'benchmark/cases': {
    title: 'All 10 benchmark cases',
    lead: 'Complete reference of every seeded failure scenario (BUG-01 through BUG-10) in the controlled benchmark.',
    blocks: [
      {
        type: 'p',
        text: 'BUG-01 is featured in the interactive Product Demo. All ten cases — including root causes, sanitized handler snippets, generated reproduce/regression test code, and recorded 3-phase results — are inspectable below.',
      },
      {
        type: 'callout',
        tone: 'warn',
        title: 'Synthetic secret placeholder in BUG-10',
        text: 'BUG-10 originally uses a synthetic fake credential marker to verify redaction. It is displayed here as <SYNTHETIC_KEY_PLACEHOLDER> and is not a real credential.',
      },
      {
        type: 'benchmarkCases',
      },
    ],
  },

  'benchmark/results': {
    title: 'Verification results',
    lead: 'Historical benchmark snapshot: 30 / 30 verification phases passed, plus two independent Django project validations.',
    blocks: [
      {
        type: 'callout',
        tone: 'info',
        title: 'Historical snapshot vs current package releases',
        text: 'The benchmark table below is the immutable Milestone 19 snapshot recorded when bfl-local had 9 tests. Current published GitHub Releases are bfl-sdk v0.1.0 (commit 1ae2830, 38 unittest tests) and bfl-local v0.1.2 (commit 4bef9a7, 18 pytest tests).',
      },
      {
        type: 'benchmarkResults',
      },
      {
        type: 'h2',
        text: 'Cars-Automax plain-Django validation (Incident #15)',
      },
      {
        type: 'p',
        text: 'Validated end to end against Cars-Automax (plain Django without DRF, @login_required view, GET listing/<str:id>/like/, ValidationError) using bfl-local v0.1.2 with --test-db sqlite and a view-level HTTP 404 fix:',
      },
      {
        type: 'table',
        headers: ['Phase', 'Result', 'Category', 'Observed outcome'],
        rows: [
          ['reproduction', 'passed', 'original_bug', 'Confirmed exact original exception (ValidationError).'],
          ['fixed', 'passed', 'none', 'Generated regression test passed with HTTP 404.'],
          ['fixed (reverted buggy code)', 'failed', 'assertion_failure', 'Raised ValidationError for "not-a-uuid" before fix.'],
          ['reintroduced', 'passed', 'original_bug', 'Same regression test (matching SHA-256 prefix 675704df18ea) caught returning ValidationError.'],
        ],
      },
      {
        type: 'p',
        text: 'Note: route-level <str:id> -> <uuid:id> tightening and invalid-UUID literal URL generation were verified in bfl-local’s automated pytest suite rather than live on Cars-Automax (which kept <str:id> and returned HTTP 404 inside the view).',
      },
    ],
  },

  'benchmark/methodology': {
    title: 'Methodology & limits',
    lead: 'How verification runs stay isolated, repeatable, and honest.',
    blocks: [
      {
        type: 'list',
        items: [
          'Every destructive phase (buggy → fixed → reintroduced) runs inside an isolated temporary copy; the original benchmark repository and database are never mutated.',
          'Fixed and Reintroduced execute the exact same regression test file and assert matching SHA-256 hashes.',
          'Reproduction uses its own pre-fix reproduce-mode test file so an unrelated crash cannot falsely count as reproduction.',
          'Historical benchmark snapshot test counts: 126 benchmark tests, 9 bfl-local tests, and 38 bfl-sdk tests. Current published package releases: 38 bfl-sdk tests (v0.1.0, 1ae2830) and 18 bfl-local tests (v0.1.2, 4bef9a7).',
        ],
      },
      {
        type: 'commits',
      },
    ],
  },

  'decisions/local-execution': {
    title: 'Why tests execute locally',
    lead: 'Keeping source code, fixtures, and pytest runs on the developer’s machine avoids server-side execution risks.',
    blocks: [
      {
        type: 'p',
        text: 'Uploading arbitrary repositories, database seeds, and test runners to a central service creates major security, privacy, and environment-parity problems. Local execution guarantees tests run against the exact Python, Django, database, and dependency versions you already use, while BFL stores only compact proof.',
      },
    ],
  },

  'decisions/ai-separation': {
    title: 'AI vs deterministic tests',
    lead: 'LLMs are helpful for orientation, not for silently authoring unverified test assertions.',
    blocks: [
      {
        type: 'p',
        text: 'AI investigation in BFL is intentionally ephemeral, read-only, and visually labeled as unverified analysis. Executable tests are always generated by bfl-local’s deterministic AST-validated generator from reviewed declarative JSON recipes.',
      },
    ],
  },

  'decisions/human-approval': {
    title: 'Why human approval exists',
    lead: 'Static code cannot safely decide business contracts.',
    blocks: [
      {
        type: 'p',
        text: 'When an empty order divides by zero, code alone cannot prove whether the right fix is HTTP 200 with unit_average: null, HTTP 400, or HTTP 404. Separating discovered facts from needs_decision items forces an explicit human decision before any regression assertion is saved.',
      },
    ],
  },

  'decisions/sanitization': {
    title: 'Evidence sanitization',
    lead: 'Defense in depth: never collect sensitive inputs in the first place, then redact twice.',
    blocks: [
      {
        type: 'p',
        text: 'bfl-sdk deliberately ignores request bodies, query strings, cookies, headers, local variables, source lines, and uploaded file bytes. Exception messages, route templates, and stack-frame metadata are redacted locally and sanitized again on the BFL server with strict byte/length caps.',
      },
    ],
  },

  'decisions/verification': {
    title: 'Verification methodology',
    lead: 'Structured JUnit XML and SHA-256 parity prevent false-positive verification reports.',
    blocks: [
      {
        type: 'p',
        text: 'Scanning raw stdout/stderr can mistake a log line or ImportError mentioning an exception name for a reproduced bug. bfl-local inspects structured <testcase>, <failure>, <error>, and <skipped> XML elements and verifies that Fixed and Reintroduced ran the exact same regression test SHA-256.',
      },
    ],
  },

  'limitations/current-support': {
    title: 'Current support',
    lead: 'Honest snapshot of what has been executed and verified so far.',
    blocks: [
      {
        type: 'list',
        items: [
          'Published GitHub Releases: bfl-sdk v0.1.0 and bfl-local v0.1.2 (neither package is published on PyPI yet).',
          'Verified on Python 3.12 (Cars-Automax plain Django), Python 3.13 (benchmark & bfl-local suite), and Python 3.15 (independent Django/DRF project validation).',
          'Verified on plain Django views (with @login_required / django.test.Client and no DRF), DRF APIView, generic CBVs, middleware capture, DRF 5xx handling, and explicit capture_django_exception().',
          'Not yet verified on ViewSets/routers, JWT/OAuth flows, async views, PostgreSQL-specific fields/features under SQLite, or Celery tasks.',
          'bfl-local wizard auto-selects test_client based on whether rest_framework is importable; plain Django views inside a project with DRF installed may need explicit "test_client": "django" via bfl-local approve.',
        ],
      },
    ],
  },

  'limitations/developer-input': {
    title: 'What requires developer input',
    lead: 'Decisions BFL deliberately refuses to guess automatically.',
    blocks: [
      {
        type: 'list',
        items: [
          'Expected post-fix HTTP status code (wizard suggests 404 for ValidationError/DoesNotExist or the pre-fix status for drf_response, pending confirmation) and response payload shape.',
          'Fixture or seed record selection when a custom database state is needed beyond create_test_user() and no_fixture.',
          'Path parameter values that cannot be inferred statically (only <str:param> + UUIDField PK + ValidationError infers "not-a-uuid").',
          'Synthetic multipart upload specifications (field name, filename, dimensions).',
          'Overriding response_mode (exception vs drf_response) when a view catches an exception internally.',
          'Pre-fix status code when the buggy and fixed responses use different HTTP statuses.',
          'Custom WorkflowConfig fixtures for user models with REQUIRED_FIELDS other than "email".',
          'Authoring decisions.json when using bfl-local approve directly (use bfl-local wizard for the guided interactive flow).',
        ],
      },
    ],
  },

  'limitations/roadmap': {
    title: 'Known limitations & next steps',
    lead: 'Planned improvements kept intentionally scoped.',
    blocks: [
      {
        type: 'list',
        items: [
          'Expand static analysis for method-local serializers, parser_classes, try/except blocks, tests outside BASE_DIR, and external service mocking boundaries.',
          'Improve wizard client detection for plain Django views inside projects that also have DRF installed, and add optional multi-format upload fixtures.',
          'Add single-owner multi-user signup, project creation, API key rotation UI, and guided onboarding inside /app.',
          'Add documentation search once the reference set grows larger.',
          'Publish bfl-sdk and bfl-local to PyPI when ready for external installation.',
        ],
      },
    ],
  },
}
