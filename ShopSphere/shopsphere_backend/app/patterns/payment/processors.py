"""FACTORY METHOD pattern - payment gateways.

PaymentProcessor (creator) declares the factory method create_gateway() and
uses its product in the shared workflow. Each concrete processor decides which
gateway to create. Checkout code only talks to PaymentProcessor, so adding a
new payment method never changes the checkout logic.
"""

from abc import ABC, abstractmethod

from app.patterns.payment.gateways import (
    CardGateway,
    EWalletGateway,
    FpxGateway,
    PaymentGateway,
    PaymentMethod,
    PaymentResult,
)


class PaymentProcessor(ABC):
    @abstractmethod
    def create_gateway(self) -> PaymentGateway:
        """The factory method."""

    def process_payment(self, order_id: int, amount: float, details: dict[str, str]) -> tuple[PaymentResult, str]:
        gateway = self.create_gateway()
        return gateway.pay(order_id, amount, details), gateway.label

    def process_refund(self, reference: str, amount: float) -> PaymentResult:
        return self.create_gateway().refund(reference, amount)


class CardPaymentProcessor(PaymentProcessor):
    def create_gateway(self) -> PaymentGateway:
        return CardGateway()


class FpxPaymentProcessor(PaymentProcessor):
    def create_gateway(self) -> PaymentGateway:
        return FpxGateway()


class EWalletPaymentProcessor(PaymentProcessor):
    def create_gateway(self) -> PaymentGateway:
        return EWalletGateway()


_PROCESSORS: dict[PaymentMethod, type[PaymentProcessor]] = {
    PaymentMethod.card: CardPaymentProcessor,
    PaymentMethod.fpx: FpxPaymentProcessor,
    PaymentMethod.ewallet: EWalletPaymentProcessor,
}


def get_payment_processor(method: PaymentMethod | str) -> PaymentProcessor:
    """Pick the concrete creator for a payment method."""
    try:
        return _PROCESSORS[PaymentMethod(method)]()
    except (ValueError, KeyError):
        raise ValueError(f"Unsupported payment method: {method}") from None
