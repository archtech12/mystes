import csv
import io
from datetime import UTC, datetime
from decimal import Decimal
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.core.auth import require_role, require_terminal_auth
from app.core.licensing import LicenceStatus, require_active_licence
from app.database.session import get_db
from app.models.auth import User, UserRole
from app.models.inventory import (
    Category,
    MovementType,
    Product,
    ProductUnit,
    StockLevel,
    StockMovement,
    Unit,
)
from app.services.stock_engine import InsufficientStockError, StockEngine
from app.services.unit_conversion import (
    UnitConversionError,
    UnitConversionService,
    serialize_qty,
)

router = APIRouter(prefix="/inventory", tags=["inventory"])


# Schemas
class CategorySchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    description: str | None = None


class CategoryCreate(BaseModel):
    name: str
    description: str | None = None


class UnitSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    code: str
    name: str
    dimension: str
    allows_fractional: bool
    is_active: bool


class UnitCreate(BaseModel):
    code: str = Field(min_length=1, max_length=20)
    name: str = Field(min_length=1, max_length=60)
    dimension: str = Field(default="COUNT", max_length=20)
    allows_fractional: bool = False


class UnitUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=60)
    allows_fractional: bool | None = None
    is_active: bool | None = None


class UnitStatusUpdate(BaseModel):
    is_active: bool


class ProductUnitSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    product_id: int
    unit_id: int
    unit_code: str | None = None
    unit_name: str | None = None
    unit_dimension: str | None = None
    unit_allows_fractional: bool = False
    base_quantity_per_unit: Decimal
    selling_price: Decimal | None = None
    wholesale_price: Decimal | None = None
    purchase_price: Decimal | None = None
    barcode: str | None = None
    allows_fractional: bool | None = None
    effective_allows_fractional: bool = False
    is_purchase_unit: bool
    is_sales_unit: bool
    is_default_purchase: bool
    is_default_sale: bool
    is_active: bool


class ProductUnitCreate(BaseModel):
    unit_id: int
    base_quantity_per_unit: Decimal = Field(gt=0, max_digits=18, decimal_places=6)
    selling_price: Decimal | None = Field(default=None, ge=0)
    wholesale_price: Decimal | None = Field(default=None, ge=0)
    purchase_price: Decimal | None = Field(default=None, ge=0)
    barcode: str | None = Field(default=None, max_length=100)
    allows_fractional: bool | None = None
    is_purchase_unit: bool = False
    is_sales_unit: bool = True
    is_default_purchase: bool = False
    is_default_sale: bool = False


class ProductUnitUpdate(BaseModel):
    base_quantity_per_unit: Decimal | None = Field(default=None, gt=0, max_digits=18, decimal_places=6)
    selling_price: Decimal | None = Field(default=None, ge=0)
    wholesale_price: Decimal | None = Field(default=None, ge=0)
    purchase_price: Decimal | None = Field(default=None, ge=0)
    barcode: str | None = Field(default=None, max_length=100)
    allows_fractional: bool | None = None
    is_purchase_unit: bool | None = None
    is_sales_unit: bool | None = None
    is_default_purchase: bool | None = None
    is_default_sale: bool | None = None
    is_active: bool | None = None


class ProductSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    sku: str
    barcode: str | None = None
    name: str
    description: str | None = None
    category_id: int | None = None
    unit_of_measure: str
    base_unit_id: int | None = None
    cost_price: Decimal
    selling_price: Decimal
    reorder_level: int | float
    is_active: bool
    total_quantity_on_hand: int | float = 0
    default_sale_unit_id: int | None = None
    default_sale_unit_code: str | None = None
    default_sale_price: Decimal | None = None
    default_wholesale_price: Decimal | None = None
    default_purchase_unit_id: int | None = None
    stock_display: str | None = None

    @field_validator("reorder_level", "total_quantity_on_hand", mode="before")
    @classmethod
    def _clean_qty(cls, v: Decimal | int | float | None) -> int | float:
        return serialize_qty(v)


class ProductCreate(BaseModel):
    sku: str = Field(min_length=1, max_length=50)
    barcode: str | None = Field(default=None, max_length=100)
    name: str = Field(min_length=1, max_length=200)
    description: str | None = None
    category_id: int | None = None
    unit_of_measure: str = Field(default="PCS", max_length=30)
    base_unit_id: int | None = None
    cost_price: Decimal = Field(default=Decimal("0.00"), ge=0)
    selling_price: Decimal = Field(default=Decimal("0.00"), ge=0)
    reorder_level: Decimal = Field(default=Decimal("5"), ge=0)
    initial_quantity: Decimal = Field(default=Decimal("0"), ge=0)
    warehouse_id: int | None = None


class ProductUpdate(BaseModel):
    sku: str | None = Field(default=None, min_length=1, max_length=50)
    barcode: str | None = Field(default=None, max_length=100)
    name: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = None
    category_id: int | None = None
    unit_of_measure: str | None = Field(default=None, max_length=30)
    cost_price: Decimal | None = Field(default=None, ge=0)
    selling_price: Decimal | None = Field(default=None, ge=0)
    reorder_level: Decimal | None = Field(default=None, ge=0)
    is_active: bool | None = None


