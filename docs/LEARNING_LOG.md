# Learning Log

A short, ongoing journal of what we learn while building **Backend Failure Lens**.

## How to Use This Log

Add a brief entry whenever you finish a milestone, debug a tricky issue, or learn a new concept:

- **Date:** `YYYY-MM-DD`
- **Topic:** What you worked on
- **What Happened / Key Takeaway:** Short plain-language summary
- **Next Step:** What to try or read next

---

## Entries

### 2026-12-19 — Project Initialization & Docs-First Setup
- **Topic:** Workspace inspection and MVP documentation structure
- **Key Takeaway:** Starting with concise documentation (`README.md` + `docs/`) clarifies what is *planned* versus *implemented* and keeps the project scoped as an MVP before installing packages or writing code. Checked the existing workspace: Git is initialized on `main` with no commits yet, and `.venv` already uses Python 3.13.7.
- **Note to Remember:** Add a `.gitignore` (e.g., for `.venv/`, `__pycache__/`, `.env`, `node_modules/`) before making the first Git commit so local environment files are not tracked.
- **Next Step:** Finalize the MVP data model and folder layout before installing initial backend dependencies.

### 2026-12-19 — Sample Organisation & Vendor API Milestone
- **Topic:** Django models, DRF serializers, generic views, migrations, and `pytest` API tests
- **What We Implemented:**
  - Built `Organisation` and `Vendor` models in `sample_api` linked by a `ForeignKey` (`related_name='vendors'`, `on_delete=models.CASCADE`), running on temporary SQLite storage.
  - Added `OrganisationSerializer` and `VendorSerializer` (`ModelSerializer`), `ListCreateAPIView` views, and URL routes for `GET`/`POST /api/organisations/` and `GET`/`POST /api/vendors/` (alongside `GET /api/health/`).
  - Generated and applied `sample_api/migrations/0001_initial.py`.
- **Why This Domain Exists:** `Organisation` and `Vendor` provide a small, realistic multi-model API inside the single-project MVP so later failure-capture, investigation, and draft regression-test milestones have real relational endpoints to observe.
- **What We Learned:** `ModelSerializer` handles validation and creation (`serializer.save()`) cleanly with `read_only_fields` protecting generated values (`id`, `created_at`); `ListCreateAPIView` keeps list/create endpoints concise; and `select_related('organisation')` prepares vendor queries cleanly for relational reads.
- **Verification:** Django system check passed (`0` issues), `sample_api` `0001_initial` migration is applied, and all `13` `pytest` tests passed (covering health, listing, creation, validation errors, `ForeignKey` lookup, and cascade delete).
- **Limitations:** Authentication and permissions are not implemented yet, and PostgreSQL persistence, failure capture, AI investigation, and React UI are still planned.
- **Next Step:** Design the `incidents` model and prepare PostgreSQL persistence and failure-capture design before implementing capture logic.

### 2026-12-19 — Milestone 2: Unhandled Exception Capture
- **Topic:** Django `Incident` model, capture service, `process_exception()` middleware, and fail-safe testing
- **What We Implemented:**
  - Added `Incident` (`occurred_at`, `method`, `route`, `exception_type`) in `incidents/models.py` and applied `incidents/migrations/0001_initial.py` on SQLite.
  - Added `capture_incident(request, exception)` in `incidents/services.py` and `IncidentCaptureMiddleware` in `incidents/middleware.py`, registered last in `MIDDLEWARE`.
  - Added a `DEBUG`-only plain Django endpoint at `GET /api/test-failure/` raising `RuntimeError`.
- **What We Learned:** Returning `None` from `process_exception()` lets Django preserve the original HTTP `500` response; using `request.resolver_match.route` avoids storing raw query strings; and Django's `Client(raise_request_exception=False)` lets tests inspect real `500` responses without pytest re-raising the view exception.
- **Verification:** `manage.py check` passed (`0` issues), `makemigrations --check --dry-run` reported no changes, `incidents` `0001_initial` is applied, and all `18` `pytest` tests passed (`13` existing `sample_api` + `5` new `incidents`).
- **Limitations:** Stores only minimal fields (no messages, tracebacks, bodies, query params, or headers yet), uses SQLite temporarily, and does not capture DRF-handled exceptions.
- **Next Step:** Design sanitization/redaction rules, richer capture fields, DRF exception-handler integration, and PostgreSQL persistence.

