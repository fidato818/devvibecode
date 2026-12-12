import React, { useEffect, useState } from 'react';
import { BarChart3, Save, Upload, Wallet } from 'lucide-react';
import { apiFetch, formatMoney, getAuthToken } from '../lib/api.ts';
import { clearUploadDraft, loadUploadDraft, saveUploadDraft } from '../lib/offline.ts';
import type { Category, EducationLevel, Product, Subject, User } from '../types.ts';

interface SellerDashboardData {
  products: Product[];
  wallet: {
    total_earnings: number;
    available_balance: number;
    pending_payout: number;
    total_withdrawn: number;
  };
  transactions: Array<{ id: string; type: string; amount: number; description: string; created_at: string }>;
  payouts: Array<{ id: string; amount: number; method: string; account_details: string; status: string; requested_at: string; admin_note?: string }>;
  analytics: {
    totalProducts: number;
    publishedProducts: number;
    pendingProducts: number;
    rejectedProducts: number;
    totalSales: number;
    grossRevenue: number;
    totalCommission: number;
    netEarnings: number;
    totalDownloads: number;
  };
}

interface Props {
  user: User | null;
  categories: Category[];
  subjects: Subject[];
  educationLevels: EducationLevel[];
  currency: string;
  minPayoutAmount: number;
  onUserUpdated: (user: User) => void;
  onRequireAuth: () => void;
}

const COVER_OPTIONS = [
  { label: 'Mathematics & Graphs', value: '/src/assets/images/product_jee_math_1797070471009.jpg' },
  { label: 'Physics & Diagrams', value: '/src/assets/images/product_physics_notes_1797070469124.jpg' },
  { label: 'Computer Science & Slides', value: '/src/assets/images/product_cs_guide_1797070470928.jpg' },
  { label: 'Biology & Illustrations', value: '/src/assets/images/product_biology_notes_1797070470436.jpg' },
];

