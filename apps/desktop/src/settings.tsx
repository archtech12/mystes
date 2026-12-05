import { useEffect, useState } from "react";
import {
  Bot,
  Building2,
  CheckCircle2,
  Copy,
  Database,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Laptop,
  Moon,
  Network,
  Palette,
  Power,
  Printer,
  QrCode,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Store,
  Sun,
  Trash2,
  Users,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import {
  BackupEntry,
  clearSmartCaptureConfig,
  createBackup,
  DeploymentConfiguration,
  getBackupDownloadUrl,
  getBackups,
  getDeployment,
  getLocalTerminalToken,
  getServerAddresses,
  getSmartCaptureStatus,
  restoreBackup,
  rotateServerPairingToken,
  saveBusinessProfile,
  saveDeployment,
  saveSmartCaptureConfig,
  SmartCaptureProviderStatus,
} from "./api";
import { buildPairingQrPayload, preferredLanHost } from "./pairing-qr";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  Input,
} from "./components/ui";
import { UsersSettingsSection } from "./components/settings/users-section";
import { useAppStore } from "./store";
import { Toast } from "./ui";

function MobilePairingQr({
  host,
  port,
  token,
}: {
  host: string;
  port: number;
  token: string | null;
}) {
  const phoneCanReach = host !== "127.0.0.1" && host !== "localhost";
  const payload = phoneCanReach && token ? buildPairingQrPayload(`http://${host}:${port}`, token) : null;
  return (
    <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-2">
      <div className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
        <QrCode size={14} />
        Pair STES Mobile
      </div>
      {payload ? (
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="bg-white p-2 rounded-lg w-fit">
            <QRCodeSVG value={payload} size={168} level="M" />
          </div>
          <p className="text-[11px] text-slate-500 m-0 max-w-xs">
            Quit STES and open it again after turning the LAN server on. Then on the phone open STES Mobile, choose Connect to shop PC, and tap Scan Pairing QR. The phone must be on the same Wi-Fi.
          </p>
        </div>
      ) : (
        <p className="text-[11px] text-amber-600 dark:text-amber-400 m-0">
          {token
            ? "This server is bound to this PC only. Choose a shop LAN address, turn the server off, then turn it on again so the phone can scan a reachable QR code."
            : "Pairing token is not available yet. Turn the LAN Server on, then reopen this screen."}
        </p>
      )}
    </div>
  );
}

type SettingsSection =
  | "business"
  | "receipts"
  | "users"
  | "appearance"
  | "smart_capture"
  | "deployment"
  | "storage";

const SECTIONS: {
  id: SettingsSection;
  label: string;
  description: string;
  icon: typeof Building2;
}[] = [
  { id: "business", label: "Business Profile", description: "Store name, address & tax details", icon: Building2 },
  { id: "receipts", label: "Receipt & Printing", description: "Thermal paper width & layout", icon: Printer },
  { id: "users", label: "Users & Staff", description: "Employee accounts, roles & permissions", icon: Users },
  { id: "appearance", label: "Appearance", description: "Workstation theme & contrast", icon: Palette },
  { id: "smart_capture", label: "Smart Capture AI", description: "Vision OCR provider & key", icon: Bot },
  { id: "deployment", label: "Deployment & LAN", description: "Station role & service binding", icon: Network },
  { id: "storage", label: "Data & Storage", description: "SQLite engine & persistence", icon: Database },
];