### 2026-12-19 — Incident Management API Milestone
- **Topic:** Read-only DRF endpoints, authentication, ordering, and page-number pagination for captured incidents
- **What We Implemented:**
  - Added read-only `IncidentSerializer` exposing only `id`, `occurred_at`, `method`, `route`, and `exception_type`.
  - Added `IncidentPagination` (`page_size=20`, `max_page_size=100`), `IncidentListView` (`ListAPIView`, ordered `-occurred_at`, `-id`), and `IncidentDetailView` (`RetrieveAPIView`) with `permission_classes = [IsAuthenticated]`.
  - Mounted routes at `/api/incidents/` and `/api/incidents/<int:pk>/` without changing failure-capture behavior or `sample_api`.
- **What We Learned:** Using `ListAPIView`/`RetrieveAPIView` keeps the API strictly read-only (`405` on write methods); leaving DRF's `DEFAULT_AUTHENTICATION_CLASSES` at its defaults activates `SessionAuthentication` + `BasicAuthentication` (returning `403` to anonymous requests); and explicit `-id` tie-breaking keeps newest-first ordering deterministic.
- **Verification:** `manage.py check` passed (`0` issues), `makemigrations --check --dry-run` reported no changes, `migrate --check` exited `0`, and all `27` `pytest` tests passed (`14` in `incidents/tests.py`, `13` in `sample_api/tests.py`).
- **Limitations:** No filtering/search, no update/delete endpoints, still on temporary SQLite, and no login/token endpoint yet beyond Django's built-in session/basic auth.
- **Next Step:** Plan PostgreSQL persistence, richer sanitized capture fields, and DRF exception-handler integration.

### 2026-12-19 — DRF 5xx Exception-Handler Capture Milestone
- **Topic:** Wrapping DRF's default `EXCEPTION_HANDLER` to capture handled `5xx` exceptions without duplicating middleware capture
- **What We Implemented:**
  - Added `custom_exception_handler(exc, context)` in `incidents/exception_handlers.py`, wrapping `rest_framework.views.exception_handler`.
  - Registered it via `REST_FRAMEWORK['EXCEPTION_HANDLER']` in `config/settings.py`.
  - Reused `capture_incident(request, exc)` for responses with `status_code >= 500`, left `4xx` responses uncaptured, returned `None` unchanged for unhandled exceptions, and caught/logged persistence errors to preserve DRF responses.
- **What We Learned:** DRF converts `APIException` subclasses into HTTP responses before Django middleware's `process_exception()` runs. Returning `None` from the custom handler keeps the handoff to middleware clean so unhandled exceptions are captured once without duplicate records.
- **Verification:** `manage.py check` passed (`0` issues), `makemigrations --check --dry-run` reported no changes, `migrate --check` exited `0`, and all `34` `pytest` tests passed (`21` in `incidents/tests.py`, `13` in `sample_api/tests.py`).
- **Limitations:** Still stores only the 5 minimal `Incident` fields on temporary SQLite; does not capture non-exception `5xx` responses returned directly by views.
- **Next Step:** Design PostgreSQL persistence and richer sanitized capture fields (header allowlist, recursive redaction, size limits).

### 2026-12-19 — Milestone 5: Safe Debugging Evidence
- **Topic:** Exception message redaction, frame-only stack trace extraction, schema migration, and compact-list vs enriched-detail serializers
- **What We Implemented:**
  - Extended `Incident` with `exception_message` and `stack_trace` (`TextField(blank=True, default='')`) and applied `incidents/migrations/0002_incident_exception_message_incident_stack_trace.py`.
  - Updated `capture_incident()` in `incidents/services.py` with `sanitize_exception_message()` (bearer tokens + common sensitive key/value patterns redacted before `2000`-char cap) and `extract_stack_trace()` (`traceback.extract_tb()` formatted as `filename:lineno in function`, no source or locals, `10000`-char cap, `''` if no traceback).
  - Kept `GET /api/incidents/` compact via `IncidentSerializer` (5 fields) and switched `GET /api/incidents/<int:pk>/` to `IncidentDetailSerializer` (7 read-only fields).
