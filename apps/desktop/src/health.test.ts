import { expect, test } from "vitest";

import { isHealthy } from "./health";

test("accepts a connected local backend", () => {
  expect(isHealthy({ status: "ok", deployment_mode: "standalone", database: "connected" })).toBe(true);
});

test("rejects a backend without database access", () => {
  expect(isHealthy({ status: "ok", deployment_mode: "server", database: "unavailable" })).toBe(false);
});
