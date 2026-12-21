from alembic import command
from alembic.config import Config
from sqlalchemy import event, inspect
from sqlmodel import Session, create_engine

from app import crud
from app.core.config import BASE_DIR, settings
from app.models import UserCreate  # importing app.models registers every table

_is_sqlite = settings.DATABASE_URL.startswith("sqlite")

engine = create_engine(
    settings.DATABASE_URL,
    connect_args={"check_same_thread": False} if _is_sqlite else {},
)

if _is_sqlite:

    @event.listens_for(engine, "connect")
    def _enable_sqlite_foreign_keys(dbapi_connection, _connection_record) -> None:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()


def migrate() -> None:
    """Bring the database up to the newest version in migrations/versions."""
    config = Config()
    config.set_main_option("script_location", (BASE_DIR / "migrations").as_posix())

    tables = inspect(engine).get_table_names()
    if "user" in tables and "alembic_version" not in tables:
        # Made by create_all() before migrations existed: record which version it matches
        columns = {c["name"] for c in inspect(engine).get_columns("user")}
        command.stamp(config, "0002" if "lifetime_spend" in columns else "0001")
    command.upgrade(config, "head")


def init_db(session: Session) -> None:
    """Migrate the database and make sure the first admin account exists."""
    migrate()

    user = crud.get_user_by_email(session=session, email=settings.FIRST_SUPERUSER)
    if not user:
        crud.create_user(
            session=session,
            user_create=UserCreate(
                email=settings.FIRST_SUPERUSER,
                password=settings.FIRST_SUPERUSER_PASSWORD,
                full_name="ShopSphere Admin",
                is_superuser=True,
            ),
        )
