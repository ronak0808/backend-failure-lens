# API Documentation

> **Status:** The **Sample API** endpoints (`/api/`), read-only **Incident Management API** endpoints (`/api/incidents/`), deterministic **regression-test draft** endpoint, **AI investigation** endpoint (`POST /api/incidents/<int:pk>/investigate/`), and React AI investigation UI (Stage 4) are **implemented** (temporary SQLite). Sample API endpoints remain open for local development; all `/api/incidents/` endpoints require an authenticated user.

## Implemented Sample API Endpoints (`/api/`)

- **Format:** JSON (`application/json`) via DRF `JSONRenderer`
- **Authentication / Permissions:** Not implemented yet (open local development endpoints)
- **Status codes:**
  - `200 OK` — successful `GET` request
  - `201 Created` — successful `POST` creation
  - `400 Bad Request` — validation error (returned by DRF as a JSON object keyed by field name)

### `GET /api/health/`
Confirms the Django/DRF backend is running.

- **Response (`200 OK`):**
```json
{
  "status": "ok",
  "service": "backend-failure-lens"
}
```

### `GET /api/organisations/`
Lists all organisations ordered by `id`.

- **Response (`200 OK`):**
```json
[
  {
    "id": 1,
    "name": "Acme Corp",
    "created_at": "2026-12-19T05:00:00Z"
  }
]
```

### `POST /api/organisations/`
Creates a new organisation. `id` and `created_at` are read-only and assigned automatically.

- **Request body:**
```json
{
  "name": "Acme Corp"
}
```
- **Success response (`201 Created`):**
```json
{
  "id": 1,
  "name": "Acme Corp",
  "created_at": "2026-12-19T05:00:00Z"
}
```
- **Validation error (`400 Bad Request`):** returned if `name` is missing, empty, or blank whitespace (e.g., `{"name": ["This field is required."]}`).

### `GET /api/vendors/`
Lists all vendors ordered by `id`. Each item includes the integer ID of its parent `Organisation`.

- **Response (`200 OK`):**
```json
[
  {
    "id": 1,
    "organisation": 1,
    "name": "Northwind Supplies",
    "email": "billing@northwind.example",
    "created_at": "2026-12-19T05:01:00Z"
  }
]
```

### `POST /api/vendors/`
Creates a new vendor linked to an existing organisation. Pass the parent organisation's ID in `organisation` (`PrimaryKeyRelatedField`); `id` and `created_at` are read-only.

- **Request body:**
```json
{
  "organisation": 1,
  "name": "Northwind Supplies",
  "email": "billing@northwind.example"
}
```
- **Success response (`201 Created`):**
```json
{
  "id": 1,
  "organisation": 1,
  "name": "Northwind Supplies",
  "email": "billing@northwind.example",
  "created_at": "2026-12-19T05:01:00Z"
}
```
- **Validation error (`400 Bad Request`):** returned if `organisation` is missing or references a non-existent ID, if `name` is missing/blank, or if `email` is not a valid email address. Example for an unknown organisation ID:
```json
{
  "organisation": ["Invalid pk \"9999\" - object does not exist."]
}
```

## Implemented Incident Management API Endpoints (`/api/incidents/`)

- **Format:** JSON (`application/json`) via DRF `JSONRenderer`
- **Authentication / Permissions:** `IsAuthenticated` using DRF's default authentication classes (`SessionAuthentication` and `BasicAuthentication`). Unauthenticated requests return `403 Forbidden`.
- **Read-only:** Only `GET` is allowed (`POST`, `PATCH`, `DELETE` return `405 Method Not Allowed`).
- **Ordering:** Newest first (`occurred_at` descending, with `id` descending as tie-breaker).
- **Pagination:** `PageNumberPagination` with default `page_size=20`, optional `?page_size=<n>`, and `max_page_size=100`.
- **Response header:** Every HTTP response includes a server-generated UUID v4 `X-Request-ID` header (client-supplied `X-Request-ID` values are ignored).
- **Exposed fields (all read-only):**
  - List (`GET /api/incidents/`): `id`, `occurred_at`, `method`, `route`, `exception_type` (compact, unchanged).
  - Detail (`GET /api/incidents/<int:pk>/`): the 5 list fields plus `request_id` (UUID string or `null` for legacy/uncorrelated records), `exception_message` (redacted, max `2000` chars), and `stack_trace` (frame metadata only, max `10000` chars).

