import React, { useEffect, useState } from 'react';
import { Filter, Search, X } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { cacheGet, cacheSet } from '../lib/offline.ts';
import type { AppRoute, Category, EducationLevel, Product, Subject } from '../types.ts';
import { ProductCard } from './ProductCard.tsx';

interface Props {
  initialQuery?: string;
  initialCategory?: string;
  initialSubject?: string;
  initialSort?: string;
  categories: Category[];
  subjects: Subject[];
  educationLevels: EducationLevel[];
  currency: string;
  cartIds: string[];
  wishlistIds: string[];
  onNavigate: (route: AppRoute) => void;
  onAddToCart: (product: Product) => void;
  onToggleWishlist: (productId: string) => void;
}

export const MarketplacePage: React.FC<Props> = ({
  initialQuery = '',
  initialCategory = '',
  initialSubject = '',
  initialSort = 'popular',
  categories,
  subjects,
  educationLevels,
  currency,
  cartIds,
  wishlistIds,
  onNavigate,
  onAddToCart,
  onToggleWishlist,
}) => {
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState(initialCategory);
  const [subject, setSubject] = useState(initialSubject);
  const [level, setLevel] = useState('');
  const [format, setFormat] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [sort, setSort] = useState(initialSort);
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<Product[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [offlineFallback, setOfflineFallback] = useState(false);

  useEffect(() => {
    setQuery(initialQuery);
    setCategory(initialCategory);
    setSubject(initialSubject);
    setSort(initialSort);
    setPage(1);
  }, [initialQuery, initialCategory, initialSubject, initialSort]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setOfflineFallback(false);
      const params = new URLSearchParams();
      if (query.trim()) params.set('q', query.trim());
      if (category) params.set('category', category);
      if (subject) params.set('subject', subject);
      if (level) params.set('level', level);
      if (format) params.set('format', format);
      if (maxPrice) params.set('maxPrice', maxPrice);
      params.set('sort', sort);
      params.set('page', String(page));
      params.set('limit', '8');

      try {
        const res = await apiFetch<{ items: Product[]; total: number; totalPages: number }>(`/api/products?${params.toString()}`);
        if (!cancelled) {
          setItems(res.items);
          setTotal(res.total);
          setTotalPages(res.totalPages);
          void cacheSet('marketplace_last_catalog', res.items);
        }
      } catch {
        const cached = await cacheGet<Product[]>('marketplace_last_catalog');
        if (!cancelled && cached) {
          setItems(cached);
          setTotal(cached.length);
          setTotalPages(1);
          setOfflineFallback(true);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [query, category, subject, level, format, maxPrice, sort, page]);

  const clearFilters = () => {
    setQuery('');
    setCategory('');
    setSubject('');
    setLevel('');
    setFormat('');
    setMaxPrice('');
    setSort('popular');
    setPage(1);
  };

  const hasFilters = Boolean(query || category || subject || level || format || maxPrice);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6 md:flex-row md:items-end">
        <div>
          <h1 className="font-display text-3xl font-bold text-[#0F2A44] dark:text-white">Study Materials Marketplace</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 tabular-nums">
            {loading ? 'Searching catalog...' : `${total} verified study material${total === 1 ? '' : 's'} available`}
            {offlineFallback ? ' · showing cached catalog' : ''}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="sort-select" className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">Sort by</label>
          <select
            id="sort-select"
            value={sort}
            onChange={(e) => { setSort(e.target.value); setPage(1); }}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 focus:border-[#1D4ED8] focus:outline-none"
          >
            <option value="popular">Best Selling</option>
            <option value="latest">Latest Uploads</option>
            <option value="rating">Highest Rated</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
          </select>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="mt-6 grid gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => { setQuery(e.target.value); setPage(1); }}
            placeholder="Search title, exam, topic..."
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 py-2 pl-9 pr-3 text-xs text-slate-900 dark:text-slate-100 focus:border-[#1D4ED8] focus:outline-none"
          />
        </div>

        <select
          value={category}
          onChange={(e) => { setCategory(e.target.value); setPage(1); }}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:border-[#1D4ED8] focus:outline-none"
        >
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.slug}>{c.name}</option>
          ))}
        </select>

        <select
          value={subject}
          onChange={(e) => { setSubject(e.target.value); setPage(1); }}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:border-[#1D4ED8] focus:outline-none"
        >
          <option value="">All Subjects</option>
          {subjects.map((s) => (
            <option key={s.id} value={s.slug}>{s.name}</option>
          ))}
        </select>

        <select
          value={level}
          onChange={(e) => { setLevel(e.target.value); setPage(1); }}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:border-[#1D4ED8] focus:outline-none"
        >
          <option value="">All Levels</option>
          {educationLevels.map((l) => (
            <option key={l.id} value={l.slug}>{l.name}</option>
          ))}
        </select>

        <div className="flex items-center gap-2">
          <select
            value={format}
            onChange={(e) => { setFormat(e.target.value); setPage(1); }}
            className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-800 dark:text-slate-100 focus:border-[#1D4ED8] focus:outline-none"
          >
            <option value="">Format</option>
            <option value="PDF">PDF</option>
            <option value="PPTX">PPTX</option>
            <option value="DOCX">DOCX</option>
            <option value="XLSX">XLSX</option>
            <option value="ZIP">ZIP</option>
          </select>
          <input
            type="number"
            min="0"
            placeholder={`Max ${currency}`}
            value={maxPrice}
            onChange={(e) => { setMaxPrice(e.target.value); setPage(1); }}
            className="w-24 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-[#1D4ED8] focus:outline-none tabular-nums"
          />
        </div>
      </div>

      {hasFilters && (
        <div className="mt-3 flex items-center justify-between text-xs">
          <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
            <Filter className="h-3.5 w-3.5" /> Active filters applied
          </span>
          <button type="button" onClick={clearFilters} className="inline-flex items-center gap-1 font-medium text-[#1D4ED8] dark:text-sky-400 hover:underline">
            <X className="h-3.5 w-3.5" /> Clear filters
          </button>
        </div>
      )}

      {/* Results Grid */}
      {loading ? (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-80 animate-pulse rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="mt-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center">
          <p className="text-base font-semibold text-slate-900 dark:text-white">No study materials matched your search</p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Try clearing filters or browsing a broader subject category.</p>
          <button
            type="button"
            onClick={clearFilters}
            className="mt-5 rounded-lg bg-[#0F2A44] dark:bg-sky-600 px-5 py-2 text-sm font-medium text-white"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              currency={currency}
              inCart={cartIds.includes(product.id)}
              wishlisted={wishlistIds.includes(product.id)}
              onOpen={(productId) => onNavigate({ view: 'product', productId })}
              onAddToCart={onAddToCart}
              onToggleWishlist={onToggleWishlist}
            />
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="mt-10 flex items-center justify-center gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 disabled:opacity-40"
          >
            Previous
          </button>
          <span className="px-3 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
};
