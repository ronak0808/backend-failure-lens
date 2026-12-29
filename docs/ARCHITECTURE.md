# Architecture

> **Status:** The **Sample API** (`sample_api`), initial Django/DRF project (`config`), **request ID correlation** (`RequestIDMiddleware` + `X-Request-ID`), **middleware unhandled-exception capture**, **DRF 5xx exception-handler capture**, **safe debugging evidence** (`exception_message`, frame-only `stack_trace`), **read-only Incident Management API** (`/api/incidents/`), **deterministic regression-test draft generation**, and **AI investigation Stages 1–4** (`incidents/investigation.py`, `incidents/gemini_client.py`, `POST /api/incidents/<int:pk>/investigate/`, and the React AI investigation UI) are **implemented** using temporary SQLite storage. Request-body/header allowlisting and PostgreSQL persistence remain **planned**.

## MVP Deployment Model (Planned)

The MVP uses **one Django project** suited for a portfolio demonstration—no separate monitoring service, microservices, or extra infrastructure (no Celery, Redis, Docker, distributed tracing, or LangGraph at this stage).

Inside that single project live four logical parts:
- **Sample Django/DRF API** — generates real requests and intentional/accidental failures to observe.
- **Failure Capture Component** — observes requests handled by the sample API; structured as a self-contained module so it can potentially become a reusable Django package later.
- **Incident-Management API (DRF)** — exposes captured incidents for inspection, optional AI investigation, and draft test generation.
- **React Dashboard** — minimal UI for browsing failures, reviewing suggestions, and copying draft tests.

## High-Level Planned Flow

```mermaid
flowchart LR
    Client["API Client / Developer"] --> SampleAPI["Sample Django + DRF API (Planned)"]
    SampleAPI --> Capture["Modular Failure Capture Component (Planned)"]
    Capture -- "Sync best-effort write" --> DB[("PostgreSQL (Planned)")]
    UI["React Dashboard (Planned)"] --> IncidentAPI["Incident-Management DRF API (Planned)"]
    IncidentAPI --> DB
    IncidentAPI -. "Optional: sanitized, size-limited" .-> Gemini["Gemini AI Adapter (Planned)"]
    IncidentAPI --> TestGen["Draft pytest Test Generator (Planned)"]
```

## Implemented Sample API (`sample_api`)

The first implemented slice lives inside `config/` and `sample_api/`, using **SQLite** (`db.sqlite3`) temporarily for local development (PostgreSQL remains the planned target database for the incident-persistence milestone).

- **Models (`sample_api/models.py`):**
  - `Organisation`: `name` (`CharField(max_length=255)`), `created_at` (`DateTimeField(auto_now_add=True)`).
  - `Vendor`: `organisation` (`ForeignKey` → `Organisation`, `on_delete=models.CASCADE`, `related_name='vendors'`), `name` (`CharField(max_length=255)`), `email` (`EmailField`), `created_at` (`DateTimeField(auto_now_add=True)`).
  - Both models order results by `id`.
- **One-to-many relationship:** One `Organisation` can own multiple `Vendor` records; each `Vendor` belongs to one `Organisation`. Reverse access uses `organisation.vendors.all()`, and deleting an organisation cascades to its vendors.
- **Serializers (`sample_api/serializers.py`):**
  - `OrganisationSerializer` and `VendorSerializer` subclass DRF `ModelSerializer`, expose model fields, keep `id` and `created_at` read-only, and validate incoming payloads (including checking that `Vendor.organisation` points to an existing `Organisation`).
- **Views (`sample_api/views.py`):**
  - `health_check` (`@api_view(['GET'])`) returns service status JSON.
  - `OrganisationListCreateView` and `VendorListCreateView` subclass DRF `generics.ListCreateAPIView` to handle both listing (`GET`) and creation (`POST`).
  - `VendorListCreateView` uses `Vendor.objects.select_related('organisation').all()` so related organisation rows can be fetched efficiently in one query.
- **Request flow:**

```text
HTTP request
  → config/urls.py (/api/) → sample_api/urls.py
  → View (ListCreateAPIView)
  → Serializer (validates input on POST / formats output on GET & POST)
  → Model & Django ORM → SQLite (temporary)
  → JSON response (via DRF JSONRenderer)
```

## Implemented Failure Capture (`incidents`)

Milestone 2 adds minimal, fail-safe capture for **unhandled Django view exceptions** only (using temporary SQLite storage):

