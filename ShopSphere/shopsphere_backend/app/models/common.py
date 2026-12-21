from datetime import datetime, timezone
from typing import Annotated, Any

from pydantic import AfterValidator, EmailStr
from sqlalchemy import Numeric
from sqlmodel import SQLModel

# Column type for prices and totals: exact in the database, plain float in Python and JSON
Money = Numeric(10, 2, asdecimal=False)

# Emails are stored in lower case, so Bob@x.com and bob@x.com are the same account
LowerEmail = Annotated[EmailStr, AfterValidator(str.lower)]


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def reject_null(value: Any) -> Any:
    """For PATCH bodies: a required column may be left out, but not set to null."""
    if value is None:
        raise ValueError("must not be null")
    return value


class Message(SQLModel):
    message: str
