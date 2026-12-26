import React, { useEffect, useState } from 'react';
import {
  UserCheck,
  Search,
  RefreshCw,
  Ban,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import { operationsService } from '../services/operationsService';
import { User } from '../types';
import { useAuth } from '../context/AuthContext';
import Button from '../components/common/Button';
import Badge from '../components/common/Badge';

const ROLE_TABS = ['ALL', 'PASSENGER', 'DRIVER', 'ADMIN'] as const;

export const UsersPage: React.FC = () => {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [total, setTotal] = useState(0);
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const fetchUsers = async () => {
    setIsLoading(true);
    try {
      const res = await operationsService.listUsers({
        role: roleFilter,
        search: search.trim() || undefined,
        page,
        limit: 20,
      });
      setUsers(res.users);
      setTotal(res.total);
      setTotalPages(res.totalPages);
    } catch (err) {
      console.error('Failed to fetch users:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, [roleFilter, page]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    fetchUsers();
  };

  const handleToggleStatus = async (target: User) => {
    const nextActive = target.isActive === false;
    const actionLabel = nextActive ? 'reactivate' : 'suspend';
    if (!window.confirm(`Are you sure you want to ${actionLabel} ${target.name}?`)) return;

    setTogglingId(target.id);
    try {
      const updated = await operationsService.updateUserStatus(target.id, nextActive);
      setUsers((prev) =>
        prev.map((u) => (u.id === target.id ? { ...u, isActive: updated.isActive } : u))
      );
    } catch (err: any) {
      alert(err?.response?.data?.error || 'Could not update user status');
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-warmbrown-500/15">
        <div>
          <h1 className="font-serif text-3xl font-bold text-forest-900 tracking-tight flex items-center gap-2.5">
            <UserCheck className="w-7 h-7 text-olive-600" />
            <span>Users & Accounts</span>
          </h1>
          <p className="text-xs text-warmbrown-500 mt-1">
            Inspect registered passengers, drivers, and admins, and suspend or reactivate accounts.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={fetchUsers}
          isLoading={isLoading}
          icon={<RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />}
        >
          Refresh
        </Button>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {ROLE_TABS.map((tab) => (
            <button
              key={tab}
              onClick={() => {
                setRoleFilter(tab);
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                roleFilter === tab
                  ? 'bg-forest-900 text-cream-50'
                  : 'bg-white border border-warmbrown-500/20 text-forest-900 hover:bg-cream-100'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-warmbrown-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, phone..."
              className="pl-8 pr-3 py-1.5 rounded-xl bg-white border border-warmbrown-500/25 text-xs text-forest-900 focus:outline-none focus:border-forest-900 w-60"
            />
          </div>
          <Button type="submit" size="sm" variant="primary">
            Search
          </Button>
        </form>
      </div>

      {/* Users Table */}
      <div className="bg-white rounded-3xl border border-warmbrown-500/15 shadow-sm overflow-hidden">
        {isLoading ? (
          <div className="p-12 flex items-center justify-center gap-2 text-xs text-warmbrown-500">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading users...</span>
          </div>
        ) : users.length === 0 ? (
          <div className="p-12 text-center text-xs text-warmbrown-500">
            No users found matching the current filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-cream-100/70 border-b border-warmbrown-500/15 text-[11px] uppercase tracking-wider text-warmbrown-500">
                <tr>
                  <th className="px-4 py-3 font-bold">User</th>
                  <th className="px-4 py-3 font-bold">Contact</th>
                  <th className="px-4 py-3 font-bold">Role</th>
                  <th className="px-4 py-3 font-bold">Verification</th>
                  <th className="px-4 py-3 font-bold">Status</th>
                  <th className="px-4 py-3 font-bold text-right">Moderation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-warmbrown-500/10">
                {users.map((u) => {
                  const isSelf = currentUser?.id === u.id;
                  const active = u.isActive !== false;
                  return (
                    <tr key={u.id} className="hover:bg-cream-50/70">
                      <td className="px-4 py-3.5">
                        <div className="font-semibold text-forest-900">{u.name}</div>
                        {u.username && (
                          <div className="text-[11px] text-warmbrown-500 font-mono">@{u.username}</div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 space-y-0.5">
                        {u.email && <div className="text-forest-900">{u.email}</div>}
                        {u.phoneNumber && (
                          <div className="text-[11px] text-warmbrown-500 font-mono">{u.phoneNumber}</div>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge
                          variant={u.role === 'ADMIN' ? 'forest' : u.role === 'DRIVER' ? 'olive' : 'cream'}
                          size="sm"
                        >
                          {u.role}
                        </Badge>
                      </td>
                      <td className="px-4 py-3.5 space-x-1">
                        {u.isEmailVerified && (
                          <Badge variant="sage" size="sm">Email</Badge>
                        )}
                        {u.isPhoneVerified && (
                          <Badge variant="sage" size="sm">Phone</Badge>
                        )}
                        {!u.isEmailVerified && !u.isPhoneVerified && (
                          <span className="text-warmbrown-500/60">Pending</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge variant={active ? 'olive' : 'cherry'} size="sm" dot>
                          {active ? 'Active' : 'Suspended'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        {!isSelf && (
                          <button
                            type="button"
                            disabled={togglingId === u.id}
                            onClick={() => handleToggleStatus(u)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl font-bold transition-colors disabled:opacity-50 ${
                              active
                                ? 'bg-cherry-500/10 hover:bg-cherry-500/20 text-cherry-700'
                                : 'bg-olive-600/15 hover:bg-olive-600/25 text-olive-700'
                            }`}
                          >
                            {active ? (
                              <>
                                <Ban className="w-3.5 h-3.5" />
                                <span>Suspend</span>
                              </>
                            ) : (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Activate</span>
                              </>
                            )}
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

        <div className="px-4 py-3 border-t border-warmbrown-500/10 flex items-center justify-between text-xs text-warmbrown-500">
          <span>
            Total: <strong className="text-forest-900">{total}</strong> accounts
          </span>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Prev
            </Button>
            <span>
              Page {page} of {totalPages}
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default UsersPage;
