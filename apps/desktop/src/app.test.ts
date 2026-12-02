import { describe, expect, test } from "vitest";
import { businessApiBaseUrl, getSystemStatus } from "./api";

describe("system status API", () => {
  test("rejects an unsuccessful backend response", async () => {
    globalThis.fetch = (() => Promise.resolve(new Response(null, { status: 503 }))) as typeof fetch;
    await expect(getSystemStatus()).rejects.toThrow("local STES service");
  });
});

test("client business routing uses the configured shop server", () => {
  const values = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", { value: { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => values.set(key, value), removeItem: (key: string) => values.delete(key) }, configurable: true });
  localStorage.setItem("stes-client-server-url", "http://192.168.1.20:8765");
  expect(businessApiBaseUrl()).toBe("http://192.168.1.20:8765/api/v1");
  localStorage.removeItem("stes-client-server-url");
});

describe("client pairing and terminal authorization headers", () => {
  test("businessRequest attaches X-STES-Terminal header when client terminal token is present", async () => {
    const values = new Map<string, string>();
    Object.defineProperty(globalThis, "localStorage", {
      value: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => values.set(key, value),
        removeItem: (key: string) => values.delete(key),
      },
      configurable: true,
    });

    localStorage.setItem("stes-client-server-url", "http://192.168.1.20:8765");
    localStorage.setItem("stes-client-terminal-token", "token-xyz-123");

    let requestedUrl = "";
    let capturedHeaders: HeadersInit | undefined;
    globalThis.fetch = ((url: string, init?: RequestInit) => {
      requestedUrl = url;
      capturedHeaders = init?.headers;
      return Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200, headers: { "Content-Type": "application/json" } }));
    }) as typeof fetch;

    const { businessRequest } = await import("./api");
    const result = await businessRequest<{ ok: boolean }>("/test-endpoint");

    expect(result.ok).toBe(true);
    expect(requestedUrl).toBe("http://192.168.1.20:8765/api/v1/test-endpoint");
    const headers = new Headers(capturedHeaders);
    expect(headers.get("X-STES-Terminal")).toBe("token-xyz-123");
  });

  test("businessRequest fails cleanly without fallback when shop server is offline", async () => {
    globalThis.fetch = (() => Promise.resolve(new Response(null, { status: 502 }))) as typeof fetch;

    const { businessRequest } = await import("./api");
    await expect(businessRequest("/test-endpoint")).rejects.toThrow("The shop server is unavailable. No local fallback was used.");
  });

  test("businessRequest surfaces backend detail for 400/401/403/500 responses", async () => {
    const { businessRequest } = await import("./api");
    for (const [status, detail] of [
      [400, "Invalid SKU format"],
      [401, "Valid X-STES-Terminal pairing token is required."],
      [403, "Client terminals do not open a local business database."],
      [500, "Internal database error"],
    ] as const) {
      globalThis.fetch = (() =>
        Promise.resolve(
          new Response(JSON.stringify({ detail }), {
            status,
            headers: { "Content-Type": "application/json" },
          }),
        )) as typeof fetch;
      await expect(businessRequest("/test-endpoint")).rejects.toThrow(detail);
    }
  });

  test("businessRequest distinguishes network failure in standalone vs client mode", async () => {
    const values = new Map<string, string>();
    Object.defineProperty(globalThis, "localStorage", {
      value: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => values.set(key, value),
        removeItem: (key: string) => values.delete(key),
      },
      configurable: true,
    });
    globalThis.fetch = (() => Promise.reject(new TypeError("Failed to fetch"))) as typeof fetch;

    const { businessRequest, reconcileDeploymentRouting } = await import("./api");

    reconcileDeploymentRouting({
      configured: true,
      mode: "standalone",
      server_host: "127.0.0.1",
      server_port: 8765,
      client_server_url: null,
    });
    await expect(businessRequest("/test-endpoint")).rejects.toThrow("The local STES service is unavailable.");

    reconcileDeploymentRouting({
      configured: true,
      mode: "client",
      server_host: "127.0.0.1",
      server_port: 8765,
      client_server_url: "http://192.168.1.20:8765",
      client_pairing_token: "tok",
    });
    await expect(businessRequest("/test-endpoint")).rejects.toThrow("The shop server is unavailable. No local fallback was used.");

    reconcileDeploymentRouting({
      configured: true,
      mode: "standalone",
      server_host: "127.0.0.1",
      server_port: 8765,
      client_server_url: null,
    });
    expect(localStorage.getItem("stes-client-server-url")).toBeNull();
    expect(localStorage.getItem("stes-client-terminal-token")).toBeNull();
  });
});

