# STES 2.0 — Enterprise Design System Specification

**Version:** 2.0.0  
**Design Philosophy:** Premium Enterprise Retail & Wholesale ERP  
**Target Platform:** Tauri 2 Windows Desktop Application  
**Artifact Target:** `docs/design/design-system.md`

---

## 1. Visual Direction & Principles

STES 2.0 is designed for high-throughput retail counters, wholesale distribution warehouses, and shop owner executive oversight.

### Core Principles
1. **Clarity & Restraint**: Information takes precedence over decorative styling. No superfluous gradients, neon glow halos, or heavy glass blurs.
2. **Light-Theme First with Polished Dark Mode**: Crisp light theme is the default for high-glare retail environments, with a seamless dark theme for night shifts and low-light environments.
3. **Speed & Ergonomics**: Minimum click count for cashiers; high touch-target clearance (minimum 38px–44px); full keyboard navigation with standard retail shortcuts.
4. **Predictable Feedback**: Every action (adding to cart, updating stock, parsing handwriting, printing receipts) provides instant, clear visual confirmation.

---

## 2. Color Palette & Semantic Tokens

### Primary Theme: Enterprise Navy & Slate
- **Primary Accent**: `#0284c7` (Sky 600) / `#0369a1` (Sky 700) — clean, professional, high contrast.
- **Teal Sub-Accent**: `#0d9488` (Teal 600) — for wholesale and finance indicators.
- **Surface (Light)**:
  - App Background: `#f8fafc` (Slate 50)
  - Sidebar Background: `#0f172a` (Slate 900) — deep navy sidebar gives strong visual anchor
  - Card / Panel Surface: `#ffffff` (Pure White)
  - Input Background: `#f1f5f9` (Slate 100)
  - Border Subdued: `#e2e8f0` (Slate 200)
  - Border Focus: `#0284c7` (Sky 600)
- **Surface (Dark)**:
  - App Background: `#090d16`
  - Sidebar Background: `#0d1322`
  - Card / Panel Surface: `#111827` (Slate 900)
  - Input Background: `#1e293b` (Slate 800)
  - Border Subdued: `#1f293d`
  - Border Focus: `#38bdf8` (Sky 400)

### Text Colors
- **Light Theme**:
  - Heading & Primary: `#0f172a` (Slate 900, 95% contrast)
  - Body & Labels: `#334155` (Slate 700)
  - Muted / Supporting: `#64748b` (Slate 500)
  - Disabled / Dim: `#94a3b8` (Slate 400)
- **Dark Theme**:
  - Heading & Primary: `#f8fafc` (Slate 50)
  - Body & Labels: `#cbd5e1` (Slate 300)
  - Muted / Supporting: `#94a3b8` (Slate 400)
  - Disabled / Dim: `#64748b` (Slate 500)

### Semantic Status Colors
- **Success / In-Stock / Paid**:
  - Light: Text `#15803d` (Green 700) | Surface `#f0fdf4` (Green 50) | Border `#bbf7d0` (Green 200)
  - Dark: Text `#4ade80` (Green 400) | Surface `rgba(34, 197, 94, 0.12)` | Border `rgba(34, 197, 94, 0.25)`
- **Warning / Low Stock / Attention**:
  - Light: Text `#b45309` (Amber 700) | Surface `#fffbeb` (Amber 50) | Border `#fde68a` (Amber 200)
  - Dark: Text `#fbbf24` (Amber 400) | Surface `rgba(245, 158, 11, 0.12)` | Border `rgba(245, 158, 11, 0.25)`
- **Danger / Out-of-Stock / Error**:
  - Light: Text `#b91c1c` (Red 700) | Surface `#fef2f2` (Red 50) | Border `#fecaca` (Red 200)
  - Dark: Text `#f87171` (Red 400) | Surface `rgba(239, 68, 68, 0.12)` | Border `rgba(239, 68, 68, 0.25)`
- **Info / Unmatched / Pending**:
  - Light: Text `#0369a1` (Sky 700) | Surface `#f0f9ff` (Sky 50) | Border `#bae6fd` (Sky 200)
  - Dark: Text `#38bdf8` (Sky 400) | Surface `rgba(56, 189, 248, 0.12)` | Border `rgba(56, 189, 248, 0.25)`

---

## 3. Typography Scale & Density

Font Family: `Inter`, `Plus Jakarta Sans`, system-ui, sans-serif.  
Tabular numbers (`font-variant-numeric: tabular-nums`) are enforced across all monetary and numerical columns.

| Token | Size | Line Height | Weight | Typical Usage |
|---|---|---|---|---|
| `text-xs` | 11px / 0.7rem | 14px | 500 / 600 | Badges, SKU tags, table timestamps |
| `text-sm` | 13px / 0.82rem | 18px | 500 / 600 | Secondary text, input helper text, cart details |
| `text-base` | 14px / 0.875rem | 20px | 400 / 500 | Default body text, table cell content, buttons |
| `text-md` | 16px / 1rem | 22px | 600 / 700 | Product names, card subtitles, section headers |
| `text-lg` | 18px / 1.125rem | 24px | 700 | Modal titles, cart totals, sub-headers |
| `text-xl` | 22px / 1.375rem | 28px | 800 | Page titles, key dashboard values |
| `text-2xl` | 28px / 1.75rem | 32px | 800 | Primary KPI numbers (revenue, net cash) |

