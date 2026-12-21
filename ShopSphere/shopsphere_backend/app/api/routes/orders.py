from fastapi import APIRouter, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlmodel import col, func, select

from app.api.deps import CurrentUser, SessionDep, SuperUser
from app.crud import order as crud_order
from app.models import (
    Order,
    OrderCreate,
    OrderPublic,
    OrdersPublic,
    OrderStatus,
    OrderStatusUpdate,
    User,
)
from app.patterns.payment import PaymentMethod

router = APIRouter(prefix="/orders", tags=["orders"])


class PaymentRequest(BaseModel):
    method: PaymentMethod
    # card: card_number | fpx: bank | ewallet: wallet, phone  (sandbox only)
    details: dict[str, str] = Field(default_factory=dict)


def _get_order_for(session: SessionDep, user: User, order_id: int) -> Order:
    crud_order.expire_unpaid_orders(session)  # BR6
    order = session.get(Order, order_id)
    # 404 rather than 403 so customers can't probe other people's order ids
    if not order or (order.user_id != user.id and not user.is_superuser):
        raise HTTPException(status_code=404, detail="Order not found")
    return order


def _list_orders(session: SessionDep, filters: list, skip: int, limit: int) -> OrdersPublic:
    crud_order.expire_unpaid_orders(session)  # BR6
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
    """Place an order from the cart (BR1: login required). Pay it with POST /{id}/pay."""
    try:
        return crud_order.create_order_from_cart(
            session=session,
            user=current_user,
            shipping_address=order_in.shipping_address,
            voucher_code=order_in.voucher_code,
        )
    except crud_order.OrderError as e:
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


@router.post("/{order_id}/pay", response_model=OrderPublic)
def pay_order(session: SessionDep, current_user: CurrentUser, order_id: int, body: PaymentRequest):
    """Pay a pending order with card, FPX or e-wallet (sandbox gateways)."""
    order = _get_order_for(session, current_user, order_id)
    if order.user_id != current_user.id:
        raise HTTPException(status_code=404, detail="Order not found")
    try:
        return crud_order.pay_order(session=session, order=order, method=body.method, details=body.details)
    except crud_order.OrderError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/{order_id}/cancel", response_model=OrderPublic)
def cancel_order(session: SessionDep, current_user: CurrentUser, order_id: int):
    """Cancel an order that hasn't shipped. Its items go back into stock."""
    order = _get_order_for(session, current_user, order_id)
    actor = "Customer" if order.user_id == current_user.id else "Admin"
    try:
        return crud_order.cancel_order(session=session, order=order, actor=actor)
    except crud_order.OrderError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.patch("/{order_id}/status", response_model=OrderPublic)
def update_order_status(session: SessionDep, _: SuperUser, order_id: int, body: OrderStatusUpdate):
    crud_order.expire_unpaid_orders(session)
    order = session.get(Order, order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    try:
        return crud_order.update_order_status(session=session, order=order, status=body.status)
    except crud_order.OrderError as e:
        raise HTTPException(status_code=400, detail=str(e))