### `GET /api/incidents/`
Lists captured incidents (paginated, newest first).

- **Query parameters:**
  - `page` (optional, integer, default `1`)
  - `page_size` (optional, integer, default `20`, max `100`)
  - `request_id` (optional, UUID, exact match)
  - `exception_type` (optional, string, exact case-sensitive match)
  - `method` (optional, string, exact case-insensitive match, e.g. `get` or `POST`)
  - `occurred_after` (optional, ISO 8601 datetime, inclusive `>=`; URL-encode `+` as `%2B` for timezone offsets)
  - `occurred_before` (optional, ISO 8601 datetime, inclusive `<=`; URL-encode `+` as `%2B` for timezone offsets)
- **Filter behavior:** Filters combine with AND logic while preserving newest-first ordering and pagination. Naive datetimes are treated as UTC; timezone-aware datetimes compare by UTC instant. Empty parameter values are ignored.
- **Validation error (`400 Bad Request`):** Returned with field-keyed JSON messages for invalid UUID or ISO 8601 datetime values (including date-only strings or impossible dates like `2026-99-99T00:00:00Z`), e.g. `{"request_id": ["Must be a valid UUID."]}`.
- **Success response (`200 OK`):**
```json
{
  "count": 1,
  "next": null,
  "previous": null,
  "results": [
    {
      "id": 1,
      "occurred_at": "2026-12-19T05:20:00Z",
      "method": "GET",
      "route": "api/test-failure/",
      "exception_type": "RuntimeError"
    }
  ]
}
```
- **Unauthenticated response (`403 Forbidden`):** DRF permission denial JSON.

### `GET /api/incidents/<int:pk>/`
Retrieves a single captured incident by primary key, including sanitized debugging evidence.

- **Success response (`200 OK`):**
```json
{
  "id": 1,
  "occurred_at": "2026-12-19T05:20:00Z",
  "method": "GET",
  "route": "api/test-failure/",
  "exception_type": "RuntimeError",
  "request_id": "550e8400-e29b-41d4-a716-446655440000",
  "exception_message": "Controlled test failure.",
  "stack_trace": "/path/to/sample_api/views.py:25 in test_failure"
}
```
- **Not found (`404 Not Found`):** returned when no incident matches `<pk>`.
- **Unauthenticated response (`403 Forbidden`):** DRF permission denial JSON.

### `GET /api/incidents/<int:pk>/regression-test/`
Returns a deterministic, unexecuted `pytest` regression-test **draft** generated from the stored incident (no DB mutations, no filesystem writes, no test execution).

- **Authentication / Read-only:** Requires `IsAuthenticated` (`403` when anonymous). Only `GET` is allowed (`POST`/`DELETE` return `405`).
- **Response (`200 OK`):**
```json
{
  "filename": "test_incident_1_runtimeerror.py",
  "code": "# DRAFT ONLY - Manual developer review required before running.\n...",
  "assumptions": ["..."],
  "missing_data": ["..."],
  "reproducibility": "limited_scaffold"
}
```
- **`reproducibility`:** `"limited_scaffold"` for static read-only routes (`GET`/`HEAD`/`OPTIONS`); `"insufficient_evidence"` for write methods, parameterized routes, unknown/empty routes, or unsupported methods.
- **Not found (`404 Not Found`):** returned when no incident matches `<pk>`.
- **Notes:** `exception_message` and `stack_trace` are intentionally excluded from `code`. Every draft includes explicit `# TODO` markers and ends with `pytest.skip(...)` so it cannot pass silently before developer review.

### `POST /api/incidents/<int:pk>/investigate/`
Runs an ephemeral, synchronous AI-assisted investigation against the stored incident using Gemini (`gemini-3.8-flash` by default). Does **not** persist results, modify the incident, or read client-supplied request bodies.

