from fastapi import APIRouter, HTTPException, Query, status
from sqlmodel import col, func, select

from app import crud
from app.api.deps import CurrentUser, SessionDep, SuperUser
from app.models import (
    Order,
    OrderCreate,
    OrderPublic,
    OrdersPublic,
    OrderStatus,
    OrderStatusUpdate,
    User,
)

router = APIRouter(prefix="/orders", tags=["orders"])


def _get_order_for(session: SessionDep, user: User, order_id: int) -> Order:
    order = session.get(Order, order_id)
    # 404 rather than 403 so customers can't probe other people's order ids
    if not order or (order.user_id != user.id and not user.is_superuser):
        raise HTTPException(status_code=404, detail="Order not found")
    return order


def _list_orders(session: SessionDep, filters: list, skip: int, limit: int) -> OrdersPublic:
    count = session.exec(select(func.count()).select_from(Order).where(*filters)).one()
    orders = session.exec(
        select(Order)
        .where(*filters)
        .order_by(col(Order.created_at).desc(), col(Order.id).desc())
        .offset(skip)
        .limit(limit)
    ).all()
    return OrdersPublic(data=[OrderPublic.model_validate(o) for o in orders], count=count)


@router.post("/", response_model=OrderPublic, status_code=status.HTTP_201_CREATED)
def checkout(session: SessionDep, current_user: CurrentUser, order_in: OrderCreate):
    """Place an order from everything in the current user's cart."""
    try:
        return crud.create_order_from_cart(
            session=session, user=current_user, shipping_address=order_in.shipping_address
        )
    except crud.OrderError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/", response_model=OrdersPublic)
def read_my_orders(
    session: SessionDep,
    current_user: CurrentUser,
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=100),
):
    return _list_orders(session, [col(Order.user_id) == current_user.id], skip, limit)


@router.get("/admin/all", response_model=OrdersPublic)
def read_all_orders(
    session: SessionDep,
    _: SuperUser,
    status_filter: OrderStatus | None = Query(default=None, alias="status"),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
):
    filters = [col(Order.status) == status_filter] if status_filter else []
    return _list_orders(session, filters, skip, limit)


@router.get("/{order_id}", response_model=OrderPublic)
def read_order(session: SessionDep, current_user: CurrentUser, order_id: int):
    return _get_order_for(session, current_user, order_id)


@router.post("/{order_id}/cancel", response_model=OrderPublic)
def cancel_order(session: SessionDep, current_user: CurrentUser, order_id: int):
    """Cancel an order that hasn't shipped. Its items go back into stock."""
    order = _get_order_for(session, current_user, order_id)
    try:
        return crud.cancel_order(session=session, order=order)
    except crud.OrderError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.patch("/{order_id}/status", response_model=OrderPublic)
def update_order_status(
    session: SessionDep, _: SuperUser, order_id: int, body: OrderStatusUpdate
):
    order = session.get(Order, order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    try:
        return crud.update_order_status(session=session, order=order, status=body.status)
    except crud.OrderError as e:
        raise HTTPException(status_code=400, detail=str(e))
