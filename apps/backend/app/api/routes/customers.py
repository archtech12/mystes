from datetime import UTC, datetime
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.api.routes.pos import OrderSchema
from app.core.auth import require_role, require_terminal_auth
from app.database.session import get_db
from app.models.auth import User, UserRole
from app.models.customer import (
    Customer,
    CustomerCategory,
    CustomerLedgerEntry,
    CustomerPayment,
    CustomerStatus,
)
from app.models.pos import Order, OrderItem
from app.services.customer_service import CustomerService, DuplicateCustomerError

router = APIRouter(prefix="/customers", tags=["customers"])


# ──────────────────────────────────────────────────────────────────────────────
# Schemas
# ──────────────────────────────────────────────────────────────────────────────


class CustomerCreate(BaseModel):
    name: str = Field(min_length=1, max_length=150)
    phone: str | None = Field(default=None, max_length=50)
    alt_phone: str | None = Field(default=None, max_length=50)
    address: str | None = Field(default=None, max_length=255)
    email: str | None = Field(default=None, max_length=120)
    category: CustomerCategory = CustomerCategory.RETAIL
    credit_limit: Decimal = Field(default=Decimal("0.00"), ge=0)
    opening_balance: Decimal = Field(default=Decimal("0.00"), ge=0)
    status: CustomerStatus = CustomerStatus.ACTIVE
    notes: str | None = None


class CustomerUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=150)
    phone: str | None = Field(default=None, max_length=50)
    alt_phone: str | None = Field(default=None, max_length=50)
    address: str | None = Field(default=None, max_length=255)
    email: str | None = Field(default=None, max_length=120)
    category: CustomerCategory | None = None
    credit_limit: Decimal | None = Field(default=None, ge=0)
    status: CustomerStatus | None = None
    notes: str | None = None


class CustomerSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    code: str
    name: str
    phone: str | None = None
    alt_phone: str | None = None
    address: str | None = None
    email: str | None = None
    category: str
    credit_limit: Decimal
    outstanding_balance: Decimal
    status: str
    notes: str | None = None
    created_at: datetime
    total_purchases: Decimal = Decimal("0.00")
    transaction_count: int = 0
    last_purchase_date: datetime | None = None


class TopCustomerProduct(BaseModel):
    product_id: int
    product_name: str
    product_sku: str
    total_quantity: int
    total_spent: Decimal


class CustomerProfileSchema(CustomerSchema):
    total_paid: Decimal = Decimal("0.00")
    available_credit: Decimal | None = None
    avg_purchase_value: Decimal = Decimal("0.00")
    top_products: list[TopCustomerProduct] = []


class CustomerPaymentCreate(BaseModel):
    amount: Decimal = Field(gt=0)
    payment_method: str = "CASH"
    reference: str | None = Field(default=None, max_length=60)
    bank_details: str | None = Field(default=None, max_length=150)
    notes: str | None = Field(default=None, max_length=255)


class CustomerPaymentSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    reference: str
    customer_id: int
    amount: Decimal
    payment_method: str
    bank_details: str | None = None
    notes: str | None = None
    status: str
    created_by: str | None = None
    created_at: datetime


class ReversePaymentRequest(BaseModel):
    reason: str = Field(min_length=2, max_length=255)


class AdjustmentCreate(BaseModel):
    debit: Decimal = Field(default=Decimal("0.00"), ge=0)
    credit: Decimal = Field(default=Decimal("0.00"), ge=0)
    description: str = Field(min_length=2, max_length=255)
    reference: str | None = Field(default=None, max_length=80)


class CustomerLedgerEntrySchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    customer_id: int
    entry_type: str
    reference: str
    description: str
    debit: Decimal
    credit: Decimal
    running_balance: Decimal
    related_order_id: int | None = None
    related_payment_id: int | None = None
    created_by: str | None = None
    created_at: datetime


class CustomerStatementSchema(BaseModel):
    customer: CustomerSchema
    from_date: str
    to_date: str
    opening_balance: Decimal
    total_debits: Decimal
    total_credits: Decimal
    closing_balance: Decimal
    entries: list[CustomerLedgerEntrySchema]


