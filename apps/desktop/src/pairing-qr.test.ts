import { describe, expect, it } from "vitest";
import { buildPairingQrPayload, parsePairingQrPayload, preferredLanHost } from "./pairing-qr";

describe("pairing QR payload", () => {
  it("round-trips a LAN server URL and token", () => {
    const raw = buildPairingQrPayload(
      "http://192.168.1.68:8765/",
      " 6zJPfJQ5s96STUsHAzcJj4uZ2W5R-6tcxH435fag77g ",
    );
    expect(raw).toBe(
      "http://192.168.1.68:8765/stes-pair#token=6zJPfJQ5s96STUsHAzcJj4uZ2W5R-6tcxH435fag77g",
    );
    expect(parsePairingQrPayload(raw)).toEqual({
      serverUrl: "http://192.168.1.68:8765",
      pairingToken: "6zJPfJQ5s96STUsHAzcJj4uZ2W5R-6tcxH435fag77g",
    });
  });

  it("keeps the pairing token out of the request URL", () => {
    const url = new URL(buildPairingQrPayload("http://192.168.1.68:8765", "secret-token"));
    expect(url.pathname).toBe("/stes-pair");
    expect(url.search).toBe("");
    expect(new URLSearchParams(url.hash.slice(1)).get("token")).toBe("secret-token");
  });

  it("still reads the legacy query-string pairing code", () => {
    expect(
      parsePairingQrPayload("http://192.168.1.68:8765/stes-pair?token=legacy-token"),
    ).toEqual({ serverUrl: "http://192.168.1.68:8765", pairingToken: "legacy-token" });
  });

  it("still reads the older JSON pairing code", () => {
    expect(
      parsePairingQrPayload(
        '{"stes":"pair","v":1,"url":"http://192.168.1.68:8765","token":"abc"}',
      ),
    ).toEqual({ serverUrl: "http://192.168.1.68:8765", pairingToken: "abc" });
  });

  it("prefers a shop Wi-Fi address over virtual adapters", () => {
    expect(preferredLanHost(["172.22.80.1", "127.0.0.1", "192.168.1.68", "169.254.1.1"])).toBe(
      "192.168.1.68",
    );
  });

  it("rejects product barcodes and malformed text", () => {
    expect(parsePairingQrPayload("5901234123457")).toBeNull();
    expect(parsePairingQrPayload('{"stes":"pair","v":1,"url":"ftp://shop","token":"abc"}')).toBeNull();
    expect(parsePairingQrPayload('{"stes":"pair","v":2,"url":"http://192.168.1.68:8765","token":"abc"}')).toBeNull();
    expect(parsePairingQrPayload("")).toBeNull();
  });
});
