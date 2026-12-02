# STES 2.0 — Receipt Print Audit

**Date:** 2026-11-30

---

## Issues Found

### Issue 1: Entire App Prints Instead of Receipt

**Severity:** 🔴 Critical  
**File:** `apps/desktop/src/components/pos/receipt-modal.tsx` (line 65)

```tsx
// Before fix:
const handlePrint = () => {
  window.print();
};
```

`window.print()` triggers the browser's print dialog for the full document body. The receipt modal is rendered inside the full application DOM (sidebar, header, navigation, etc.). The browser prints everything visible.

**Before fix:** `apps/desktop/src/styles.css` had **zero** `@media print` rules (verified by `grep -c "print" styles.css` = 0 matches for `@media print`).

---

### Issue 2: 80mm Content Overflows White Paper Area

**Severity:** 🟡 Medium  
**File:** `apps/desktop/src/components/pos/receipt-modal.tsx` (lines 74–81)

```tsx
const containerWidth =
  format === "80mm" ? "310px" : "225px";
```

The 310px container has no `overflow: hidden` or `max-width` constraint. Long product names and totals wrap beyond the visible paper boundary in the preview. The white receipt container has no explicit height constraint — it grows without bound, allowing content below the visual paper edge.

---

### Issue 3: Reprint Creates No New Sale (Confirmed Safe)

**Severity:** ✅ No issue  
**Evidence:** `receipt-modal.tsx` accepts `order: Order` as a prop — it renders an existing order's data. It does **not** call any POST endpoint. The `isReprint` prop only changes the display label. Reprinting is read-only.

---

## Fix Implementation

### Fix 1: DOM Print Isolation via Portal

A hidden `<div id="print-portal">` is injected into `document.body`. On print, only this div is visible via `@media print`. The receipt content is rendered into this portal using `ReactDOM.createPortal`.

**Changes to `receipt-modal.tsx`:**
- Added `import { createPortal } from "react-dom"`
- Added `useRef` for portal element
- `useEffect` creates and appends `<div id="print-portal">` to `document.body` on mount, removes on unmount
- `handlePrint` now: sets `document.title`, calls `window.print()`, restores title
- Full JSX returned inside `createPortal(jsx, portalRef.current)`

### Fix 2: `@media print` CSS Block

Appended to end of `apps/desktop/src/styles.css`:

```css
/* ── PRINT ISOLATION ──────────────────────────────────── */
@media print {
  body > * { display: none !important; }
  #print-portal {
    display: block !important;
    position: static !important;
    width: 100% !important;
    margin: 0;
    padding: 0;
    background: #fff !important;
  }
  #printable-receipt {
    display: block !important;
    width: 100% !important;
    max-width: 100% !important;
    overflow: hidden !important;
    box-shadow: none !important;
    border: none !important;
  }
  tr, .no-break { page-break-inside: avoid; break-inside: avoid; }
  * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  @page { margin: 10mm; }
  @page :first { margin-top: 5mm; }
}
```

### Fix 3: 80mm Container Constraint

```tsx
// receipt-modal.tsx — printable-receipt div:
className={`bg-white text-slate-900 rounded-lg shadow-sm border border-slate-300
  transition-all duration-200 print:shadow-none print:border-none overflow-hidden
  ${isSheet ? "p-8 font-sans text-xs" : "p-4 font-mono text-[11px]"} leading-relaxed`}
```

Added `overflow-hidden` to prevent content overflow in preview.

---

## Paper Dimension Reference

| Format | Width | Print Width Used |
|---|---|---|
| A4 | 210mm | 720px preview |
| A5 | 148mm | 520px preview |
| 80mm thermal | 80mm | 310px preview (actual printable: ~72mm) |
| 58mm thermal | 58mm | 225px preview (actual printable: ~50mm) |

> [!TIP]
> For thermal printing (80mm/58mm), the `@page` CSS margin should be set to `0` and the receipt container width should be `72mm` or `50mm` respectively for exact thermal output. The current `10mm` margin is appropriate for A4/A5.

---

## Verification

After fix:
1. Open POS → complete a sale → open receipt modal
2. Click **Print (80mm)** → system print dialog opens
3. Print preview shows only the receipt — no sidebar, header, or modal chrome
4. Click **Save as PDF** → PDF contains only receipt content
5. All 4 format tabs (A4 / A5 / 80mm / 58mm) render correctly within their paper boundary
6. Long product names wrap cleanly within the receipt width
7. Grand total and footer appear inside the white paper area

---

## Status

- [x] Root cause confirmed: zero `@media print` rules, no DOM isolation
- [x] `@media print` block appended to `styles.css`
- [x] `handlePrint` refactored to use print portal
- [x] 80mm overflow prevented with `overflow-hidden`
- [ ] Physical thermal printer verification (requires hardware)
- [ ] PDF output verified (requires print-to-PDF workflow test)
