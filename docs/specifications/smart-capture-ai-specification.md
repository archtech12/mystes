# STES 2.0 — Smart Capture AI Specification

**Status:** Specification Baseline.  
**Core Safety Rule (Non-Negotiable):** AI/OCR **must never** invent products, prices, totals, stock balances, or payment records. Smart Capture only proposes matched items from the real `Product` catalogue; authoritative pricing, stock validation, checkout, and receipt generation always happen in `PosCheckoutEngine`.

---

## 1. End-to-End Workflow
1. Customer writes an order on paper (or sends a text/WhatsApp list).
2. Seller opens **Smart Capture** inside POS and either:
   - Captures a photo / uploads an image (`PNG`, `JPEG`, `WEBP`), or
   - Pastes/types raw order text.
3. Backend extracts candidate lines (`raw_text`, `detected_product_name`, `quantity`, `unit`).
4. `SmartCaptureEngine` matches candidate descriptions against active `Product` records (and aliases).
5. Review table displays all extracted lines, highlighting uncertain/unmatched items for manual correction.
6. Seller selects/corrects products & quantities and clicks **Apply to Cart**.
7. Items enter the unified POS cart using authoritative `Product.selling_price`.
8. Seller completes normal checkout → `PosCheckoutEngine` generates the official receipt.

---

## 2. Image Capture, Upload & Preprocessing
- **Input Modes:** File upload (`<input type="file" accept="image/png,image/jpeg,image/webp">`), drag-and-drop, and optional webcam capture.
- **Size & Format Limits:** Max decoded size **10 MB**; reject unsupported MIME types or empty payloads with HTTP `400`.
- **Preprocessing (before OCR):**
  - Auto-orient using EXIF orientation tag.
  - Resize longest edge to max `2048px` to bound latency/memory.
  - Optional contrast normalization / grayscale conversion for faint handwriting.

---

## 3. Handwritten Order Extraction Schema

```json
{
  "items": [
    {
      "raw_text": "3 pkts peak milk",
      "detected_product_name": "peak milk",
      "detected_unit": "pkts",
      "quantity": 3,
      "matched_product_id": 12,
      "matched_product_name": "Peak Milk 400g",
      "matched_sku": "MILK-400",
      "unit_price": 1250.00,
      "confidence": 0.85,
      "matched": true,
      "ambiguity_candidates": [
        { "product_id": 12, "name": "Peak Milk 400g", "score": 0.85 },
        { "product_id": 15, "name": "Peak Milk Refill 900g", "score": 0.72 }
      ]
    }
  ],
  "raw_notes": "3 pkts peak milk\n2 sugar",
  "provider_used": "vision-adapter",
  "total_detected": 2,
  "total_matched": 1
}
```

---

## 4. Product Matching & Aliases
- **Active-Only Rule:** Match only against `Product.is_active == True`.
- **Match Priority:**
  1. Exact SKU or Barcode match (`confidence = 1.00`)
  2. Exact Product Name or registered `ProductAlias` match (`confidence = 0.98`)
  3. Substring containment (`confidence = 0.85`)
  4. Token overlap / normalized edit distance (`0.00`–`0.75`)
- **Aliases (`product_aliases` [PLANNED]):** Allow shopkeepers to store common abbreviations/local names (e.g., `"peak"` → `Peak Milk 400g`, `"indomie"` → `Indomie Chicken 70g`).

---

## 5. Quantity & Unit Interpretation
- Parse quantity prefixes (`"3 pkts peak milk"`, `"20 Indomie"`, `"2x sugar"`) and suffixes (`"Peak Milk x 5"`, `"Sugar qty: 2"`).
- Default quantity to `1` when omitted (`"Paracetamol"` → `qty = 1`).
- Reject/clamp `quantity < 1` to `1` and flag for review if non-integer (e.g., `"half"`).
- Unit tokens (`pcs`, `pkts`, `packs`, `cartons`, `bags`, `tins`, `kg`, `ltr`) are stripped from the product name before matching and preserved as `detected_unit`. (See `OPEN DECISION-UNIT-01` for automatic carton-to-piece conversion.)

---