class ProductStatusUpdate(BaseModel):
    is_active: bool


class StockMovementCreate(BaseModel):
    product_id: int
    warehouse_id: int | None = None
    movement_type: MovementType
    quantity_delta: Decimal
    unit_cost: Decimal | None = None
    reference: str | None = None
    notes: str | None = None
    product_unit_id: int | None = None
    transaction_quantity: Decimal | None = Field(default=None, gt=0)


class StockMovementSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    product_id: int
    warehouse_id: int
    movement_type: str
    quantity_delta: int | float
    quantity_before: int | float
    quantity_after: int | float
    unit_cost: Decimal
    reference: str | None = None
    notes: str | None = None
    product_unit_id: int | None = None
    transaction_unit_code: str | None = None
    transaction_quantity: Decimal | None = None
    conversion_factor: Decimal | None = None
    base_quantity: Decimal | None = None

    @field_validator("quantity_delta", "quantity_before", "quantity_after", mode="before")
    @classmethod
    def _clean_qty(cls, v: Decimal | int | float | None) -> int | float:
        return serialize_qty(v)


def _to_product_unit_schema(item: ProductUnit) -> ProductUnitSchema:
    return ProductUnitSchema(
        id=item.id,
        product_id=item.product_id,
        unit_id=item.unit_id,
        unit_code=item.unit.code if item.unit else None,
        unit_name=item.unit.name if item.unit else None,
        unit_dimension=item.unit.dimension if item.unit else None,
        unit_allows_fractional=bool(item.unit.allows_fractional) if item.unit else False,
        base_quantity_per_unit=item.base_quantity_per_unit,
        selling_price=item.selling_price,
        wholesale_price=item.wholesale_price,
        purchase_price=item.purchase_price,
        barcode=item.barcode,
        allows_fractional=item.allows_fractional,
        effective_allows_fractional=UnitConversionService.effective_allows_fractional(item),
        is_purchase_unit=item.is_purchase_unit,
        is_sales_unit=item.is_sales_unit,
        is_default_purchase=item.is_default_purchase,
        is_default_sale=item.is_default_sale,
        is_active=item.is_active,
    )


def _enrich_product_schema(
    db: Session,
    product: Product,
    total_qty: Decimal,
    units_for_product: list[ProductUnit] | None = None,
) -> ProductSchema:
    schema = ProductSchema.model_validate(product)
    qty_dec = total_qty if isinstance(total_qty, Decimal) else Decimal(str(total_qty or 0))
    schema.total_quantity_on_hand = serialize_qty(qty_dec)

    if units_for_product is None:
        units_for_product = list(
            db.scalars(
                select(ProductUnit)
                .options(joinedload(ProductUnit.unit))
                .where(ProductUnit.product_id == product.id, ProductUnit.is_active == True)
                .order_by(ProductUnit.id)
            ).all()
        )
    active_units = [u for u in units_for_product if u.is_active and u.unit and u.unit.is_active]

    sale_candidates = [u for u in active_units if u.is_sales_unit]
    default_sale = next((u for u in sale_candidates if u.is_default_sale), None)
    if not default_sale:
        default_sale = next(
            (u for u in sale_candidates if u.base_quantity_per_unit == Decimal(1)),
            sale_candidates[0] if sale_candidates else None,
        )
    schema.default_sale_unit_id = default_sale.id if default_sale else None
    schema.default_sale_unit_code = (
        default_sale.unit.code if default_sale and default_sale.unit else product.unit_of_measure
    )
    schema.default_sale_price = (
        default_sale.selling_price
        if default_sale and default_sale.selling_price is not None
        else product.selling_price
    )
    schema.default_wholesale_price = (
        default_sale.wholesale_price
        if default_sale and default_sale.wholesale_price is not None
        else None
    )
    schema.default_sale_unit_code = default_sale.unit.code if default_sale and default_sale.unit else None
    schema.default_sale_price = UnitConversionService.resolve_selling_price(product, default_sale)
    schema.default_wholesale_price = UnitConversionService.resolve_selling_price(
        product, default_sale, "WHOLESALE"
    )

    purchase_candidates = [u for u in active_units if u.is_purchase_unit]
    default_purchase = next((u for u in purchase_candidates if u.is_default_purchase), None)
    if not default_purchase:
        default_purchase = next(
            (u for u in purchase_candidates if u.base_quantity_per_unit == Decimal(1)),
            purchase_candidates[0] if purchase_candidates else None,
        )
    schema.default_purchase_unit_id = default_purchase.id if default_purchase else None

    schema.stock_display = UnitConversionService(db).format_packaging_breakdown(product, qty_dec)
    return schema


# Routes
@router.get("/units", response_model=list[UnitSchema])
def list_units(
    include_inactive: bool = False,
    db: Session = Depends(get_db),
    _auth: str = Depends(require_terminal_auth),
) -> list[Unit]:
    stmt = select(Unit).order_by(Unit.dimension, Unit.name)
    if not include_inactive:
        stmt = stmt.where(Unit.is_active == True)
    return list(db.scalars(stmt).all())


