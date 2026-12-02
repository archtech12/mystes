import uuid
from datetime import UTC, datetime
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.customer import (
    Customer,
    CustomerCategory,
    CustomerLedgerEntry,
    CustomerPayment,
    CustomerStatus,
    LedgerEntryType,
)
from app.models.finance import CashbookEntry, PaymentType


class DuplicateCustomerError(ValueError):
    """Raised when a customer with the same phone or exact identity already exists."""


class CreditLimitExceededError(ValueError):
    """Raised when a credit purchase exceeds the customer's configured credit limit."""


class CustomerService:
    def __init__(self, db: Session):
        self.db = db

    def _generate_code(self) -> str:
        max_id = self.db.scalar(select(func.max(Customer.id))) or 0
        return f"CUST-{max_id + 1:04d}"

    def create_customer(
        self,
        *,
        name: str,
        phone: str | None = None,
        alt_phone: str | None = None,
        address: str | None = None,
        email: str | None = None,
        category: str = CustomerCategory.RETAIL.value,
        credit_limit: Decimal = Decimal("0.00"),
        opening_balance: Decimal = Decimal("0.00"),
        status: str = CustomerStatus.ACTIVE.value,
        notes: str | None = None,
        created_by: str | None = None,
    ) -> Customer:
        clean_name = name.strip()
        if not clean_name:
            raise ValueError("Customer name is required.")

        clean_phone = phone.strip() if phone and phone.strip() else None
        if clean_phone:
            existing = self.db.scalar(
                select(Customer).where(Customer.phone == clean_phone)
            )
            if existing:
                raise DuplicateCustomerError(
                    f"A customer with phone '{clean_phone}' already exists ({existing.code} - {existing.name})."
                )
        else:
            existing = self.db.scalar(
                select(Customer).where(func.lower(Customer.name) == clean_name.lower())
            )
            if existing:
                raise DuplicateCustomerError(
                    f"A customer named '{clean_name}' already exists ({existing.code})."
                )

        if opening_balance < Decimal("0.00"):
            raise ValueError("Opening balance cannot be negative.")
        if credit_limit < Decimal("0.00"):
            raise ValueError("Credit limit cannot be negative.")

        customer = Customer(
            code=self._generate_code(),
            name=clean_name,
            phone=clean_phone,
            alt_phone=alt_phone.strip() if alt_phone and alt_phone.strip() else None,
            address=address.strip() if address and address.strip() else None,
            email=email.strip() if email and email.strip() else None,
            category=category,
            credit_limit=credit_limit,
            outstanding_balance=Decimal("0.00"),
            status=status,
            notes=notes.strip() if notes and notes.strip() else None,
        )
        self.db.add(customer)
        self.db.flush()

        if opening_balance > Decimal("0.00"):
            self.append_ledger_entry(
                customer=customer,
                entry_type=LedgerEntryType.OPENING_BALANCE,
                reference=f"OPEN-{customer.code}",
                description="Opening account balance",
                debit=opening_balance,
                credit=Decimal("0.00"),
                created_by=created_by,
            )

        self.db.commit()
        self.db.refresh(customer)
        return customer

    def update_customer(
        self,
        customer_id: int,
        *,
        name: str | None = None,
        phone: str | None = None,
        alt_phone: str | None = None,
        address: str | None = None,
        email: str | None = None,
        category: str | None = None,
        credit_limit: Decimal | None = None,
        status: str | None = None,
        notes: str | None = None,
    ) -> Customer:
        customer = self.db.get(Customer, customer_id)
        if not customer:
            raise ValueError(f"Customer #{customer_id} not found.")

        if name is not None:
            clean_name = name.strip()
            if not clean_name:
                raise ValueError("Customer name cannot be empty.")
            customer.name = clean_name

        if phone is not None:
            clean_phone = phone.strip() if phone.strip() else None
            if clean_phone and clean_phone != customer.phone:
                existing = self.db.scalar(
                    select(Customer).where(
                        Customer.phone == clean_phone, Customer.id != customer_id
                    )
                )
                if existing:
                    raise DuplicateCustomerError(
                        f"Phone '{clean_phone}' is already assigned to {existing.name} ({existing.code})."
                    )
            customer.phone = clean_phone

        if alt_phone is not None:
            customer.alt_phone = alt_phone.strip() or None
        if address is not None:
            customer.address = address.strip() or None
        if email is not None:
            customer.email = email.strip() or None
        if category is not None:
            customer.category = category
        if credit_limit is not None:
            if credit_limit < Decimal("0.00"):
                raise ValueError("Credit limit cannot be negative.")
            customer.credit_limit = credit_limit
        if status is not None:
            customer.status = status
        if notes is not None:
            customer.notes = notes.strip() or None

        self.db.commit()
        self.db.refresh(customer)
        return customer

    def append_ledger_entry(
        self,
        *,
        customer: Customer,
        entry_type: LedgerEntryType,
        reference: str,
        description: str,
        debit: Decimal = Decimal("0.00"),
        credit: Decimal = Decimal("0.00"),
        related_order_id: int | None = None,
        related_payment_id: int | None = None,
        created_by: str | None = None,
    ) -> CustomerLedgerEntry:
        new_balance = customer.outstanding_balance + debit - credit
        customer.outstanding_balance = new_balance

        entry = CustomerLedgerEntry(
            customer_id=customer.id,
            entry_type=entry_type.value,
            reference=reference,
            description=description,
            debit=debit,
            credit=credit,
            running_balance=new_balance,
            related_order_id=related_order_id,
            related_payment_id=related_payment_id,
            created_by=created_by,
        )
        self.db.add(entry)
        self.db.flush()
        return entry

    def record_payment(
        self,
        *,
        customer_id: int,
        amount: Decimal,
        payment_method: str = "CASH",
        reference: str | None = None,
        bank_details: str | None = None,
        notes: str | None = None,
        created_by: str | None = None,
    ) -> CustomerPayment:
        if amount <= Decimal("0.00"):
            raise ValueError("Payment amount must be greater than zero.")

        customer = self.db.get(Customer, customer_id)
        if not customer:
            raise ValueError(f"Customer #{customer_id} not found.")

        ref = (
            reference.strip()
            if reference and reference.strip()
            else f"CPAY-{datetime.now(UTC).strftime('%Y%m%d%H%M')}-{uuid.uuid4().hex[:5].upper()}"
        )

        # Idempotency check
        existing = self.db.scalar(
            select(CustomerPayment).where(CustomerPayment.reference == ref)
        )
        if existing:
            return existing

        payment = CustomerPayment(
            reference=ref,
            customer_id=customer.id,
            amount=amount,
            payment_method=payment_method,
            bank_details=bank_details.strip() if bank_details and bank_details.strip() else None,
            notes=notes.strip() if notes and notes.strip() else None,
            status="COMPLETED",
            created_by=created_by,
        )
        self.db.add(payment)
        self.db.flush()

        desc = f"Payment received ({payment_method})"
        if notes and notes.strip():
            desc = f"{desc} — {notes.strip()}"

        self.append_ledger_entry(
            customer=customer,
            entry_type=LedgerEntryType.PAYMENT,
            reference=ref,
            description=desc[:255],
            debit=Decimal("0.00"),
            credit=amount,
            related_payment_id=payment.id,
            created_by=created_by,
        )

        cashbook = CashbookEntry(
            entry_type=PaymentType.INFLOW.value,
            category="CUSTOMER_PAYMENT",
            amount=amount,
            payment_method=payment_method,
            reference=ref,
            description=f"Customer payment: {customer.name} ({customer.code})",
        )
        self.db.add(cashbook)

        self.db.commit()
        self.db.refresh(payment)
        return payment

    def reverse_payment(
        self,
        *,
        payment_id: int,
        reason: str,
        created_by: str | None = None,
    ) -> CustomerPayment:
        payment = self.db.get(CustomerPayment, payment_id)
        if not payment:
            raise ValueError(f"Payment #{payment_id} not found.")
        if payment.status == "REVERSED":
            raise ValueError(f"Payment {payment.reference} has already been reversed.")

        customer = self.db.get(Customer, payment.customer_id)
        if not customer:
            raise ValueError("Associated customer not found.")

        clean_reason = reason.strip() or "Payment reversal"
        rev_ref = f"REV-{payment.reference}"

        payment.status = "REVERSED"

        self.append_ledger_entry(
            customer=customer,
            entry_type=LedgerEntryType.PAYMENT_REVERSAL,
            reference=rev_ref,
            description=f"Reversal of {payment.reference}: {clean_reason}"[:255],
            debit=payment.amount,
            credit=Decimal("0.00"),
            related_payment_id=payment.id,
            created_by=created_by,
        )

        cashbook = CashbookEntry(
            entry_type=PaymentType.OUTFLOW.value,
            category="PAYMENT_REVERSAL",
            amount=payment.amount,
            payment_method=payment.payment_method,
            reference=rev_ref,
            description=f"Customer payment reversal: {customer.name} ({clean_reason})"[:255],
        )
        self.db.add(cashbook)

        self.db.commit()
        self.db.refresh(payment)
        return payment

    def record_adjustment(
        self,
        *,
        customer_id: int,
        debit: Decimal = Decimal("0.00"),
        credit: Decimal = Decimal("0.00"),
        description: str,
        reference: str | None = None,
        created_by: str | None = None,
    ) -> CustomerLedgerEntry:
        if debit < Decimal("0.00") or credit < Decimal("0.00"):
            raise ValueError("Adjustment amounts cannot be negative.")
        if debit == Decimal("0.00") and credit == Decimal("0.00"):
            raise ValueError("Either debit or credit must be greater than zero.")
        if debit > Decimal("0.00") and credit > Decimal("0.00"):
            raise ValueError("Provide either a debit or a credit, not both.")

        customer = self.db.get(Customer, customer_id)
        if not customer:
            raise ValueError(f"Customer #{customer_id} not found.")

        ref = (
            reference.strip()
            if reference and reference.strip()
            else f"ADJ-{datetime.now(UTC).strftime('%Y%m%d%H%M')}-{uuid.uuid4().hex[:5].upper()}"
        )

        entry = self.append_ledger_entry(
            customer=customer,
            entry_type=LedgerEntryType.ADJUSTMENT,
            reference=ref,
            description=description.strip() or "Account adjustment",
            debit=debit,
            credit=credit,
            created_by=created_by,
        )
        self.db.commit()
        self.db.refresh(entry)
        return entry