export function SettingsPage() {
  const {
    theme,
    setTheme,
    businessProfile,
    setBusinessProfile,
    printerSettings,
    setPrinterSettings,
  } = useAppStore();

  const [activeSection, setActiveSection] = useState<SettingsSection>("business");
  const [notice, setNotice] = useState<string | null>(null);

  // Business Profile form state
  const [shopName, setShopName] = useState(businessProfile.shopName);
  const [shopAddress, setShopAddress] = useState(businessProfile.shopAddress);
  const [shopPhone, setShopPhone] = useState(businessProfile.shopPhone);
  const [email, setEmail] = useState(businessProfile.email ?? "");
  const [taxNumber, setTaxNumber] = useState(businessProfile.taxNumber ?? "");
  const [receiptHeaderNote, setReceiptHeaderNote] = useState(businessProfile.receiptHeaderNote ?? "");
  const [receiptFooterNote, setReceiptFooterNote] = useState(businessProfile.receiptFooterNote ?? "");
  const [businessError, setBusinessError] = useState<string | null>(null);

  // Smart Capture state
  const [ocrStatus, setOcrStatus] = useState<SmartCaptureProviderStatus | null>(null);
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [showApiKey, setShowApiKey] = useState(false);
  const [modelInput, setModelInput] = useState("gemini-2.0-flash");
  const [savingOcr, setSavingOcr] = useState(false);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [confirmClearOcr, setConfirmClearOcr] = useState(false);

  // Deployment state
  const [deployment, setDeployment] = useState<DeploymentConfiguration | null>(null);
  const [serverAddresses, setServerAddresses] = useState<string[]>(["127.0.0.1"]);
  const [selectedServerHost, setSelectedServerHost] = useState<string>("127.0.0.1");
  const [pairingToken, setPairingToken] = useState<string | null>(null);
  const [savingDeployment, setSavingDeployment] = useState(false);
  const [deploymentError, setDeploymentError] = useState<string | null>(null);

  // Backup & Recovery state
  const [backups, setBackups] = useState<BackupEntry[]>([]);
  const [backingUp, setBackingUp] = useState(false);
  const [restoringFile, setRestoringFile] = useState<string | null>(null);
  const [backupError, setBackupError] = useState<string | null>(null);

  const loadBackups = () => {
    getBackups().then(setBackups).catch(() => setBackups([]));
  };

  useEffect(() => {
    if (activeSection === "storage") loadBackups();
  }, [activeSection]);

  const handleCreateBackup = async () => {
    setBackingUp(true);
    setBackupError(null);
    try {
      const created = await createBackup();
      setNotice(`Backup created: ${created.filename}`);
      loadBackups();
    } catch (err) {
      setBackupError((err as Error).message);
    } finally {
      setBackingUp(false);
    }
  };

  const handleRestoreBackup = async (filename: string) => {
    setRestoringFile(filename);
    setBackupError(null);
    try {
      const res = await restoreBackup(filename);
      setNotice(`Database restored from ${res.restored_from} (safety snapshot: ${res.safety_backup})`);
      loadBackups();
    } catch (err) {
      setBackupError((err as Error).message);
    } finally {
      setRestoringFile(null);
    }
  };

  useEffect(() => {
    getSmartCaptureStatus()
      .then((status) => {
        setOcrStatus(status);
        if (status.model) setModelInput(status.model);
      })
      .catch(() => {
        /* ignore if offline or unauthenticated */
      });

    getDeployment()
      .then((cfg) => {
        setDeployment(cfg);
        if (cfg.server_host) setSelectedServerHost(cfg.server_host);
        if (cfg.mode === "server") {
          getLocalTerminalToken().then((r) => setPairingToken(r.token));
        }
      })
      .catch(() => {
        /* ignore if unavailable */
      });

    getServerAddresses()
      .then((addrs) => {
        const lan = preferredLanHost(addrs);
        const ordered = lan ? [lan, ...addrs.filter((ip) => ip !== lan)] : addrs;
        setServerAddresses(ordered);
        if (lan) {
          setSelectedServerHost((prev) => (prev === "127.0.0.1" ? lan : prev));
        }
      })
      .catch(() => {});
  }, []);

  const handleSaveBusinessProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shopName.trim()) {
      setBusinessError("Store Name is required.");
      return;
    }
    if (!shopAddress.trim()) {
      setBusinessError("Business Address is required.");
      return;
    }
    setBusinessError(null);
    const nextProfile = {
      shopName: shopName.trim(),
      shopAddress: shopAddress.trim(),
      shopPhone: shopPhone.trim(),
      email: email.trim() || undefined,
      taxNumber: taxNumber.trim() || undefined,
      receiptHeaderNote: receiptHeaderNote.trim() || undefined,
      receiptFooterNote: receiptFooterNote.trim() || undefined,
    };
    setBusinessProfile(nextProfile);
    try {
      await saveBusinessProfile(nextProfile);
      setNotice("Business profile saved to shop server and synced across terminals.");
    } catch (err) {
      setNotice(`Saved locally (server sync failed: ${(err as Error).message})`);
    }
  };

  const handleSaveOcr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apiKeyInput.trim()) return;
    setSavingOcr(true);
    setOcrError(null);
    try {
      const updated = await saveSmartCaptureConfig(apiKeyInput.trim(), modelInput);
      setOcrStatus(updated);
      setApiKeyInput("");
      setNotice(`Gemini Vision configured (${updated.model}).`);
    } catch (err) {
      setOcrError((err as Error).message);
    } finally {
      setSavingOcr(false);
    }
  };

  const handleConfirmClearOcr = async () => {
    setSavingOcr(true);
    setOcrError(null);
    try {
      const updated = await clearSmartCaptureConfig();
      setOcrStatus(updated);
      setConfirmClearOcr(false);
      setNotice("Vision provider key cleared. Smart Capture is in manual text mode.");
    } catch (err) {
      setOcrError((err as Error).message);
    } finally {
      setSavingOcr(false);
    }
  };

  return (
    <div className="flex flex-col gap-6 max-w-6xl mx-auto pb-12">
      {/* Page Header */}
      <div className="border-b border-surface-200/80 dark:border-surface-800 pb-5">
        <p className="text-2xs font-bold tracking-widest text-brand-600 dark:text-brand-400 uppercase mb-1">
          PREFERENCES &amp; SYSTEM
        </p>
        <h1 className="text-2xl font-bold tracking-tight text-surface-900 dark:text-surface-50 font-display m-0">
          Settings
        </h1>
        <p className="text-xs text-surface-500 dark:text-surface-400 mt-1 m-0">
          Configure business identity, thermal receipt layout, AI vision providers, and local workstation preferences.
        </p>
      </div>

      {/* Main Split Layout: Sidebar Nav + Section Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Navigation Sidebar */}
        <nav
          aria-label="Settings sections"
          className="lg:col-span-3 flex lg:flex-col gap-1 overflow-x-auto pb-2 lg:pb-0"
        >
          {SECTIONS.map((sec) => {
            const Icon = sec.icon;
            const isActive = activeSection === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => setActiveSection(sec.id)}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-left transition-all shrink-0 lg:shrink cursor-pointer ${
                  isActive
                    ? "bg-brand-600 text-white shadow-xs"
                    : "text-surface-600 dark:text-surface-400 hover:bg-surface-100 dark:hover:bg-surface-800/60 hover:text-surface-900 dark:hover:text-surface-100"
                }`}
              >
                <Icon size={17} className="shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-bold leading-tight">{sec.label}</div>
                  <div
                    className={`text-2xs truncate hidden lg:block mt-0.5 ${
                      isActive ? "text-brand-100" : "text-surface-400"
                    }`}
                  >
                    {sec.description}
                  </div>
                </div>
              </button>
            );
          })}
        </nav>

        {/* Right Section Panel */}
        <div className="lg:col-span-9 space-y-6">
          {/* ─── SECTION: BUSINESS PROFILE ─── */}
          {activeSection === "business" && (
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-lg bg-brand-50 dark:bg-brand-950/50 text-brand-600">
                    <Building2 size={18} />
                  </div>
                  <div>
                    <CardTitle>Business Profile &amp; Store Identity</CardTitle>
                    <CardDescription>
                      Printed on thermal customer receipts, order summaries, and internal reports.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSaveBusinessProfile} className="space-y-4">
                  {businessError && (
                    <p className="text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 p-2.5 rounded-lg border border-red-200 dark:border-red-800/50">
                      {businessError}
                    </p>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Input
                      label="Store / Business Name *"
                      value={shopName}
                      onChange={(e) => setShopName(e.target.value)}
                      placeholder="e.g. STES SMART TRADE ENTERPRISE"
                      required
                    />
                    <Input
                      label="Phone Number"
                      value={shopPhone}
                      onChange={(e) => setShopPhone(e.target.value)}
                      placeholder="+234 800 000 0000"
                    />
                  </div>

                  <Input
                    label="Physical Address / Branch *"
                    value={shopAddress}
                    onChange={(e) => setShopAddress(e.target.value)}
                    placeholder="Shop 14, Commercial District, Main Market"
                    required
                  />

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Input
                      label="RC / Tax Identification Number"
                      value={taxNumber}
                      onChange={(e) => setTaxNumber(e.target.value)}
                      placeholder="e.g. RC-1849204"
                    />
                    <Input
                      label="Business Email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="contact@smarttrade.ng"
                    />
                  </div>

                  <div className="pt-2 border-t border-surface-100 dark:border-surface-800 space-y-4">
                    <Input
                      label="Receipt Header Banner"
                      value={receiptHeaderNote}
                      onChange={(e) => setReceiptHeaderNote(e.target.value)}
                      placeholder="*** OFFICIAL SALES RECEIPT ***"
                    />
                    <Input
                      label="Receipt Footer Notice"
                      value={receiptFooterNote}
                      onChange={(e) => setReceiptFooterNote(e.target.value)}
                      placeholder="Thank you for your patronage! Goods sold in good condition are not returnable."
                    />
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-surface-100 dark:border-surface-800">
                    <span className="text-2xs text-surface-400">
                      * Indicates required fields
                    </span>
                    <Button type="submit" variant="primary" leftIcon={<Save size={15} />}>
                      Save Business Profile
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}

          {/* ─── SECTION: RECEIPT & PRINTING ─── */}
          {activeSection === "receipts" && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
              <Card className="xl:col-span-7">
                <CardHeader>
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600">
                      <Printer size={18} />
                    </div>
                    <div>
                      <CardTitle>Thermal Receipt &amp; Printing</CardTitle>
                      <CardDescription>
                        Configure default thermal roll size and checkout print behaviour.
                      </CardDescription>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-5">
                  {/* Thermal Paper Width */}
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-surface-700 dark:text-surface-300 block">
                      Default Thermal Paper Width
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      {(["80mm", "58mm"] as const).map((w) => {
                        const selected = printerSettings.paperWidth === w;
                        return (
                          <button
                            key={w}
                            type="button"
                            onClick={() => {
                              setPrinterSettings({ paperWidth: w });
                              setNotice(`Default thermal paper set to ${w}.`);
                            }}
                            className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                              selected
                                ? "border-brand-600 bg-brand-50/50 dark:bg-brand-950/30 ring-2 ring-brand-500/20"
                                : "border-surface-200 dark:border-surface-700 hover:border-surface-300"
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-sm font-bold text-surface-900 dark:text-surface-100">
                                {w} Roll
                              </span>
                              {selected && <CheckCircle2 size={16} className="text-brand-600" />}
                            </div>
                            <p className="text-2xs text-surface-500 mt-1 m-0">
                              {w === "80mm"
                                ? "Standard desktop counter thermal printer"
                                : "Compact handheld or mobile Bluetooth printer"}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Auto-open toggle */}
                  <div className="flex items-center justify-between p-3.5 rounded-xl border border-surface-200 dark:border-surface-800 bg-surface-50/50 dark:bg-surface-850">
                    <div>
                      <p className="text-xs font-bold text-surface-900 dark:text-surface-100 m-0">
                        Open Receipt Preview After Checkout
                      </p>
                      <p className="text-2xs text-surface-500 mt-0.5 m-0">
                        Automatically display the printable thermal ticket when a POS sale completes.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      aria-label="Open Receipt Preview After Checkout"
                      checked={printerSettings.autoPrintOnCheckout}
                      onChange={(e) => {
                        setPrinterSettings({ autoPrintOnCheckout: e.target.checked });
                        setNotice("Checkout receipt preference updated.");
                      }}
                      className="w-4 h-4 accent-brand-600 cursor-pointer"
                    />
                  </div>

                  {/* Print copies */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-surface-700 dark:text-surface-300 block">
                      Default Receipt Copies
                    </label>
                    <select
                      value={printerSettings.printCopies}
                      onChange={(e) => {
                        setPrinterSettings({ printCopies: Number(e.target.value) });
                        setNotice("Default print copy count updated.");
                      }}
                      className="w-full bg-surface-50 dark:bg-surface-800/60 border border-surface-200 dark:border-surface-700 text-surface-900 dark:text-surface-100 text-sm rounded-lg py-2 px-3 focus:outline-none focus:border-brand-500"
                    >
                      <option value={1}>1 Copy (Customer Receipt)</option>
                      <option value={2}>2 Copies (Customer + Merchant Audit Copy)</option>
                    </select>
                  </div>
                </CardContent>
              </Card>

              {/* Live Thermal Preview */}
              <Card className="xl:col-span-5 bg-surface-100/70 dark:bg-surface-950/60">
                <CardHeader className="pb-2">
                  <CardTitle className="text-xs uppercase tracking-wider text-surface-500">
                    Live {printerSettings.paperWidth} Sample Preview
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex justify-center pt-2">
                  <div
                    style={{ width: printerSettings.paperWidth === "80mm" ? "260px" : "200px" }}
                    className="bg-white text-slate-900 p-4 rounded-lg shadow-sm border border-slate-200 font-mono text-[10px] leading-relaxed transition-all duration-200"
                  >
                    <div className="text-center pb-2 border-b border-dashed border-slate-300">
                      <Store size={16} className="mx-auto mb-1 text-slate-700" />
                      <div className="font-extrabold uppercase">{businessProfile.shopName}</div>
                      <div className="text-[9px] text-slate-600">{businessProfile.shopAddress}</div>
                      <div className="text-[9px] text-slate-600">Tel: {businessProfile.shopPhone}</div>
                      {businessProfile.taxNumber && (
                        <div className="text-[8px] text-slate-500">Reg: {businessProfile.taxNumber}</div>
                      )}
                      {businessProfile.receiptHeaderNote && (
                        <div className="text-[8px] font-bold mt-1">{businessProfile.receiptHeaderNote}</div>
                      )}
                    </div>
                    <div className="py-2 border-b border-dashed border-slate-300 space-y-1 text-[9px]">
                      <div className="flex justify-between">
                        <span>1 x Peak Milk Tin</span>
                        <span className="font-bold">₦1,200</span>
                      </div>
                      <div className="flex justify-between">
                        <span>2 x Golden Morn 500g</span>
                        <span className="font-bold">₦4,800</span>
                      </div>
                    </div>
                    <div className="py-2 border-b border-dashed border-slate-300 flex justify-between font-extrabold text-[10px]">
                      <span>TOTAL</span>
                      <span>₦6,000</span>
                    </div>
                    <div className="text-center pt-2 text-[8px] text-slate-500">
                      {businessProfile.receiptFooterNote || "Thank you for your business!"}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {/* ─── SECTION: USERS & ACCESS CONTROL ─── */}
          {activeSection === "users" && <UsersSettingsSection />}

          {/* ─── SECTION: APPEARANCE ─── */}
          {activeSection === "appearance" && (
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-lg bg-brand-50 dark:bg-brand-950/50 text-brand-600">
                    <Palette size={18} />
                  </div>
                  <div>
                    <CardTitle>Appearance &amp; Theme</CardTitle>
                    <CardDescription>Customize the visual workspace mode for this workstation.</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  High-contrast Light mode is recommended for retail checkout counters under bright overhead lighting. Dark mode reduces glare in low-light back offices.
                </p>
                <div className="flex items-center gap-2 p-1.5 bg-slate-100 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 max-w-md">
                  {[
                    { id: "light" as const, label: "Light", icon: Sun },
                    { id: "dark" as const, label: "Dark", icon: Moon },
                    { id: "system" as const, label: "System", icon: Laptop },
                  ].map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setTheme(id);
                        setNotice(`Theme changed to ${label} mode.`);
                      }}
                      className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                        theme === id
                          ? "bg-white dark:bg-slate-700 text-brand-600 dark:text-brand-300 shadow-sm"
                          : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
                      }`}
                    >
                      <Icon size={14} />
                      {label}
                    </button>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {/* ─── SECTION: SMART CAPTURE AI ─── */}
          {activeSection === "smart_capture" && (
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between w-full">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-lg bg-sky-50 dark:bg-sky-950/50 text-sky-600">
                      <Bot size={18} />
                    </div>
                    <div>
                      <CardTitle>Smart Capture Vision OCR</CardTitle>
                      <CardDescription>
                        Google Gemini Vision configuration for optical recognition of handwritten customer orders.
                      </CardDescription>
                    </div>
                  </div>
                  <Badge variant={ocrStatus?.configured ? "success" : "neutral"} dot>
                    {ocrStatus?.configured
                      ? `Active: ${ocrStatus.model}`
                      : "Manual Text Mode Only"}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 flex items-center justify-between gap-4">
                  <div className="flex items-start gap-2.5">
                    <ShieldCheck size={18} className="text-emerald-600 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold block text-slate-900 dark:text-slate-100 mb-0.5">
                        Credential Security Guarantee
                      </span>
                      API keys are stored exclusively in backend storage (<code className="text-slate-500">data/ocr_config.json</code>) and are never exposed to browser state, frontend logs, or local storage.
                    </div>
                  </div>
                  {ocrStatus?.configured && (
                    <span className="text-[11px] font-mono bg-emerald-100/60 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 px-2 py-1 rounded shrink-0">
                      Source: {ocrStatus.source}
                    </span>
                  )}
                </div>

                {ocrError && (
                  <p className="text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 p-2.5 rounded-lg border border-red-200 dark:border-red-800/50">
                    {ocrError}
                  </p>
                )}

                <form onSubmit={handleSaveOcr} className="space-y-3 max-w-xl">
                  <div className="relative">
                    <Input
                      label="Gemini API Key"
                      type={showApiKey ? "text" : "password"}
                      placeholder="Enter Gemini API key (AIzaSy...)"
                      value={apiKeyInput}
                      onChange={(e) => setApiKeyInput(e.target.value)}
                      autoComplete="off"
                      leftIcon={<KeyRound size={15} />}
                      hint="Obtain a key from Google AI Studio. Leave empty to preserve an existing configured key."
                    />
                    <button
                      type="button"
                      onClick={() => setShowApiKey((v) => !v)}
                      aria-label={showApiKey ? "Hide API key" : "Show API key"}
                      className="absolute right-2.5 top-[30px] p-1 text-surface-400 hover:text-surface-600 dark:hover:text-surface-200 cursor-pointer"
                    >
                      {showApiKey ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Vision Model
                    </label>
                    <select
                      value={modelInput}
                      onChange={(e) => setModelInput(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-sm rounded-lg py-2 px-3 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
                    >
                      <option value="gemini-2.0-flash">gemini-2.0-flash (Recommended — Fast &amp; Accurate)</option>
                      <option value="gemini-2.5-flash">gemini-2.5-flash (Next-Gen)</option>
                      <option value="gemini-1.5-flash">gemini-1.5-flash (Legacy)</option>
                    </select>
                  </div>

                  <div className="flex gap-2 pt-2">
                    <Button
                      type="submit"
                      variant="primary"
                      loading={savingOcr}
                      disabled={savingOcr || !apiKeyInput.trim()}
                    >
                      Save API Key
                    </Button>
                    {ocrStatus?.configured && ocrStatus.source === "config_file" && (
                      <Button
                        type="button"
                        variant="danger"
                        onClick={() => setConfirmClearOcr(true)}
                        disabled={savingOcr}
                        leftIcon={<Trash2 size={14} />}
                      >
                        Clear Key
                      </Button>
                    )}
                  </div>
                </form>
              </CardContent>
            </Card>
          )}

          {/* ─── SECTION: DEPLOYMENT & NETWORK ─── */}
          {activeSection === "deployment" && (
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600">
                      <Laptop size={18} />
                    </div>
                    <div>
                      <CardTitle>Deployment &amp; LAN Server Control</CardTitle>
                      <CardDescription>Turn LAN Server on/off and manage client machine access.</CardDescription>
                    </div>
                  </div>
                  <Badge variant={deployment?.mode === "server" ? "success" : "neutral"} size="sm">
                    {deployment?.mode === "server"
                      ? "LAN Server ON"
                      : deployment?.mode === "client"
                      ? "Client Terminal"
                      : "Standalone"}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4 text-xs text-slate-600 dark:text-slate-300">
                <div className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-500">Current Service Binding</span>
                  <code className="text-brand-600 font-mono">
                    {deployment ? `${deployment.server_host}:${deployment.server_port}` : "127.0.0.1:8765"}
                  </code>
                </div>

                {deployment?.mode === "client" && deployment.client_server_url ? (
                  <div className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-slate-500">Connected Shop Server</span>
                    <code className="text-emerald-600 font-mono">{deployment.client_server_url}</code>
                  </div>
                ) : (
                  <div className="space-y-3 pt-1">
                    {deploymentError && (
                      <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400">
                        {deploymentError}
                      </div>
                    )}

                    <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                      <div className="flex-1 space-y-1">
                        <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          Server LAN IP Address
                        </label>
                        <select
                          value={selectedServerHost}
                          onChange={(e) => setSelectedServerHost(e.target.value)}
                          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-mono text-slate-800 dark:text-slate-100"
                        >
                          {serverAddresses.map((ip) => (
                            <option key={ip} value={ip}>
                              {ip} {ip === "127.0.0.1" ? "(Local Only)" : "(Shop LAN)"}
                            </option>
                          ))}
                        </select>
                      </div>

                      {deployment?.mode === "server" ? (
                        <Button
                          type="button"
                          variant="outline"
                          loading={savingDeployment}
                          onClick={async () => {
                            setSavingDeployment(true);
                            setDeploymentError(null);
                            try {
                              const saved = await saveDeployment({
                                configured: true,
                                mode: "standalone",
                                server_host: "127.0.0.1",
                                server_port: deployment?.server_port ?? 8765,
                                client_server_url: null,
                              });
                              setDeployment(saved);
                              setPairingToken(null);
                              setNotice("LAN Server turned OFF. All client machines are now blocked. Restart STES to unbind the LAN port.");
                            } catch (err) {
                              setDeploymentError((err as Error).message);
                            } finally {
                              setSavingDeployment(false);
                            }
                          }}
                        >
                          <Power size={14} className="text-rose-500" />
                          Turn Server OFF
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          loading={savingDeployment}
                          onClick={async () => {
                            setSavingDeployment(true);
                            setDeploymentError(null);
                            try {
                              const saved = await saveDeployment({
                                configured: true,
                                mode: "server",
                                server_host: selectedServerHost,
                                server_port: deployment?.server_port ?? 8765,
                                client_server_url: null,
                              });
                              setDeployment(saved);
                              const tok = await getLocalTerminalToken();
                              setPairingToken(tok.token);
                              setNotice("LAN Server enabled. Quit STES completely and open it again so this PC listens for the phone. Then scan the QR from STES Mobile.");
                            } catch (err) {
                              setDeploymentError((err as Error).message);
                            } finally {
                              setSavingDeployment(false);
                            }
                          }}
                        >
                          <Power size={14} />
                          Turn LAN Server ON
                        </Button>
                      )}
                    </div>

                    {deployment?.mode === "server" && (
                      <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-700 dark:text-slate-200">
                            Employee Client Configuration
                          </span>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={async () => {
                              setDeploymentError(null);
                              try {
                                const res = await rotateServerPairingToken();
                                setPairingToken(res.token);
                                setNotice("Pairing token rotated. Old client devices are now blocked until updated with the new token.");
                              } catch (err) {
                                setDeploymentError((err as Error).message);
                              }
                            }}
                          >
                            <RefreshCw size={12} />
                            Revoke / Rotate Token
                          </Button>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-slate-500">Server URL:</span>
                          <code className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                            http://{deployment.server_host}:{deployment.server_port}
                          </code>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-slate-500">Pairing Token:</span>
                          <div className="flex items-center gap-1.5 min-w-0">
                            <code className="font-mono bg-white dark:bg-slate-900 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 truncate max-w-[220px]">
                              {pairingToken ?? "Unavailable"}
                            </code>
                            {pairingToken && (
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard?.writeText(pairingToken);
                                  setNotice("Pairing token copied to clipboard.");
                                }}
                                className="p-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700"
                                title="Copy pairing token"
                              >
                                <Copy size={12} />
                              </button>
                            )}
                          </div>
                        </div>
                        <p className="text-[10px] text-slate-400 m-0">
                          Rotating the token or turning the server OFF immediately stops unauthorized client devices from making requests.
                        </p>

                        <MobilePairingQr
                          host={deployment.server_host}
                          port={deployment.server_port}
                          token={pairingToken}
                        />
                      </div>
                    )}
                  </div>
                )}

                <div className="flex justify-between py-2 border-t border-slate-100 dark:border-slate-800">
                  <span className="text-slate-500">Offline Resilience</span>
                  <Badge variant="success" size="sm">100% Local SQLite</Badge>
                </div>
              </CardContent>
            </Card>
          )}

          {/* ─── SECTION: DATA & STORAGE ─── */}
          {activeSection === "storage" && (
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-lg bg-purple-50 dark:bg-purple-950/50 text-purple-600">
                    <Database size={18} />
                  </div>
                  <div>
                    <CardTitle>Database &amp; Persistence</CardTitle>
                    <CardDescription>SQLite engine with Write-Ahead Logging (WAL) mode.</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-xs text-slate-600 dark:text-slate-300">
                <div className="flex justify-between py-2.5 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-500">Database Engine</span>
                  <strong className="text-slate-800 dark:text-slate-100">SQLite 3 (WAL Mode)</strong>
                </div>
                <div className="flex justify-between py-2.5 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-500">Transaction Integrity</span>
                  <span className="text-emerald-600 font-semibold">ACID Compliant</span>
                </div>
                <div className="flex justify-between py-2.5 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-500">Cloud Dependency</span>
                  <Badge variant="neutral" size="sm">None Required (Offline-First)</Badge>
                </div>
                <div className="pt-2">
                  <div className="p-3 rounded-lg bg-surface-50 dark:bg-surface-800/50 border border-surface-200 dark:border-surface-800 text-2xs text-surface-500">
                    All POS transactions, stock movements, supplier ledgers, and cashbook entries are persisted atomically on the local shop server disk.
                  </div>
                </div>

                {/* Backup & Recovery */}
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <strong className="text-slate-800 dark:text-slate-100 block">Backup &amp; Recovery</strong>
                      <span className="text-[11px] text-slate-400">
                        Create consistent SQLite snapshots and save copies to USB or restore safely.
                      </span>
                    </div>
                    <Button
                      variant="primary"
                      size="sm"
                      loading={backingUp}
                      onClick={handleCreateBackup}
                      leftIcon={<Database size={13} />}
                    >
                      Create Backup Now
                    </Button>
                  </div>

                  {backupError && (
                    <p className="text-xs text-red-600 dark:text-red-400">{backupError}</p>
                  )}

                  {backups.length === 0 ? (
                    <p className="text-[11px] text-slate-400">No backups saved yet. Click "Create Backup Now" to protect your store data.</p>
                  ) : (
                    <div className="max-h-52 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
                      {backups.map((b) => (
                        <div key={b.filename} className="flex items-center justify-between gap-2 p-2.5">
                          <div className="min-w-0">
                            <div className="font-mono font-semibold text-slate-800 dark:text-slate-200 truncate">
                              {b.filename}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {(b.size_bytes / 1024).toFixed(1)} KB · {new Date(b.created_at).toLocaleString()}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <a
                              href={getBackupDownloadUrl(b.filename)}
                              download={b.filename}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                            >
                              <Download size={12} /> Download
                            </a>
                            <Button
                              variant="outline"
                              size="sm"
                              loading={restoringFile === b.filename}
                              onClick={() => handleRestoreBackup(b.filename)}
                              leftIcon={<RotateCcw size={12} />}
                            >
                              Restore
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* Confirmation Dialog for Destructive API Key Removal */}
      <ConfirmDialog
        open={confirmClearOcr}
        onClose={() => setConfirmClearOcr(false)}
        onConfirm={handleConfirmClearOcr}
        title="Clear Smart Capture API Key?"
        description="Removing the Gemini API key will disable photo OCR recognition in Smart Capture. Manual text entry and catalog search will continue working normally."
        confirmLabel="Yes, Clear API Key"
        variant="danger"
        loading={savingOcr}
      />

      {notice && <Toast message={notice} dismiss={() => setNotice(null)} />}
    </div>
  );
}
