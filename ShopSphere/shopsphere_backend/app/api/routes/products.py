from enum import Enum

from fastapi import APIRouter, HTTPException, Query, status
from sqlmodel import col, func, select

from app.api.deps import OptionalUser, SessionDep, SuperUser
from app.models import (
    Category,
    Message,
    Product,
    ProductCreate,
    ProductPublic,
    ProductsPublic,
    ProductUpdate,
    utcnow,
)

router = APIRouter(prefix="/products", tags=["products"])


class ProductSort(str, Enum):
    newest = "newest"
    price_asc = "price_asc"
    price_desc = "price_desc"
    name = "name"


_ORDERING = {
    ProductSort.newest: col(Product.created_at).desc(),
    ProductSort.price_asc: col(Product.price).asc(),
    ProductSort.price_desc: col(Product.price).desc(),
    ProductSort.name: col(Product.name).asc(),
}


def _ensure_category_exists(session: SessionDep, category_id: int | None) -> None:
    if category_id is not None and not session.get(Category, category_id):
        raise HTTPException(status_code=400, detail="Category does not exist")


@router.get("/", response_model=ProductsPublic)
def read_products(
    session: SessionDep,
    current_user: OptionalUser,
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=100),
    category_id: int | None = None,
    search: str | None = Query(default=None, max_length=100),
    min_price: float | None = Query(default=None, ge=0),
    max_price: float | None = Query(default=None, ge=0),
    in_stock: bool = False,
    sort: ProductSort = ProductSort.newest,
):
    """Browse the catalogue. Hidden (inactive) products are only listed for admins."""
    filters = []
    if not (current_user and current_user.is_superuser):
        filters.append(col(Product.is_active).is_(True))
    if category_id is not None:
        filters.append(col(Product.category_id) == category_id)
    if search:
        filters.append(col(Product.name).ilike(f"%{search}%"))
    if min_price is not None:
        filters.append(col(Product.price) >= min_price)
    if max_price is not None:
        filters.append(col(Product.price) <= max_price)
    if in_stock:
        filters.append(col(Product.stock) > 0)

    count = session.exec(select(func.count()).select_from(Product).where(*filters)).one()
    products = session.exec(
        select(Product)
        .where(*filters)
        .order_by(_ORDERING[sort], col(Product.id))
        .offset(skip)
        .limit(limit)
    ).all()
    return ProductsPublic(data=[ProductPublic.model_validate(p) for p in products], count=count)


@router.get("/{product_id}", response_model=ProductPublic)
def read_product(session: SessionDep, current_user: OptionalUser, product_id: int):
    product = session.get(Product, product_id)
    is_admin = bool(current_user and current_user.is_superuser)
    if not product or (not product.is_active and not is_admin):
        raise HTTPException(status_code=404, detail="Product not found")
    return product


@router.post("/", response_model=ProductPublic, status_code=status.HTTP_201_CREATED)
def create_product(session: SessionDep, _: SuperUser, product_in: ProductCreate):
    _ensure_category_exists(session, product_in.category_id)
    product = Product.model_validate(product_in)
    session.add(product)
    session.commit()
    session.refresh(product)
    return product


@router.patch("/{product_id}", response_model=ProductPublic)
def update_product(session: SessionDep, _: SuperUser, product_id: int, product_in: ProductUpdate):
    product = session.get(Product, product_id)
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    update_data = product_in.model_dump(exclude_unset=True)
    if "category_id" in update_data:
        _ensure_category_exists(session, update_data["category_id"])
    product.sqlmodel_update(update_data, update={"updated_at": utcnow()})
    session.add(product)
    session.commit()
    session.refresh(product)
    return product


@router.delete("/{product_id}", response_model=Message)
def delete_product(session: SessionDep, _: SuperUser, product_id: int):
    """Delete a product. It is removed from carts, and past orders keep their line items.

    To take a product off sale but keep it, set `is_active` to false instead.
    """
    product = session.get(Product, product_id)
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    session.delete(product)
    session.commit()
    return Message(message="Product deleted successfully")