- **Request ID middleware (`incidents/middleware.py`):** `RequestIDMiddleware` is registered **first** in `MIDDLEWARE`. It always generates a fresh UUID v4 (ignoring any client-supplied `X-Request-ID`), attaches it to `request.request_id`, and writes it to the response's `X-Request-ID` header—even on `500` responses.
- **Model (`incidents/models.py`):** `Incident` stores `id`, `occurred_at`, `request_id` (`UUIDField(null=True, blank=True, editable=False)`), `method`, `route` (resolved Django URL template, never raw URL/query params), `exception_type` (class name), `exception_message` (redacted `TextField`, `blank=True, default=''`, max `2000` chars), and `stack_trace` (frame metadata `TextField`, `blank=True, default=''`, max `10000` chars). No request bodies, query params, headers, cookies, source-code lines, or local variables are stored.
- **Service (`incidents/services.py`):** `capture_incident(request, exception)` extracts approved fields (safely returning `None` when `request.request_id` is missing/invalid, and `'unknown'` if `request.resolver_match` is missing), calls `sanitize_exception_message()` (regex redaction before truncation), calls `extract_stack_trace()` (`traceback.extract_tb()` formatted as `filename:lineno in function` without locals or source lines, returning `''` if no traceback exists), and saves the `Incident` row.
- **Middleware (`incidents/middleware.py`):** `IncidentCaptureMiddleware` is registered last in `MIDDLEWARE` so its `process_exception()` hook runs first when a view raises an unhandled exception. It calls `capture_incident()`, catches and logs any capture error, and always returns `None` so Django preserves the original HTTP `500` response.
- **Controlled test endpoint (`sample_api/views.py`, `sample_api/urls.py`):** `GET /api/test-failure/` is a plain Django view raising `RuntimeError`, mounted only when `settings.DEBUG` is `True`.
- **Capture flow:**

```text
Request → View raises unhandled exception
  → IncidentCaptureMiddleware.process_exception()
  → capture_incident() → Incident row saved (or error caught & logged)
  → returns None → Django produces original HTTP 500 response
```

Successful requests never call `process_exception()`, and ordinary DRF `4xx` responses (such as validation `400` or `404`) are not captured.

### DRF Exception Handler (`incidents/exception_handlers.py`)

Configured via `REST_FRAMEWORK['EXCEPTION_HANDLER']` in `config/settings.py`:

- Calls DRF's built-in `rest_framework.views.exception_handler(exc, context)` first to preserve default DRF responses.
- If the default handler returns `None` (unhandled exception), returns `None` unchanged so Django propagates it to `IncidentCaptureMiddleware.process_exception()` without duplicate capture.
- If the response status is `>= 500`, calls the existing `capture_incident(request, exc)` inside `try/except Exception:` (logging any capture error) and returns the original DRF `response` unchanged.
- Leaves ordinary `4xx` responses untouched without creating an `Incident`.

```text
DRF View raises exception
  → custom_exception_handler() calls DRF default handler
  ├── returns None        → propagated to IncidentCaptureMiddleware (captured once)
  ├── status >= 500       → capture_incident() (fail-safe) → original DRF 5xx returned
  └── status < 500 (4xx)  → original DRF response returned (not captured)
```

## Implemented Incident Management API (`incidents`)

Two read-only DRF endpoints expose stored `Incident` records to authenticated users without modifying capture behavior:

- **Serializers (`incidents/serializers.py`):** `ProjectSummarySerializer` exposes strictly read-only `name` and `slug` (never API keys, hashes, or prefixes). `IncidentSerializer` (list) exposes the 6 summary fields (`id`, `occurred_at`, `project`, `method`, `route`, `exception_type`), with `project: null` for local incidents. `IncidentDetailSerializer` (detail) extends it with `request_id`, `exception_message`, and `stack_trace`. All fields are read-only.
- **Pagination (`incidents/views.py`):** `IncidentPagination` (`PageNumberPagination`) defaults to `20` items per page, accepts `?page_size=`, and caps page size at `100`.
- **Views (`incidents/views.py`):** `IncidentListView` (`ListAPIView`, `select_related('project')`, ordered `-occurred_at`, `-id`, using `IncidentSerializer` with validated optional ORM filtering in `get_queryset()` for `project`—exact slug or reserved `none` for local `project=None` incidents—plus `request_id`, `exception_type`, `method`, `occurred_after`, and `occurred_before`), `IncidentDetailView` (`RetrieveAPIView`, `select_related('project')`, using `IncidentDetailSerializer`), and read-only `ProjectListView` (`ListAPIView`, returning `name` and `slug` for dynamic dashboard filtering) all require `IsAuthenticated` using DRF's default authentication classes (`SessionAuthentication`, `BasicAuthentication`).
- **Routes (`incidents/urls.py`, `config/urls.py`):** Mounted at `/api/incidents/`, `/api/incidents/projects/`, and `/api/incidents/<int:pk>/`.

