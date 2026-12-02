import { useState } from "react";
import { Delete, KeyRound, Lock, ShieldCheck, Store, User as UserIcon } from "lucide-react";
import { login, quickLogin, User } from "../../api";
import { useAppStore } from "../../store";
import { Button, Input } from "../ui";

export function LoginScreen({ onAuthenticated }: { onAuthenticated: (user: User) => void }) {
  const { businessProfile } = useAppStore();
  const [mode, setMode] = useState<"pin" | "password">("pin");

  // PIN state
  const [pin, setPin] = useState("");
  // Password state
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handlePinDigit = async (digit: string) => {
    if (loading || pin.length >= 6) return;
    const next = pin + digit;
    setPin(next);
    setError(null);
    if (next.length === 4) {
      await submitPin(next);
    }
  };

  const submitPin = async (pinValue: string) => {
    if (!pinValue) return;
    setLoading(true);
    setError(null);
    try {
      const res = await quickLogin(pinValue, "Desktop Terminal");
      onAuthenticated(res.user);
    } catch (err) {
      setError((err as Error).message || "Invalid PIN");
      setPin("");
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) return;
    setLoading(true);
    setError(null);
    try {
      const res = await login(username.trim(), password, "Desktop Terminal");
      onAuthenticated(res.user);
    } catch (err) {
      setError((err as Error).message || "Invalid username or password");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4 text-slate-100 select-none">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
        {/* Header Branding */}
        <div className="p-6 pb-5 bg-gradient-to-b from-slate-800/70 to-slate-900 border-b border-slate-800 text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-brand-600 to-teal-500 mx-auto flex items-center justify-center shadow-lg">
            <Store size={24} className="text-white" />
          </div>
          <div>
            <h1 className="text-lg font-black tracking-tight text-white m-0 uppercase">
              {businessProfile.shopName || "STES 2.0 Workspace"}
            </h1>
            <p className="text-xs text-slate-400 mt-0.5 m-0 flex items-center justify-center gap-1.5">
              <Lock size={11} className="text-emerald-400" />
              Operator Authentication Required
            </p>
          </div>

          {/* Mode Toggle */}
          <div className="pt-2 flex justify-center">
            <div className="inline-flex p-1 rounded-xl bg-slate-950 border border-slate-800 text-xs font-bold">
              <button
                type="button"
                onClick={() => {
                  setMode("pin");
                  setError(null);
                }}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg transition-all cursor-pointer ${
                  mode === "pin"
                    ? "bg-brand-600 text-white shadow-sm"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <KeyRound size={13} /> Quick PIN
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("password");
                  setError(null);
                }}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg transition-all cursor-pointer ${
                  mode === "password"
                    ? "bg-brand-600 text-white shadow-sm"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <UserIcon size={13} /> Username &amp; Password
              </button>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          {error && (
            <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-800/80 text-rose-200 text-xs font-semibold text-center">
              {error}
            </div>
          )}

          {mode === "pin" ? (
            <div className="space-y-4">
              {/* PIN Dots Display */}
              <div className="flex justify-center gap-3 py-2">
                {[0, 1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className={`w-4 h-4 rounded-full border-2 transition-all ${
                      pin.length > idx
                        ? "bg-brand-500 border-brand-400 scale-110 shadow-sm shadow-brand-500/50"
                        : "bg-slate-950 border-slate-700"
                    }`}
                  />
                ))}
              </div>

              {/* Numeric Keypad */}
              <div className="grid grid-cols-3 gap-2.5 max-w-[260px] mx-auto">
                {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
                  <button
                    key={d}
                    type="button"
                    disabled={loading}
                    onClick={() => handlePinDigit(d)}
                    className="h-12 rounded-xl bg-slate-800/80 hover:bg-slate-700 active:scale-95 border border-slate-700/70 text-lg font-extrabold text-white transition-all cursor-pointer"
                  >
                    {d}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    setPin("");
                    setError(null);
                  }}
                  className="h-12 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs font-bold text-slate-400 hover:text-white transition-all cursor-pointer"
                >
                  Clear
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => handlePinDigit("0")}
                  className="h-12 rounded-xl bg-slate-800/80 hover:bg-slate-700 active:scale-95 border border-slate-700/70 text-lg font-extrabold text-white transition-all cursor-pointer"
                >
                  0
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => setPin((p) => p.slice(0, -1))}
                  className="h-12 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-white flex items-center justify-center transition-all cursor-pointer"
                  aria-label="Backspace"
                >
                  <Delete size={18} />
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handlePasswordSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  Employee Username
                </label>
                <Input
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="e.g. owner"
                  autoFocus
                  required
                  className="bg-slate-950 border-slate-700 text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  Password
                </label>
                <Input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  className="bg-slate-950 border-slate-700 text-white"
                />
              </div>
              <Button
                type="submit"
                variant="primary"
                size="lg"
                disabled={loading}
                className="w-full font-bold"
              >
                {loading ? "Signing in…" : "Sign In to Workspace"}
              </Button>
            </form>
          )}

          <div className="pt-3 border-t border-slate-800/80 text-center text-[11px] text-slate-500 flex items-center justify-center gap-1.5">
            <ShieldCheck size={13} className="text-slate-400" />
            <span>Initial Owner: <code className="text-slate-300">owner</code> / <code className="text-slate-300">owner123</code> · PIN <code className="text-slate-300">1234</code></span>
          </div>
        </div>
      </div>
    </div>
  );
}
