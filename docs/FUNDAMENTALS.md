# Fundamentals

A beginner-friendly reference for the core concepts behind **Backend Failure Lens**. This file focuses on *why* each concept matters to the MVP.

## 1. HTTP Error Responses vs Unhandled Exceptions
- Every API call has a **request** (method like `GET`/`POST`, path, query parameters, headers, optional body) and a **response** (status code, headers, body).
- Status codes tell us the outcome:
  - `2xx`: Success (e.g., `200 OK`, `201 Created`)
  - `4xx`: Client error (e.g., `400 Bad Request`, `401 Unauthorized`, `404 Not Found`) — usually expected behavior, **not** captured by default in this MVP.
  - `5xx`: Server error (e.g., `500 Internal Server Error`).
- **HTTP error response vs unhandled exception:**
  - An **HTTP error response** is an intentional response returned by the app or framework (for example, `400` for invalid input or `404` when a record doesn't exist).
  - An **unhandled exception** is an unexpected Python error (like `ZeroDivisionError` or `KeyError`) that escaped normal view logic without being explicitly handled.
- Our MVP distinguishes the two and focuses on unhandled exceptions and explicitly configured server-side failures.

## 2. Django Middleware vs DRF Exception Handling
- **Django middleware** wraps every HTTP request and response like layers of an onion. It sees the full request lifecycle, can observe outgoing responses (such as configured `5xx` statuses), and catches truly unhandled exceptions that bubble out of views.
- **`process_exception(request, exception)`:** A Django middleware hook called *only* when a view raises an unhandled exception. Returning `None` tells Django not to swallow the error—so Django continues propagating it and still produces the original HTTP `500` response.
- **Fail-safe capture:** Capture middleware must wrap its own persistence logic in `try/except`, log any capture error, and still return `None`. A database bug inside the capture tool must never replace the app's original error.
- **Middleware placement:** Django calls `process_exception()` in reverse `MIDDLEWARE` order, so placing `IncidentCaptureMiddleware` last ensures it observes view exceptions first. Placing `RequestIDMiddleware` **first** ensures every request gets a fresh UUID `request.request_id` before views or exception handlers run, and every response carries `X-Request-ID`.
- **Why ignore client-supplied `X-Request-ID`:** Client headers can be spoofed, malformed, duplicated, or injected. Always generating a server-side UUID v4 keeps incident correlation trustworthy in a single-service MVP.
- **DRF exception handlers** run *inside* DRF API views before an exception becomes an HTTP response. They convert API exceptions (validation, auth, permission, not found) into structured JSON responses.
- Because DRF turns many exceptions into HTTP responses *before* Django middleware's `process_exception()` hook runs, our MVP splits responsibilities: middleware observes unhandled Django exceptions, while our custom DRF `EXCEPTION_HANDLER` captures DRF-handled `5xx` responses and returns `None` unchanged for unhandled exceptions so middleware captures them once without duplication.

## 3. REST APIs with Django REST Framework (DRF)
- DRF builds JSON APIs on top of Django using **serializers** and **views**.
- In this MVP, DRF currently powers `sample_api` (and is planned to power the incident-management API used by the React dashboard).

### `ModelSerializer`, Validation, and `serializer.save()`
- A **`ModelSerializer`** automatically maps fields and validation rules from a Django model (`OrganisationSerializer` and `VendorSerializer` in `sample_api/serializers.py`).
- On `POST`, calling validation checks types, required fields, non-blank strings, email format, and that `Vendor.organisation` points to an existing `Organisation` ID.
- Marking `id` and `created_at` in `read_only_fields` ensures clients cannot override database-generated values.
- Once data is valid, **`serializer.save()`** creates the record via the Django ORM and returns the saved model instance for serialization.

### `ListCreateAPIView`
- **`generics.ListCreateAPIView`** is a DRF generic view that handles two common operations with minimal code:
  - `GET`: queries `queryset`, serializes multiple rows (`many=True`), and returns HTTP `200`.
  - `POST`: validates `request.data` with `serializer_class`, calls `serializer.save()`, and returns HTTP `201` (or HTTP `400` if invalid).
- Example from `sample_api/views.py`:
  ```python
  class VendorListCreateView(generics.ListCreateAPIView):
      queryset = Vendor.objects.select_related('organisation').all()
      serializer_class = VendorSerializer
  ```

### Common HTTP Status Codes in Our API
- **`200 OK`**: Request succeeded (`GET /api/health/`, `GET /api/organisations/`, `GET /api/vendors/`, `GET /api/incidents/`).
- **`201 Created`**: A new record was validated and saved (`POST /api/organisations/`, `POST /api/vendors/`).
- **`400 Bad Request`**: Input failed serializer validation (e.g., blank `name`, invalid `email`, missing or non-existent `organisation`).
- **`403 Forbidden`**: Request lacked required authentication (`GET /api/incidents/` with DRF's default `SessionAuthentication` + `IsAuthenticated`).
- **`404 Not Found`**: Requested resource ID does not exist (e.g., `GET /api/incidents/999999/`).
- **`405 Method Not Allowed`**: HTTP verb is not supported on a read-only view (e.g., `POST`/`DELETE` on `/api/incidents/`).

### Read-Only Views, `IsAuthenticated`, and Pagination
- **`ListAPIView` & `RetrieveAPIView`:** DRF generic views that only expose `GET` (list or single record). Using them enforces read-only endpoints without adding write/delete handlers.
- **`permission_classes = [IsAuthenticated]`:** Blocks anonymous requests from reading incident records while keeping `sample_api` unchanged. Because `config/settings.py` leaves `DEFAULT_AUTHENTICATION_CLASSES` at DRF's default, `SessionAuthentication` and `BasicAuthentication` are active automatically.
- **`PageNumberPagination`:** Splits long list responses into predictable pages (`count`, `next`, `previous`, `results`) so a single request never returns unbounded rows. Our `IncidentPagination` uses `page_size = 20` and `max_page_size = 100`.
- **Compact list vs enriched detail serializers:** List endpoints return lightweight summaries (`IncidentSerializer`: 5 fields) so browsing stays fast and small; detail endpoints return heavier debugging fields (`IncidentDetailSerializer`: adds `request_id`, `exception_message`, and `stack_trace`).
- **ORM query-parameter filtering:** In `IncidentListView.get_queryset()`, optional query parameters translate into parameterized Django ORM lookups (`request_id=`, `exception_type=`, `method__iexact=`, `occurred_at__gte=`, `occurred_at__lte=`)—no raw SQL. Validating UUIDs and ISO 8601 datetimes up front returns `400 Bad Request` cleanly instead of triggering `500` errors on malformed input.

## 4. Django Models, ORM, and Relationships
- A **Django model** is a Python class that represents a database table. The **ORM** (Object-Relational Mapper) lets you query and save rows in Python (e.g., `Organisation.objects.create(name='Acme Corp')`) instead of writing raw SQL.
- Schema changes are tracked and applied through **migrations** (such as `sample_api/migrations/0001_initial.py`).
- **Temporary vs planned DB:** Development currently uses **SQLite** (`db.sqlite3`). **PostgreSQL** remains the planned target database for the incident-persistence milestone (where `JSONB` will help store allowlisted headers and redacted payloads).

### `ForeignKey`, `related_name`, and `on_delete=models.CASCADE`
```python
class Vendor(models.Model):
    organisation = models.ForeignKey(
        Organisation,
        on_delete=models.CASCADE,
        related_name='vendors',
    )
```
- **`ForeignKey` (one-to-many):** Links each `Vendor` row to one `Organisation` row, allowing a single organisation to have many vendors.
- **`related_name='vendors'`:** Names the reverse lookup from parent to children—so you can read `organisation.vendors.all()` instead of the default `organisation.vendor_set.all()`.
- **`on_delete=models.CASCADE`:** Defines what happens when a parent row is deleted. Deleting an `Organisation` automatically deletes all `Vendor` rows linked to it.

## 5. Header Allowlisting and Recursive Redaction
- **Blocklisting vs allowlisting:** A *blocklist* tries to guess every dangerous header to remove—easy to miss a custom secret header. A **header allowlist** flips that rule: only explicitly safe headers (like `Content-Type` or `User-Agent`) are kept, and everything else is dropped.
- **Recursive redaction:** JSON request bodies can hide sensitive fields inside nested objects or lists (for example, `user.credentials.password`). Recursive redaction walks through nested dicts and lists so sensitive keys are masked (e.g., `"[REDACTED]"`) at every depth, not just the top level.
- Combined with safe defaults (omitting cookies, restricting query params/tracebacks, never storing uploaded file contents, and applying size limits), this protects secrets before persistence or optional AI calls.
- **Frame-only tracebacks:** `traceback.extract_tb()` gives `filename`, `lineno`, and function `name` for each stack frame without capturing local variables or source-code lines—reducing accidental secret leakage while keeping stack location useful. Redacting messages *before* truncating prevents exposing half of a secret at the length cutoff.

## 6. Synchronous vs Asynchronous Capture
- **Synchronous capture** records the failure *during* the same request cycle before the HTTP response finishes. It is simple and needs no extra infrastructure, which fits our MVP—but it can add modest latency, so it must fail safely and never promise zero overhead.
- **Asynchronous capture** hands the failure data off to a background queue/worker (like Celery/Redis) so the response returns sooner. It scales better for heavy traffic but adds extra services and operational complexity, so it is deferred past the MVP.

## 7. Test Fixtures and Reproducibility (`pytest`)
- A **regression test** checks that a specific bug does not come back after it is fixed.
- A **fixture** in `pytest` provides reusable, known setup state (such as a test client, authenticated user, or seeded database rows) so a test starts from predictable conditions.
- **Why drafts aren't guaranteed reproductions:** A captured HTTP request alone doesn't know what database rows existed, how authentication was set up, or what the correct expected response should be. That's why generated tests are **drafts** with documented assumptions—developers review and run them in a controlled test environment, never automatically from the dashboard.
- **Deterministic, safe draft generation:** `incidents/test_generator.py` builds drafts using only structured `Incident` fields (excluding `exception_message` and `stack_trace`), sanitizes identifiers, escapes untrusted text with `repr()` and control-character stripping to prevent comment/code injection, places `pytest.skip(...)` **first** before `APIClient()` and any request call (so an unreviewed draft cannot trigger side effects or new failing incidents if accidentally executed), and verifies syntax with `ast.parse()`.

## 8. AI-Assisted Debugging Limits
- Models like Gemini can suggest likely root causes and draft explanations quickly, but they can still be wrong or miss context.
- Only sanitized, size-limited evidence may be sent to Gemini, and every AI response must be treated as an **unverified suggestion** for developer review.
- **Prompt injection (untrusted input):** Exception messages and stack traces come from untrusted runtime data and may contain embedded instructions. System prompts are **defense-in-depth, not a guarantee**—pair them with minimal allowlisted inputs, strict output validation, no execution of model output, and plain-text UI rendering.
- **Strict JSON validation:** Never trust raw LLM output to match a schema. Reject invalid JSON, duplicate keys, missing/extra keys, bad types, unknown enum values, and oversized strings or lists before returning results.
- **Observed evidence vs hypotheses:** Keep facts read from Django (`observed_evidence`) separate from AI output (`analysis`), and require each hypothesis's `supporting_evidence` to cite an allowlisted incident field and observation rather than inventing uncaptured data.