## Implemented AI Investigation — Stages 1–4 (`incidents` & `frontend`)

Pure-Python contracts, independent adapter, authenticated ephemeral endpoint, and React detail integration (no DB migrations, no persistence of AI output):

- **Evidence builder (`build_investigation_evidence(incident)`):** Produces a minimal 5-field dict (`method`, `route`, `exception_type`, `exception_message`, `stack_trace`)—excluding `id`, `request_id`, and `occurred_at`. Re-runs `sanitize_exception_message()` capped at `1500` chars, normalizes host absolute paths (`BASE_DIR`-relative, `<site-packages>/...`, `<stdlib>/...`, `<external>/<basename>`), and caps stack traces to the most recent `30` frames / `6000` chars.
- **Output validator (`validate_investigation_response(raw_text, evidence=None)`):** Rejects duplicate JSON keys, non-standard constants (`NaN`/`Infinity`), missing or extra keys, invalid types, oversized strings/lists, disallowed `confidence` enums (must be `low`/`medium`/`high`), and untraceable `supporting_evidence` items (must be `{field, observation}` with `field` in the 5-field allowlist, and non-empty when `evidence` is supplied).
- **Gemini adapter (`incidents/gemini_client.py` — Stage 2 implemented):** `investigate_evidence()` accepts only the validated 5-field Stage 1 evidence dict, reads `GEMINI_API_KEY` and `GEMINI_MODEL` from Django settings at call time, escapes `<`/`>` as `\u003c`/`\u003e` inside `<untrusted_incident_evidence>` delimiters, calls `google-genai` (`timeout=20_000` ms, `attempts=1`, `temperature=0.2`, `max_output_tokens=1_500`, `response_mime_type='application/json'`, `response_json_schema`), passes output through `validate_investigation_response(raw_text, evidence=evidence)`, suppresses upstream details (`from None`) without adapter-level logging, and maps failures to typed exceptions (`GeminiConfigurationError`, `GeminiTimeoutError`, `GeminiRateLimitError`, `GeminiUpstreamError`, `GeminiInvalidResponseError`).
- **Investigation endpoint (`incidents/views.py`, `incidents/urls.py` — Stage 3 implemented):** `IncidentInvestigateView` (`POST /api/incidents/<int:pk>/investigate/`, `IsAuthenticated`) loads the `Incident` from the database (ignoring `request.data`), calls `build_investigation_evidence(incident)`, resolves `GEMINI_MODEL` safely, invokes `investigate_evidence(evidence, model=model_name)` synchronously, and returns separate `observed_evidence` and unverified `analysis` (`"verified": false`, `"source": "gemini_ai"`, local `request_id`). Typed `Gemini*Error` exceptions return direct `Response` objects (`503`, `429`, `504`, `502`) rather than raising DRF exceptions, preventing `custom_exception_handler()` from capturing expected external failures as new incidents. Endpoint-specific throttling is not yet configured.
- **React AI investigation UI (`frontend/src/` — Stage 4 implemented):** `IncidentDetail.jsx` displays a privacy disclosure before requests, triggers `POST /api/incidents/<int:pk>/investigate/` (no body, memory-only Basic Auth) only on clicking **Investigate with AI**, handles loading/retry/session-expiry states without duplicate requests, and renders backend-returned `observed_evidence` separately from **AI-Generated Analysis — Unverified** strictly as plain text. State clears on incident change, back navigation, and logout.

## Implemented Project Identity & API Key Foundation — Milestone 16 Stage 1 (`incidents`)

Prepares BFL to identify independent external applications without implementing the ingestion endpoint or SDK yet:

