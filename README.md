# Tracker

[![Tests](https://github.com/egor-bondarev/Tracker/actions/workflows/run_tests.yml/badge.svg?branch=main)](https://github.com/egor-bondarev/Tracker/actions/workflows/run_tests.yml)
[![Compose deployment checks](https://github.com/egor-bondarev/Tracker/actions/workflows/deployment.yml/badge.svg?branch=main)](https://github.com/egor-bondarev/Tracker/actions/workflows/deployment.yml)
[![Publish release images](https://github.com/egor-bondarev/Tracker/actions/workflows/release.yml/badge.svg?branch=main)](https://github.com/egor-bondarev/Tracker/actions/workflows/release.yml)

A self-hosted time tracker: a small offline-first desktop timer for Windows and macOS,
and a web app that shows where the time went. The backend is two FastAPI services and
PostgreSQL in Docker Compose.

[Test report](https://egor-bondarev.github.io/Tracker/) ·
[API reference](docs/api.md) ·
[Deployment](docs/deployment.md) ·
[Desktop app](desktop/README.md)

![Web analytics: totals for the period, time by category and the task list](docs/images/analytics.webp)

<p align="center">
  <img src="docs/images/timer.png" width="285" alt="Desktop timer with a running task, its category and the stop button">
</p>

The interface is in Russian (the default) and English: use the EN/RU switch in the web
header or *Язык* in the desktop settings.

## Features

- **Desktop timer.** Start and stop a task with a description and a category. Forgot to
  start? Record the task from the moment the previous one finished.
- **Works offline.** Tasks are saved on the computer first and sent when the server is
  reachable.
- **Web analytics.** Totals and time by category for any period, with filters and search
  in task descriptions.
- **Categories.** Rename, archive or delete them; tasks of a deleted category can move to
  another one.
- **Several users.** Each person has a token and sees only their own data.

## Architecture

```mermaid
flowchart LR
    desktop["Desktop timer<br/>Tauri, React"] -->|"/api"| nginx
    browser["Browser"] --> nginx
    nginx["Nginx<br/>React web app"] -->|"/api (REST)"| record["Record service<br/>FastAPI"]
    nginx -->|"/graphql"| analytics["Analytics service<br/>FastAPI, Graphene"]
    record --> db[("PostgreSQL 17")]
    analytics --> db
```

The record service handles all writes; the analytics service only reads. Both use the
models in [`tracker_db`](tracker_db), where Alembic migrations also live.

| Part | Stack |
|------|-------|
| Backend | Python 3.11, FastAPI, SQLAlchemy, Pydantic, Graphene, Alembic |
| Web | React, TypeScript, Vite, Nginx |
| Desktop | Tauri 2, React, TypeScript |
| Tests and delivery | pytest, Vitest, Allure, Bruno, Docker Compose, GitHub Actions, GHCR |

## Engineering decisions

- **Retries never create duplicates.** The desktop app gives each task a UUID and sends
  its full state with `PUT /tasks/by-client-id/{uuid}`. If a response is lost, sending
  the task again updates the same record.
- **A failed sync does not lose the queue.** The client stops at the first connection
  failure and keeps the order. A refused token leaves the tasks waiting; a task the
  server rejects is flagged and does not block the others
  ([`sync.ts`](desktop/src/lib/sync.ts)).
- **Tokens are not stored on the server.** The database keeps only a SHA-256 hash of a
  random token, which is shown once. The desktop app keeps its token in a plain-text
  settings file.
- **Database setup is repeatable.** A one-shot container creates the role and database,
  applies migrations and exits. The APIs start only after it succeeds.
- **Releases are pinned.** A push to `main` publishes images only after the checks pass,
  with a manifest that ties the commit to immutable image digests.

## Quick start

You need Docker with the Compose plugin, and Make.

```bash
git clone https://github.com/egor-bondarev/Tracker.git
cd Tracker
cp .env.example .env
chmod 600 .env
```

Set two different, nonempty passwords in `.env`: `DATABASE_ADMIN_PASSWORD` and
`DATABASE_PASSWORD`. Then start the stack and fill it with demo data:

```bash
make run_tracker
docker compose exec record_service python -m tracker_db.demo_seed
```

The second command creates a `demo` user with 60 days of tasks and prints a token.
Open http://localhost:8080 and sign in with it.

To track your own time, [create a user](docs/api.md#authentication) and connect the
[desktop app](desktop/README.md). `make stop_tracker` stops the stack and keeps the data.

## Testing

| Level | What it covers | Run locally | In CI |
|-------|----------------|-------------|-------|
| Record service unit | Endpoints, database operations, admin commands | `make record_service_unit_tests` | Yes |
| Component | Both APIs over HTTP on a running stack, including user isolation | `make record_service_component_tests` | Yes |
| Initialization and health | Database setup failures, availability checks | `python -m unittest discover -s tests -v` | Yes |
| Deployment smoke | A clean Compose stack, the web proxy, data surviving a restart | Use a disposable stack: see [the workflow](.github/workflows/deployment.yml) | Yes |
| Desktop | Offline queue, sync, import | `npm test` in `desktop` | Yes |
| Web | Periods, totals, formatting, API client | `npm test` in `web_ui/tracker-client` | Yes |
| API collection | Read and write scenarios with assertions | [Bruno](bruno/README.md) | Not yet |

The record service tests need a running stack and the Python packages:

```bash
pip install pytest allure-pytest -r record_service/src/requirements.txt
make record_service_all_tests
```

Each push publishes an [Allure report](https://egor-bondarev.github.io/Tracker/) with the
history of recent runs. A release requires the record service tests and the deployment
smoke test to pass.

## Development

For frontend work, start the stack and run the Vite dev server:

```bash
cd web_ui/tracker-client
npm ci
npm run dev
```

It listens on port 3000 and proxies `/graphql` and `/api` to http://127.0.0.1:8080; set
`TRACKER_SERVER` for another address.

```
record_service/     REST API for tasks and categories, and its tests
analytic_service/   GraphQL API for analytics
tracker_db/         shared models, migrations and admin commands
web_ui/             web app
desktop/            desktop timer
bruno/              API request collection
dashboard/          homelab status page
deployment/         Windows and WSL host setup
```
