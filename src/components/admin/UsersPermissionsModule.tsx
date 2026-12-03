import { useEffect, useState, type FormEvent } from 'react';
import { Plus, Shield, Trash2, UserCheck, UserX, X } from 'lucide-react';
import type { AdminRole, AdminUser } from '../../types/marassi';
import { ConfirmModal, formatDateShort, type AuthFetchFn } from './AdminUi';

interface UsersPermissionsModuleProps {
  authFetch: AuthFetchFn;
  currentUserId?: number;
}

const ROLES: AdminRole[] = [
  'Super Admin',
  'Administrator',
  'Sales Manager',
  'Sales Employee',
];

const ROLE_SUMMARIES: Array<{ role: AdminRole; scope: string }> = [
  {
    role: 'Super Admin',
    scope:
      'Full unrestricted access including Settings, Users & Permissions, Media, Content, Products, Projects, and Quote Requests.',
  },
  {
    role: 'Administrator',
    scope:
      'Manage Products, Projects, Website Content, Media Library, Quote Requests, Customers, and Analytics. Cannot alter Users or Settings.',
  },
  {
    role: 'Sales Manager',
    scope:
      'Manage all Quote Requests, assign inquiries to Sales Employees, manage Customers, and view Analytics & Catalog.',
  },
  {
    role: 'Sales Employee',
    scope:
      'View and update Quote Requests assigned to them, view associated Customers, and view catalog overview.',
  },
];

export function UsersPermissionsModule({
  authFetch,
  currentUserId,
}: UsersPermissionsModuleProps) {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [addOpen, setAddOpen] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState<AdminRole>('Sales Employee');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<AdminUser | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadUsers = async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/admin/users');
      if (res.ok) {
        setUsers(await res.json());
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers().catch(() => {});
  }, []);

  const handleInvite = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSaving(true);
    try {
      const res = await authFetch('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          email: newEmail.trim(),
          displayName: newName.trim(),
          role: newRole,
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        throw new Error(body.error || 'Failed to invite user.');
      }
      setAddOpen(false);
      setNewEmail('');
      setNewName('');
      await loadUsers();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to invite user.');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateUser = async (
    id: number,
    updates: { role?: string; isActive?: boolean }
  ) => {
    setErrorMsg('');
    const res = await authFetch(`/api/admin/users/${id}`, {
      method: 'PUT',
      body: JSON.stringify(updates),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setErrorMsg(body.error || 'Failed to update user.');
      return;
    }
    await loadUsers();
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await authFetch(`/api/admin/users/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setErrorMsg(body.error || 'Failed to delete user.');
      }
      setDeleteTarget(null);
      await loadUsers();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Users & Permissions</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Role-based access control enforced on both dashboard navigation and backend API routes.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setErrorMsg('');
            setAddOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#0F2942] hover:bg-[#163A5C] text-white rounded-md cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5 text-[#C59B27]" />
          <span>Add / Invite User</span>
        </button>
      </div>

      {errorMsg && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-xs text-rose-700 rounded-md">
          {errorMsg}
        </div>
      )}

      {/* Users Table */}
      <div className="bg-white border border-slate-200 rounded-lg shadow-2xs overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-xs text-slate-500">
            Loading team accounts...
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">User</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Account Status</th>
                  <th className="py-3 px-4">Added</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {users.map((u) => {
                  const isSelf = u.id === currentUserId;
                  return (
                    <tr key={u.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">
                          {u.displayName || u.email.split('@')[0]}{' '}
                          {isSelf && (
                            <span className="text-[10px] font-medium text-[#C59B27]">
                              (You)
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500">{u.email}</div>
                      </td>
                      <td className="py-3 px-4">
                        <select
                          disabled={isSelf}
                          value={u.role}
                          onChange={(e) =>
                            handleUpdateUser(u.id, { role: e.target.value })
                          }
                          className="border border-slate-300 rounded-md px-2.5 py-1.5 text-xs bg-white disabled:bg-slate-50 outline-none focus:border-[#0F2942]"
                        >
                          {ROLES.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          disabled={isSelf}
                          onClick={() =>
                            handleUpdateUser(u.id, { isActive: !u.isActive })
                          }
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium border cursor-pointer disabled:cursor-not-allowed ${
                            u.isActive
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}
                        >
                          {u.isActive ? (
                            <>
                              <UserCheck className="w-3 h-3" />
                              <span>Active</span>
                            </>
                          ) : (
                            <>
                              <UserX className="w-3 h-3" />
                              <span>Deactivated</span>
                            </>
                          )}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-slate-500 tabular-nums">
                        {formatDateShort(u.createdAt)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {!isSelf && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(u)}
                            className="p-1.5 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                            title="Remove user"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Role Permissions Matrix */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-2xs space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#0F2942]">
          <Shield className="w-4 h-4 text-[#C59B27]" />
          <span>Role Permissions Summary</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {ROLE_SUMMARIES.map((item) => (
            <div
              key={item.role}
              className="p-3.5 bg-slate-50 border border-slate-200 rounded-md space-y-1"
            >
              <div className="text-xs font-bold text-slate-900">{item.role}</div>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                {item.scope}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Add User Modal */}
      {addOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleInvite}
            className="w-full max-w-md bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0F2942]">
                Add / Pre-Authorize User
              </h3>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3.5 text-xs">
              <div className="space-y-1">
                <label className="block font-medium text-slate-700">
                  Corporate Email *
                </label>
                <input
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="sales@marassibrick.com"
                  className="w-full border border-slate-300 rounded-md px-3 py-2 outline-none focus:border-[#0F2942]"
                />
              </div>
              <div className="space-y-1">
                <label className="block font-medium text-slate-700">Full Name</label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Ahmed Hassan"
                  className="w-full border border-slate-300 rounded-md px-3 py-2 outline-none focus:border-[#0F2942]"
                />
              </div>
              <div className="space-y-1">
                <label className="block font-medium text-slate-700">Assign Role</label>
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as AdminRole)}
                  className="w-full border border-slate-300 rounded-md px-3 py-2 bg-white outline-none focus:border-[#0F2942]"
                >
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <p className="text-[11px] text-slate-500">
                When this user signs in via Google or Firebase Auth with this email, their role will be linked automatically.
              </p>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="px-3.5 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-md cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-3.5 py-1.5 text-xs font-medium bg-[#0F2942] text-white rounded-md cursor-pointer"
              >
                {saving ? 'Adding...' : 'Add User'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Remove User"
        message={`Are you sure you want to remove "${deleteTarget?.email}" from the admin team?`}
        confirmLabel="Remove User"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
