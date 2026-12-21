from app.patterns.order_events.observers import (
    EmailNotificationObserver,
    LoyaltyObserver,
    RefundObserver,
    StatusHistoryObserver,
    StockObserver,
)
from app.patterns.order_events.subject import OrderEvent, OrderObserver, OrderSubject


def create_order_subject() -> OrderSubject:
    """Build a subject with the standard observers.

    A new instance each call on purpose: the project must not use Singleton.
    Order matters: observers that add notes run before the history observer.
    """
    subject = OrderSubject()
    subject.attach(StockObserver())
    subject.attach(RefundObserver())
    subject.attach(LoyaltyObserver())
    subject.attach(StatusHistoryObserver())
    subject.attach(EmailNotificationObserver())
    return subject


__all__ = ["OrderEvent", "OrderObserver", "OrderSubject", "create_order_subject"]
