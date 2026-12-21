from fastapi.testclient import TestClient

from tests.conftest import API


def _make_product(client: TestClient, admin_headers: dict, **overrides) -> dict:
    body = {"name": "Test Mug", "price": 12.5, "stock": 5} | overrides
    r = client.post(f"{API}/products/", json=body, headers=admin_headers)
    assert r.status_code == 201, r.text
    return r.json()


def test_health_check(client: TestClient) -> None:
    r = client.get(f"{API}/utils/health-check")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"


def test_signup_login_and_me(client: TestClient, user_headers: dict) -> None:
    r = client.get(f"{API}/users/me", headers=user_headers)
    assert r.status_code == 200
    assert r.json()["is_superuser"] is False
    assert "hashed_password" not in r.json()


def test_duplicate_signup_rejected(client: TestClient) -> None:
    body = {"email": "dupe@test.com", "password": "password123"}
    assert client.post(f"{API}/users/signup", json=body).status_code == 201
    assert client.post(f"{API}/users/signup", json=body).status_code == 400


def test_wrong_password_rejected(client: TestClient) -> None:
    r = client.post(
        f"{API}/login/access-token", data={"username": "admin@test.com", "password": "nope-nope"}
    )
    assert r.status_code == 400


def test_customers_cannot_manage_products(client: TestClient, user_headers: dict) -> None:
    r = client.post(f"{API}/products/", json={"name": "X", "price": 1}, headers=user_headers)
    assert r.status_code == 403
    assert client.post(f"{API}/products/", json={"name": "X", "price": 1}).status_code == 401


def test_product_catalogue_filters(client: TestClient, admin_headers: dict) -> None:
    cat = client.post(f"{API}/categories/", json={"name": "Kitchen"}, headers=admin_headers).json()
    visible = _make_product(client, admin_headers, name="Kettle", price=50, category_id=cat["id"])
    hidden = _make_product(client, admin_headers, name="Old Kettle", is_active=False,
                           category_id=cat["id"])

    r = client.get(f"{API}/products/", params={"category_id": cat["id"]})
    ids = [p["id"] for p in r.json()["data"]]
    assert visible["id"] in ids and hidden["id"] not in ids

    r = client.get(f"{API}/products/", params={"category_id": cat["id"]}, headers=admin_headers)
    assert hidden["id"] in [p["id"] for p in r.json()["data"]]

    assert client.get(f"{API}/products/{hidden['id']}").status_code == 404
    r = client.get(f"{API}/products/", params={"search": "kettle", "max_price": 10})
    assert visible["id"] not in [p["id"] for p in r.json()["data"]]


def test_cart_checkout_and_cancel(client: TestClient, admin_headers: dict,
                                  user_headers: dict) -> None:
    product = _make_product(client, admin_headers, stock=3, price=10)
    pid = product["id"]

    # Can't add more than is in stock
    r = client.post(f"{API}/cart/items", json={"product_id": pid, "quantity": 4},
                    headers=user_headers)
    assert r.status_code == 400

    r = client.post(f"{API}/cart/items", json={"product_id": pid, "quantity": 2},
                    headers=user_headers)
    assert r.status_code == 200
    assert r.json()["total_amount"] == 20

    r = client.post(f"{API}/orders/", json={"shipping_address": "1 Test Street, KL"},
                    headers=user_headers)
    assert r.status_code == 201, r.text
    order = r.json()
    assert order["status"] == "pending"
    assert order["subtotal"] == 20
    assert order["shipping_fee"] == 8  # BR5: flat fee below RM 150
    assert order["total_amount"] == 28
    assert order["items"][0]["quantity"] == 2

    assert client.get(f"{API}/products/{pid}").json()["stock"] == 1
    assert client.get(f"{API}/cart/", headers=user_headers).json()["items"] == []

    # Empty cart can't be checked out
    r = client.post(f"{API}/orders/", json={"shipping_address": "1 Test Street, KL"},
                    headers=user_headers)
    assert r.status_code == 400

    r = client.post(f"{API}/orders/{order['id']}/cancel", headers=user_headers)
    assert r.status_code == 200
    assert r.json()["status"] == "cancelled"
    assert client.get(f"{API}/products/{pid}").json()["stock"] == 3


def test_orders_are_private(client: TestClient, admin_headers: dict, user_headers: dict) -> None:
    product = _make_product(client, admin_headers)
    client.post(f"{API}/cart/items", json={"product_id": product["id"]}, headers=user_headers)
    order = client.post(f"{API}/orders/", json={"shipping_address": "2 Private Road"},
                        headers=user_headers).json()

    other = client.post(f"{API}/users/signup",
                        json={"email": "other@test.com", "password": "password123"})
    assert other.status_code == 201
    r = client.post(f"{API}/login/access-token",
                    data={"username": "other@test.com", "password": "password123"})
    other_headers = {"Authorization": f"Bearer {r.json()['access_token']}"}

    assert client.get(f"{API}/orders/{order['id']}", headers=other_headers).status_code == 404
    assert client.get(f"{API}/orders/{order['id']}", headers=admin_headers).status_code == 200

    # BR7: status only moves forward one step, so an unpaid order can't be shipped
    r = client.patch(f"{API}/orders/{order['id']}/status", json={"status": "shipped"},
                     headers=admin_headers)
    assert r.status_code == 400

    r = client.post(f"{API}/orders/{order['id']}/pay",
                    json={"method": "fpx", "details": {"bank": "Test Bank"}}, headers=user_headers)
    assert r.status_code == 200, r.text
    assert r.json()["status"] == "paid"
    r = client.patch(f"{API}/orders/{order['id']}/status", json={"status": "shipped"},
                     headers=admin_headers)
    assert r.json()["status"] == "shipped"

    # BR8: a shipped order can't be cancelled
    r = client.post(f"{API}/orders/{order['id']}/cancel", headers=user_headers)
    assert r.status_code == 400


def test_deleting_product_keeps_order_history(client: TestClient, admin_headers: dict,
                                              user_headers: dict) -> None:
    product = _make_product(client, admin_headers, name="Limited Edition")
    client.post(f"{API}/cart/items", json={"product_id": product["id"]}, headers=user_headers)
    order = client.post(f"{API}/orders/", json={"shipping_address": "3 History Lane"},
                        headers=user_headers).json()

    r = client.delete(f"{API}/products/{product['id']}", headers=admin_headers)
    assert r.status_code == 200

    item = client.get(f"{API}/orders/{order['id']}", headers=user_headers).json()["items"][0]
    assert item["product_id"] is None
    assert item["product_name"] == "Limited Edition"
