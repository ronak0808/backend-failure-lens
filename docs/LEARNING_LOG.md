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

### 2026-12-22 — Milestone 13 (Stage 1): AI Investigation Evidence & Validation Contracts
- **Topic:** Minimal outbound evidence builder, host-path normalization, and strict JSON response validator for Gemini (`gemini-3.8-flash`)
- **What We Implemented:**
  - Pinned `google-genai==3.12.0` and `python-dotenv==1.2.4` in `requirements.txt` and aligned `GEMINI_MODEL` default in `config/settings.py` to `gemini-3.8-flash`.
  - Created `incidents/investigation.py` with `build_investigation_evidence(incident)` and `validate_investigation_response(raw_text, evidence=None)` plus `InvestigationValidationError`.
  - Enforced exact 5-field allowlisting, message re-sanitization (`1500`-char cap), stack-trace path normalization (keeping the `30` most recent frames / `6000` chars), strict JSON parsing (rejecting duplicate keys and `NaN`/`Infinity`), exact-key checks, bounded sizes, lowercase confidence enum, and traceable `supporting_evidence` (`{field, observation}`).
- **What We Learned:** Path normalization compressed synthetic long directory paths below the character cap, confirming why keeping test fixtures focused on realistic frame lengths matters; and keeping the last `30` frames preserves the failing code closest to the exception rather than only outer middleware frames.
- **Verification:** Added `43` focused unit tests in `incidents/tests.py` (`141` total passing tests, `manage.py check` passed, no migrations added).
- **Limitations:** Stage 1 only — no Gemini client calls, no API endpoint, no React UI, and no DB persistence yet.
- **Next Step:** Implement Stage 2 (independent Gemini adapter with system instructions, delimited untrusted JSON evidence, timeout, and mocked tests).

### 2026-12-22 — Milestone 13 (Stage 2): Independent Gemini Client Adapter
- **Topic:** Mocked, timeout-bounded `google-genai==3.12.0` adapter with strict input checks, delimiter escaping, and typed errors
- **What We Implemented:**
  - Created `incidents/gemini_client.py` with `investigate_evidence(evidence, ...)`, `SYSTEM_INSTRUCTION`, `INVESTIGATION_RESPONSE_JSON_SCHEMA`, and typed exceptions (`GeminiClientError`, `GeminiConfigurationError`, `GeminiTimeoutError`, `GeminiRateLimitError`, `GeminiUpstreamError`, `GeminiInvalidResponseError`).
  - Read `GEMINI_API_KEY` and `GEMINI_MODEL` from Django settings at call time, validated the 5-field evidence dict strictly against Stage 1 limits, escaped `<`/`>` as `\u003c`/`\u003e` inside `<untrusted_incident_evidence>`, configured `timeout=20_000` ms, `attempts=1`, `temperature=0.2`, `max_output_tokens=1_500`, and reused `validate_investigation_response(raw_text, evidence=evidence)`.
  - Caught only SDK/timeout/transport errors (including `httpx2`, the actual transport in `google-genai==3.12.0`) and raised fixed safe messages with `from None` and zero adapter-level logging.
- **What We Learned:** Inspecting the installed SDK confirmed `HttpOptions.timeout` is in **milliseconds** (not seconds), `HttpRetryOptions.attempts` defaults to `5` (with up to `60s` backoff), and `google-genai==3.12.0` actually uses `httpx2` (not `httpx`).
- **Verification:** Added `40` mocked unit tests in `incidents/tests.py` (`181` total passing tests, no live Gemini calls, `manage.py check` passed).
- **Limitations:** Stage 2 only — no API endpoint or React UI yet, and not yet exercised against the live Gemini API.
- **Next Step:** Implement Stage 3 (`POST /api/incidents/<int:pk>/investigate/` with ephemeral responses and direct `502`/`503`/`429` status mapping to avoid self-capture).

