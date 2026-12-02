"""Authoritative product-unit validation, dimension checks, pricing, and base-quantity conversion."""

from decimal import Decimal
from typing import Literal

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.models.inventory import Product, ProductUnit, Unit

PHYSICAL_DIMENSIONS = {"MASS", "VOLUME", "LENGTH"}


class UnitConversionError(ValueError):
    """Raised for unsupported units, incompatible dimensions, or invalid quantities."""


def serialize_qty(value: Decimal | int | float | None) -> int | float:
    """Serialize exact decimal quantities as int when whole, float when fractional."""
    if value is None:
        return 0
    dec = value if isinstance(value, Decimal) else Decimal(str(value))
    if dec == dec.to_integral_value():
        return int(dec)
    return float(dec.normalize())


class UnitConversionService:
    def __init__(self, db: Session):
        self.db = db

    @staticmethod
    def validate_dimension_compatibility(base_unit: Unit | None, candidate_unit: Unit) -> None:
        """Reject incompatible measurement dimensions (e.g. MASS vs VOLUME or MASS on COUNT)."""
        if base_unit is None:
            if candidate_unit.dimension in PHYSICAL_DIMENSIONS:
                raise UnitConversionError(
                    f"Incompatible unit dimensions: cannot convert {candidate_unit.name} ({candidate_unit.dimension}) to Piece (COUNT)."
                )
            return

        if candidate_unit.dimension == base_unit.dimension:
            return
        # Packaging containers (COUNT, e.g., Bag/Carton/Roll/Sachet) may package physical base goods (e.g., 1 Bag = 50 KG).
        if candidate_unit.dimension == "COUNT" and base_unit.dimension in PHYSICAL_DIMENSIONS:
            return

        raise UnitConversionError(
            f"Incompatible unit dimensions: cannot convert {candidate_unit.name} ({candidate_unit.dimension}) "
            f"to base unit {base_unit.name} ({base_unit.dimension})."
        )

    @staticmethod
    def effective_allows_fractional(product_unit: ProductUnit) -> bool:
        """Return whether fractional quantities are allowed for this product-unit."""
        if product_unit.allows_fractional is not None:
            return bool(product_unit.allows_fractional)
        return bool(product_unit.unit and product_unit.unit.allows_fractional)

    def resolve(
        self,
        product_id: int,
        product_unit_id: int,
        quantity: Decimal,
        *,
        purpose: Literal["sale", "purchase", "any"] = "any",
    ) -> ProductUnit:
        if quantity <= 0:
            raise UnitConversionError("Quantity must be greater than zero.")
        item = self.db.scalars(
            select(ProductUnit)
            .options(joinedload(ProductUnit.unit))
            .where(ProductUnit.id == product_unit_id, ProductUnit.product_id == product_id)
        ).first()
        if not item or not item.is_active or not item.unit.is_active:
            raise UnitConversionError("The selected unit is not available for this product.")
        if item.base_quantity_per_unit <= 0:
            raise UnitConversionError("Conversion factor must be greater than zero.")
        if purpose == "sale" and not item.is_sales_unit:
            raise UnitConversionError("The selected product unit is not available for sales.")
        if purpose == "purchase" and not item.is_purchase_unit:
            raise UnitConversionError("The selected product unit is not available for purchasing.")
        if quantity != quantity.to_integral_value() and not self.effective_allows_fractional(item):
            raise UnitConversionError(f"{item.unit.name} does not allow fractional quantities.")
        return item

    def resolve_default_or_base(
        self,
        product: Product,
        *,
        purpose: Literal["sale", "purchase", "any"],
    ) -> ProductUnit | None:
        """Find default active permitted unit for a product when no product_unit_id was supplied."""
        units = list(
            self.db.scalars(
                select(ProductUnit)
                .options(joinedload(ProductUnit.unit))
                .where(ProductUnit.product_id == product.id, ProductUnit.is_active == True)
                .order_by(ProductUnit.id)
            ).all()
        )
        units = [u for u in units if u.unit and u.unit.is_active]
        if not units:
            return None

        if purpose == "sale":
            candidates = [u for u in units if u.is_sales_unit]
            if not candidates:
                raise UnitConversionError(
                    f"No active selling units are configured for {product.name}."
                )
            for candidate in candidates:
                if candidate.is_default_sale:
                    return candidate
            for candidate in candidates:
                if candidate.base_quantity_per_unit == Decimal(1):
                    return candidate
            return candidates[0]

        if purpose == "purchase":
            candidates = [u for u in units if u.is_purchase_unit]
            if not candidates:
                raise UnitConversionError(
                    f"No active purchase units are configured for {product.name}."
                )
            for candidate in candidates:
                if candidate.is_default_purchase:
                    return candidate
            for candidate in candidates:
                if candidate.base_quantity_per_unit == Decimal(1):
                    return candidate
            return candidates[0]

        for candidate in units:
            if candidate.base_quantity_per_unit == Decimal(1):
                return candidate
        return units[0]

    def resolve_line(
        self,
        product: Product,
        product_unit_id: int | None,
        quantity: Decimal,
        *,
        purpose: Literal["sale", "purchase", "any"],
    ) -> tuple[ProductUnit | None, Decimal, Decimal, str]:
        """Resolve unit, base quantity, conversion factor, and unit code cleanly."""
        if quantity <= 0:
            raise UnitConversionError("Quantity must be greater than zero.")

        if product_unit_id is not None:
            product_unit = self.resolve(product.id, product_unit_id, quantity, purpose=purpose)
            base_qty = (quantity * product_unit.base_quantity_per_unit).quantize(Decimal("0.000001"))
            return (
                product_unit,
                base_qty,
                product_unit.base_quantity_per_unit,
                product_unit.unit.code,
            )

        product_unit = self.resolve_default_or_base(product, purpose=purpose)
        if product_unit is not None:
            if quantity != quantity.to_integral_value() and not self.effective_allows_fractional(product_unit):
                raise UnitConversionError(
                    f"{product_unit.unit.name} does not allow fractional quantities."
                )
            base_qty = (quantity * product_unit.base_quantity_per_unit).quantize(Decimal("0.000001"))
            return (
                product_unit,
                base_qty,
                product_unit.base_quantity_per_unit,
                product_unit.unit.code,
            )

        # Fallback for legacy products created without product_units rows
        if quantity != quantity.to_integral_value():
            base_unit = self.db.get(Unit, product.base_unit_id) if product.base_unit_id else None
            if not (base_unit and base_unit.allows_fractional):
                raise UnitConversionError(
                    f"{product.unit_of_measure} does not allow fractional quantities."
                )
        return (None, quantity.quantize(Decimal("0.000001")), Decimal(1), product.unit_of_measure)

    @staticmethod
    def resolve_selling_price(
        product: Product,
        product_unit: ProductUnit | None,
        price_tier: Literal["RETAIL", "WHOLESALE"] = "RETAIL",
    ) -> Decimal:
        """Authoritatively determine selling price for a product unit without proportional guessing."""
        if product_unit is None:
            return product.selling_price
        if price_tier == "WHOLESALE" and product_unit.wholesale_price is not None:
            return product_unit.wholesale_price
        if product_unit.selling_price is not None:
            return product_unit.selling_price
        if product_unit.base_quantity_per_unit == Decimal(1):
            return product.selling_price
        return product.selling_price * product_unit.base_quantity_per_unit

    def format_packaging_breakdown(self, product: Product, base_qty: Decimal) -> str:
        """Format base quantity using configured packaging hierarchy without altering base truth."""
        if base_qty <= 0:
            return f"0 {product.unit_of_measure}"
        if base_qty != base_qty.to_integral_value():
            return f"{serialize_qty(base_qty)} {product.unit_of_measure}"

        units = list(
            self.db.scalars(
                select(ProductUnit)
                .options(joinedload(ProductUnit.unit))
                .where(ProductUnit.product_id == product.id, ProductUnit.is_active == True)
                .order_by(ProductUnit.base_quantity_per_unit.desc())
            ).all()
        )
        whole_packs = [
            u
            for u in units
            if u.unit
            and u.unit.is_active
            and u.base_quantity_per_unit > 1
            and u.base_quantity_per_unit == u.base_quantity_per_unit.to_integral_value()
        ]
        if not whole_packs:
            return f"{int(base_qty)} {product.unit_of_measure}"

        remaining = int(base_qty)
        parts: list[str] = []
        for pack in whole_packs:
            factor = int(pack.base_quantity_per_unit)
            if factor <= 1 or remaining < factor:
                continue
            count = remaining // factor
            remaining = remaining % factor
            label = pack.unit.name if count == 1 else f"{pack.unit.name}s"
            parts.append(f"{count} {label}")

        base_name = product.unit_of_measure
        if product.base_unit_id:
            bu = self.db.get(Unit, product.base_unit_id)
            if bu:
                base_name = bu.name if remaining == 1 else f"{bu.name}s"
        if remaining > 0 or not parts:
            parts.append(f"{remaining} {base_name}")
        return " + ".join(parts)

    def base_quantity(self, product_id: int, product_unit_id: int, quantity: Decimal) -> Decimal:
        item = self.resolve(product_id, product_unit_id, quantity)
        return quantity * item.base_quantity_per_unit
