# Engineering Decisions

This document records key technical decisions for **Backend Failure Lens**, why they were made, and their trade-offs.

> **Status:** Initial decisions recorded before implementation begins. Decisions may be revised as the MVP evolves.

## Decision Log

### ED-001: Docs-First Setup Before Application Code
- **Status:** Accepted (Implemented)
- **Context:** Starting a new project with a clear MVP scope and learning focus.
- **Decision:** Create the `docs/` structure and minimal `README.md` before installing packages or writing code.
- **Trade-off:** Adds a small upfront step, but prevents scope creep and keeps design notes organized from day one.

### ED-002: MVP Focus Instead of a Full Observability Platform
- **Status:** Accepted
- **Context:** Building distributed tracing, alerting, and high-throughput telemetry would overwhelm the project scope.
- **Decision:** Focus strictly on capturing failed Django API requests, inspecting them, optional AI-assisted investigation, and drafting `pytest` regression tests.
- **Trade-off:** Won't replace production APM tools like Sentry or OpenTelemetry, but keeps the tool focused, understandable, and finishable.

### ED-003: Python 3.13
- **Status:** Accepted (`.venv` already uses Python 3.13.7)
- **Context:** Need a modern, actively supported Python version.
- **Decision:** Standardize on Python 3.13 for development.
- **Trade-off:** A few niche third-party libraries occasionally lag on the newest Python release, so package compatibility should be checked when installing dependencies.

### ED-004: Django + Django REST Framework (DRF)
- **Status:** Planned
- **Context:** The tool targets Django developers and needs a clean JSON API for inspecting failures.
- **Decision:** Use Django for core backend functionality and failure capture, with DRF for the REST API.
- **Trade-off:** Slightly heavier than micro-frameworks like FastAPI, but directly matches the target ecosystem and provides built-in ORM, migrations, and middleware support.

### ED-005: PostgreSQL as the Database
- **Status:** Planned
- **Context:** Failure records contain structured fields (method, status code, timestamp) alongside semi-structured payloads (headers, JSON bodies).
- **Decision:** Plan to use PostgreSQL for persistence (including JSON fields where appropriate), using a local PostgreSQL setup without adding Docker at this stage.
- **Trade-off:** Requires running a local PostgreSQL instance compared to SQLite, which keeps the stack realistic while avoiding extra container infrastructure during the MVP.

### ED-006: `pytest` for Testing and Generated Regression Tests
- **Status:** Planned
- **Context:** Need a widely used, readable testing framework for both our own suite and generated regression tests.
- **Decision:** Use `pytest` for project tests and target `pytest` syntax for generated regression tests.
- **Trade-off:** Adds a dependency alongside Django's built-in `unittest` runner, but fixtures and plain `assert` statements make regression tests concise and beginner-friendly.

### ED-007: React for the Developer UI
- **Status:** Planned
- **Context:** Developers need a quick visual way to browse failures, inspect tracebacks, and copy generated tests.
- **Decision:** Plan a minimal React frontend communicating with the DRF API.
- **Trade-off:** Introduces a separate JavaScript toolchain, so UI scope should stay small during the MVP.

### ED-008: Optional Gemini AI Integration Behind an Adapter
- **Status:** Planned
- **Context:** AI can speed up failure investigation, but free-tier availability, rate limits, privacy risks, and unverified outputs are real constraints.
- **Decision:** Treat Gemini as an optional, pluggable adapter rather than a hard dependency. Send only sanitized, size-limited evidence, and label all AI output as an unverified suggestion.
- **Trade-off:** Requires a small adapter boundary and fallback handling, which reduces vendor lock-in, protects sensitive data, and keeps tests deterministic.

### ED-009: Single Django Project MVP with Modular Capture Boundary
- **Status:** Planned
- **Context:** A portfolio-scale MVP benefits from simple local setup without distributed-system overhead.
- **Decision:** Use one Django project containing the sample API, modular failure-capture component, incident-management DRF API, and React dashboard. Keep the capture component decoupled so it could later become a reusable Django package. Do not add a separate monitoring service, microservices, distributed tracing, Celery, Redis, Docker, or LangGraph at this stage.
- **Trade-off:** Sharing one project couples deployment for the demo, but drastically reduces complexity while preserving clean internal boundaries.

### ED-010: Split Middleware vs DRF Exception Handler & Exclude Default 4xx Capture
- **Status:** Planned
- **Context:** Not all HTTP error responses represent bugs, and DRF catches many exceptions before Django middleware sees them.
- **Decision:** Give Django middleware and the DRF exception handler separate capture responsibilities, distinguish HTTP error responses from unhandled exceptions, and capture only unhandled exceptions and explicitly configured server-side failures (never all `4xx` responses by default).
- **Trade-off:** Slightly more careful coordination to avoid duplicate or missed records, but far lower noise and clearer incident categorization.