### 2026-12-22 — Milestone 13 (Stage 3): Investigation API Endpoint
- **Topic:** Authenticated, ephemeral `POST /api/incidents/<int:pk>/investigate/` endpoint wrapping `build_investigation_evidence()` and `investigate_evidence()`
- **What We Implemented:**
  - Added `IncidentInvestigateView` (`APIView`, `IsAuthenticated`, `POST` only) in `incidents/views.py` and mounted it at `<int:pk>/investigate/` (`name='incident-investigate'`) in `incidents/urls.py`.
  - Loads the `Incident` from DB (never reading `request.data`), safely resolves `GEMINI_MODEL` at call time, passes only sanitized 5-field evidence to the adapter, and returns separate `observed_evidence` and unverified `analysis` (`verified: false`, local `request_id` never sent to Gemini).
  - Maps the five typed `Gemini*Error` exceptions directly to DRF `Response` objects (`503`, `429`, `504`, `502`, `502`) with fixed safe `detail` strings so `custom_exception_handler()` never captures expected external failures as new incidents.
- **What We Learned:** Returning direct `Response(..., status=5xx)` objects instead of raising `APIException` cleanly bypasses DRF's custom exception handler and prevents recursive self-incident capture during AI outages.
- **Verification:** Added `18` mocked endpoint tests in `incidents/tests.py` (`199` total passing tests, zero live Gemini calls, `manage.py check` passed, no migrations created).
- **Limitations:** Calls are synchronous (up to `20s`), results are ephemeral (not persisted), AI hypotheses remain unverified, endpoint-specific throttling is not yet configured, and the React UI belongs to Stage 4.
- **Next Step:** Implement Stage 4 (explicit on-demand React AI investigation UI displaying separate observed evidence and unverified hypotheses).

### 2026-12-22 — Milestone 13 (Stage 4): React AI Investigation Interface
- **Topic:** Explicit on-demand AI investigation UI with privacy disclosure, separated evidence vs unverified hypotheses, and plain-text rendering
- **What We Implemented:**
  - Extended `requestJson()` in `frontend/src/api.js` with optional `method` and safe backend `detail` error extraction, and added `fetchIncidentInvestigation(authHeader, id)` (`POST` with no body, existing in-memory Basic Auth).
  - Added memory-only `investigation`, `isInvestigating`, and `investigationError` state in `frontend/src/App.jsx` with duplicate-request guarding, `401`/`403` session-expiry reuse, and reset on incident change, back navigation, and logout (regression-test draft behavior unchanged).
  - Added the **AI Incident Investigation** section in `frontend/src/components/IncidentDetail.jsx` showing the Gemini privacy disclosure, **Investigate with AI** button, loading/error/retry states, and two separate panels: **Observed Evidence** (from `investigation.observed_evidence`) and **AI-Generated Analysis — Unverified** (`summary`, `possible_causes` with `confidence` and traceable `supporting_evidence`, `investigation_steps`, `limitations`).
  - Added responsive desktop/mobile styles in `frontend/src/index.css` without UI libraries.
- **What We Learned:** Rendering `observed_evidence` directly from the investigation response ensures developers see the exact sanitized payload sent to Gemini rather than a client-side reconstruction.
- **Verification:** `npm --prefix frontend run build` passed, static safety checks confirmed zero `dangerouslySetInnerHTML`/persistent storage/eval patterns, and `git diff --check` exited `0`. No live Gemini requests or automated frontend component tests were run.
- **Limitations:** No frontend test runner is configured; live end-to-end verification with Django + Gemini remains a manual step; results are ephemeral (cleared on navigation/logout/refresh).
- **Next Step:** Review the complete Milestone 13 diff (Stages 1–4) and verify the full workflow locally before committing.

### 2026-12-22 — Minimal Safe Gemini Upstream Diagnostic Logging
- **Topic:** Diagnosing `GeminiUpstreamError` (`502`) without logging secrets or upstream bodies
- **What We Implemented:**
  - Added a module-level logger in `incidents/gemini_client.py` logging strictly `type(exc).__name__` and numeric `exc.code` (or `None` if non-integer/bool) on `APIError` upstream failures, and strictly `type(exc).__name__` on transport failures.
  - Preserved all `429`, `408`/`504`, `GeminiUpstreamError` mappings, safe messages, `from None`, retries, timeouts, and API responses unchanged.
  - Updated `test_investigate_evidence_maps_upstream_errors` in `incidents/tests.py` to cover `400`, `403`, `404`, non-integer status codes, and transport errors while asserting zero leakage of API keys, prompts, evidence, or raw exception messages.
- **Security Constraint:** Never log exception objects, raw upstream messages, API keys, request headers, prompts, incident evidence, or raw model responses.

