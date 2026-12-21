"""OBSERVER pattern - subject side.

The order workflow (crud/order.py) only calls notify(). It does not know about
emails, stock, loyalty points or history. Each of those is an observer that can
be attached or removed independently.
"""

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Any

from app.models.order import Order, OrderStatus


@dataclass
class OrderEvent:
    session: Any  # sqlmodel.Session; observers add changes, the caller commits once
    order: Order
    old_status: OrderStatus | None  # None when the order has just been created
    new_status: OrderStatus
    actor: str  # who caused it, e.g. "Customer #3", "Admin", "FPX Sandbox"
    note: str | None = None
    notes: list[str] = field(default_factory=list)  # extra notes added by observers


class OrderObserver(ABC):
    @abstractmethod
    def update(self, event: OrderEvent) -> None: ...


class OrderSubject:
    def __init__(self) -> None:
        self._observers: list[OrderObserver] = []

    def attach(self, observer: OrderObserver) -> None:
        if observer not in self._observers:
            self._observers.append(observer)

    def detach(self, observer: OrderObserver) -> None:
        self._observers.remove(observer)

    def notify(self, event: OrderEvent) -> None:
        for observer in list(self._observers):
            observer.update(event)
