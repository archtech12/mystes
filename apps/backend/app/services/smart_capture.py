import re
from typing import ClassVar, Protocol

from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.models.inventory import Product, ProductUnit


class ExtractedLineItem(BaseModel):
    raw_text: str
    detected_product_name: str
    quantity: int = Field(default=1, ge=1)
    detected_unit_code: str | None = None
    matched_product_unit_id: int | None = None
    matched_product_id: int | None = None
    matched_product_name: str | None = None
    matched_sku: str | None = None
    unit_price: float | None = None
    confidence: float = Field(default=0.0, ge=0.0, le=1.0)
    matched: bool = False


class SmartCaptureResult(BaseModel):
    items: list[ExtractedLineItem]
    raw_notes: str | None = None
    total_detected: int = 0
    total_matched: int = 0


class CaptureProvider(Protocol):
    """Protocol for provider-neutral optical / handwritten text extraction adapters."""

    def extract_text(self, image_bytes: bytes) -> str: ...


class RuleBasedTextParser:
    """Parser that decomposes natural written order lines into quantity and product name tokens.

    Handles common patterns like:
    - '3 pkts peak milk' -> qty 3, 'peak milk'
    - 'peak milk x 5' -> qty 5, 'peak milk'
    - '20 Indomie' -> qty 20, 'Indomie'
    - 'Paracetamol' -> qty 1, 'Paracetamol'
    """

    QUANTITY_PREFIX_RE = re.compile(
        r"^(?:(\d+)\s*(?:x|pcs?|pieces?|pkts?|packs?|cartons?|ctns?|tins?|bags?|boxes?|dozens?|crates?|bundles?|pairs?|trays?|rolls?|sachets?|bales?|sets?|qualit(?:y|ies)|kg|kgs?|grams?|g|litres?|liters?|l|ml|metres?|meters?|m|cm)?\s+)(.+)$",
        re.IGNORECASE,
    )
    QUANTITY_SUFFIX_RE = re.compile(r"^(.+?)\s*(?:x\s*|qty\s*:?\s*)(\d+)$", re.IGNORECASE)
    UNIT_RE = re.compile(
        r"\b(pcs?|pieces?|pkts?|packs?|cartons?|ctns?|boxes?|dozens?|bags?|crates?|bundles?|pairs?|trays?|rolls?|sachets?|bales?|sets?|qualit(?:y|ies)|kg|kgs?|grams?|g|litres?|liters?|ml|metres?|meters?|m|cm)\b",
        re.IGNORECASE,
    )
    UNIT_CODES: ClassVar[dict[str, str]] = {
        "pc": "PCS", "pcs": "PCS", "piece": "PCS", "pieces": "PCS",
        "pkt": "PACK", "pkts": "PACK", "pack": "PACK", "packs": "PACK",
        "carton": "CARTON", "cartons": "CARTON", "ctn": "CARTON", "ctns": "CARTON",
        "box": "BOX", "boxes": "BOX", "dozen": "DOZEN", "dozens": "DOZEN",
        "bag": "BAG", "bags": "BAG", "crate": "CRATE", "crates": "CRATE",
        "bundle": "BUNDLE", "bundles": "BUNDLE", "pair": "PAIR", "pairs": "PAIR",
        "tray": "TRAY", "trays": "TRAY", "roll": "ROLL", "rolls": "ROLL",
        "sachet": "SACHET", "sachets": "SACHET", "bale": "BALE", "bales": "BALE",
        "set": "SET", "sets": "SET", "quality": "QUALITY", "qualities": "QUALITY",
        "kg": "KG", "kgs": "KG", "gram": "G", "grams": "G", "g": "G",
        "litre": "L", "litres": "L", "liter": "L", "liters": "L", "ml": "ML",
        "metre": "M", "metres": "M", "meter": "M", "meters": "M", "m": "M", "cm": "CM",
    }

    def detect_unit(self, line: str) -> str | None:
        match = self.UNIT_RE.search(line)
        return self.UNIT_CODES.get(match.group(1).lower()) if match else None

    def parse_line(self, line: str) -> tuple[int, str]:
        clean = line.strip()
        if not clean:
            return (0, "")

        # Try prefix: "5 Peak Milk"
        prefix_match = self.QUANTITY_PREFIX_RE.match(clean)
        if prefix_match:
            qty = int(prefix_match.group(1))
            name = prefix_match.group(2).strip()
            return (qty, name)

        # Try suffix: "Peak Milk x 5"
        suffix_match = self.QUANTITY_SUFFIX_RE.match(clean)
        if suffix_match:
            name = suffix_match.group(1).strip()
            qty = int(suffix_match.group(2))
            return (qty, name)

        return (1, clean)


