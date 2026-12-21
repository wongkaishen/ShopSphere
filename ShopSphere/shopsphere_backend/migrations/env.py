from alembic import context
from sqlalchemy import create_engine
from sqlalchemy.pool import NullPool
from sqlmodel import SQLModel

import app.models  # noqa: F401  registers every table
from app.core.config import settings

OPTIONS = {"target_metadata": SQLModel.metadata, "render_as_batch": True}


def run_offline() -> None:
    context.configure(url=settings.DATABASE_URL, literal_binds=True, **OPTIONS)
    with context.begin_transaction():
        context.run_migrations()


def run_online() -> None:
    # A separate engine on purpose. SQLite changes a table by rebuilding it, and with
    # foreign keys switched on (as in app/core/db.py) dropping the old copy would
    # cascade and delete the rows that point to it.
    engine = create_engine(settings.DATABASE_URL, poolclass=NullPool)
    with engine.connect() as connection:
        context.configure(connection=connection, **OPTIONS)
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_offline()
else:
    run_online()
