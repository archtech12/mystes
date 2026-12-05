"""Business Intelligence report aggregation endpoints — Phase 8."""

from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.auth import require_role, require_terminal_auth
from app.core.date_utils import date_range_for_period
from app.database.session import get_db
from app.models.auth import User, UserRole
from app.models.finance import CashbookEntry, GoodsReceivedNote, Supplier
from app.models.inventory import Product, StockLevel
from app.models.pos import Order, OrderItem
from app.services.unit_conversion import serialize_qty

router = APIRouter(prefix="/reports", tags=["reports"])

PeriodDep = Annotated[str, Query(description="today|yesterday|week|month|custom")]
FromDateDep = Annotated[str | None, Query(description="YYYY-MM-DD (custom period only)")]
ToDateDep = Annotated[str | None, Query(description="YYYY-MM-DD (custom period only)")]


# ──────────────────────────────────────────────────────────────────────────────
# Response schemas
# ──────────────────────────────────────────────────────────────────────────────


class TopProduct(BaseModel):
    product_id: int
    product_name: str
    product_sku: str
    total_quantity: int | float
    total_revenue: Decimal


class PaymentMethodBreakdown(BaseModel):
    method: str
    count: int
    total: Decimal


class SalesSummaryReport(BaseModel):
    period: str
    from_date: str
    to_date: str
    total_sales: Decimal
    transaction_count: int
    avg_order_value: Decimal
    top_products: list[TopProduct]
    by_payment_method: list[PaymentMethodBreakdown]


class CategoryValueBreakdown(BaseModel):
    category_id: int | None
    category_name: str
    total_value: Decimal
    product_count: int


class InventoryValueReport(BaseModel):
    total_inventory_value: Decimal
    total_products: int
    low_stock_count: int
    by_category: list[CategoryValueBreakdown]


class StockMovementRecord(BaseModel):
    id: int
    product_id: int
    product_name: str
    product_sku: str
    movement_type: str
    quantity_delta: int | float
    quantity_before: int | float
    quantity_after: int | float
    unit_cost: Decimal
    transaction_unit_code: str | None = None
    transaction_quantity: Decimal | None = None
    conversion_factor: Decimal | None = None
    base_quantity: Decimal | None = None
    reference: str | None
    notes: str | None
    created_at: str


class StockMovementsReport(BaseModel):
    period: str
    from_date: str
    to_date: str
    total_movements: int
    movements: list[StockMovementRecord]


class TopSupplier(BaseModel):
    supplier_id: int
    supplier_name: str
    total_grn_value: Decimal
    outstanding_balance: Decimal


class PurchasingSummaryReport(BaseModel):
    period: str
    from_date: str
    to_date: str
    total_grn_value: Decimal
    total_grn_count: int
    total_paid: Decimal
    total_outstanding: Decimal
    top_suppliers: list[TopSupplier]


class CashbookPeriodReport(BaseModel):
    period: str
    from_date: str
    to_date: str
    total_inflow: Decimal
    total_outflow: Decimal
    net_balance: Decimal
    inflow_by_category: dict[str, Decimal]
    outflow_by_category: dict[str, Decimal]


# ──────────────────────────────────────────────────────────────────────────────
# Helper
# ──────────────────────────────────────────────────────────────────────────────


def _resolve_period(period: str, from_date: str | None, to_date: str | None):
    try:
        start, end = date_range_for_period(period, from_date, to_date)
    except ValueError as err:
        raise HTTPException(status_code=422, detail=str(err)) from err
    return start, end, start.date().isoformat(), end.date().isoformat()


# ──────────────────────────────────────────────────────────────────────────────
# /reports/sales-summary
# ──────────────────────────────────────────────────────────────────────────────


