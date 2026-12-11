from datetime import datetime
from enum import Enum
from typing import TYPE_CHECKING

from sqlmodel import Field, Relationship, SQLModel

from app.models.common import utcnow

if TYPE_CHECKING:
    from app.models.product import Product
    from app.models.user import User


class OrderStatus(str, Enum):
    pending = "pending"
    paid = "paid"
    shipped = "shipped"
    delivered = "delivered"
    cancelled = "cancelled"


class Order(SQLModel, table=True):
    __tablename__ = "orders"  # "order" is a reserved SQL word

    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="user.id", ondelete="CASCADE", index=True)
    status: OrderStatus = Field(default=OrderStatus.pending)
    total_amount: float = Field(default=0, ge=0)
    shipping_address: str = Field(max_length=500)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)

    user: "User" = Relationship(back_populates="orders")
    items: list["OrderItem"] = Relationship(back_populates="order", cascade_delete=True)


class OrderItem(SQLModel, table=True):
    __tablename__ = "order_item"

    id: int | None = Field(default=None, primary_key=True)
    order_id: int | None = Field(default=None, foreign_key="orders.id", ondelete="CASCADE", index=True)
    product_id: int | None = Field(default=None, foreign_key="product.id", ondelete="SET NULL")
    # Snapshot at checkout, so later product edits don't change past orders
    product_name: str = Field(max_length=255)
    unit_price: float = Field(ge=0)
    quantity: int = Field(ge=1)

    order: Order | None = Relationship(back_populates="items")
    product: "Product" = Relationship(back_populates="order_items")


class OrderCreate(SQLModel):
    shipping_address: str = Field(min_length=5, max_length=500)


class OrderStatusUpdate(SQLModel):
    status: OrderStatus


class OrderItemPublic(SQLModel):
    product_id: int | None
    product_name: str
    unit_price: float
    quantity: int


class OrderPublic(SQLModel):
    id: int
    user_id: int
    status: OrderStatus
    total_amount: float
    shipping_address: str
    created_at: datetime
    updated_at: datetime
    items: list[OrderItemPublic]


class OrdersPublic(SQLModel):
    data: list[OrderPublic]
    count: int
