# Testing Strategy

> **Status:** `pytest` and `pytest-django` are **implemented** (`pytest.ini`), with **284 passing tests** covering `sample_api` (health, `Organisation`, `Vendor`), request ID correlation, middleware capture, DRF `5xx` exception-handler capture, safe debugging evidence (redaction, frame-only stack traces, length limits, safe failure logging), the read-only Incident Management API (including filtering and project visibility), deterministic regression-test draft generation & API, **Milestone 13 Stages 1–3** (`incidents/investigation.py`, mocked `incidents/gemini_client.py`, and `POST /api/incidents/<int:pk>/investigate/`), **Milestone 14** stability/edge-case backend tests, and **Milestone 16 Stages 1–3** (`Project` identity, hashed API key helpers, `create_project_key` CLI, `sanitize_message_text()`, hardened `POST /api/ingest/incidents/`, and dashboard project visibility/filtering). Python SDK, request-body/header redaction, PostgreSQL persistence, and automated frontend component tests remain **planned**.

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
| AI adapter tests | Implemented (mocked) | `pytest` + mocks | Stages 1–3: evidence-builder, response-validator, mocked Gemini adapter, and `POST /api/incidents/<int:pk>/investigate/` API endpoint tests (zero live Gemini calls) |
| Generated regression test checks | Planned | Python AST / `pytest` | Confirm generated test code parses cleanly and reflects the captured method, path, and payload |
| Frontend tests | Planned (build + static/API-helper verified) | React testing tool (TBD) | No frontend test runner is installed in `frontend/package.json`. Production build verified (`npm --prefix frontend run build`), static safety checks passed, and `api.js` `AbortSignal` forwarding was smoke-checked via Node. Automated component/race-condition tests remain planned |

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

## Implemented AI Investigation Stage 1 Scenarios (`incidents/tests.py`)

- **Evidence allowlisting & re-sanitization:** Confirms only `method`, `route`, `exception_type`, `exception_message`, and `stack_trace` are emitted (excluding `id`, `request_id`, `occurred_at`, and extra attributes) and sensitive values are re-redacted.
- **Path normalization:** Verifies `BASE_DIR`-relative paths, `<site-packages>/...`, `<stdlib>/...`, `<external>/<basename>` (Unix and Windows), relative paths, and sanitization of unstructured lines.
- **Input size limits:** Verifies caps on `method`, `route`, `exception_type`, `exception_message` (`1500` after redaction), `stack_trace` frame count (`30` most recent frames), and total characters (`6000`).
- **Response validation:** Accepts valid payloads (trimmed strings, empty `limitations`) and rejects invalid JSON, non-string/empty/oversized raw responses, duplicate keys, `NaN`, missing/unexpected keys at all depths, invalid types/confidence enums, oversized strings/lists, disallowed `supporting_evidence.field` values, empty `supporting_evidence`, and (with optional `evidence=`) citing empty evidence fields.

## Implemented AI Investigation Stage 2 Scenarios (`incidents/tests.py`)

- **Mocked SDK call & config:** Verifies exact `api_key`, call-time `GEMINI_MODEL`, `HttpOptions(timeout=20_000, retry_options=HttpRetryOptions(attempts=1))`, `system_instruction`, `response_mime_type='application/json'`, `response_json_schema`, `temperature=0.2`, `max_output_tokens=1_500`, and valid output return.
- **Prompt delimiter escaping:** Confirms `<` and `>` inside evidence values are escaped as `\u003c`/`\u003e` within `<untrusted_incident_evidence>` and still decode back to exact evidence JSON.
- **Input & config guards:** Rejects non-dict, missing/extra keys, wrong types, and oversized evidence inputs (`ValueError`), plus missing/blank `GEMINI_API_KEY` or `GEMINI_MODEL` (`GeminiConfigurationError`) without instantiating `genai.Client`.
- **Error mapping & isolation:** Verifies `TimeoutError`, `httpx2.ReadTimeout`, `requests.exceptions.ReadTimeout`, and HTTP `408`/`504` → `GeminiTimeoutError`; HTTP `429` → `GeminiRateLimitError`; HTTP `500`/`503`/`400` and transport errors → `GeminiUpstreamError`; missing/empty/invalid/ungrounded model text → `GeminiInvalidResponseError`; and confirms programming errors (e.g., `TypeError`) propagate unmasked.
- **Log & message safety:** Confirms zero adapter log output (`caplog.text == ''`), fixed safe exception messages, and suppressed exception chaining (`__cause__ is None` and no leaked upstream secrets).

