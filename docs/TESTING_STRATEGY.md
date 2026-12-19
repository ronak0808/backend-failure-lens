# Testing Strategy

> **Status:** `pytest` and `pytest-django` are **implemented** (`pytest.ini`), with **82 passing tests** covering `sample_api` (health, `Organisation`, `Vendor`), request ID correlation, middleware capture, DRF `5xx` exception-handler capture, safe debugging evidence (redaction, frame-only stack traces, length limits, safe failure logging), and the read-only Incident Management API (including filtering). Request-body/header redaction, PostgreSQL persistence, AI adapter tests, generated test checks, and frontend tests remain **planned**.

## Goals

Keep the MVP reliable and easy to change without slowing down development. Tests should prove that:

1. Failed API requests are captured with accurate, **redacted** context.
2. Errors inside the capture layer never break the original API response.
3. The DRF API and optional Gemini integration behave predictably—including when Gemini is unavailable.
4. Generated `pytest` regression test drafts are syntactically valid and faithful to the captured request.

## Planned Testing Layers

| Layer | Status | Tooling (Planned) | What to Test |
| --- | --- | --- | --- |
| Unit tests | Partial | `pytest` | Implemented: `capture_incident` missing-route & no-traceback fallbacks, message redaction, frame-only stack trace extraction, length limits. Planned: request-payload redaction, test-template generation |
| Django / DRF integration tests | Partial | `pytest` + `pytest-django` | Implemented: `sample_api` CRUD/validation, `IncidentCaptureMiddleware` capture/fail-safe scenarios, DRF `EXCEPTION_HANDLER` 5xx/4xx/unhandled/fail-safe scenarios, and read-only `/api/incidents/` auth/ordering/pagination/404/field-exposure tests. Planned: PostgreSQL persistence |
| AI adapter tests | Planned | `pytest` + mocks | Prompt building, response parsing, graceful fallback when Gemini fails or hits quota |
| Generated regression test checks | Planned | Python AST / `pytest` | Confirm generated test code parses cleanly and reflects the captured method, path, and payload |
| Frontend tests | Planned | React testing tool (TBD) | Core failure list/detail rendering and empty/error states |

## Implemented Failure-Capture Scenarios (`incidents/tests.py`)

- **Unhandled exception captured:** `GET /api/test-failure/?secret=do-not-store` (with `DEBUG=True` and `Client(raise_request_exception=False)`) returns HTTP `500` and saves one `Incident` with `method='GET'`, `route='api/test-failure/'` (no query string), and `exception_type='RuntimeError'`.
- **Normal requests ignored:** `GET /api/health/` returns HTTP `200` and creates zero `Incident` records.
- **Fail-safe capture:** Patching `incidents.middleware.capture_incident` to raise an error still returns HTTP `500`, logs the capture failure (`caplog`), and creates zero `Incident` records.
- **Dev-only route guard:** With `DEBUG=False`, `/api/test-failure/` returns HTTP `404` and creates zero `Incident` records.
- **Service edge case:** Calling `capture_incident()` directly when `request.resolver_match` is missing records `route='unknown'` and only the approved fields.

## Implemented Incident Management API Scenarios (`incidents/tests.py`)

- **Authenticated list & detail:** Logged-in requests to `GET /api/incidents/` and `GET /api/incidents/<pk>/` return HTTP `200` with exact approved fields (`id`, `occurred_at`, `method`, `route`, `exception_type`).
- **Authentication enforced:** Unauthenticated list and detail requests return HTTP `403`.
- **Newest-first ordering:** Explicit distinct `occurred_at` timestamps verify descending order.
- **Pagination:** Default page size returns `20` items (remaining `5` on page `2`); `?page_size=5` returns `5`; `?page_size=500` is capped at `100`.
- **Not found & read-only enforcement:** Missing IDs return `404`; serializer fields are all `read_only`; `POST`/`PATCH`/`DELETE` return `405`.

## Implemented DRF Exception-Handler Scenarios (`incidents/tests.py`)

