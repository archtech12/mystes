# STES 2.0 — Comprehensive UI/UX Audit Report

**Date:** November 2026  
**Auditor:** DeepMind Antigravity Architecture Team  
**Scope:** Frontend Architecture, Styling Tokens, User Flows, POS Usability, and Visual Hierarchy  
**Artifact Target:** `docs/design/ui-ux-audit.md`

---

## 1. Executive Summary

STES 2.0 (Smart Trade ERP System) is an offline-first retail and wholesale ERP/POS application built with Tauri 2, React, TypeScript, and a FastAPI/SQLite backend.

An exhaustive audit of the existing desktop codebase (`apps/desktop/src`) reveals solid underlying business logic, robust API endpoints, and working transaction services (POS checkout, inventory movement auditing, GRN processing, double-entry cashbook, and Gemini OCR vision extraction).

However, the user interface currently exhibits traits of a rapidly assembled prototype:
- **Severe styling fragmentation**: Heavy inline styles mixed with arbitrary custom CSS classes; Tailwind CSS is installed but almost unused (`extend: {}`).
- **Dark-mode-first aesthetic with crypto/consumer styling**: Heavy neon glows, deep blurs, and translucent glass cards instead of a clean, restrained, high-contrast enterprise retail aesthetic.
- **Monolithic page structures**: Pages like `pos.tsx`, `products.tsx`, `finance.tsx`, and `reports.tsx` average 500–650 lines each, embedding multiple complex modals, tables, and forms directly into page components.
- **Suboptimal POS ergonomics**: The cashier workspace lacks touch-optimized keypads, quick denomination tenders, barcode scanner autofocus listeners, and side-by-side Smart Capture verification.
- **Receipt printing limitations**: Generic `window.print()` modal without standard 58mm/80mm thermal receipt constraints or configurable store headers.

---

## 2. Directory Structure & Architecture Analysis

```
apps/desktop/
├── index.html
├── package.json
├── tailwind.config.ts        (Empty extension, unused tokens)
├── src/
│   ├── main.tsx              (Shell, Nav, CommandPalette, SettingsPage embedded)
│   ├── dashboard.tsx         (KPI cards, recent orders, quick actions)
│   ├── pos.tsx               (Product grid, cart, checkout form, ReceiptModal, SmartCaptureModal)
│   ├── products.tsx          (Product table, 4 modals embedded)
│   ├── finance.tsx           (Suppliers, GRN creation, Cashbook ledger, 4 modals)
│   ├── reports.tsx           (Period filters, CSS charts, tables)
│   ├── deployment.tsx        (Deployment wizard)
│   ├── api.ts                (Typed API client and routing reconciliation)
│   ├── store.ts              (Zustand store for theme and command palette)
│   ├── ui.tsx                (Only 6 primitive components: Loading, Error, Empty, etc.)
│   └── styles.css            (543 lines of bespoke CSS with mixed variables)
```

### Architectural Deficiencies:
1. **Lack of a Component Library**: No dedicated `components/` folder. Reusable elements like modals, search bars, tables, badge pills, and form fields are re-implemented from scratch with inline styles in every file.
2. **Settings in `main.tsx`**: `SettingsPage` is shoehorned directly into `main.tsx` rather than having its own dedicated module.
3. **Tailwind Underutilization**: `tailwind.config.ts` has no custom color palette, font sizes, or border-radius scales, forcing components into inline CSS styles like `style={{ border: "1px solid var(--border)", padding: "0.5rem" }}`.

---

## 3. Detailed Audit Findings: 10 Critical Design Weaknesses

### 1. Inconsistent Components & Typography
- **Font scales and weights vary wildly**: Headers range from `fontSize: "32px"` to `h4`, with varying font-weight declarations (`600`, `700`, `800`, `900`).
- **Status badges are unstandardized**: Stock levels use `rgba(239, 68, 68, 0.15)` in `products.tsx`, while `dashboard.tsx` uses custom hex spans (`#f43f5e`, `#34d399`), and `pos.tsx` uses a third style.
- **Buttons lack a coherent hierarchy**: Only `button` and `button.primary` are styled in CSS. Destructive buttons, ghost buttons, secondary action buttons, and icon buttons are styled ad-hoc with inline styles.

### 2. Dark-Mode Default with Inadequate Retail Contrast
- Default theme is `--bg-app: #080d1a` with glassmorphic cards (`rgba(18, 28, 48, 0.7)`). In physical supermarket and retail checkout counters, glare from ambient fluorescent store lights renders subtle translucent grey borders invisible.
- High-contrast, clean light mode (crisp white `#ffffff`, slate borders `#e2e8f0`, dark slate typography `#0f172a`, and clean accents) must be the primary enterprise default, accompanied by an equally polished dark mode.

