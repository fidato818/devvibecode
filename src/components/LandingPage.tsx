import React, { useState } from 'react';
import { ArrowRight, BookOpen, CheckCircle2, ChevronDown, Search, ShieldCheck, Upload, Wallet } from 'lucide-react';
import { apiFetch, formatMoney } from '../lib/api.ts';
import type { AppRoute, Category, Product, SellerProfile, Subject } from '../types.ts';
import { ProductCard } from './ProductCard.tsx';

interface Props {
  products: Product[];
  categories: Category[];
  subjects: Subject[];
  sellers: SellerProfile[];
  currency: string;
  cartIds: string[];
  wishlistIds: string[];
  onNavigate: (route: AppRoute) => void;
  onAddToCart: (product: Product) => void;
  onToggleWishlist: (productId: string) => void;
}

const FAQS = [
  {
    q: 'How are study materials verified before going live?',
    a: 'Every submitted PDF, slide deck, workbook, or handwritten note pack enters our moderation queue. Administrators inspect metadata and sample excerpts before approving the listing for public purchase.',
  },
  {
    q: 'Can I be both a buyer and a seller on one account?',
    a: 'Yes. Every registered account starts as a buyer and can activate seller capabilities from the dashboard in one step without creating a second login.',
  },
  {
    q: 'How do Buy One Get One (BOGO) offers work?',
    a: 'When you add a qualifying product such as IIT JEE Mathematics Complete Notes to your cart, our backend promotional engine automatically includes the paired bonus material at zero extra charge.',
  },
  {
    q: 'When can I download purchased files?',
    a: 'Downloads unlock immediately after server-verified payment confirmation and stay accessible inside your Library with integrity verification and download history.',
  },
];

const TESTIMONIALS = [
  {
    name: 'Kabir Mehta',
    role: 'JEE Advanced Aspirant · Delhi',
    quote: 'The Calculus & Coordinate Geometry pack saved me at least three weeks of rewriting formulas, and getting the 5-year solved archive free via BOGO made revision straightforward.',
  },
  {
    name: 'Sneha Kulkarni',
    role: 'B.Tech CS Junior · Pune',
    quote: 'Clean algorithms workbooks without filler slides. I previewed the sample excerpt before checkout and downloaded the full deck immediately after payment.',
  },
  {
    name: 'Dr. Ramesh Rao',
    role: 'Senior Chemistry Tutor · Bengaluru',
    quote: 'I already had structured lecture notes sitting on my laptop. Publishing them here took minutes, and every commission payout is tracked transparently in the wallet ledger.',
  },
];