- **Registration check:** `api_settings.EXCEPTION_HANDLER` resolves to `custom_exception_handler`.
- **DRF 5xx captured:** A test `APIView` raising `APIException` (`500`) preserves its DRF response and creates one `Incident` (`GET`, `api/drf-500/`, `APIException`).
- **4xx ignored:** Real `400` validation errors (`POST /api/organisations/`) and `404` responses (`GET /api/incidents/999999/`) create zero `Incident` records.
- **No duplicate on unhandled errors:** `custom_exception_handler` returns `None` without capturing for `RuntimeError`, while middleware captures `/api/test-failure/` exactly once.
- **Fail-safe persistence:** Patching `incidents.exception_handlers.capture_incident` to raise preserves the original DRF `500` response, logs the error, and creates zero `Incident` records.

## Implemented Debugging-Evidence Scenarios (`incidents/tests.py`)

- **Message redaction:** 20 parametrized cases covering `password`, `token`, `access_token`, `secret`, `SECRET_KEY`, `AWS_SECRET_ACCESS_KEY`, `private_key`, `api_key`, `api_key_value`, `x-api-key`, `api key`, `Cookie`, `Authorization` (`Bearer`, `Basic`, raw `=`, semicolon-delimited without mangling `[REDACTED]`), standalone `Bearer` tokens, escaped quotes inside JSON strings, and URL userinfo credentials.
- **Safe failure logging:** Confirms neither chained raw DRF exception secrets nor internal capture-error messages appear in error logs when capture fails (only the capture error class name is logged).
- **Unusual exception/traceback:** Confirms broken `__str__()` and non-traceback `__traceback__` objects return `''` safely.
- **Frame-only stack trace:** Confirms `filename:lineno in function` is stored and neither local variable names/values nor source lines appear.
- **Missing traceback:** `ValueError` without `__traceback__` saves `stack_trace=''` safely.
- **Length limits:** Confirms `exception_message` caps at `2000` (with redaction before truncation) and `stack_trace` caps at `10000`.
- **Both capture paths & API shapes:** Middleware and DRF `5xx` capture both populate `exception_message` and `stack_trace`; list stays compact (5 fields) while detail exposes the 7 approved read-only fields.

## Implemented Request ID Correlation Scenarios (`incidents/tests.py`)

- **Unique valid UUIDs:** Normal `GET /api/health/` responses each receive a distinct UUID v4 `X-Request-ID` header.
- **Spoofed headers ignored:** Client-supplied `X-Request-ID` is replaced with a newly generated UUID v4.
- **Middleware & DRF correlation:** Both middleware-captured (`GET /api/test-failure/`) and DRF-captured `5xx` incidents persist a `request_id` matching the response's `X-Request-ID` header.
- **Backward compatibility:** Missing or invalid `request.request_id` values store `None` safely and serialize as `null` on the detail endpoint; the list endpoint stays unchanged (5 fields).

## Implemented Incident Filtering Scenarios (`incidents/tests.py`)

- **Single filters:** Exact `request_id` UUID match, case-sensitive exact `exception_type` match, case-insensitive `method` match (`get`/`GET`/`Get`), and inclusive `occurred_after`/`occurred_before` ISO 8601 bounds (including `+05:30` offsets and naive UTC strings).
- **Combined & empty results:** Combines all 5 filters with AND logic and confirms non-matching filters return `count=0, results=[]`.
- **Validation errors (`400`):** Invalid UUID, malformed datetime, date-only string, impossible calendar date (`2026-99-99T00:00:00Z`), and multiple invalid params together return field-keyed `400` errors with zero `Incident` rows created.
- **Auth, ordering & pagination:** Filtered lists still require authentication (`403` when anonymous) and preserve newest-first ordering and pagination across 25 matching + 5 non-matching rows.

## Planned Guidelines

- **Never call live Gemini APIs in normal automated tests.** Mock the AI adapter so tests stay fast, free, and deterministic.
- **Test privacy/redaction early.** Verify that sensitive headers (e.g., `Authorization`, `Cookie`) and password/token fields are masked.
- **Start small:** Write focused tests alongside each MVP feature rather than chasing an arbitrary coverage percentage.
- **Reproducibility:** Use isolated test databases (never developer or production data).
