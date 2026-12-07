import json
import uuid
from datetime import datetime, timedelta

import allure
import pytest
import requests
from fastapi import status
from tests import config
from tests.helpers import users

BASE_URL = config.ClientSettings().base_url
GRAPHQL_URL = config.AnalyticsSettings().graphql_url
TIMEOUT = 10
START = datetime(2998, 3, 1, 9, 0, 0)


def bearer(token):
    return {"Authorization": f"Bearer {token}"}


def unique(prefix):
    return f"{prefix}-{uuid.uuid4().hex[:12]}"


def call(method, path, token=None, **kwargs):
    headers = bearer(token or users.TEST_TOKEN)
    return requests.request(method, f"{BASE_URL}{path}", headers=headers, timeout=TIMEOUT, **kwargs)


def new_category(cleanup, token=None):
    response = call("POST", "/categories", token, json={"name": unique("cat")})
    assert response.status_code == status.HTTP_201_CREATED, response.text
    if token is None:
        cleanup["categories"].append(response.json()["id"])
    return response.json()


def new_task(cleanup, category_id=None, token=None):
    response = call("PUT", f"/tasks/by-client-id/{uuid.uuid4()}", token, json={
        "description": unique("task"), "category_id": category_id,
        "start_timestamp": str(START), "finish_timestamp": str(START + timedelta(minutes=5))})
    assert response.status_code == status.HTTP_201_CREATED, response.text
    if token is None:
        cleanup["tasks"].append(response.json()["id"])
    return response.json()


@allure.epic("Component tests")
@allure.feature("Auth")
@pytest.mark.parametrize("headers", [{}, {"Authorization": "Bearer wrong"},
                                     {"Authorization": "Basic abc"}, {"Authorization": "Bearer"}])
@pytest.mark.parametrize("method, path", [
    ("GET", "/tasks/active"), ("GET", "/categories"), ("POST", "/add-record/new/?is_task_finished=false"),
    ("PUT", f"/tasks/by-client-id/{uuid.uuid4()}"), ("DELETE", "/categories/1"),
])
def test_requests_without_a_valid_token_are_refused(headers, method, path):
    response = requests.request(method, f"{BASE_URL}{path}", headers=headers, json={},
                                timeout=TIMEOUT)

    assert response.status_code == status.HTTP_401_UNAUTHORIZED
    assert response.headers["WWW-Authenticate"] == "Bearer"


@allure.epic("Component tests")
@allure.feature("Auth")
def test_readiness_needs_no_token():
    assert requests.get(f"{BASE_URL}/ready", timeout=TIMEOUT).json() == {"status": "ready"}


@allure.epic("Component tests")
@allure.feature("Users")
def test_users_do_not_see_or_change_each_others_data(cleanup, other_user):
    _, other_token = other_user
    category = new_category(cleanup)
    task = new_task(cleanup, category["id"])

    others = call("GET", "/categories?include_archived=true", other_token).json()
    assert category["id"] not in [c["id"] for c in others]
    for method, path, body in [
        ("GET", f"/tasks/{task['id']}", None),
        ("PATCH", f"/tasks/{task['id']}", {"description": "hijacked"}),
        ("DELETE", f"/tasks/{task['id']}", None),
        ("PATCH", f"/categories/{category['id']}", {"archived": True}),
        ("DELETE", f"/categories/{category['id']}", None),
    ]:
        response = call(method, path, other_token, json=body)
        assert response.status_code == status.HTTP_404_NOT_FOUND, (method, path, response.text)

    # Another user's category cannot be assigned either.
    response = call("POST", "/add-record/new/?is_task_finished=false", other_token, json={
        "description": "x", "timestamp": str(START), "category_id": category["id"]})
    assert response.status_code == status.HTTP_422_UNPROCESSABLE_ENTITY

    assert call("GET", f"/tasks/{task['id']}").json()["description"] == task["description"]


@allure.epic("Component tests")
@allure.feature("Users")
def test_a_client_id_belongs_to_one_user(cleanup, other_user):
    _, other_token = other_user
    task = new_task(cleanup)

    response = call("PUT", f"/tasks/by-client-id/{task['client_id']}", other_token, json={
        "description": "copy", "start_timestamp": str(START)})

    assert response.status_code == status.HTTP_409_CONFLICT
    assert call("GET", f"/tasks/{task['id']}").json()["description"] == task["description"]


