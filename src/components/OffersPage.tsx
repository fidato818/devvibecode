import React, { useEffect, useState } from 'react';
import { Check, Copy, Tag } from 'lucide-react';
import { apiFetch, formatMoney } from '../lib/api.ts';
import type { AppRoute } from '../types.ts';

interface OfferRow {
  id: string;
  title: string;
  description: string;
  offer_type: string;
  buy_product_id: string;
  buy_product_title: string;
  buy_product_price: number;
  free_product_title: string | null;
  free_product_price: number | null;
  discount_percent: number | null;
}

interface CouponRow {
  code: string;
  type: string;
  value: number;
  min_order_amount: number;
}

interface Props {
  currency: string;
  onNavigate: (route: AppRoute) => void;
}

export const OffersPage: React.FC<Props> = ({ currency, onNavigate }) => {
  const [offers, setOffers] = useState<OfferRow[]>([]);
  const [coupons, setCoupons] = useState<CouponRow[]>([]);
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    void apiFetch<{ offers: OfferRow[]; coupons: CouponRow[] }>('/api/offers').then((res) => {
      setOffers(res.offers);
      setCoupons(res.coupons);
    });
  }, []);

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(code);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      // ignore
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-6">
        <h1 className="font-display text-3xl font-bold text-[#0F2A44] dark:text-white">Promotional Offers &amp; BOGO Bundles</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Every BOGO bonus and coupon discount is calculated and validated automatically by the backend checkout engine.
        </p>
      </div>

      <h2 className="mt-8 font-display text-xl font-bold text-slate-900 dark:text-white">Active Campaigns</h2>
      <div className="mt-4 grid gap-6 md:grid-cols-2">
        {offers.map((offer) => (
          <div key={offer.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col justify-between">
            <div>
              <p className="text-xs font-medium text-[#1D4ED8] dark:text-sky-400">
                {offer.offer_type === 'bogo' ? 'Buy One Get One Free' : `${offer.discount_percent}% Off Campaign`}
              </p>
              <h3 className="mt-1.5 text-lg font-semibold text-slate-900 dark:text-white">{offer.title}</h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{offer.description}</p>
              {offer.buy_product_title && (
                <div className="mt-4 border-t border-slate-100 dark:border-slate-800 pt-3 text-xs text-slate-600 dark:text-slate-400 space-y-1">
                  <p>
                    Qualifying item: <strong className="text-slate-900 dark:text-white">{offer.buy_product_title}</strong> ({formatMoney(offer.buy_product_price, currency)})
                  </p>
                  {offer.free_product_title && (
                    <p>
                      Free bonus: <strong className="text-emerald-700 dark:text-emerald-400">{offer.free_product_title}</strong> (worth {formatMoney(Number(offer.free_product_price || 0), currency)})
                    </p>
                  )}
                </div>
              )}
            </div>
            {offer.buy_product_id && (
              <button
                type="button"
                onClick={() => onNavigate({ view: 'product', productId: offer.buy_product_id })}
                className="mt-5 self-start rounded-lg bg-[#0F2A44] dark:bg-sky-600 px-4 py-2 text-xs font-medium text-white hover:bg-[#16395C] dark:hover:bg-sky-500"
              >
                View Qualifying Product
              </button>
            )}
          </div>
        ))}
      </div>

      <h2 className="mt-12 font-display text-xl font-bold text-slate-900 dark:text-white">Coupon Codes</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {coupons.map((cpn) => (
          <div key={cpn.code} className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <div>
              <div className="flex items-center gap-1.5 text-sm font-mono font-semibold text-[#0F2A44] dark:text-sky-400">
                <Tag className="h-3.5 w-3.5" />
                {cpn.code}
              </div>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                {cpn.type === 'percent' ? `${cpn.value}% off cart` : `${formatMoney(cpn.value, currency)} off cart`}
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                Min. order {formatMoney(cpn.min_order_amount, currency)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void copyCode(cpn.code)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {copied === cpn.code ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              {copied === cpn.code ? 'Copied' : 'Copy'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
