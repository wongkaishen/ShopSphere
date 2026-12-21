from datetime import timedelta

from sqlmodel import Session, col, delete, select, update

from app.models import CartItem, Order, OrderItem, OrderStatus, Product, User, utcnow
from app.patterns.discount import PricingContext, PricingEngine
from app.patterns.order_events import OrderEvent, create_order_subject
from app.patterns.payment import PaymentMethod, get_payment_processor

UNPAID_ORDER_TIMEOUT = timedelta(minutes=30)  # BR6

# BR7: status only moves forward; cancelling only from pending or paid
ALLOWED_TRANSITIONS: dict[OrderStatus, set[OrderStatus]] = {
    OrderStatus.pending: {OrderStatus.paid, OrderStatus.cancelled},
    OrderStatus.paid: {OrderStatus.shipped, OrderStatus.cancelled},
    OrderStatus.shipped: {OrderStatus.delivered},
    OrderStatus.delivered: set(),
    OrderStatus.cancelled: set(),
}


class OrderError(Exception):
    """A checkout or status change that breaks a business rule (shown to the user as 400)."""


def _transition(
    *, session: Session, order: Order, new_status: OrderStatus, actor: str, note: str | None = None
) -> Order:
    """Single place where an order changes status. Side effects belong to the observers."""
    old = order.status
    if old == new_status == OrderStatus.cancelled:
        raise OrderError("Order is already cancelled")
    if old == OrderStatus.cancelled:
        raise OrderError("Cancelled orders cannot be changed")
    if new_status == OrderStatus.cancelled and old in (OrderStatus.shipped, OrderStatus.delivered):
        raise OrderError(f"Order has already been {old.value} and cannot be cancelled")
    if new_status not in ALLOWED_TRANSITIONS[old]:
        raise OrderError(f"Order cannot move from {old.value} to {new_status.value}")

    # Only succeeds if nobody else changed the status since we read it, so two
    # simultaneous cancels (or a payment and a cancel) can't both take effect.
    session.add(order)
    changed = session.exec(
        update(Order)
        .where(col(Order.id) == order.id, col(Order.status) == old)
        .values(status=new_status, updated_at=utcnow())
    )
    if changed.rowcount != 1:
        session.rollback()
        raise OrderError("This order was just updated. Please refresh and try again.")
    create_order_subject().notify(  # Observer pattern
        OrderEvent(
            session=session, order=order, old_status=old, new_status=new_status, actor=actor, note=note
        )
    )
    session.commit()  # status, stock, loyalty and history are saved together
    session.refresh(order)
    return order


def create_order_from_cart(
    *, session: Session, user: User, shipping_address: str, voucher_code: str | None = None
) -> Order:
    """Turn the user's cart into a pending order, reserve stock (BR2) and empty the cart."""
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

    subtotal = round(sum(ci.product.price * ci.quantity for ci in cart_items), 2)
    breakdown = PricingEngine().calculate(  # Strategy pattern
        PricingContext(subtotal=subtotal, member_tier=user.member_tier, voucher_code=voucher_code)
    )
    if voucher_code and voucher_code.strip() and breakdown.applied_voucher is None:
        raise OrderError(breakdown.voucher_message or "Voucher could not be applied")

    order = Order(
        user_id=user.id,
        shipping_address=shipping_address,
        subtotal=breakdown.subtotal,
        discount_total=breakdown.discount_total,
        shipping_fee=breakdown.shipping_fee,
        total_amount=breakdown.total,
        voucher_code=breakdown.applied_voucher,
    )
    # Take the stock in the database itself: the condition makes it impossible for
    # two simultaneous checkouts to sell the same unit. Fixed order avoids deadlocks.
    for cart_item in sorted(cart_items, key=lambda ci: ci.product_id):
        product = cart_item.product
        reserved = session.exec(
            update(Product)
            .where(col(Product.id) == product.id, col(Product.stock) >= cart_item.quantity)
            .values(stock=col(Product.stock) - cart_item.quantity, updated_at=utcnow())
            .execution_options(synchronize_session=False)
        )
        if reserved.rowcount != 1:
            name = product.name
            session.rollback()
            raise OrderError(f"'{name}' has just sold out or has too few left in stock")
        order.items.append(
            OrderItem(
                product_id=product.id,
                product_name=product.name,
                unit_price=product.price,
                quantity=cart_item.quantity,
            )
        )

    emptied = session.exec(
        delete(CartItem)
        .where(col(CartItem.id).in_([ci.id for ci in cart_items]))
        .execution_options(synchronize_session=False)
    )
    if emptied.rowcount != len(cart_items):  # the same cart was checked out twice at once
        session.rollback()
        raise OrderError("Your cart has just changed. Please review it and try again.")

    session.add(order)
    session.flush()  # gives the order an id for the history row
    create_order_subject().notify(
        OrderEvent(
            session=session,
            order=order,
            old_status=None,
            new_status=OrderStatus.pending,
            actor=f"Customer #{user.id}",
            note="Order placed; stock reserved. Unpaid orders auto-cancel after 30 minutes.",
        )
    )
    session.commit()
    session.refresh(order)
    return order


def pay_order(*, session: Session, order: Order, method: PaymentMethod, details: dict[str, str]) -> Order:
    """Pay a pending order through the gateway chosen by the Factory Method."""
    if order.status != OrderStatus.pending:
        raise OrderError(f"Only pending orders can be paid (this order is {order.status.value})")

    processor = get_payment_processor(method)  # Factory Method pattern
    result, gateway_label = processor.process_payment(order.id, order.total_amount, details)
    if not result.success:
        raise OrderError(result.message)

    order.payment_method = method.value
    order.payment_reference = result.reference
    amount = order.total_amount
    try:
        return _transition(
            session=session,
            order=order,
            new_status=OrderStatus.paid,
            actor=gateway_label,
            note=f"Payment confirmed (Ref: {result.reference}).",
        )
    except OrderError:  # cancelled or expired while the gateway was charging
        processor.process_refund(result.reference, amount)
        raise


def cancel_order(
    *, session: Session, order: Order, actor: str = "Customer", note: str | None = None
) -> Order:
    """Cancel an order that has not shipped yet (BR8). Observers restore stock and request refunds."""
    return _transition(session=session, order=order, new_status=OrderStatus.cancelled, actor=actor, note=note)


def update_order_status(*, session: Session, order: Order, status: OrderStatus, actor: str = "Admin") -> Order:
    return _transition(session=session, order=order, new_status=status, actor=actor)


def expire_unpaid_orders(session: Session) -> int:
    """BR6: cancel pending orders older than 30 minutes. Runs every minute (app/main.py) and when orders are read."""
    cutoff = utcnow() - UNPAID_ORDER_TIMEOUT
    stale = session.exec(
        select(Order).where(col(Order.status) == OrderStatus.pending, col(Order.created_at) < cutoff)
    ).all()
    expired = 0
    for order in stale:
        try:
            _transition(
                session=session,
                order=order,
                new_status=OrderStatus.cancelled,
                actor="System",
                note="Unpaid for 30 minutes; order cancelled automatically.",
            )
            expired += 1
        except OrderError:
            continue  # paid or cancelled by someone else in the meantime
    return expired
