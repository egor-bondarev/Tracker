# Deployment and operations

Tracker runs as a Docker Compose stack on Ubuntu or WSL2. For a first local start, see
[Quick start](../README.md#quick-start).

`make run_tracker` runs `docker compose up -d --build`. Without Make, or when Docker
requires sudo, run `sudo docker compose up -d --build` directly.

## Startup and migrations

Startup order: PostgreSQL health check → one-shot `db_init` → both APIs.

`db_init` creates a missing role and database, applies the Alembic migrations from
`tracker_db/migrations` and exits with code 0. It can be repeated without dropping
existing tasks, and it does **not** rotate existing passwords. Database connection
attempts are bounded, so a configuration error fails visibly.

```bash
docker compose ps -a
docker compose logs db_init
```

Both services share the models in `tracker_db`, so a schema change needs a migration.
Create one from the repository root with `.env` pointing at a reachable database:

```bash
alembic -c tracker_db/alembic.ini revision --autogenerate -m "describe the change"
```

## Ports and network

| Service | Host port | Setting |
|---------|-----------|---------|
| Web UI, with both APIs proxied | 8080 | |
| Record API | 8000 | `RECORD_SERVICE_PORT` |
| Analytics API | 8001 | `ANALYTIC_SERVICE_PORT` |
| PostgreSQL, loopback only, for local tests | 5454 | `DATABASE_EXTERNAL_PORT` |

Inside Compose, database access is always `tracker_database:5432`.
`RECORD_SERVICE_HOST` and `ANALYTIC_SERVICE_HOST` are client settings, not container
listen addresses.

## Data

PostgreSQL uses the official `postgres:17-bookworm` image and stores data in the named
volume `postgres17_data`. The major version is fixed; patch updates still follow the
tag. `docker compose down` preserves data. Do not use `down -v` for a deployment whose
data you need.

## Restarts

Docker restart policies restart the long-running containers when Docker starts. They do
not launch WSL at Windows boot; that must be configured separately. Compose startup
dependencies apply to Compose operations, not daemon-driven restarts.

For a Windows host, see the [Windows startup runbook](../deployment/windows/README.md):
the WSL keepalive task, port forwarding, firewall rule and power/resume triggers.

## Availability check

```bash
python3 scripts/check_tracker.py
```

The check verifies that Nginx serves the web page, that analytics and the Record API can
read the database, and that the Record API is reachable through the web address. It
prints one JSON status per check and exits with code 1 if any of them fails. It does not
create tasks, print task data or restart services. From another machine, pass the base
URLs with `--web-url` and `--record-url`.

## Homelab dashboard

A separate Compose project that runs the same checks on demand and keeps serving its page
when Tracker is stopped:

```bash
docker compose -f dashboard/compose.yml up -d --build
```

Open http://127.0.0.1:8088/dashboard on the Docker host and press **Проверить Tracker**.

The dashboard publishes on loopback by default. On a WSL host, set
`DASHBOARD_BIND_ADDRESS=0.0.0.0` when LAN access is required and configure a Windows
forwarding and private-network firewall rule for TCP 8088. Store the binding in your
local configuration so it also applies on future Compose runs. Use `TRACKER_WEB_URL` and
`TRACKER_RECORD_URL` if Tracker is on different ports or a different host.

## Container releases

On every push to `main`, GitHub Actions tests the stack, publishes Linux amd64 images to
GHCR and uploads a manifest with the source commit and immutable image digests. To
publish a candidate from another trusted branch, run **Publish release images** from
`main` and enter the candidate in `source_branch`.

Publication is the final step in this repository. Deployment approval, runner
configuration and rollback are managed separately.
