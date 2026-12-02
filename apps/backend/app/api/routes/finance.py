from datetime import datetime
from decimal import Decimal
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.core.auth import require_role, require_terminal_auth
from app.core.licensing import LicenceStatus, require_active_licence
from app.database.session import get_db
from app.models.auth import User, UserRole
from app.models.finance import CashbookEntry, GoodsReceivedNote, Supplier
from app.services.purchasing_engine import (
    GRNCreateRequest,
    PurchasingEngine,
    SupplierPaymentRequest,
)
from app.services.unit_conversion import serialize_qty

router = APIRouter(prefix="/finance", tags=["finance"])


# Schemas
class SupplierSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    contact_person: str | None = None
    phone: str | None = None
    email: str | None = None
    address: str | None = None
    outstanding_balance: Decimal


class SupplierCreate(BaseModel):
    name: str = Field(min_length=1, max_length=150)
    contact_person: str | None = None
    phone: str | None = None
    email: str | None = None
    address: str | None = None


class GRNItemSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    product_id: int
    quantity_received: int | float
    unit_cost: Decimal
    line_total: Decimal
    product_unit_id: int | None = None
    transaction_unit_code: str | None = None
    transaction_quantity: Decimal | None = None
    conversion_factor: Decimal | None = None
    base_quantity: Decimal | None = None

    @field_validator("quantity_received", mode="before")
    @classmethod
    def _clean_qty(cls, v: Decimal | int | float | None) -> int | float:
        return serialize_qty(v)


class GRNSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    grn_number: str
    supplier_id: int
    warehouse_id: int
    invoice_number: str | None = None
    total_cost: Decimal
    amount_paid: Decimal
    balance_due: Decimal
    notes: str | None = None
    created_at: datetime
    items: list[GRNItemSchema] = []


class CashbookEntrySchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    entry_type: str
    category: str
    amount: Decimal
    payment_method: str
    reference: str | None = None
    description: str
    created_at: datetime


class CashbookSummary(BaseModel):
    total_inflow: Decimal
    total_outflow: Decimal
    net_cash_balance: Decimal


class ManualCashbookCreate(BaseModel):
    entry_type: Literal["INFLOW", "OUTFLOW"]
    category: str = Field(min_length=1, max_length=50)
    amount: Decimal = Field(gt=0)
    payment_method: str = Field(default="CASH", max_length=30)
    reference: str | None = Field(default=None, max_length=100)
    description: str = Field(min_length=1, max_length=255)


# Endpoints
@router.get("/suppliers", response_model=list[SupplierSchema])
def list_suppliers(
    db: Session = Depends(get_db),
    _auth: str = Depends(require_terminal_auth),
) -> list[Supplier]:
    return list(db.scalars(select(Supplier).order_by(Supplier.name)).all())


@router.post("/suppliers", response_model=SupplierSchema)
def create_supplier(
    payload: SupplierCreate,
    db: Session = Depends(get_db),
    _auth: str = Depends(require_terminal_auth),
) -> Supplier:
    existing = db.scalars(select(Supplier).where(Supplier.name == payload.name)).first()
    if existing:
        raise HTTPException(status_code=400, detail="Supplier with this name already exists.")

    supplier = Supplier(
        name=payload.name,
        contact_person=payload.contact_person,
        phone=payload.phone,
        email=payload.email,
        address=payload.address,
    )
    db.add(supplier)
    db.commit()
    db.refresh(supplier)
    return supplier


@router.post("/grn", response_model=GRNSchema)
def receive_goods(
    payload: GRNCreateRequest,
    db: Session = Depends(get_db),
    _auth: str = Depends(require_terminal_auth),
    _user: User = Depends(require_role(UserRole.OWNER, UserRole.MANAGER, UserRole.PURCHASING_OFFICER, UserRole.STOREKEEPER)),
    _licence: LicenceStatus = Depends(require_active_licence),
) -> GoodsReceivedNote:
    engine = PurchasingEngine(db)
    try:
        return engine.receive_goods(payload)
    except ValueError as err:
        db.rollback()
        raise HTTPException(status_code=400, detail=str(err)) from err


@router.get("/grn", response_model=list[GRNSchema])
def list_grns(
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    db: Session = Depends(get_db),
    _auth: str = Depends(require_terminal_auth),
) -> list[GoodsReceivedNote]:
    stmt = (
        select(GoodsReceivedNote)
        .options(joinedload(GoodsReceivedNote.items))
        .order_by(GoodsReceivedNote.id.desc())
        .limit(limit)
    )
    return list(db.scalars(stmt).unique().all())


@router.post("/supplier-payments")
def make_supplier_payment(
    payload: SupplierPaymentRequest,
    db: Session = Depends(get_db),
    _auth: str = Depends(require_terminal_auth),
    _user: User = Depends(require_role(UserRole.OWNER, UserRole.MANAGER, UserRole.ACCOUNTANT)),
    _licence: LicenceStatus = Depends(require_active_licence),
):
    engine = PurchasingEngine(db)
    try:
        payment = engine.record_supplier_payment(payload)
        return {"status": "success", "payment_reference": payment.reference}
    except ValueError as err:
        db.rollback()
        raise HTTPException(status_code=400, detail=str(err)) from err


@router.post("/cashbook", response_model=CashbookEntrySchema)
def create_cashbook_entry(
    payload: ManualCashbookCreate,
    db: Session = Depends(get_db),
    _auth: str = Depends(require_terminal_auth),
    _user: User = Depends(require_role(UserRole.OWNER, UserRole.MANAGER, UserRole.ACCOUNTANT)),
    _licence: LicenceStatus = Depends(require_active_licence),
) -> CashbookEntry:
    entry = CashbookEntry(
        entry_type=payload.entry_type,
        category=payload.category.upper(),
        amount=payload.amount,
        payment_method=payload.payment_method.upper(),
        reference=payload.reference,
        description=payload.description,
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return entry


@router.get("/cashbook", response_model=list[CashbookEntrySchema])
def list_cashbook_entries(
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    db: Session = Depends(get_db),
    _auth: str = Depends(require_terminal_auth),
) -> list[CashbookEntry]:
    stmt = select(CashbookEntry).order_by(CashbookEntry.id.desc()).limit(limit)
    return list(db.scalars(stmt).all())


@router.get("/cashbook/summary", response_model=CashbookSummary)
def get_cashbook_summary(
    db: Session = Depends(get_db),
    _auth: str = Depends(require_terminal_auth),
) -> CashbookSummary:
    inflow = db.scalar(
        select(func.coalesce(func.sum(CashbookEntry.amount), Decimal("0.00"))).where(
            CashbookEntry.entry_type == "INFLOW"
        )
    ) or Decimal("0.00")
    outflow = db.scalar(
        select(func.coalesce(func.sum(CashbookEntry.amount), Decimal("0.00"))).where(
            CashbookEntry.entry_type == "OUTFLOW"
        )
    ) or Decimal("0.00")
    return CashbookSummary(
        total_inflow=inflow,
        total_outflow=outflow,
        net_cash_balance=inflow - outflow,
    )
