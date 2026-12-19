# Project Context

## Overview

**Backend Failure Lens** is a developer-focused tool for Django backends that helps turn failed API requests into actionable investigations and reproducible `pytest` regression tests.

## Problem Statement

When a backend API request fails during development or testing, developers often have to manually piece together:

- What request was sent (method, path, query params, safe headers, body)
- What response and error/traceback occurred
- Why the failure happened
- How to write a repeatable test so the bug stays fixed

Backend Failure Lens aims to streamline that loop inside a focused MVP.

## Implemented vs Planned

| Area | Status | Notes |
| --- | --- | --- |
| Git repository (`main`) | Implemented | Initialized, no commits yet, no remote configured |
| Python 3.13 environment | Implemented | `.venv` present with Python 3.13.7; no project dependencies installed |
| Project documentation | Implemented | Initial `README.md` and `docs/` files |
| Failed request capture (Django) | Planned | Modular capture component observing unhandled exceptions and explicitly configured server-side failures in the sample API (synchronous best-effort) |
| Persistence (PostgreSQL) | Planned | Store sanitized, size-limited failure records |
| Incident-management API (DRF) | Planned | List, inspect, analyze, and draft tests for captured failures |
| Frontend dashboard (React) | Planned | Minimal UI in the single-project MVP to browse and inspect captured failures |
| AI-assisted investigation (Gemini) | Planned | Optional; receives only sanitized, size-limited evidence and returns unverified suggestions |
| `pytest` regression test generation | Planned | Produce draft tests with documented assumptions; never auto-executed |

## MVP Goals

- Run a single Django project (portfolio-scale MVP) containing a sample API, a modular failure-capture component, an incident-management DRF API, and a minimal React dashboard.
- Keep the failure-capture component modular so it could later be extracted into a reusable Django package.
- Capture unhandled exceptions and explicitly configured server-side failures from the sample Django app using synchronous best-effort capture, failing safely without replacing the original API response.
- Persist sanitized, size-limited failure evidence in PostgreSQL (header allowlist, recursive field redaction, safe defaults, no uploaded file contents).
- Offer optional AI-assisted investigation via Gemini using only sanitized, size-limited evidence, clearly treating AI output as unverified suggestions.
- Generate draft `pytest` regression tests with documented assumptions for developer review and manual execution in a controlled test environment.

## Non-Goals (Out of Scope for MVP)

This project is a small portfolio-demonstration **MVP**, **not** a full observability platform. The MVP will **not** include:

- Separate monitoring services or microservices
- Distributed tracing, real-time log streaming, metrics, or alerting
- Extra infrastructure such as Celery, Redis, Docker, or LangGraph at this stage
- Capturing all `4xx` responses by default or storing uploaded file contents
- Production-scale APM, dashboards, or SLA monitoring
- Automatic execution or merging of generated tests or unreviewed AI output
- Multi-tenant enterprise authentication and RBAC

## Planned Tech Stack

- **Language:** Python 3.13
- **Backend:** Django, Django REST Framework (DRF)
- **Database:** PostgreSQL
- **Testing:** `pytest`
- **Frontend:** React
- **AI (optional):** Google Gemini (subject to free-tier limits/availability)
