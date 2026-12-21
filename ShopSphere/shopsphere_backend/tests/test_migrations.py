"""Databases made before migrations existed must upgrade without losing data."""

import os
import sqlite3
import subprocess
import sys
from pathlib import Path

import pytest
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from fastapi.testclient import TestClient
from sqlmodel import SQLModel

from app.core.db import engine

ROOT = Path(__file__).resolve().parents[1]
NOW = "'2026-12-01 00:00:00'"


def _run(db: Path, code: str) -> None:
    env = os.environ | {"DATABASE_URL": f"sqlite:///{db.as_posix()}"}
    result = subprocess.run(
        [sys.executable, "-c", code], cwd=ROOT, env=env, capture_output=True, text=True
    )
    assert result.returncode == 0, result.stderr


def test_migrations_match_models(client: TestClient) -> None:
    with engine.connect() as connection:
        assert compare_metadata(MigrationContext.configure(connection), SQLModel.metadata) == []


@pytest.mark.parametrize("version", ["0001", "0002"])
def test_unversioned_database_is_upgraded_in_place(tmp_path: Path, version: str) -> None:
    db = tmp_path / "old.db"
    _run(db, "from alembic import command; from alembic.config import Config; "
             f"command.upgrade(Config('alembic.ini'), '{version}')")
    c = sqlite3.connect(db)
    c.execute("DROP TABLE alembic_version")
    for id_, email in ((1, "Solo@Test.com"), (2, "twin@test.com"), (3, "Twin@test.com")):
        c.execute("INSERT INTO user (id, email, is_active, is_superuser, hashed_password, created_at) "
                  f"VALUES ({id_}, '{email}', 1, 0, 'x', {NOW})")
    c.execute("INSERT INTO product (id, name, price, stock, is_active, created_at, updated_at) "
              f"VALUES (1, 'P', 12.5, 3, 1, {NOW}, {NOW})")
    c.execute("INSERT INTO orders (id, user_id, status, total_amount, shipping_address, created_at, "
              f"updated_at) VALUES (1, 1, 'delivered', 12.5, 'Road', {NOW}, {NOW})")
    c.execute("INSERT INTO order_item VALUES (1, 1, 1, 'P', 12.5, 1)")
    c.execute(f"INSERT INTO order_status_history VALUES (1, 1, NULL, 'pending', 'x', {NOW}, NULL)")
    c.execute(f"INSERT INTO cartitem VALUES (1, 1, 1, 2, {NOW})")
    c.commit()
    c.close()

    _run(db, "from app.core.db import migrate; migrate(); migrate()")

    c = sqlite3.connect(db)
    assert c.execute("SELECT version_num FROM alembic_version").fetchone() == ("0003",)
    assert c.execute("SELECT user_id, total_amount FROM orders").fetchall() == [(1, 12.5)]
    for table in ("order_item", "order_status_history", "cartitem", "product"):
        assert c.execute(f"SELECT count(*) FROM {table}").fetchone() == (1,), table
    emails = [row[0] for row in c.execute("SELECT email FROM user ORDER BY id")]
    assert emails == ["solo@test.com", "twin@test.com", "Twin@test.com"]
    assert c.execute("PRAGMA foreign_key_check").fetchall() == []
    c.close()
