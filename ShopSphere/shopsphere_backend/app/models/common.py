from datetime import datetime, timezone

from sqlmodel import SQLModel


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Message(SQLModel):
    message: str