@allure.epic("Component tests")
@allure.feature("Users")
def test_category_names_are_unique_per_user(cleanup, other_user):
    _, other_token = other_user
    name = unique("shared")
    mine = call("POST", "/categories", json={"name": name})
    assert mine.status_code == status.HTTP_201_CREATED
    cleanup["categories"].append(mine.json()["id"])

    assert call("POST", "/categories", other_token, json={"name": name}).status_code == \
        status.HTTP_201_CREATED
    assert call("POST", "/categories", json={"name": name}).status_code == status.HTTP_409_CONFLICT


@allure.epic("Component tests")
@allure.feature("Categories")
def test_delete_empty_category(cleanup):
    category = new_category(cleanup)

    assert call("DELETE", f"/categories/{category['id']}").status_code == status.HTTP_204_NO_CONTENT
    every = call("GET", "/categories?include_archived=true").json()
    assert category["id"] not in [c["id"] for c in every]
    assert call("DELETE", f"/categories/{category['id']}").status_code == status.HTTP_404_NOT_FOUND


@allure.epic("Component tests")
@allure.feature("Categories")
def test_delete_category_with_tasks_needs_detach(cleanup):
    category = new_category(cleanup)
    task = new_task(cleanup, category["id"])

    refused = call("DELETE", f"/categories/{category['id']}")
    assert refused.status_code == status.HTTP_409_CONFLICT
    assert "1 tasks" in refused.json()["detail"]
    assert call("GET", f"/tasks/{task['id']}").json()["category_id"] == category["id"]

    deleted = call("DELETE", f"/categories/{category['id']}?detach_tasks=true")
    assert deleted.status_code == status.HTTP_204_NO_CONTENT
    kept = call("GET", f"/tasks/{task['id']}")
    assert kept.status_code == status.HTTP_200_OK
    assert kept.json()["category_id"] is None


@allure.epic("Component tests")
@allure.feature("Categories")
def test_delete_category_moving_tasks(cleanup):
    category = new_category(cleanup)
    target = new_category(cleanup)
    task = new_task(cleanup, category["id"])

    deleted = call("DELETE", f"/categories/{category['id']}?move_to={target['id']}")
    assert deleted.status_code == status.HTTP_204_NO_CONTENT, deleted.text
    assert call("GET", f"/tasks/{task['id']}").json()["category_id"] == target["id"]
    every = call("GET", "/categories?include_archived=true").json()
    assert category["id"] not in [c["id"] for c in every]
    counts = graphql("{ categories(includeArchived: true) { id taskCount } }")["data"]["categories"]
    assert {"id": target["id"], "taskCount": 1} in counts


@allure.epic("Component tests")
@allure.feature("Categories")
@pytest.mark.parametrize("target", ["same", "archived", "missing", "foreign", "with_detach"])
def test_delete_category_with_invalid_move_to_is_refused(cleanup, other_user, target):
    category = new_category(cleanup)
    task = new_task(cleanup, category["id"])
    query = {
        "same": lambda: category["id"],
        "archived": lambda: archived_category(cleanup)["id"],
        "missing": lambda: 2_000_000_000,
        "foreign": lambda: new_category(cleanup, token=other_user[1])["id"],
        "with_detach": lambda: f"{new_category(cleanup)['id']}&detach_tasks=true",
    }[target]()

    refused = call("DELETE", f"/categories/{category['id']}?move_to={query}")
    assert refused.status_code == status.HTTP_422_UNPROCESSABLE_ENTITY, refused.text
    assert call("GET", f"/tasks/{task['id']}").json()["category_id"] == category["id"]


def archived_category(cleanup):
    category = new_category(cleanup)
    response = call("PATCH", f"/categories/{category['id']}", json={"archived": True})
    assert response.status_code == status.HTTP_200_OK, response.text
    return category


