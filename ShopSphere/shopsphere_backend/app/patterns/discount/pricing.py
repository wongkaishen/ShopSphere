"""Context of the Strategy pattern: applies every discount strategy, then shipping."""

from collections.abc import Sequence

from pydantic import BaseModel

from app.patterns.discount.strategies import (
    DiscountLine,
    DiscountStrategy,
    MemberTierDiscount,
    PricingContext,
    VoucherDiscount,
)

FREE_SHIPPING_THRESHOLD = 150.0  # BR5
FLAT_SHIPPING_FEE = 8.0


class PriceBreakdown(BaseModel):
    """Same shape as PriceBreakdownView in the frontend (lib/shop.ts)."""

    subtotal: float
    discounts: list[DiscountLine]
    discount_total: float
    shipping_fee: float
    total: float
    applied_voucher: str | None = None
    voucher_message: str | None = None
    member_tier: str = "NONE"


class PricingEngine:
    def __init__(self, strategies: Sequence[DiscountStrategy] | None = None) -> None:
        # Strategies are injected, so tests/other rules can swap them freely.
        self._strategies = (
            list(strategies) if strategies is not None else [MemberTierDiscount(), VoucherDiscount()]
        )

    def calculate(self, ctx: PricingContext) -> PriceBreakdown:
        subtotal = round(max(0.0, ctx.subtotal), 2)
        ctx = PricingContext(subtotal, ctx.member_tier, ctx.voucher_code)

        lines: list[DiscountLine] = []
        message: str | None = None
        applied: str | None = None
        for strategy in self._strategies:
            result = strategy.calculate(ctx)
            if result.line:
                lines.append(result.line)
            if result.message:
                message = result.message
            if result.applied_voucher:
                applied = result.applied_voucher

        discount_total = round(min(sum(line.amount for line in lines), subtotal), 2)  # never below RM 0
        after_discount = round(subtotal - discount_total, 2)
        shipping = 0.0 if after_discount == 0 or after_discount >= FREE_SHIPPING_THRESHOLD else FLAT_SHIPPING_FEE

        return PriceBreakdown(
            subtotal=subtotal,
            discounts=lines,
            discount_total=discount_total,
            shipping_fee=shipping,
            total=round(after_discount + shipping, 2),
            applied_voucher=applied,
            voucher_message=message,
            member_tier=ctx.member_tier,
        )
