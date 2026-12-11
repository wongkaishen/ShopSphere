from sqlmodel import Session, select

from app.models import CartItem, Order, OrderItem, OrderStatus, User, utcnow


class OrderError(Exception):
    """A checkout or status change that breaks a business rule (shown to the user as 400)."""


def create_order_from_cart(*, session: Session, user: User, shipping_address: str) -> Order:
    """Turn the user's cart into an order, take the items out of stock and empty the cart."""
    cart_items = session.exec(select(CartItem).where(CartItem.user_id == user.id)).all()
    if not cart_items:
        raise OrderError("Your cart is empty")

    # Check everything first so a failed checkout changes nothing
    for cart_item in cart_items:
        product = cart_item.product
        if not product.is_active:
            raise OrderError(f"'{product.name}' is no longer available")
        if product.stock < cart_item.quantity:
            raise OrderError(f"Only {product.stock} of '{product.name}' left in stock")

    order = Order(user_id=user.id, shipping_address=shipping_address)
    total = 0.0
    for cart_item in cart_items:
        product = cart_item.product
        product.stock -= cart_item.quantity
        product.updated_at = utcnow()
        order.items.append(
            OrderItem(
                product_id=product.id,
                product_name=product.name,
                unit_price=product.price,
                quantity=cart_item.quantity,
            )
        )
        total += product.price * cart_item.quantity
        session.delete(cart_item)

    order.total_amount = round(total, 2)
    session.add(order)
    session.commit()
    session.refresh(order)
    return order


def cancel_order(*, session: Session, order: Order) -> Order:
    """Cancel an order that has not shipped yet and put its items back in stock."""
    if order.status == OrderStatus.cancelled:
        raise OrderError("Order is already cancelled")
    if order.status in (OrderStatus.shipped, OrderStatus.delivered):
        raise OrderError(f"Order has already been {order.status.value} and cannot be cancelled")

    for item in order.items:
        if item.product is not None:  # product may have been deleted since
            item.product.stock += item.quantity
            item.product.updated_at = utcnow()

    order.status = OrderStatus.cancelled
    order.updated_at = utcnow()
    session.add(order)
    session.commit()
    session.refresh(order)
    return order


def update_order_status(*, session: Session, order: Order, status: OrderStatus) -> Order:
    if status == OrderStatus.cancelled:
        return cancel_order(session=session, order=order)
    if order.status == OrderStatus.cancelled:
        raise OrderError("Cancelled orders cannot be changed")

    order.status = status
    order.updated_at = utcnow()
    session.add(order)
    session.commit()
    session.refresh(order)
    return order