- **What We Learned:** Redacting *before* truncating avoids leaking fragments of secrets near the length boundary; formatting `traceback.extract_tb()` frames explicitly prevents accidentally storing source lines or locals; and keeping list serializers compact protects API payload size.
- **Verification:** `manage.py check` passed (`0` issues), `makemigrations --check --dry-run` reported no changes, `migrate` reported no pending migrations, `git diff --check` exited `0`, and all `52` `pytest` tests passed (`39` in `incidents/tests.py`, `13` in `sample_api/tests.py`).
- **Limitations:** Regex redaction cannot catch arbitrary unstructured secrets; request bodies/headers/cookies/query params are still excluded; and SQLite is still used temporarily.
- **Next Step:** Plan PostgreSQL persistence and optional AI-assisted investigation on sanitized, size-limited evidence.

### 2026-12-19 — Milestone 7: Request ID Correlation
- **Topic:** Server-generated UUID `X-Request-ID` middleware and incident correlation
- **What We Implemented:**
  - Added `RequestIDMiddleware` in `incidents/middleware.py` (placed first in `MIDDLEWARE`) to generate a fresh UUID v4 on every request, attach `request.request_id`, ignore client-supplied `X-Request-ID`, and return `X-Request-ID` on every response.
  - Added `request_id` (`UUIDField(null=True, blank=True, editable=False)`) to `Incident` and applied `incidents/migrations/0003_incident_request_id.py`.
  - Updated `capture_incident()` to store `request.request_id` safely (falling back to `None` if absent/invalid), kept `IncidentSerializer` (list) unchanged at 5 fields, and added `request_id` to `IncidentDetailSerializer` (8 read-only fields).
- **What We Learned:** Placing `RequestIDMiddleware` first guarantees `request.request_id` exists before views, DRF exception handlers, and `IncidentCaptureMiddleware` run—and ensures `X-Request-ID` is attached to every response including `500` errors.
- **Verification:** `manage.py check` passed (`0` issues), `makemigrations --check --dry-run` reported no changes, `migrate` reported no pending migrations, and all `68` `pytest` tests passed (`55` in `incidents/tests.py`, `13` in `sample_api/tests.py`).
- **Limitations:** Ignores upstream trace/request IDs by design; still on temporary SQLite; and `request_id` is not yet searchable/filterable on `/api/incidents/`.
- **Next Step:** Plan PostgreSQL persistence or basic filtering (e.g., by `request_id` / `exception_type`) and optional AI investigation.

### 2026-12-19 — Milestone 8: Incident Filtering
- **Topic:** Validated Django ORM query-parameter filtering on `GET /api/incidents/` without extra dependencies
- **What We Implemented:**
  - Extended `IncidentListView.get_queryset()` in `incidents/views.py` with optional, combinable filters: `request_id` (exact UUID), `exception_type` (exact match), `method` (case-insensitive exact match), `occurred_after` (`>=` ISO 8601 datetime), and `occurred_before` (`<=` ISO 8601 datetime).
  - Validated UUIDs and ISO 8601 datetimes up front, returning field-keyed DRF `400` errors without creating incidents.
- **What We Learned:** In Python 3.13 / Django 6.1.4, `parse_datetime()` accepts date-only strings (via `datetime.fromisoformat`) and raises `ValueError` for impossible dates like `2026-99-99T00:00:00Z`. Requiring a time separator and catching `ValueError` prevents invalid filter inputs from turning into HTTP `500` errors.
- **Verification:** `manage.py check` passed (`0` issues), `makemigrations --check --dry-run` reported no changes, `migrate --check` exited `0`, and all `82` `pytest` tests passed (`69` in `incidents/tests.py`, `13` in `sample_api/tests.py`).
- **Limitations:** No substring/full-text search or route filtering yet; timezone offsets like `+05:30` must be URL-encoded (`%2B`) by clients; still using SQLite temporarily without explicit DB indexes on filter columns.
- **Next Step:** Plan PostgreSQL persistence (with appropriate indexes) or optional AI-assisted investigation on sanitized incident evidence.