@router.post("/units", response_model=UnitSchema, status_code=201)
def create_unit(
    payload: UnitCreate,
    db: Session = Depends(get_db),
    _auth: str = Depends(require_terminal_auth),
    _user: User = Depends(require_role(UserRole.OWNER, UserRole.MANAGER, UserRole.STOREKEEPER)),
) -> Unit:
    code = payload.code.strip().upper()
    name = payload.name.strip()
    if db.scalars(select(Unit).where((Unit.code == code) | (Unit.name.ilike(name)))).first():
        raise HTTPException(status_code=400, detail="A unit with this code or name already exists.")
    dimension = payload.dimension.strip().upper()
    if dimension not in {"COUNT", "MASS", "VOLUME", "LENGTH"}:
        raise HTTPException(status_code=400, detail="Dimension must be COUNT, MASS, VOLUME, or LENGTH.")
    unit = Unit(
        code=code,
        name=name,
        dimension=dimension,
        allows_fractional=payload.allows_fractional,
    )
    db.add(unit)
    db.commit()
    db.refresh(unit)
    return unit


@router.put("/units/{unit_id}", response_model=UnitSchema)
def update_unit(
    unit_id: int,
    payload: UnitUpdate,
    db: Session = Depends(get_db),
    _auth: str = Depends(require_terminal_auth),
    _user: User = Depends(require_role(UserRole.OWNER, UserRole.MANAGER, UserRole.STOREKEEPER)),
) -> Unit:
    unit = db.get(Unit, unit_id)
    if not unit:
        raise HTTPException(status_code=404, detail="Unit not found.")
    if payload.name is not None:
        clean_name = payload.name.strip()
        conflict = db.scalars(
            select(Unit).where(Unit.name.ilike(clean_name), Unit.id != unit_id)
        ).first()
        if conflict:
            raise HTTPException(status_code=400, detail="Another unit already uses this name.")
        unit.name = clean_name
    if payload.allows_fractional is not None:
        unit.allows_fractional = payload.allows_fractional
    if payload.is_active is not None:
        unit.is_active = payload.is_active
    db.commit()
    db.refresh(unit)
    return unit


@router.patch("/units/{unit_id}/status", response_model=UnitSchema)
def update_unit_status(
    unit_id: int,
    payload: UnitStatusUpdate,
    db: Session = Depends(get_db),
    _auth: str = Depends(require_terminal_auth),
    _user: User = Depends(require_role(UserRole.OWNER, UserRole.MANAGER, UserRole.STOREKEEPER)),
) -> Unit:
    unit = db.get(Unit, unit_id)
    if not unit:
        raise HTTPException(status_code=404, detail="Unit not found.")
    unit.is_active = payload.is_active
    db.commit()
    db.refresh(unit)
    return unit


@router.delete("/units/{unit_id}")
def delete_unit_blocked(
    unit_id: int,
    db: Session = Depends(get_db),
    _auth: str = Depends(require_terminal_auth),
) -> None:
    unit = db.get(Unit, unit_id)
    if not unit:
        raise HTTPException(status_code=404, detail="Unit not found.")
    raise HTTPException(
        status_code=400,
        detail="Units cannot be deleted so historical transactions remain intact. Deactivate the unit instead.",
    )


@router.get("/products/{product_id}/units", response_model=list[ProductUnitSchema])
def list_product_units(
    product_id: int,
    db: Session = Depends(get_db),
    _auth: str = Depends(require_terminal_auth),
) -> list[ProductUnitSchema]:
    if not db.get(Product, product_id):
        raise HTTPException(status_code=404, detail="Product not found.")
    items = list(
        db.scalars(
            select(ProductUnit)
            .options(joinedload(ProductUnit.unit))
            .where(ProductUnit.product_id == product_id)
            .order_by(ProductUnit.base_quantity_per_unit, ProductUnit.id)
        ).all()
    )
    return [_to_product_unit_schema(item) for item in items]


@router.post("/products/{product_id}/units", response_model=ProductUnitSchema, status_code=201)
def add_product_unit(
    product_id: int,
    payload: ProductUnitCreate,
    db: Session = Depends(get_db),
    _auth: str = Depends(require_terminal_auth),
) -> ProductUnitSchema:
    product = db.get(Product, product_id)
    if not product:
        raise HTTPException(status_code=404, detail="Product not found.")
    unit = db.get(Unit, payload.unit_id)
    if not unit or not unit.is_active:
        raise HTTPException(status_code=400, detail="Choose an active unit.")
    base_unit = db.get(Unit, product.base_unit_id) if product.base_unit_id else None
    try:
        UnitConversionService.validate_dimension_compatibility(base_unit, unit)
    except UnitConversionError as err:
        raise HTTPException(status_code=400, detail=str(err)) from err

    if db.scalars(
        select(ProductUnit).where(
            ProductUnit.product_id == product_id, ProductUnit.unit_id == payload.unit_id
        )
    ).first():
        raise HTTPException(status_code=400, detail="This product already uses the selected unit.")
    clean_barcode = payload.barcode.strip() if payload.barcode and payload.barcode.strip() else None
    if clean_barcode and db.scalars(select(ProductUnit).where(ProductUnit.barcode == clean_barcode)).first():
        raise HTTPException(status_code=400, detail="Product-unit barcode already exists.")
    if payload.is_default_sale and not payload.is_sales_unit:
        raise HTTPException(status_code=400, detail="The default selling unit must be permitted for sales.")
    if payload.is_default_purchase and not payload.is_purchase_unit:
        raise HTTPException(status_code=400, detail="The default purchase unit must be permitted for purchasing.")
    if payload.is_default_sale:
        db.execute(
            ProductUnit.__table__.update()
            .where(ProductUnit.product_id == product_id)
            .values(is_default_sale=False)
        )
    if payload.is_default_purchase:
        db.execute(
            ProductUnit.__table__.update()
            .where(ProductUnit.product_id == product_id)
            .values(is_default_purchase=False)
        )
    data = payload.model_dump()
    data["barcode"] = clean_barcode
    item = ProductUnit(product_id=product_id, **data)
    db.add(item)
    db.commit()
    db.refresh(item)
    item = db.scalars(
        select(ProductUnit).options(joinedload(ProductUnit.unit)).where(ProductUnit.id == item.id)
    ).first()
    return _to_product_unit_schema(item)


