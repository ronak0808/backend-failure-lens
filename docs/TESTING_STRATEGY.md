# Testing Strategy

> **Status:** No test suite or test runner configuration is implemented yet. `pytest` is not yet installed.

## Goals

Keep the MVP reliable and easy to change without slowing down development. Tests should prove that:

1. Failed API requests are captured with accurate, **redacted** context.
2. Errors inside the capture layer never break the original API response.
3. The DRF API and optional Gemini integration behave predictably—including when Gemini is unavailable.
4. Generated `pytest` regression test drafts are syntactically valid and faithful to the captured request.

## Planned Testing Layers

| Layer | Status | Tooling (Planned) | What to Test |
| --- | --- | --- | --- |
| Unit tests | Planned | `pytest` | Payload redaction, error formatting, test-template generation |
| Django / DRF integration tests | Planned | `pytest` + `pytest-django` | Middleware/exception capture, DB persistence, API endpoints |
| AI adapter tests | Planned | `pytest` + mocks | Prompt building, response parsing, graceful fallback when Gemini fails or hits quota |
| Generated regression test checks | Planned | Python AST / `pytest` | Confirm generated test code parses cleanly and reflects the captured method, path, and payload |
| Frontend tests | Planned | React testing tool (TBD) | Core failure list/detail rendering and empty/error states |

## Planned Guidelines

- **Never call live Gemini APIs in normal automated tests.** Mock the AI adapter so tests stay fast, free, and deterministic.
- **Test privacy/redaction early.** Verify that sensitive headers (e.g., `Authorization`, `Cookie`) and password/token fields are masked.
- **Start small:** Write focused tests alongside each MVP feature rather than chasing an arbitrary coverage percentage.
- **Reproducibility:** Use isolated test databases (never developer or production data).
