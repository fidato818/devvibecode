import React, { useState } from 'react';
import { BookOpen, Heart, ShoppingBag, Star } from 'lucide-react';
import { formatMoney } from '../lib/api.ts';
import type { Product } from '../types.ts';

interface Props {
  product: Product;
  currency?: string;
  inCart?: boolean;
  wishlisted?: boolean;
  onOpen: (productId: string) => void;
  onAddToCart: (product: Product) => void;
  onToggleWishlist?: (productId: string) => void;
}

export const ProductCard: React.FC<Props> = ({
  product,
  currency = 'Rs',
  inCart = false,
  wishlisted = false,
  onOpen,
  onAddToCart,
  onToggleWishlist,
}) => {
  const [imgError, setImgError] = useState(false);
  const hasDiscount = product.discountPrice !== null && product.discountPrice < product.regularPrice;
  const hasBogo = product.offers?.some((o) => o.offer_type === 'bogo');

  return (
    <article className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
      <button
        type="button"
        onClick={() => onOpen(product.id)}
        className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100 dark:bg-slate-800 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
      >
        {product.coverImage && !imgError ? (
          <img
            src={product.coverImage}
            alt={product.title}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-sky-50 dark:from-slate-800 dark:to-slate-900 p-6 text-center">
            <BookOpen className="h-8 w-8 text-[#0F2A44] dark:text-sky-400" />
            <p className="mt-2 text-xs font-medium text-slate-600 dark:text-slate-300 line-clamp-2">{product.subjectName || product.materialType}</p>
          </div>
        )}
        {hasBogo && (
          <span className="absolute bottom-2.5 left-2.5 rounded-md bg-[#0F2A44]/90 px-2 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
            BOGO Free Bonus Included
          </span>
        )}
        {onToggleWishlist && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleWishlist(product.id);
            }}
            aria-label={wishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
            className="absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 dark:bg-slate-900/90 text-slate-700 dark:text-slate-200 shadow-sm hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
          >
            <Heart className={`h-4 w-4 ${wishlisted ? 'fill-rose-500 text-rose-500' : ''}`} />
          </button>
        )}
      </button>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
          <span className="truncate">{product.subjectName || product.categoryName}</span>
          <span aria-hidden="true">·</span>
          <span className="whitespace-nowrap">{product.fileFormat}</span>
          {product.pageCount ? (
            <>
              <span aria-hidden="true">·</span>
              <span className="whitespace-nowrap tabular-nums">{product.pageCount} pp</span>
            </>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => onOpen(product.id)}
          className="mt-1.5 text-left text-[15px] font-semibold leading-snug text-slate-900 dark:text-slate-100 hover:text-[#1D4ED8] dark:hover:text-sky-400 transition-colors line-clamp-2"
        >
          {product.title}
        </button>

        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate">
          By {product.sellerName}
        </p>

        <div className="mt-auto pt-4 flex items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800">
          <div>
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-[15px] font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                {formatMoney(product.effectivePrice, currency)}
              </span>
              {hasDiscount && (
                <span className="font-mono text-xs text-slate-400 line-through tabular-nums">
                  {formatMoney(product.regularPrice, currency)}
                </span>
              )}
            </div>
            <div className="mt-0.5 flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
              <span>{product.ratingAvg > 0 ? product.ratingAvg.toFixed(1) : 'New'}</span>
              {product.salesCount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{product.salesCount} sold</span>
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onAddToCart(product)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              inCart
                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                : 'bg-[#0F2A44] dark:bg-sky-600 text-white hover:bg-[#16395C] dark:hover:bg-sky-500'
            }`}
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            {inCart ? 'In Cart' : 'Add'}
          </button>
        </div>
      </div>
    </article>
  );
};