@router.put("/products/{product_id}/units/{product_unit_id}", response_model=ProductUnitSchema)
def update_product_unit(
    product_id: int,
    product_unit_id: int,
    payload: ProductUnitUpdate,
    db: Session = Depends(get_db),
    _auth: str = Depends(require_terminal_auth),
) -> ProductUnitSchema:
    item = db.scalars(
        select(ProductUnit)
        .options(joinedload(ProductUnit.unit))
        .where(ProductUnit.id == product_unit_id, ProductUnit.product_id == product_id)
    ).first()
    if not item:
        raise HTTPException(status_code=404, detail="Product unit packaging not found.")

    update_data = payload.model_dump(exclude_unset=True)
    if "barcode" in update_data:
        clean_barcode = update_data["barcode"].strip() if update_data["barcode"] and update_data["barcode"].strip() else None
        if clean_barcode and db.scalars(
            select(ProductUnit).where(
                ProductUnit.barcode == clean_barcode, ProductUnit.id != product_unit_id
            )
        ).first():
            raise HTTPException(status_code=400, detail="Product-unit barcode already exists.")
        update_data["barcode"] = clean_barcode

    if update_data.get("is_default_sale"):
        if update_data.get("is_sales_unit") is False or (
            "is_sales_unit" not in update_data and not item.is_sales_unit
        ):
            raise HTTPException(status_code=400, detail="The default selling unit must be permitted for sales.")
        db.execute(
            ProductUnit.__table__.update()
            .where(ProductUnit.product_id == product_id)
            .values(is_default_sale=False)
        )
    if update_data.get("is_default_purchase"):
        if update_data.get("is_purchase_unit") is False or (
            "is_purchase_unit" not in update_data and not item.is_purchase_unit
        ):
            raise HTTPException(status_code=400, detail="The default purchase unit must be permitted for purchasing.")
        db.execute(
            ProductUnit.__table__.update()
            .where(ProductUnit.product_id == product_id)
            .values(is_default_purchase=False)
        )

    for field, val in update_data.items():
        setattr(item, field, val)
    db.commit()
    db.refresh(item)
    item = db.scalars(
        select(ProductUnit).options(joinedload(ProductUnit.unit)).where(ProductUnit.id == item.id)
    ).first()
    return _to_product_unit_schema(item)


@router.get("/categories", response_model=list[CategorySchema])
def list_categories(
    db: Session = Depends(get_db),
    _auth: str = Depends(require_terminal_auth),
) -> list[Category]:
    return list(db.scalars(select(Category).order_by(Category.name)).all())


@router.post("/categories", response_model=CategorySchema)
def create_category(
    payload: CategoryCreate,
    db: Session = Depends(get_db),
    _auth: str = Depends(require_terminal_auth),
) -> Category:
    existing = db.scalars(select(Category).where(Category.name == payload.name)).first()
    if existing:
        raise HTTPException(status_code=400, detail="Category already exists.")
    category = Category(name=payload.name, description=payload.description)
    db.add(category)
    db.commit()
    db.refresh(category)
    return category


@router.get("/products", response_model=list[ProductSchema])
def list_products(
    search: Annotated[str | None, Query(description="Search by name, SKU or barcode")] = None,
    category_id: Annotated[int | None, Query()] = None,
    db: Session = Depends(get_db),
    _auth: str = Depends(require_terminal_auth),
) -> list[ProductSchema]:
    stmt = select(
        Product,
        func.coalesce(func.sum(StockLevel.quantity_on_hand), 0).label("total_qty"),
    ).outerjoin(StockLevel, Product.id == StockLevel.product_id)

    if search:
        search_filter = f"%{search}%"
        stmt = stmt.where(
            (Product.name.ilike(search_filter))
            | (Product.sku.ilike(search_filter))
            | (Product.barcode.ilike(search_filter))
        )
    if category_id:
        stmt = stmt.where(Product.category_id == category_id)

    stmt = stmt.group_by(Product.id).order_by(Product.name)
    results = db.execute(stmt).all()

    product_ids = [p.id for p, _ in results]
    pu_by_product: dict[int, list[ProductUnit]] = {}
    if product_ids:
        all_pus = list(
            db.scalars(
                select(ProductUnit)
                .options(joinedload(ProductUnit.unit))
                .where(ProductUnit.product_id.in_(product_ids), ProductUnit.is_active == True)
                .order_by(ProductUnit.id)
            ).all()
        )
        for pu in all_pus:
            pu_by_product.setdefault(pu.product_id, []).append(pu)

    return [
        _enrich_product_schema(
            db,
            product,
            Decimal(str(total_qty or 0)),
            pu_by_product.get(product.id, []),
        )
        for product, total_qty in results
    ]


