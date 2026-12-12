import React, { useEffect, useState } from 'react';
import { Download, Heart, LogOut, Package, Settings, Store } from 'lucide-react';
import { apiFetch, downloadProtectedFile, formatMoney } from '../lib/api.ts';
import type { AppRoute, Product, User } from '../types.ts';
import { ProductCard } from './ProductCard.tsx';

interface PurchaseRow {
  order_item_id: string;
  order_id: string;
  product_id: string;
  title: string;
  final_price: number;
  is_free_bogo: number;
  order_number: string;
  purchased_at: string;
  file_format: string;
  file_size: string;
  seller_name: string;
  download_count: number;
  maxDownloads: number;
}

interface OrderRow {
  id: string;
  order_number: string;
  total_amount: number;
  currency: string;
  status: string;
  payment_provider: string;
  payment_status: string;
  created_at: string;
}

interface DownloadLog {
  id: string;
  downloaded_at: string;
  title: string;
  file_format: string;
  order_number: string;
}

interface Props {
  user: User | null;
  currency: string;
  cartIds: string[];
  wishlistIds: string[];
  onUserUpdated: (user: User) => void;
  onLogout: () => void;
  onNavigate: (route: AppRoute) => void;
  onAddToCart: (product: Product) => void;
  onToggleWishlist: (productId: string) => void;
  onRequireAuth: () => void;
}

