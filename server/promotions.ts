import { db, getSetting } from './db.ts';

export interface PricedLineItem {
  productId: string;
  sellerId: string;
  title: string;
  fileFormat: string;
  coverImage: string | null;
  regularPrice: number;
  unitPrice: number;
  discountAmount: number;
  finalPrice: number;
  isFreeBogo: boolean;
  offerId: string | null;
  offerTitle: string | null;
  commissionRate: number;
  commissionAmount: number;
  sellerEarning: number;
  alreadyOwned: boolean;
}

export interface CartCalculationResult {
  items: PricedLineItem[];
  freeGiftItems: PricedLineItem[];
  subtotal: number;
  productDiscountTotal: number;
  bogoDiscountTotal: number;
  couponDiscountTotal: number;
  couponCode: string | null;
  couponError: string | null;
  appliedOffers: Array<{ id: string; title: string; description: string; savings: number }>;
  totalAmount: number;
  currency: string;
}

export function getEffectiveCommissionRate(sellerId: string, categoryId: string | null): number {
  const sellerProfile = db
    .prepare('SELECT commission_override FROM seller_profiles WHERE user_id = ?')
    .get(sellerId) as { commission_override: number | null } | undefined;
  if (sellerProfile && typeof sellerProfile.commission_override === 'number') {
    return sellerProfile.commission_override;
  }
  if (categoryId) {
    const category = db
      .prepare('SELECT commission_override FROM categories WHERE id = ?')
      .get(categoryId) as { commission_override: number | null } | undefined;
    if (category && typeof category.commission_override === 'number') {
      return category.commission_override;
    }
  }
  const globalRate = Number(getSetting('global_commission_percent', '10'));
  return Number.isFinite(globalRate) ? globalRate : 10;
}

export function getOwnedProductIds(userId: string | null): Set<string> {
  if (!userId) return new Set();
  const rows = db
    .prepare(
      `SELECT DISTINCT oi.product_id
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       WHERE o.buyer_id = ? AND o.payment_status = 'paid'`
    )
    .all(userId) as Array<{ product_id: string }>;
  return new Set(rows.map((r) => r.product_id));
}

