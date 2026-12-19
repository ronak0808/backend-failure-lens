# Learning Log

A short, ongoing journal of what we learn while building **Backend Failure Lens**.

## How to Use This Log

Add a brief entry whenever you finish a milestone, debug a tricky issue, or learn a new concept:

- **Date:** `YYYY-MM-DD`
- **Topic:** What you worked on
- **What Happened / Key Takeaway:** Short plain-language summary
- **Next Step:** What to try or read next

---

## Entries

### 2026-12-19 — Project Initialization & Docs-First Setup
- **Topic:** Workspace inspection and MVP documentation structure
- **Key Takeaway:** Starting with concise documentation (`README.md` + `docs/`) clarifies what is *planned* versus *implemented* and keeps the project scoped as an MVP before installing packages or writing code. Checked the existing workspace: Git is initialized on `main` with no commits yet, and `.venv` already uses Python 3.13.7.
- **Note to Remember:** Add a `.gitignore` (e.g., for `.venv/`, `__pycache__/`, `.env`, `node_modules/`) before making the first Git commit so local environment files are not tracked.
- **Next Step:** Finalize the MVP data model and folder layout before installing initial backend dependencies.

### 2026-12-19 — Sample Organisation & Vendor API Milestone
- **Topic:** Django models, DRF serializers, generic views, migrations, and `pytest` API tests
- **What We Implemented:**
  - Built `Organisation` and `Vendor` models in `sample_api` linked by a `ForeignKey` (`related_name='vendors'`, `on_delete=models.CASCADE`), running on temporary SQLite storage.
  - Added `OrganisationSerializer` and `VendorSerializer` (`ModelSerializer`), `ListCreateAPIView` views, and URL routes for `GET`/`POST /api/organisations/` and `GET`/`POST /api/vendors/` (alongside `GET /api/health/`).
  - Generated and applied `sample_api/migrations/0001_initial.py`.
- **Why This Domain Exists:** `Organisation` and `Vendor` provide a small, realistic multi-model API inside the single-project MVP so later failure-capture, investigation, and draft regression-test milestones have real relational endpoints to observe.
- **What We Learned:** `ModelSerializer` handles validation and creation (`serializer.save()`) cleanly with `read_only_fields` protecting generated values (`id`, `created_at`); `ListCreateAPIView` keeps list/create endpoints concise; and `select_related('organisation')` prepares vendor queries cleanly for relational reads.
- **Verification:** Django system check passed (`0` issues), `sample_api` `0001_initial` migration is applied, and all `13` `pytest` tests passed (covering health, listing, creation, validation errors, `ForeignKey` lookup, and cascade delete).
- **Limitations:** Authentication and permissions are not implemented yet, and PostgreSQL persistence, failure capture, AI investigation, and React UI are still planned.
- **Next Step:** Design the `incidents` model and prepare PostgreSQL persistence and failure-capture design before implementing capture logic.
