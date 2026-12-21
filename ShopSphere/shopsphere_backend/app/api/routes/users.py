from fastapi import APIRouter, HTTPException, Query, status
from sqlmodel import col, func, select

from app import crud
from app.api.deps import CurrentUser, SessionDep, SuperUser
from app.core.security import verify_password
from app.models import (
    Message,
    UpdatePassword,
    User,
    UserCreate,
    UserPublic,
    UserRegister,
    UsersPublic,
    UserUpdate,
    UserUpdateMe,
)

router = APIRouter(prefix="/users", tags=["users"])


def _delete_account(session: SessionDep, user: User) -> None:
    try:
        crud.delete_user(session=session, db_user=user)
    except crud.OrderError as e:
        raise HTTPException(status_code=409, detail=str(e))


# ---------- Public ----------
@router.post("/signup", response_model=UserPublic, status_code=status.HTTP_201_CREATED)
def register_user(session: SessionDep, user_in: UserRegister):
    """Create a customer account."""
    if crud.get_user_by_email(session=session, email=user_in.email):
        raise HTTPException(status_code=400, detail="An account with this email already exists")
    user_create = UserCreate.model_validate(user_in)
    return crud.create_user(session=session, user_create=user_create)


# ---------- Current user ----------
@router.get("/me", response_model=UserPublic)
def read_user_me(current_user: CurrentUser):
    return current_user


@router.patch("/me", response_model=UserPublic)
def update_user_me(session: SessionDep, user_in: UserUpdateMe, current_user: CurrentUser):
    if user_in.email:
        existing = crud.get_user_by_email(session=session, email=user_in.email)
        if existing and existing.id != current_user.id:
            raise HTTPException(status_code=409, detail="An account with this email already exists")
    current_user.sqlmodel_update(user_in.model_dump(exclude_unset=True))
    session.add(current_user)
    session.commit()
    session.refresh(current_user)
    return current_user


@router.patch("/me/password", response_model=Message)
def update_password_me(session: SessionDep, body: UpdatePassword, current_user: CurrentUser):
    if not verify_password(body.current_password, current_user.hashed_password):
        raise HTTPException(status_code=400, detail="Incorrect password")
    if body.current_password == body.new_password:
        raise HTTPException(status_code=400, detail="New password must differ from the current one")
    crud.update_user(
        session=session, db_user=current_user, user_in=UserUpdate(password=body.new_password)
    )
    return Message(message="Password updated successfully")


@router.delete("/me", response_model=Message)
def delete_user_me(session: SessionDep, current_user: CurrentUser):
    if current_user.is_superuser:
        raise HTTPException(status_code=403, detail="Admins are not allowed to delete themselves")
    _delete_account(session, current_user)
    return Message(message="Account deleted successfully")


# ---------- Admin ----------
@router.get("/", response_model=UsersPublic)
def read_users(
    session: SessionDep,
    _: SuperUser,
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=100),
):
    count = session.exec(select(func.count()).select_from(User)).one()
    users = session.exec(select(User).order_by(col(User.id)).offset(skip).limit(limit)).all()
    return UsersPublic(data=[UserPublic.model_validate(u) for u in users], count=count)


@router.post("/", response_model=UserPublic, status_code=status.HTTP_201_CREATED)
def create_user(session: SessionDep, _: SuperUser, user_in: UserCreate):
    if crud.get_user_by_email(session=session, email=user_in.email):
        raise HTTPException(status_code=400, detail="An account with this email already exists")
    return crud.create_user(session=session, user_create=user_in)


@router.get("/{user_id}", response_model=UserPublic)
def read_user_by_id(user_id: int, session: SessionDep, current_user: CurrentUser):
    if user_id != current_user.id and not current_user.is_superuser:
        raise HTTPException(status_code=403, detail="The user doesn't have enough privileges")
    user = session.get(User, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return user


@router.patch("/{user_id}", response_model=UserPublic)
def update_user(session: SessionDep, _: SuperUser, user_id: int, user_in: UserUpdate):
    db_user = session.get(User, user_id)
    if not db_user:
        raise HTTPException(status_code=404, detail="User not found")
    if user_in.email:
        existing = crud.get_user_by_email(session=session, email=user_in.email)
        if existing and existing.id != user_id:
            raise HTTPException(status_code=409, detail="An account with this email already exists")
    return crud.update_user(session=session, db_user=db_user, user_in=user_in)


@router.delete("/{user_id}", response_model=Message)
def delete_user(session: SessionDep, current_user: SuperUser, user_id: int):
    user = session.get(User, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if user.id == current_user.id:
        raise HTTPException(status_code=403, detail="Admins are not allowed to delete themselves")
    _delete_account(session, user)
    return Message(message="User deleted successfully")
