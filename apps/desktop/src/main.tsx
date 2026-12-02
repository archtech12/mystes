import {
  Activity,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Command,
  LayoutDashboard,
  Lock,
  Menu,
  Package,
  RefreshCw,
  Search,
  Settings,
  ShoppingCart,
  SunMoon,
  Users,
  X,
  Store,
  Wifi,
  WifiOff,
} from "lucide-react";
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { businessApiBaseUrl, getBusinessProfile, getDeployment, getMe, logout, reconcileDeploymentRouting } from "./api";
import { ActivationGate } from "./components/auth/activation-gate";
import { LoginScreen } from "./components/auth/login-screen";
import { CustomersPage } from "./customers";
import { DashboardView } from "./dashboard";
import { DeploymentWizard } from "./deployment";
import { FinancePage } from "./finance";
import { PosPage } from "./pos";
import { ProductsPage } from "./products";
import { ReportsPage } from "./reports";
import { SettingsPage } from "./settings";
import { useAppStore } from "./store";
import { ErrorState, LoadingState } from "./ui";
import "./styles.css";

type Page = "dashboard" | "products" | "pos" | "customers" | "reports" | "finance" | "settings";

interface NavGroup {
  group: string;
  items: { id: Page; label: string; icon: typeof LayoutDashboard; badge?: string }[];
}

const ROLE_ALLOWED_PAGES: Record<string, Page[]> = {
  OWNER: ["dashboard", "pos", "products", "customers", "finance", "reports", "settings"],
  MANAGER: ["dashboard", "pos", "products", "customers", "finance", "reports", "settings"],
  CASHIER: ["dashboard", "pos", "customers"],
  STOREKEEPER: ["dashboard", "products", "finance"],
  PURCHASING_OFFICER: ["dashboard", "products", "finance"],
  ACCOUNTANT: ["dashboard", "customers", "finance", "reports"],
  AUDITOR: ["dashboard", "reports"],
};

const navigationGroups: NavGroup[] = [
  {
    group: "OPERATIONS",
    items: [
      { id: "dashboard", label: "Overview", icon: LayoutDashboard },
      { id: "pos", label: "Sales", icon: ShoppingCart, badge: "F1" },
      { id: "products", label: "Inventory", icon: Package },
    ],
  },
  {
    group: "MANAGEMENT",
    items: [
      { id: "customers", label: "Customers & Ledger", icon: Users },
      { id: "finance", label: "Purchasing & Finance", icon: Activity },
      { id: "reports", label: "Reports", icon: BarChart3 },
    ],
  },
  {
    group: "SYSTEM",
    items: [{ id: "settings", label: "Settings", icon: Settings }],
  },
];

const allNavItems = navigationGroups.flatMap((g) => g.items);

