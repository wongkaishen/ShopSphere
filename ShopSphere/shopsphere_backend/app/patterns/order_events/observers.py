"""OBSERVER pattern - concrete observers."""

import logging

from sqlalchemy import func

from app.models.common import utcnow
from app.models.order import OrderStatus, OrderStatusHistory
from app.models.product import Product
from app.models.user import User
from app.patterns.order_events.subject import OrderEvent, OrderObserver
from app.patterns.payment import get_payment_processor

logger = logging.getLogger(__name__)


class StockObserver(OrderObserver):
    """Cancelled order -> reserved stock goes back (BR2, BR6, BR8)."""

    def update(self, event: OrderEvent) -> None:
        if event.new_status != OrderStatus.cancelled:
            return
        for item in event.order.items:
            if item.product is not None:  # product may have been deleted since
                # Added in SQL, so it can't overwrite a sale happening at the same time
                item.product.stock = Product.stock + item.quantity
                item.product.updated_at = utcnow()
        event.notes.append("Reserved stock released.")


class RefundObserver(OrderObserver):
    """BR8: cancelling a paid order triggers a refund request."""

    def update(self, event: OrderEvent) -> None:
        if not (event.old_status == OrderStatus.paid and event.new_status == OrderStatus.cancelled):
            return
        order = event.order
        if order.payment_method and order.payment_reference:
            result = get_payment_processor(order.payment_method).process_refund(
                order.payment_reference, order.total_amount
            )
            event.notes.append(f"Refund requested (Ref: {result.reference}).")
        else:
            event.notes.append("Refund requested (no gateway payment on record).")


class LoyaltyObserver(OrderObserver):
    """BR9: 1 point per RM 1 spent, credited on delivery. Also feeds member tier (BR4)."""

    def update(self, event: OrderEvent) -> None:
        if event.new_status != OrderStatus.delivered:
            return
        user = event.order.user
        points = int(event.order.total_amount)
        user.loyalty_points = User.loyalty_points + points
        user.lifetime_spend = func.round(User.lifetime_spend + event.order.total_amount, 2)
        event.notes.append(f"Loyalty points credited on delivery (+{points}).")


class StatusHistoryObserver(OrderObserver):
    """Writes the audit trail shown on the order tracking page."""

    def update(self, event: OrderEvent) -> None:
        text = " ".join(part for part in [event.note, *event.notes] if part) or None
        event.session.add(
            OrderStatusHistory(
                order_id=event.order.id,
                from_status=event.old_status.value if event.old_status else None,
                to_status=event.new_status,
                changed_by_label=event.actor,
                note=text,
            )
        )


class EmailNotificationObserver(OrderObserver):
    """Simulated email service: writes to the console log instead of sending."""

    SUBJECTS = {
        OrderStatus.pending: "We received your order",
        OrderStatus.paid: "Payment confirmed",
        OrderStatus.shipped: "Your order is on its way",
        OrderStatus.delivered: "Your order was delivered",
        OrderStatus.cancelled: "Your order was cancelled",
    }

    def update(self, event: OrderEvent) -> None:
        order = event.order
        logger.info(
            "[EMAIL] to=%s subject='%s - Order #%s' status=%s",
            order.user.email,
            self.SUBJECTS[event.new_status],
            order.id,
            event.new_status.value,
        )