export const SellerDashboard: React.FC<Props> = ({
  user,
  categories,
  subjects,
  educationLevels,
  currency,
  minPayoutAmount,
  onUserUpdated,
  onRequireAuth,
}) => {
  const [tab, setTab] = useState<'overview' | 'upload' | 'products' | 'wallet'>('overview');
  const [data, setData] = useState<SellerDashboardData | null>(null);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState('');

  // Seller activation form
  const [activation, setActivation] = useState({
    displayName: user?.fullName || '',
    headline: 'Subject Tutor & Notes Creator',
    bio: '',
    expertise: '',
    subjects: 'Mathematics, Physics',
    educationLevel: 'High School & Competitive Exams',
    contactEmail: user?.email || '',
  });

  // Upload form
  const [form, setForm] = useState({
    title: '',
    shortDescription: '',
    description: '',
    categoryId: categories[0]?.id || '',
    subjectId: subjects[0]?.id || '',
    educationLevelId: educationLevels[0]?.id || '',
    classGrade: '',
    university: '',
    examination: '',
    topic: '',
    materialType: 'Notes',
    fileFormat: 'PDF',
    pageCount: '45',
    regularPrice: '699',
    discountPrice: '499',
    coverImage: COVER_OPTIONS[0].value,
  });
  const [mainFile, setMainFile] = useState<File | null>(null);
  const [sampleFiles, setSampleFiles] = useState<File[]>([]);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploading, setUploading] = useState(false);

  // Payout form
  const [payoutAmount, setPayoutAmount] = useState(String(minPayoutAmount));
  const [payoutAccount, setPayoutAccount] = useState('');

  const isSeller = Boolean(user?.roles.includes('seller'));

  const loadDashboard = async () => {
    if (!user || !isSeller) return;
    setLoading(true);
    try {
      const res = await apiFetch<SellerDashboardData>('/api/seller/dashboard');
      setData(res);
    } catch {
      setFeedback('Unable to load seller dashboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user && isSeller) {
      void loadDashboard();
    }
    const draft = loadUploadDraft();
    if (draft) {
      setForm((prev) => ({ ...prev, ...draft }));
    }
  }, [user?.id, isSeller]);

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-bold text-[#0F2A44] dark:text-white">Sell Your Study Materials</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Sign in or register to activate your seller workspace on the same account.
        </p>
        <button type="button" onClick={onRequireAuth} className="mt-6 rounded-lg bg-[#0F2A44] dark:bg-sky-600 px-6 py-2.5 text-sm font-medium text-white">
          Sign In / Start Selling
        </button>
      </div>
    );
  }

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback('');
    try {
      const res = await apiFetch<{ user: User }>('/api/seller/activate', {
        method: 'POST',
        body: JSON.stringify(activation),
      });
      onUserUpdated(res.user);
      setFeedback('Seller workspace activated! You can now upload study materials.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Activation failed.');
    }
  };

  if (!isSeller) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <h1 className="font-display text-3xl font-bold text-[#0F2A44] dark:text-white">Activate Seller Workspace</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Use your existing account ({user.email}) to publish notes, solved papers, and decks and earn 90% net commission.
        </p>
        <form onSubmit={(e) => void handleActivate(e)} className="mt-6 space-y-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Display Name</label>
              <input
                required
                value={activation.displayName}
                onChange={(e) => setActivation({ ...activation, displayName: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Headline</label>
              <input
                required
                value={activation.headline}
                onChange={(e) => setActivation({ ...activation, headline: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Subjects &amp; Expertise</label>
            <input
              value={activation.subjects}
              onChange={(e) => setActivation({ ...activation, subjects: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Educator Bio</label>
            <textarea
              rows={3}
              required
              value={activation.bio}
              onChange={(e) => setActivation({ ...activation, bio: e.target.value })}
              placeholder="Share your teaching experience and study material style..."
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
          {feedback && <p className="text-xs font-medium text-rose-600">{feedback}</p>}
          <button type="submit" className="rounded-lg bg-[#1D4ED8] px-6 py-2.5 text-sm font-medium text-white hover:bg-blue-700">
            Activate Seller Account
          </button>
        </form>
      </div>
    );
  }

  const handleUploadSubmit = async (submitAsDraft: boolean) => {
    setUploading(true);
    setUploadProgress(15);
    setFeedback('');

    const fd = new FormData();
    Object.entries(form).forEach(([k, v]) => fd.append(k, v));
    fd.append('submitAsDraft', String(submitAsDraft));
    if (mainFile) fd.append('mainFile', mainFile);
    sampleFiles.forEach((sf) => fd.append('samples', sf));

    try {
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', '/api/seller/products');
        const token = getAuthToken();
        if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
        xhr.upload.onprogress = (evt) => {
          if (evt.lengthComputable) {
            setUploadProgress(Math.round((evt.loaded / evt.total) * 90));
          }
        };
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) resolve();
          else {
            try {
              const errData = JSON.parse(xhr.responseText);
              reject(new Error(errData.error || 'Upload failed.'));
            } catch {
              reject(new Error('Upload failed.'));
            }
          }
        };
        xhr.onerror = () => reject(new Error('Network error during upload.'));
        xhr.send(fd);
      });

      setUploadProgress(100);
      clearUploadDraft();
      setMainFile(null);
      setSampleFiles([]);
      setForm((prev) => ({ ...prev, title: '', shortDescription: '', description: '' }));
      setFeedback(submitAsDraft ? 'Saved as draft.' : 'Submitted! Your study material is now in the admin moderation queue.');
      setTab('products');
      void loadDashboard();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
      setTimeout(() => setUploadProgress(0), 600);
    }
  };

  const handlePublishOrResubmit = async (id: string) => {
    try {
      await apiFetch(`/api/seller/products/${id}/publish`, { method: 'PATCH' });
      setFeedback('Product status updated.');
      void loadDashboard();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Action failed.');
    }
  };

  const handlePayoutRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback('');
    try {
      await apiFetch('/api/seller/payouts', {
        method: 'POST',
        body: JSON.stringify({ amount: Number(payoutAmount), method: 'UPI / Bank Transfer', accountDetails: payoutAccount }),
      });
      setPayoutAccount('');
      setFeedback('Payout request submitted for admin approval.');
      void loadDashboard();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not submit payout request.');
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-3xl font-bold text-[#0F2A44] dark:text-white">Seller Dashboard</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Manage listings, sample uploads, moderation status, and net earnings.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setTab('upload')}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2.5 text-xs font-medium text-white hover:bg-blue-700"
        >
          <Upload className="h-3.5 w-3.5" /> Upload New Material
        </button>
      </div>

      {/* Tabs */}
      <div className="mt-6 flex flex-wrap gap-1 rounded-lg bg-slate-100 dark:bg-slate-900 p-1 w-fit">
        {[
          { id: 'overview', label: 'Analytics', icon: BarChart3 },
          { id: 'products', label: `Listings (${data?.products.length || 0})`, icon: Upload },
          { id: 'upload', label: 'Upload Material', icon: Upload },
          { id: 'wallet', label: 'Earnings & Payouts', icon: Wallet },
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
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {feedback && (
        <p className="mt-4 rounded-lg border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/30 px-4 py-2.5 text-xs font-medium text-[#0F2A44] dark:text-sky-300">
          {feedback}
        </p>
      )}

      {loading && !data ? (
        <div className="mt-8 h-48 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
      ) : tab === 'overview' && data ? (
        <div className="mt-6 space-y-8">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[
              { label: 'Total Products', value: String(data.analytics.totalProducts) },
              { label: 'Published', value: String(data.analytics.publishedProducts) },
              { label: 'Pending Approval', value: String(data.analytics.pendingProducts) },
              { label: 'Total Sales', value: String(data.analytics.totalSales) },
              { label: 'Available Balance', value: formatMoney(data.wallet.available_balance, currency) },
              { label: 'Total Net Earnings', value: formatMoney(data.wallet.total_earnings, currency) },
              { label: 'Platform Commission', value: formatMoney(data.analytics.totalCommission, currency) },
              { label: 'Pending Payouts', value: formatMoney(data.wallet.pending_payout, currency) },
            ].map((kpi) => (
              <div key={kpi.label} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                <p className="text-xs text-slate-500 dark:text-slate-400">{kpi.label}</p>
                <p className="mt-1 font-mono text-xl font-bold text-[#0F2A44] dark:text-white tabular-nums">{kpi.value}</p>
              </div>
            ))}
          </div>

          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Recent Wallet Ledger</h2>
            <div className="mt-2 divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              {data.transactions.length === 0 ? (
                <p className="p-5 text-xs text-slate-500">No wallet transactions yet.</p>
              ) : (
                data.transactions.slice(0, 8).map((tx) => (
                  <div key={tx.id} className="flex items-center justify-between gap-4 px-4 py-3 text-xs">
                    <div>
                      <p className="font-medium text-slate-900 dark:text-white">{tx.description}</p>
                      <p className="text-slate-400">{new Date(tx.created_at).toLocaleString()}</p>
                    </div>
                    <span className={`font-mono font-semibold tabular-nums whitespace-nowrap ${tx.amount >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                      {tx.amount >= 0 ? '+' : ''}{formatMoney(tx.amount, currency)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      ) : tab === 'upload' ? (
        <div className="mt-6 max-w-3xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">Upload Study Material</h2>
            <button
              type="button"
              onClick={() => {
                saveUploadDraft(form);
                setFeedback('Upload draft saved locally for offline editing.');
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200"
            >
              <Save className="h-3.5 w-3.5" /> Save Offline Draft
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Material Title *</label>
              <input
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g. Organic Chemistry Quick Revision Pack"
                className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Short Summary *</label>
              <input
                value={form.shortDescription}
                onChange={(e) => setForm({ ...form, shortDescription: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Detailed Description</label>
              <textarea
                rows={4}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Category</label>
              <select
                value={form.categoryId}
                onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              >
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Subject</label>
              <select
                value={form.subjectId}
                onChange={(e) => setForm({ ...form, subjectId: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              >
                {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Education Level</label>
              <select
                value={form.educationLevelId}
                onChange={(e) => setForm({ ...form, educationLevelId: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              >
                {educationLevels.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">File Format</label>
              <select
                value={form.fileFormat}
                onChange={(e) => setForm({ ...form, fileFormat: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              >
                <option>PDF</option>
                <option>PPTX</option>
                <option>DOCX</option>
                <option>XLSX</option>
                <option>ZIP</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Regular Price ({currency}) *</label>
              <input
                type="number"
                min="1"
                value={form.regularPrice}
                onChange={(e) => setForm({ ...form, regularPrice: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Discount Price ({currency})</label>
              <input
                type="number"
                min="0"
                value={form.discountPrice}
                onChange={(e) => setForm({ ...form, discountPrice: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Examination / Course</label>
              <input
                value={form.examination}
                onChange={(e) => setForm({ ...form, examination: e.target.value })}
                placeholder="e.g. JEE, NEET, GATE, B.Tech"
                className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Cover Style</label>
              <select
                value={form.coverImage}
                onChange={(e) => setForm({ ...form, coverImage: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              >
                {COVER_OPTIONS.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Full Downloadable File (max 25 MB)</label>
              <input
                type="file"
                accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.zip,.txt"
                onChange={(e) => setMainFile(e.target.files?.[0] || null)}
                className="mt-1 block w-full text-xs text-slate-600 dark:text-slate-400"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Sample Preview Files (up to 4)</label>
              <input
                type="file"
                multiple
                accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.zip,.txt,.png,.jpg,.jpeg"
                onChange={(e) => setSampleFiles(Array.from(e.target.files || []).slice(0, 4))}
                className="mt-1 block w-full text-xs text-slate-600 dark:text-slate-400"
              />
            </div>
          </div>

          {uploading && (
            <div className="space-y-1">
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div className="h-full bg-[#1D4ED8] transition-all duration-200" style={{ width: `${uploadProgress}%` }} />
              </div>
              <p className="text-xs text-slate-500 tabular-nums">Uploading {uploadProgress}%</p>
            </div>
          )}

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              disabled={uploading}
              onClick={() => void handleUploadSubmit(false)}
              className="rounded-lg bg-[#1D4ED8] px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
            >
              Submit for Approval
            </button>
            <button
              type="button"
              disabled={uploading}
              onClick={() => void handleUploadSubmit(true)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-5 py-2.5 text-sm font-medium text-slate-800 dark:text-slate-100"
            >
              Save as Draft
            </button>
          </div>
        </div>
      ) : tab === 'products' && data ? (
        <div className="mt-6 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">Title</th>
                <th className="px-4 py-3 font-medium">Format</th>
                <th className="px-4 py-3 font-medium text-right">Price</th>
                <th className="px-4 py-3 font-medium text-right">Sales</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.products.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-900 dark:text-white">{p.title}</p>
                    {p.rejectionReason && (
                      <p className="mt-0.5 text-xs text-rose-600 dark:text-rose-400">Reason: {p.rejectionReason}</p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">{p.fileFormat}</td>
                  <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">{formatMoney(p.effectivePrice, currency)}</td>
                  <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">{p.salesCount}</td>
                  <td className="px-4 py-3 text-xs font-medium capitalize text-slate-700 dark:text-slate-300">
                    {p.status.replace('_', ' ')}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    {(p.status === 'draft' || p.status === 'rejected' || p.status === 'approved') && (
                      <button
                        type="button"
                        onClick={() => void handlePublishOrResubmit(p.id)}
                        className="rounded-md bg-[#0F2A44] dark:bg-sky-600 px-3 py-1 text-xs font-medium text-white"
                      >
                        {p.status === 'approved' ? 'Publish' : 'Submit Review'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : tab === 'wallet' && data ? (
        <div className="mt-6 grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
              <p className="text-xs text-slate-500">Available for Payout</p>
              <p className="mt-1 font-mono text-3xl font-bold text-[#0F2A44] dark:text-white tabular-nums">
                {formatMoney(data.wallet.available_balance, currency)}
              </p>
              <p className="mt-2 text-xs text-slate-500 tabular-nums">
                Pending: {formatMoney(data.wallet.pending_payout, currency)} · Withdrawn: {formatMoney(data.wallet.total_withdrawn, currency)}
              </p>
            </div>

            <form onSubmit={(e) => void handlePayoutRequest(e)} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Request Payout</h3>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Amount ({currency}, min {minPayoutAmount})</label>
                <input
                  type="number"
                  min={minPayoutAmount}
                  required
                  value={payoutAmount}
                  onChange={(e) => setPayoutAmount(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">UPI ID / Bank Account Details</label>
                <input
                  required
                  value={payoutAccount}
                  onChange={(e) => setPayoutAccount(e.target.value)}
                  placeholder="name@okbank or Account / IFSC"
                  className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
              <button type="submit" className="w-full rounded-lg bg-[#0F2A44] dark:bg-sky-600 py-2.5 text-sm font-medium text-white">
                Request Payout
              </button>
            </form>
          </div>

          <div className="lg:col-span-7">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Payout History</h3>
            <div className="mt-2 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-medium">Date</th>
                    <th className="px-4 py-3 font-medium">Destination</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.payouts.length === 0 ? (
                    <tr><td colSpan={4} className="p-5 text-center text-slate-500">No payouts requested yet.</td></tr>
                  ) : (
                    data.payouts.map((py) => (
                      <tr key={py.id}>
                        <td className="px-4 py-3">{new Date(py.requested_at).toLocaleDateString()}</td>
                        <td className="px-4 py-3">{py.account_details}</td>
                        <td className="px-4 py-3 font-medium capitalize">{py.status}</td>
                        <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">{formatMoney(py.amount, currency)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
