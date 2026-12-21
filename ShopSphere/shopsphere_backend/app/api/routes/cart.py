from fastapi import APIRouter, HTTPException, Query
from sqlmodel import Session, col, select

from app.api.deps import CurrentUser, SessionDep
from app.models import (
    CartItem,
    CartItemAdd,
    CartItemPublic,
    CartItemUpdate,
    CartPublic,
    Product,
    User,
)
from app.models.cart import MAX_CART_QUANTITY
from app.patterns.discount import PriceBreakdown, PricingContext, PricingEngine

router = APIRouter(prefix="/cart", tags=["cart"])


def _build_cart(session: Session, user: User) -> CartPublic:
    cart_items = session.exec(
        select(CartItem).where(CartItem.user_id == user.id).order_by(col(CartItem.added_at))
    ).all()
    items = []
    for ci in cart_items:
        product = ci.product
        items.append(
            CartItemPublic(
                product_id=product.id,
                product_name=product.name,
                image_url=product.image_url,
                unit_price=product.price,
                quantity=ci.quantity,
                subtotal=round(product.price * ci.quantity, 2),
                stock=product.stock,
                is_available=product.is_active and product.stock >= ci.quantity,
            )
        )
    return CartPublic(
        items=items,
        total_items=sum(i.quantity for i in items),
        total_amount=round(sum(i.subtotal for i in items), 2),
    )


def _get_cart_item(session: Session, user: User, product_id: int) -> CartItem | None:
    return session.exec(
        select(CartItem).where(CartItem.user_id == user.id, CartItem.product_id == product_id)
    ).first()


def _check_quantity(product: Product, quantity: int) -> None:
    if quantity > MAX_CART_QUANTITY:
        raise HTTPException(
            status_code=400, detail=f"You can order at most {MAX_CART_QUANTITY} of each product"
        )
    if quantity > product.stock:
        raise HTTPException(status_code=400, detail=f"Only {product.stock} left in stock")


@router.get("/", response_model=CartPublic)
def read_cart(session: SessionDep, current_user: CurrentUser):
    return _build_cart(session, current_user)

@router.get("/pricing", response_model=PriceBreakdown)
def read_cart_pricing(
    session: SessionDep, current_user: CurrentUser, voucher_code: str | None = Query(default=None)
):
    """Price preview (Strategy pattern): member discount + voucher + shipping."""
    cart = _build_cart(session, current_user)
    return PricingEngine().calculate(
        PricingContext(cart.total_amount, current_user.member_tier, voucher_code)
    )

@router.post("/items", response_model=CartPublic)
def add_to_cart(session: SessionDep, current_user: CurrentUser, item_in: CartItemAdd):
    """Add a product to the cart. Adding one already in the cart increases its quantity."""
    product = session.get(Product, item_in.product_id)
    if not product or not product.is_active:
        raise HTTPException(status_code=404, detail="Product not found")

    cart_item = _get_cart_item(session, current_user, item_in.product_id)
    new_quantity = item_in.quantity + (cart_item.quantity if cart_item else 0)
    _check_quantity(product, new_quantity)

    if cart_item:
        cart_item.quantity = new_quantity
    else:
        cart_item = CartItem(
            user_id=current_user.id, product_id=product.id, quantity=item_in.quantity
        )
    session.add(cart_item)
    session.commit()
    return _build_cart(session, current_user)


@router.patch("/items/{product_id}", response_model=CartPublic)
def update_cart_item(
    session: SessionDep, current_user: CurrentUser, product_id: int, item_in: CartItemUpdate
):
    cart_item = _get_cart_item(session, current_user, product_id)
    if not cart_item:
        raise HTTPException(status_code=404, detail="Item is not in your cart")
    _check_quantity(cart_item.product, item_in.quantity)
    cart_item.quantity = item_in.quantity
    session.add(cart_item)
    session.commit()
    return _build_cart(session, current_user)


@router.delete("/items/{product_id}", response_model=CartPublic)
def remove_cart_item(session: SessionDep, current_user: CurrentUser, product_id: int):
    cart_item = _get_cart_item(session, current_user, product_id)
    if not cart_item:
        raise HTTPException(status_code=404, detail="Item is not in your cart")
    session.delete(cart_item)
    session.commit()
    return _build_cart(session, current_user)


@router.delete("/", response_model=CartPublic)
def clear_cart(session: SessionDep, current_user: CurrentUser):
    for cart_item in session.exec(select(CartItem).where(CartItem.user_id == current_user.id)):
        session.delete(cart_item)
    session.commit()
    return _build_cart(session, current_user)
