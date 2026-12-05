from datetime import datetime
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.auth import require_role, require_terminal_auth
from app.core.licensing import LicenceStatus, require_active_licence
from app.database.session import get_db
from app.models.auth import User, UserRole
from app.models.pos import Order
from app.services.pos_engine import (
    CheckoutRequest,
    PosCheckoutEngine,
    SalesReturnRequest,
)
from app.services.stock_engine import InsufficientStockError
from app.services.unit_conversion import UnitConversionError, serialize_qty

router = APIRouter(prefix="/pos", tags=["pos"])


class OrderItemSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    product_id: int
    product_name: str
    product_sku: str
    quantity: int | float
    unit_price: Decimal
    line_total: Decimal
    product_unit_id: int | None = None
    transaction_unit_code: str | None = None
    transaction_quantity: Decimal | None = None
    conversion_factor: Decimal | None = None
    base_quantity: Decimal | None = None

    @field_validator("quantity", mode="before")
    @classmethod
    def _clean_qty(cls, v: Decimal | float | None) -> int | float:
        return serialize_qty(v)


class OrderChargeSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    label: str
    amount: Decimal
    notes: str | None = None


class OrderSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    receipt_number: str
    status: str
    subtotal: Decimal
    discount: Decimal
    additional_charges_total: Decimal = Decimal("0.00")
    total_amount: Decimal
    payment_method: str
    amount_paid: Decimal
    change_given: Decimal
    balance_due: Decimal = Decimal("0.00")
    payment_status: str = "PAID"
    customer_id: int | None = None
    customer_name: str | None = None
    notes: str | None = None
    created_at: datetime
    items: list[OrderItemSchema] = []
    charges: list[OrderChargeSchema] = []


@router.post("/checkout", response_model=OrderSchema)
def checkout(
    payload: CheckoutRequest,
    db: Session = Depends(get_db),
    terminal_auth: str = Depends(require_terminal_auth),
    current_user: User = Depends(require_role(UserRole.OWNER, UserRole.MANAGER, UserRole.CASHIER)),
    _licence: LicenceStatus = Depends(require_active_licence),
) -> Order:
    payload.terminal_identifier = terminal_auth
    payload.created_by_user_id = current_user.id
    engine = PosCheckoutEngine(db)
    try:
        return engine.checkout(
            payload, actor_role=current_user.role, actor_user_id=current_user.id
        )
    except (InsufficientStockError, UnitConversionError, ValueError) as err:
        db.rollback()
        raise HTTPException(status_code=400, detail=str(err)) from err


@router.post("/orders/{receipt_number}/return", response_model=OrderSchema)
def return_order_items(
    receipt_number: str,
    payload: SalesReturnRequest,
    db: Session = Depends(get_db),
    _auth: str = Depends(require_terminal_auth),
    current_user: User = Depends(require_role(UserRole.OWNER, UserRole.MANAGER, UserRole.CASHIER)),
    _licence: LicenceStatus = Depends(require_active_licence),
) -> Order:
    engine = PosCheckoutEngine(db)
    try:
        return engine.return_order_items(
            receipt_number, payload, actor_user_id=current_user.id
        )
    except (InsufficientStockError, UnitConversionError, ValueError) as err:
        db.rollback()
        raise HTTPException(status_code=400, detail=str(err)) from err


@router.get("/orders", response_model=list[OrderSchema])
def list_orders(
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    search: Annotated[str | None, Query()] = None,
    db: Session = Depends(get_db),
    _auth: str = Depends(require_terminal_auth),
) -> list[Order]:
    stmt = (
        select(Order)
        .options(joinedload(Order.items), joinedload(Order.charges))
        .order_by(Order.id.desc())
        .limit(limit)
    )
    if search:
        stmt = stmt.where(
            (Order.receipt_number.ilike(f"%{search}%")) | (Order.customer_name.ilike(f"%{search}%"))
        )
    return list(db.scalars(stmt).unique().all())


@router.get("/orders/{receipt_number}", response_model=OrderSchema)
def get_order(
    receipt_number: str,
    db: Session = Depends(get_db),
    _auth: str = Depends(require_terminal_auth),
) -> Order:
    stmt = (
        select(Order)
        .options(joinedload(Order.items), joinedload(Order.charges))
        .where(Order.receipt_number == receipt_number)
    )
    order = db.scalars(stmt).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found.")
    return order