# ──────────────────────────────────────────────────────────────────────────────
# Endpoints
# ──────────────────────────────────────────────────────────────────────────────


def _enrich_customer(db: Session, cust: Customer) -> CustomerSchema:
    stats = db.execute(
        select(
            func.coalesce(func.sum(Order.total_amount), Decimal("0.00")),
            func.count(Order.id),
            func.max(Order.created_at),
        ).where(Order.customer_id == cust.id)
    ).one()
    return CustomerSchema(
        id=cust.id,
        code=cust.code,
        name=cust.name,
        phone=cust.phone,
        alt_phone=cust.alt_phone,
        address=cust.address,
        email=cust.email,
        category=cust.category,
        credit_limit=cust.credit_limit,
        outstanding_balance=cust.outstanding_balance,
        status=cust.status,
        notes=cust.notes,
        created_at=cust.created_at,
        total_purchases=stats[0],
        transaction_count=stats[1],
        last_purchase_date=stats[2],
    )


@router.get("", response_model=list[CustomerSchema])
def list_customers(
    search: Annotated[str | None, Query()] = None,
    category: Annotated[str | None, Query()] = None,
    status: Annotated[str | None, Query()] = None,
    has_debt: Annotated[bool | None, Query()] = None,
    db: Session = Depends(get_db),
    _auth: str = Depends(require_terminal_auth),
) -> list[CustomerSchema]:
    stmt = select(Customer).order_by(Customer.id.desc())
    if search:
        q = f"%{search.strip()}%"
        stmt = stmt.where(
            (Customer.name.ilike(q)) | (Customer.code.ilike(q)) | (Customer.phone.ilike(q))
        )
    if category:
        stmt = stmt.where(Customer.category == category)
    if status:
        stmt = stmt.where(Customer.status == status)
    if has_debt:
        stmt = stmt.where(Customer.outstanding_balance > Decimal("0.00"))

    customers = list(db.scalars(stmt).all())
    return [_enrich_customer(db, c) for c in customers]


@router.post("", response_model=CustomerSchema, status_code=201)
def create_customer(
    payload: CustomerCreate,
    db: Session = Depends(get_db),
    terminal_auth: str = Depends(require_terminal_auth),
) -> CustomerSchema:
    svc = CustomerService(db)
    try:
        cust = svc.create_customer(
            name=payload.name,
            phone=payload.phone,
            alt_phone=payload.alt_phone,
            address=payload.address,
            email=payload.email,
            category=payload.category.value,
            credit_limit=payload.credit_limit,
            opening_balance=payload.opening_balance,
            status=payload.status.value,
            notes=payload.notes,
            created_by=terminal_auth,
        )
        return _enrich_customer(db, cust)
    except DuplicateCustomerError as err:
        db.rollback()
        raise HTTPException(status_code=409, detail=str(err)) from err
    except ValueError as err:
        db.rollback()
        raise HTTPException(status_code=400, detail=str(err)) from err


@router.get("/{customer_id}", response_model=CustomerProfileSchema)
def get_customer_profile(
    customer_id: int,
    db: Session = Depends(get_db),
    _auth: str = Depends(require_terminal_auth),
) -> CustomerProfileSchema:
    cust = db.get(Customer, customer_id)
    if not cust:
        raise HTTPException(status_code=404, detail="Customer not found.")

    base = _enrich_customer(db, cust)

    total_paid_orders = db.scalar(
        select(func.coalesce(func.sum(Order.amount_paid), Decimal("0.00"))).where(
            Order.customer_id == customer_id
        )
    ) or Decimal("0.00")

    total_payments = db.scalar(
        select(func.coalesce(func.sum(CustomerPayment.amount), Decimal("0.00"))).where(
            CustomerPayment.customer_id == customer_id,
            CustomerPayment.status == "COMPLETED",
        )
    ) or Decimal("0.00")

    total_paid = total_paid_orders + total_payments
    avg_purchase = (
        (base.total_purchases / base.transaction_count).quantize(Decimal("0.01"))
        if base.transaction_count > 0
        else Decimal("0.00")
    )
    available_credit = (
        max(Decimal("0.00"), cust.credit_limit - cust.outstanding_balance)
        if cust.credit_limit > Decimal("0.00")
        else None
    )

    top_rows = db.execute(
        select(
            OrderItem.product_id,
            OrderItem.product_name,
            OrderItem.product_sku,
            func.sum(OrderItem.quantity).label("qty"),
            func.sum(OrderItem.line_total).label("rev"),
        )
        .join(Order, OrderItem.order_id == Order.id)
        .where(Order.customer_id == customer_id)
        .group_by(OrderItem.product_id, OrderItem.product_name, OrderItem.product_sku)
        .order_by(func.sum(OrderItem.line_total).desc())
        .limit(5)
    ).all()

    top_products = [
        TopCustomerProduct(
            product_id=row[0],
            product_name=row[1],
            product_sku=row[2],
            total_quantity=int(row[3]),
            total_spent=row[4],
        )
        for row in top_rows
    ]

    return CustomerProfileSchema(
        **base.model_dump(),
        total_paid=total_paid,
        available_credit=available_credit,
        avg_purchase_value=avg_purchase,
        top_products=top_products,
    )