export function calculateCartPricing(
  productIds: string[],
  couponCodeInput: string | null | undefined,
  buyerId: string | null
): CartCalculationResult {
  const currency = getSetting('currency_symbol', 'Rs');
  const uniqueIds = Array.from(new Set(productIds.filter((id) => typeof id === 'string' && id.trim().length > 0)));
  const ownedIds = getOwnedProductIds(buyerId);
  const nowIso = new Date().toISOString();

  const items: PricedLineItem[] = [];
  let subtotal = 0;
  let productDiscountTotal = 0;

  for (const pid of uniqueIds) {
    const product = db
      .prepare(
        `SELECT id, seller_id, title, file_format, cover_image, category_id, regular_price, discount_price, status
         FROM products WHERE id = ? AND status = 'published'`
      )
      .get(pid) as
      | {
          id: string;
          seller_id: string;
          title: string;
          file_format: string;
          cover_image: string | null;
          category_id: string | null;
          regular_price: number;
          discount_price: number | null;
          status: string;
        }
      | undefined;
    if (!product) continue;

    const unitPrice =
      product.discount_price !== null && product.discount_price < product.regular_price
        ? Number(product.discount_price)
        : Number(product.regular_price);
    const prodDiscount = Math.max(0, Number(product.regular_price) - unitPrice);
    const rate = getEffectiveCommissionRate(product.seller_id, product.category_id);

    subtotal += unitPrice;
    productDiscountTotal += prodDiscount;

    items.push({
      productId: product.id,
      sellerId: product.seller_id,
      title: product.title,
      fileFormat: product.file_format,
      coverImage: product.cover_image,
      regularPrice: Number(product.regular_price),
      unitPrice,
      discountAmount: 0,
      finalPrice: unitPrice,
      isFreeBogo: false,
      offerId: null,
      offerTitle: null,
      commissionRate: rate,
      commissionAmount: 0,
      sellerEarning: 0,
      alreadyOwned: ownedIds.has(product.id),
    });
  }

  // Evaluate active BOGO and promotional offers
  const activeOffers = db
    .prepare(
      `SELECT * FROM promotional_offers
       WHERE status = 'active'
         AND (starts_at IS NULL OR starts_at <= ?)
         AND (ends_at IS NULL OR ends_at >= ?)`
    )
    .all(nowIso, nowIso) as Array<{
    id: string;
    title: string;
    description: string;
    offer_type: string;
    buy_product_id: string | null;
    free_product_id: string | null;
    category_id: string | null;
    discount_percent: number | null;
    discount_fixed: number | null;
  }>;

  const cartIds = new Set(items.map((i) => i.productId));
  const freeGiftItems: PricedLineItem[] = [];
  const appliedOffers: Array<{ id: string; title: string; description: string; savings: number }> = [];
  let bogoDiscountTotal = 0;

  for (const offer of activeOffers) {
    if (offer.offer_type === 'bogo' && offer.buy_product_id && offer.free_product_id) {
      if (!cartIds.has(offer.buy_product_id)) continue;

      const existingGiftInCart = items.find((i) => i.productId === offer.free_product_id && !i.isFreeBogo);
      if (existingGiftInCart) {
        const saved = existingGiftInCart.unitPrice;
        existingGiftInCart.discountAmount = saved;
        existingGiftInCart.finalPrice = 0;
        existingGiftInCart.isFreeBogo = true;
        existingGiftInCart.offerId = offer.id;
        existingGiftInCart.offerTitle = offer.title;
        bogoDiscountTotal += saved;
        appliedOffers.push({
          id: offer.id,
          title: offer.title,
          description: offer.description,
          savings: saved,
        });
      } else {
        const freeProduct = db
          .prepare(
            `SELECT id, seller_id, title, file_format, cover_image, category_id, regular_price, discount_price
             FROM products WHERE id = ? AND status = 'published'`
          )
          .get(offer.free_product_id) as
          | {
              id: string;
              seller_id: string;
              title: string;
              file_format: string;
              cover_image: string | null;
              category_id: string | null;
              regular_price: number;
              discount_price: number | null;
            }
          | undefined;
        if (freeProduct) {
          const val =
            freeProduct.discount_price !== null && freeProduct.discount_price < freeProduct.regular_price
              ? Number(freeProduct.discount_price)
              : Number(freeProduct.regular_price);
          freeGiftItems.push({
            productId: freeProduct.id,
            sellerId: freeProduct.seller_id,
            title: freeProduct.title,
            fileFormat: freeProduct.file_format,
            coverImage: freeProduct.cover_image,
            regularPrice: Number(freeProduct.regular_price),
            unitPrice: val,
            discountAmount: val,
            finalPrice: 0,
            isFreeBogo: true,
            offerId: offer.id,
            offerTitle: offer.title,
            commissionRate: getEffectiveCommissionRate(freeProduct.seller_id, freeProduct.category_id),
            commissionAmount: 0,
            sellerEarning: 0,
            alreadyOwned: ownedIds.has(freeProduct.id),
          });
          appliedOffers.push({
            id: offer.id,
            title: offer.title,
            description: offer.description,
            savings: val,
          });
        }
      }
    } else if (offer.offer_type === 'percentage' && offer.discount_percent && offer.buy_product_id) {
      const target = items.find((i) => i.productId === offer.buy_product_id && !i.isFreeBogo);
      if (target) {
        const off = Math.round(((target.finalPrice * offer.discount_percent) / 100) * 100) / 100;
        target.discountAmount += off;
        target.finalPrice = Math.max(0, target.finalPrice - off);
        target.offerId = offer.id;
        target.offerTitle = offer.title;
        bogoDiscountTotal += off;
        appliedOffers.push({ id: offer.id, title: offer.title, description: offer.description, savings: off });
      }
    }
  }

  const netBeforeCoupon = Math.max(0, items.reduce((acc, i) => acc + i.finalPrice, 0));

  // Evaluate coupon
  let couponCode: string | null = null;
  let couponError: string | null = null;
  let couponDiscountTotal = 0;

  if (couponCodeInput && couponCodeInput.trim()) {
    const normalized = couponCodeInput.trim().toUpperCase();
    const coupon = db.prepare('SELECT * FROM coupons WHERE UPPER(code) = ?').get(normalized) as
      | {
          id: string;
          code: string;
          type: string;
          value: number;
          min_order_amount: number;
          max_uses: number | null;
          used_count: number;
          starts_at: string | null;
          ends_at: string | null;
          is_active: number;
        }
      | undefined;

    if (!coupon || !coupon.is_active) {
      couponError = 'Invalid or inactive coupon code.';
    } else if (coupon.starts_at && coupon.starts_at > nowIso) {
      couponError = 'This coupon is not active yet.';
    } else if (coupon.ends_at && coupon.ends_at < nowIso) {
      couponError = 'This coupon has expired.';
    } else if (coupon.max_uses !== null && coupon.used_count >= coupon.max_uses) {
      couponError = 'This coupon has reached its usage limit.';
    } else if (netBeforeCoupon < coupon.min_order_amount) {
      couponError = `Minimum order of ${currency} ${coupon.min_order_amount} required for ${coupon.code}.`;
    } else {
      couponCode = coupon.code;
      if (coupon.type === 'percent') {
        couponDiscountTotal = Math.round(((netBeforeCoupon * coupon.value) / 100) * 100) / 100;
      } else {
        couponDiscountTotal = Math.min(netBeforeCoupon, Number(coupon.value));
      }
    }
  }

  // Distribute coupon discount proportionally & compute commissions
  const payableItems = items.filter((i) => i.finalPrice > 0);
  let remainingCoupon = couponDiscountTotal;
  payableItems.forEach((item, idx) => {
    let share = 0;
    if (netBeforeCoupon > 0 && couponDiscountTotal > 0) {
      if (idx === payableItems.length - 1) {
        share = remainingCoupon;
      } else {
        share = Math.round(((item.finalPrice / netBeforeCoupon) * couponDiscountTotal) * 100) / 100;
        remainingCoupon = Math.round((remainingCoupon - share) * 100) / 100;
      }
    }
    item.discountAmount = Math.round((item.discountAmount + share) * 100) / 100;
    item.finalPrice = Math.max(0, Math.round((item.finalPrice - share) * 100) / 100);
    item.commissionAmount = Math.round(((item.finalPrice * item.commissionRate) / 100) * 100) / 100;
    item.sellerEarning = Math.round((item.finalPrice - item.commissionAmount) * 100) / 100;
  });

  const totalAmount = Math.max(0, Math.round((netBeforeCoupon - couponDiscountTotal) * 100) / 100);

  return {
    items,
    freeGiftItems,
    subtotal: Math.round(subtotal * 100) / 100,
    productDiscountTotal: Math.round(productDiscountTotal * 100) / 100,
    bogoDiscountTotal: Math.round(bogoDiscountTotal * 100) / 100,
    couponDiscountTotal: Math.round(couponDiscountTotal * 100) / 100,
    couponCode,
    couponError,
    appliedOffers,
    totalAmount,
    currency,
  };
}
