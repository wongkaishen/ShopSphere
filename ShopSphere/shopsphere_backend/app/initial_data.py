"""Load sample categories and products for frontend development.

Run from the shopsphere_backend folder:
    python -m app.initial_data

It does nothing if the catalogue already has products.
"""

import logging

from sqlmodel import Session, func, select

from app.core.db import engine, init_db
from app.models import Category, Product

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

SAMPLE_CATALOGUE: dict[str, list[dict]] = {
    "Electronics": [
        {"name": "Wireless Earbuds", "price": 129.90, "stock": 40,
         "description": "Bluetooth 5.3 earbuds with noise cancellation."},
        {"name": "Smart Watch", "price": 299.00, "stock": 25,
         "description": "Fitness tracking, heart-rate monitor and GPS."},
        {"name": "Portable Charger 20000mAh", "price": 89.50, "stock": 60,
         "description": "Fast-charging power bank with USB-C."},
    ],
    "Fashion": [
        {"name": "Classic Denim Jacket", "price": 159.00, "stock": 30,
         "description": "Unisex denim jacket, regular fit."},
        {"name": "Canvas Sneakers", "price": 119.00, "stock": 50,
         "description": "Lightweight everyday sneakers."},
    ],
    "Home & Living": [
        {"name": "Ceramic Mug Set", "price": 45.00, "stock": 80,
         "description": "Set of four 350ml mugs."},
        {"name": "LED Desk Lamp", "price": 69.90, "stock": 35,
         "description": "Dimmable lamp with three colour modes."},
    ],
    "Books": [
        {"name": "Clean Architecture", "price": 139.00, "stock": 20,
         "description": "A guide to software structure and design."},
        {"name": "Design Patterns", "price": 159.00, "stock": 15,
         "description": "Elements of reusable object-oriented software."},
    ],
}


def seed(session: Session) -> None:
    if session.exec(select(func.count()).select_from(Product)).one() > 0:
        logger.info("Products already exist, skipping sample data")
        return

    for category_name, products in SAMPLE_CATALOGUE.items():
        category = session.exec(select(Category).where(Category.name == category_name)).first()
        if not category:
            category = Category(name=category_name)
            session.add(category)
            session.flush()
        for product in products:
            session.add(Product(category_id=category.id, **product))
    session.commit()
    logger.info("Added %d sample products", sum(len(p) for p in SAMPLE_CATALOGUE.values()))


def main() -> None:
    with Session(engine) as session:
        init_db(session)
        seed(session)


if __name__ == "__main__":
    main()