@router.get("/sales-summary", response_model=SalesSummaryReport)
def sales_summary(
    period: PeriodDep = "today",
    from_date: FromDateDep = None,
    to_date: ToDateDep = None,
    db: Session = Depends(get_db),
    _auth: str = Depends(require_terminal_auth),
    _user: User = Depends(require_role(UserRole.OWNER, UserRole.MANAGER, UserRole.ACCOUNTANT, UserRole.AUDITOR)),
) -> SalesSummaryReport:
    start, end, from_str, to_str = _resolve_period(period, from_date, to_date)

    orders = list(
        db.scalars(
            select(Order)
            .where(Order.created_at >= start)
            .where(Order.created_at <= end)
            .where(Order.status.in_(["COMPLETED", "PARTIALLY_RETURNED"]))
        ).all()
    )

    total_sales = sum(o.total_amount for o in orders) if orders else Decimal("0.00")
    count = len(orders)
    avg = (total_sales / count).quantize(Decimal("0.01")) if count else Decimal("0.00")

    # top products by revenue in this period
    order_ids = [o.id for o in orders]
    top_products: list[TopProduct] = []
    if order_ids:
        rows = db.execute(
            select(
                OrderItem.product_id,
                OrderItem.product_name,
                OrderItem.product_sku,
                func.sum(func.coalesce(OrderItem.base_quantity, OrderItem.quantity)).label("total_qty"),
                func.sum(OrderItem.line_total).label("total_rev"),
            )
            .where(OrderItem.order_id.in_(order_ids))
            .group_by(OrderItem.product_id, OrderItem.product_name, OrderItem.product_sku)
            .order_by(func.sum(OrderItem.line_total).desc())
            .limit(5)
        ).all()
        top_products = [
            TopProduct(
                product_id=r.product_id,
                product_name=r.product_name,
                product_sku=r.product_sku,
                total_quantity=serialize_qty(r.total_qty),
                total_revenue=Decimal(str(r.total_rev)),
            )
            for r in rows
        ]

    # by payment method
    method_map: dict[str, list] = {}
    for o in orders:
        m = o.payment_method
        method_map.setdefault(m, [])
        method_map[m].append(o.total_amount)

    by_method = [
        PaymentMethodBreakdown(
            method=m,
            count=len(vals),
            total=sum(vals),
        )
        for m, vals in sorted(method_map.items())
    ]

    return SalesSummaryReport(
        period=period,
        from_date=from_str,
        to_date=to_str,
        total_sales=total_sales,
        transaction_count=count,
        avg_order_value=avg,
        top_products=top_products,
        by_payment_method=by_method,
    )


# ──────────────────────────────────────────────────────────────────────────────
# /reports/inventory-value
# ──────────────────────────────────────────────────────────────────────────────


@router.get("/inventory-value", response_model=InventoryValueReport)
def inventory_value(
    db: Session = Depends(get_db),
    _auth: str = Depends(require_terminal_auth),
    _user: User = Depends(require_role(UserRole.OWNER, UserRole.MANAGER, UserRole.ACCOUNTANT, UserRole.AUDITOR)),
) -> InventoryValueReport:
    # Get all active products with their aggregated stock
    rows = db.execute(
        select(
            Product,
            func.coalesce(func.sum(StockLevel.quantity_on_hand), 0).label("total_qty"),
        )
        .outerjoin(StockLevel, Product.id == StockLevel.product_id)
        .where(Product.is_active == True)
        .group_by(Product.id)
    ).all()

    total_value = Decimal("0.00")
    low_stock_count = 0
    category_map: dict[int | None, dict] = {}

    for product, total_qty in rows:
        qty = Decimal(str(total_qty or 0))
        line_value = (product.cost_price * qty).quantize(Decimal("0.01"))
        total_value += line_value

        if qty <= product.reorder_level:
            low_stock_count += 1

        cat_id = product.category_id
        if cat_id not in category_map:
            category_map[cat_id] = {
                "category_id": cat_id,
                "category_name": "Uncategorised",
                "total_value": Decimal("0.00"),
                "product_count": 0,
            }
        category_map[cat_id]["total_value"] += line_value
        category_map[cat_id]["product_count"] += 1

    # Enrich category names
    from app.models.inventory import Category  # local to avoid circular import

    for cat_id, entry in category_map.items():
        if cat_id is not None:
            cat = db.get(Category, cat_id)
            if cat:
                entry["category_name"] = cat.name

    by_category = [
        CategoryValueBreakdown(**v)
        for v in sorted(category_map.values(), key=lambda x: x["total_value"], reverse=True)
    ]

    return InventoryValueReport(
        total_inventory_value=total_value,
        total_products=len(rows),
        low_stock_count=low_stock_count,
        by_category=by_category,
    )


# ──────────────────────────────────────────────────────────────────────────────
# /reports/stock-movements
# ──────────────────────────────────────────────────────────────────────────────


@router.get("/stock-movements", response_model=StockMovementsReport)
def stock_movements_report(
    period: PeriodDep = "today",
    from_date: FromDateDep = None,
    to_date: ToDateDep = None,
    movement_type: Annotated[str | None, Query()] = None,
    db: Session = Depends(get_db),
    _auth: str = Depends(require_terminal_auth),
    _user: User = Depends(require_role(UserRole.OWNER, UserRole.MANAGER, UserRole.ACCOUNTANT, UserRole.AUDITOR)),
) -> StockMovementsReport:
    from app.models.inventory import StockMovement

    start, end, from_str, to_str = _resolve_period(period, from_date, to_date)

    stmt = (
        select(StockMovement, Product)
        .join(Product, StockMovement.product_id == Product.id)
        .where(StockMovement.created_at >= start)
        .where(StockMovement.created_at <= end)
        .order_by(StockMovement.id.desc())
        .limit(200)
    )
    if movement_type:
        stmt = stmt.where(StockMovement.movement_type == movement_type.upper())

    rows = db.execute(stmt).all()

    movements = [
        StockMovementRecord(
            id=mv.id,
            product_id=mv.product_id,
            product_name=prod.name,
            product_sku=prod.sku,
            movement_type=mv.movement_type,
            quantity_delta=serialize_qty(mv.quantity_delta),
            quantity_before=serialize_qty(mv.quantity_before),
            quantity_after=serialize_qty(mv.quantity_after),
            unit_cost=mv.unit_cost,
            transaction_unit_code=mv.transaction_unit_code,
            transaction_quantity=mv.transaction_quantity,
            conversion_factor=mv.conversion_factor,
            base_quantity=mv.base_quantity,
            reference=mv.reference,
            notes=mv.notes,
            created_at=mv.created_at.isoformat(),
        )
        for mv, prod in rows
    ]

    return StockMovementsReport(
        period=period,
        from_date=from_str,
        to_date=to_str,
        total_movements=len(movements),
        movements=movements,
    )