---

## 4. Spacing Scale & Elevation Tokens

### Spacing Scale
- `space-1`: 4px
- `space-2`: 8px
- `space-3`: 12px
- `space-4`: 16px (standard component padding)
- `space-5`: 20px
- `space-6`: 24px (panel & card padding)
- `space-8`: 32px (page section gap)

### Border Radii
- Standard Button / Input: `8px` (`rounded-lg`)
- Cards & Panels: `12px` (`rounded-xl`)
- Modals & Drawers: `16px` (`rounded-2xl`)
- Status Pills / Badges: `9999px` (`rounded-full`)

### Shadows & Elevation
- Subdued Panel: `0 1px 3px 0 rgba(0, 0, 0, 0.05), 0 1px 2px -1px rgba(0, 0, 0, 0.05)`
- Hover Card: `0 4px 6px -1px rgba(0, 0, 0, 0.07), 0 2px 4px -2px rgba(0, 0, 0, 0.05)`
- Floating Modal / Drawer: `0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1)`

---

## 5. Component Library Architecture

To replace the monolithic structure, the frontend will adopt clean, modular components inside `apps/desktop/src/components/`:

```
apps/desktop/src/
├── components/
│   ├── ui/
│   │   ├── button.tsx           (Primary, secondary, outline, ghost, destructive, icon variants)
│   │   ├── input.tsx            (Text, number, date with label, prefix, suffix, and error)
│   │   ├── search-input.tsx     (Search input with clear button and keyboard shortcut indicator)
│   │   ├── badge.tsx            (Status pills: success, warning, danger, neutral, info)
│   │   ├── card.tsx             (Panel container, CardHeader, CardContent, CardFooter)
│   │   ├── metric-card.tsx      (Standardized KPI display with trend indicator)
│   │   ├── modal.tsx            (Accessible dialog with backdrop, title, close button)
│   │   ├── drawer.tsx           (Slide-over side drawer for create/edit operations)
│   │   ├── table.tsx            (Styled enterprise table, TableHeader, TableRow, TableCell)
│   │   ├── tabs.tsx             (Segmented tab navigation)
│   │   └── toast.tsx            (Notification toast with auto-dismiss)
│   ├── pos/
│   │   ├── pos-cart.tsx         (Cart line items, quantity controls, subtotal, discount)
│   │   ├── pos-product-grid.tsx (Catalogue search, category pills, product cards)
│   │   ├── pos-checkout-modal.tsx(Payment method tabs, quick cash denominations, change)
│   │   ├── pos-receipt-modal.tsx (Thermal 58mm/80mm preview and print controls)
│   │   └── smart-capture-modal.tsx(Guided 4-stage upload, side-by-side review, catalogue match)
│   ├── products/
│   │   ├── product-drawer.tsx   (Create/edit product in side drawer)
│   │   └── stock-adjust-modal.tsx(Audited stock adjustment)
│   └── layout/
│       ├── app-shell.tsx        (Sidebar, topbar, user profile, breadcrumb)
│       └── page-header.tsx      (Consistent title, subtitle, and primary actions)
```

---

## 6. Implementation Roadmap

1. **Phase 1: Design Tokens & Reusable Component Primitives**
   - Configure Tailwind design tokens in `tailwind.config.ts`.
   - Update `styles.css` with clean CSS custom properties for light/dark modes.
   - Build foundational UI components (`Button`, `Input`, `Badge`, `Card`, `Modal`, `Drawer`, `Table`, `Tabs`).

2. **Phase 2: Application Shell & Dashboard**
   - Polish navigation sidebar with collapse option, live status indicators, and clean topbar.
   - Restructure Dashboard into 4 distinct business decision quadrants.

3. **Phase 3: POS Register & Smart Capture Overhaul**
   - Build high-speed POS layout: Category filter pills, touch/numpad quantity adjustments, quick cash tender buttons.
   - Deliver side-by-side Smart Capture review with inline catalogue swap.

4. **Phase 4: Product Management & Inventory**
   - Data grid with stock status filters, category tabs, and side-drawer forms.

5. **Phase 5: Purchasing & Cashbook**
   - Clean Goods Received Note (GRN) line item table and classified cashbook ledger.

6. **Phase 6: Reports & Analytics**
   - Period selector pills, tabular business performance metrics.

7. **Phase 7: Settings & Thermal Receipts**
   - Multi-tab settings panel and standard 58mm/80mm thermal receipt styling.

8. **Phase 8: Accessibility, Testing & Desktop Build Verification**
   - Vitest tests, ruff format/check, pytest backend tests, and `tauri:build` installer generation.