- **Authentication / Method:** Requires `IsAuthenticated` (`403` when anonymous). Only `POST` is allowed (`GET`/`PUT`/`PATCH`/`DELETE` return `405`).
- **Success response (`200 OK`):** Separates database-sourced `observed_evidence` from unverified AI hypotheses (`analysis`, `"verified": false`). `request_id` is returned locally as a UUID string or `null` and is **not** sent to Gemini.
```json
{
  "incident_id": 1,
  "request_id": "550e8400-e29b-41d4-a716-446655440000",
  "source": "gemini_ai",
  "model": "gemini-3.8-flash",
  "verified": false,
  "observed_evidence": {
    "method": "GET",
    "route": "api/test-failure/",
    "exception_type": "RuntimeError",
    "exception_message": "Controlled test failure.",
    "stack_trace": ["sample_api/views.py:32 in test_failure"]
  },
  "analysis": {
    "summary": "Unverified hypothesis summarizing the observed error.",
    "possible_causes": [
      {
        "cause": "Short hypothesis title",
        "reasoning": "Why the observed evidence may point to this hypothesis.",
        "supporting_evidence": [
          {
            "field": "exception_type",
            "observation": "Observed RuntimeError."
          }
        ],
        "confidence": "medium"
      }
    ],
    "investigation_steps": ["Check sample_api/views.py around line 32."],
    "limitations": ["Request body, headers, and source code lines were not captured."]
  }
}
```
- **Error responses (returned directly as DRF `Response` objects so expected external failures are not captured as new `Incident` rows):**
  - `403 Forbidden`: unauthenticated request.
  - `404 Not Found`: nonexistent incident `<pk>`.
  - `405 Method Not Allowed`: unsupported HTTP method.
  - `503 Service Unavailable`: `{"detail": "AI investigation is not configured."}`
  - `429 Too Many Requests`: `{"detail": "AI investigation rate limit exceeded. Try again later."}`
  - `504 Gateway Timeout`: `{"detail": "AI investigation timed out. Try again later."}`
  - `502 Bad Gateway`: `{"detail": "AI investigation returned an invalid response."}` or `{"detail": "AI investigation service request failed."}`
- **Operational notes:** Calls are synchronous (up to the adapter's `20s` timeout), results are ephemeral (no caching or DB storage), and endpoint-specific throttling/rate limiting has not yet been configured. All AI output is an unverified suggestion, not a confirmed root cause.
- **Frontend integration:** `frontend/src/api.js` calls this endpoint with no request body using the existing in-memory Basic Auth header and surfaces safe backend `detail` strings on non-`401`/`403` errors.

## Planned Conventions (Future Incident Endpoints)

- **Base path (planned):** `/api/v1/`
- **Format:** JSON (`application/json`)
- **Authentication:** To be decided for MVP (initially local developer usage)
- **Pagination:** Simple offset/limit or page-number pagination for list endpoints
- **Error shape:** Standard DRF JSON error responses

## Planned MVP Endpoint Groups

| Method | Planned Endpoint | Status | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/v1/failures/` | Planned | List captured failed API requests (with basic filtering by status code, method, or path) |
| `GET` | `/api/v1/failures/{id}/` | Planned | Retrieve details of a single captured failure (sanitized request, response, traceback) |
| `DELETE` | `/api/v1/failures/{id}/` | Planned | Remove a captured failure record |
| `POST` | `/api/v1/failures/{id}/investigate/` | Planned | Trigger optional AI-assisted investigation (Gemini) and return suggested cause/next steps |
| `POST` | `/api/v1/failures/{id}/generate-test/` | Planned | Generate a draft `pytest` regression test from the captured failure |

## Notes

- Detailed request/response schemas and status codes will be added here as each endpoint is designed and implemented.
- When Gemini is unavailable or disabled (e.g., no API key or free-tier quota exceeded), the investigation endpoint should return a clear, graceful error/status instead of crashing.
