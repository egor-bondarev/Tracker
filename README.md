# Task Tracker Application

This is a task tracking application built with a FastAPI backend, PostgreSQL database, and a React frontend with TypeScript. The application allows users to track their tasks, record start and end times, and calculate the duration of each task. Additionally, users can see their tasks using a GraphQL API.

## Features
- **Task Tracking**: Start and stop tasks with a description and a category in a small desktop window (Windows and macOS) that keeps working offline.
- **Time Duration Calculation**: Automatically calculate the duration of tasks.
- **GraphQL API**: Query tasks within a specified time period.
- **React Frontend**: View and query tasks through a user-friendly web interface.

## Technologies Used

- **Backend**: Python 3.11.3, FastAPI, SQLAlchemy, PostgreSQL, Pydantic
- **Frontend**: React, TypeScript
- **GraphQL**: Graphene (Python library for GraphQL)
- **Desktop app**: Tauri 2, React, TypeScript

## Installation

1. **Clone the Repository**:

    ```bash
    git clone https://github.com/egor-bondarev/Tracker.git
    cd Tracker
    ```

2. **Configure and run the backend and PostgreSQL**:

    Copy `.env.example` to `.env` and set **different, nonempty**
    `DATABASE_ADMIN_PASSWORD` and `DATABASE_PASSWORD` values. Keep `.env` private.
    Docker Engine and the Compose plugin are required; host Python is not needed
    to initialize the database.

    ```bash
    cp .env.example .env
    chmod 600 .env
    # Edit .env before starting the stack.
    ```

    ```bash
    make run_tracker
    ```

