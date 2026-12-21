"""Initial schema

Revision ID: 0001
Revises:
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None

STATUSES = ("pending", "paid", "shipped", "delivered", "cancelled")


def _fk(target: str, ondelete: str) -> sa.ForeignKey:
    return sa.ForeignKey(target, ondelete=ondelete)


def upgrade() -> None:
    op.create_table(
        "category",
        sa.Column("name", sa.String(100), nullable=False),
        sa.Column("description", sa.String(500)),
        sa.Column("id", sa.Integer, primary_key=True),
    )
    op.create_index("ix_category_name", "category", ["name"], unique=True)

    op.create_table(
        "user",
        sa.Column("email", sa.String(255), nullable=False),
        sa.Column("full_name", sa.String(255)),
        sa.Column("is_active", sa.Boolean, nullable=False),
        sa.Column("is_superuser", sa.Boolean, nullable=False),
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("hashed_password", sa.String, nullable=False),
        sa.Column("created_at", sa.DateTime, nullable=False),
    )
    op.create_index("ix_user_email", "user", ["email"], unique=True)

    op.create_table(
        "orders",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("user_id", sa.Integer, _fk("user.id", "CASCADE"), nullable=False),
        sa.Column("status", sa.Enum(*STATUSES, name="orderstatus"), nullable=False),
        sa.Column("total_amount", sa.Float, nullable=False),
        sa.Column("shipping_address", sa.String(500), nullable=False),
        sa.Column("created_at", sa.DateTime, nullable=False),
        sa.Column("updated_at", sa.DateTime, nullable=False),
    )
    op.create_index("ix_orders_user_id", "orders", ["user_id"])

    op.create_table(
        "product",
        sa.Column("name", sa.String(255), nullable=False),
        sa.Column("description", sa.String(2000)),
        sa.Column("price", sa.Float, nullable=False),
        sa.Column("stock", sa.Integer, nullable=False),
        sa.Column("image_url", sa.String(500)),
        sa.Column("is_active", sa.Boolean, nullable=False),
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("category_id", sa.Integer, _fk("category.id", "SET NULL")),
        sa.Column("created_at", sa.DateTime, nullable=False),
        sa.Column("updated_at", sa.DateTime, nullable=False),
    )
    op.create_index("ix_product_name", "product", ["name"])
    op.create_index("ix_product_category_id", "product", ["category_id"])

    op.create_table(
        "cartitem",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("user_id", sa.Integer, _fk("user.id", "CASCADE"), nullable=False),
        sa.Column("product_id", sa.Integer, _fk("product.id", "CASCADE"), nullable=False),
        sa.Column("quantity", sa.Integer, nullable=False),
        sa.Column("added_at", sa.DateTime, nullable=False),
        sa.UniqueConstraint("user_id", "product_id"),
    )
    op.create_index("ix_cartitem_user_id", "cartitem", ["user_id"])

    op.create_table(
        "order_item",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("order_id", sa.Integer, _fk("orders.id", "CASCADE")),
        sa.Column("product_id", sa.Integer, _fk("product.id", "SET NULL")),
        sa.Column("product_name", sa.String(255), nullable=False),
        sa.Column("unit_price", sa.Float, nullable=False),
        sa.Column("quantity", sa.Integer, nullable=False),
    )
    op.create_index("ix_order_item_order_id", "order_item", ["order_id"])

    # PostgreSQL already has the enum type from the orders table above
    status = sa.Enum(*STATUSES, name="orderstatus").with_variant(
        postgresql.ENUM(*STATUSES, name="orderstatus", create_type=False), "postgresql"
    )
    op.create_table(
        "order_status_history",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("order_id", sa.Integer, _fk("orders.id", "CASCADE"), nullable=False),
        sa.Column("from_status", sa.String(20)),
        sa.Column("to_status", status, nullable=False),
        sa.Column("changed_by_label", sa.String(100), nullable=False),
        sa.Column("changed_at", sa.DateTime, nullable=False),
        sa.Column("note", sa.String(500)),
    )
    op.create_index("ix_order_status_history_order_id", "order_status_history", ["order_id"])


def downgrade() -> None:
    for table in (
        "order_status_history", "order_item", "cartitem", "product", "orders", "user", "category",
    ):
        op.drop_table(table)
    sa.Enum(name="orderstatus").drop(op.get_bind(), checkfirst=True)
