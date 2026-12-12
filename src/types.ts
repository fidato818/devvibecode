export interface User {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  bio: string | null;
  status: string;
  roles: string[];
  sellerProfile: SellerProfile | null;
}

export interface SellerProfile {
  user_id: string;
  display_name: string;
  headline: string;
  bio: string;
  expertise: string;
  subjects: string;
  education_level: string;
  contact_email: string;
  status: string;
  verified: number;
  full_name?: string;
  product_count?: number;
  total_sales?: number;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
}

export interface Subject {
  id: string;
  name: string;
  slug: string;
  category_id: string;
}

export interface EducationLevel {
  id: string;
  name: string;
  slug: string;
  sort_order: number;
}

export interface ProductSample {
  id: string;
  original_name: string;
  mime_type: string | null;
  size_bytes: number;
  caption: string;
}

export interface ProductOffer {
  id: string;
  title: string;
  description: string;
  offer_type: string;
  buy_product_id: string;
  free_product_id: string | null;
  free_product_title?: string | null;
  free_product_price?: number | null;
  discount_percent?: number | null;
  discount_fixed?: number | null;
}

export interface Product {
  id: string;
  sellerId: string;
  sellerName: string;
  sellerHeadline: string;
  sellerVerified: boolean;
  title: string;
  shortDescription: string;
  description: string;
  categoryId: string | null;
  categoryName: string;
  subjectId: string | null;
  subjectName: string;
  educationLevelId: string | null;
  educationLevelName: string;
  classGrade: string;
  university: string;
  examination: string;
  board: string;
  course: string;
  topic: string;
  materialType: string;
  fileFormat: string;
  fileSize: string;
  pageCount: number | null;
  regularPrice: number;
  discountPrice: number | null;
  effectivePrice: number;
  coverImage: string | null;
  status: string;
  rejectionReason: string | null;
  isFeatured: boolean;
  isTrending: boolean;
  salesCount: number;
  ratingAvg: number;
  ratingCount: number;
  createdAt: string;
  samples: ProductSample[];
  offers: ProductOffer[];
}

export interface Review {
  id: string;
  rating: number;
  title: string | null;
  comment: string;
  created_at: string;
  user_name: string;
}

export interface CartCalculation {
  items: Array<{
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
  }>;
  freeGiftItems: Array<{
    productId: string;
    title: string;
    fileFormat: string;
    unitPrice: number;
    finalPrice: number;
    offerTitle: string | null;
    alreadyOwned: boolean;
  }>;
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

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  category: string;
  link: string | null;
  is_read: number;
  created_at: string;
}

export interface MetaResponse {
  categories: Category[];
  subjects: Subject[];
  educationLevels: EducationLevel[];
  settings: {
    currency: string;
    globalCommissionPercent: number;
    minPayoutAmount: number;
    maxDownloadLimit: number;
    payoutSchedule: string;
    platformName: string;
  };
  paymentProviders: Array<{ id: string; configured: boolean; mode: string }>;
}

export type AppRoute =
  | { view: 'home' }
  | { view: 'marketplace'; query?: string; category?: string; subject?: string; sort?: string }
  | { view: 'product'; productId: string }
  | { view: 'offers' }
  | { view: 'checkout' }
  | { view: 'buyer' }
  | { view: 'seller' }
  | { view: 'admin' };
