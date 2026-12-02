import { useEffect, useState } from "react";
import {
  Activity,
  CheckCircle2,
  KeyRound,
  Plus,
  Shield,
  ShieldAlert,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  X,
} from "lucide-react";
import {
  ActivityLog,
  createUser,
  getActivityLogs,
  getUsers,
  setUserStatus,
  updateUser,
  User,
  UserRole,
} from "../../api";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input } from "../ui";
import { EmptyState, LoadingState } from "../../ui";

const ROLE_BADGES: Record<UserRole, "info" | "success" | "warning" | "neutral" | "danger"> = {
  OWNER: "info",
  MANAGER: "info",
  CASHIER: "success",
  STOREKEEPER: "warning",
  PURCHASING_OFFICER: "info",
  ACCOUNTANT: "neutral",
  AUDITOR: "neutral",
};

const ROLES: { role: UserRole; title: string; desc: string }[] = [
  { role: "OWNER", title: "Business Owner / Superadmin", desc: "Full privileges across all modules" },
  { role: "MANAGER", title: "Store Manager", desc: "Operations, staff management, reports & approvals" },
  { role: "CASHIER", title: "Cashier / Salesperson", desc: "POS checkout, receipts & sales lookup" },
  { role: "STOREKEEPER", title: "Inventory / Storekeeper", desc: "Stock receipts, transfers & adjustments" },
  { role: "PURCHASING_OFFICER", title: "Purchasing Officer", desc: "Goods received notes & supplier management" },
  { role: "ACCOUNTANT", title: "Accountant / Finance", desc: "Cashbook, customer ledgers & supplier debt" },
  { role: "AUDITOR", title: "Auditor / Viewer", desc: "Read-only access to business intelligence" },
];