@router.post("/products", response_model=ProductSchema)
def create_product(
    payload: ProductCreate,
    db: Session = Depends(get_db),
    _auth: str = Depends(require_terminal_auth),
    _user: User = Depends(require_role(UserRole.OWNER, UserRole.MANAGER, UserRole.STOREKEEPER, UserRole.PURCHASING_OFFICER)),
    _licence: LicenceStatus = Depends(require_active_licence),
) -> ProductSchema:
    existing_sku = db.scalars(select(Product).where(Product.sku == payload.sku)).first()
    if existing_sku:
        raise HTTPException(
            status_code=400, detail=f"Product with SKU '{payload.sku}' already exists."
        )

    if payload.barcode:
        existing_barcode = db.scalars(
            select(Product).where(Product.barcode == payload.barcode)
        ).first()
        if existing_barcode:
            raise HTTPException(
                status_code=400, detail=f"Product with barcode '{payload.barcode}' already exists."
            )

    base_unit = db.get(Unit, payload.base_unit_id) if payload.base_unit_id else None
    if base_unit is None:
        base_unit = db.scalars(select(Unit).where(Unit.code == "PCS")).first()
    if not base_unit or not base_unit.is_active:
        raise HTTPException(status_code=400, detail="Choose an active base stock unit.")

    if (
        payload.initial_quantity != payload.initial_quantity.to_integral_value()
        and not base_unit.allows_fractional
    ):
        raise HTTPException(
            status_code=400, detail=f"{base_unit.name} does not allow fractional opening stock."
        )

    unit_code = payload.unit_of_measure.strip().upper() if payload.base_unit_id is None else base_unit.code
    if payload.base_unit_id is not None and payload.unit_of_measure and payload.unit_of_measure != "PCS":
        unit_code = payload.unit_of_measure.strip()

    product = Product(
        sku=payload.sku,
        barcode=payload.barcode,
        name=payload.name,
        description=payload.description,
        category_id=payload.category_id,
        unit_of_measure=unit_code,
        base_unit_id=base_unit.id,
        cost_price=payload.cost_price,
        selling_price=payload.selling_price,
        reorder_level=payload.reorder_level,
    )
    db.add(product)
    db.flush()
    db.add(
        ProductUnit(
            product_id=product.id,
            unit_id=base_unit.id,
            base_quantity_per_unit=Decimal(1),
            selling_price=payload.selling_price,
            purchase_price=payload.cost_price,
            is_purchase_unit=True,
            is_sales_unit=True,
            is_default_purchase=True,
            is_default_sale=True,
        )
    )

    engine = StockEngine(db)
    wh_id = payload.warehouse_id or engine.get_or_create_default_warehouse().id

    if payload.initial_quantity > 0:
        engine.record_movement(
            product_id=product.id,
            warehouse_id=wh_id,
            movement_type=MovementType.INITIAL,
            quantity_delta=payload.initial_quantity,
            unit_cost=payload.cost_price,
            reference="INITIAL-STOCK",
            notes="Opening stock balance",
            transaction_unit_code=base_unit.code,
            transaction_quantity=payload.initial_quantity,
            conversion_factor=Decimal(1),
            base_quantity=payload.initial_quantity,
        )
    else:
        engine.get_or_create_stock_level(product.id, wh_id)

    db.commit()
    db.refresh(product)
    return _enrich_product_schema(db, product, payload.initial_quantity)


def _product_with_stock(db: Session, product: Product) -> ProductSchema:
    qty = (
        db.scalar(
            select(func.coalesce(func.sum(StockLevel.quantity_on_hand), 0)).where(
                StockLevel.product_id == product.id
            )
        )
        or 0
    )
    return _enrich_product_schema(db, product, Decimal(str(qty)))


@router.get("/products/{product_id}", response_model=ProductSchema)
def get_product(
    product_id: int,
    db: Session = Depends(get_db),
    _auth: str = Depends(require_terminal_auth),
) -> ProductSchema:
    product = db.get(Product, product_id)
    if not product:
        raise HTTPException(status_code=404, detail="Product not found.")
    return _product_with_stock(db, product)