### 2026-12-28 — Milestone 14: Stability & Test Coverage
- **Topic:** Hardening backend tests for duplicate capture, incomplete AI evidence, and empty/unusual exceptions without changing production code
- **What We Implemented:**
  - Added a `test_only_urlconf` fixture in `incidents/tests.py` using an in-memory `ModuleType` mounted via `sys.modules` and `settings.ROOT_URLCONF` to test full-stack failure paths without adding artificial production endpoints.
  - Added **16 new tests** across three groups:
    1. **Duplicate incident capture (4 tests):** Full-stack DRF `5xx`, unhandled exception inside a DRF `APIView`, spoofed `X-Request-ID` on middleware failure, and non-capturing `403`/`405` auth/method responses.
    2. **Incomplete evidence handling (5 test items):** Grounded analysis acceptance and ungrounded `stack_trace`/`exception_message` citation rejection via `POST /api/incidents/<pk>/investigate/`, missing/empty attributes in `build_investigation_evidence()`, and empty-evidence citation rejection in `validate_investigation_response()`.
    3. **Empty and unusual exceptions (7 tests):** Genuinely raised empty-message exception (service & middleware), broken `__str__()`, chained exception (`raise ... from ...`), unraised empty exception without traceback, custom Unicode sanitization, and truncation of a genuinely deep call stack.
  - Updated `docs/TESTING_STRATEGY.md` to reflect `218` passing tests and document the Milestone 14 scenarios.
- **What We Learned:** Because `SessionAuthentication` precedes `BasicAuthentication` in Django/DRF's default `DEFAULT_AUTHENTICATION_CLASSES`, invalid `Authorization: Basic ...` credentials return HTTP `403` rather than `401`.
- **Verification:** Baseline `.venv/bin/pytest -q` passed (`202 passed in 11.31s`, `0` pre-existing failures). After adding the tests, the targeted run passed (`16 passed, 189 deselected in 1.67s`), the full suite passed (`218 passed in 12.61s`), and `git diff --check` exited `0`. No production files, models, migrations, or dependencies were changed.
- **Remaining Gaps:** Bare Windows UNC paths without a filename beneath the share normalize to `<external>/<share>`; `extract_stack_trace()` does not redact secret-like tokens embedded in directory/file names; unsupported HTTP methods in `generate_regression_test_draft()` are not explicitly parametrized; endpoint throttling and automated frontend tests remain unimplemented.

### 2026-12-28 — Milestone 14: Frontend Stability Verification
- **Topic:** Verifying and fixing asynchronous request cancellation and stale-response races in the React frontend (AI investigation, incident detail, and regression-test draft flows)
- **What We Found:**
  - `fetch()` calls in `frontend/src/api.js` accepted no `AbortSignal`.
  - `runIncidentInvestigation()`, `loadRegressionTestDraft()`, and `loadIncidentDetail()` in `frontend/src/App.jsx` cleared UI state on navigation/back/logout without aborting in-flight requests or checking request identity, allowing late successes, errors, `401`/`403` session expirations, or `finally` spinner resets to overwrite newer state or update after unmount.
  - Synchronous duplicate-call checks relied on React state (`isInvestigating` / `isDraftLoading`), which updates asynchronously on the next render tick.
- **What We Implemented:**
  - Added optional `options.signal` forwarding in `frontend/src/api.js` (`requestJson()` and all four exported helpers).
  - Added monotonic request ID + `AbortController` guards (`startRequest`, `cancelRequest`, `isRequestActive`, `isAbortError`) in `frontend/src/App.jsx` for `detailRequestRef`, `draftRequestRef`, and `investigationRequestRef`, canceling active requests on incident switch, new request, back navigation, logout, session expiry, and unmount (StrictMode-safe `isMountedRef`).
  - Guarded duplicate investigation/draft calls synchronously via active request refs rather than async boolean state, ignoring `AbortError` cleanly while keeping retry/loading/error/UI behavior unchanged.
