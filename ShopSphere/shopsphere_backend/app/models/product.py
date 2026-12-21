from datetime import datetime
from typing import TYPE_CHECKING

from pydantic import field_validator
from sqlmodel import Field, Relationship, SQLModel

from app.models.common import Money, reject_null, utcnow

if TYPE_CHECKING:
    from app.models.cart import CartItem
    from app.models.order import OrderItem


# ---------- Category ----------
class CategoryBase(SQLModel):
    name: str = Field(min_length=1, max_length=100, unique=True, index=True)
    description: str | None = Field(default=None, max_length=500)


class CategoryCreate(CategoryBase):
    pass


class CategoryUpdate(SQLModel):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    description: str | None = Field(default=None, max_length=500)

    _no_null = field_validator("name", mode="before")(reject_null)


class Category(CategoryBase, table=True):
    id: int | None = Field(default=None, primary_key=True)

    # Deleting a category leaves its products uncategorised (category_id -> NULL)
    products: list["Product"] = Relationship(back_populates="category")


class CategoryPublic(CategoryBase):
    id: int


# ---------- Product ----------
class ProductBase(SQLModel):
    name: str = Field(min_length=1, max_length=255, index=True)
    description: str | None = Field(default=None, max_length=2000)
    price: float = Field(ge=0, sa_type=Money)
    stock: int = Field(default=0, ge=0)
    image_url: str | None = Field(default=None, max_length=500)
    is_active: bool = True
    category_id: int | None = None


class ProductCreate(ProductBase):
    pass


class ProductUpdate(SQLModel):
    name: str | None = Field(default=None, min_length=1, max_length=255)
    description: str | None = Field(default=None, max_length=2000)
    price: float | None = Field(default=None, ge=0)
    stock: int | None = Field(default=None, ge=0)
    image_url: str | None = Field(default=None, max_length=500)
    is_active: bool | None = None
    category_id: int | None = None

    _no_null = field_validator("name", "price", "stock", "is_active", mode="before")(reject_null)


class Product(ProductBase, table=True):
    id: int | None = Field(default=None, primary_key=True)
    category_id: int | None = Field(
        default=None, foreign_key="category.id", ondelete="SET NULL", index=True
    )
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)

    category: Category | None = Relationship(back_populates="products")
    cart_items: list["CartItem"] = Relationship(back_populates="product", cascade_delete=True)
    # Past orders keep their line items; product_id is set to NULL
    order_items: list["OrderItem"] = Relationship(back_populates="product")


class ProductPublic(ProductBase):
    id: int
    created_at: datetime
    updated_at: datetime


class ProductsPublic(SQLModel):
    data: list[ProductPublic]
    count: int
