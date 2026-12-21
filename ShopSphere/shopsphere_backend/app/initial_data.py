"""Load sample categories and products for frontend development.

Run from the shopsphere_backend folder:
    python -m app.initial_data

It does nothing if the catalogue already has products. To replace the current
catalogue with the samples (past orders keep their line items):
    python -m app.initial_data --reset
"""

import argparse
import logging

from sqlmodel import Session, func, select

from app.core.db import engine, init_db
from app.models import Category, Product

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

SAMPLE_CATALOGUE: dict[str, list[dict]] = {
    "Smartphones": [
        {"name": "Nova X 5G Smartphone (256GB)", "price": 2499.00, "stock": 18,
         "description": "6.7-inch 120Hz AMOLED display, 50MP triple camera, 5000mAh battery with 45W fast charging. 1-year manufacturer warranty."},
        {"name": "Nova Lite 5G Smartphone (128GB)", "price": 1099.00, "stock": 6,
         "description": "6.5-inch 90Hz display, 50MP dual camera, 5000mAh battery, and expandable storage up to 1TB."},
    ],
    "Tablets": [
        {"name": "TabPro 11-inch Tablet (128GB, Wi-Fi)", "price": 1899.00, "stock": 12,
         "description": "11-inch 2.5K display, octa-core processor, quad speakers, and stylus support for notes and sketching."},
    ],
    "Wearables": [
        {"name": "Pulse Smartwatch 2 (GPS)", "price": 799.00, "stock": 25,
         "description": "1.4-inch always-on AMOLED, built-in GPS, heart-rate and SpO2 tracking, 5ATM water resistance, up to 10 days battery."},
        {"name": "FitBand 5 Fitness Tracker", "price": 199.00, "stock": 0,
         "description": "Slim fitness band with 1.1-inch AMOLED, sleep and stress tracking, 100+ workout modes, and 14-day battery."},
    ],
    "Audio": [
        {"name": "AirBeat Pro ANC Wireless Earbuds", "price": 449.00, "stock": 40,
         "description": "Active noise cancellation, transparency mode, Bluetooth 5.3, and up to 30 hours total playtime with the charging case."},
        {"name": "BassGo Portable Bluetooth Speaker", "price": 229.00, "stock": 6,
         "description": "IPX7 waterproof speaker with deep bass, 12-hour battery, and stereo pairing for two speakers."},
    ],
    "Accessories & Power": [
        {"name": "65W GaN USB-C Fast Charger", "price": 129.00, "stock": 60,
         "description": "Compact dual-port (USB-C + USB-A) GaN charger with PD 3.0 and PPS support for phones, tablets, and laptops."},
        {"name": "20,000mAh Power Bank (22.5W)", "price": 119.00, "stock": 35,
         "description": "High-capacity power bank with USB-C in/out and 22.5W fast charging. Charges most phones 4 times. Flight-safe."},
        {"name": "Braided USB-C to USB-C Cable (1m, 60W)", "price": 39.00, "stock": 120,
         "description": "Nylon-braided cable supporting 60W fast charging and 480Mbps data transfer, tested for 20,000+ bends."},
        {"name": "Magnetic Clear Phone Case", "price": 59.00, "stock": 45,
         "description": "Shock-absorbing clear case with built-in magnet ring for wireless charging and magnetic mounts. Anti-yellowing."},
        {"name": "Tempered Glass Screen Protector (2-pack)", "price": 35.00, "stock": 90,
         "description": "9H hardness, 0.33mm tempered glass with oleophobic coating and easy-install alignment frame."},
    ],
}


def clear_catalogue(session: Session) -> None:
    for model in (Product, Category):
        for row in session.exec(select(model)).all():
            session.delete(row)
    session.commit()
    logger.info("Removed the existing products and categories")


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
    parser = argparse.ArgumentParser(description="Load the sample catalogue")
    parser.add_argument("--reset", action="store_true", help="replace existing products and categories")
    args = parser.parse_args()
    with Session(engine) as session:
        init_db(session)
        if args.reset:
            clear_catalogue(session)
        seed(session)


if __name__ == "__main__":
    main()
