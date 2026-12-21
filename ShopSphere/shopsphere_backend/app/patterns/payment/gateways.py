"""PRODUCTS of the Factory Method pattern: sandbox payment gateways (no real money)."""

import uuid
from abc import ABC, abstractmethod
from dataclasses import dataclass
from enum import Enum


class PaymentMethod(str, Enum):
    card = "card"
    fpx = "fpx"
    ewallet = "ewallet"


@dataclass(frozen=True)
class PaymentResult:
    success: bool
    reference: str | None
    message: str


class PaymentGateway(ABC):
    """Product interface. Every gateway pays and refunds the same way."""

    label: str  # shown in order history, e.g. "FPX Sandbox"
    _prefix: str

    @abstractmethod
    def pay(self, order_id: int, amount: float, details: dict[str, str]) -> PaymentResult: ...

    def refund(self, reference: str, amount: float) -> PaymentResult:
        return PaymentResult(True, self._new_reference("RF"), f"Refund of RM {amount:.2f} for {reference} accepted (sandbox)")

    def _new_reference(self, prefix: str | None = None) -> str:
        return f"{prefix or self._prefix}-{uuid.uuid4().hex[:8].upper()}"


class CardGateway(PaymentGateway):
    label = "Card Sandbox"
    _prefix = "CARD"
    DECLINED_TEST_CARD = "4000000000000002"

    def pay(self, order_id: int, amount: float, details: dict[str, str]) -> PaymentResult:
        number = details.get("card_number", "").replace(" ", "")
        if not (number.isdigit() and len(number) == 16):
            return PaymentResult(False, None, "Invalid card number")
        if number == self.DECLINED_TEST_CARD:
            return PaymentResult(False, None, "Card declined (sandbox test card)")
        return PaymentResult(True, self._new_reference(), "Card payment approved (sandbox)")


class FpxGateway(PaymentGateway):
    label = "FPX Sandbox"
    _prefix = "FPX"

    def pay(self, order_id: int, amount: float, details: dict[str, str]) -> PaymentResult:
        if not details.get("bank"):
            return PaymentResult(False, None, "Please choose a bank for FPX")
        return PaymentResult(True, self._new_reference(), "FPX payment approved (sandbox)")


class EWalletGateway(PaymentGateway):
    label = "E-Wallet Sandbox"
    _prefix = "EWL"
    WALLETS = {"tng", "grabpay", "boost"}

    def pay(self, order_id: int, amount: float, details: dict[str, str]) -> PaymentResult:
        if details.get("wallet", "").lower() not in self.WALLETS:
            return PaymentResult(False, None, f"Unsupported wallet. Choose one of: {', '.join(sorted(self.WALLETS))}")
        if not details.get("phone"):
            return PaymentResult(False, None, "Phone number is required for e-wallet payment")
        return PaymentResult(True, self._new_reference(), "E-wallet payment approved (sandbox)")