@router.patch("/{customer_id}", response_model=CustomerSchema)
def update_customer(
    customer_id: int,
    payload: CustomerUpdate,
    db: Session = Depends(get_db),
    _auth: str = Depends(require_terminal_auth),
) -> CustomerSchema:
    svc = CustomerService(db)
    try:
        cust = svc.update_customer(
            customer_id,
            name=payload.name,
            phone=payload.phone,
            alt_phone=payload.alt_phone,
            address=payload.address,
            email=payload.email,
            category=payload.category.value if payload.category else None,
            credit_limit=payload.credit_limit,
            status=payload.status.value if payload.status else None,
            notes=payload.notes,
        )
        return _enrich_customer(db, cust)
    except DuplicateCustomerError as err:
        db.rollback()
        raise HTTPException(status_code=409, detail=str(err)) from err
    except ValueError as err:
        db.rollback()
        raise HTTPException(status_code=400, detail=str(err)) from err


@router.get("/{customer_id}/orders", response_model=list[OrderSchema])
def get_customer_orders(
    customer_id: int,
    db: Session = Depends(get_db),
    _auth: str = Depends(require_terminal_auth),
) -> list[Order]:
    if not db.get(Customer, customer_id):
        raise HTTPException(status_code=404, detail="Customer not found.")
    stmt = (
        select(Order)
        .options(joinedload(Order.items))
        .where(Order.customer_id == customer_id)
        .order_by(Order.id.desc())
    )
    return list(db.scalars(stmt).unique().all())


@router.get("/{customer_id}/ledger", response_model=list[CustomerLedgerEntrySchema])
def get_customer_ledger(
    customer_id: int,
    db: Session = Depends(get_db),
    _auth: str = Depends(require_terminal_auth),
) -> list[CustomerLedgerEntry]:
    if not db.get(Customer, customer_id):
        raise HTTPException(status_code=404, detail="Customer not found.")
    stmt = (
        select(CustomerLedgerEntry)
        .where(CustomerLedgerEntry.customer_id == customer_id)
        .order_by(CustomerLedgerEntry.id.asc())
    )
    return list(db.scalars(stmt).all())


@router.get("/{customer_id}/payments", response_model=list[CustomerPaymentSchema])
def get_customer_payments(
    customer_id: int,
    db: Session = Depends(get_db),
    _auth: str = Depends(require_terminal_auth),
) -> list[CustomerPayment]:
    if not db.get(Customer, customer_id):
        raise HTTPException(status_code=404, detail="Customer not found.")
    stmt = (
        select(CustomerPayment)
        .where(CustomerPayment.customer_id == customer_id)
        .order_by(CustomerPayment.id.desc())
    )
    return list(db.scalars(stmt).all())


@router.post("/{customer_id}/payments", response_model=CustomerPaymentSchema, status_code=201)
def record_customer_payment(
    customer_id: int,
    payload: CustomerPaymentCreate,
    db: Session = Depends(get_db),
    terminal_auth: str = Depends(require_terminal_auth),
) -> CustomerPayment:
    svc = CustomerService(db)
    try:
        return svc.record_payment(
            customer_id=customer_id,
            amount=payload.amount,
            payment_method=payload.payment_method,
            reference=payload.reference,
            bank_details=payload.bank_details,
            notes=payload.notes,
            created_by=terminal_auth,
        )
    except ValueError as err:
        db.rollback()
        raise HTTPException(status_code=400, detail=str(err)) from err