### ED-011: Allowlist Headers, Recursive Redaction, Safe Defaults, and Size Limits
- **Status:** Planned
- **Context:** Captured requests and exceptions can inadvertently contain credentials, personal data, or large binary uploads.
- **Decision:** Prefer an allowlist for captured headers, recursively redact sensitive keys in structured request data, apply safe defaults to cookies, query params, response bodies, exception messages, and tracebacks, never capture uploaded file contents, and enforce configurable payload size limits.
- **Trade-off:** Some potentially useful debugging fields may be omitted unless explicitly allowlisted, which is acceptable to reduce secret-leakage risk.

### ED-012: Synchronous Best-Effort, Fail-Safe Capture
- **Status:** Planned
- **Context:** Writing failure records synchronously to PostgreSQL adds latency, and adding queues/workers (like Celery/Redis) is out of scope for the MVP.
- **Decision:** Use synchronous best-effort capture for the initial MVP without promising zero latency impact or non-blocking behavior. Wrap capture logic so errors inside it fail safely and never replace the original API response. Revisit asynchronous processing later if needed.
- **Trade-off:** Slight synchronous overhead during captured failures, in exchange for simpler architecture with no background-worker infrastructure.

### ED-013: Draft-Only Regression Tests with Manual Execution
- **Status:** Accepted (Planned)
- **Context:** A single captured HTTP request rarely captures every prerequisite (auth, fixtures, DB state, business expectations), and executing generated code automatically is unsafe.
- **Decision:** Treat generated `pytest` tests strictly as drafts that document assumptions about authentication, fixtures, database state, and expected behavior. Never auto-execute generated tests from the dashboard; developers review and run them in a controlled test environment.
- **Trade-off:** Requires manual developer review before running a test, but avoids unsafe code execution and misleading "auto-passing" reproductions.

### ED-014: Minimal Initial Capture Scope & Excluded Sensitive Data (Milestone 2)
- **Status:** Accepted (Superseded in part by ED-015)
- **Context:** Before implementing allowlists, recursive redaction, and size limits, capturing full request/exception details would risk storing secrets or noisy data.
- **Decision:** In Milestone 2, persist only `id`, `occurred_at`, `method`, resolved Django `route` template (never raw URL or query parameters), and `exception_type` for unhandled Django exceptions via `process_exception()`. Exclude exception messages, tracebacks, request bodies, query parameters, and headers for now. Defer DRF-handled exceptions to a later milestone.
- **Trade-off:** Early incident rows contain limited debugging context, but zero secrets are exposed while the fail-safe capture pipeline is verified end to end.

### ED-015: Safe Debugging Evidence — Redacted Messages & Frame-Only Stack Traces (Milestone 5)
- **Status:** Accepted (Implemented, hardened in audit)
- **Context:** The 5-field `Incident` record proved capture safely, but developers need exception messages and stack locations to diagnose failures without leaking secrets or bloating list payloads.
- **Decision:** Add `exception_message` (redacted before truncation to `2000` chars) and `stack_trace` (formatted via `traceback.extract_tb()` as `filename:lineno in function`, capped at `10000` chars, no source lines or local variables) to `Incident` with `blank=True, default=''`. Redact URL userinfo credentials, bearer tokens, escaped-quote values, and sensitive key/value patterns (including suffix-bearing names like `SECRET_KEY`, `AWS_SECRET_ACCESS_KEY`, `private_key`, `api_key_value`, `cookie`, and `set-cookie`) while preserving `[REDACTED]` markers cleanly. Log capture failures with `logger.error(..., type(capture_error).__name__)` instead of `logger.exception()` so Python exception chaining does not emit raw unredacted exception messages to logs. Guard `str(exception)` and `traceback.extract_tb()`. Keep `GET /api/incidents/` compact (5 fields) and expose the 2 new fields only on `GET /api/incidents/<int:pk>/`. Continue excluding request bodies, headers, cookies, and query parameters.
- **Trade-off:** Regex redaction catches common credential formats, but cannot guarantee catching arbitrary unstructured secrets, unclosed quotes containing spaces, or unlabelled credentials inside free-form text. Omitting source lines and locals trades some debugging convenience for stronger privacy. Logging only the capture error class name keeps logs safe while giving slightly less detail about the capture failure itself.

### ED-016: Server-Generated Request ID & Incident Correlation (Milestone 7)
- **Status:** Accepted (Implemented)
- **Context:** Developers need a reliable way to correlate an API response (especially a `500`) with its stored `Incident` record without storing raw request headers.
- **Decision:** Add `RequestIDMiddleware` as the first entry in `MIDDLEWARE` to always generate a fresh UUID v4, store it as `request.request_id`, and echo it in the `X-Request-ID` response header (ignoring client-supplied values). Persist it on `Incident.request_id` (`UUIDField(null=True, blank=True, editable=False)`), falling back to `None` when absent or invalid. Keep `GET /api/incidents/` compact (unchanged 5 fields) and expose `request_id` only on `GET /api/incidents/<int:pk>/`.
- **Trade-off:** Ignoring client-supplied `X-Request-ID` prevents spoofing/injection and guarantees unique server IDs, though it does not propagate upstream distributed trace IDs (which are out of scope for the MVP).
