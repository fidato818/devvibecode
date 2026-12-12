import React, { useEffect, useState } from 'react';
import { ArrowLeft, BookOpen, CheckCircle2, Eye, Flag, Heart, ShoppingBag, Star, X } from 'lucide-react';
import { apiFetch, formatMoney } from '../lib/api.ts';
import type { AppRoute, Product, Review, User } from '../types.ts';
import { ProductCard } from './ProductCard.tsx';

interface Props {
  productId: string;
  user: User | null;
  currency: string;
  cartIds: string[];
  wishlistIds: string[];
  onNavigate: (route: AppRoute) => void;
  onAddToCart: (product: Product) => void;
  onBuyNow: (product: Product) => void;
  onToggleWishlist: (productId: string) => void;
  onRequireAuth: () => void;
}

export const ProductDetailPage: React.FC<Props> = ({
  productId,
  user,
  currency,
  cartIds,
  wishlistIds,
  onNavigate,
  onAddToCart,
  onBuyNow,
  onToggleWishlist,
  onRequireAuth,
}) => {
  const [product, setProduct] = useState<Product | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [related, setRelated] = useState<Product[]>([]);
  const [alreadyOwned, setAlreadyOwned] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [sampleModal, setSampleModal] = useState<{ title: string; content: string } | null>(null);
  const [reviewForm, setReviewForm] = useState({ rating: 5, title: '', comment: '' });
  const [reviewMsg, setReviewMsg] = useState('');
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('Incorrect or incomplete content');
  const [reportMsg, setReportMsg] = useState('');

  const loadDetail = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<{ product: Product; reviews: Review[]; related: Product[]; alreadyOwned: boolean }>(
        `/api/products/${encodeURIComponent(productId)}`
      );
      setProduct(res.product);
      setReviews(res.reviews);
      setRelated(res.related);
      setAlreadyOwned(res.alreadyOwned);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load product details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDetail();
  }, [productId, user?.id]);

  const previewSample = async (sampleId: string, originalName: string) => {
    try {
      const res = await apiFetch<{ originalName: string; content: string }>(
        `/api/products/${encodeURIComponent(productId)}/samples/${encodeURIComponent(sampleId)}?preview=1`
      );
      setSampleModal({ title: res.originalName, content: res.content });
    } catch {
      window.open(`/api/products/${encodeURIComponent(productId)}/samples/${encodeURIComponent(sampleId)}`, '_blank', 'noopener,noreferrer');
      setSampleModal({ title: originalName, content: 'Opened file download for this sample.' });
    }
  };

  const submitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    try {
      await apiFetch(`/api/products/${encodeURIComponent(productId)}/reviews`, {
        method: 'POST',
        body: JSON.stringify(reviewForm),
      });
      setReviewMsg('Review saved. Thank you for helping fellow students.');
      setReviewForm({ rating: 5, title: '', comment: '' });
      void loadDetail();
    } catch (err) {
      setReviewMsg(err instanceof Error ? err.message : 'Could not save review.');
    }
  };

  const submitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    try {
      await apiFetch('/api/reports', {
        method: 'POST',
        body: JSON.stringify({ productId, reason: reportReason }),
      });
      setReportMsg('Report submitted to our moderation team.');
      setTimeout(() => setReportOpen(false), 1200);
    } catch (err) {
      setReportMsg(err instanceof Error ? err.message : 'Failed to submit report.');
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="h-96 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <p className="text-lg font-semibold text-slate-900 dark:text-white">{error || 'Material not found.'}</p>
        <button type="button" onClick={() => onNavigate({ view: 'marketplace' })} className="mt-4 rounded-lg bg-[#0F2A44] px-5 py-2 text-sm text-white">
          Back to Marketplace
        </button>
      </div>
    );
  }

  const hasDiscount = product.discountPrice !== null && product.discountPrice < product.regularPrice;
  const inCart = cartIds.includes(product.id);
  const wishlisted = wishlistIds.includes(product.id);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <button
        type="button"
        onClick={() => onNavigate({ view: 'marketplace' })}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" /> Back to Marketplace
      </button>

      {/* Main Split */}
      <div className="mt-6 grid gap-10 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-6">
          <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 aspect-[4/3]">
            {product.coverImage ? (
              <img src={product.coverImage} alt={product.title} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full items-center justify-center">
                <BookOpen className="h-12 w-12 text-slate-400" />
              </div>
            )}
          </div>

          <section>
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">Overview</h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-line">{product.description}</p>
          </section>

          {/* Sample Files */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Free Sample Preview</h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Full downloadable files stay protected on the server until payment is verified.
            </p>
            {product.samples.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">No sample files uploaded for this listing.</p>
            ) : (
              <div className="mt-3 space-y-2">
                {product.samples.map((s) => (
                  <div key={s.id} className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-800 px-3.5 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-200">{s.original_name}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{s.caption}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void previewSample(s.id, s.original_name)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                    >
                      <Eye className="h-3.5 w-3.5" /> Preview
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Sticky Purchase Module */}
        <aside className="lg:col-span-5">
          <div className="sticky top-24 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <span>{product.subjectName || product.categoryName}</span>
              <span aria-hidden="true">·</span>
              <span>{product.educationLevelName}</span>
              <span aria-hidden="true">·</span>
              <span>{product.materialType}</span>
            </div>

            <h1 className="mt-2 font-display text-2xl font-bold text-[#0F2A44] dark:text-white leading-snug">
              {product.title}
            </h1>

            <div className="mt-3 flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
              <span className="inline-flex items-center gap-1 font-medium text-slate-900 dark:text-white">
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                {product.ratingAvg > 0 ? product.ratingAvg.toFixed(1) : 'New'}
              </span>
              <span aria-hidden="true">·</span>
              <span>{product.ratingCount} reviews</span>
              <span aria-hidden="true">·</span>
              <span>{product.salesCount} purchases</span>
            </div>

            <div className="mt-5 flex items-baseline gap-3 border-t border-slate-100 dark:border-slate-800 pt-5">
              <span className="font-mono text-3xl font-bold text-[#0F2A44] dark:text-white tabular-nums">
                {formatMoney(product.effectivePrice, currency)}
              </span>
              {hasDiscount && (
                <span className="font-mono text-base text-slate-400 line-through tabular-nums">
                  {formatMoney(product.regularPrice, currency)}
                </span>
              )}
            </div>

            {product.offers?.length > 0 && (
              <div className="mt-4 rounded-lg border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 p-3.5">
                <p className="text-xs font-semibold text-[#0F2A44] dark:text-sky-300">{product.offers[0].title}</p>
                <p className="mt-1 text-xs text-slate-700 dark:text-slate-300">{product.offers[0].description}</p>
              </div>
            )}

            <div className="mt-6 space-y-2.5">
              {alreadyOwned ? (
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'buyer' })}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-5 py-3 text-sm font-medium text-white hover:bg-emerald-700 transition-colors"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Already Owned — Go to Downloads
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => onBuyNow(product)}
                    className="w-full rounded-lg bg-[#1D4ED8] px-5 py-3 text-sm font-medium text-white hover:bg-blue-700 transition-colors"
                  >
                    Buy Now
                  </button>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => onAddToCart(product)}
                      className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                    >
                      <ShoppingBag className="h-4 w-4" />
                      {inCart ? 'Added to Cart' : 'Add to Cart'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleWishlist(product.id)}
                      aria-label="Toggle wishlist"
                      className="flex h-10 w-11 items-center justify-center rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:text-rose-600"
                    >
                      <Heart className={`h-4 w-4 ${wishlisted ? 'fill-rose-500 text-rose-500' : ''}`} />
                    </button>
                  </div>
                </>
              )}
            </div>

            {/* Metadata table */}
            <dl className="mt-6 grid grid-cols-2 gap-y-2.5 border-t border-slate-100 dark:border-slate-800 pt-5 text-xs">
              <dt className="text-slate-500 dark:text-slate-400">Format</dt>
              <dd className="text-right font-medium text-slate-900 dark:text-slate-100">{product.fileFormat}</dd>
              <dt className="text-slate-500 dark:text-slate-400">File Size</dt>
              <dd className="text-right font-medium text-slate-900 dark:text-slate-100 tabular-nums">{product.fileSize}</dd>
              {product.pageCount && (
                <>
                  <dt className="text-slate-500 dark:text-slate-400">Pages / Slides</dt>
                  <dd className="text-right font-medium text-slate-900 dark:text-slate-100 tabular-nums">{product.pageCount}</dd>
                </>
              )}
              {product.examination && (
                <>
                  <dt className="text-slate-500 dark:text-slate-400">Examination</dt>
                  <dd className="text-right font-medium text-slate-900 dark:text-slate-100">{product.examination}</dd>
                </>
              )}
              {product.course && (
                <>
                  <dt className="text-slate-500 dark:text-slate-400">Course</dt>
                  <dd className="text-right font-medium text-slate-900 dark:text-slate-100">{product.course}</dd>
                </>
              )}
            </dl>

            {/* Seller info */}
            <div className="mt-6 border-t border-slate-100 dark:border-slate-800 pt-5">
              <p className="text-xs text-slate-500 dark:text-slate-400">Published by</p>
              <div className="mt-1 flex items-center gap-1.5">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{product.sellerName}</p>
                {product.sellerVerified && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />}
              </div>
              {product.sellerHeadline && <p className="text-xs text-slate-500 dark:text-slate-400">{product.sellerHeadline}</p>}
            </div>

            <button
              type="button"
              onClick={() => setReportOpen(true)}
              className="mt-4 inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-rose-600 transition-colors"
            >
              <Flag className="h-3 w-3" /> Report an issue with this material
            </button>
          </div>
        </aside>
      </div>

      {/* Reviews */}
      <section className="mt-14 border-t border-slate-200 dark:border-slate-800 pt-10">
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <h2 className="font-display text-2xl font-bold text-[#0F2A44] dark:text-white">Ratings &amp; Reviews</h2>
            <div className="mt-5 space-y-4">
              {reviews.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">No reviews yet. Be the first to share feedback.</p>
              ) : (
                reviews.map((rev) => (
                  <div key={rev.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">{rev.user_name}</p>
                      <span className="font-mono text-xs text-amber-600 dark:text-amber-400 tabular-nums">
                        {'★'.repeat(rev.rating)} ({rev.rating}/5)
                      </span>
                    </div>
                    {rev.title && <p className="mt-1.5 text-sm font-medium text-slate-800 dark:text-slate-200">{rev.title}</p>}
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{rev.comment}</p>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="lg:col-span-5">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">Leave a Review</h3>
            <form onSubmit={(e) => void submitReview(e)} className="mt-4 space-y-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Rating</label>
                <select
                  value={reviewForm.rating}
                  onChange={(e) => setReviewForm({ ...reviewForm, rating: Number(e.target.value) })}
                  className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                >
                  <option value={5}>5 — Excellent</option>
                  <option value={4}>4 — Good</option>
                  <option value={3}>3 — Useful</option>
                  <option value={2}>2 — Needs improvement</option>
                  <option value={1}>1 — Poor</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Headline (optional)</label>
                <input
                  value={reviewForm.title}
                  onChange={(e) => setReviewForm({ ...reviewForm, title: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Comment</label>
                <textarea
                  rows={3}
                  required
                  value={reviewForm.comment}
                  onChange={(e) => setReviewForm({ ...reviewForm, comment: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
              {reviewMsg && <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">{reviewMsg}</p>}
              <button type="submit" className="rounded-lg bg-[#0F2A44] dark:bg-sky-600 px-4 py-2 text-sm font-medium text-white">
                Post Review
              </button>
            </form>
          </div>
        </div>
      </section>

      {/* Related Products */}
      {related.length > 0 && (
        <section className="mt-14 border-t border-slate-200 dark:border-slate-800 pt-10">
          <h2 className="font-display text-2xl font-bold text-[#0F2A44] dark:text-white">Related Study Materials</h2>
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((item) => (
              <ProductCard
                key={item.id}
                product={item}
                currency={currency}
                inCart={cartIds.includes(item.id)}
                wishlisted={wishlistIds.includes(item.id)}
                onOpen={(id) => onNavigate({ view: 'product', productId: id })}
                onAddToCart={onAddToCart}
                onToggleWishlist={onToggleWishlist}
              />
            ))}
          </div>
        </section>
      )}

      {/* Sample Preview Modal */}
      {sampleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4" role="dialog" aria-modal="true">
          <div className="max-h-[80vh] w-full max-w-2xl overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-3.5">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">{sampleModal.title}</h3>
              <button type="button" onClick={() => setSampleModal(null)} className="rounded-lg p-1 hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="h-4 w-4" />
              </button>
            </div>
            <pre className="overflow-auto p-5 font-mono text-xs leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
              {sampleModal.content}
            </pre>
          </div>
        </div>
      )}

      {/* Report Modal */}
      {reportOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4" role="dialog" aria-modal="true">
          <form onSubmit={(e) => void submitReport(e)} className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl space-y-4">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">Report Study Material</h3>
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            >
              <option>Incorrect or incomplete content</option>
              <option>Copyright infringement concern</option>
              <option>Misleading sample preview</option>
              <option>Corrupted file format</option>
            </select>
            {reportMsg && <p className="text-xs text-emerald-600">{reportMsg}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReportOpen(false)} className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-medium">Cancel</button>
              <button type="submit" className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-medium text-white">Submit Report</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
