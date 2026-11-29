import uuid
from datetime import date

import allure
import pytest
from tests.conftest import TestingSessionLocal, delete_user
from tests.helpers import users
from tracker_db import demo_seed
from tracker_db.auth import hash_token
from tracker_db.models import Category, Task, User

TODAY = date(2026, 11, 28)


@pytest.fixture(name="name")
def name_fixture():
    name = f"demo-{uuid.uuid4().hex[:12]}"
    yield name
    session = TestingSessionLocal()
    try:
        user = session.query(User).filter(User.name == name).first()
        if user:
            delete_user(user.id)
    finally:
        session.close()


def run(name, *flags, days=14):
    session = TestingSessionLocal()
    try:
        return demo_seed.seed(session, name, days, '--replace' in flags, TODAY)
    finally:
        session.close()


def counts(name):
    session = TestingSessionLocal()
    try:
        user = session.query(User).filter(User.name == name).one()
        return (session.query(Task).filter(Task.user_id == user.id).count(),
                session.query(Category).filter(Category.user_id == user.id).count(),
                user.token_hash)
    finally:
        session.close()


@allure.epic("Unit tests")
@allure.feature("Demo data")
def test_seed_creates_user_categories_and_tasks(name):
    token, count = run(name)

    tasks, categories, token_hash = counts(name)
    assert token and token_hash == hash_token(token)
    assert tasks == count > 14
    assert categories == len(demo_seed.CATEGORIES)


@allure.epic("Unit tests")
@allure.feature("Demo data")
def test_demo_tasks_are_deterministic_and_within_days():
    first = list(demo_seed.demo_tasks(30, TODAY))
    assert first == list(demo_seed.demo_tasks(30, TODAY))
    assert all(start.date() == finish.date() and start < finish for _, _, start, finish in first)
    assert min(s.date() for _, _, s, _ in first) >= date(2026, 10, 30)
    assert max(s.date() for _, _, s, _ in first) <= TODAY


@allure.epic("Unit tests")
@allure.feature("Demo data")
def test_existing_data_needs_replace_and_keeps_the_token(name):
    _, count = run(name)
    _, _, token_hash = counts(name)

    with pytest.raises(SystemExit, match="--replace"):
        run(name)
    token, again = run(name, '--replace')

    assert token is None
    assert again == count
    tasks, categories, same_hash = counts(name)
    assert (tasks, categories, same_hash) == (count, len(demo_seed.CATEGORIES), token_hash)


@allure.epic("Unit tests")
@allure.feature("Demo data")
def test_protected_users_and_other_users_are_untouched(name):
    with pytest.raises(SystemExit, match="Refusing"):
        run('owner')

    session = TestingSessionLocal()
    try:
        before = session.query(Task).filter(Task.user_id == users.TEST_USER_ID).count()
    finally:
        session.close()
    run(name)
    session = TestingSessionLocal()
    try:
        assert session.query(Task).filter(Task.user_id == users.TEST_USER_ID).count() == before
    finally:
        session.close()
