# Backend Failure Lens

**Backend Failure Lens** is a Django developer tool (MVP) for capturing failed API requests, assisting with failure investigation using AI, and helping developers turn failures into reproducible `pytest` regression tests.

> **Current Status:** Documentation scaffold only. No dependencies are installed and no application code has been written yet.

## Planned Tech Stack

- **Python:** 3.13 (workspace `.venv` uses Python 3.13.7)
- **Backend:** Django & Django REST Framework (DRF)
- **Database:** PostgreSQL
- **Testing:** `pytest`
- **Frontend:** React
- **AI Assistance (Optional):** Google Gemini (subject to free-tier availability)

## Scope

This project is an **MVP**, not a complete observability or APM platform.

- **Implemented:** Initial Git repository, virtual environment (`.venv`), and project documentation.
- **Planned:** Failure capture, failure inspection API & UI, optional Gemini-assisted investigation, and `pytest` regression test generation.

## Documentation

- [Project Context](docs/PROJECT_CONTEXT.md) — problem, MVP goals, non-goals, and status
- [Architecture](docs/ARCHITECTURE.md) — planned system design and data flow
- [Engineering Decisions](docs/ENGINEERING_DECISIONS.md) — key technical choices and trade-offs
- [Learning Log](docs/LEARNING_LOG.md) — notes and lessons learned along the way
- [Fundamentals](docs/FUNDAMENTALS.md) — beginner-friendly concepts used in this project
- [API Documentation](docs/API_DOCUMENTATION.md) — planned API endpoints and conventions
- [Testing Strategy](docs/TESTING_STRATEGY.md) — planned testing approach using `pytest`
