import React, { useEffect, useState } from 'react';
import { Check, ShieldCheck, X } from 'lucide-react';
import { apiFetch, formatMoney } from '../lib/api.ts';
import type { Product, User } from '../types.ts';

interface AdminData {
  totals: {
    users: number;
    buyers: number;
    sellers: number;
    products: number;
    pendingApprovals: number;
    publishedProducts: number;
    rejectedProducts: number;
    orders: number;
    grossSales: number;
    platformRevenue: number;
    sellerEarnings: number;
    pendingPayoutsAmount: number;
  };
  products: Product[];
  users: Array<{ id: string; email: string; full_name: string; status: string; roles: string[]; created_at: string }>;
  orders: Array<{ id: string; order_number: string; buyer_name: string; total_amount: number; payment_status: string; created_at: string }>;
  payouts: Array<{ id: string; seller_name: string; seller_email: string; amount: number; account_details: string; status: string; requested_at: string }>;
  coupons: Array<{ id: string; code: string; type: string; value: number; min_order_amount: number; used_count: number }>;
  categories: Array<{ id: string; name: string; slug: string }>;
  auditLogs: Array<{ id: string; actor_name: string | null; action: string; entity_type: string; details: string | null; created_at: string }>;
  settings: {
    globalCommissionPercent: number;
    minPayoutAmount: number;
    maxDownloadLimit: number;
    payoutSchedule: string;
    currencySymbol: string;
  };
}

interface Props {
  user: User | null;
  onRequireAuth: () => void;
}

