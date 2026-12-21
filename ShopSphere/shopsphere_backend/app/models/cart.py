from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import UniqueConstraint
from sqlmodel import Field, Relationship, SQLModel

from app.models.common import utcnow

if TYPE_CHECKING:
    from app.models.product import Product
    from app.models.user import User


MAX_CART_QUANTITY = 99


class CartItem(SQLModel, table=True):
    __table_args__ = (UniqueConstraint("user_id", "product_id"),)

    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="user.id", ondelete="CASCADE", index=True)
    product_id: int = Field(foreign_key="product.id", ondelete="CASCADE")
    quantity: int = Field(default=1, ge=1)
    added_at: datetime = Field(default_factory=utcnow)

    user: "User" = Relationship(back_populates="cart_items")
    product: "Product" = Relationship(back_populates="cart_items")


class CartItemAdd(SQLModel):
    product_id: int
    quantity: int = Field(default=1, ge=1, le=MAX_CART_QUANTITY)


class CartItemUpdate(SQLModel):
    quantity: int = Field(ge=1, le=MAX_CART_QUANTITY)


class CartItemPublic(SQLModel):
    product_id: int
    product_name: str
    image_url: str | None
    unit_price: float
    quantity: int
    subtotal: float
    stock: int
    is_available: bool  # False if the product was deactivated or stock dropped below quantity


class CartPublic(SQLModel):
    items: list[CartItemPublic]
    total_items: int
    total_amount: float