3. **Open the web analytics** at http://localhost:8080. Compose builds the
   React (Vite) bundle and Nginx forwards `/graphql` to the analytics service and
   `/api` to the record service. For frontend development run `npm ci && npm run dev`
   in `web_ui/tracker-client`: the dev server on port 3000 proxies `/graphql` and
   `/api` to http://127.0.0.1:8080 (set `TRACKER_SERVER` for another address);
   `npm test` runs the unit tests. The page asks for a user token (see
   [Users and tokens](#users-and-tokens)), keeps it in the browser until
   **Выйти** in the user menu, and shows only that user's tasks and categories.

   To fill a local stack with demo tasks (a `demo` user, the last 60 days):

   ```bash
   docker compose exec record_service python -m tracker_db.demo_seed
   docker compose exec record_service python -m tracker_db.demo_seed --days 90 --replace
   ```

   It never touches other users and refuses the `owner` user.

4. **Run the desktop timer**: see [desktop/README.md](desktop/README.md) (Tauri;
   Windows and macOS installers are built by CI). On first start enter the web
   address of the machine running the stack, e.g. `http://<server>:8080`.

## Usage

1. In the desktop window type your task description, pick a category and press ▶.
2. After finishing your task press ■.
3. If you forgot to start your task, type the description, pick a category and press the second ■: the task starts where your previous task finished.
4. To see your time go to the web UI (http://localhost:8080): pick a period, click
   categories to filter by them and click the *Описание* column header to search
   task descriptions.

### Users and tokens

Every record API request except `/ready`, and every analytics query except
`ready`, acts for one user and must send `Authorization: Bearer <token>`; a user
only sees and changes their own tasks and categories. Manage users with the admin command in the record service container
(the token is printed once; only its hash is stored):

```bash
docker compose exec record_service python -m tracker_db.users list
docker compose exec record_service python -m tracker_db.users add NAME
docker compose exec record_service python -m tracker_db.users token NAME   # new token, old one stops working
docker compose exec record_service python -m tracker_db.users rename OLD NEW
```

Data created before users existed belongs to the user `owner`.

### Architecture
#### **Record service:**
This service works with the desktop app and writes data to the database.

**API Endpoints:**

- **Start a new Task**: 
    ```
    POST /new/?is_task_finished=false
    ```

- **Finish started Task**: 
    ```
    POST /finish/
    ```

- **Start and Finish a new Task**: 
    ```
    POST /new/?is_task_finished=true
    ```

The `/new/` and `/finish/` paths above are under the `/add-record` prefix. Both
`/new/` variants accept an optional `category_id`. Timestamps may be in the past;
a finish time before the start time is rejected with 422.

- **Read and correct tasks**:
    ```
    GET    /tasks/active        # running task or null
    GET    /tasks/{id}
    PATCH  /tasks/{id}          # description, category_id, start_timestamp, finish_timestamp
    DELETE /tasks/{id}
    ```

- **Sync a task from an offline-capable client** (idempotent; the client generates
  the UUID and sends the full task state, so retries never create duplicates;
  201 on create, 200 on update):
    ```
    PUT /tasks/by-client-id/{uuid}   # description, category_id, start_timestamp, finish_timestamp
    ```

The web server also proxies this API under `/api/` (for example
`http://<host>:8080/api/tasks/active`), so desktop clients need only the web address.

- **Categories** (names up to 100 characters, unique per user ignoring case and shown
  as typed; archived ones are hidden by default and cannot be assigned to new tasks).
  Creating a name that an archived category has makes that category active again
  (200 instead of 201); a name an active category has gives 409:
    ```
    GET    /categories?include_archived=false
    POST   /categories           # {"name": "..."}
    PATCH  /categories/{id}      # {"name": "...", "archived": true}
    DELETE /categories/{id}      # 409 while it has tasks, unless ?move_to=<id> or ?detach_tasks=true
    ```

#### **Analytic service:**
This service works with web ui and show tasks list via GraphQL request. Queries
return the data of the token's user; a missing or wrong token gives an error with
`extensions.code` `UNAUTHENTICATED`. `{ ready }` needs no token and checks the
database, for deployment probes. `{ me { id name } }` returns the token's user.

**API Endpoints:**

- **Get Tasks from period**: 
```graphql
query GetTasksInPeriod($startDate: String!, $endDate: String!) {
    tasksInPeriod(startDate: $startDate, endDate: $endDate) {
        id
        description
        startTimestamp
        finishTimestamp
        duration
        category { id name archived }
    }
    categories(includeArchived: false) { id name }
}
```
Tasks started in the period are returned if they finished in it or are still
running (`finishTimestamp` and `duration` are null for a running task).

## Call the API from the terminal

The [Bruno collection](bruno/README.md) holds every request (record API and
GraphQL) with `local` and `acer` environments:

```bash
cd bruno && npm ci && npx bru run read --env acer
```

## Run autotests

- **Run application**: 
    ```
    make run_tracker
    ```

- **Run component tests for record service**: 
    ```
    make record_service_component_tests
    ```

- **Run unit tests for record service**: 
    ```
    make record_service_unit_tests
    ```

- **Run all tests for record service**: 
    ```
    make record_service_all_tests
    ```

## Backend deployment (Ubuntu / WSL2)

`make run_tracker` uses `docker compose up -d --build`. Without Make, or when
Docker requires sudo, run `sudo docker compose up -d --build` directly.

Startup order: PostgreSQL health check → one-shot `db_init` → both APIs.
`db_init` exits with code 0 on success; it is not a continuously running service.
Database connection attempts are bounded so a configuration error fails visibly.
The initializer can be repeated without dropping existing tasks. It creates a missing
role/database and applies Alembic migrations from `tracker_db/migrations`; it does
**not** rotate existing passwords. Both services share the models in `tracker_db`, so a
schema change needs a migration, e.g. from the repository root with `.env` pointing at a
reachable database:

```bash
alembic -c tracker_db/alembic.ini revision --autogenerate -m "describe the change"
```

```bash
docker compose ps -a
docker compose logs db_init
curl --fail http://localhost:8000/openapi.json
curl --fail http://localhost:8001/openapi.json
```

The APIs listen on container ports 8000/8001; `.env` selects their host ports.
Inside Compose, database access is always `tracker_database:5432`.
`RECORD_SERVICE_HOST` and `ANALYTIC_SERVICE_HOST` are client settings, not container
listen addresses. PostgreSQL's host port defaults to `127.0.0.1:5454`, for local
tests only; it is not published to the LAN. WSL forwarding/firewall setup for LAN
access is configured in the Windows startup runbook. The web UI uses port 8080.

PostgreSQL uses the official `postgres:17-bookworm` image and stores data in the
named volume `postgres17_data` at `/var/lib/postgresql/data`. The major version is
fixed; patch updates still follow the tag. `docker compose down` preserves data.
Do not use `down -v` for a deployment whose data you need.

### Switching from the old checkout

The old repository tracked `.env`; this branch removes it from Git. Before switching
branches, save your settings outside the checkout, with restricted permissions.
Then create a new `.env` from `.env.example`. Previously published credentials must
not be reused as deployment secrets; removing the file does not erase Git history.

This setup uses a **new volume** rather than reusing the old Bitnami `postgres_data`
volume. If the old deployment contains tasks, back it up and perform a logical
PostgreSQL dump/restore before switching. This branch does not automatically migrate
old data or change existing timestamp column types.

Docker restart policies restart the long-running containers when Docker starts.
They do not launch WSL at Windows boot; that must be configured separately. Compose
startup dependencies apply to Compose operations, not daemon-driven restarts.

### Initialization regression checks

With the record service dependencies installed:

```bash
python -m unittest discover -s tests -v
```

### Acer Windows startup

See [the Windows startup runbook](deployment/windows/README.md) for the WSL
keepalive task, port forwarding, firewall rule and power/resume event triggers.
The runbook describes which recovery scenarios have been verified on the Acer.


### Check Tracker availability

After starting Compose, run:

```bash
python3 scripts/check_tracker.py
```

From another machine, pass the Tracker web and Record API base URLs with
`--web-url` and `--record-url`. The check verifies that Nginx serves the React
page, GraphQL can read tasks through Nginx, and the Record API can read the tasks
table. An empty task list is valid. The JSON result contains one status per check,
and the command exits with code 1 if any check fails. It does not create tasks,
print task data, or restart services.

### Homelab dashboard

Run the dashboard as a separate Compose project after Tracker is running:

```bash
docker compose -f dashboard/compose.yml up -d --build
```

Open http://127.0.0.1:8088/dashboard on the Docker host. **Проверить Tracker**
runs the three read-only checks on demand. The dashboard continues to serve
its page when Tracker is stopped.

The dashboard publishes on loopback by default. On a WSL host, set
`DASHBOARD_BIND_ADDRESS=0.0.0.0` when LAN access is required and configure a
Windows forwarding and private-network firewall rule for TCP 8088. Store the
binding in your local configuration so it also applies on future Compose runs.
Use `TRACKER_WEB_URL` and `TRACKER_RECORD_URL` if Tracker is on different ports
or a different host. These URLs are configured on the server.

### Container releases

GitHub Actions tests each release from `main`, publishes Linux amd64 images to
GHCR, and uploads a manifest with the source commit and immutable image digests.
To publish a candidate from another trusted branch, run **Publish Tracker release
images** from `main` and select the candidate in `source_branch`.

Publication is the final step in this repository. Deployment approval, runner
configuration, and rollback are managed separately.