export const AdminDashboard: React.FC<Props> = ({ user, onRequireAuth }) => {
  const [tab, setTab] = useState<'overview' | 'moderation' | 'users' | 'finance' | 'platform' | 'audit'>('moderation');
  const [data, setData] = useState<AdminData | null>(null);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [rejectReason, setRejectReason] = useState<Record<string, string>>({});

  const [commissionForm, setCommissionForm] = useState({ globalCommissionPercent: 10, minPayoutAmount: 500, maxDownloadLimit: 10 });
  const [newCategory, setNewCategory] = useState('');
  const [newCoupon, setNewCoupon] = useState({ code: '', type: 'percent', value: '15', minOrderAmount: '500' });

  const isAdmin = Boolean(user?.roles.includes('admin'));

  const loadData = async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      const res = await apiFetch<AdminData>('/api/admin/dashboard');
      setData(res);
      setCommissionForm({
        globalCommissionPercent: res.settings.globalCommissionPercent,
        minPayoutAmount: res.settings.minPayoutAmount,
        maxDownloadLimit: res.settings.maxDownloadLimit,
      });
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to load admin console.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [isAdmin]);

  if (!user || !isAdmin) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <ShieldCheck className="mx-auto h-10 w-10 text-slate-400" />
        <h1 className="mt-3 font-display text-2xl font-bold text-[#0F2A44] dark:text-white">Admin Control Panel</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Administrator credentials are required to moderate listings, configure commissions, and process payouts.
        </p>
        <button type="button" onClick={onRequireAuth} className="mt-6 rounded-lg bg-[#0F2A44] dark:bg-sky-600 px-6 py-2.5 text-sm font-medium text-white">
          Sign In as Admin
        </button>
      </div>
    );
  }

  const currency = data?.settings.currencySymbol || 'Rs';

  const moderate = async (productId: string, action: 'approve' | 'reject' | 'suspend') => {
    setFeedback('');
    try {
      await apiFetch(`/api/admin/products/${productId}/moderate`, {
        method: 'POST',
        body: JSON.stringify({ action, reason: rejectReason[productId] || '' }),
      });
      setFeedback(`Product ${action}d.`);
      void loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Moderation failed.');
    }
  };

  const toggleUserStatus = async (userId: string, status: 'active' | 'suspended') => {
    try {
      await apiFetch(`/api/admin/users/${userId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setFeedback(`User status updated to ${status}.`);
      void loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to update user.');
    }
  };

  const processPayout = async (id: string, action: 'approve' | 'reject') => {
    try {
      await apiFetch(`/api/admin/payouts/${id}/process`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      setFeedback(`Payout ${action === 'approve' ? 'approved' : 'rejected and refunded'}.`);
      void loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Payout action failed.');
    }
  };

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin/settings', { method: 'PUT', body: JSON.stringify(commissionForm) });
    setFeedback('Platform commission and download settings updated.');
    void loadData();
  };

  const addCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategory.trim()) return;
    await apiFetch('/api/admin/categories', { method: 'POST', body: JSON.stringify({ name: newCategory }) });
    setNewCategory('');
    setFeedback('Category added.');
    void loadData();
  };

  const addCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin/coupons', { method: 'POST', body: JSON.stringify(newCoupon) });
    setNewCoupon({ code: '', type: 'percent', value: '15', minOrderAmount: '500' });
    setFeedback('Coupon created.');
    void loadData();
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-6">
        <h1 className="font-display text-3xl font-bold text-[#0F2A44] dark:text-white">Admin Control Panel</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Moderate submitted study materials, manage users, configure commissions, and approve seller payouts.
        </p>
      </div>

      {/* Tabs */}
      <div className="mt-6 flex flex-wrap gap-1 rounded-lg bg-slate-100 dark:bg-slate-900 p-1 w-fit">
        {[
          { id: 'overview', label: 'Overview' },
          { id: 'moderation', label: `Moderation (${data?.totals.pendingApprovals || 0})` },
          { id: 'users', label: `Users (${data?.totals.users || 0})` },
          { id: 'finance', label: 'Finance & Payouts' },
          { id: 'platform', label: 'Categories & Coupons' },
          { id: 'audit', label: 'Audit Logs' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === t.id
                ? 'bg-white dark:bg-slate-800 text-[#0F2A44] dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {feedback && (
        <p className="mt-4 rounded-lg border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/30 px-4 py-2.5 text-xs font-medium text-[#0F2A44] dark:text-sky-300">
          {feedback}
        </p>
      )}

      {loading && !data ? (
        <div className="mt-8 h-48 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
      ) : data ? (
        <div className="mt-6">
          {tab === 'overview' && (
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              {[
                { label: 'Total Users', value: String(data.totals.users) },
                { label: 'Sellers', value: String(data.totals.sellers) },
                { label: 'Published Products', value: String(data.totals.publishedProducts) },
                { label: 'Pending Approvals', value: String(data.totals.pendingApprovals) },
                { label: 'Completed Orders', value: String(data.totals.orders) },
                { label: 'Gross Sales', value: formatMoney(data.totals.grossSales, currency) },
                { label: 'Platform Revenue', value: formatMoney(data.totals.platformRevenue, currency) },
                { label: 'Pending Payouts', value: formatMoney(data.totals.pendingPayoutsAmount, currency) },
              ].map((kpi) => (
                <div key={kpi.label} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                  <p className="text-xs text-slate-500 dark:text-slate-400">{kpi.label}</p>
                  <p className="mt-1 font-mono text-xl font-bold text-[#0F2A44] dark:text-white tabular-nums">{kpi.value}</p>
                </div>
              ))}
            </div>
          )}

          {tab === 'moderation' && (
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-medium">Study Material</th>
                    <th className="px-4 py-3 font-medium">Seller</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Rejection Note</th>
                    <th className="px-4 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.products.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-slate-900 dark:text-white">{p.title}</p>
                        <p className="text-slate-500">{p.fileFormat} · {formatMoney(p.effectivePrice, currency)}</p>
                      </td>
                      <td className="px-4 py-3.5 text-slate-600 dark:text-slate-300">{p.sellerName}</td>
                      <td className="px-4 py-3.5 font-medium capitalize text-slate-700 dark:text-slate-200">
                        {p.status.replace('_', ' ')}
                      </td>
                      <td className="px-4 py-3.5">
                        <input
                          value={rejectReason[p.id] || ''}
                          onChange={(e) => setRejectReason({ ...rejectReason, [p.id]: e.target.value })}
                          placeholder="Reason if rejecting..."
                          className="w-44 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap space-x-1.5">
                        {p.status !== 'published' && (
                          <button
                            type="button"
                            onClick={() => void moderate(p.id, 'approve')}
                            className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 text-white font-medium hover:bg-emerald-700"
                          >
                            <Check className="h-3 w-3" /> Approve
                          </button>
                        )}
                        {p.status !== 'rejected' && (
                          <button
                            type="button"
                            onClick={() => void moderate(p.id, 'reject')}
                            className="inline-flex items-center gap-1 rounded bg-rose-600 px-2.5 py-1 text-white font-medium hover:bg-rose-700"
                          >
                            <X className="h-3 w-3" /> Reject
                          </button>
                        )}
                        {p.status === 'published' && (
                          <button
                            type="button"
                            onClick={() => void moderate(p.id, 'suspend')}
                            className="rounded border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-slate-700 dark:text-slate-200"
                          >
                            Suspend
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'users' && (
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-medium">User</th>
                    <th className="px-4 py-3 font-medium">Roles</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.users.map((u) => (
                    <tr key={u.id}>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900 dark:text-white">{u.full_name}</p>
                        <p className="text-slate-500">{u.email}</p>
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{u.roles.join(' · ')}</td>
                      <td className="px-4 py-3 font-medium capitalize">{u.status}</td>
                      <td className="px-4 py-3 text-right">
                        {u.id !== user.id && (
                          <button
                            type="button"
                            onClick={() => void toggleUserStatus(u.id, u.status === 'active' ? 'suspended' : 'active')}
                            className="rounded border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-xs font-medium"
                          >
                            {u.status === 'active' ? 'Suspend' : 'Activate'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'finance' && (
            <div className="grid gap-8 lg:grid-cols-12">
              <form onSubmit={(e) => void saveSettings(e)} className="lg:col-span-4 h-fit space-y-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Commission &amp; Limits</h2>
                <div>
                  <label className="block text-xs text-slate-600 dark:text-slate-400">Global Platform Commission (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="50"
                    value={commissionForm.globalCommissionPercent}
                    onChange={(e) => setCommissionForm({ ...commissionForm, globalCommissionPercent: Number(e.target.value) })}
                    className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 dark:text-slate-400">Minimum Payout ({currency})</label>
                  <input
                    type="number"
                    min="0"
                    value={commissionForm.minPayoutAmount}
                    onChange={(e) => setCommissionForm({ ...commissionForm, minPayoutAmount: Number(e.target.value) })}
                    className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 dark:text-slate-400">Max Downloads per Purchase</label>
                  <input
                    type="number"
                    min="1"
                    value={commissionForm.maxDownloadLimit}
                    onChange={(e) => setCommissionForm({ ...commissionForm, maxDownloadLimit: Number(e.target.value) })}
                    className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <button type="submit" className="w-full rounded-lg bg-[#0F2A44] dark:bg-sky-600 py-2 text-xs font-medium text-white">
                  Save Settings
                </button>
              </form>

              <div className="lg:col-span-8 space-y-6">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Payout Requests</h2>
                  <div className="mt-2 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-500">
                        <tr>
                          <th className="px-4 py-3 font-medium">Seller</th>
                          <th className="px-4 py-3 font-medium">Account</th>
                          <th className="px-4 py-3 font-medium text-right">Amount</th>
                          <th className="px-4 py-3 font-medium">Status</th>
                          <th className="px-4 py-3 font-medium text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {data.payouts.map((py) => (
                          <tr key={py.id}>
                            <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">{py.seller_name}</td>
                            <td className="px-4 py-3 text-slate-500">{py.account_details}</td>
                            <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">{formatMoney(py.amount, currency)}</td>
                            <td className="px-4 py-3 capitalize">{py.status}</td>
                            <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                              {py.status === 'pending' && (
                                <>
                                  <button type="button" onClick={() => void processPayout(py.id, 'approve')} className="rounded bg-emerald-600 px-2.5 py-1 text-white">Approve</button>
                                  <button type="button" onClick={() => void processPayout(py.id, 'reject')} className="rounded bg-rose-600 px-2.5 py-1 text-white">Reject</button>
                                </>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'platform' && (
            <div className="grid gap-8 md:grid-cols-2">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Categories</h2>
                <form onSubmit={(e) => void addCategory(e)} className="flex gap-2">
                  <input
                    required
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    placeholder="New category name"
                    className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs"
                  />
                  <button type="submit" className="rounded-lg bg-[#0F2A44] px-3.5 py-1.5 text-xs font-medium text-white">Add</button>
                </form>
                <ul className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {data.categories.map((c) => <li key={c.id} className="py-2 font-medium text-slate-800 dark:text-slate-200">{c.name}</li>)}
                </ul>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Create Coupon</h2>
                <form onSubmit={(e) => void addCoupon(e)} className="grid grid-cols-2 gap-2">
                  <input
                    required
                    placeholder="CODE"
                    value={newCoupon.code}
                    onChange={(e) => setNewCoupon({ ...newCoupon, code: e.target.value.toUpperCase() })}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 font-mono text-xs uppercase"
                  />
                  <select
                    value={newCoupon.type}
                    onChange={(e) => setNewCoupon({ ...newCoupon, type: e.target.value })}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 text-xs"
                  >
                    <option value="percent">Percent (%)</option>
                    <option value="fixed">Fixed ({currency})</option>
                  </select>
                  <input
                    type="number"
                    required
                    placeholder="Value"
                    value={newCoupon.value}
                    onChange={(e) => setNewCoupon({ ...newCoupon, value: e.target.value })}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs tabular-nums"
                  />
                  <button type="submit" className="rounded-lg bg-[#0F2A44] px-3 py-1.5 text-xs font-medium text-white">Create Coupon</button>
                </form>
                <ul className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {data.coupons.map((cpn) => (
                    <li key={cpn.id} className="flex justify-between py-2">
                      <span className="font-mono font-semibold text-slate-900 dark:text-white">{cpn.code}</span>
                      <span className="text-slate-500 tabular-nums">{cpn.type === 'percent' ? `${cpn.value}%` : formatMoney(cpn.value, currency)} · {cpn.used_count} used</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {tab === 'audit' && (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              {data.auditLogs.map((log) => (
                <div key={log.id} className="flex flex-col justify-between gap-1 px-4 py-3 text-xs sm:flex-row sm:items-center">
                  <div>
                    <span className="font-mono font-semibold text-[#0F2A44] dark:text-sky-400">{log.action}</span>
                    <span className="ml-2 text-slate-600 dark:text-slate-300">{log.details}</span>
                    {log.actor_name && <span className="ml-2 text-slate-400">by {log.actor_name}</span>}
                  </div>
                  <span className="font-mono text-slate-400 whitespace-nowrap">{new Date(log.created_at).toLocaleString()}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
};
