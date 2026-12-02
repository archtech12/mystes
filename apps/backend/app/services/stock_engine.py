from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.inventory import MovementType, Product, StockLevel, StockMovement, Warehouse


class InsufficientStockError(ValueError):
    """Raised when an operation would drive a warehouse stock level negative."""


class StockEngine:
    """Authoritative transactional engine for all stock inventory mutations.

    Every balance change creates an auditable StockMovement ledger record and updates
    the current StockLevel row inside the same database transaction.
    """

    def __init__(self, db: Session):
        self.db = db

    def get_or_create_default_warehouse(self) -> Warehouse:
        stmt = select(Warehouse).where(Warehouse.is_default == True)
        warehouse = self.db.scalars(stmt).first()
        if not warehouse:
            stmt_any = select(Warehouse).order_by(Warehouse.id)
            warehouse = self.db.scalars(stmt_any).first()
        if not warehouse:
            warehouse = Warehouse(code="MAIN", name="Main Store", is_default=True)
            self.db.add(warehouse)
            self.db.flush()
        return warehouse

    def get_or_create_stock_level(self, product_id: int, warehouse_id: int) -> StockLevel:
        stmt = select(StockLevel).where(
            StockLevel.product_id == product_id,
            StockLevel.warehouse_id == warehouse_id,
        )
        level = self.db.scalars(stmt).first()
        if not level:
            level = StockLevel(
                product_id=product_id,
                warehouse_id=warehouse_id,
                quantity_on_hand=Decimal("0"),
            )
            self.db.add(level)
            self.db.flush()
        return level

    def record_movement(
        self,
        product_id: int,
        warehouse_id: int,
        movement_type: MovementType,
        quantity_delta: Decimal | int,
        unit_cost: Decimal | None = None,
        reference: str | None = None,
        notes: str | None = None,
        allow_negative: bool = False,
        product_unit_id: int | None = None,
        transaction_unit_code: str | None = None,
        transaction_quantity: Decimal | None = None,
        conversion_factor: Decimal | None = None,
        base_quantity: Decimal | None = None,
    ) -> StockMovement:
        """Apply a signed quantity change to inventory, updating StockLevel and ledger."""
        delta = quantity_delta if isinstance(quantity_delta, Decimal) else Decimal(str(quantity_delta))
        level = self.get_or_create_stock_level(product_id, warehouse_id)
        before = Decimal(str(level.quantity_on_hand))
        after = before + delta

        if after < Decimal("0") and not allow_negative:
            raise InsufficientStockError(
                f"Insufficient stock for product {product_id} in warehouse {warehouse_id}. "
                f"Available: {before.normalize()}, requested change: {delta.normalize()}"
            )

        if unit_cost is None:
            prod = self.db.get(Product, product_id)
            unit_cost = prod.cost_price if prod else Decimal("0.00")

        movement = StockMovement(
            product_id=product_id,
            warehouse_id=warehouse_id,
            movement_type=movement_type.value,
            quantity_delta=delta,
            quantity_before=before,
            quantity_after=after,
            unit_cost=unit_cost,
            reference=reference,
            notes=notes,
            product_unit_id=product_unit_id,
            transaction_unit_code=transaction_unit_code,
            transaction_quantity=transaction_quantity,
            conversion_factor=conversion_factor,
            base_quantity=base_quantity,
        )
        level.quantity_on_hand = after

        self.db.add(movement)
        self.db.flush()
        return movement