- **Verification:** Confirmed no frontend test runner exists in `frontend/package.json`. Ran `npm --prefix frontend run build` (passed in `327ms`), static safety grep (`No unsafe patterns found.`), and a Node ESM `AbortSignal` smoke check (`5/5` passed). No dependencies or backend files were modified.
- **Remaining Gaps:** Automated React component tests for async race conditions remain unimplemented (no test runner installed); `handleLogin()` and `loadPage()` do not yet use `AbortController`/request-ID guards; `IncidentDetail.jsx` clipboard-status `setTimeout` timers are not cleared on unmount; and live browser verification with delayed backend responses remains manual.

### 2026-12-28 — Milestone 16 (Stage 1): Project Identity & API Key Management
- **Topic:** Adding minimal `Project` identity, hashed API key helpers, `create_project_key` CLI, and `sanitize_message_text()` refactor without implementing ingestion yet
- **What We Implemented:**
  - Added `Project` (`name`, unique `slug`, unique indexed `key_prefix`, SHA-256 `key_hash`, `is_active`, `created_at`) and nullable `Incident.project` (`SET_NULL`, `related_name='incidents'`) in `incidents/models.py` with migration `0004_project_incident_project`.
  - Created `incidents/api_keys.py` with key format `bfl_pk_<8-hex>_<43-urlsafe>`, `generate_project_api_key()`, `extract_key_prefix()`, `hash_api_key()`, `extract_api_key_from_request()` (`X-BFL-API-Key` header only, never query params), and constant-time `verify_project_api_key()` (`hmac.compare_digest()`, rejects malformed keys and inactive projects, zero logging).
  - Created `python manage.py create_project_key --name ... --slug ...` validating inputs, rejecting duplicate slugs, storing only prefix/hash, and printing the full API key once.
  - Extracted pure `sanitize_message_text()` in `incidents/services.py` and excluded `)` from unquoted key/value matching so `(api_key=sk_test_fake_0000_not_real).` redacts cleanly to `(api_key=[REDACTED]).`.
  - Documented the design in `docs/ARCHITECTURE.md`, `docs/ENGINEERING_DECISIONS.md` (`ED-018`), and `docs/TESTING_STRATEGY.md`.
- **What We Learned:** Catching multiple `IntegrityError` assertions inside one `@pytest.mark.django_db` test requires savepoints (`with transaction.atomic():`) around each assertion so the first failure does not poison the outer test transaction.
- **Verification:** Migration `0004_project_incident_project` applied cleanly, `manage.py check` and `makemigrations --check --dry-run` passed, `14` new tests were added (`232` total passing), and `git diff --check` exited `0`. Ingestion endpoint, SDK, frontend, and benchmark repo remain untouched.

### 2026-12-28 — Milestone 16 (Stage 2): External Incident Ingestion API
- **Topic:** Implementing `POST /api/ingest/incidents/` with isolated project API key auth, pre-parse bounded body reading, strict allowlist validation, and server-side re-sanitization
- **What We Implemented:**
  - Created `incidents/project_auth.py` with `ProjectAPIKeyAuthentication` (reads `X-BFL-API-Key` only, sets `request.user = AnonymousUser()` and `request.auth = project`) and `HasAuthenticatedProject`.
  - Added `format_stack_frames()` and `create_ingested_incident()` in `incidents/services.py` (re-sanitizes `route` and `exception_message`, links strictly to authenticated `Project`, uses receipt time).
  - Added strict `IngestStackFrameSerializer` and `IncidentIngestSerializer` in `incidents/serializers.py` (rejecting unknown keys at both levels, non-string primitives, booleans as `lineno`, `> 50` frames, and formatted stack traces `> 10,000` chars).
  - Added `_read_bounded_body()` (`65,536`-byte cap before JSON parsing) and `IncidentIngestView` (`parser_classes = []`) in `incidents/views.py`, mounted at `api/ingest/incidents/` in `config/urls.py`.
  - Updated `docs/ARCHITECTURE.md`, `docs/ENGINEERING_DECISIONS.md` (`ED-019`), and `docs/TESTING_STRATEGY.md`.
- **What We Learned:** Inspecting Django 6.1.4's `WSGIRequest.__init__` showed it wraps `wsgi.input` in `LimitedStream(content_length)`, so combining a `Content-Length` pre-check, cached `_body` check, and bounded chunked reading (`max_bytes + 1`) prevents oversized buffering on both WSGI and streaming requests. Also, raising a dict error (`{'non_field_errors': [...]}`) from a root DRF serializer's `to_internal_value()` avoids DRF's `ReturnDict` `ValueError` on JSON arrays.
- **Verification:** `manage.py check` and `makemigrations --check --dry-run` passed, `git diff --check` exited `0`, and `39` new tests brought the suite to **`271` total passing tests**. Existing uncommitted Milestone 13/14 work, frontend, Gemini, and benchmark repo remain untouched.

