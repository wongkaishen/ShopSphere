from datetime import datetime
from typing import TYPE_CHECKING

from pydantic import field_validator
from sqlmodel import Field, Relationship, SQLModel

from app.models.common import LowerEmail, Money, reject_null, utcnow

if TYPE_CHECKING:
    from app.models.cart import CartItem
    from app.models.order import Order


class UserBase(SQLModel):
    email: LowerEmail = Field(unique=True, index=True, max_length=255)
    full_name: str | None = Field(default=None, max_length=255)
    is_active: bool = True
    is_superuser: bool = False


# Admin creates a user (can set is_superuser)
class UserCreate(UserBase):
    password: str = Field(min_length=8, max_length=128)


# Public sign-up (cannot set is_superuser)
class UserRegister(SQLModel):
    email: LowerEmail = Field(max_length=255)
    password: str = Field(min_length=8, max_length=128)
    full_name: str | None = Field(default=None, max_length=255)


# Admin updates any user
class UserUpdate(SQLModel):
    email: LowerEmail | None = Field(default=None, max_length=255)
    full_name: str | None = Field(default=None, max_length=255)
    password: str | None = Field(default=None, min_length=8, max_length=128)
    is_active: bool | None = None
    is_superuser: bool | None = None

    _no_null = field_validator("email", "is_active", "is_superuser", mode="before")(reject_null)


# A user updates their own profile
class UserUpdateMe(SQLModel):
    email: LowerEmail | None = Field(default=None, max_length=255)
    full_name: str | None = Field(default=None, max_length=255)

    _no_null = field_validator("email", mode="before")(reject_null)


class UpdatePassword(SQLModel):
    current_password: str = Field(min_length=8, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)


class User(UserBase, table=True):
    id: int | None = Field(default=None, primary_key=True)
    hashed_password: str
    created_at: datetime = Field(default_factory=utcnow)
    # Updated by the LoyaltyObserver when an order is delivered (BR4, BR9)
    lifetime_spend: float = Field(default=0, ge=0, sa_type=Money)
    loyalty_points: int = Field(default=0, ge=0)

    cart_items: list["CartItem"] = Relationship(back_populates="user", cascade_delete=True)
    # Orders are kept as sales records when the account goes; user_id is set to NULL
    orders: list["Order"] = Relationship(back_populates="user")

    @property
    def member_tier(self) -> str:
        from app.patterns.discount.tiers import member_tier_for

        return member_tier_for(self.lifetime_spend)


class UserPublic(UserBase):
    id: int
    created_at: datetime
    member_tier: str = "NONE"
    lifetime_spend: float = 0
    loyalty_points: int = 0


class UsersPublic(SQLModel):
    data: list[UserPublic]
    count: int


# JWT
class Token(SQLModel):
    access_token: str
    token_type: str = "bearer"


class TokenPayload(SQLModel):
    sub: str | None = None