export const BuyerDashboard: React.FC<Props> = ({
  user,
  currency,
  cartIds,
  wishlistIds,
  onUserUpdated,
  onLogout,
  onNavigate,
  onAddToCart,
  onToggleWishlist,
  onRequireAuth,
}) => {
  const [tab, setTab] = useState<'purchases' | 'orders' | 'wishlist' | 'profile'>('purchases');
  const [purchases, setPurchases] = useState<PurchaseRow[]>([]);
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [wishlist, setWishlist] = useState<Product[]>([]);
  const [downloadHistory, setDownloadHistory] = useState<DownloadLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState('');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const [profile, setProfile] = useState({ fullName: user?.fullName || '', phone: user?.phone || '', bio: user?.bio || '' });

  const loadData = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await apiFetch<{
        purchases: PurchaseRow[];
        orders: OrderRow[];
        wishlist: Product[];
        downloadHistory: DownloadLog[];
      }>('/api/buyer/dashboard');
      setPurchases(res.purchases);
      setOrders(res.orders);
      setWishlist(res.wishlist);
      setDownloadHistory(res.downloadHistory);
    } catch {
      setStatusMsg('Could not load dashboard data. Verify your connection.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      setProfile({ fullName: user.fullName, phone: user.phone || '', bio: user.bio || '' });
      void loadData();
    }
  }, [user?.id]);

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-bold text-[#0F2A44] dark:text-white">Buyer Library &amp; Orders</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">Sign in to access your purchased downloads, wishlist, and order history.</p>
        <button type="button" onClick={onRequireAuth} className="mt-6 rounded-lg bg-[#0F2A44] dark:bg-sky-600 px-6 py-2.5 text-sm font-medium text-white">
          Sign In
        </button>
      </div>
    );
  }

  const handleDownload = async (row: PurchaseRow) => {
    setDownloadingId(row.product_id);
    setStatusMsg('');
    try {
      await downloadProtectedFile(row.product_id, `${row.title.replace(/[^a-zA-Z0-9]+/g, '_')}.${row.file_format.toLowerCase()}.txt`);
      setStatusMsg(`Downloaded "${row.title}".`);
      void loadData();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Download failed.');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ user: User }>('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify(profile),
      });
      onUserUpdated(res.user);
      setStatusMsg('Profile updated.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Could not update profile.');
    }
  };

  const isSeller = user.roles.includes('seller');

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-3xl font-bold text-[#0F2A44] dark:text-white">My Library</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {user.fullName} · {user.email}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate({ view: 'seller' })}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Store className="h-3.5 w-3.5" />
            {isSeller ? 'Seller Dashboard' : 'Become a Seller'}
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign Out
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="mt-6 flex flex-wrap gap-1 rounded-lg bg-slate-100 dark:bg-slate-900 p-1 w-fit">
        {[
          { id: 'purchases', label: `Purchases (${purchases.length})`, icon: Download },
          { id: 'orders', label: `Orders (${orders.length})`, icon: Package },
          { id: 'wishlist', label: `Wishlist (${wishlist.length})`, icon: Heart },
          { id: 'profile', label: 'Profile', icon: Settings },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                tab === t.id
                  ? 'bg-white dark:bg-slate-800 text-[#0F2A44] dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {statusMsg && (
        <p className="mt-4 rounded-lg border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/30 px-4 py-2.5 text-xs font-medium text-[#0F2A44] dark:text-sky-300">
          {statusMsg}
        </p>
      )}

      {loading ? (
        <div className="mt-8 h-48 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
      ) : tab === 'purchases' ? (
        <div className="mt-6 space-y-6">
          {purchases.length === 0 ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
              <p className="text-sm font-medium text-slate-900 dark:text-white">No purchased study materials yet</p>
              <button
                type="button"
                onClick={() => onNavigate({ view: 'marketplace' })}
                className="mt-4 rounded-lg bg-[#0F2A44] dark:bg-sky-600 px-5 py-2 text-xs font-medium text-white"
              >
                Explore Marketplace
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3 font-medium">Material</th>
                    <th className="px-4 py-3 font-medium">Order</th>
                    <th className="px-4 py-3 font-medium">Seller</th>
                    <th className="px-4 py-3 font-medium text-right">Downloads</th>
                    <th className="px-4 py-3 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {purchases.map((row) => (
                    <tr key={row.order_item_id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3.5">
                        <p className="font-medium text-slate-900 dark:text-white">{row.title}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {row.file_format} · {row.file_size}
                          {row.is_free_bogo ? ' · BOGO Bonus' : ''}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {row.order_number}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">{row.seller_name}</td>
                      <td className="px-4 py-3.5 text-right font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums whitespace-nowrap">
                        {row.download_count} / {row.maxDownloads}
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          disabled={downloadingId === row.product_id}
                          onClick={() => void handleDownload(row)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2A44] dark:bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-[#16395C] dark:hover:bg-sky-500 disabled:opacity-50"
                        >
                          <Download className="h-3.5 w-3.5" />
                          {downloadingId === row.product_id ? 'Downloading...' : 'Download'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {downloadHistory.length > 0 && (
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Recent Download History</h2>
              <div className="mt-2 divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4">
                {downloadHistory.slice(0, 6).map((log) => (
                  <div key={log.id} className="flex items-center justify-between py-2.5 text-xs">
                    <span className="text-slate-800 dark:text-slate-200 truncate">{log.title}</span>
                    <span className="font-mono text-slate-500 whitespace-nowrap ml-3">
                      {new Date(log.downloaded_at).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : tab === 'orders' ? (
        <div className="mt-6 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">Order ID</th>
                <th className="px-4 py-3 font-medium">Date</th>
                <th className="px-4 py-3 font-medium">Provider</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {orders.map((ord) => (
                <tr key={ord.id}>
                  <td className="px-4 py-3 font-mono text-xs font-medium text-slate-900 dark:text-white">{ord.order_number}</td>
                  <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">{new Date(ord.created_at).toLocaleDateString()}</td>
                  <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400 uppercase">{ord.payment_provider}</td>
                  <td className="px-4 py-3 text-xs font-medium text-emerald-700 dark:text-emerald-400">{ord.payment_status}</td>
                  <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-slate-900 dark:text-white tabular-nums">
                    {formatMoney(ord.total_amount, currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : tab === 'wishlist' ? (
        <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {wishlist.length === 0 ? (
            <p className="col-span-full text-sm text-slate-500">No saved materials in your wishlist yet.</p>
          ) : (
            wishlist.map((p) => (
              <ProductCard
                key={p.id}
                product={p}
                currency={currency}
                inCart={cartIds.includes(p.id)}
                wishlisted={wishlistIds.includes(p.id)}
                onOpen={(id) => onNavigate({ view: 'product', productId: id })}
                onAddToCart={onAddToCart}
                onToggleWishlist={(id) => {
                  onToggleWishlist(id);
                  void loadData();
                }}
              />
            ))
          )}
        </div>
      ) : (
        <form onSubmit={(e) => void handleSaveProfile(e)} className="mt-6 max-w-lg space-y-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Full Name</label>
            <input
              value={profile.fullName}
              onChange={(e) => setProfile({ ...profile, fullName: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Phone</label>
            <input
              value={profile.phone}
              onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Bio</label>
            <textarea
              rows={3}
              value={profile.bio}
              onChange={(e) => setProfile({ ...profile, bio: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
          <button type="submit" className="rounded-lg bg-[#0F2A44] dark:bg-sky-600 px-5 py-2 text-sm font-medium text-white">
            Save Changes
          </button>
        </form>
      )}
    </div>
  );
};
