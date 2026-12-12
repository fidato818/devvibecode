import React, { useState } from 'react';
import { CheckCircle2, CreditCard, Gift, Lock, ShieldAlert } from 'lucide-react';
import { apiFetch, formatMoney } from '../lib/api.ts';
import type { AppRoute, CartCalculation, User } from '../types.ts';

interface Props {
  user: User | null;
  cartIds: string[];
  couponCode: string;
  calculation: CartCalculation | null;
  onOrderSuccess: () => void;
  onNavigate: (route: AppRoute) => void;
  onRequireAuth: () => void;
}

export const CheckoutPage: React.FC<Props> = ({
  user,
  cartIds,
  couponCode,
  calculation,
  onOrderSuccess,
  onNavigate,
  onRequireAuth,
}) => {
  const [provider, setProvider] = useState<'mock' | 'stripe' | 'paypal'>('mock');
  const [simulatedOutcome, setSimulatedOutcome] = useState<'success' | 'failed'>('success');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<{
    orderNumber: string;
    totalAmount: number;
    currency: string;
    paymentRef: string;
    paymentMessage: string;
    simulated: boolean;
  } | null>(null);

  const currency = calculation?.currency || 'Rs';

  const handleCheckout = async () => {
    if (!user) {
      onRequireAuth();
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const res = await apiFetch<{
        order: {
          orderNumber: string;
          totalAmount: number;
          currency: string;
          paymentRef: string;
          paymentMessage: string;
          simulated: boolean;
        };
      }>('/api/orders/checkout', {
        method: 'POST',
        body: JSON.stringify({
          productIds: cartIds,
          couponCode: couponCode || null,
          paymentProvider: provider,
          simulatedOutcome,
        }),
      });
      setConfirmedOrder(res.order);
      onOrderSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout failed.');
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmedOrder) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 p-8 text-center">
          <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600 dark:text-emerald-400" />
          <h1 className="mt-4 font-display text-2xl font-bold text-slate-900 dark:text-white">Order Confirmed</h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            Order <strong className="font-mono">{confirmedOrder.orderNumber}</strong> has been verified by the backend.
          </p>

          <dl className="mx-auto mt-6 max-w-sm space-y-2 rounded-lg border border-slate-200 dark:border-slate-800 p-4 text-left text-xs tabular-nums">
            <div className="flex justify-between">
              <dt className="text-slate-500">Total Paid</dt>
              <dd className="font-mono font-semibold text-slate-900 dark:text-white">{formatMoney(confirmedOrder.totalAmount, confirmedOrder.currency)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Reference</dt>
              <dd className="font-mono text-slate-700 dark:text-slate-300">{confirmedOrder.paymentRef}</dd>
            </div>
          </dl>

          <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">{confirmedOrder.paymentMessage}</p>

          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate({ view: 'buyer' })}
              className="rounded-lg bg-[#0F2A44] dark:bg-sky-600 px-6 py-2.5 text-sm font-medium text-white hover:bg-[#16395C] dark:hover:bg-sky-500"
            >
              Open My Downloads Library
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ view: 'marketplace' })}
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-6 py-2.5 text-sm font-medium text-slate-800 dark:text-slate-100"
            >
              Continue Browsing
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!calculation || calculation.items.length === 0) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <p className="text-lg font-semibold text-slate-900 dark:text-white">No items in checkout</p>
        <button
          type="button"
          onClick={() => onNavigate({ view: 'marketplace' })}
          className="mt-4 rounded-lg bg-[#0F2A44] px-5 py-2 text-sm text-white"
        >
          Browse Marketplace
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="font-display text-3xl font-bold text-[#0F2A44] dark:text-white">Secure Checkout</h1>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
        Prices, BOGO bonuses, coupons, and seller commissions are calculated on the server.
      </p>

      <div className="mt-8 grid gap-8 lg:grid-cols-12">
        {/* Payment Adapter Section */}
        <div className="lg:col-span-7 space-y-5">
          {!user && (
            <div className="flex items-center justify-between gap-4 rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800 p-4">
              <p className="text-xs text-amber-900 dark:text-amber-200">Sign in to bind this order and downloads to your account.</p>
              <button
                type="button"
                onClick={onRequireAuth}
                className="rounded-lg bg-amber-700 px-3.5 py-1.5 text-xs font-medium text-white whitespace-nowrap shrink-0"
              >
                Sign In
              </button>
            </div>
          )}

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <div className="flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-[#0F2A44] dark:text-sky-400" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">Payment Provider Adapter</h2>
            </div>

            <div className="mt-4 space-y-2.5">
              <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 dark:border-slate-700 p-3.5">
                <input type="radio" name="provider" checked={provider === 'mock'} onChange={() => setProvider('mock')} className="mt-1" />
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">Mock Payment Simulator (Development Mode)</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Verifies orders locally on the Express backend without charging real cards.</p>
                </div>
              </label>

              <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 dark:border-slate-700 p-3.5 opacity-80">
                <input type="radio" name="provider" checked={provider === 'stripe'} onChange={() => setProvider('stripe')} className="mt-1" />
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">Stripe (Production Adapter)</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Requires STRIPE_SECRET_KEY and webhook configuration.</p>
                </div>
              </label>

              <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 dark:border-slate-700 p-3.5 opacity-80">
                <input type="radio" name="provider" checked={provider === 'paypal'} onChange={() => setProvider('paypal')} className="mt-1" />
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">PayPal (Production Adapter)</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Requires PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET.</p>
                </div>
              </label>
            </div>

            {provider === 'mock' && (
              <div className="mt-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4">
                <p className="text-xs font-medium text-slate-700 dark:text-slate-300">Simulated Gateway Outcome (for QA testing)</p>
                <div className="mt-2 flex gap-4 text-xs">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input type="radio" checked={simulatedOutcome === 'success'} onChange={() => setSimulatedOutcome('success')} />
                    Approve payment
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input type="radio" checked={simulatedOutcome === 'failed'} onChange={() => setSimulatedOutcome('failed')} />
                    Simulate decline
                  </label>
                </div>
              </div>
            )}
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-300 bg-rose-50 dark:bg-rose-950/30 dark:border-rose-800 p-4 text-xs text-rose-700 dark:text-rose-300">
              <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Order Summary */}
        <aside className="lg:col-span-5">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">Order Summary</h2>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {calculation.items.map((item) => (
                <div key={item.productId} className="flex justify-between gap-3 py-2.5 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900 dark:text-white truncate">{item.title}</p>
                    <p className="text-xs text-slate-500">{item.alreadyOwned ? 'Already owned' : item.fileFormat}</p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-slate-900 dark:text-white whitespace-nowrap tabular-nums">
                    {item.isFreeBogo ? 'FREE' : formatMoney(item.finalPrice, currency)}
                  </span>
                </div>
              ))}
              {calculation.freeGiftItems.map((gift) => (
                <div key={`g-${gift.productId}`} className="flex justify-between gap-3 py-2.5 text-sm text-emerald-700 dark:text-emerald-400">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Gift className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate font-medium">{gift.title}</span>
                  </div>
                  <span className="font-mono text-xs font-semibold whitespace-nowrap">FREE</span>
                </div>
              ))}
            </div>

            <div className="space-y-1.5 border-t border-slate-200 dark:border-slate-800 pt-4 text-xs tabular-nums">
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>Subtotal</span>
                <span className="font-mono">{formatMoney(calculation.subtotal, currency)}</span>
              </div>
              {calculation.bogoDiscountTotal > 0 && (
                <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                  <span>BOGO / Offer Discount</span>
                  <span className="font-mono">-{formatMoney(calculation.bogoDiscountTotal, currency)}</span>
                </div>
              )}
              {calculation.couponDiscountTotal > 0 && (
                <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                  <span>Coupon ({calculation.couponCode})</span>
                  <span className="font-mono">-{formatMoney(calculation.couponDiscountTotal, currency)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-slate-200 dark:border-slate-800 pt-2 text-base font-bold text-[#0F2A44] dark:text-white">
                <span>Total Payable</span>
                <span className="font-mono">{formatMoney(calculation.totalAmount, currency)}</span>
              </div>
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleCheckout()}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#1D4ED8] py-3 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60 transition-colors"
            >
              <Lock className="h-4 w-4" />
              {submitting ? 'Verifying Payment...' : `Pay ${formatMoney(calculation.totalAmount, currency)}`}
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
};
