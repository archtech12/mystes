# STES UI / UX Audit

**Date:** 2026-11-29  
**Scope:** Source review of the application shell, dashboard, POS, products, purchasing/finance, customers, reports, settings, shared UI components, and print views.

## Current design direction

The interface has a coherent slate/brand design, reusable cards, buttons, drawers, modals, tables, metric cards, loading/error/empty states, light/dark modes, a collapsible sidebar, and a mobile navigation alternative. Recent pages use a denser, more commercial layout than the original prototype.

## Page-by-page findings

| Area | Observed strengths | Required improvement |
|---|---|---|
| Shell | Grouped navigation, keyboard POS shortcut, theme control, status strip, collapsible sidebar. | The business navigation combines purchasing and finance; it does not yet expose the requested Sales/Receipts, Purchasing, Suppliers, Cashbook/Expenses, and Warehouses as distinct discoverable destinations. |
| Command palette | Ctrl/Cmd+K, query filtering and page navigation exist. | Add complete keyboard roving selection, actions beyond page navigation, and tests for keyboard-only use. |
| Dashboard | Backend-driven metrics, quick POS action, error/retry state. | Avoid interpreting cashbook net position as profit; add customer-debt and alert actions only when backed by authoritative reports. |
| POS | Persistent cart, search, product selection, discount, customer support, order history and receipt preview. | Keep checkout entirely visible at 1366x768, add category/view controls where supported, and ensure partial-payment language is explicit. |
| Customers | Directory filtering/sorting/pagination, detailed profile, purchase history, ledger, payments, statement and reprint paths. | Add a Returns tab only after return records exist; do not render a fake empty return history. Improve small-screen table alternatives. |
| Receipt | Formal goods table, payment status, A4/A5/80mm/58mm modes, print and reprint. | Use a shared print stylesheet per size; replace ambiguous “Save as PDF” wording with browser print-to-PDF until a true export is implemented. Add business-logo support from a saved merchant asset. |
| Products / finance / reports | Shared visual primitives, responsive Tailwind grids, business states. | Complete visual QA for narrow desktop sizes and make horizontal tables disclose their scroll affordance. |
| Settings | Business, receipts, appearance, provider settings are organised. | Deployment/security/backup sections need real workflows rather than any disabled or static control. |

## Accessibility and interaction issues

- Shared `Modal` and `Drawer` should remain the only path for dialogs so Escape, backdrop click, focus return, and accessible titles are consistent.
- A visible focus treatment exists globally; verify it against every custom tab, icon button, and compact table action.
- Long tables need accessible labels, stable headers and responsive overflow treatment.
- Success and failure feedback should consistently use the global toast/live-region component rather than inline-only notices.
- No action should be labelled as an available workflow if its backend operation does not exist.

## Design direction

Use a restrained, information-dense retail workspace: one primary page action, clear secondary filters, compact tables, contextual drawers for short records, and full-screen/dedicated flows for checkout and documents. Preserve the existing token/component system; do not introduce a second component library or decorative dashboard widgets.

## Responsive verification targets

Validate at 1920x1080, 1600x900, 1366x768 and a narrow desktop/mobile-width window. Primary checkout, form submission, print actions and navigation must remain reachable without clipped controls or overlapping dialogs.
