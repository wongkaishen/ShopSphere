import os
import tempfile
import uuid
from collections.abc import Generator
from pathlib import Path

import pytest

# Point the app at a throwaway database before anything from app/ is imported
_TEST_DIR = Path(tempfile.mkdtemp(prefix="shopsphere-test-"))
os.environ["DATABASE_URL"] = f"sqlite:///{(_TEST_DIR / 'test.db').as_posix()}"
os.environ["FIRST_SUPERUSER"] = "admin@test.com"
os.environ["FIRST_SUPERUSER_PASSWORD"] = "admin-password"
os.environ["ENVIRONMENT"] = "local"

from fastapi.testclient import TestClient  # noqa: E402

from app.core.config import settings  # noqa: E402
from app.main import app  # noqa: E402

API = settings.API_V1_STR


def login(client: TestClient, email: str, password: str) -> dict[str, str]:
    r = client.post(f"{API}/login/access-token", data={"username": email, "password": password})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest.fixture(scope="session")
def client() -> Generator[TestClient, None, None]:
    with TestClient(app) as c:  # runs the lifespan, which creates tables and the admin
        yield c


@pytest.fixture(scope="session")
def admin_headers(client: TestClient) -> dict[str, str]:
    return login(client, "admin@test.com", "admin-password")


@pytest.fixture
def user_headers(client: TestClient) -> dict[str, str]:
    """A fresh customer account for each test."""
    email = f"user-{uuid.uuid4().hex[:8]}@test.com"
    r = client.post(f"{API}/users/signup", json={"email": email, "password": "password123"})
    assert r.status_code == 201, r.text
    return login(client, email, "password123")
