# API reference

Tracker has two APIs. The web server exposes both on port 8080, so clients need
only one address:

| API | Through the web server | Directly |
|-----|------------------------|----------|
| Record API (REST) | `http://<host>:8080/api/...` | `http://<host>:8000/...` |
| Analytics (GraphQL) | `http://<host>:8080/graphql` | `http://<host>:8001/graphql` |

The paths below are relative to the Record API. Its OpenAPI schema is at
`/openapi.json`. The [Bruno collection](../bruno/README.md) has ready-made requests
for both APIs.

## Authentication

Send `Authorization: Bearer <token>` with every request. Each request acts for the
token's user, who sees and changes only their own tasks and categories. Only the Record
API's `/ready` and the GraphQL `ready` field work without a token.

Manage users with the admin command in the record service container. A token is printed
once; the database stores only its hash.

```bash
docker compose exec record_service python -m tracker_db.users list
docker compose exec record_service python -m tracker_db.users add NAME
docker compose exec record_service python -m tracker_db.users token NAME   # new token, old one stops working
docker compose exec record_service python -m tracker_db.users rename OLD NEW
```

Data created before users existed belongs to the user `owner`.

## Record API

### Start and finish tasks

```
POST /add-record/new/?is_task_finished=false   # start a task
POST /add-record/finish/                       # finish a started task
POST /add-record/new/?is_task_finished=true    # record a task that is already finished
```

Both `/new/` variants accept an optional `category_id`. Timestamps may be in the past;
a finish time before the start time is rejected with 422.

### Read and correct tasks

```
GET    /tasks/active        # running task or null
GET    /tasks/{id}
PATCH  /tasks/{id}          # description, category_id, start_timestamp, finish_timestamp
DELETE /tasks/{id}
```

### Sync from an offline client

```
PUT /tasks/by-client-id/{uuid}   # description, category_id, start_timestamp, finish_timestamp
```

The client generates the UUID and sends the full task state, so retries never create
duplicates. Returns 201 on create and 200 on update.

### Categories

```
GET    /categories?include_archived=false
POST   /categories           # {"name": "..."}
PATCH  /categories/{id}      # {"name": "...", "archived": true}
DELETE /categories/{id}      # 409 while it has tasks, unless ?move_to=<id> or ?detach_tasks=true
```

- Names are up to 100 characters, unique per user ignoring case, and shown as typed.
- Archived categories are hidden by default and cannot be assigned to new tasks.
- Creating a name that an archived category has makes that category active again
  (200 instead of 201). A name that an active category has gives 409.

## Analytics API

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
    categories(includeArchived: false) { id name taskCount }
}
```

- `tasksInPeriod` returns tasks that started in the period and either finished in it or
  are still running. `finishTimestamp` and `duration` are null for a running task.
- Its optional `search` argument keeps tasks whose description contains the text,
  ignoring case.
- `{ me { id name } }` returns the token's user.
- `{ ready }` checks the database for deployment probes.
- A missing or wrong token gives an error with `extensions.code` `UNAUTHENTICATED`.
