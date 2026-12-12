import React from 'react';
import { Gift, ShoppingBag, Trash2, X } from 'lucide-react';
import { formatMoney } from '../lib/api.ts';
import type { CartCalculation } from '../types.ts';

interface Props {
  open: boolean;
  calculation: CartCalculation | null;
  loading: boolean;
  couponInput: string;
  onCouponInputChange: (val: string) => void;
  onApplyCoupon: () => void;
  onRemoveItem: (productId: string) => void;
  onClose: () => void;
  onProceedToCheckout: () => void;
}

export const CartDrawer: React.FC<Props> = ({
  open,
  calculation,
  loading,
  couponInput,
  onCouponInputChange,
  onApplyCoupon,
  onRemoveItem,
  onClose,
  onProceedToCheckout,
}) => {
  if (!open) return null;
  const currency = calculation?.currency || 'Rs';
  const hasItems = (calculation?.items.length || 0) > 0;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/50" role="dialog" aria-modal="true" aria-label="Shopping cart">
      <div className="flex h-full w-full max-w-md flex-col border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2">
            <ShoppingBag className="h-4 w-4 text-[#0F2A44] dark:text-sky-400" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">Shopping Cart</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close cart"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {loading && !hasItems ? (
            <p className="text-sm text-slate-500">Calculating prices and active offers...</p>
          ) : !hasItems ? (
            <div className="py-16 text-center">
              <ShoppingBag className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-700" />
              <p className="mt-3 text-sm font-medium text-slate-900 dark:text-white">Your cart is empty</p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Add study packs from any tutor to check out in one order.</p>
            </div>
          ) : (
            <>
              {calculation!.items.map((item) => (
                <div key={item.productId} className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-800 p-3.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white line-clamp-2">{item.title}</p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {item.fileFormat}
                      {item.alreadyOwned && ' · Already owned in your library'}
                    </p>
                    {item.offerTitle && (
                      <p className="mt-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">{item.offerTitle}</p>
                    )}
                    <div className="mt-2 flex items-baseline gap-2 font-mono text-xs tabular-nums">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {item.isFreeBogo ? 'FREE' : formatMoney(item.finalPrice, currency)}
                      </span>
                      {(item.discountAmount > 0 || item.isFreeBogo) && (
                        <span className="text-slate-400 line-through">{formatMoney(item.unitPrice, currency)}</span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveItem(item.productId)}
                    aria-label={`Remove ${item.title}`}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}

              {/* Auto-attached BOGO Free Gifts */}
              {calculation!.freeGiftItems.map((gift) => (
                <div key={`gift-${gift.productId}`} className="flex items-start gap-3 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 p-3.5">
                  <Gift className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">Included FREE (BOGO Bonus)</p>
                    <p className="mt-0.5 text-sm font-medium text-slate-900 dark:text-white">{gift.title}</p>
                    <p className="mt-0.5 font-mono text-xs text-emerald-700 dark:text-emerald-400 tabular-nums">
                      FREE · value {formatMoney(gift.unitPrice, currency)}
                    </p>
                  </div>
                </div>
              ))}

              {/* Coupon Box */}
              <div className="border-t border-slate-200 dark:border-slate-800 pt-4">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Promo / Coupon Code</label>
                <div className="mt-1.5 flex gap-2">
                  <input
                    value={couponInput}
                    onChange={(e) => onCouponInputChange(e.target.value.toUpperCase())}
                    placeholder="e.g. WELCOME10"
                    className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono text-xs uppercase text-slate-900 dark:text-slate-100 focus:border-[#1D4ED8] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={onApplyCoupon}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    Apply
                  </button>
                </div>
                {calculation?.couponError && (
                  <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">{calculation.couponError}</p>
                )}
                {calculation?.couponCode && (
                  <p className="mt-1.5 text-xs text-emerald-700 dark:text-emerald-400">
                    Coupon <strong>{calculation.couponCode}</strong> applied!
                  </p>
                )}
              </div>
            </>
          )}
        </div>

        {hasItems && calculation && (
          <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-5 space-y-3">
            <div className="space-y-1.5 text-xs tabular-nums">
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>Subtotal</span>
                <span className="font-mono">{formatMoney(calculation.subtotal, currency)}</span>
              </div>
              {calculation.bogoDiscountTotal > 0 && (
                <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                  <span>Offer / BOGO savings</span>
                  <span className="font-mono">-{formatMoney(calculation.bogoDiscountTotal, currency)}</span>
                </div>
              )}
              {calculation.couponDiscountTotal > 0 && (
                <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                  <span>Coupon ({calculation.couponCode})</span>
                  <span className="font-mono">-{formatMoney(calculation.couponDiscountTotal, currency)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-slate-200 dark:border-slate-800 pt-2 text-sm font-semibold text-slate-900 dark:text-white">
                <span>Total Payable</span>
                <span className="font-mono">{formatMoney(calculation.totalAmount, currency)}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={onProceedToCheckout}
              className="w-full rounded-lg bg-[#1D4ED8] py-3 text-sm font-medium text-white hover:bg-blue-700 transition-colors"
            >
              Proceed to Checkout
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