class SmartCaptureEngine:
    """Authoritative service matching parsed written lines against the active Product catalogue.

    Performs case-insensitive substring and token matching with confidence scoring.
    """

    def __init__(self, db: Session):
        self.db = db
        self.parser = RuleBasedTextParser()

    def process_raw_text(self, text: str) -> SmartCaptureResult:
        lines = [line.strip() for line in text.strip().splitlines() if line.strip()]
        active_products = list(
            self.db.scalars(select(Product).where(Product.is_active == True)).all()
        )

        extracted_items: list[ExtractedLineItem] = []

        for line in lines:
            qty, raw_name = self.parser.parse_line(line)
            detected_unit = self.parser.detect_unit(line)
            if not raw_name:
                continue

            best_match: Product | None = None
            best_score: float = 0.0

            raw_lower = raw_name.lower()
            tokens = set(raw_lower.split())

            for prod in active_products:
                prod_name_lower = prod.name.lower()
                sku_lower = prod.sku.lower()

                # Exact match
                if raw_lower == prod_name_lower or raw_lower == sku_lower:
                    best_match = prod
                    best_score = 1.0
                    break

                # Substring containment
                if raw_lower in prod_name_lower or prod_name_lower in raw_lower:
                    score = 0.85
                    if score > best_score:
                        best_score = score
                        best_match = prod
                    continue

                # Token overlap
                prod_tokens = set(prod_name_lower.split())
                overlap = len(tokens & prod_tokens)
                if overlap > 0:
                    score = overlap / max(len(tokens), len(prod_tokens)) * 0.75
                    if score > best_score:
                        best_score = score
                        best_match = prod

            matched_product_unit_id: int | None = None
            matched_unit_price: float | None = float(best_match.selling_price) if best_match else None
            if best_match and detected_unit:
                product_unit = self.db.scalars(
                    select(ProductUnit)
                    .options(joinedload(ProductUnit.unit))
                    .where(
                        ProductUnit.product_id == best_match.id,
                        ProductUnit.is_active == True,
                        ProductUnit.is_sales_unit == True,
                    )
                ).all()
                configured = [entry for entry in product_unit if entry.unit.code == detected_unit]
                if len(configured) == 1:
                    matched_product_unit_id = configured[0].id
                    if configured[0].selling_price is not None:
                        matched_unit_price = float(configured[0].selling_price)

            item = ExtractedLineItem(
                raw_text=line,
                detected_product_name=raw_name,
                quantity=max(1, qty),
                detected_unit_code=detected_unit,
                matched_product_unit_id=matched_product_unit_id,
                matched_product_id=best_match.id if best_match else None,
                matched_product_name=best_match.name if best_match else None,
                matched_sku=best_match.sku if best_match else None,
                unit_price=matched_unit_price,
                confidence=round(best_score, 2),
                matched=best_match is not None and best_score >= 0.4,
            )
            extracted_items.append(item)

        total_matched = sum(1 for item in extracted_items if item.matched)
        return SmartCaptureResult(
            items=extracted_items,
            raw_notes=text,
            total_detected=len(extracted_items),
            total_matched=total_matched,
        )