function App() {
  const [page, setPage] = useState<Page>("dashboard");
  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandQuery, setCommandQuery] = useState("");
  const [commandIndex, setCommandIndex] = useState(0);
  const [deploymentMode, setDeploymentMode] = useState<string>("standalone");
  const [deploymentUrl, setDeploymentUrl] = useState<string | null>(null);
  const [serverReachable, setServerReachable] = useState<boolean>(true);
  const [clockLabel, setClockLabel] = useState<string>(() =>
    new Date().toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit" }),
  );
  const { theme, setTheme, commandOpen, setCommandOpen, businessProfile, setBusinessProfile, currentUser, setCurrentUser, licenceStatus } = useAppStore();

  // Load deployment config (and sync client-server routing), business profile, and user profile on mount
  useEffect(() => {
    getDeployment()
      .then((cfg) => {
        reconcileDeploymentRouting(cfg);
        setDeploymentMode(cfg.mode ?? "standalone");
        setDeploymentUrl(cfg.client_server_url ?? null);
      })
      .catch(() => {/* keep default standalone */});

    getBusinessProfile()
      .then((profile) => setBusinessProfile(profile))
      .catch(() => {/* keep cached localStorage fallback */});

    getMe()
      .then((u) => setCurrentUser(u))
      .catch(() => {/* offline or bootstrap */});
  }, [setBusinessProfile, setCurrentUser]);

  // Live clock & live Client-Server / backend health heartbeat
  useEffect(() => {
    const checkServer = () => {
      fetch(`${businessApiBaseUrl()}/system/status`)
        .then((r) => setServerReachable(r.ok))
        .catch(() => setServerReachable(false));
    };
    checkServer();
    const healthTimer = window.setInterval(checkServer, 15_000);
    const clockTimer = window.setInterval(() => {
      setClockLabel(new Date().toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit" }));
    }, 30_000);
    return () => {
      window.clearInterval(healthTimer);
      window.clearInterval(clockTimer);
    };
  }, [deploymentMode, deploymentUrl]);

  const roleKey = (currentUser?.role ?? "OWNER").toUpperCase();
  const allowedPages = ROLE_ALLOWED_PAGES[roleKey] ?? ROLE_ALLOWED_PAGES.OWNER;
  const visibleNavGroups = navigationGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => allowedPages.includes(item.id)),
    }))
    .filter((group) => group.items.length > 0);
  const visibleNavItems = visibleNavGroups.flatMap((g) => g.items);

  useEffect(() => {
    if (!allowedPages.includes(page)) {
      setPage(allowedPages[0] ?? "dashboard");
    }
  }, [allowedPages, page]);

  const filteredNav = visibleNavItems.filter((item) =>
    item.label.toLowerCase().includes(commandQuery.trim().toLowerCase()),
  );

  // System theme listener
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: light)");
    const apply = () => {
      document.documentElement.dataset.theme =
        theme === "system" ? (media.matches ? "light" : "dark") : theme;
    };
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [theme]);

  // Global keyboard shortcuts (Ctrl+K for command palette, F1 for POS)
  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandOpen(true);
      } else if (event.key === "F1") {
        event.preventDefault();
        setPage("pos");
      }
    };
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [setCommandOpen]);

  const body =
    page === "dashboard" ? (
      <DashboardView onNavigate={(dest) => setPage(dest)} />
    ) : page === "products" ? (
      <ProductsPage />
    ) : page === "pos" ? (
      <PosPage />
    ) : page === "customers" ? (
      <CustomersPage />
    ) : page === "reports" ? (
      <ReportsPage />
    ) : page === "finance" ? (
      <FinancePage />
    ) : (
      <SettingsPage />
    );

  const activePageLabel = allNavItems.find((item) => item.id === page)?.label ?? "Workspace";

  return (
    <div
      className={`app-shell grid min-h-screen transition-all duration-300 grid-cols-1 ${
        collapsed ? "md:grid-cols-[72px_1fr]" : "md:grid-cols-[260px_1fr]"
      }`}
    >
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-sm md:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* ── Left Sidebar ── */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 md:static md:w-auto p-4 bg-slate-900 border-r border-slate-800 flex flex-col justify-between text-slate-100 select-none transition-transform duration-200 ${
          mobileMenuOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
        }`}
      >
        <div className="space-y-6">
          {/* Brand & Collapse Header */}
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2.5 overflow-hidden">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-brand-600 to-teal-500 flex items-center justify-center font-black text-white text-lg shadow-md shrink-0">
                S
              </div>
              {!collapsed && (
                <div className="truncate">
                  <div className="font-extrabold text-base tracking-tight flex items-center gap-1.5">
                    STES <span className="text-xs text-sky-400 font-bold bg-sky-950/80 px-1.5 py-0.2 rounded border border-sky-800/60">2.0</span>
                  </div>
                  <div className="text-[10px] text-slate-400 tracking-wider uppercase font-semibold">
                    Enterprise ERP
                  </div>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setCollapsed(!collapsed)}
              className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition-colors hidden md:inline-flex"
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
            </button>
          </div>

          {/* Navigation Groups */}
          <nav className="space-y-5">
            {visibleNavGroups.map((group) => (
              <div key={group.group} className="space-y-1">
                {!collapsed && (
                  <div className="px-2.5 text-[10px] font-extrabold text-slate-300 uppercase tracking-widest mb-1.5">
                    {group.group}
                  </div>
                )}
                {group.items.map(({ id, label, icon: Icon, badge }) => {
                  const isActive = page === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setPage(id);
                        setMobileMenuOpen(false);
                      }}
                      title={collapsed ? label : undefined}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-semibold transition-all ${
                        isActive
                          ? "bg-brand-600 text-white shadow-sm"
                          : "text-slate-300 hover:bg-slate-800/80 hover:text-white"
                      } ${collapsed ? "justify-center px-0" : ""}`}
                    >
                      <Icon size={18} className="shrink-0" />
                      {!collapsed && <span className="flex-1 text-left truncate">{label}</span>}
                      {!collapsed && badge && (
                        <span
                          className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                            isActive
                              ? "bg-brand-700 text-white"
                              : "bg-slate-800 text-slate-400 border border-slate-700"
                          }`}
                        >
                          {badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>
        </div>

        {/* Sidebar Footer: Station Identity & Deployment Mode Indicator */}
        <div className="space-y-3 pt-4 border-t border-slate-800/80">
          {!collapsed ? (
            <div className="p-2.5 rounded-xl bg-slate-800/50 border border-slate-700/50 text-xs flex items-center gap-2.5">
              <div
                className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${
                  serverReachable
                    ? "bg-emerald-950/80 text-emerald-400 border-emerald-800/60"
                    : "bg-rose-950/80 text-rose-400 border-rose-800/60"
                }`}
              >
                {serverReachable ? <Wifi size={13} /> : <WifiOff size={13} />}
              </div>
              <div className="truncate">
                <div className="font-semibold text-slate-200 text-[11px] flex items-center gap-1.5">
                  {deploymentMode === "server"
                    ? "Server · LAN Host"
                    : deploymentMode === "client"
                    ? `Client · ${deploymentUrl ?? "Connected"}`
                    : "Standalone"}
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      serverReachable ? "bg-emerald-400 animate-pulse" : "bg-rose-400"
                    }`}
                  />
                </div>
                <div className="text-[10px] text-slate-400">
                  {serverReachable
                    ? deploymentMode === "client"
                      ? "Connected to LAN Server"
                      : "Local SQLite (WAL)"
                    : "Server Unreachable"}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex justify-center" title={`${deploymentMode} · ${serverReachable ? "Connected" : "Offline"}`}>
              <span className={`w-2.5 h-2.5 rounded-full ${serverReachable ? "bg-emerald-400" : "bg-rose-400"}`} />
            </div>
          )}
        </div>
      </aside>

      {/* ── Main Content Area ── */}
      <main className="min-w-0 flex flex-col overflow-y-auto bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
        {/* Topbar */}
        <header className="h-16 px-4 sm:px-8 border-b border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md sticky top-0 z-30 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
              aria-label="Open navigation menu"
            >
              <Menu size={16} />
            </button>
            <span className="text-xs font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider hidden sm:inline">
              STES 2.0
            </span>
            <span className="text-slate-300 dark:text-slate-700 hidden sm:inline">/</span>
            <h2 className="text-sm font-bold text-slate-800 dark:text-slate-200 m-0 truncate">
              {activePageLabel}
            </h2>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            {/* Live Station Status & Clock Pill */}
            <div
              className={`hidden lg:flex items-center gap-2 px-2.5 py-1 rounded-full border text-[11px] font-semibold ${
                serverReachable
                  ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300"
                  : "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300"
              }`}
              title={
                deploymentMode === "client"
                  ? `Connected to ${deploymentUrl ?? "LAN Server"}`
                  : deploymentMode === "server"
                  ? "LAN Server Active"
                  : "Standalone Station"
              }
            >
              <span className={`w-1.5 h-1.5 rounded-full ${serverReachable ? "bg-emerald-500 animate-pulse" : "bg-rose-500"}`} />
              <span>{serverReachable ? (deploymentMode === "client" ? "LAN Online" : "Online") : "Offline"}</span>
              <span className="text-slate-400 dark:text-slate-500">·</span>
              <span className="font-mono">{clockLabel}</span>
            </div>
            {/* Quick Command Launcher */}
            <button
              type="button"
              onClick={() => {
                setCommandQuery("");
                setCommandIndex(0);
                setCommandOpen(true);
              }}
              className="flex items-center gap-2.5 bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 px-3 py-1.5 rounded-lg text-xs hover:border-brand-500 transition-colors"
            >
              <Search size={14} />
              <span className="hidden sm:inline">Quick search or command…</span>
              <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded">
                Ctrl K
              </kbd>
            </button>

            {/* Theme Toggle Button */}
            <button
              type="button"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
              aria-label="Toggle theme"
            >
              <SunMoon size={16} />
            </button>

            {/* Authenticated Employee / Operator Badge + Lock Register Button */}
            <div className="flex items-center gap-2 pl-2 border-l border-slate-200 dark:border-slate-800 text-xs">
              <div className="w-7 h-7 rounded-full bg-brand-100 dark:bg-brand-950/80 text-brand-700 dark:text-brand-300 font-bold flex items-center justify-center text-xs">
                {(currentUser?.full_name || businessProfile.shopName).trim().charAt(0).toUpperCase()}
              </div>
              <div className="hidden md:block text-left">
                <div className="font-semibold text-slate-800 dark:text-slate-200 leading-tight">
                  {currentUser?.full_name || "Business Owner"}
                </div>
                <div className="text-[10px] text-slate-400 font-mono">
                  {currentUser?.role ?? "OWNER"}
                </div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await logout();
                  setCurrentUser(null);
                }}
                className="ml-1 p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
                title="Lock terminal / Switch user"
                aria-label="Lock terminal"
              >
                <Lock size={14} />
              </button>
            </div>
          </div>
        </header>

        {/* Page Body */}
        <div className="content flex-1 p-6 sm:p-8 max-w-7xl w-full mx-auto space-y-4">
          {licenceStatus && (licenceStatus.read_only || licenceStatus.warning || licenceStatus.status === "TRIAL") && (
            <div
              className={`rounded-xl border px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 ${
                licenceStatus.read_only
                  ? "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-semibold"
                  : licenceStatus.warning
                  ? "bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300"
                  : "bg-indigo-50 dark:bg-indigo-950/30 border-indigo-200 dark:border-indigo-800/60 text-indigo-700 dark:text-indigo-300"
              }`}
            >
              <span>
                {licenceStatus.read_only
                  ? `Read-Only Mode (${licenceStatus.status}): ${licenceStatus.detail}`
                  : licenceStatus.warning ?? licenceStatus.detail}
              </span>
              <span className="font-mono text-[10px] opacity-80">
                Nurix Solution · {licenceStatus.edition ?? "STES"} ({licenceStatus.device_id})
              </span>
            </div>
          )}
          <div key={page} className="animate-in fade-in duration-150">
            {body}
          </div>
        </div>
      </main>

      {/* ── Mobile Navigation Bar ── */}
      <nav className="mobile-nav" aria-label="Mobile navigation">
        {visibleNavItems.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            className={page === id ? "active" : ""}
            onClick={() => setPage(id)}
          >
            <Icon size={18} />
            <span>{label.replace("Overview", "Home")}</span>
          </button>
        ))}
      </nav>

      {/* ── Command Palette Overlay (Ctrl+K) ── */}
      {commandOpen && (
        <div className="command-overlay" onMouseDown={() => setCommandOpen(false)}>
          <section
            className="command-palette"
            role="dialog"
            aria-modal="true"
            aria-label="Command palette"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div>
              <Search size={18} />
              <input
                autoFocus
                value={commandQuery}
                onChange={(e) => {
                  setCommandQuery(e.target.value);
                  setCommandIndex(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    setCommandOpen(false);
                  } else if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setCommandIndex((i) => Math.min(i + 1, Math.max(filteredNav.length - 1, 0)));
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setCommandIndex((i) => Math.max(i - 1, 0));
                  } else if (e.key === "Enter" && filteredNav[commandIndex]) {
                    setPage(filteredNav[commandIndex].id);
                    setCommandOpen(false);
                  }
                }}
                placeholder="Search pages or shortcuts (e.g. POS, Products, Reports)..."
              />
              <button
                type="button"
                onClick={() => setCommandOpen(false)}
                aria-label="Close command palette"
              >
                <X size={18} />
              </button>
            </div>
            {filteredNav.map(({ id, label, icon: Icon }, idx) => (
              <button
                key={id}
                type="button"
                style={
                  idx === commandIndex
                    ? { background: "rgba(2, 132, 199, 0.12)", color: "#0284c7" }
                    : undefined
                }
                onClick={() => {
                  setPage(id);
                  setCommandOpen(false);
                }}
              >
                <Icon size={18} />
                Go to {label}
              </button>
            ))}
            <p>
              <Command size={13} />
              Use ↑ ↓ to navigate · Enter to select · Esc to close
            </p>
          </section>
        </div>
      )}
    </div>
  );
}

function AuthGate() {
  const { currentUser, setCurrentUser } = useAppStore();
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    const token = typeof localStorage !== "undefined" ? localStorage.getItem("stes-user-token") : null;
    if (!token) {
      setChecking(false);
      return;
    }
    getMe()
      .then((user) => setCurrentUser(user))
      .catch(() => {
        if (typeof localStorage !== "undefined") localStorage.removeItem("stes-user-token");
        setCurrentUser(null);
      })
      .finally(() => setChecking(false));
  }, [setCurrentUser]);

  if (checking) return <LoadingState label="Verifying operator session…" />;
  if (!currentUser) return <LoginScreen onAuthenticated={(u) => setCurrentUser(u)} />;
  return <App />;
}

function DeploymentGate() {
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);

  const check = () => {
    setError(null);
    let attempts = 0;
    const tryLoad = () => {
      getDeployment()
        .then((value) => setConfigured(value.configured))
        .catch((reason: Error) => {
          attempts++;
          if (attempts < 6) {
            setTimeout(tryLoad, 1000);
          } else {
            setError(
              reason.message === "Failed to fetch"
                ? "The local STES service is starting or unreachable. Please verify the background service is running."
                : reason.message,
            );
          }
        });
    };
    tryLoad();
  };

  useEffect(() => {
    check();
  }, []);

  if (error) return <ErrorState message={error} retry={check} />;
  if (configured === null) return <LoadingState label="Connecting to local STES service…" />;
  return (
    <ActivationGate>
      {configured ? <AuthGate /> : <DeploymentWizard done={() => setConfigured(true)} />}
    </ActivationGate>
  );
}

createRoot(document.getElementById("root")!).render(<DeploymentGate />);