@router.put("/products/{product_id}", response_model=ProductSchema)
def update_product(
    product_id: int,
    payload: ProductUpdate,
    db: Session = Depends(get_db),
    _auth: str = Depends(require_terminal_auth),
    _user: User = Depends(require_role(UserRole.OWNER, UserRole.MANAGER, UserRole.STOREKEEPER, UserRole.PURCHASING_OFFICER)),
) -> ProductSchema:
    product = db.get(Product, product_id)
    if not product:
        raise HTTPException(status_code=404, detail="Product not found.")

    if (
        payload.sku is not None
        and payload.sku != product.sku
        and db.scalars(select(Product).where(Product.sku == payload.sku)).first()
    ):
        raise HTTPException(
            status_code=400, detail=f"Product with SKU '{payload.sku}' already exists."
        )
    if (
        payload.barcode is not None
        and payload.barcode != ""
        and payload.barcode != product.barcode
        and db.scalars(select(Product).where(Product.barcode == payload.barcode)).first()
    ):
        raise HTTPException(
            status_code=400, detail=f"Product with barcode '{payload.barcode}' already exists."
        )

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(product, field, value)

    # Keep the base ProductUnit (1x) prices synchronized when product prices change if desired
    if payload.selling_price is not None or payload.cost_price is not None:
        base_pu = db.scalars(
            select(ProductUnit).where(
                ProductUnit.product_id == product.id,
                ProductUnit.base_quantity_per_unit == Decimal(1),
            )
        ).first()
        if base_pu:
            if payload.selling_price is not None:
                base_pu.selling_price = payload.selling_price
            if payload.cost_price is not None:
                base_pu.purchase_price = payload.cost_price

    db.commit()
    db.refresh(product)
    return _product_with_stock(db, product)


@router.patch("/products/{product_id}/status", response_model=ProductSchema)
def update_product_status(
    product_id: int,
    payload: ProductStatusUpdate,
    db: Session = Depends(get_db),
    _auth: str = Depends(require_terminal_auth),
    _user: User = Depends(require_role(UserRole.OWNER, UserRole.MANAGER, UserRole.STOREKEEPER)),
) -> ProductSchema:
    product = db.get(Product, product_id)
    if not product:
        raise HTTPException(status_code=404, detail="Product not found.")
    product.is_active = payload.is_active
    db.commit()
    db.refresh(product)
    return _product_with_stock(db, product)


@router.post("/movements", response_model=StockMovementSchema)
def record_stock_movement(
    payload: StockMovementCreate,
    db: Session = Depends(get_db),
    _auth: str = Depends(require_terminal_auth),
    _user: User = Depends(require_role(UserRole.OWNER, UserRole.MANAGER, UserRole.STOREKEEPER, UserRole.PURCHASING_OFFICER)),
    _licence: LicenceStatus = Depends(require_active_licence),
) -> StockMovement:
    product = db.get(Product, payload.product_id)
    if not product:
        raise HTTPException(status_code=404, detail="Product not found.")

    engine = StockEngine(db)
    wh_id = payload.warehouse_id or engine.get_or_create_default_warehouse().id

    try:
        product_unit = None
        delta = payload.quantity_delta
        unit_code = product.unit_of_measure
        conversion_factor = Decimal(1)
        base_quantity: Decimal | None = abs(delta) if delta != 0 else None
        transaction_quantity: Decimal | None = abs(delta) if delta != 0 else None

        if payload.product_unit_id is not None:
            if payload.transaction_quantity is None:
                raise UnitConversionError(
                    "A transaction quantity is required when selecting a product unit."
                )
            product_unit, normalized, conversion_factor, unit_code = (
                UnitConversionService(db).resolve_line(
                    product, payload.product_unit_id, payload.transaction_quantity, purpose="any"
                )
            )
            direction = 1 if payload.quantity_delta >= 0 else -1
            delta = direction * normalized
            base_quantity = normalized
            transaction_quantity = payload.transaction_quantity
        else:
            if delta == 0:
                raise ValueError("Quantity delta must be non-zero.")
            if delta != delta.to_integral_value():
                base_unit = db.get(Unit, product.base_unit_id) if product.base_unit_id else None
                if not (base_unit and base_unit.allows_fractional):
                    raise UnitConversionError(
                        f"{product.unit_of_measure} does not allow fractional quantities."
                    )

        movement = engine.record_movement(
            product_id=product.id,
            warehouse_id=wh_id,
            movement_type=payload.movement_type,
            quantity_delta=delta,
            unit_cost=payload.unit_cost,
            reference=payload.reference,
            notes=payload.notes,
            product_unit_id=product_unit.id if product_unit else None,
            transaction_unit_code=unit_code,
            transaction_quantity=transaction_quantity,
            conversion_factor=conversion_factor,
            base_quantity=base_quantity,
        )
        db.commit()
        db.refresh(movement)
        return movement
    except (InsufficientStockError, UnitConversionError, ValueError) as err:
        db.rollback()
        raise HTTPException(status_code=400, detail=str(err)) from err


@router.get("/movements", response_model=list[StockMovementSchema])
def list_movements(
    product_id: Annotated[int | None, Query()] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    db: Session = Depends(get_db),
    _auth: str = Depends(require_terminal_auth),
) -> list[StockMovement]:
    stmt = select(StockMovement).order_by(StockMovement.id.desc()).limit(limit)
    if product_id:
        stmt = stmt.where(StockMovement.product_id == product_id)
    return list(db.scalars(stmt).all())


# ── Reusable Product Catalog Export & Import (JSON + CSV, zero-stock clean start) ──


class CatalogImportRequest(BaseModel):
    products: list[dict[str, Any]] | None = None
    csv_text: str | None = None
    on_duplicate: str = "skip"  # "skip" | "update_prices"
    price_adjustment_percent: float = 0.0