- **`Project` model (`incidents/models.py`, migration `0004_project_incident_project`):** Stores `name` (`CharField(max_length=120)`), unique `slug`, unique indexed `key_prefix` (8 lowercase hex chars), SHA-256 `key_hash` (`CharField(max_length=64)`), `is_active` (default `True`), and `created_at`.
- **`Incident.project` FK (`incidents/models.py`):** Nullable `ForeignKey(Project, on_delete=models.SET_NULL, null=True, blank=True, related_name='incidents')`. Existing and local in-process captures remain valid with `project=None`.
- **API key helpers (`incidents/api_keys.py`):** Key format `bfl_pk_<8-hex-prefix>_<43-char-urlsafe-secret>` (256-bit entropy via `secrets.token_urlsafe(32)`). Provides `generate_project_api_key()`, `extract_key_prefix()`, `hash_api_key()`, `extract_api_key_from_request()` (reads `X-BFL-API-Key` header only—never query parameters), and `verify_project_api_key()` (constant-time `hmac.compare_digest()`, rejects malformed keys and inactive projects, zero logging).
- **Provisioning CLI (`incidents/management/commands/create_project_key.py`):** `python manage.py create_project_key --name ... --slug ...` validates inputs, rejects duplicate slugs, stores only prefix and hash, and prints the plaintext API key once.
- **Sanitization helper (`incidents/services.py`):** Extracted pure `sanitize_message_text(text, max_length=...)` (reused by `sanitize_exception_message()`), added `format_stack_frames()` and `create_ingested_incident()`, and excluded `)` from unquoted key/value redaction so parenthesized values like `(api_key=...).` preserve closing punctuation (`(api_key=[REDACTED]).`).

## Implemented External Incident Ingestion API — Milestone 16 Stage 2 (`incidents`)

Accepts sanitized failure reports from independent external Django applications without invoking Gemini or touching local capture:

- **Endpoint (`config/urls.py`, `incidents/views.py`):** `POST /api/ingest/incidents/` (`IncidentIngestView`).
- **Authentication & permission separation (`incidents/project_auth.py`):** Uses explicit `authentication_classes = [ProjectAPIKeyAuthentication]` and `permission_classes = [HasAuthenticatedProject]` (no `SessionAuthentication`/`BasicAuthentication` fallback). Places the verified active `Project` on `request.auth` and keeps `request.user` as `AnonymousUser` so project API keys can never satisfy `IsAuthenticated` on dashboard endpoints. Reads strictly from `X-BFL-API-Key` (never query parameters or request bodies) and returns `401 Unauthorized` on missing, malformed, invalid, or inactive keys.
- **Pre-parse bounded body read (`incidents/views.py`):** Disables DRF's default `JSONParser` (`parser_classes = []`) and reads raw bytes via `_read_bounded_body()` (`MAX_INGEST_BODY_BYTES = 65_536`), rejecting oversized `Content-Length` headers, cached `_body`, and unbounded chunked streams (`max_bytes + 1` cap) with `413 Payload Too Large` before `json.loads()` runs. Rejects duplicate JSON object keys recursively (`object_pairs_hook=_reject_duplicate_json_keys`) and `NaN`/`Infinity` with a safe `400`, and rejects non-JSON `Content-Type` with `415`.
- **Strict allowlist validation (`incidents/serializers.py`):** `IncidentIngestSerializer` accepts only `request_id` (optional UUID), `method`, `route`, `exception_type`, `exception_message`, and `stack_trace` (list of up to `50` `{filename, lineno, function}` frames, formatted length `<= 10,000` chars). Rejects unknown fields at both top level and frame level, non-string primitives, booleans as `lineno`, `NaN`/`Infinity`, malformed JSON, and non-object bodies with safe `400` errors without echoing sensitive input.
- **Server-side sanitization & persistence (`incidents/services.py`):** `create_ingested_incident(project, data)` re-sanitizes `route`, `exception_message`, and structured stack-frame `filename`/`function` fields (keeping `lineno` numeric) via `sanitize_message_text()`, formats frames into `filename:lineno in function` text, attaches the authenticated `Project` (never client-supplied), uses BFL's receipt timestamp (`occurred_at`), never stores plaintext API keys, and returns `201 Created` (`id`, `project`, `received_at`, `request_id`).

## Implemented Dashboard Project Visibility — Milestone 16 Stage 3 (`incidents` & `frontend`)

