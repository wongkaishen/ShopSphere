import asyncio
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager, suppress

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.routing import APIRoute
from sqlmodel import Session

from app.api.main import api_router
from app.core.config import settings
from app.core.db import engine, init_db
from app.crud.order import expire_unpaid_orders

logger = logging.getLogger(__name__)
EXPIRY_CHECK_SECONDS = 60


def custom_generate_unique_id(route: APIRoute) -> str:
    # Gives clean operation ids (e.g. "products-read_products") for generated frontend clients
    return f"{route.tags[0]}-{route.name}" if route.tags else route.name


def _expire_orders_once() -> None:
    with Session(engine) as session:
        expire_unpaid_orders(session)


async def _expire_orders_forever() -> None:
    """BR6: release stock held by unpaid orders even when nobody opens an order page."""
    while True:
        try:
            await asyncio.to_thread(_expire_orders_once)
        except Exception:
            logger.exception("Could not expire unpaid orders; trying again in a minute")
        await asyncio.sleep(EXPIRY_CHECK_SECONDS)


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    with Session(engine) as session:
        init_db(session)
    expiry_task = asyncio.create_task(_expire_orders_forever())
    yield
    expiry_task.cancel()
    with suppress(asyncio.CancelledError):
        await expiry_task


app = FastAPI(
    title=settings.PROJECT_NAME,
    openapi_url=f"{settings.API_V1_STR}/openapi.json",
    generate_unique_id_function=custom_generate_unique_id,
    lifespan=lifespan,
)

if settings.cors_origins:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

app.include_router(api_router, prefix=settings.API_V1_STR)


@app.get("/", include_in_schema=False)
def root() -> dict[str, str]:
    return {"message": f"{settings.PROJECT_NAME} is running", "docs": "/docs"}