### 2026-12-28 — Milestone 16 (Stage 2 Follow-Up): Stack-Frame Sanitization & Duplicate JSON Key Rejection
- **Topic:** Hardening external ingestion against credential-like strings inside stack frames and duplicate JSON keys at any nesting depth
- **What We Implemented:**
  - Updated `format_stack_frames()` in `incidents/services.py` to sanitize both `filename` (`max_length=500`) and `function` (`max_length=255`) using `sanitize_message_text()` while keeping `lineno` numeric.
  - Added `_reject_duplicate_json_keys()` as `object_pairs_hook` to `json.loads()` in `IncidentIngestView.post()` (`incidents/views.py`), returning the fixed safe `400` response `{'detail': 'Request body must be valid JSON.'}` without echoing payload contents.
  - Added `4` new tests in `incidents/tests.py` covering credential-like redaction in `filename`/`function` (plus `build_investigation_evidence()` compatibility) and duplicate top-level and nested stack-frame keys.
- **Verification:** `manage.py check`, `makemigrations --check --dry-run`, `git diff --check`, and full pytest suite passed (**`275` total passing tests**).

### 2026-12-28 — Milestone 16 (Stage 3): Dashboard Project Visibility & Filtering
- **Topic:** Exposing read-only project metadata (`name`, `slug`) on dashboard APIs, adding `?project=<slug>`/`?project=none` filtering, and updating the React dashboard without hardcoding project names
- **What We Implemented:**
  - Added read-only `ProjectSummarySerializer` (`name`, `slug`) and attached nullable `project` to `IncidentSerializer` (inherited by `IncidentDetailSerializer`) with `select_related('project')` on list/detail views.
  - Extended `IncidentListView.get_queryset()` with `?project=<slug>` (exact match, empty result for unknown slugs) and `?project=none` (`project__isnull=True` for local-only incidents), and added authenticated read-only `GET /api/incidents/projects/` (`ProjectListView`).
  - Updated `frontend/src/api.js` (`project` filter key + `fetchProjects()`), `App.jsx` (dynamic project loading on login with `AbortController` cleanup and immediate reload on project selection), `IncidentFilters.jsx` (`All Projects`, `Local Incidents`, dynamic options), `IncidentList.jsx` (`Project` column with `Local` badge), `IncidentDetail.jsx` (`Project` name + slug or `Local incident`), and `index.css` badge styles.
  - Updated `docs/ARCHITECTURE.md`, `docs/ENGINEERING_DECISIONS.md` (`ED-020`), and `docs/TESTING_STRATEGY.md`.
- **Verification:** Backend `manage.py check`, `makemigrations --check --dry-run`, `git diff --check`, and full pytest suite (**`280` total passing tests**); frontend `npm --prefix frontend run build` (`364ms`), static safety grep, and Node ESM `api.js` smoke check (`4/4`). Automated React component tests remain unavailable (no frontend test runner installed).

### 2026-12-28 — Milestone 16 (Stage 3 Follow-Up): Reserved Project Slug `none`
- **Topic:** Preventing new projects from colliding with the dashboard's `?project=none` local-incident filter
- **What We Implemented:**
  - Defined `RESERVED_PROJECT_SLUGS = frozenset({'none'})` and enforced it case-insensitively in both `Project.clean()` (`incidents/models.py`) and `create_project_key` (`incidents/management/commands/create_project_key.py`), requiring zero migrations.
  - Added `4` tests in `incidents/tests.py` covering `create_project_key` (`none`, `NONE`, `None`) and `Project.full_clean()` while confirming normal project creation and existing API behavior remain unchanged.
  - Updated `docs/ENGINEERING_DECISIONS.md` (`ED-020`) and `docs/TESTING_STRATEGY.md` (`284 passing tests`).
- **Verification:** `manage.py check`, `makemigrations --check --dry-run`, `git diff --check`, and full pytest suite passed (**`284` total passing tests**).