class CatalogImportResult(BaseModel):
    created: int
    updated: int
    skipped: int
    errors: list[str]


@router.get("/catalog/export")
def export_catalog(
    format: Annotated[str, Query(pattern="^(json|csv)$")] = "json",
    db: Session = Depends(get_db),
    _auth: str = Depends(require_terminal_auth),
):
    """Export product catalog definitions (with UOM packaging) without sales, debts, or stock counts."""
    categories_by_id = {c.id: c.name for c in db.scalars(select(Category)).all()}
    units_by_id = {u.id: u for u in db.scalars(select(Unit)).all()}
    products = list(
        db.scalars(
            select(Product).options(joinedload(Product.product_units)).order_by(Product.name.asc())
        ).unique().all()
    )

    if format == "csv":
        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow(
            [
                "sku",
                "barcode",
                "name",
                "category",
                "unit_of_measure",
                "cost_price",
                "selling_price",
                "wholesale_price",
                "reorder_level",
                "description",
            ]
        )
        for p in products:
            base_pu = next((pu for pu in p.product_units if Decimal(pu.base_quantity_per_unit) == 1), None)
            writer.writerow(
                [
                    p.sku,
                    p.barcode or "",
                    p.name,
                    categories_by_id.get(p.category_id, "") if p.category_id else "",
                    p.unit_of_measure,
                    str(p.cost_price),
                    str(p.selling_price),
                    str(base_pu.wholesale_price) if (base_pu and base_pu.wholesale_price is not None) else "",
                    str(p.reorder_level),
                    p.description or "",
                ]
            )
        return Response(
            content=buf.getvalue(),
            media_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": 'attachment; filename="stes-catalog.csv"'},
        )

    exported_products = []
    for p in products:
        packaging = []
        for pu in p.product_units:
            u = units_by_id.get(pu.unit_id)
            packaging.append(
                {
                    "unit_code": u.code if u else p.unit_of_measure,
                    "unit_name": u.name if u else p.unit_of_measure,
                    "dimension": u.dimension if u else "COUNT",
                    "allows_fractional": bool(u.allows_fractional) if u else False,
                    "base_quantity_per_unit": float(pu.base_quantity_per_unit),
                    "selling_price": float(pu.selling_price) if pu.selling_price is not None else None,
                    "wholesale_price": float(pu.wholesale_price) if pu.wholesale_price is not None else None,
                    "purchase_price": float(pu.purchase_price) if pu.purchase_price is not None else None,
                    "barcode": pu.barcode,
                    "is_purchase_unit": pu.is_purchase_unit,
                    "is_sales_unit": pu.is_sales_unit,
                    "is_default_purchase": pu.is_default_purchase,
                    "is_default_sale": pu.is_default_sale,
                }
            )
        exported_products.append(
            {
                "sku": p.sku,
                "barcode": p.barcode,
                "name": p.name,
                "description": p.description,
                "category_name": categories_by_id.get(p.category_id) if p.category_id else None,
                "unit_of_measure": p.unit_of_measure,
                "cost_price": float(p.cost_price),
                "selling_price": float(p.selling_price),
                "reorder_level": float(p.reorder_level),
                "packaging": packaging,
            }
        )

    return {
        "version": "2.0",
        "exported_at": datetime.now(UTC).isoformat(),
        "products": exported_products,
    }