# ──────────────────────────────────────────────────────────────────────────────
# /reports/purchasing-summary
# ──────────────────────────────────────────────────────────────────────────────


@router.get("/purchasing-summary", response_model=PurchasingSummaryReport)
def purchasing_summary(
    period: PeriodDep = "month",
    from_date: FromDateDep = None,
    to_date: ToDateDep = None,
    db: Session = Depends(get_db),
    _auth: str = Depends(require_terminal_auth),
    _user: User = Depends(require_role(UserRole.OWNER, UserRole.MANAGER, UserRole.ACCOUNTANT, UserRole.AUDITOR)),
) -> PurchasingSummaryReport:
    start, end, from_str, to_str = _resolve_period(period, from_date, to_date)

    grns = list(
        db.scalars(
            select(GoodsReceivedNote)
            .where(GoodsReceivedNote.created_at >= start)
            .where(GoodsReceivedNote.created_at <= end)
        ).all()
    )

    total_grn_value = sum(g.total_cost for g in grns) if grns else Decimal("0.00")
    total_paid = sum(g.amount_paid for g in grns) if grns else Decimal("0.00")
    total_outstanding = sum(g.balance_due for g in grns) if grns else Decimal("0.00")

    # top suppliers by GRN value
    supplier_map: dict[int, dict] = {}
    for grn in grns:
        sid = grn.supplier_id
        supplier_map.setdefault(sid, {"total_grn_value": Decimal("0.00")})
        supplier_map[sid]["total_grn_value"] += grn.total_cost

    top_suppliers: list[TopSupplier] = []
    for sid, data in sorted(
        supplier_map.items(), key=lambda x: x[1]["total_grn_value"], reverse=True
    )[:5]:
        sup = db.get(Supplier, sid)
        if sup:
            top_suppliers.append(
                TopSupplier(
                    supplier_id=sid,
                    supplier_name=sup.name,
                    total_grn_value=data["total_grn_value"],
                    outstanding_balance=sup.outstanding_balance,
                )
            )

    return PurchasingSummaryReport(
        period=period,
        from_date=from_str,
        to_date=to_str,
        total_grn_value=total_grn_value,
        total_grn_count=len(grns),
        total_paid=total_paid,
        total_outstanding=total_outstanding,
        top_suppliers=top_suppliers,
    )


# ──────────────────────────────────────────────────────────────────────────────
# /reports/cashbook-summary
# ──────────────────────────────────────────────────────────────────────────────


@router.get("/cashbook-summary", response_model=CashbookPeriodReport)
def cashbook_period_summary(
    period: PeriodDep = "month",
    from_date: FromDateDep = None,
    to_date: ToDateDep = None,
    db: Session = Depends(get_db),
    _auth: str = Depends(require_terminal_auth),
    _user: User = Depends(require_role(UserRole.OWNER, UserRole.MANAGER, UserRole.ACCOUNTANT, UserRole.AUDITOR)),
) -> CashbookPeriodReport:
    start, end, from_str, to_str = _resolve_period(period, from_date, to_date)

    entries = list(
        db.scalars(
            select(CashbookEntry)
            .where(CashbookEntry.created_at >= start)
            .where(CashbookEntry.created_at <= end)
        ).all()
    )

    total_inflow = Decimal("0.00")
    total_outflow = Decimal("0.00")
    inflow_by_cat: dict[str, Decimal] = {}
    outflow_by_cat: dict[str, Decimal] = {}

    for entry in entries:
        if entry.entry_type == "INFLOW":
            total_inflow += entry.amount
            inflow_by_cat[entry.category] = (
                inflow_by_cat.get(entry.category, Decimal("0.00")) + entry.amount
            )
        else:
            total_outflow += entry.amount
            outflow_by_cat[entry.category] = (
                outflow_by_cat.get(entry.category, Decimal("0.00")) + entry.amount
            )

    return CashbookPeriodReport(
        period=period,
        from_date=from_str,
        to_date=to_str,
        total_inflow=total_inflow,
        total_outflow=total_outflow,
        net_balance=total_inflow - total_outflow,
        inflow_by_category=inflow_by_cat,
        outflow_by_category=outflow_by_cat,
    )
