import uuid
from datetime import UTC, datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.config import get_settings
from app.models.auth import UserActivityLog, UserRole
from app.models.customer import Customer, CustomerStatus, LedgerEntryType
from app.models.finance import CashbookEntry, PaymentType
from app.models.inventory import MovementType, Product, StockMovement
from app.models.pos import Order, OrderCharge, OrderItem, OrderStatus, PaymentMethod
from app.services.customer_service import CreditLimitExceededError, CustomerService
from app.services.stock_engine import InsufficientStockError, StockEngine
from app.services.unit_conversion import UnitConversionService


class CartItem(BaseModel):
    product_id: int
    quantity: Decimal = Field(gt=0)
    product_unit_id: int | None = None
    unit_price: Decimal | None = None


class ChargeItem(BaseModel):
    label: str = Field(min_length=1, max_length=100)
    amount: Decimal = Field(ge=0)
    notes: str | None = Field(default=None, max_length=255)


class CheckoutRequest(BaseModel):
    items: list[CartItem] = Field(min_length=1)
    payment_method: PaymentMethod = PaymentMethod.CASH
    amount_paid: Decimal = Field(ge=0)
    discount: Decimal = Field(default=Decimal("0.00"), ge=0)
    additional_charges: list[ChargeItem] = Field(default_factory=list)
    price_tier: Literal["RETAIL", "WHOLESALE"] = "RETAIL"
    customer_id: int | None = None
    customer_name: str | None = None
    notes: str | None = None
    warehouse_id: int | None = None
    terminal_identifier: str | None = None
    client_request_id: str | None = None
    created_by_user_id: int | None = None


class SalesReturnItemRequest(BaseModel):
    product_id: int
    quantity: Decimal = Field(gt=0)
    product_unit_id: int | None = None


class SalesReturnRequest(BaseModel):
    items: list[SalesReturnItemRequest] = Field(min_length=1)
    reason: str | None = None
    refund_method: PaymentMethod = PaymentMethod.CASH


def generate_receipt_number() -> str:
    now = datetime.now(UTC)
    short_uuid = uuid.uuid4().hex[:6].upper()
    return f"REC-{now.strftime('%Y%m%d%H%M')}-{short_uuid}"


