# ShopSphere Backend (FastAPI)

The REST API for ShopSphere. It uses FastAPI, SQLModel (SQLAlchemy + Pydantic), JWT authentication and SQLite by default.

## Project structure

```
shopsphere_backend/
├── app/
│   ├── main.py              # FastAPI app: CORS, routers, start-up (migrates the database, creates the admin)
│   ├── initial_data.py      # python -m app.initial_data  → loads the sample catalogue
│   ├── core/
│   │   ├── config.py        # Settings read from .env
│   │   ├── db.py            # Engine and init_db()
│   │   └── security.py      # Password hashing (Argon2) and JWT
│   ├── models/              # Database tables and request/response schemas
│   │   ├── user.py          # User, Token
│   │   ├── product.py       # Category, Product
│   │   ├── cart.py          # CartItem
│   │   └── order.py         # Order, OrderItem, OrderStatus
│   ├── crud/                # Database and business logic used by the routes
│   │   ├── user.py          # create / update / authenticate
│   │   └── order.py         # checkout, cancel, status changes (stock handling)
│   └── api/
│       ├── deps.py          # DB session, current user, admin-only dependencies
│       ├── main.py          # Puts all routers together under /api/v1
│       └── routes/          # login, users, categories, products, cart, orders, utils
├── migrations/              # Alembic database migrations (applied automatically at start-up)
├── tests/                   # pytest tests (use a separate temporary database)
├── .env.example             # Copy to .env
└── requirements.txt
```

## Getting started

```powershell
cd shopsphere_backend
.\env\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env           # then set SECRET_KEY and FIRST_SUPERUSER_PASSWORD
python -m app.initial_data       # optional: sample catalogue (add --reset to replace the current one)
fastapi dev app/main.py          # http://127.0.0.1:8000
```

- Interactive API docs: http://127.0.0.1:8000/docs
- On first start-up an admin account is created from `FIRST_SUPERUSER` / `FIRST_SUPERUSER_PASSWORD`.
- To sign in from `/docs`, click **Authorize** and enter the email as *username*.

Run the tests:

```powershell
pytest
```

## API overview (prefix `/api/v1`)

| Area | Endpoints | Access |
|---|---|---|
| Auth | `POST /login/access-token`, `POST /login/test-token` | public / user |
| Users | `POST /users/signup`, `GET/PATCH/DELETE /users/me`, `PATCH /users/me/password` | public / user |
| Users (admin) | `GET/POST /users/`, `GET/PATCH/DELETE /users/{id}` | admin |
| Categories | `GET /categories/`, `GET /categories/{id}` | public |
| | `POST /categories/`, `PATCH/DELETE /categories/{id}` | admin |
| Products | `GET /products/?search=&category_id=&min_price=&max_price=&in_stock=&sort=&skip=&limit=`, `GET /products/{id}` | public |
| | `POST /products/`, `PATCH/DELETE /products/{id}` | admin |
| Cart | `GET /cart/`, `POST /cart/items`, `PATCH/DELETE /cart/items/{product_id}`, `DELETE /cart/`, `GET /cart/pricing?voucher_code=` | user |
| Orders | `POST /orders/` (checkout from cart), `POST /orders/{id}/pay`, `GET /orders/`, `GET /orders/{id}`, `POST /orders/{id}/cancel` | user |
| | `GET /orders/admin/all?status=`, `PATCH /orders/{id}/status` | admin |
| Health | `GET /utils/health-check` | public |

Business rules:

- Checkout checks stock for every cart item before changing anything. It then takes the items out of stock, saves each line item's name and price as they were at checkout, and empties the cart.
- An order can be cancelled while it is `pending` or `paid`. Cancelling puts its items back in stock and, if it was paid, requests a refund.
- Orders left unpaid for 30 minutes are cancelled by a check that runs every minute.
- Deleting an account cancels its unpaid orders and keeps past ones without a user. It is refused while a paid order is in progress.
- Emails are not case-sensitive, and a cart holds at most 99 of each product.
- Deleting a product takes it out of carts but keeps past orders. Set `is_active=false` to hide a product without deleting it.

## Connecting the Next.js frontend

`BACKEND_CORS_ORIGINS` already allows `http://localhost:3000`. In the frontend:

```ts
const API = "http://localhost:8000/api/v1";

// login: form-encoded, email goes in "username"
const res = await fetch(`${API}/login/access-token`, {
  method: "POST",
  headers: { "Content-Type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams({ username: email, password }),
});
const { access_token } = await res.json();

// authenticated calls
await fetch(`${API}/cart/`, { headers: { Authorization: `Bearer ${access_token}` } });
```

Operation IDs follow the pattern `<tag>-<function>`, so you can generate a typed client from `/api/v1/openapi.json`, for example with `@hey-api/openapi-ts`.

## Changing the database

After editing a table in `app/models`, create a migration, read it, and commit it:

```powershell
alembic revision --autogenerate -m "describe the change"
```

It is applied the next time the app starts, or with `alembic upgrade head`.

## Next steps

- **PostgreSQL:** `pip install "psycopg[binary]"` and set `DATABASE_URL` in `.env`.
- **Payments:** the gateways are sandboxes that approve instantly. A real provider's webhook would set `paid` instead.