- **Backend visibility & filtering:** List and detail incident responses include read-only `project: {"name", "slug"}` or `project: null` for local captures (never exposing key fields). `GET /api/incidents/?project=<slug>` filters by exact slug, `?project=none` filters local-only incidents (`project__isnull=True`), and unknown slugs return an empty paginated response. Read-only `GET /api/incidents/projects/` supplies available `{name, slug}` options to authenticated dashboard users.
- **React dashboard (`frontend/src/`):** Displays a **Project** badge column in `IncidentList.jsx` (`Local` when `project` is `null`), displays project name + slug (or `Local incident`) in `IncidentDetail.jsx`, and adds a dynamic **Project** dropdown (`All Projects`, `Local Incidents`, plus fetched projects) in `IncidentFilters.jsx` that reloads the incident list immediately while preserving other active filters and pagination.

## Planned Components

1. **Failure Capture Component (Modular Django Package Boundary)**
   - Observes requests handled by the sample Django application.
   - Separates responsibilities between Django middleware and the DRF exception handler:
     - **Django middleware** sits around the full request/response cycle to observe unhandled exceptions (`process_exception`) and inspect outgoing responses for explicitly configured server-side failures (e.g., `5xx` responses).
     - **DRF exception handler** intercepts exceptions raised inside DRF views before DRF converts them into HTTP error responses, letting it distinguish true unhandled exceptions from normal HTTP/API error responses (such as validation, auth, or not-found errors).
   - **What is captured:** unhandled exceptions and explicitly configured server-side failures. Does **not** capture all `4xx` responses by default.
   - **Distinguishes error types:** records whether an incident originated from an unhandled exception versus an HTTP error response.
   - **Reliability (synchronous best-effort):** writes occur synchronously in the initial MVP, so capture does **not** promise zero latency impact or non-blocking execution. Any error inside capture itself is caught so it fails safely without replacing the original API response. Asynchronous processing can be considered later.

2. **Sanitization & Size Limits**
   - Uses an **allowlist** for captured headers rather than capturing all headers and guessing which to drop.
   - **Recursively redacts** sensitive keys in structured request data (e.g., passwords, tokens, API keys, secrets).
   - Applies safe defaults to cookies (omitted by default), query parameters (redacted/filtered), response bodies (sanitized and capped), exception messages, and tracebacks (limited/sanitized to avoid leaking sensitive locals or secrets).
   - **Never captures uploaded file contents.**
   - Applies **configurable payload size limits** before storing records or passing evidence downstream.

3. **Persistence Layer (PostgreSQL)**
   - Stores sanitized, size-limited failure records (timestamp, HTTP method, path, error kind—unhandled exception vs HTTP error response—status code, allowlisted headers, redacted payloads, exception details/traceback).
   - Stores optional investigation suggestions and draft test outputs.

4. **Incident-Management API (Django REST Framework)**
   - Exposes endpoints for listing, filtering, deleting, and inspecting captured failures.
   - Coordinates optional AI investigation and draft `pytest` regression test generation.

5. **React Dashboard**
   - Minimal developer UI to browse captured incidents, inspect sanitized request/response context and tracebacks, trigger optional AI investigation, and copy draft `pytest` tests.
   - Does **not** execute generated tests automatically.

6. **AI Investigation Adapter (Optional — Gemini)**
   - Isolated behind a clean internal interface so core capture, browsing, and draft test generation work without an API key or when the Gemini free tier is unavailable/rate-limited.
   - Receives **only sanitized, size-limited evidence**—never raw unredacted requests, secrets, or uploaded files.
   - All AI output is explicitly treated as an **unverified suggestion** for developer review.

7. **Draft `pytest` Regression Test Generator**
   - Uses sanitized incident data to produce a **draft** `pytest` test, not a guaranteed reproduction.
   - Documents assumptions explicitly inside the generated draft (authentication setup, fixtures, database state, and expected behavior).
   - Generated tests are **never executed automatically** from the dashboard; developers must review and run them manually in a controlled test environment.

## Core Design Principles (MVP)

- **Single-project MVP:** Keep deployment simple with one Django project and no extra infrastructure (no separate monitoring service, microservices, Celery, Redis, Docker, distributed tracing, or LangGraph).
- **Modular capture boundary:** Keep failure capture decoupled from the sample API so it can potentially become a reusable package later.
- **Fail safe, honest about cost:** Synchronous best-effort capture never replaces the original API response, though it carries modest synchronous overhead.
- **Strict sanitization by default:** Header allowlist, recursive redaction, safe defaults, no uploaded file contents, and configurable size limits.
- **Graceful degradation:** Core workflows work without Gemini; AI receives only sanitized, size-limited evidence.
- **Human in the loop:** AI outputs are unverified suggestions; generated tests are drafts reviewed and executed manually in a controlled test environment.
