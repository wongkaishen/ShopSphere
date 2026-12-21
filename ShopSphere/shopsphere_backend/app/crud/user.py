from sqlmodel import Session, col, select

from app.core.security import get_password_hash, verify_password
from app.crud.order import OrderError, cancel_order
from app.models import Order, OrderStatus, User, UserCreate, UserUpdate

# Checked against when the email is unknown, so a failed login takes the
# same time whether or not the account exists.
_DUMMY_HASH = get_password_hash("shopsphere-dummy-password")


def create_user(*, session: Session, user_create: UserCreate) -> User:
    db_user = User.model_validate(
        user_create, update={"hashed_password": get_password_hash(user_create.password)}
    )
    session.add(db_user)
    session.commit()
    session.refresh(db_user)
    return db_user


def update_user(*, session: Session, db_user: User, user_in: UserUpdate) -> User:
    user_data = user_in.model_dump(exclude_unset=True)
    extra_data = {}
    password = user_data.pop("password", None)
    if password:
        extra_data["hashed_password"] = get_password_hash(password)
    db_user.sqlmodel_update(user_data, update=extra_data)
    session.add(db_user)
    session.commit()
    session.refresh(db_user)
    return db_user


def get_user_by_email(*, session: Session, email: str) -> User | None:
    return session.exec(select(User).where(User.email == email.strip().lower())).first()


def authenticate(*, session: Session, email: str, password: str) -> User | None:
    db_user = get_user_by_email(session=session, email=email)
    if not db_user:
        verify_password(password, _DUMMY_HASH)
        return None
    if not verify_password(password, db_user.hashed_password):
        return None
    return db_user


def delete_user(*, session: Session, db_user: User) -> None:
    """Delete an account but keep its orders as sales records.

    Unpaid orders are cancelled so their stock is released. Paid or shipped
    orders must be finished (or cancelled and refunded) first.
    """
    open_orders = session.exec(
        select(Order).where(
            Order.user_id == db_user.id,
            col(Order.status).in_([OrderStatus.pending, OrderStatus.paid, OrderStatus.shipped]),
        )
    ).all()
    if any(order.status != OrderStatus.pending for order in open_orders):
        raise OrderError(
            "This account has paid orders in progress. Cancel them or wait for delivery first."
        )
    for order in open_orders:
        cancel_order(session=session, order=order, actor="System", note="Account deleted.")
    session.delete(db_user)
    session.commit()
