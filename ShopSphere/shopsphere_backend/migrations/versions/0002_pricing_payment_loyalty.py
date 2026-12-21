"""Order pricing and payment columns, loyalty columns on user

Revision ID: 0002
Revises: 0001
"""

import sqlalchemy as sa
from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    for name in ("subtotal", "discount_total", "shipping_fee"):
        op.add_column("orders", sa.Column(name, sa.Float, nullable=False, server_default="0"))
    op.execute("UPDATE orders SET subtotal = total_amount")  # had no discount or shipping yet
    op.add_column("orders", sa.Column("voucher_code", sa.String(50)))
    op.add_column("orders", sa.Column("payment_method", sa.String(20)))
    op.add_column("orders", sa.Column("payment_reference", sa.String(100)))
    op.add_column("user", sa.Column("lifetime_spend", sa.Float, nullable=False, server_default="0"))
    op.add_column("user", sa.Column("loyalty_points", sa.Integer, nullable=False, server_default="0"))


def downgrade() -> None:
    for name in ("loyalty_points", "lifetime_spend"):
        op.drop_column("user", name)
    for name in (
        "payment_reference", "payment_method", "voucher_code",
        "shipping_fee", "discount_total", "subtotal",
    ):
        op.drop_column("orders", name)
