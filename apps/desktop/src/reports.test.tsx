import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { getStockMovementsReport } from "./api";
import { DashboardView } from "./dashboard";
import { ReportsPage } from "./reports";
import { EmptyState, ErrorState, LoadingState } from "./ui";

describe("Reports API", () => {
  test("getStockMovementsReport includes movement_type query parameter when provided", async () => {
    const values = new Map<string, string>();
    Object.defineProperty(globalThis, "localStorage", {
      value: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => values.set(key, value),
        removeItem: (key: string) => values.delete(key),
      },
      configurable: true,
    });
    let requestedUrl = "";
    globalThis.fetch = ((url: string) => {
      requestedUrl = url;
      return Promise.resolve(
        new Response(
          JSON.stringify({
            period: "week",
            from_date: "2026-11-22",
            to_date: "2026-11-28",
            total_movements: 0,
            movements: [],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
    }) as typeof fetch;

    const report = await getStockMovementsReport("week", undefined, undefined, "ADJUSTMENT");
    expect(report.total_movements).toBe(0);
    expect(requestedUrl).toContain("period=week");
    expect(requestedUrl).toContain("movement_type=ADJUSTMENT");
  });
});

describe("Dashboard and Reports UI states", () => {
  test("renders LoadingState, ErrorState, and EmptyState cleanly", () => {
    const loadingHtml = renderToStaticMarkup(createElement(LoadingState, { label: "Loading BI…" }));
    expect(loadingHtml).toContain("Loading BI…");

    const errorHtml = renderToStaticMarkup(createElement(ErrorState, { message: "Database locked" }));
    expect(errorHtml).toContain("Database locked");

    const emptyHtml = renderToStaticMarkup(
      createElement(EmptyState, { title: "No sales yet", detail: "Complete a POS order." }),
    );
    expect(emptyHtml).toContain("No sales yet");
    expect(emptyHtml).toContain("Complete a POS order.");
  });

  test("DashboardView and ReportsPage render initial loading state without crashing", () => {
    const dashboardHtml = renderToStaticMarkup(
      createElement(DashboardView, { onNavigate: () => {} }),
    );
    expect(dashboardHtml).toContain("Loading workspace intelligence");

    const reportsHtml = renderToStaticMarkup(createElement(ReportsPage));
    expect(reportsHtml).toContain("Reports &amp; Analytics");
    expect(reportsHtml).toContain("Loading business intelligence");
  });
});
