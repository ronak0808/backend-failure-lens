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

### ED-017: AI Incident Investigation Contracts & Gemini Adapter (Milestone 13)
- **Status:** Accepted (Stages 1–2 implemented; API/UI planned)
- **Context:** Sending incident data to an external LLM introduces secret-leakage, host-path-leakage, prompt-injection, and hallucinated-evidence risks.
- **Decision:** Use `gemini-3.8-flash` (configured via `GEMINI_MODEL`, pinned with `google-genai==3.12.0` and `python-dotenv==1.2.4`) behind an independent adapter that is intended for future integration through the planned Stage 3 endpoint `POST /api/incidents/<int:pk>/investigate/` with ephemeral, unpersisted results (no migrations). Keep `incidents/test_generator.py` unchanged. In Stage 1 (`incidents/investigation.py`), send only 5 allowlisted, re-sanitized, size-limited fields with normalized stack-trace paths (dropping `id`, `request_id`, `occurred_at`). Require structured JSON output with exact keys, bounded sizes, lowercase `confidence` enum, and traceable `supporting_evidence` items (`{field, observation}`) referencing only allowlisted fields (and non-empty fields when `evidence` is passed). In Stage 2 (`incidents/gemini_client.py`), the Gemini adapter is independently implemented: it reads settings at call time, validates the structure and limits of the Stage 1 evidence format (it cannot independently prove that the supplied dictionary was produced by `build_investigation_evidence()`, so the future Stage 3 API endpoint must call the evidence builder before passing evidence to the adapter), escapes `<`/`>` as `\u003c`/`\u003e` inside `<untrusted_incident_evidence>`, configures `timeout=20_000` ms, `attempts=1` (avoiding the SDK's 5-attempt default backoff), `temperature=0.2`, `max_output_tokens=1_500`, and `response_json_schema`. Raise typed exceptions with fixed safe messages (`from None`). On `GeminiUpstreamError` paths only, log a minimal `WARNING` containing strictly the exception class name (and integer HTTP status code, or `None`, for `APIError`)—never API keys, headers, prompts, evidence, raw responses, or exception messages. Catch only SDK/timeout/transport errors (using `httpx2`, the actual transport in `google-genai==3.12.0`, plus `TimeoutError` and `requests.exceptions`) so programming errors are not misclassified. Treat prompt-injection instructions strictly as defense-in-depth—not a guarantee—paired with strict validation, no code execution, and plain-text frontend rendering.
- **Trade-off:** Strict schema rejection and omitting `id`/`request_id`/full paths reduces hallucinated or leaked details, at the cost of rejecting slightly verbose model outputs and offering less context than full source/request capture. Single-attempt requests fail faster and protect free-tier quota, but do not automatically retry transient upstream errors.

### ED-018: Project Identity & Hashed API Key Format (Milestone 16 Stage 1)
- **Status:** Accepted (Implemented; ingestion endpoint planned for Stage 2)
- **Context:** BFL needs to associate future externally ingested incidents with distinct Django applications without introducing SaaS workspaces, user memberships, shared databases, or plaintext secret storage.
- **Decision:** Add a minimal `Project` model (`name`, unique `slug`, unique indexed `key_prefix`, SHA-256 `key_hash`, `is_active`, `created_at`) and a nullable `Incident.project` `ForeignKey` (`on_delete=models.SET_NULL`, `related_name='incidents'`) so legacy and local captures stay valid with `project=None`. Use high-entropy keys formatted as `bfl_pk_<8-hex-prefix>_<43-char-urlsafe-secret>`, store only `key_prefix` and SHA-256 `key_hash`, verify using `hmac.compare_digest()`, reject inactive projects and malformed keys, read keys strictly from the `X-BFL-API-Key` header (never query parameters), avoid all logging in key helpers, and provision keys via `create_project_key` (one-time stdout display). Extract pure `sanitize_message_text()` in `incidents/services.py` for future ingestion reuse and exclude `)` from unquoted key/value redaction so parenthesized values keep their closing punctuation.
- **Trade-off:** Fast SHA-256 hashing is appropriate for 256-bit random tokens (unlike low-entropy human passwords), keeping verification cheap without extra dependencies. Showing the plaintext key only once means lost keys must be rotated/replaced later (rotation CLI is out of scope for Stage 1).

### ED-019: Isolated External Ingestion API, Bounded Reads & Strict Schema (Milestone 16 Stage 2)
- **Status:** Accepted (Implemented; Python SDK & benchmark wiring planned)
- **Context:** External Django applications must report failures to BFL without reusing dashboard credentials, trusting client payloads, buffering unbounded bodies before parsing, or risking cross-project spoofing.
- **Decision:** Expose `POST /api/ingest/incidents/` via `IncidentIngestView` with `authentication_classes = [ProjectAPIKeyAuthentication]`, `permission_classes = [HasAuthenticatedProject]`, and `parser_classes = []`. Put the verified `Project` on `request.auth` (leaving `request.user` as `AnonymousUser`) so project keys and dashboard auth are mutually exclusive. Check `Content-Length`, cached `_body`, and read at most `65,537` bytes in chunks (`_read_bounded_body()`) before calling `json.loads()` (`object_pairs_hook=_reject_duplicate_json_keys` rejecting duplicates recursively, and `parse_constant` rejecting `NaN`/`Infinity`). Enforce strict allowlists at both top level and frame level (`<= 50` frames, formatted length `<= 10,000` chars) with safe non-echoing errors, re-sanitize `route`, `exception_message`, and stack-frame `filename`/`function` fields (keeping `lineno` numeric) server-side via `sanitize_message_text()`, always derive `Incident.project` from `request.auth`, record receipt time in `occurred_at`, and never invoke Gemini.
- **Trade-off:** Rejecting unknown keys and accepting only structured `{filename, lineno, function}` frames limits what external clients can send initially (no request bodies, headers, query params, or locals), and Django's `WSGIRequest` truncates streams at a spoofed small `Content-Length` (causing `400` malformed JSON rather than `413`). Endpoint-specific rate limiting/throttling remains a follow-up before public exposure.

### ED-020: Dashboard Project Visibility & Dynamic Filtering (Milestone 16 Stage 3)
- **Status:** Accepted (Implemented)
- **Context:** Dashboard users need to distinguish external project incidents from local BFL captures and filter by project without exposing API key metadata, hardcoding project names, or adding a project-management UI.
- **Decision:** Add a read-only `ProjectSummarySerializer` exposing strictly `name` and `slug`, attach it as nullable `project` on `IncidentSerializer` (inherited by `IncidentDetailSerializer`), use `select_related('project')` on list/detail views, and extend `GET /api/incidents/` with optional `?project=<slug>` (exact slug match, empty result for unknown slugs) and reserved `?project=none` (`project__isnull=True` for local-only incidents). Expose authenticated read-only `GET /api/incidents/projects/` so `IncidentFilters.jsx` loads available projects dynamically alongside `All Projects` and `Local Incidents`, reloading immediately on change while preserving other active filters and pagination.
- **Trade-off:** Reserving `none` for local-only filtering avoids adding a second query parameter (`is_local`). `RESERVED_PROJECT_SLUGS = frozenset({'none'})` is enforced case-insensitively in both `Project.clean()` and `create_project_key`. Keeping `GET /api/incidents/projects/` unpaginated is simple for MVP-scale project counts.
