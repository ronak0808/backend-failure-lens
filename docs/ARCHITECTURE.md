# Architecture

> **Status:** The **Sample API** (`sample_api`), initial Django/DRF project (`config`), **request ID correlation** (`RequestIDMiddleware` + `X-Request-ID`), **middleware unhandled-exception capture**, **DRF 5xx exception-handler capture**, **safe debugging evidence** (`exception_message`, frame-only `stack_trace`), and **read-only Incident Management API** (`/api/incidents/`) are **implemented** using temporary SQLite storage. Request-body/header allowlisting, PostgreSQL persistence, AI investigation, React dashboard, and regression test generation remain **planned**.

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

- **Serializers (`incidents/serializers.py`):** `IncidentSerializer` (list) keeps responses compact with the 5 summary fields (`id`, `occurred_at`, `method`, `route`, `exception_type`). `IncidentDetailSerializer` (detail) extends it with `request_id`, `exception_message`, and `stack_trace`. All fields are read-only.
- **Pagination (`incidents/views.py`):** `IncidentPagination` (`PageNumberPagination`) defaults to `20` items per page, accepts `?page_size=`, and caps page size at `100`.
- **Views (`incidents/views.py`):** `IncidentListView` (`ListAPIView`, ordered `-occurred_at`, `-id`, using `IncidentSerializer` with validated optional ORM filtering in `get_queryset()` for `request_id`, `exception_type`, `method`, `occurred_after`, and `occurred_before`) and `IncidentDetailView` (`RetrieveAPIView`, using `IncidentDetailSerializer`) both require `IsAuthenticated` using DRF's default authentication classes (`SessionAuthentication`, `BasicAuthentication`).
- **Routes (`incidents/urls.py`, `config/urls.py`):** Mounted at `/api/incidents/` and `/api/incidents/<int:pk>/`.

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
