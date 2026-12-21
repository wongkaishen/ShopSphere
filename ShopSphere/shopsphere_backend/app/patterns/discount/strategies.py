"""STRATEGY pattern - discount rules.

Each discount rule is a interchangeable strategy behind one interface. The
PricingEngine (the context) does not know which rules exist, so a new rule
(e.g. a flash sale) is a new class and one line in the engine, with no change
to the existing ones (Open/Closed Principle).
"""

from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Literal

from pydantic import BaseModel


def format_rm(value: float) -> str:
    return f"RM {value:.2f}"


@dataclass(frozen=True)
class PricingContext:
    subtotal: float
    member_tier: str = "NONE"  # NONE | SILVER | GOLD
    voucher_code: str | None = None


class DiscountLine(BaseModel):
    label: str
    amount: float


class DiscountResult(BaseModel):
    line: DiscountLine | None = None
    message: str | None = None
    applied_voucher: str | None = None


class DiscountStrategy(ABC):
    """Strategy interface."""

    @abstractmethod
    def calculate(self, ctx: PricingContext) -> DiscountResult: ...


class MemberTierDiscount(DiscountStrategy):
    """BR4: Silver 5%, Gold 10%."""

    RATES = {"SILVER": 0.05, "GOLD": 0.10}

    def calculate(self, ctx: PricingContext) -> DiscountResult:
        rate = self.RATES.get(ctx.member_tier)
        if not rate or ctx.subtotal <= 0:
            return DiscountResult()
        return DiscountResult(
            line=DiscountLine(
                label=f"Member discount ({ctx.member_tier} {int(rate * 100)}%)",
                amount=round(ctx.subtotal * rate, 2),
            )
        )


@dataclass(frozen=True)
class VoucherRule:
    code: str
    kind: Literal["FIXED", "PERCENT"]
    value: float
    min_spend: float
    max_discount: float | None = None


VOUCHERS: dict[str, VoucherRule] = {
    "RAYA10": VoucherRule("RAYA10", "FIXED", 10.0, 100.0),
    "SAVE15": VoucherRule("SAVE15", "FIXED", 15.0, 120.0),
    "VIP10": VoucherRule("VIP10", "PERCENT", 0.10, 50.0, max_discount=30.0),
}


class VoucherDiscount(DiscountStrategy):
    """BR3: one voucher code per order (the context carries a single code)."""

    def __init__(self, vouchers: dict[str, VoucherRule] | None = None) -> None:
        self._vouchers = vouchers if vouchers is not None else VOUCHERS

    def calculate(self, ctx: PricingContext) -> DiscountResult:
        code = (ctx.voucher_code or "").strip().upper()
        if not code:
            return DiscountResult()
        rule = self._vouchers.get(code)
        if rule is None:
            names = ", ".join(self._vouchers)
            return DiscountResult(message=f'Voucher "{code}" is invalid. Try {names}.')
        if ctx.subtotal < rule.min_spend:
            return DiscountResult(
                message=f"Voucher {rule.code} requires a minimum subtotal of {format_rm(rule.min_spend)}."
            )
        if rule.kind == "FIXED":
            amount = rule.value
        else:
            amount = min(
                round(ctx.subtotal * rule.value, 2),
                rule.max_discount if rule.max_discount is not None else float("inf"),
            )
        return DiscountResult(
            line=DiscountLine(label=f"Voucher {rule.code}", amount=round(amount, 2)),
            message=f"Applied voucher {rule.code}.",
            applied_voucher=rule.code,
        )