### 2026-12-19 — Milestone 11 (Stage 1): Deterministic Regression-Test Draft Generator
- **Topic:** Pure-Python, injection-safe `pytest` draft generation from stored `Incident` records
- **What We Implemented:**
  - Created `incidents/test_generator.py` with `RegressionTestDraft` (`filename`, `code`, `assumptions`, `missing_data`, `reproducibility`) and `generate_regression_test_draft(incident)`.
  - Handled static read routes (`limited_scaffold`), write methods (`POST`/`PUT`/`PATCH`/`DELETE`), parameterized routes (`<...>`), unknown/empty routes, missing request IDs, and empty evidence (`insufficient_evidence`).
  - Excluded `exception_message` and `stack_trace` from generated code, escaped untrusted values via `repr()` and single-line comment sanitization, sanitized function/file names, emitted `pytest.skip(...)` with explicit `# TODO`s (never `status_code < 500`), and validated every draft with `ast.parse()`.
- **What We Learned:** Treating stored incident fields as untrusted text (even when already sanitized) and preventing silent false-positive passes with `pytest.skip(...)` makes draft generation honest and safe against comment/code injection.
- **Verification:** Added 11 focused unit tests in `incidents/tests.py` covering static GET, write methods, parameterized routes, unknown/empty routes, missing request IDs, empty evidence, quote/newline/code-injection payloads, and `ast.parse()` validity (93 total passing tests).
- **Limitations:** Stage 1 only (no API endpoint, no React UI, no sanitized request-body/query/header metadata yet, and drafts are never auto-executed).
- **Next Step:** Expose an authenticated read-only draft endpoint (Stage 2) and display the draft with Copy controls in the React detail view (Stage 3).

### 2026-12-19 — Milestone 11 (Stage 2): Regression Test Draft API
- **Topic:** Read-only, authenticated DRF endpoint wrapping `generate_regression_test_draft()`
- **What We Implemented:**
  - Added `IncidentRegressionTestView` (`APIView`, `IsAuthenticated`, `GET` only) in `incidents/views.py` and mounted it at `GET /api/incidents/<int:pk>/regression-test/` in `incidents/urls.py`.
  - Returns `filename`, `code`, `assumptions`, `missing_data`, and `reproducibility` with `404` on missing incidents, `403` when unauthenticated, and `405` on write methods.
- **What We Learned:** Keeping generation pure and read-only (`get_object_or_404` + `generate_regression_test_draft`) avoids DB writes, filesystem side effects, and code-execution risks while reusing existing DRF auth rules.
- **Verification:** Added 5 focused API tests in `incidents/tests.py` covering response fields, unchanged DB state, auth enforcement, `404`, no code execution (`subprocess`/`exec`/`eval` guarded), and `405` on write methods (`98` total passing tests).
- **Limitations:** Not yet integrated into the React detail view (Stage 3); drafts still omit uncaptured request payloads/headers/query params.
- **Next Step:** Add a "Generate draft test" action with Copy controls and explicit review warnings in the React `IncidentDetail` component.

### 2026-12-19 — Milestone 11 (Stage 3): React Regression Test Draft Integration
- **Topic:** On-demand draft generation UI and clipboard copy inside the React incident detail view
- **What We Implemented:**
  - Added `fetchRegressionTestDraft(authHeader, id)` in `frontend/src/api.js`, reusing `requestJson()` and memory-only Basic Auth state.
  - Managed draft state (`regressionDraft`, `isDraftLoading`, `draftError`) in `frontend/src/App.jsx`, guarding duplicate concurrent clicks, reusing session-expiry handling on `401`/`403`, and clearing draft state on incident change, Back navigation, and logout while preserving list filters and pagination.
  - Added the **Regression Test Draft** section in `frontend/src/components/IncidentDetail.jsx` with an explicit **Generate Regression Test** button (never auto-run on open), loading/error states, draft-only warning, `filename`, `reproducibility` badge, `assumptions` and `missing_data` lists, selectable plain-text code block, and **Copy Code** button copying only `code`.
- **What We Learned:** Setting `min-width: 0` on CSS Grid containers keeps wide code lines and stack traces scrolling cleanly inside `<pre>` without stretching the layout, and rendering code strictly as React text nodes avoids unsafe HTML injection.
- **Verification:** `npm --prefix frontend run build` succeeded (`320ms`), safety grep confirmed no unsafe HTML/eval/persistent credential storage, and `git diff --check` exited `0`. No frontend test runner is configured; live end-to-end browser testing remains a manual step.
- **Next Step:** Run both servers locally to verify the full Stage 3 workflow end to end, then review and commit Milestone 11.
