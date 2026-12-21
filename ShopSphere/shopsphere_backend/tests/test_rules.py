"""Business rules and regressions: stock, pricing, refunds, expiry, accounts, validation."""

import uuid
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlmodel import Session, select

from app.core.config import Settings
from app.core.db import engine
from app.crud import order as crud_order
from app.models import Order, OrderItem, Product, User, utcnow
from app.patterns.discount import PricingContext, PricingEngine
from tests.conftest import API, login

ADDRESS = {"shipping_address": "1 Test Street, KL"}
CARD = {"method": "card", "details": {"card_number": "4111 1111 1111 1111"}}


def make_product(client: TestClient, admin_headers: dict, **overrides) -> dict:
    body = {"name": "Widget", "price": 10, "stock": 5} | overrides
    r = client.post(f"{API}/products/", json=body, headers=admin_headers)
    assert r.status_code == 201, r.text
    return r.json()


def add(client: TestClient, headers: dict, product: dict, quantity: int = 1):
    return client.post(f"{API}/cart/items", headers=headers,
                       json={"product_id": product["id"], "quantity": quantity})


def place(client: TestClient, headers: dict, product: dict, quantity: int = 1, **extra) -> dict:
    assert add(client, headers, product, quantity).status_code == 200
    r = client.post(f"{API}/orders/", json=ADDRESS | extra, headers=headers)
    assert r.status_code == 201, r.text
    return r.json()


def stock(client: TestClient, product: dict) -> int:
    return client.get(f"{API}/products/{product['id']}").json()["stock"]


def new_user(client: TestClient) -> tuple[str, dict]:
    email = f"rule-{uuid.uuid4().hex[:8]}@test.com"
    body = {"email": email, "password": "password123"}
    assert client.post(f"{API}/users/signup", json=body).status_code == 201
    return email, login(client, email, "password123")


# ---------- Stock under concurrency ----------
def test_last_item_cannot_be_sold_twice(client, admin_headers, monkeypatch) -> None:
    product = make_product(client, admin_headers, stock=1)
    first, h1 = new_user(client)
    second, h2 = new_user(client)
    add(client, h1, product)
    add(client, h2, product)

    def checkout(email: str) -> None:
        with Session(engine) as session:
            user = session.exec(select(User).where(User.email == email)).one()
            crud_order.create_order_from_cart(
                session=session, user=user, shipping_address="1 Test Street"
            )

    # Let the second buyer check out after the first passed the stock check
    original = PricingEngine.calculate
    pending = [second]

    def interleaved(self, ctx):
        if pending:
            checkout(pending.pop())
        return original(self, ctx)

    monkeypatch.setattr(PricingEngine, "calculate", interleaved)
    with pytest.raises(crud_order.OrderError):
        checkout(first)

    assert stock(client, product) == 0
    with Session(engine) as session:
        sold = session.exec(select(OrderItem).where(OrderItem.product_id == product["id"])).all()
    assert len(sold) == 1
    # The failed checkout changed nothing: the item is still in the first buyer's cart
    assert client.get(f"{API}/cart/", headers=h1).json()["total_items"] == 1


def test_same_cart_cannot_be_ordered_twice(client, admin_headers, monkeypatch) -> None:
    product = make_product(client, admin_headers, stock=5)
    email, headers = new_user(client)
    add(client, headers, product)

    def checkout() -> None:
        with Session(engine) as session:
            user = session.exec(select(User).where(User.email == email)).one()
            crud_order.create_order_from_cart(
                session=session, user=user, shipping_address="1 Test Street"
            )

    original = PricingEngine.calculate
    pending = [1]

    def interleaved(self, ctx):
        if pending:
            pending.pop()
            checkout()
        return original(self, ctx)

    monkeypatch.setattr(PricingEngine, "calculate", interleaved)
    with pytest.raises(crud_order.OrderError):
        checkout()
    assert stock(client, product) == 4
    assert client.get(f"{API}/orders/", headers=headers).json()["count"] == 1


