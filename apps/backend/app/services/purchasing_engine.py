import uuid
from datetime import UTC, datetime
from decimal import Decimal

from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.models.finance import (
    CashbookEntry,
    GoodsReceivedNote,
    GRNItem,
    PaymentType,
    Supplier,
    SupplierPayment,
)
from app.models.inventory import MovementType, Product
from app.services.stock_engine import StockEngine
from app.services.unit_conversion import UnitConversionService


class GRNLineItemCreate(BaseModel):
    product_id: int
    quantity_received: Decimal = Field(gt=0)
    product_unit_id: int | None = None
    unit_cost: Decimal = Field(ge=0)


class GRNCreateRequest(BaseModel):
    supplier_id: int
    warehouse_id: int | None = None
    invoice_number: str | None = None
    items: list[GRNLineItemCreate] = Field(min_length=1)
    amount_paid: Decimal = Field(default=Decimal("0.00"), ge=0)
    payment_method: str = "CASH"
    notes: str | None = None


class SupplierPaymentRequest(BaseModel):
    supplier_id: int
    amount: Decimal = Field(gt=0)
    payment_method: str = "TRANSFER"
    notes: str | None = None


def generate_grn_number() -> str:
    now = datetime.now(UTC)
    short_uuid = uuid.uuid4().hex[:6].upper()
    return f"GRN-{now.strftime('%Y%m%d%H%M')}-{short_uuid}"


class PurchasingEngine:
    """Authoritative service for supplier goods intake and financial tracking.

    Receiving goods atomically:
    1. Resolves purchase units and base quantity via UnitConversionService.
    2. Ingests base quantities into StockLevel and creates StockMovement records.
    3. Updates product cost_price to weighted average base unit cost.
    4. Computes debt balance and increments supplier outstanding_balance.
    5. If amount_paid > 0, records an outflow CashbookEntry.
    """

    def __init__(self, db: Session):
        self.db = db
        self.stock_engine = StockEngine(db)
        self.unit_conversion = UnitConversionService(db)

    def receive_goods(self, request: GRNCreateRequest) -> GoodsReceivedNote:
        supplier = self.db.get(Supplier, request.supplier_id)
        if not supplier:
            raise ValueError(f"Supplier ID {request.supplier_id} not found.")

        warehouse_id = (
            request.warehouse_id or self.stock_engine.get_or_create_default_warehouse().id
        )

        grn_number = generate_grn_number()
        total_cost = Decimal("0.00")
        grn_items_to_create = []

        for item in request.items:
            product = self.db.get(Product, item.product_id)
            if not product:
                raise ValueError(f"Product ID {item.product_id} not found.")

            product_unit, base_quantity, conversion_factor, unit_code = (
                self.unit_conversion.resolve_line(
                    product, item.product_unit_id, item.quantity_received, purpose="purchase"
                )
            )

            base_unit_cost = (item.unit_cost / conversion_factor).quantize(Decimal("0.01"))
            line_total = (item.unit_cost * item.quantity_received).quantize(Decimal("0.01"))
            total_cost += line_total

            # Keep valuation stable: receipt costs are blended into a moving weighted average.
            stock_level = self.stock_engine.get_or_create_stock_level(product.id, warehouse_id)
            existing_quantity = Decimal(str(stock_level.quantity_on_hand))
            received_quantity = base_quantity
            combined_quantity = existing_quantity + received_quantity
            if combined_quantity > Decimal("0"):
                product.cost_price = (
                    ((existing_quantity * product.cost_price) + (received_quantity * base_unit_cost))
                    / combined_quantity
                ).quantize(Decimal("0.01"))

            # Record inventory movement
            self.stock_engine.record_movement(
                product_id=product.id,
                warehouse_id=warehouse_id,
                movement_type=MovementType.RECEIPT,
                quantity_delta=base_quantity,
                unit_cost=base_unit_cost,
                reference=grn_number,
                notes=f"GRN receipt from {supplier.name}",
                product_unit_id=product_unit.id if product_unit else None,
                transaction_unit_code=unit_code,
                transaction_quantity=item.quantity_received,
                conversion_factor=conversion_factor,
                base_quantity=base_quantity,
            )

            grn_item = GRNItem(
                product_id=product.id,
                quantity_received=item.quantity_received,
                unit_cost=item.unit_cost,
                line_total=line_total,
                product_unit_id=product_unit.id if product_unit else None,
                transaction_unit_code=unit_code,
                transaction_quantity=item.quantity_received,
                conversion_factor=conversion_factor,
                base_quantity=base_quantity,
            )
            grn_items_to_create.append(grn_item)

        if request.amount_paid > total_cost:
            raise ValueError(
                f"Initial payment ({request.amount_paid}) cannot exceed GRN total ({total_cost})."
            )
        balance_due = max(Decimal("0.00"), total_cost - request.amount_paid)

        # Update supplier debt
        supplier.outstanding_balance += balance_due

        grn = GoodsReceivedNote(
            grn_number=grn_number,
            supplier_id=supplier.id,
            warehouse_id=warehouse_id,
            invoice_number=request.invoice_number,
            total_cost=total_cost,
            amount_paid=request.amount_paid,
            balance_due=balance_due,
            notes=request.notes,
            items=grn_items_to_create,
        )
        self.db.add(grn)

        # Record immediate cash outflow if supplier was paid at delivery
        if request.amount_paid > 0:
            cashbook = CashbookEntry(
                entry_type=PaymentType.OUTFLOW.value,
                category="SUPPLIER_PAYMENT",
                amount=request.amount_paid,
                payment_method=request.payment_method,
                reference=grn_number,
                description=f"Initial payment for {grn_number} ({supplier.name})",
            )
            self.db.add(cashbook)

        self.db.commit()
        self.db.refresh(grn)
        return grn

    def record_supplier_payment(self, request: SupplierPaymentRequest) -> SupplierPayment:
        supplier = self.db.get(Supplier, request.supplier_id)
        if not supplier:
            raise ValueError(f"Supplier ID {request.supplier_id} not found.")

        if request.amount > supplier.outstanding_balance:
            raise ValueError(
                f"Payment amount ({request.amount}) exceeds outstanding supplier debt ({supplier.outstanding_balance})."
            )

        supplier.outstanding_balance -= request.amount

        ref = f"PAY-{datetime.now(UTC).strftime('%Y%m%d%H%M')}-{uuid.uuid4().hex[:5].upper()}"
        payment = SupplierPayment(
            reference=ref,
            supplier_id=supplier.id,
            amount=request.amount,
            payment_method=request.payment_method,
            notes=request.notes,
        )
        self.db.add(payment)

        # Record cashbook outflow
        cashbook = CashbookEntry(
            entry_type=PaymentType.OUTFLOW.value,
            category="SUPPLIER_DEBT_REDUCTION",
            amount=request.amount,
            payment_method=request.payment_method,
            reference=ref,
            description=f"Debt repayment to {supplier.name}",
        )
        self.db.add(cashbook)

        self.db.commit()
        self.db.refresh(payment)
        return payment