### 3. POS Speed & Usability Bottlenecks (High Priority)
- **Catalogue Navigation**: Products render in a generic grid of small cards (`minmax(200px, 1fr)`). Wholesalers with 500+ items cannot quickly scroll through products; category filter tabs and list-view toggles are absent.
- **Cart Line Controls**: Increasing item quantity from 1 to 50 requires clicking a tiny `+` button 49 times. There is no inline quantity text input or on-screen numeric keypad.
- **Cash Tender Calculations**: Cashiers must manually type the full cash amount (e.g. `12500`). Quick denomination buttons (Exact, +₦500, +₦1,000, +₦5,000, +₦10,000) are missing.
- **Keyboard Shortcuts**: Common retail shortcuts (e.g., `F2` focus search, `F4` clear cart, `F8` cash checkout, `F9` smart capture) are not hooked up.

### 4. Smart Capture Workflow Disconnect
- **Current Flow**: Cashier clicks "Smart Capture Note" $\rightarrow$ opens centered modal $\rightarrow$ uploads photo $\rightarrow$ gets raw list of items.
- **Missing Side-by-Side Review**: When a handwritten note has poor handwriting, the cashier cannot see the uploaded photo alongside the detected lines to verify the match.
- **Catalogue Swap**: If an item is matched with low confidence, the cashier cannot easily click "Swap Product" to search and pick the right SKU from the catalogue.

### 5. Excessive Centered Modals & Unnecessary Vertical Scrolling
- Almost every user action opens a centered floating `.wizard` dialog with `max-height: min(88vh, 780px)`.
- Creating a product, adjusting stock, adding a supplier, receiving goods (GRN), and viewing receipts all spawn centered popups that obscure context.
- Side drawers (slide-overs) are completely missing, despite being the industry standard for create/edit operations in desktop business software.

### 6. Poor Form Organization & Validation Ergonomics
- In `ProductFormModal` (`products.tsx`) and `ReceiveGoodsModal` (`finance.tsx`), up to 10 form fields are stacked vertically in a single column or cramped 2-column grid.
- No logical section grouping (e.g., "Basic Details", "Pricing & Margin", "Stock & Reorder Levels").
- Error messages appear as disconnected red text rather than inline input validation states with clear recovery actions.

### 7. Difficult Transaction Workflows in Purchasing (GRN)
- Adding line items to a Goods Received Note in `finance.tsx` requires navigating a cramped dropdown and typing cost prices in small inputs.
- As line items grow beyond 5 items, the modal scrolls uncontrollably and the "Confirm Receipt" action gets pushed out of view.

### 8. Financial Information Hierarchy & Ledger Clarity
- In `finance.tsx`, the cashbook ledger lists entries in a simple table without running balance indicators or clear categorization badges (Sales Revenue vs. Operating Expense vs. Supplier Debt Repayment).
- In `dashboard.tsx`, cash inflow, outflow, and net cash position are shown without clear drill-down links to the underlying entries.

### 9. Receipt Printing Architecture
- `ReceiptModal` relies on `window.print()`, printing the entire web page stylesheet with browser default margins.
- No support for thermal printer widths (58mm or 80mm).
- Receipt lacks customizable business details (Shop Name, Address, Phone, TIN/Tax No, Cashier Name, Return Policy footer).

### 10. Accessibility & Windows Desktop Polish
- Interactive table action icons (`Edit3`, `History`, `Power`) are 14px with tiny 24px tap areas—unfriendly to touchscreens.
- Focus rings are inconsistently styled or absent on custom button elements.
- No full-screen or compact density toggle for busy retail environments.

---

## 4. Prioritized Action Matrix

| Area | Issue Severity | Target Improvement | Phase |
|---|---|---|---|
| **Design System** | Critical | Create Tailwind enterprise design tokens, Radix/accessible primitives, clean light/dark modes | Phase 1 |
| **Shared Components** | High | Buttons, inputs, search fields, metric cards, data tables, side drawers, dialogs | Phase 1 |
| **App Shell** | High | Collapsible professional sidebar, top header with live cashier status, unified layout | Phase 2 |
| **Dashboard** | Medium | Business decision layout, KPI strips, inventory alerts, quick actions | Phase 2 |
| **POS Register** | Critical | Fast keyboard shortcuts, touch keypad, quick cash tender, category pills, persistent cart | Phase 3 |
| **Smart Capture** | High | Side-by-side photo review, inline catalogue swap, confidence indicators | Phase 3 |
| **Product Inventory** | High | Category tabs, stock filter pills, side-drawer forms, pagination | Phase 4 |
| **Purchasing & Cashbook** | Medium | Clean GRN line-item builder, clear income/expense classification | Phase 5 |
| **Reports** | Medium | Executive analytics, clean date filters, tabular metrics | Phase 6 |
| **Settings & Receipts** | High | Multi-tab settings, 58mm/80mm thermal receipt generator | Phase 7 |
