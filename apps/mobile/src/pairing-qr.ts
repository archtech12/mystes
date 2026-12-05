/** Keep in sync with apps/desktop/src/pairing-qr.ts */

export type PairingQrPayload = {
  serverUrl: string;
  pairingToken: string;
};

export function preferredLanHost(addresses: string[]): string | null {
  const usable = addresses.filter(
    (ip) => ip !== "127.0.0.1" && ip !== "localhost" && !ip.startsWith("169.254."),
  );
  const rank = (ip: string) => (ip.startsWith("192.168.") ? 0 : ip.startsWith("10.") ? 1 : 2);
  usable.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
  return usable[0] ?? null;
}

export function buildPairingQrPayload(serverUrl: string, pairingToken: string): string {
  const base = serverUrl.trim().replace(/\/+$/, "");
  const token = pairingToken.trim();
  const url = new URL("/stes-pair", `${base}/`);
  // Keep the pairing secret in the fragment: browsers never send it to the
  // server, so it cannot leak into access logs if the QR is opened in a browser.
  url.hash = new URLSearchParams({ token }).toString();
  return url.toString();
}

export function parsePairingQrPayload(raw: string): PairingQrPayload | null {
  const text = raw.trim();
  if (!text) return null;
  const fromUrl = parsePairingUrl(text);
  if (fromUrl) return fromUrl;
  return parsePairingJson(text);
}

export function explainUnusablePairingScan(raw: string): string {
  const text = raw.trim().toLowerCase();
  if (
    text.startsWith("exp://") ||
    text.includes("expo.dev") ||
    text.includes("firebase") ||
    text.includes("exp.host")
  ) {
    return "That code installs or opens the app. It is not the shop server. On the shop PC open STES, then Settings, Deployment & LAN, and scan the Pair STES Mobile code.";
  }
  return "Scan the QR shown in STES Desktop under Settings, Deployment & LAN.";
}

function parsePairingUrl(text: string): PairingQrPayload | null {
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  const path = url.pathname.replace(/\/+$/, "");
  if (path !== "/stes-pair") return null;
  const fragmentToken = new URLSearchParams(url.hash.replace(/^#/, "")).get("token")?.trim() ?? "";
  // Older QR codes put the token in the query string; keep reading them.
  const queryToken = url.searchParams.get("token")?.trim() ?? "";
  const pairingToken = fragmentToken || queryToken;
  if (!/^https?:$/i.test(url.protocol) || !pairingToken) return null;
  return { serverUrl: `${url.protocol}//${url.host}`, pairingToken };
}

function parsePairingJson(text: string): PairingQrPayload | null {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (!data || typeof data !== "object") return null;
  const record = data as Record<string, unknown>;
  if (record.stes !== "pair" || record.v !== 1) return null;
  if (typeof record.url !== "string" || typeof record.token !== "string") return null;
  const serverUrl = record.url.trim().replace(/\/+$/, "");
  const pairingToken = record.token.trim();
  if (!/^https?:\/\/\S+$/i.test(serverUrl) || !pairingToken) return null;
  return { serverUrl, pairingToken };
}
