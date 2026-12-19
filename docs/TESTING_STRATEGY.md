# Testing Strategy

> **Status:** `pytest` and `pytest-django` are **implemented** (`pytest.ini`), with **34 passing tests** covering `sample_api` (health, `Organisation`, `Vendor`), middleware capture, DRF `5xx` exception-handler capture, and the read-only Incident Management API. Richer redaction, PostgreSQL persistence, AI adapter tests, generated test checks, and frontend tests remain **planned**.

## Goals

Keep the MVP reliable and easy to change without slowing down development. Tests should prove that:

1. Failed API requests are captured with accurate, **redacted** context.
2. Errors inside the capture layer never break the original API response.
3. The DRF API and optional Gemini integration behave predictably—including when Gemini is unavailable.
4. Generated `pytest` regression test drafts are syntactically valid and faithful to the captured request.

## Planned Testing Layers

| Layer | Status | Tooling (Planned) | What to Test |
| --- | --- | --- | --- |
| Unit tests | Partial | `pytest` | Implemented: `capture_incident` missing-route fallback. Planned: payload redaction, error formatting, test-template generation |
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

## Planned Guidelines

- **Never call live Gemini APIs in normal automated tests.** Mock the AI adapter so tests stay fast, free, and deterministic.
- **Test privacy/redaction early.** Verify that sensitive headers (e.g., `Authorization`, `Cookie`) and password/token fields are masked.
- **Start small:** Write focused tests alongside each MVP feature rather than chasing an arbitrary coverage percentage.
- **Reproducibility:** Use isolated test databases (never developer or production data).