@router.post("/catalog/import", response_model=CatalogImportResult)
def import_catalog(
    payload: CatalogImportRequest,
    db: Session = Depends(get_db),
    _auth: str = Depends(require_terminal_auth),
    _user: User = Depends(require_role(UserRole.OWNER, UserRole.MANAGER, UserRole.STOREKEEPER)),
    _licence: LicenceStatus = Depends(require_active_licence),
) -> CatalogImportResult:
    """Import reusable product catalog (JSON or CSV) into this shop with zero opening stock."""
    rows: list[dict[str, Any]] = []
    if payload.products is not None:
        rows = payload.products
    elif payload.csv_text:
        reader = csv.DictReader(io.StringIO(payload.csv_text.strip()))
        for r in reader:
            rows.append(
                {
                    "sku": (r.get("sku") or "").strip(),
                    "barcode": (r.get("barcode") or "").strip() or None,
                    "name": (r.get("name") or "").strip(),
                    "category_name": (r.get("category") or r.get("category_name") or "").strip() or None,
                    "unit_of_measure": (r.get("unit_of_measure") or "PCS").strip() or "PCS",
                    "cost_price": float(r.get("cost_price") or 0),
                    "selling_price": float(r.get("selling_price") or 0),
                    "wholesale_price": float(r["wholesale_price"]) if (r.get("wholesale_price") or "").strip() else None,
                    "reorder_level": float(r.get("reorder_level") or 5),
                    "description": (r.get("description") or "").strip() or None,
                }
            )
    else:
        raise HTTPException(status_code=400, detail="Provide either 'products' JSON or 'csv_text'.")

    multiplier = Decimal(str(1 + (payload.price_adjustment_percent / 100.0)))
    if multiplier <= 0:
        raise HTTPException(status_code=400, detail="Price adjustment multiplier must remain positive.")

    engine = StockEngine(db)
    wh_id = engine.get_or_create_default_warehouse().id

    cat_cache = {c.name.lower(): c for c in db.scalars(select(Category)).all()}
    unit_cache = {u.code.upper(): u for u in db.scalars(select(Unit)).all()}

    def get_or_create_category(name: str | None) -> int | None:
        if not name or not name.strip():
            return None
        key = name.strip().lower()
        if key in cat_cache:
            return cat_cache[key].id
        cat = Category(name=name.strip())
        db.add(cat)
        db.flush()
        cat_cache[key] = cat
        return cat.id

    def get_or_create_unit(code: str, name: str | None = None, dimension: str = "COUNT", allows_fractional: bool = False) -> Unit:
        norm = code.strip().upper() or "PCS"
        if norm in unit_cache:
            return unit_cache[norm]
        u = Unit(code=norm, name=(name or norm).strip(), dimension=dimension, allows_fractional=allows_fractional, is_active=True)
        db.add(u)
        db.flush()
        unit_cache[norm] = u
        return u

    created = 0
    updated = 0
    skipped = 0
    errors: list[str] = []

    for idx, row in enumerate(rows, start=1):
        sku = str(row.get("sku") or "").strip()
        name = str(row.get("name") or "").strip()
        if not sku or not name:
            errors.append(f"Row {idx}: missing sku or name")
            continue

        cost = (Decimal(str(row.get("cost_price") or 0)) * multiplier).quantize(Decimal("0.01"))
        sell = (Decimal(str(row.get("selling_price") or 0)) * multiplier).quantize(Decimal("0.01"))

        existing = db.scalar(select(Product).where(Product.sku == sku))
        if existing:
            if payload.on_duplicate == "update_prices":
                existing.cost_price = cost
                existing.selling_price = sell
                updated += 1
            else:
                skipped += 1
            continue

        uom_code = str(row.get("unit_of_measure") or "PCS").strip().upper() or "PCS"
        base_unit = get_or_create_unit(uom_code)
        cat_id = get_or_create_category(row.get("category_name"))

        barcode = row.get("barcode")
        if barcode and db.scalar(select(Product.id).where(Product.barcode == barcode)):
            barcode = None

        prod = Product(
            sku=sku,
            barcode=barcode,
            name=name,
            description=row.get("description"),
            category_id=cat_id,
            unit_of_measure=base_unit.code,
            base_unit_id=base_unit.id,
            cost_price=cost,
            selling_price=sell,
            reorder_level=Decimal(str(row.get("reorder_level") or 5)),
            is_active=True,
        )
        db.add(prod)
        db.flush()
        db.add(StockLevel(product_id=prod.id, warehouse_id=wh_id, quantity_on_hand=Decimal("0")))

        packaging = row.get("packaging") or []
        if packaging:
            for pkg in packaging:
                u = get_or_create_unit(
                    str(pkg.get("unit_code") or base_unit.code),
                    pkg.get("unit_name"),
                    str(pkg.get("dimension") or "COUNT"),
                    bool(pkg.get("allows_fractional", False)),
                )
                pkg_sell = (Decimal(str(pkg["selling_price"])) * multiplier).quantize(Decimal("0.01")) if pkg.get("selling_price") is not None else None
                pkg_whole = (Decimal(str(pkg["wholesale_price"])) * multiplier).quantize(Decimal("0.01")) if pkg.get("wholesale_price") is not None else None
                pkg_purch = (Decimal(str(pkg["purchase_price"])) * multiplier).quantize(Decimal("0.01")) if pkg.get("purchase_price") is not None else None
                pu = ProductUnit(
                    product_id=prod.id,
                    unit_id=u.id,
                    base_quantity_per_unit=Decimal(str(pkg.get("base_quantity_per_unit") or 1)),
                    selling_price=pkg_sell,
                    wholesale_price=pkg_whole,
                    purchase_price=pkg_purch,
                    barcode=pkg.get("barcode"),
                    is_purchase_unit=bool(pkg.get("is_purchase_unit", True)),
                    is_sales_unit=bool(pkg.get("is_sales_unit", True)),
                    is_default_purchase=bool(pkg.get("is_default_purchase", False)),
                    is_default_sale=bool(pkg.get("is_default_sale", False)),
                    is_active=True,
                )
                db.add(pu)
                db.flush()
                if pu.is_default_sale:
                    prod.default_sale_unit_id = pu.id
                if pu.is_default_purchase:
                    prod.default_purchase_unit_id = pu.id
        else:
            whole = (Decimal(str(row["wholesale_price"])) * multiplier).quantize(Decimal("0.01")) if row.get("wholesale_price") is not None else None
            pu = ProductUnit(
                product_id=prod.id,
                unit_id=base_unit.id,
                base_quantity_per_unit=Decimal("1"),
                selling_price=sell,
                wholesale_price=whole,
                purchase_price=cost,
                is_purchase_unit=True,
                is_sales_unit=True,
                is_default_purchase=True,
                is_default_sale=True,
                is_active=True,
            )
            db.add(pu)
            db.flush()
            prod.default_sale_unit_id = pu.id
            prod.default_purchase_unit_id = pu.id

        created += 1

    db.commit()
    return CatalogImportResult(created=created, updated=updated, skipped=skipped, errors=errors)
