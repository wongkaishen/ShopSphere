"""All database tables and API schemas.

Import from here (``from app.models import Product``) so every table is
registered with SQLModel before the database is created.
"""

from app.models.cart import CartItem, CartItemAdd, CartItemPublic, CartItemUpdate, CartPublic
from app.models.common import Message, utcnow
from app.models.order import (
    Order,
    OrderCreate,
    OrderItem,
    OrderItemPublic,
    OrderPublic,
    OrdersPublic,
    OrderStatus,
    OrderStatusUpdate,
)
from app.models.product import (
    Category,
    CategoryCreate,
    CategoryPublic,
    CategoryUpdate,
    Product,
    ProductCreate,
    ProductPublic,
    ProductsPublic,
    ProductUpdate,
)
from app.models.user import (
    Token,
    TokenPayload,
    UpdatePassword,
    User,
    UserCreate,
    UserPublic,
    UserRegister,
    UsersPublic,
    UserUpdate,
    UserUpdateMe,
)

__all__ = [
    "CartItem",
    "CartItemAdd",
    "CartItemPublic",
    "CartItemUpdate",
    "CartPublic",
    "Category",
    "CategoryCreate",
    "CategoryPublic",
    "CategoryUpdate",
    "Message",
    "Order",
    "OrderCreate",
    "OrderItem",
    "OrderItemPublic",
    "OrderPublic",
    "OrdersPublic",
    "OrderStatus",
    "OrderStatusUpdate",
    "Product",
    "ProductCreate",
    "ProductPublic",
    "ProductsPublic",
    "ProductUpdate",
    "Token",
    "TokenPayload",
    "UpdatePassword",
    "User",
    "UserCreate",
    "UserPublic",
    "UserRegister",
    "UsersPublic",
    "UserUpdate",
    "UserUpdateMe",
    "utcnow",
]
