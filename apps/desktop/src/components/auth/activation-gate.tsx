import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Download, Globe, KeyRound, ShieldCheck, Sparkles, Upload } from "lucide-react";
import {
  activateOffline,
  activateOnline,
  getLicenceStatus,
  getOfflineActivationRequest,
  LicenceStatus,
  startTrial,
} from "../../api";
import { useAppStore } from "../../store";
import { LoadingState } from "../../ui";
import { Button } from "../ui";

export function ActivationGate({ children }: { children: React.ReactNode }) {
  const { licenceStatus, setLicenceStatus } = useAppStore();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pastedJson, setPastedJson] = useState("");
  const [licenceCode, setLicenceCode] = useState("");
  const [portalUrl, setPortalUrl] = useState("https://api.nurixsolutions.com");

  const refreshStatus = async (attempts = 8) => {
    setLoading(true);
    setError(null);
    for (let attempt = 1; attempt <= attempts; attempt++) {
      try {
        const st = await getLicenceStatus();
        setLicenceStatus(st);
        setLoading(false);
        return;
      } catch (err) {
        if (attempt === attempts) {
          const message = (err as Error).message;
          setError(
            message === "Failed to fetch" || message === "Unable to contact the local STES service."
              ? "The local STES service is starting or unreachable. Please wait a moment and retry."
              : message,
          );
          setLoading(false);
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    }
  };

  useEffect(() => {
    void refreshStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleStartTrial = async () => {
    setBusy(true);
    setError(null);
    try {
      const st = await startTrial();
      setLicenceStatus(st);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleExportRequest = async () => {
    setError(null);
    try {
      const req = await getOfflineActivationRequest();
      const blob = new Blob([JSON.stringify(req, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${req.device_id ?? "stes-device"}.stes-req`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleImportText = async (rawText: string) => {
    if (!rawText.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const parsed = JSON.parse(rawText);
      const st = await activateOffline(parsed);
      setLicenceStatus(st);
      setPastedJson("");
    } catch (err) {
      setError((err as Error).message || "Invalid .stes-lic entitlement file.");
    } finally {
      setBusy(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    await handleImportText(text);
  };

  const handleOnlineActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!licenceCode.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const st = await activateOnline(licenceCode.trim(), portalUrl.trim() || undefined);
      setLicenceStatus(st);
    } catch (err) {
      setError((err as Error).message || "Online activation failed.");
    } finally {
      setBusy(false);
    }
  };

  if (loading && !licenceStatus) {
    return <LoadingState label="Verifying device licence…" />;
  }

  // Only block entry completely before first activation; expired/tampered states enter in read-only mode
  // so users can still inspect history, export/backup data, or renew.
  if (!licenceStatus || licenceStatus.status === "UNACTIVATED") {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
        <div className="w-full max-w-xl rounded-2xl border border-slate-800 bg-slate-900/95 shadow-2xl p-6 sm:p-8 space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-brand-600/20 border border-brand-500/40 text-brand-400 flex items-center justify-center">
              <ShieldCheck size={24} />
            </div>
            <div>
              <h1 className="text-lg font-extrabold text-white m-0">Activate STES 2.0</h1>
              <p className="text-xs text-slate-400 m-0">
                Smart Trade ERP System · Licensed by <strong className="text-slate-200">Nurix Solution</strong>
              </p>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-950/50 border border-rose-800/60 text-xs text-rose-300 flex items-center gap-2">
              <AlertCircle size={15} className="shrink-0" />
              <span className="flex-1">{error}</span>
              <button
                type="button"
                onClick={() => void refreshStatus()}
                className="rounded-lg border border-rose-700/70 px-2.5 py-1 text-[11px] font-semibold text-rose-200 hover:bg-rose-900/40"
              >
                Retry
              </button>
            </div>
          )}

          {/* Option 1: 30-Day Free Trial */}
          <div className="p-4 rounded-xl border border-emerald-800/50 bg-emerald-950/20 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-sm text-emerald-300">
                <Sparkles size={16} />
                <span>30-Day Free Trial</span>
              </div>
              {licenceStatus?.trial_used && (
                <span className="text-[10px] font-bold uppercase text-amber-400">Already Used</span>
              )}
            </div>
            <p className="text-xs text-slate-300 m-0">
              Start using STES immediately offline on this computer for 30 calendar days. All business data is preserved when you upgrade to a paid subscription.
            </p>
            <Button
              variant="primary"
              size="md"
              loading={busy}
              disabled={Boolean(licenceStatus?.trial_used)}
              onClick={handleStartTrial}
            >
              Start 30-Day Free Trial
            </Button>
          </div>

          {/* Option 2: Online Licence Key Activation */}
          <form onSubmit={handleOnlineActivate} className="p-4 rounded-xl border border-brand-800/50 bg-brand-950/20 space-y-3">
            <div className="flex items-center gap-2 font-bold text-sm text-brand-300">
              <Globe size={16} />
              <span>Activate Online with Licence Key</span>
            </div>
            <p className="text-xs text-slate-400 m-0">
              Enter your <code className="text-slate-200">STES-XXXX-XXXX-XXXX</code> key from the Nurix Solutions Customer Portal.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={licenceCode}
                onChange={(e) => setLicenceCode(e.target.value.toUpperCase())}
                placeholder="STES-XXXX-XXXX-XXXX"
                className="sm:col-span-2 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-brand-500"
              />
              <Button type="submit" variant="primary" size="sm" loading={busy} disabled={!licenceCode.trim()}>
                Activate Online
              </Button>
            </div>
            <input
              type="url"
              value={portalUrl}
              onChange={(e) => setPortalUrl(e.target.value)}
              placeholder="Nurix Portal URL (e.g. https://api.nurixsolutions.com)"
              className="w-full rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-1.5 text-[11px] font-mono text-slate-400 focus:outline-none focus:border-brand-500"
            />
            <p className="text-[10px] text-slate-500 m-0">
              Online activation needs a reachable Nurix portal and an issued licence key. If you are
              offline or the portal cannot be reached, use the signed .stes-lic option below.
            </p>
          </form>

          {/* Option 3: Offline .stes-req / .stes-lic Activation */}
          <div className="p-4 rounded-xl border border-slate-800 bg-slate-800/40 space-y-3">
            <div className="flex items-center gap-2 font-bold text-sm text-slate-100">
              <KeyRound size={16} className="text-brand-400" />
              <span>Activate with Nurix Licence File (.stes-lic)</span>
            </div>
            <p className="text-xs text-slate-400 m-0">
              Step 1: Export your device request file and send it to Nurix Solution. Step 2: Import the signed <code className="text-slate-200">.stes-lic</code> file you receive.
            </p>
            <div className="flex flex-wrap items-center gap-2.5">
              <Button variant="outline" size="sm" onClick={handleExportRequest} leftIcon={<Download size={14} />}>
                1. Export Device Request (.stes-req)
              </Button>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold cursor-pointer">
                <Upload size={14} />
                <span>2. Import Signed .stes-lic</span>
                <input type="file" accept=".stes-lic,.json" className="hidden" onChange={handleFileUpload} />
              </label>
            </div>

            <div className="space-y-1.5 pt-1">
              <textarea
                rows={3}
                value={pastedJson}
                onChange={(e) => setPastedJson(e.target.value)}
                placeholder="Or paste signed .stes-lic JSON here…"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2.5 text-[11px] font-mono text-slate-200 focus:outline-none focus:border-brand-500"
              />
              {pastedJson.trim() && (
                <Button
                  variant="primary"
                  size="sm"
                  loading={busy}
                  onClick={() => handleImportText(pastedJson)}
                  leftIcon={<CheckCircle2 size={13} />}
                >
                  Verify & Activate
                </Button>
              )}
            </div>
          </div>

          {licenceStatus && (
            <div className="text-[11px] text-slate-500 font-mono flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
              <span>Device ID: {licenceStatus.device_id}</span>
              <span>Fingerprint: {licenceStatus.fingerprint_hash.slice(0, 12)}…</span>
            </div>
          )}
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
