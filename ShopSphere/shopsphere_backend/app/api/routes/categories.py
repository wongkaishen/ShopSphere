from fastapi import APIRouter, HTTPException, status
from sqlmodel import col, select

from app.api.deps import SessionDep, SuperUser
from app.models import Category, CategoryCreate, CategoryPublic, CategoryUpdate, Message

router = APIRouter(prefix="/categories", tags=["categories"])


def _ensure_name_free(session: SessionDep, name: str, exclude_id: int | None = None) -> None:
    existing = session.exec(select(Category).where(Category.name == name)).first()
    if existing and existing.id != exclude_id:
        raise HTTPException(status_code=409, detail="A category with this name already exists")


@router.get("/", response_model=list[CategoryPublic])
def read_categories(session: SessionDep):
    return session.exec(select(Category).order_by(col(Category.name))).all()


@router.get("/{category_id}", response_model=CategoryPublic)
def read_category(session: SessionDep, category_id: int):
    category = session.get(Category, category_id)
    if not category:
        raise HTTPException(status_code=404, detail="Category not found")
    return category


@router.post("/", response_model=CategoryPublic, status_code=status.HTTP_201_CREATED)
def create_category(session: SessionDep, _: SuperUser, category_in: CategoryCreate):
    _ensure_name_free(session, category_in.name)
    category = Category.model_validate(category_in)
    session.add(category)
    session.commit()
    session.refresh(category)
    return category


@router.patch("/{category_id}", response_model=CategoryPublic)
def update_category(
    session: SessionDep, _: SuperUser, category_id: int, category_in: CategoryUpdate
):
    category = session.get(Category, category_id)
    if not category:
        raise HTTPException(status_code=404, detail="Category not found")
    if category_in.name:
        _ensure_name_free(session, category_in.name, exclude_id=category_id)
    category.sqlmodel_update(category_in.model_dump(exclude_unset=True))
    session.add(category)
    session.commit()
    session.refresh(category)
    return category


@router.delete("/{category_id}", response_model=Message)
def delete_category(session: SessionDep, _: SuperUser, category_id: int):
    """Delete a category. Its products stay, with no category."""
    category = session.get(Category, category_id)
    if not category:
        raise HTTPException(status_code=404, detail="Category not found")
    session.delete(category)
    session.commit()
    return Message(message="Category deleted successfully")
