/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { AdminDashboard } from './components/AdminDashboard.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { BuyerDashboard } from './components/BuyerDashboard.tsx';
import { CartDrawer } from './components/CartDrawer.tsx';
import { CheckoutPage } from './components/CheckoutPage.tsx';
import { Footer } from './components/Footer.tsx';
import { LandingPage } from './components/LandingPage.tsx';
import { MarketplacePage } from './components/MarketplacePage.tsx';
import { Navbar } from './components/Navbar.tsx';
import { NotificationDrawer } from './components/NotificationDrawer.tsx';
import { OffersPage } from './components/OffersPage.tsx';
import { OfflineIndicator } from './components/OfflineIndicator.tsx';
import { ProductDetailPage } from './components/ProductDetailPage.tsx';
import { SellerDashboard } from './components/SellerDashboard.tsx';
import { apiFetch, setAuthToken } from './lib/api.ts';
import { cacheGet, cacheSet, loadLocalCart, saveLocalCart } from './lib/offline.ts';
import type {
  AppRoute,
  CartCalculation,
  MetaResponse,
  NotificationItem,
  Product,
  SellerProfile,
  User,
} from './types.ts';

export default function App() {
  const [route, setRoute] = useState<AppRoute>({ view: 'home' });
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('mpt_theme') === 'dark';
    } catch {
      return false;
    }
  });

  const [meta, setMeta] = useState<MetaResponse | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [sellers, setSellers] = useState<SellerProfile[]>([]);

  const [user, setUser] = useState<User | null>(null);
  const [authOpen, setAuthOpen] = useState(false);

  const [cartIds, setCartIds] = useState<string[]>(() => loadLocalCart());
  const [cartOpen, setCartOpen] = useState(false);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState('');
  const [cartCalc, setCartCalc] = useState<CartCalculation | null>(null);
  const [cartLoading, setCartLoading] = useState(false);

  const [wishlistIds, setWishlistIds] = useState<string[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifOpen, setNotifOpen] = useState(false);

  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 2800);
  };

  // Sync Tailwind v4 class-based dark mode
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem('mpt_theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [darkMode]);

  // Load initial catalog metadata, featured products, and sellers (with IndexedDB offline cache fallback)
  useEffect(() => {
    const bootstrap = async () => {
      try {
        const [metaRes, prodRes, sellerRes] = await Promise.all([
          apiFetch<MetaResponse>('/api/meta'),
          apiFetch<{ items: Product[] }>('/api/products?limit=24'),
          apiFetch<{ sellers: SellerProfile[] }>('/api/sellers'),
        ]);
        setMeta(metaRes);
        setProducts(prodRes.items);
        setSellers(sellerRes.sellers);
        void cacheSet('mpt_meta', metaRes);
        void cacheSet('mpt_home_products', prodRes.items);
        void cacheSet('mpt_sellers', sellerRes.sellers);
      } catch {
        const [cMeta, cProd, cSellers] = await Promise.all([
          cacheGet<MetaResponse>('mpt_meta'),
          cacheGet<Product[]>('mpt_home_products'),
          cacheGet<SellerProfile[]>('mpt_sellers'),
        ]);
        if (cMeta) setMeta(cMeta);
        if (cProd) setProducts(cProd);
        if (cSellers) setSellers(cSellers);
      }
    };
    void bootstrap();
  }, []);

  // Load notifications & wishlist whenever user changes
  const refreshNotifications = async () => {
    if (!user) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }
    try {
      const res = await apiFetch<{ items: NotificationItem[]; unreadCount: number }>('/api/notifications');
      setNotifications(res.items);
      setUnreadCount(res.unreadCount);
    } catch {
      // ignore offline
    }
  };

  useEffect(() => {
    void refreshNotifications();
    if (user) {
      void apiFetch<{ wishlist: Product[] }>('/api/buyer/dashboard')
        .then((res) => setWishlistIds(res.wishlist.map((w) => w.id)))
        .catch(() => undefined);
    } else {
      setWishlistIds([]);
    }
  }, [user?.id]);

  // Persist cart locally & recalculate prices/BOGO/coupons via backend
  useEffect(() => {
    saveLocalCart(cartIds);
    if (cartIds.length === 0) {
      setCartCalc(null);
      return;
    }
    let cancelled = false;
    const calc = async () => {
      setCartLoading(true);
      try {
        const res = await apiFetch<CartCalculation>('/api/cart/calculate', {
          method: 'POST',
          body: JSON.stringify({ productIds: cartIds, couponCode: appliedCoupon || null }),
        });
        if (!cancelled) setCartCalc(res);
      } catch {
        // Leave previous calculation if offline
      } finally {
        if (!cancelled) setCartLoading(false);
      }
    };
    void calc();
    return () => {
      cancelled = true;
    };
  }, [cartIds, appliedCoupon, user?.id]);

  const navigate = (next: AppRoute) => {
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAddToCart = (product: Product) => {
    if (cartIds.includes(product.id)) {
      setCartOpen(true);
      return;
    }
    setCartIds((prev) => [...prev, product.id]);
    showToast(`Added "${product.title}" to cart.`);
  };

  const handleBuyNow = (product: Product) => {
    if (!cartIds.includes(product.id)) {
      setCartIds((prev) => [...prev, product.id]);
    }
    navigate({ view: 'checkout' });
  };

  const handleRemoveFromCart = (productId: string) => {
    setCartIds((prev) => prev.filter((id) => id !== productId));
  };

  const handleToggleWishlist = async (productId: string) => {
    if (!user) {
      setAuthOpen(true);
      return;
    }
    try {
      const res = await apiFetch<{ saved: boolean }>('/api/wishlist/toggle', {
        method: 'POST',
        body: JSON.stringify({ productId }),
      });
      setWishlistIds((prev) => (res.saved ? Array.from(new Set([...prev, productId])) : prev.filter((id) => id !== productId)));
      showToast(res.saved ? 'Saved to wishlist.' : 'Removed from wishlist.');
    } catch {
      showToast('Could not update wishlist while offline.');
    }
  };

  const handleOrderSuccess = () => {
    setCartIds([]);
    setCouponInput('');
    setAppliedCoupon('');
    setCartCalc(null);
    void refreshNotifications();
    // Refresh public product sales counts
    void apiFetch<{ items: Product[] }>('/api/products?limit=24')
      .then((res) => setProducts(res.items))
      .catch(() => undefined);
  };

  const handleLogout = async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
    setAuthToken(null);
    setUser(null);
    setNotifications([]);
    setUnreadCount(0);
    navigate({ view: 'home' });
    showToast('Signed out.');
  };

  const currency = meta?.settings.currency || 'Rs';

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 transition-colors">
      <Navbar
        route={route}
        user={user}
        cartCount={cartIds.length}
        unreadNotifications={unreadCount}
        darkMode={darkMode}
        onNavigate={navigate}
        onOpenCart={() => setCartOpen(true)}
        onOpenNotifications={() => {
          void refreshNotifications();
          setNotifOpen(true);
        }}
        onOpenAuth={() => setAuthOpen(true)}
        onToggleDarkMode={() => setDarkMode((d) => !d)}
      />

      <main className="flex-1">
        {route.view === 'home' && (
          <LandingPage
            products={products}
            categories={meta?.categories || []}
            subjects={meta?.subjects || []}
            sellers={sellers}
            currency={currency}
            cartIds={cartIds}
            wishlistIds={wishlistIds}
            onNavigate={navigate}
            onAddToCart={handleAddToCart}
            onToggleWishlist={(id) => void handleToggleWishlist(id)}
          />
        )}

        {route.view === 'marketplace' && (
          <MarketplacePage
            initialQuery={route.query}
            initialCategory={route.category}
            initialSubject={route.subject}
            initialSort={route.sort}
            categories={meta?.categories || []}
            subjects={meta?.subjects || []}
            educationLevels={meta?.educationLevels || []}
            currency={currency}
            cartIds={cartIds}
            wishlistIds={wishlistIds}
            onNavigate={navigate}
            onAddToCart={handleAddToCart}
            onToggleWishlist={(id) => void handleToggleWishlist(id)}
          />
        )}

        {route.view === 'product' && (
          <ProductDetailPage
            productId={route.productId}
            user={user}
            currency={currency}
            cartIds={cartIds}
            wishlistIds={wishlistIds}
            onNavigate={navigate}
            onAddToCart={handleAddToCart}
            onBuyNow={handleBuyNow}
            onToggleWishlist={(id) => void handleToggleWishlist(id)}
            onRequireAuth={() => setAuthOpen(true)}
          />
        )}

        {route.view === 'offers' && <OffersPage currency={currency} onNavigate={navigate} />}

        {route.view === 'checkout' && (
          <CheckoutPage
            user={user}
            cartIds={cartIds}
            couponCode={appliedCoupon}
            calculation={cartCalc}
            onOrderSuccess={handleOrderSuccess}
            onNavigate={navigate}
            onRequireAuth={() => setAuthOpen(true)}
          />
        )}

        {route.view === 'buyer' && (
          <BuyerDashboard
            user={user}
            currency={currency}
            cartIds={cartIds}
            wishlistIds={wishlistIds}
            onUserUpdated={setUser}
            onLogout={() => void handleLogout()}
            onNavigate={navigate}
            onAddToCart={handleAddToCart}
            onToggleWishlist={(id) => void handleToggleWishlist(id)}
            onRequireAuth={() => setAuthOpen(true)}
          />
        )}

        {route.view === 'seller' && (
          <SellerDashboard
            user={user}
            categories={meta?.categories || []}
            subjects={meta?.subjects || []}
            educationLevels={meta?.educationLevels || []}
            currency={currency}
            minPayoutAmount={meta?.settings.minPayoutAmount || 500}
            onUserUpdated={setUser}
            onRequireAuth={() => setAuthOpen(true)}
          />
        )}

        {route.view === 'admin' && (
          <AdminDashboard user={user} onRequireAuth={() => setAuthOpen(true)} />
        )}
      </main>

      <Footer onNavigate={navigate} />

      <CartDrawer
        open={cartOpen}
        calculation={cartCalc}
        loading={cartLoading}
        couponInput={couponInput}
        onCouponInputChange={setCouponInput}
        onApplyCoupon={() => setAppliedCoupon(couponInput.trim().toUpperCase())}
        onRemoveItem={handleRemoveFromCart}
        onClose={() => setCartOpen(false)}
        onProceedToCheckout={() => {
          setCartOpen(false);
          navigate({ view: 'checkout' });
        }}
      />

      <NotificationDrawer
        open={notifOpen}
        items={notifications}
        onClose={() => setNotifOpen(false)}
        onRefresh={() => void refreshNotifications()}
        onNavigate={navigate}
      />

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onAuthenticated={(authenticatedUser) => {
          setUser(authenticatedUser);
          showToast(`Welcome back, ${authenticatedUser.fullName.split(' ')[0]}.`);
        }}
      />

      <OfflineIndicator />

      {toast && (
        <div
          className="fixed bottom-4 right-4 z-50 rounded-lg bg-[#0F2A44] dark:bg-sky-600 px-4 py-2.5 text-xs font-medium text-white shadow-lg"
          role="status"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