export function UsersSettingsSection() {
  const [users, setUsers] = useState<User[]>([]);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"users" | "audit">("users");
  const [error, setError] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);

  // New user form state
  const [newUsername, setNewUsername] = useState("");
  const [newFullName, setNewFullName] = useState("");
  const [newRole, setNewRole] = useState<UserRole>("CASHIER");
  const [newPassword, setNewPassword] = useState("");
  const [newPin, setNewPin] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  // Edit user state
  const [editRole, setEditRole] = useState<UserRole>("CASHIER");
  const [editPassword, setEditPassword] = useState("");
  const [editPin, setEditPin] = useState("");

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [uList, lList] = await Promise.all([
        getUsers().catch(() => []),
        getActivityLogs(30).catch(() => []),
      ]);
      setUsers(uList);
      setLogs(lList);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    try {
      await createUser({
        username: newUsername,
        full_name: newFullName,
        role: newRole,
        password: newPassword,
        pin: newPin || undefined,
      });
      setShowAddModal(false);
      setNewUsername("");
      setNewFullName("");
      setNewPassword("");
      setNewPin("");
      await loadData();
    } catch (err) {
      setFormError((err as Error).message);
    }
  };

  const handleToggleStatus = async (user: User) => {
    try {
      await setUserStatus(user.id, !user.is_active);
      await loadData();
    } catch (err) {
      alert((err as Error).message);
    }
  };

  const handleUpdateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    try {
      await updateUser(editingUser.id, {
        role: editRole,
        password: editPassword || undefined,
        pin: editPin || undefined,
      });
      setEditingUser(null);
      setEditPassword("");
      setEditPin("");
      await loadData();
    } catch (err) {
      alert((err as Error).message);
    }
  };

  if (loading) return <LoadingState label="Loading staff accounts & access control…" />;

  return (
    <div className="space-y-6">
      {/* Header controls & tabs */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 m-0">
            Staff & User Management
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Configure employee identities, role-based access control, and review audit trail.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 text-xs font-semibold">
            <button
              onClick={() => setTab("users")}
              className={`px-3 py-1.5 rounded-md transition-colors ${
                tab === "users"
                  ? "bg-white dark:bg-slate-700 text-brand-600 dark:text-brand-300 shadow-xs"
                  : "text-slate-600 dark:text-slate-400"
              }`}
            >
              Staff ({users.length})
            </button>
            <button
              onClick={() => setTab("audit")}
              className={`px-3 py-1.5 rounded-md transition-colors ${
                tab === "audit"
                  ? "bg-white dark:bg-slate-700 text-brand-600 dark:text-brand-300 shadow-xs"
                  : "text-slate-600 dark:text-slate-400"
              }`}
            >
              Activity Audit
            </button>
          </div>
          {tab === "users" && (
            <Button
              variant="primary"
              size="sm"
              onClick={() => setShowAddModal(true)}
              leftIcon={<UserPlus size={14} />}
            >
              Add Staff Member
            </Button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-lg text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
          <ShieldAlert size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* Users Tab */}
      {tab === "users" && (
        <Card>
          <CardHeader>
            <CardTitle>Registered Employees</CardTitle>
            <CardDescription>
              Each account requires distinct credentials. Technical server administrators do not receive financial privileges automatically.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {users.length === 0 ? (
              <EmptyState
                icon={<Users size={32} />}
                title="No staff accounts registered"
                detail="Create staff accounts to assign role-based permissions."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-bold">
                      <th className="py-2.5 px-3">Employee Name</th>
                      <th className="py-2.5 px-3">Username</th>
                      <th className="py-2.5 px-3">Role</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3">Last Active</th>
                      <th className="py-2.5 px-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {users.map((u) => (
                      <tr key={u.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-3 font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                          <div className="w-7 h-7 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center font-bold text-slate-600 dark:text-slate-300 text-[10px]">
                            {u.full_name.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <div>{u.full_name}</div>
                            {u.is_owner && (
                              <span className="text-[10px] text-amber-600 dark:text-amber-400 font-bold">
                                Super Administrator
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono text-slate-600 dark:text-slate-400">
                          @{u.username}
                        </td>
                        <td className="py-3 px-3">
                          <Badge variant={ROLE_BADGES[u.role] || "neutral"} size="sm">
                            {u.role}
                          </Badge>
                        </td>
                        <td className="py-3 px-3">
                          <Badge variant={u.is_active ? "success" : "danger"} size="sm" dot>
                            {u.is_active ? "Active" : "Suspended"}
                          </Badge>
                        </td>
                        <td className="py-3 px-3 text-slate-500">
                          {u.last_login_at
                            ? new Date(u.last_login_at).toLocaleString("en-NG", {
                                dateStyle: "short",
                                timeStyle: "short",
                              })
                            : "Never"}
                        </td>
                        <td className="py-3 px-3 text-right space-x-2">
                          <button
                            onClick={() => {
                              setEditingUser(u);
                              setEditRole(u.role);
                            }}
                            className="text-xs text-sky-600 dark:text-sky-400 hover:underline font-semibold"
                          >
                            Edit
                          </button>
                          {!u.is_owner && (
                            <button
                              onClick={() => handleToggleStatus(u)}
                              className={`text-xs font-semibold hover:underline ${
                                u.is_active
                                  ? "text-rose-600 dark:text-rose-400"
                                  : "text-emerald-600 dark:text-emerald-400"
                              }`}
                            >
                              {u.is_active ? "Suspend" : "Activate"}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Activity Audit Tab */}
      {tab === "audit" && (
        <Card>
          <CardHeader>
            <CardTitle>Security & Activity Audit Log</CardTitle>
            <CardDescription>
              Chronological ledger of security and transactional events across all workstations and staff accounts.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {logs.length === 0 ? (
              <EmptyState
                icon={<Activity size={32} />}
                title="No activity records yet"
                detail="Employee logins and sensitive transactions will be recorded here automatically."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-bold">
                      <th className="py-2 px-3">Timestamp</th>
                      <th className="py-2 px-3">Action</th>
                      <th className="py-2 px-3">Resource</th>
                      <th className="py-2 px-3">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {logs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap">
                          {new Date(log.created_at).toLocaleString("en-NG", {
                            dateStyle: "short",
                            timeStyle: "medium",
                          })}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-slate-800 dark:text-slate-200">
                          <span className="font-mono bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-[11px]">
                            {log.action}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-slate-500">
                          {log.resource_type ? `${log.resource_type} #${log.resource_id ?? ""}` : "—"}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">
                          {log.details || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Add Staff Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-xl shadow-floating border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 m-0">
                Register New Staff Member
              </h3>
              <button
                onClick={() => setShowAddModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X size={18} />
              </button>
            </div>

            {formError && (
              <div className="p-2.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded text-xs text-rose-700 dark:text-rose-300">
                {formError}
              </div>
            )}

            <form onSubmit={handleCreate} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Full Name
                </label>
                <Input
                  value={newFullName}
                  onChange={(e) => setNewFullName(e.target.value)}
                  placeholder="e.g. Amina Garba"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Username (login ID)
                </label>
                <Input
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  placeholder="e.g. amina"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Role & Permissions
                </label>
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as UserRole)}
                  className="w-full text-xs p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-medium"
                >
                  {ROLES.map(({ role, title, desc }) => (
                    <option key={role} value={role}>
                      {title} — {desc}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Password (min 6 characters)
                </label>
                <Input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Quick POS PIN (optional 4 digits)
                </label>
                <Input
                  type="password"
                  maxLength={6}
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value)}
                  placeholder="e.g. 1234"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <Button type="button" variant="outline" size="sm" onClick={() => setShowAddModal(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm">
                  Register Staff
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Staff Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-xl shadow-floating border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 m-0">
                Edit Staff: {editingUser.full_name}
              </h3>
              <button
                onClick={() => setEditingUser(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleUpdateUser} className="space-y-3">
              {!editingUser.is_owner && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Role & Permissions
                  </label>
                  <select
                    value={editRole}
                    onChange={(e) => setEditRole(e.target.value as UserRole)}
                    className="w-full text-xs p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-medium"
                  >
                    {ROLES.map(({ role, title }) => (
                      <option key={role} value={role}>
                        {title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Reset Password (leave blank to keep unchanged)
                </label>
                <Input
                  type="password"
                  value={editPassword}
                  onChange={(e) => setEditPassword(e.target.value)}
                  placeholder="New password (optional)"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Reset POS PIN (leave blank to keep unchanged)
                </label>
                <Input
                  type="password"
                  maxLength={6}
                  value={editPin}
                  onChange={(e) => setEditPin(e.target.value)}
                  placeholder="New 4-digit PIN (optional)"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <Button type="button" variant="outline" size="sm" onClick={() => setEditingUser(null)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm">
                  Save Changes
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
