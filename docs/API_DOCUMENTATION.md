# API Documentation

> **Status:** The **Sample API** endpoints under `/api/` are **implemented** (temporary SQLite, no authentication/permissions yet). The **Incident-Management API** endpoints under `/api/v1/` are **planned** and may change before implementation.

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

## Planned Conventions (Incident-Management API)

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