def test_stale_cancel_does_not_restore_stock_twice(client, admin_headers, user_headers) -> None:
    product = make_product(client, admin_headers, stock=5)
    order = place(client, user_headers, product, 2)
    with Session(engine) as session:
        stale = session.get(Order, order["id"])
        assert stale.status == "pending"
        r = client.post(f"{API}/orders/{order['id']}/cancel", headers=user_headers)
        assert r.status_code == 200
        with pytest.raises(crud_order.OrderError):
            crud_order.cancel_order(session=session, order=stale)
    assert stock(client, product) == 5


# ---------- Pricing ----------
@pytest.mark.parametrize(
    ("subtotal", "tier", "voucher", "discount", "shipping", "total"),
    [
        (100, "NONE", None, 0, 8, 108),
        (150, "NONE", None, 0, 0, 150),
        (200, "SILVER", None, 10, 0, 190),
        (200, "GOLD", None, 20, 0, 180),
        (155, "NONE", "RAYA10", 10, 8, 153),  # free shipping is judged after the discount
        (120, "NONE", "save15", 15, 8, 113),  # code is case-insensitive
        (1000, "NONE", "VIP10", 30, 0, 970),  # capped at RM 30
        (200, "GOLD", "RAYA10", 30, 0, 170),
    ],
)
def test_pricing(subtotal, tier, voucher, discount, shipping, total) -> None:
    result = PricingEngine().calculate(PricingContext(subtotal, tier, voucher))
    assert (result.discount_total, result.shipping_fee, result.total) == (discount, shipping, total)


def test_voucher_below_minimum_or_unknown_is_rejected(client, admin_headers, user_headers) -> None:
    product = make_product(client, admin_headers, price=20)
    add(client, user_headers, product)
    for code in ("RAYA10", "NOPE"):
        r = client.post(f"{API}/orders/", json=ADDRESS | {"voucher_code": code},
                        headers=user_headers)
        assert r.status_code == 400
    assert stock(client, product) == 5


# ---------- Payment, refund, loyalty ----------
def test_declined_card_leaves_order_pending(client, admin_headers, user_headers) -> None:
    order = place(client, user_headers, make_product(client, admin_headers))
    body = {"method": "card", "details": {"card_number": "4000000000000002"}}
    r = client.post(f"{API}/orders/{order['id']}/pay", json=body, headers=user_headers)
    assert r.status_code == 400
    r = client.get(f"{API}/orders/{order['id']}", headers=user_headers)
    assert r.json()["status"] == "pending"


def test_cancelling_paid_order_requests_refund(client, admin_headers, user_headers) -> None:
    product = make_product(client, admin_headers)
    order = place(client, user_headers, product)
    client.post(f"{API}/orders/{order['id']}/pay", json=CARD, headers=user_headers)
    r = client.post(f"{API}/orders/{order['id']}/cancel", headers=user_headers)
    assert "Refund requested (Ref: RF-" in r.json()["history"][-1]["note"]
    assert stock(client, product) == 5


def test_delivery_credits_spend_points_and_tier(client, admin_headers, user_headers) -> None:
    order = place(client, user_headers, make_product(client, admin_headers, price=600.5))
    client.post(f"{API}/orders/{order['id']}/pay", json=CARD, headers=user_headers)
    for status in ("shipped", "delivered"):
        r = client.patch(f"{API}/orders/{order['id']}/status", json={"status": status},
                         headers=admin_headers)
        assert r.status_code == 200, r.text
    me = client.get(f"{API}/users/me", headers=user_headers).json()
    assert (me["lifetime_spend"], me["loyalty_points"], me["member_tier"]) == (600.5, 600, "SILVER")


def test_expiry_cancels_only_stale_unpaid_orders(client, admin_headers, user_headers) -> None:
    product = make_product(client, admin_headers, stock=5)
    old = place(client, user_headers, product)
    fresh = place(client, user_headers, product)
    with Session(engine) as session:
        order = session.get(Order, old["id"])
        order.created_at = utcnow() - timedelta(minutes=31)
        session.add(order)
        session.commit()
        assert crud_order.expire_unpaid_orders(session) == 1
        assert session.get(Order, old["id"]).status == "cancelled"
        assert session.get(Order, fresh["id"]).status == "pending"
    assert stock(client, product) == 4