export const LandingPage: React.FC<Props> = ({
  products,
  categories,
  subjects,
  sellers,
  currency,
  cartIds,
  wishlistIds,
  onNavigate,
  onAddToCart,
  onToggleWishlist,
}) => {
  const [heroQuery, setHeroQuery] = useState('');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [contact, setContact] = useState({ name: '', email: '', subject: 'Marketplace Question', message: '' });
  const [contactState, setContactState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [contactFeedback, setContactFeedback] = useState('');

  const trending = products.filter((p) => p.isTrending).slice(0, 4);
  const latest = [...products].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 4);
  const bogoProduct = products.find((p) => p.offers?.some((o) => o.offer_type === 'bogo'));

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    onNavigate({ view: 'marketplace', query: heroQuery.trim() });
  };

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactState('sending');
    setContactFeedback('');
    try {
      const res = await apiFetch<{ message: string }>('/api/contact', {
        method: 'POST',
        body: JSON.stringify(contact),
      });
      setContactState('sent');
      setContactFeedback(res.message);
      setContact({ name: '', email: '', subject: 'Marketplace Question', message: '' });
    } catch (err) {
      setContactState('error');
      setContactFeedback(err instanceof Error ? err.message : 'Unable to send message.');
    }
  };

  return (
    <div>
      {/* Hero Section */}
      <section className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
        <div className="mx-auto grid max-w-7xl items-stretch gap-10 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-20">
          <div className="flex flex-col justify-center lg:col-span-6">
            <p className="text-xs font-medium tracking-wide text-[#1D4ED8] dark:text-sky-400">
              Verified Study Materials Marketplace
            </p>
            <h1 className="mt-3 font-display text-4xl font-bold tracking-tight text-[#0F2A44] dark:text-white sm:text-5xl leading-[1.12]">
              Study notes and exam packs from trusted educators
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-600 dark:text-slate-300">
              Preview sample excerpts before you buy, unlock instant protected downloads, or turn your existing PDFs, slides, and handwritten notes into recurring income.
            </p>

            <form onSubmit={handleHeroSearch} className="mt-7 flex flex-col gap-2.5 sm:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={heroQuery}
                  onChange={(e) => setHeroQuery(e.target.value)}
                  placeholder="Search JEE Math, Physics, DSA, Accounting..."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 py-3 pl-10 pr-4 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                />
              </div>
              <button
                type="submit"
                className="rounded-lg bg-[#0F2A44] dark:bg-sky-600 px-6 py-3 text-sm font-medium text-white hover:bg-[#16395C] dark:hover:bg-sky-500 transition-colors whitespace-nowrap shrink-0"
              >
                Search Notes
              </button>
            </form>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate({ view: 'marketplace' })}
                className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 transition-colors"
              >
                Explore Study Materials
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate({ view: 'seller' })}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 px-5 py-2.5 text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                Start Selling
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative h-72 sm:h-96 lg:h-full overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900">
              <img
                src="/src/assets/images/hero_marketplace_1797070469435.jpg"
                alt="Sunlit university study desk with printed mathematics and engineering study guides"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* Clean 4-column summary strip */}
        <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40">
          <div className="mx-auto grid max-w-7xl grid-cols-2 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-4 lg:px-8">
            <div>
              <p className="font-mono text-2xl font-semibold text-[#0F2A44] dark:text-white tabular-nums">100%</p>
              <p className="text-xs text-slate-600 dark:text-slate-400">Admin-moderated listings</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-[#0F2A44] dark:text-white tabular-nums">PDF · PPT · ZIP</p>
              <p className="text-xs text-slate-600 dark:text-slate-400">Multi-format document support</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-[#0F2A44] dark:text-white tabular-nums">90%</p>
              <p className="text-xs text-slate-600 dark:text-slate-400">Net seller share (10% fee)</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-[#0F2A44] dark:text-white tabular-nums">Instant</p>
              <p className="text-xs text-slate-600 dark:text-slate-400">Verified download access</p>
            </div>
          </div>
        </div>
      </section>

      {/* Popular Subjects */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#0F2A44] dark:text-white sm:text-3xl">Popular Subjects</h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Browse study packs organized by syllabus, university, and competitive exam.</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate({ view: 'marketplace' })}
            className="text-sm font-medium text-[#1D4ED8] dark:text-sky-400 hover:underline whitespace-nowrap shrink-0"
          >
            View catalog
          </button>
        </div>

        <div className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {subjects.slice(0, 8).map((sub) => (
            <button
              key={sub.id}
              type="button"
              onClick={() => onNavigate({ view: 'marketplace', subject: sub.slug })}
              className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3.5 text-left transition-colors hover:border-[#1D4ED8] dark:hover:border-sky-500"
            >
              <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">{sub.name}</span>
              <ArrowRight className="h-4 w-4 text-slate-400 shrink-0 ml-2" />
            </button>
          ))}
        </div>
      </section>

      {/* Featured BOGO Campaign Banner */}
      {bogoProduct && (
        <section className="border-y border-slate-200 dark:border-slate-800 bg-[#0F2A44] text-white">
          <div className="mx-auto grid max-w-7xl items-center gap-8 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:px-8">
            <div className="lg:col-span-7">
              <p className="text-xs font-medium tracking-wide text-sky-300">Active Buy One Get One Bundle</p>
              <h2 className="mt-2 font-display text-2xl font-bold sm:text-3xl">
                {bogoProduct.title}
              </h2>
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-200">
                Purchase for <strong className="font-mono">{formatMoney(bogoProduct.effectivePrice, currency)}</strong> and automatically receive{' '}
                <strong>{bogoProduct.offers[0]?.free_product_title || 'Solutions for 5 Years Questions'}</strong> at zero cost. Validated automatically at checkout.
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'product', productId: bogoProduct.id })}
                  className="rounded-lg bg-white px-5 py-2.5 text-sm font-medium text-[#0F2A44] hover:bg-slate-100 transition-colors"
                >
                  Inspect Bundle
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'offers' })}
                  className="rounded-lg border border-white/30 px-5 py-2.5 text-sm font-medium text-white hover:bg-white/10 transition-colors"
                >
                  All Offers &amp; Coupons
                </button>
              </div>
            </div>
            <div className="lg:col-span-5">
              <div className="overflow-hidden rounded-xl border border-white/15 bg-white/5 p-5">
                <p className="text-xs text-sky-200">Included Free Value</p>
                <p className="mt-1 font-mono text-3xl font-semibold tabular-nums">
                  {formatMoney(Number(bogoProduct.offers[0]?.free_product_price || 750), currency)} saved
                </p>
                <p className="mt-2 text-xs text-slate-300">
                  Both digital downloads unlock immediately inside your Buyer Library once payment is verified.
                </p>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Trending Study Materials */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#0F2A44] dark:text-white sm:text-3xl">Trending Study Materials</h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Most downloaded revision notes and solved archives this semester.</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate({ view: 'marketplace', sort: 'popular' })}
            className="text-sm font-medium text-[#1D4ED8] dark:text-sky-400 hover:underline whitespace-nowrap shrink-0"
          >
            Browse all
          </button>
        </div>

        <div className="mt-7 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {trending.map((product) => (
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
      </section>

      {/* Recently Uploaded */}
      <section className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/60">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#0F2A44] dark:text-white sm:text-3xl">Recently Uploaded</h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Freshly approved notes, workbooks, and editable templates.</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate({ view: 'marketplace', sort: 'latest' })}
              className="text-sm font-medium text-[#1D4ED8] dark:text-sky-400 hover:underline whitespace-nowrap shrink-0"
            >
              See latest
            </button>
          </div>

          <div className="mt-7 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {latest.map((product) => (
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
        </div>
      </section>

      {/* How It Works */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <h2 className="font-display text-2xl font-bold text-[#0F2A44] dark:text-white sm:text-3xl">How It Works</h2>
        <div className="mt-8 grid gap-8 md:grid-cols-3">
          <div className="border-t border-slate-300 dark:border-slate-700 pt-5">
            <BookOpen className="h-5 w-5 text-[#1D4ED8] dark:text-sky-400" />
            <h3 className="mt-3 text-base font-semibold text-slate-900 dark:text-white">01. Preview &amp; verify fit</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Filter by subject, class, university, or exam. Inspect real sample excerpts and seller credentials before adding materials to your cart.
            </p>
          </div>
          <div className="border-t border-slate-300 dark:border-slate-700 pt-5">
            <ShieldCheck className="h-5 w-5 text-[#1D4ED8] dark:text-sky-400" />
            <h3 className="mt-3 text-base font-semibold text-slate-900 dark:text-white">02. Checkout with automatic offers</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Buy from multiple tutors in a single order. Coupon codes and BOGO bundles are verified on the server before protected downloads unlock.
            </p>
          </div>
          <div className="border-t border-slate-300 dark:border-slate-700 pt-5">
            <Upload className="h-5 w-5 text-[#1D4ED8] dark:text-sky-400" />
            <h3 className="mt-3 text-base font-semibold text-slate-900 dark:text-white">03. Publish &amp; earn 90% net</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Activate your seller workspace from the same account, upload study materials with samples, and withdraw earnings after admin approval.
            </p>
          </div>
        </div>
      </section>

      {/* Featured Tutors & Categories */}
      <section className="border-y border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="grid gap-12 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <h2 className="font-display text-2xl font-bold text-[#0F2A44] dark:text-white">Featured Tutors &amp; Creators</h2>
              <div className="mt-6 space-y-4">
                {sellers.slice(0, 3).map((seller) => (
                  <div
                    key={seller.user_id}
                    className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 dark:border-slate-800 p-5 sm:flex-row sm:items-center"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-semibold text-slate-900 dark:text-white">{seller.display_name}</h3>
                        {Boolean(seller.verified) && (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{seller.headline}</p>
                      <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 line-clamp-2">{seller.bio}</p>
                    </div>
                    <div className="shrink-0 text-left sm:text-right">
                      <p className="font-mono text-lg font-semibold text-[#0F2A44] dark:text-white tabular-nums">{seller.total_sales || 0}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">packs sold</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5">
              <h2 className="font-display text-2xl font-bold text-[#0F2A44] dark:text-white">Top Categories</h2>
              <div className="mt-6 divide-y divide-slate-200 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800">
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => onNavigate({ view: 'marketplace', category: cat.slug })}
                    className="flex w-full items-center justify-between py-3.5 text-left hover:text-[#1D4ED8] dark:hover:text-sky-400 transition-colors"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{cat.name}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{cat.description}</p>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 ml-3 text-slate-400" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Benefits Split */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-8 md:grid-cols-2">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-7">
            <p className="text-xs font-medium text-[#1D4ED8] dark:text-sky-400">For Students &amp; Buyers</p>
            <h3 className="mt-2 font-display text-xl font-bold text-slate-900 dark:text-white">Faster exam prep with verified clarity</h3>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
              <li>Sample previews before every purchase</li>
              <li>Instant access in your persistent download library</li>
              <li>Automatic BOGO bundles and seasonal coupon discounts</li>
              <li>Offline browsing of cached catalog &amp; saved cart</li>
            </ul>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-7">
            <div className="flex items-center gap-2 text-xs font-medium text-[#1D4ED8] dark:text-sky-400">
              <Wallet className="h-3.5 w-3.5" />
              For Tutors &amp; Sellers
            </div>
            <h3 className="mt-2 font-display text-xl font-bold text-slate-900 dark:text-white">Monetize notes you already teach with</h3>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
              <li>Keep 90% net earnings on the default 10% platform fee</li>
              <li>Supports PDF, PPTX, DOCX, XLSX, and ZIP archives</li>
              <li>Transparent ledger with payout requests from your wallet</li>
              <li>Launch BOGO or discount promotions for your bundles</li>
            </ul>
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/60">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <h2 className="font-display text-2xl font-bold text-[#0F2A44] dark:text-white">What Learners &amp; Tutors Say</h2>
          <div className="mt-7 grid gap-6 md:grid-cols-3">
            {TESTIMONIALS.map((t) => (
              <blockquote key={t.name} className="flex flex-col justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
                <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">"{t.quote}"</p>
                <footer className="mt-5 border-t border-slate-100 dark:border-slate-800 pt-3">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">{t.name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t.role}</p>
                </footer>
              </blockquote>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ & Contact */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-12 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <h2 className="font-display text-2xl font-bold text-[#0F2A44] dark:text-white">Frequently Asked Questions</h2>
            <div className="mt-6 divide-y divide-slate-200 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800">
              {FAQS.map((faq, idx) => (
                <div key={faq.q} className="py-4">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 text-left text-sm font-semibold text-slate-900 dark:text-white"
                  >
                    <span>{faq.q}</span>
                    <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${openFaq === idx ? 'rotate-180' : ''}`} />
                  </button>
                  {openFaq === idx && (
                    <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{faq.a}</p>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6">
            <h2 className="font-display text-2xl font-bold text-[#0F2A44] dark:text-white">Contact Support</h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Questions about uploading notes, institutional licensing, or payouts?</p>
            <form onSubmit={(e) => void handleContactSubmit(e)} className="mt-6 space-y-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Your Name</label>
                  <input
                    required
                    value={contact.name}
                    onChange={(e) => setContact({ ...contact, name: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Email Address</label>
                  <input
                    type="email"
                    required
                    value={contact.email}
                    onChange={(e) => setContact({ ...contact, email: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Subject</label>
                <input
                  value={contact.subject}
                  onChange={(e) => setContact({ ...contact, subject: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Message</label>
                <textarea
                  rows={3}
                  required
                  value={contact.message}
                  onChange={(e) => setContact({ ...contact, message: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
              {contactFeedback && (
                <p className={`text-xs font-medium ${contactState === 'error' ? 'text-rose-600' : 'text-emerald-600 dark:text-emerald-400'}`}>
                  {contactFeedback}
                </p>
              )}
              <button
                type="submit"
                disabled={contactState === 'sending'}
                className="rounded-lg bg-[#0F2A44] dark:bg-sky-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-[#16395C] dark:hover:bg-sky-500 disabled:opacity-60 transition-colors"
              >
                {contactState === 'sending' ? 'Sending...' : 'Send Message'}
              </button>
            </form>
          </div>
        </div>
      </section>
    </div>
  );
};