## Implemented AI Investigation Stage 3 Scenarios (`incidents/tests.py`)

- **Auth, 404 & method guards:** Unauthenticated `POST` returns `403`, missing incident returns `404`, and `GET`/`PUT`/`PATCH`/`DELETE` return `405`—all without invoking the adapter.
- **Response contract & DB immutability:** Successful `POST` returns exact top-level keys (`incident_id`, `request_id`, `source`, `model`, `verified: false`, `observed_evidence`, `analysis`), ignores forged `request.data`, passes only sanitized 5-field evidence plus resolved `model` to the adapter, handles `request_id=None`, and leaves `Incident` rows and counts unchanged.
- **Model setting safety:** Missing, empty, whitespace-only, and non-string `GEMINI_MODEL` values return `503` cleanly without instantiating `genai.Client`.
- **Typed error mapping & no self-capture:** All five `Gemini*Error` exceptions map directly to `503`, `429`, `504`, `502`, and `502` with exact safe `detail` strings and zero additional `Incident` records created.
- **View-to-adapter smoke test:** Exercises `IncidentInvestigateView` → `build_investigation_evidence()` → `investigate_evidence()` against a mocked `genai.Client`, confirming `request_id` and API keys never appear in the prompt or response.

## Implemented Milestone 14 Stability & Edge-Case Scenarios (`incidents/tests.py`)

Uses an in-memory `test_only_urlconf` fixture (`sys.modules` + `settings.ROOT_URLCONF`) so full-stack DRF and middleware scenarios run without adding artificial production endpoints.