# ---------- Accounts ----------
def test_email_is_case_insensitive(client) -> None:
    name = uuid.uuid4().hex[:8]
    body = {"email": f"Mixed-{name}@Test.com", "password": "password123"}
    r = client.post(f"{API}/users/signup", json=body)
    assert r.json()["email"] == f"mixed-{name}@test.com"
    body["email"] = f"mixed-{name}@test.com"
    assert client.post(f"{API}/users/signup", json=body).status_code == 400
    login(client, f"MIXED-{name}@TEST.com", "password123")


def test_deleting_account_releases_stock_and_keeps_orders(client, admin_headers) -> None:
    product = make_product(client, admin_headers, stock=5)
    _, headers = new_user(client)
    order = place(client, headers, product, 3)
    assert client.delete(f"{API}/users/me", headers=headers).status_code == 200
    assert stock(client, product) == 5
    r = client.get(f"{API}/orders/{order['id']}", headers=admin_headers)
    assert r.status_code == 200
    assert (r.json()["user_id"], r.json()["status"]) == (None, "cancelled")


def test_account_with_paid_order_cannot_be_deleted(client, admin_headers) -> None:
    _, headers = new_user(client)
    order = place(client, headers, make_product(client, admin_headers))
    client.post(f"{API}/orders/{order['id']}/pay", json=CARD, headers=headers)
    assert client.delete(f"{API}/users/me", headers=headers).status_code == 409
    user_id = client.get(f"{API}/users/me", headers=headers).json()["id"]
    r = client.delete(f"{API}/users/{user_id}", headers=admin_headers)
    assert r.status_code == 409


# ---------- Validation ----------
def test_null_for_required_fields_is_rejected(client, admin_headers, user_headers) -> None:
    pid = make_product(client, admin_headers)["id"]
    cat = client.post(f"{API}/categories/", json={"name": uuid.uuid4().hex}, headers=admin_headers)
    cases = [(f"/products/{pid}", f) for f in ("name", "price", "stock", "is_active")]
    cases.append((f"/categories/{cat.json()['id']}", "name"))
    for path, field in cases:
        r = client.patch(f"{API}{path}", json={field: None}, headers=admin_headers)
        assert r.status_code == 422, (path, field)
    r = client.patch(f"{API}/users/me", json={"email": None}, headers=user_headers)
    assert r.status_code == 422
    # Optional fields can still be cleared
    r = client.patch(f"{API}/products/{pid}", json={"description": None}, headers=admin_headers)
    assert r.status_code == 200


def test_cart_quantity_is_limited_to_99(client, admin_headers, user_headers) -> None:
    product = make_product(client, admin_headers, stock=500)
    assert add(client, user_headers, product, 99).status_code == 200
    assert add(client, user_headers, product, 1).status_code == 400


def test_blank_shipping_address_is_rejected(client, admin_headers, user_headers) -> None:
    add(client, user_headers, make_product(client, admin_headers))
    r = client.post(f"{API}/orders/", json={"shipping_address": "         "}, headers=user_headers)
    assert r.status_code == 422


# ---------- Configuration ----------
def test_production_needs_a_real_secret_key(monkeypatch) -> None:
    monkeypatch.delenv("SECRET_KEY", raising=False)
    base = {"_env_file": None, "ENVIRONMENT": "production", "FIRST_SUPERUSER_PASSWORD": "s3cure-pass"}
    for bad in ({}, {"SECRET_KEY": "changethis"}):
        with pytest.raises(ValidationError):
            Settings(**base, **bad)
    Settings(**base, SECRET_KEY="x" * 43)


def test_money_columns_are_numeric() -> None:
    assert str(Product.__table__.c.price.type) == "NUMERIC(10, 2)"
    assert str(Order.__table__.c.total_amount.type) == "NUMERIC(10, 2)"