class PosCheckoutEngine:
    """Atomic transactional checkout and sales-return engine.

    Validates aggregate stock availability in base units via UnitConversionService,
    deducts/restocks inventory via StockEngine with immutable unit snapshots,
    and updates financial ledgers atomically.
    """

    def __init__(self, db: Session):
        self.db = db
        self.stock_engine = StockEngine(db)
        self.unit_conversion = UnitConversionService(db)

    def _log_activity(
        self, user_id: int | None, action: str, resource_id: str, details: str
    ) -> None:
        """Attach an audit row to the same transaction as the sale/refund."""
        self.db.add(
            UserActivityLog(
                user_id=user_id,
                action=action,
                resource_type="order",
                resource_id=resource_id,
                details=details[:500],
            )
        )

    def checkout(
        self,
        request: CheckoutRequest,
        *,
        actor_role: UserRole | str = UserRole.OWNER,
        actor_user_id: int | None = None,
    ) -> Order:
        role = actor_role.value if isinstance(actor_role, UserRole) else str(actor_role).upper()
        if request.client_request_id:
            existing_order = self.db.scalars(
                select(Order)
                .options(joinedload(Order.items), joinedload(Order.charges))
                .where(Order.client_request_id == request.client_request_id)
            ).first()
            if existing_order:
                return existing_order

        warehouse_id = (
            request.warehouse_id or self.stock_engine.get_or_create_default_warehouse().id
        )

        # 1. Fetch products, resolve units, and compute aggregate base quantities
        order_items_to_create = []
        price_overrides: list[dict[str, str]] = []
        subtotal = Decimal("0.00")
        aggregate_base_by_product: dict[int, tuple[Product, Decimal]] = {}

        for item in request.items:
            product = self.db.get(Product, item.product_id)
            if not product:
                raise ValueError(f"Product ID {item.product_id} not found.")
            if not product.is_active:
                raise ValueError(f"Product {product.name} ({product.sku}) is inactive.")

            product_unit, base_quantity, conversion_factor, unit_code = (
                self.unit_conversion.resolve_line(
                    product, item.product_unit_id, item.quantity, purpose="sale"
                )
            )

            # The server is the single source of truth for prices. A client-supplied
            # price is only honoured for managers/owners and is always audited.
            authoritative_price = self.unit_conversion.resolve_selling_price(
                product, product_unit, request.price_tier
            ).quantize(Decimal("0.01"))
            unit_price = authoritative_price
            if item.unit_price is not None:
                requested_price = item.unit_price.quantize(Decimal("0.01"))
                if requested_price != authoritative_price:
                    if role not in {UserRole.OWNER.value, UserRole.MANAGER.value}:
                        raise ValueError(
                            f"Changing the selling price of {product.name} requires a "
                            "manager or owner login."
                        )
                    if not get_settings().allow_manager_price_override:
                        raise ValueError("Manual price overrides are disabled for this business.")
                    if requested_price < Decimal("0.00"):
                        raise ValueError("Unit price cannot be negative.")
                    unit_price = requested_price
                    price_overrides.append(
                        {
                            "product": f"{product.name} ({product.sku})",
                            "from": str(authoritative_price),
                            "to": str(requested_price),
                        }
                    )
            line_total = (unit_price * item.quantity).quantize(Decimal("0.01"))
            subtotal += line_total

            prev_product, prev_base = aggregate_base_by_product.get(
                product.id, (product, Decimal(0))
            )
            aggregate_base_by_product[product.id] = (prev_product, prev_base + base_quantity)

            order_items_to_create.append(
                (
                    product,
                    item.quantity,
                    base_quantity,
                    product.cost_price,
                    unit_price,
                    line_total,
                    product_unit,
                    unit_code,
                    conversion_factor,
                )
            )

        # Revalidate aggregate stock across all lines of the same product before any mutation
        for prod_id, (product, total_base_needed) in aggregate_base_by_product.items():
            level = self.stock_engine.get_or_create_stock_level(prod_id, warehouse_id)
            available = Decimal(str(level.quantity_on_hand))
            if available < total_base_needed:
                raise InsufficientStockError(
                    f"Insufficient stock for {product.name}. "
                    f"Available: {available.normalize()} {product.unit_of_measure}, "
                    f"requested total: {total_base_needed.normalize()} {product.unit_of_measure}."
                )

        charges_to_create: list[OrderCharge] = []
        additional_charges_total = Decimal("0.00")
        for charge in request.additional_charges:
            clean_label = charge.label.strip()
            if not clean_label:
                raise ValueError("Additional charge label cannot be empty.")
            amt = charge.amount.quantize(Decimal("0.01"))
            if amt == Decimal("0.00"):
                continue
            additional_charges_total += amt
            charges_to_create.append(
                OrderCharge(
                    label=clean_label,
                    amount=amt,
                    notes=charge.notes.strip() if charge.notes and charge.notes.strip() else None,
                )
            )

        discount = request.discount.quantize(Decimal("0.01"))
        if discount < Decimal("0.00"):
            raise ValueError("Discount cannot be negative.")
        if discount > subtotal:
            raise ValueError(
                f"Discount (₦{discount:,.2f}) cannot exceed the order subtotal (₦{subtotal:,.2f})."
            )
        if discount > Decimal("0.00"):
            settings = get_settings()
            max_percent = (
                Decimal(str(settings.manager_max_discount_percent))
                if role in {UserRole.OWNER.value, UserRole.MANAGER.value}
                else Decimal(str(settings.cashier_max_discount_percent))
            )
            allowed_discount = (subtotal * max_percent / Decimal(100)).quantize(Decimal("0.01"))
            if discount > allowed_discount:
                raise ValueError(
                    f"A discount of ₦{discount:,.2f} exceeds the {max_percent.normalize()}% "
                    f"limit for this login (maximum ₦{allowed_discount:,.2f}). "
                    "Ask a manager or owner to approve a larger discount."
                )

        total_amount = max(Decimal("0.00"), subtotal - discount + additional_charges_total)

        customer: Customer | None = None
        if request.customer_id is not None:
            customer = self.db.get(Customer, request.customer_id)
            if not customer:
                raise ValueError(f"Customer #{request.customer_id} not found.")

        is_credit_or_partial = (
            request.payment_method == PaymentMethod.CREDIT or request.amount_paid < total_amount
        )

        if is_credit_or_partial:
            if not customer:
                if request.payment_method != PaymentMethod.CREDIT:
                    raise ValueError(
                        f"Insufficient payment. Total due is {total_amount}, paid {request.amount_paid}."
                    )
                raise ValueError(
                    "Credit sales require selecting a registered customer."
                )
            if customer.status != CustomerStatus.ACTIVE.value:
                raise ValueError(
                    f"Customer {customer.name} ({customer.code}) is {customer.status} and cannot buy on credit."
                )
            balance_due = max(Decimal("0.00"), total_amount - request.amount_paid)
            if (
                customer.credit_limit > Decimal("0.00")
                and (customer.outstanding_balance + balance_due) > customer.credit_limit
            ):
                available = max(Decimal("0.00"), customer.credit_limit - customer.outstanding_balance)
                raise CreditLimitExceededError(
                    f"Credit limit exceeded for {customer.name}. Available credit: ₦{available:,.2f}, required: ₦{balance_due:,.2f}."
                )
            payment_status = "UNPAID" if request.amount_paid == Decimal("0.00") else "PARTIAL"
            change_given = Decimal("0.00")
        else:
            balance_due = Decimal("0.00")
            payment_status = "PAID"
            change_given = max(Decimal("0.00"), request.amount_paid - total_amount)

        receipt_number = generate_receipt_number()

        # 2. Create Order
        order = Order(
            receipt_number=receipt_number,
            status=OrderStatus.COMPLETED.value,
            subtotal=subtotal,
            discount=discount,
            additional_charges_total=additional_charges_total,
            total_amount=total_amount,
            payment_method=request.payment_method.value,
            amount_paid=request.amount_paid,
            change_given=change_given,
            balance_due=balance_due,
            payment_status=payment_status,
            customer_id=customer.id if customer else None,
            customer_name=customer.name if customer else request.customer_name,
            notes=request.notes,
            terminal_identifier=request.terminal_identifier,
            client_request_id=request.client_request_id,
            created_by_user_id=request.created_by_user_id,
        )
        self.db.add(order)
        self.db.flush()

        if discount > Decimal("0.00"):
            self._log_activity(
                actor_user_id,
                "POS_DISCOUNT",
                str(order.id),
                f"Discount ₦{discount:,.2f} on {receipt_number} "
                f"(subtotal ₦{subtotal:,.2f}, total ₦{total_amount:,.2f}).",
            )
        for override in price_overrides:
            self._log_activity(
                actor_user_id,
                "POS_PRICE_OVERRIDE",
                str(order.id),
                f"{override['product']} price changed from ₦{override['from']} to "
                f"₦{override['to']} on {receipt_number}.",
            )

        for charge_row in charges_to_create:
            charge_row.order_id = order.id
            self.db.add(charge_row)

        # 3. Deduct inventory & create order items
        for (
            product,
            quantity,
            base_quantity,
            unit_cost,
            unit_price,
            line_total,
            product_unit,
            unit_code,
            conversion_factor,
        ) in order_items_to_create:
            self.stock_engine.record_movement(
                product_id=product.id,
                warehouse_id=warehouse_id,
                movement_type=MovementType.SALE,
                quantity_delta=-base_quantity,
                unit_cost=unit_cost,
                reference=receipt_number,
                notes=f"POS Sale: Order #{order.id}",
                allow_negative=False,
                product_unit_id=product_unit.id if product_unit else None,
                transaction_unit_code=unit_code,
                transaction_quantity=quantity,
                conversion_factor=conversion_factor,
                base_quantity=base_quantity,
            )

            order_item = OrderItem(
                order_id=order.id,
                product_id=product.id,
                product_name=product.name,
                product_sku=product.sku,
                quantity=quantity,
                unit_cost=unit_cost,
                unit_price=unit_price,
                line_total=line_total,
                product_unit_id=product_unit.id if product_unit else None,
                transaction_unit_code=unit_code,
                transaction_quantity=quantity,
                conversion_factor=conversion_factor,
                base_quantity=base_quantity,
            )
            self.db.add(order_item)

        if is_credit_or_partial and customer is not None:
            cust_svc = CustomerService(self.db)
            cust_svc.append_ledger_entry(
                customer=customer,
                entry_type=LedgerEntryType.CREDIT_SALE,
                reference=receipt_number,
                description=f"Credit invoice {receipt_number}",
                debit=total_amount,
                credit=Decimal("0.00"),
                related_order_id=order.id,
                created_by=request.terminal_identifier,
            )
            if request.amount_paid > Decimal("0.00"):
                cust_svc.append_ledger_entry(
                    customer=customer,
                    entry_type=LedgerEntryType.PAYMENT,
                    reference=f"{receipt_number}-DEP",
                    description=f"Deposit on invoice {receipt_number} ({request.payment_method.value})",
                    debit=Decimal("0.00"),
                    credit=request.amount_paid,
                    related_order_id=order.id,
                    created_by=request.terminal_identifier,
                )

        cash_received = min(request.amount_paid, total_amount)
        if cash_received > Decimal("0.00"):
            self.db.add(
                CashbookEntry(
                    entry_type=PaymentType.INFLOW.value,
                    category="SALE",
                    amount=cash_received,
                    payment_method=request.payment_method.value,
                    reference=receipt_number,
                    description=f"Sale receipt {receipt_number}",
                )
            )

        self.db.commit()
        self.db.refresh(order)
        return order

    def return_order_items(
        self,
        receipt_number: str,
        request: SalesReturnRequest,
        *,
        actor_user_id: int | None = None,
    ) -> Order:
        """Process a customer return against a completed order using unified UOM conversion."""
        order = self.db.scalars(
            select(Order)
            .options(joinedload(Order.items))
            .where(Order.receipt_number == receipt_number)
        ).first()
        if not order:
            raise ValueError(f"Order {receipt_number} not found.")

        if order.status == OrderStatus.REFUNDED.value:
            raise ValueError(f"Order {receipt_number} has already been fully refunded.")
        if order.status not in {
            OrderStatus.COMPLETED.value,
            OrderStatus.PARTIALLY_RETURNED.value,
        }:
            raise ValueError(
                f"Only completed sales can be returned. Order {receipt_number} is {order.status}."
            )

        warehouse_id = self.stock_engine.get_or_create_default_warehouse().id

        # Aggregate original sold base quantities and line values per product on this order
        sold_base_by_product: dict[int, Decimal] = {}
        sold_value_by_product: dict[int, Decimal] = {}
        for oi in order.items:
            base_q = Decimal(str(oi.base_quantity if oi.base_quantity is not None else oi.quantity))
            sold_base_by_product[oi.product_id] = sold_base_by_product.get(oi.product_id, Decimal(0)) + base_q
            sold_value_by_product[oi.product_id] = sold_value_by_product.get(oi.product_id, Decimal(0)) + oi.line_total

        # Refunds must be based on what the customer actually owed/paid for the order
        # (after discount and including charges), not the pre-discount list value.
        # Allocate the order total across products in proportion to their line value so
        # that a full return refunds exactly the order total, never more.
        order_subtotal = Decimal(str(order.subtotal))
        order_total = Decimal(str(order.total_amount))
        paid_per_base_by_product: dict[int, Decimal] = {}
        for pid, line_value in sold_value_by_product.items():
            sold_base = sold_base_by_product.get(pid, Decimal(0))
            if order_subtotal > Decimal("0.00") and sold_base > Decimal("0.00"):
                paid_value = line_value * order_total / order_subtotal
                paid_per_base_by_product[pid] = paid_value / sold_base
            else:
                paid_per_base_by_product[pid] = Decimal("0.00")

        # Subtract already returned base quantities for this receipt
        prior_returns = list(
            self.db.scalars(
                select(StockMovement).where(
                    StockMovement.reference == receipt_number,
                    StockMovement.movement_type == MovementType.RETURN.value,
                )
            ).all()
        )
        returned_base_by_product: dict[int, Decimal] = {}
        for mv in prior_returns:
            returned_base_by_product[mv.product_id] = (
                returned_base_by_product.get(mv.product_id, Decimal(0))
                + Decimal(str(mv.quantity_delta))
            )

        prior_refund_value = sum(
            (
                paid_per_base_by_product.get(pid, Decimal("0.00")) * base_qty
                for pid, base_qty in returned_base_by_product.items()
            ),
            Decimal("0.00"),
        )
        remaining_refundable = max(
            Decimal("0.00"), (order_total - prior_refund_value).quantize(Decimal("0.01"))
        )

        total_refund = Decimal("0.00")
        movements_to_apply = []
        requested_by_product: dict[int, Decimal] = {}

        for ret_item in request.items:
            product = self.db.get(Product, ret_item.product_id)
            if not product:
                raise ValueError(f"Product ID {ret_item.product_id} not found.")
            if ret_item.product_id not in sold_base_by_product:
                raise ValueError(f"Product {product.name} was not part of receipt {receipt_number}.")

            product_unit, base_qty, conversion_factor, unit_code = (
                self.unit_conversion.resolve_line(
                    product, ret_item.product_unit_id, ret_item.quantity, purpose="any"
                )
            )

            sold_total = sold_base_by_product[ret_item.product_id]
            already_returned = returned_base_by_product.get(ret_item.product_id, Decimal(0))
            pending = requested_by_product.get(ret_item.product_id, Decimal(0)) + base_qty
            if already_returned + pending > sold_total:
                remaining = max(Decimal(0), sold_total - already_returned)
                raise ValueError(
                    f"Return quantity exceeds remaining returnable balance for {product.name} "
                    f"({remaining.normalize()} {product.unit_of_measure} returnable)."
                )
            requested_by_product[ret_item.product_id] = pending

            # Refund at the effective paid-per-base-unit rate for this order line
            avg_base_price = paid_per_base_by_product.get(
                ret_item.product_id, Decimal("0.00")
            )
            line_refund = (avg_base_price * base_qty).quantize(Decimal("0.01"))
            total_refund += line_refund
            movements_to_apply.append(
                (product, ret_item.quantity, base_qty, product_unit, unit_code, conversion_factor)
            )

        fully_returned = all(
            (returned_base_by_product.get(pid, Decimal(0)) + requested_by_product.get(pid, Decimal(0)))
            >= sold_total
            for pid, sold_total in sold_base_by_product.items()
        )
        # Never refund more than the order total actually charged (minus prior refunds).
        total_refund = (
            remaining_refundable
            if fully_returned
            else min(total_refund, remaining_refundable)
        )

        clean_reason = request.reason.strip() if request.reason and request.reason.strip() else "Customer return"

        for product, qty, base_qty, product_unit, unit_code, conversion_factor in movements_to_apply:
            self.stock_engine.record_movement(
                product_id=product.id,
                warehouse_id=warehouse_id,
                movement_type=MovementType.RETURN,
                quantity_delta=base_qty,
                unit_cost=product.cost_price,
                reference=receipt_number,
                notes=f"Sales Return ({receipt_number}): {clean_reason}"[:255],
                product_unit_id=product_unit.id if product_unit else None,
                transaction_unit_code=unit_code,
                transaction_quantity=qty,
                conversion_factor=conversion_factor,
                base_quantity=base_qty,
            )

        if total_refund > Decimal("0.00"):
            if order.customer_id and order.balance_due > Decimal("0.00"):
                customer = self.db.get(Customer, order.customer_id)
                if customer:
                    credit_reduction = min(total_refund, order.balance_due)
                    order.balance_due -= credit_reduction
                    if order.balance_due <= Decimal("0.00"):
                        order.balance_due = Decimal("0.00")
                        order.payment_status = "PAID"
                    CustomerService(self.db).append_ledger_entry(
                        customer=customer,
                        entry_type=LedgerEntryType.ADJUSTMENT,
                        reference=f"RET-{receipt_number}",
                        description=f"Credit note for return on {receipt_number}: {clean_reason}"[:255],
                        debit=Decimal("0.00"),
                        credit=credit_reduction,
                        related_order_id=order.id,
                    )
                    cash_refund = total_refund - credit_reduction
                    if cash_refund > Decimal("0.00"):
                        self.db.add(
                            CashbookEntry(
                                entry_type=PaymentType.OUTFLOW.value,
                                category="SALES_RETURN",
                                amount=cash_refund,
                                payment_method=request.refund_method.value,
                                reference=receipt_number,
                                description=f"Cash refund for {receipt_number}: {clean_reason}"[:255],
                            )
                        )
            else:
                self.db.add(
                    CashbookEntry(
                        entry_type=PaymentType.OUTFLOW.value,
                        category="SALES_RETURN",
                        amount=total_refund,
                        payment_method=request.refund_method.value,
                        reference=receipt_number,
                        description=f"Sales return refund for {receipt_number}: {clean_reason}"[:255],
                    )
                )

        # Reflect the remaining returnable state on the order
        if fully_returned:
            order.status = OrderStatus.REFUNDED.value
        else:
            order.status = OrderStatus.PARTIALLY_RETURNED.value

        self._log_activity(
            actor_user_id,
            "POS_RETURN",
            str(order.id),
            f"Return on {receipt_number}: refund ₦{total_refund:,.2f}. {clean_reason}",
        )

        self.db.commit()
        self.db.refresh(order)
        return order