def graphql(query, token=None, headers=None):
    """The GraphQL response body; acts for the test user unless headers are given."""
    if headers is None:
        headers = bearer(token or users.TEST_TOKEN)
    response = requests.post(GRAPHQL_URL, json={"query": query}, headers=headers, timeout=TIMEOUT)
    assert response.status_code == status.HTTP_200_OK, response.text
    return response.json()


@allure.epic("Component tests")
@allure.feature("Analytics")
def test_graphql_shows_only_the_token_users_data(cleanup, other_user):
    other_id, other_token = other_user
    category = new_category(cleanup)
    mine = new_task(cleanup, category["id"])
    theirs_category = new_category(cleanup, token=other_token)
    theirs = new_task(cleanup, token=other_token)
    query = f'''{{
        me {{ id }}
        tasksInPeriod(startDate: "{START.date()}", endDate: "{START.date()} 23:59:59") {{ id userId }}
        categories(includeArchived: true) {{ id }}
    }}'''

    for token, user_id, task, own_category, foreign in [
            (users.TEST_TOKEN, users.TEST_USER_ID, mine, category, (theirs, theirs_category)),
            (other_token, other_id, theirs, theirs_category, (mine, category))]:
        result = graphql(query, token)
        assert not result.get("errors"), result
        data = result["data"]
        assert data["me"]["id"] == user_id
        task_ids = {t["id"] for t in data["tasksInPeriod"]}
        assert task["id"] in task_ids and foreign[0]["id"] not in task_ids
        assert all(t["userId"] == user_id for t in data["tasksInPeriod"])
        category_ids = {c["id"] for c in data["categories"]}
        assert own_category["id"] in category_ids and foreign[1]["id"] not in category_ids


@allure.epic("Component tests")
@allure.feature("Analytics")
@pytest.mark.parametrize("headers", [{}, {"Authorization": "Bearer wrong"},
                                     {"Authorization": "Basic abc"}, {"Authorization": "Bearer"}])
@pytest.mark.parametrize("field", [
    "me { id }",
    'tasksInPeriod(startDate: "2000-01-01", endDate: "2100-01-01") { id }',
    "categories { id }",
])
def test_graphql_without_a_valid_token_returns_no_data(headers, field):
    result = graphql(f"{{ {field} }}", headers=headers)
    assert list(result["data"].values()) == [None], result
    assert [e["extensions"]["code"] for e in result["errors"]] == ["UNAUTHENTICATED"]


@allure.epic("Component tests")
@allure.feature("Analytics")
def test_graphql_ready_needs_no_token():
    assert graphql("{ ready }", headers={}) == {"data": {"ready": True}}


@allure.epic("Component tests")
@allure.feature("Analytics")
def test_graphql_no_longer_filters_by_user_id():
    result = graphql(f"{{ categories(userId: {users.TEST_USER_ID}) {{ id }} }}")
    assert result.get("errors"), result


@allure.epic("Component tests")
@allure.feature("Analytics")
def test_graphql_search_by_description(cleanup):
    tag = unique("srch")
    descriptions = [f"Отчёт {tag}", f"отчёт {tag} b", f"{tag} 50%_done", f"{tag} 50x-done"]
    created = {}
    for description in descriptions:
        response = call("PUT", f"/tasks/by-client-id/{uuid.uuid4()}", json={
            "description": description, "start_timestamp": str(START),
            "finish_timestamp": str(START + timedelta(minutes=1))})
        assert response.status_code == status.HTTP_201_CREATED, response.text
        cleanup["tasks"].append(response.json()["id"])
        created[description] = response.json()["id"]

    def found(search):
        result = graphql(f'''{{ tasksInPeriod(startDate: "{START.date()}", endDate: "{START.date()} 23:59:59",
                search: {json.dumps(search)}) {{ id description }} }}''')
        assert not result.get("errors"), result
        return {t["description"] for t in result["data"]["tasksInPeriod"]}

    assert found(f"ОТЧЁТ {tag}") == {f"Отчёт {tag}", f"отчёт {tag} b"}
    # % and _ are plain characters, not LIKE wildcards.
    assert found(f"{tag} 50%_") == {f"{tag} 50%_done"}
    assert found(f"  {tag}  ") == set(descriptions)
    assert found("") >= set(descriptions)
