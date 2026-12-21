"""Exact money columns, lower-case emails, orders outlive their account, new indexes

Revision ID: 0003
Revises: 0002
"""

import sqlalchemy as sa
from alembic import op

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None

MONEY = sa.Numeric(10, 2)
# PostgreSQL's default name. SQLite leaves foreign keys unnamed, so give them the same one
NAMING = {"fk": "%(table_name)s_%(column_0_name)s_fkey"}
ORDER_MONEY = ("subtotal", "discount_total", "shipping_fee", "total_amount")


def _change(old: sa.types.TypeEngine, new: sa.types.TypeEngine, *, keep_orders: bool) -> None:
    def retype(batch, column: str) -> None:
        batch.alter_column(column, existing_type=old, type_=new, existing_nullable=False)

    for table, column in (("product", "price"), ("order_item", "unit_price"), ("user", "lifetime_spend")):
        with op.batch_alter_table(table) as batch:
            retype(batch, column)
    with op.batch_alter_table("orders", naming_convention=NAMING) as batch:
        for column in ORDER_MONEY:
            retype(batch, column)
        batch.alter_column("user_id", existing_type=sa.Integer, nullable=keep_orders)
        batch.drop_constraint("orders_user_id_fkey", type_="foreignkey")
        batch.create_foreign_key(
            "orders_user_id_fkey", "user", ["user_id"], ["id"],
            ondelete="SET NULL" if keep_orders else "CASCADE",
        )


def upgrade() -> None:
    _change(sa.Float(), MONEY, keep_orders=True)
    op.create_index("ix_orders_status", "orders", ["status"])
    op.create_index("ix_order_item_product_id", "order_item", ["product_id"])
    # If two accounts differ only by case, both are left alone for an admin to sort out
    op.execute(
        'UPDATE "user" SET email = lower(email) WHERE email <> lower(email) AND NOT EXISTS ('
        'SELECT 1 FROM "user" AS other WHERE other.id <> "user".id '
        'AND lower(other.email) = lower("user".email))'
    )


def downgrade() -> None:
    op.drop_index("ix_order_item_product_id", "order_item")
    op.drop_index("ix_orders_status", "orders")
    op.execute("DELETE FROM orders WHERE user_id IS NULL")
    _change(MONEY, sa.Float(), keep_orders=False)