- **Duplicate capture & full-stack DRF/middleware (4 tests):**
  - DRF `5xx` (`APIException`) through the full Django stack (`RequestIDMiddleware` + `IncidentCaptureMiddleware` + DRF `custom_exception_handler`) creates exactly one `Incident` with matching `request_id`.
  - Unhandled exception inside a DRF `APIView` through the full Django stack returns HTTP `500` and is captured once by middleware (not duplicated by DRF's handler).
  - Middleware failure ignores a client-supplied `X-Request-ID`, persists a freshly generated UUID, and creates exactly one `Incident`.
  - Unauthenticated requests, invalid Basic Auth (`403` under `SessionAuthentication` ordering), and `405` method-not-allowed responses create zero `Incident` records.
- **Incomplete evidence handling in AI investigation (5 test items):**
  - `POST /api/incidents/<pk>/investigate/` with an incomplete `Incident` (empty `exception_message` and `stack_trace`) accepts grounded analysis citing populated fields and rejects ungrounded citations to empty `stack_trace` or `exception_message` (`502`).
  - `build_investigation_evidence()` safely handles missing/empty incident attributes.
  - `validate_investigation_response()` rejects citations when all evidence fields are empty.
- **Empty and unusual exceptions (7 tests):**
  - Genuinely raised empty-message exception (`capture_incident()` and middleware) captures `exception_type`, empty `exception_message`, and frame-only `stack_trace`.
  - Genuinely raised exception with a failing `__str__()` saves `exception_message=''` while preserving its stack trace.
  - Chained exception (`raise ... from ...`) preserves outer exception evidence.
  - Unraised empty exception records `stack_trace=''` safely without crashing.
  - Custom Unicode exception message is sanitized safely.
  - Genuinely deep raised call stack is truncated to `MAX_STACK_TRACE_LENGTH`.

## Implemented Milestone 14 Frontend Stability Checks

- **No frontend test runner:** `frontend/package.json` defines only `dev`, `build`, and `preview` scripts; no test framework was added.
- **Request cancellation & identity guards (`frontend/src/api.js`, `frontend/src/App.jsx`):** Added optional `AbortSignal` forwarding across all four API helpers and per-workflow `{ id, controller }` request guards (`detailRequestRef`, `draftRequestRef`, `investigationRequestRef`) with `useEffect` unmount cleanup (StrictMode-safe) so stale responses, errors, `401`/`403` session expirations, and `finally` spinner resets from superseded or cancelled requests cannot affect current state.
- **Available checks run:** `npm --prefix frontend run build` (`vite build`, succeeded in `327ms`), static safety grep (zero `dangerouslySetInnerHTML`, `localStorage`, `sessionStorage`, `document.cookie`, or `eval`), and a Node ESM smoke check verifying `AbortSignal` forwarding and `AbortError` propagation across `fetchIncidents`, `fetchIncidentDetail`, `fetchRegressionTestDraft`, and `fetchIncidentInvestigation` (`5/5` assertions passed).

## Implemented Milestone 16 Stage 1 Scenarios (`incidents/tests.py`)

- **Project identity & constraints:** Creates `Project` with defaults (`is_active=True`), verifies unique `slug` and `key_prefix` constraints (isolated savepoints via `transaction.atomic()`), and confirms local captures save with `project=None`.
- **API key helpers & CLI:** Verifies key format (`bfl_pk_<8-hex>_<43-urlsafe>`), SHA-256 hashing without storing plaintext, `create_project_key` one-time output and zero log leakage, invalid input and duplicate-slug rejection (`CommandError`), constant-time verification accepting valid keys and rejecting wrong/malformed/empty/inactive-project keys, and header-only extraction (ignoring query parameters).
- **Sanitization regression:** Confirms `sanitize_message_text()` and `sanitize_exception_message()` preserve parentheses and trailing punctuation (`'Payment gateway unavailable (api_key=sk_test_fake_0000_not_real).'` → `'Payment gateway unavailable (api_key=[REDACTED]).'`).

## Implemented Milestone 16 Stage 2 Scenarios (`incidents/tests.py`)

- **Authentication & isolation:** Valid active project key (`201`, no key leakage in response/logs, Gemini never invoked), missing/empty/malformed/wrong-secret/unknown-prefix/inactive keys (`401`), query-parameter key rejected (`401`), dashboard `Session`/`Basic` auth cannot substitute (`401`), project key rejected on `GET /api/incidents/` (`403`), and non-`POST` methods rejected (`405`).
- **Strict payload & frame validation:** Full and minimal payloads (`201`), missing required fields (`400`), unknown payload keys (`body`, `headers`, `cookies`, `query_params`, `project`, `project_id`, `ground_truth_root_cause` → `400` without echoing secret values), unknown/invalid frame fields (`locals`, `source`, bool/string/`0` `lineno`, non-string `filename`, empty `function`, string frame → `400`), invalid/non-string `request_id`, non-list `stack_trace`, `51` frames, formatted stack trace `> 10,000` chars, malformed JSON/arrays/`NaN`/invalid UTF-8 (`400`), duplicate JSON keys at both top level and inside nested stack frames (`400` without echoing payload), and non-JSON `Content-Type` (`415`).
- **Bounded body enforcement:** Oversized body (`> 65,536` bytes) returns `413` before `json.loads()` runs; direct `_read_bounded_body()` tests verify chunked reads stop at `max_bytes + 1` even when `Content-Length` is missing or spoofed small, while exact `65,536`-byte bodies succeed.
- **Sanitization, isolation & compatibility:** Redacts sensitive values in `route`, `exception_message` (including parenthesized `BUG-10` pattern), and stack-frame `filename`/`function` fields (keeping `lineno` numeric and compatible with `build_investigation_evidence()`), never stores API keys, isolates multiple projects, and confirms ingested incidents work cleanly with dashboard list/detail, regression-test generation, and mocked AI investigation.

## Implemented Milestone 16 Stage 3 Scenarios (`incidents/tests.py` & `frontend/`)

- **Project visibility & key safety:** Incident list (`6` fields) and detail (`9` fields) include `project: {"name", "slug"}` for project-linked incidents and `project: null` for local captures; zero API key, hash, or prefix strings appear in responses.
- **Project filtering & pagination:** `?project=<slug>` matches exact slug, `?project=none` returns local-only incidents, unknown slugs return `count=0, results=[]`, omitting the param returns all incidents, and project filtering combines cleanly with existing filters and pagination.
- **Dynamic projects endpoint:** `GET /api/incidents/projects/` requires authentication (`403` when anonymous), returns `[]` when empty, orders `{name, slug}` alphabetically, hides all key fields, and rejects writes (`405`).
- **Reserved slug enforcement:** Both `create_project_key` and `Project.full_clean()` reject the reserved slug `none` (case-insensitively) without altering normal project creation or API behavior.
- **Frontend checks (no React test runner installed):** Production build (`npm --prefix frontend run build`, `364ms`), static safety check (zero `dangerouslySetInnerHTML`/persistent storage/`eval`), and Node ESM `api.js` smoke check verifying `buildIncidentsUrl()` and `fetchProjects()` (`4/4` passed).

## Planned Guidelines

- **Never call live Gemini APIs in normal automated tests.** Mock the AI adapter so tests stay fast, free, and deterministic.
- **Test privacy/redaction early.** Verify that sensitive headers (e.g., `Authorization`, `Cookie`) and password/token fields are masked.
- **Start small:** Write focused tests alongside each MVP feature rather than chasing an arbitrary coverage percentage.
- **Reproducibility:** Use isolated test databases (never developer or production data).
