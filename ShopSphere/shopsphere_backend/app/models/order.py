from datetime import datetime
from enum import Enum
from typing import TYPE_CHECKING, Any, Optional

from pydantic import field_validator
from sqlmodel import Field, Relationship, SQLModel

from app.models.common import Money, utcnow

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
    # NULL once the customer has deleted their account
    user_id: int | None = Field(
        default=None, foreign_key="user.id", ondelete="SET NULL", index=True
    )
    status: OrderStatus = Field(default=OrderStatus.pending, index=True)
    # Pricing snapshot (Strategy pattern result): total = subtotal - discount_total + shipping_fee
    subtotal: float = Field(default=0, ge=0, sa_type=Money)
    discount_total: float = Field(default=0, ge=0, sa_type=Money)
    shipping_fee: float = Field(default=0, ge=0, sa_type=Money)
    total_amount: float = Field(default=0, ge=0, sa_type=Money)
    voucher_code: str | None = Field(default=None, max_length=50)
    # Payment (Factory Method pattern result)
    payment_method: str | None = Field(default=None, max_length=20)
    payment_reference: str | None = Field(default=None, max_length=100)
    shipping_address: str = Field(max_length=500)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)

    user: Optional["User"] = Relationship(back_populates="orders")
    items: list["OrderItem"] = Relationship(back_populates="order", cascade_delete=True)
    history: list["OrderStatusHistory"] = Relationship(
        back_populates="order",
        cascade_delete=True,
        sa_relationship_kwargs={"order_by": "OrderStatusHistory.id"},
    )


class OrderItem(SQLModel, table=True):
    __tablename__ = "order_item"

    id: int | None = Field(default=None, primary_key=True)
    order_id: int | None = Field(default=None, foreign_key="orders.id", ondelete="CASCADE", index=True)
    product_id: int | None = Field(
        default=None, foreign_key="product.id", ondelete="SET NULL", index=True
    )
    # Snapshot at checkout, so later product edits don't change past orders
    product_name: str = Field(max_length=255)
    unit_price: float = Field(ge=0, sa_type=Money)
    quantity: int = Field(ge=1)

    order: Order | None = Relationship(back_populates="items")
    product: "Product" = Relationship(back_populates="order_items")


class OrderStatusHistory(SQLModel, table=True):
    """Audit trail written by the StatusHistoryObserver."""

    __tablename__ = "order_status_history"

    id: int | None = Field(default=None, primary_key=True)
    order_id: int = Field(foreign_key="orders.id", ondelete="CASCADE", index=True)
    from_status: str | None = Field(default=None, max_length=20)
    to_status: OrderStatus
    changed_by_label: str = Field(max_length=100)
    changed_at: datetime = Field(default_factory=utcnow)
    note: str | None = Field(default=None, max_length=500)

    order: Order | None = Relationship(back_populates="history")


class OrderCreate(SQLModel):
    shipping_address: str = Field(min_length=5, max_length=500)
    voucher_code: str | None = Field(default=None, max_length=50)  # BR3: at most one

    @field_validator("shipping_address", mode="before")
    @classmethod
    def _strip_address(cls, value: Any) -> Any:
        return value.strip() if isinstance(value, str) else value


class OrderStatusUpdate(SQLModel):
    status: OrderStatus


class OrderItemPublic(SQLModel):
    product_id: int | None
    product_name: str
    unit_price: float
    quantity: int


class OrderStatusHistoryPublic(SQLModel):
    id: int
    from_status: str | None
    to_status: OrderStatus
    changed_by_label: str
    changed_at: datetime
    note: str | None


class OrderPublic(SQLModel):
    id: int
    user_id: int | None
    status: OrderStatus
    subtotal: float
    discount_total: float
    shipping_fee: float
    total_amount: float
    voucher_code: str | None
    payment_method: str | None
    payment_reference: str | None
    shipping_address: str
    created_at: datetime
    updated_at: datetime
    items: list[OrderItemPublic]
    history: list[OrderStatusHistoryPublic]


class OrdersPublic(SQLModel):
    data: list[OrderPublic]
    count: int