## 6. Confidence Scoring & Ambiguity Handling
- **High Confidence (`>= 0.80`):** Auto-selected in review table (green badge).
- **Medium / Uncertain (`0.40 <= score < 0.80`):** Marked `"Needs Review"` (amber badge) with top `ambiguity_candidates` dropdown.
- **Unmatched (`< 0.40` or `matched_product_id == null`):** Marked `"Unmatched"` (red badge); excluded from cart unless seller manually picks a product.

---

## 7. Review & Correction Interface
- Editable table columns: `Detected Line`, `Qty` (editable number input), `Matched Product` (searchable dropdown of active products), `Unit Price (₦)` (read-only from catalogue), `Confidence`, `Include` (checkbox).
- Out-of-stock matched products must display a clear warning (`"Out of stock"`) and cannot be applied to cart.
- **Apply Matched Items to Cart** merges quantities with existing POS cart items (never bypassing `total_quantity_on_hand` cap).

---

## 8. Long Order Handling
- Support multi-line notes (up to **100 lines** per request).
- Review table scrolls cleanly inside a bounded modal height with sticky header and summary footer (`Detected: N · Matched: M · Unmatched: K`).

---

## 9. AI Provider Abstraction

> **OPEN DECISION-AI-01 (OCR / Vision Provider):** Which OCR/Vision backend should STES 2.0 ship as its primary image-to-text provider?
> - **Alternative A (Recommended for offline-first):** Local OCR adapter (e.g., PaddleOCR / Tesseract / Windows OCR) with optional cloud Vision API adapter (Gemini/OpenAI) when internet + API key are configured.
> - **Alternative B:** Cloud Vision API only when online, with manual text entry fallback offline.

- `CaptureProvider` protocol (`extract_text(image_bytes: bytes, mime_type: str) -> str`) lives strictly in `apps/backend/app/services/smart_capture.py`.
- **No Fake Stubs:** Removing the current hardcoded `"2 peak milk\n1 digestive biscuit"` stub in `routes/smart_capture.py:51` is mandatory. If no OCR provider is configured or reachable, `/smart-capture/parse-image` must return an explicit HTTP `503` / `422` error with actionable message.

---

## 10. Offline / Manual Fallback & Error Handling
- When offline or when image OCR fails/is unconfigured, the modal immediately offers **Manual Text Entry** (`parse-text`) which runs 100% offline using `RuleBasedTextParser` + SQLite `Product` matching.
- Network timeouts, invalid base64, oversized images (>10 MB), and unconfigured OCR providers return structured JSON `{ "detail": "..." }` errors displayed inline in the modal without losing the user's typed text.

---

## 11. Privacy & Image Retention

> **OPEN DECISION-AI-02 (Image Retention):** Should uploaded handwritten order images be discarded immediately after extraction, or optionally stored locally linked to the order?
> - **Alternative A (Recommended):** Process in memory and discard immediately after extraction (zero disk bloat, maximum privacy).
> - **Alternative B:** Optional encrypted/local retention for 30 days for dispute audit.

---

## 12. API Contracts
- `POST /api/v1/smart-capture/parse-text` (`Depends(require_terminal_auth)`)
  - Request: `{ "text": string (min_length=1) }`
  - Response: `SmartCaptureResult`
- `POST /api/v1/smart-capture/parse-image` (`Depends(require_terminal_auth)`)
  - Request: `{ "image_base64": string, "mime_type": "image/jpeg" | "image/png" | "image/webp" }`
  - Response: `SmartCaptureResult` (or `400` invalid/oversized image, `503` OCR provider unavailable)

---

## 13. Automated Test Scenarios
1. **Text parsing:** Prefix, suffix, unit stripping, multi-line notes, and empty lines.
2. **Active-only matching:** Inactive products (`is_active=False`) are never matched.
3. **No invented prices/products:** `unit_price` always equals `Product.selling_price`; unmatched lines return `matched=False, matched_product_id=None`.
4. **Image validation & provider error:** Reject empty/invalid base64 (`400`), oversized payload (`400`/`413`), and unconfigured/offline OCR (`503`)—never return hardcoded sample items.
5. **Mocked `CaptureProvider`:** Valid image → extracted text → matched against test DB products.
6. **Frontend review modal:** Manual product reassignment, quantity edit, out-of-stock guard, and cart insertion.
