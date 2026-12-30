# Backend Failure Lens

**Backend Failure Lens (BFL)** is a Django developer tool that captures backend API failures, stores sanitized debugging evidence, supports optional AI-assisted investigation, and helps developers generate and verify local `pytest` regression tests.

## Architecture

BFL is split across three focused components so your source code, fixtures, and test execution stay strictly on your machine:

| Component | Repository / Location | Role |
| --- | --- | --- |
| **BFL SDK (`bfl-sdk`)** | [`ronak0808/bfl-sdk`](https://github.com/ronak0808/bfl-sdk) (`v0.1.0`) | Zero-dependency Python SDK (with optional Django/DRF adapters) that captures unhandled exceptions, handled DRF `5xx` errors, and explicit `capture_django_exception()` calls and sends sanitized incident payloads via `X-BFL-API-Key`. |
| **BFL Server & Dashboard** | This repository (`incidents/`, `frontend/`) | Django/DRF backend and React UI for project-scoped incident ingestion, incident listing/filtering, optional ephemeral Gemini AI investigation, conservative regression-test drafts, and append-only verification receipt history. |
| **BFL Local (`bfl-local`)** | [`ronak0808/bfl-local`](https://github.com/ronak0808/bfl-local) ([`v0.1.2` release](https://github.com/ronak0808/bfl-local/releases/tag/v0.1.2)) | Local Django static analyzer, interactive CLI wizard, declarative JSON recipe store, deterministic AST-validated `pytest` generator, and structured JUnit XML verifier. |

## How the Workflow Works

1. **Failure occurs** in a Django or DRF application.
2. **Capture (`bfl-sdk`):** extracts allowlisted metadata (HTTP method, route template, request ID, redacted exception message, and normalized stack frames — never request bodies, headers, cookies, query strings, locals, or source lines) and posts it to `POST /api/ingest/incidents/`.
3. **Investigate (BFL Dashboard):** inspect the stored incident in `/app`, optionally run ephemeral Gemini investigation (`POST /api/incidents/<id>/investigate/`), and optionally view a conservative draft (`GET /api/incidents/<id>/regression-test/`).
4. **Generate (`bfl-local`):** run the CLI locally to analyze the app, approve a declarative recipe (interactively with `bfl-local wizard` or via `bfl-local approve`), and emit deterministic `reproduce` and `regression` `pytest` files.
5. **Verify (`bfl-local` → BFL):** execute the three phases locally and submit compact verification receipts (`contract_id`, `test_sha256`, `phase`, `result`, `failure_category`, redacted summary) to `POST /api/project/incidents/<id>/verifications/`:
   - `reproduction` — confirms the original bug actually reproduces.
   - `fixed` — confirms the regression test passes on the patched code.
   - `reintroduced` — confirms the exact same regression test catches the bug if it returns.

```bash
bfl-local wizard --incident-id 15 --test-db sqlite
bfl-local verify --incident-id 15 --phase fixed --test-db sqlite
bfl-local verify --incident-id 15 --phase reintroduced --test-db sqlite
```

## Project Links

- **BFL SDK:** https://github.com/ronak0808/bfl-sdk (`v0.1.0`)
- **BFL Local:** https://github.com/ronak0808/bfl-local
- **BFL Local v0.1.2 Release:** https://github.com/ronak0808/bfl-local/releases/tag/v0.1.2

*(Neither package is published on PyPI yet; install release wheels from GitHub Releases or from local checkouts.)*

## Documentation & Public Demo

When the frontend is running, the React app serves both the public showcase and the authenticated dashboard:

- **Landing Page:** `/`
- **Interactive BUG-01 Product Demo:** `/demo` (pre-recorded 5-step walkthrough using static benchmark data)
- **How It Works:** `/how-it-works`
- **Documentation:** `/docs` (setup, architecture, SDK & `bfl-local` reference, benchmark cases/results, engineering decisions, and limitations)
- **Dashboard:** `/app`

Repository design and engineering docs:

- [Project Context](docs/PROJECT_CONTEXT.md)
- [Architecture](docs/ARCHITECTURE.md)
- [API Documentation](docs/API_DOCUMENTATION.md)
- [Testing Strategy](docs/TESTING_STRATEGY.md)
- [Engineering Decisions](docs/ENGINEERING_DECISIONS.md)
- [Fundamentals](docs/FUNDAMENTALS.md)
- [Learning Log](docs/LEARNING_LOG.md)

## Local Development Setup

### Tech stack

- **Python:** 3.13 (Django 6.1, DRF 3.18, `pytest`)
- **Database:** SQLite for local development (`db.sqlite3`)
- **Frontend:** React 19 + Vite (proxies `/api` to `http://127.0.0.1:8000`)
- **AI Investigation (Optional):** Google Gemini (`GEMINI_API_KEY`, `GEMINI_MODEL` in `.env`)

### Run locally

1. Start the Django backend from the repository root:
   ```zsh
   .venv/bin/python manage.py runserver
   ```
2. Create a Django user for `/app` (HTTP Basic Auth) and a project API key for SDK ingestion:
   ```zsh
   .venv/bin/python manage.py createsuperuser
   .venv/bin/python manage.py create_project_key --name "My App" --slug my-app
   ```
3. In a second terminal, start the React frontend:
   ```zsh
   cd frontend
   npm install
   npm run dev
   ```

Credentials entered in `/app` are kept in React memory only and cleared on logout or page refresh.

### Run tests & build

```zsh
# Backend suite
.venv/bin/python -m pytest

# Frontend tests & production build
cd frontend
npm test
npm run build
```

## Current Limitations

- **Local CLI execution only:** `bfl-local` runs on the developer's machine through its CLI (`wizard`, `analyze`, `draft`, `approve`, `generate`, `verify`). There is no cloud-based test execution.
- **Dashboard test button generates a draft only:** the regression-test action in `/app` returns a conservative draft from `GET /api/incidents/<id>/regression-test/`; it does not execute `pytest` or trigger the local verification workflow.
- **No self-service onboarding yet:** user sign-up, password reset, project creation/API-key rotation UI, and per-user multi-tenant workspaces are not implemented. Accounts and project keys are currently created via Django management commands, and any authenticated dashboard user can view all projects and incidents.
- **Not on PyPI:** `bfl-sdk` and `bfl-local` are distributed via GitHub Releases (not PyPI).
- **Development server defaults:** `config/settings.py` is configured for local SQLite development (`DEBUG = True`, empty `ALLOWED_HOSTS`); production deployment configuration is not yet wired in.