@router.post("/payments/{payment_id}/reverse", response_model=CustomerPaymentSchema)
def reverse_customer_payment(
    payment_id: int,
    payload: ReversePaymentRequest,
    db: Session = Depends(get_db),
    terminal_auth: str = Depends(require_terminal_auth),
    _user: User = Depends(require_role(UserRole.OWNER, UserRole.MANAGER, UserRole.ACCOUNTANT)),
) -> CustomerPayment:
    svc = CustomerService(db)
    try:
        return svc.reverse_payment(
            payment_id=payment_id,
            reason=payload.reason,
            created_by=terminal_auth,
        )
    except ValueError as err:
        db.rollback()
        raise HTTPException(status_code=400, detail=str(err)) from err


@router.post("/{customer_id}/adjustments", response_model=CustomerLedgerEntrySchema, status_code=201)
def record_customer_adjustment(
    customer_id: int,
    payload: AdjustmentCreate,
    db: Session = Depends(get_db),
    terminal_auth: str = Depends(require_terminal_auth),
    _user: User = Depends(require_role(UserRole.OWNER, UserRole.MANAGER, UserRole.ACCOUNTANT)),
) -> CustomerLedgerEntry:
    svc = CustomerService(db)
    try:
        return svc.record_adjustment(
            customer_id=customer_id,
            debit=payload.debit,
            credit=payload.credit,
            description=payload.description,
            reference=payload.reference,
            created_by=terminal_auth,
        )
    except ValueError as err:
        db.rollback()
        raise HTTPException(status_code=400, detail=str(err)) from err


@router.get("/{customer_id}/statement", response_model=CustomerStatementSchema)
def get_customer_statement(
    customer_id: int,
    from_date: Annotated[str | None, Query()] = None,
    to_date: Annotated[str | None, Query()] = None,
    db: Session = Depends(get_db),
    _auth: str = Depends(require_terminal_auth),
) -> CustomerStatementSchema:
    cust = db.get(Customer, customer_id)
    if not cust:
        raise HTTPException(status_code=404, detail="Customer not found.")

    today_str = datetime.now(UTC).date().isoformat()
    f_str = from_date or "2000-01-01"
    t_str = to_date or today_str

    try:
        start_dt = datetime.fromisoformat(f_str).replace(
            hour=0, minute=0, second=0, microsecond=0, tzinfo=UTC
        )
        end_dt = datetime.fromisoformat(t_str).replace(
            hour=23, minute=59, second=59, microsecond=999999, tzinfo=UTC
        )
    except ValueError as err:
        raise HTTPException(status_code=422, detail="Invalid date format. Use YYYY-MM-DD.") from err

    prior_entry = db.scalar(
        select(CustomerLedgerEntry)
        .where(
            CustomerLedgerEntry.customer_id == customer_id,
            CustomerLedgerEntry.created_at < start_dt,
        )
        .order_by(CustomerLedgerEntry.id.desc())
    )
    opening_balance = prior_entry.running_balance if prior_entry else Decimal("0.00")

    entries = list(
        db.scalars(
            select(CustomerLedgerEntry)
            .where(
                CustomerLedgerEntry.customer_id == customer_id,
                CustomerLedgerEntry.created_at >= start_dt,
                CustomerLedgerEntry.created_at <= end_dt,
            )
            .order_by(CustomerLedgerEntry.id.asc())
        ).all()
    )

    total_debits = sum((e.debit for e in entries), Decimal("0.00"))
    total_credits = sum((e.credit for e in entries), Decimal("0.00"))
    closing_balance = opening_balance + total_debits - total_credits

    return CustomerStatementSchema(
        customer=_enrich_customer(db, cust),
        from_date=f_str,
        to_date=t_str,
        opening_balance=opening_balance,
        total_debits=total_debits,
        total_credits=total_credits,
        closing_balance=closing_balance,
        entries=[CustomerLedgerEntrySchema.model_validate(e) for e in entries],
    )
