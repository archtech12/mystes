# STES 2.0 — UI / UX Design System

**Status:** Specification Baseline aligned with `apps/desktop/src/styles.css` and `apps/desktop/src/ui.tsx`.

---

## 1. Design Tokens (`styles.css`)
- **Typography:** `--font-sans: 'Plus Jakarta Sans', Inter, system-ui, sans-serif`. Tabular numbers (`font-variant-numeric: tabular-nums`) for all currency (`₦`) and quantity columns.
- **Required Theme Tokens (Dark & Light):**
  - Surfaces: `--bg-app`, `--bg-sidebar`, `--bg-card`, `--bg-card-hover`, `--bg-input` (standardize `--surface` → `--bg-input` / `--bg-card` so no undefined variables exist).
  - Borders: `--border`, `--border-focus`.
  - Text: `--text-main`, `--text-muted`, `--text-dim`.
  - Brand & Semantic: `--primary` (and `--accent` alias to `--primary`), `--primary-hover`, `--primary-glow`, `--success`, `--warning`, `--danger`.
- **Rule:** Never hardcode light/dark-incompatible `rgba(0,0,0,0.05)` or `rgba(255,255,255,0.07)` in TSX inline styles; use CSS classes and theme tokens.

## 2. Shell & Navigation Hierarchy
- **Desktop Sidebar (`260px`):** Brand mark (`STES 2.0`), 6 primary nav items (`Overview`, `Products`, `Point of sale`, `Reports`, `Finance & GRN`, `Settings`), and user/role footer button.
- **Mobile Bottom Nav (`<= 850px`):** `.mobile-nav` must use `grid-template-columns: repeat(6, 1fr)` (matching the 6 nav items) with concise labels (`Overview`, `Products`, `POS`, `Reports`, `Finance`, `Settings`).
- **Command Palette (`Ctrl+K` / `Cmd+K`):** Must filter pages and quick actions as the user types, support `↑`/`↓` arrow selection, `Enter` to navigate, and `Escape` to close.

## 3. Reusable States (`ui.tsx`)
- `LoadingState`: Centered spinner + contextual label.
- `ErrorState`: Clear title, backend/network error detail, and **Try again** button. Never mask HTTP 4xx/5xx validation errors as `"shop server unavailable"`.
- `EmptyState`: Icon + title + actionable guidance. Never display fake/sample business figures.
- `Toast`: Auto-dismissing status confirmation (`role="status"`, `aria-live="polite"`).

## 4. Tables, Forms & Modals
- **Tables:** Left-align text (`SKU`, `Name`), right-align numeric/currency columns (`Cost`, `Selling`, `Stock`, `Total`), consistent `0.75rem` cell padding, horizontal scroll wrapper on small viewports.
- **Forms:** Every `<label>` wraps its control; required fields clearly marked; inline validation/error banner above actions; primary submit button on the right, Cancel on the left.
- **Modals / Dialogs:** All modals must include `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, `Escape` key dismissal, backdrop click dismissal, and `max-height: 85vh` with scrollable body.

## 5. Responsive Breakpoints
- `> 1024px`: Full sidebar + multi-column dashboard/reports/POS split grids.
- `<= 1024px`: 2-column metric grids; POS/Dashboard/Reports split grids collapse cleanly via CSS classes (not fixed inline `gridTemplateColumns`).
- `<= 850px`: Sidebar hidden, `.mobile-nav` visible, 1-column metric/content stack.
