import React, { useState } from 'react';
import { Bell, Menu, Moon, ShoppingBag, Sun, X } from 'lucide-react';
import type { AppRoute, User } from '../types.ts';

interface Props {
  route: AppRoute;
  user: User | null;
  cartCount: number;
  unreadNotifications: number;
  darkMode: boolean;
  onNavigate: (route: AppRoute) => void;
  onOpenCart: () => void;
  onOpenNotifications: () => void;
  onOpenAuth: () => void;
  onToggleDarkMode: () => void;
}

export const Navbar: React.FC<Props> = ({
  route,
  user,
  cartCount,
  unreadNotifications,
  darkMode,
  onNavigate,
  onOpenCart,
  onOpenNotifications,
  onOpenAuth,
  onToggleDarkMode,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navLinkClass = (active: boolean) =>
    `text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
      active
        ? 'text-[#0F2A44] dark:text-sky-400 underline underline-offset-8 decoration-2'
        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
    }`;

  const handleNav = (target: AppRoute) => {
    setMobileOpen(false);
    onNavigate(target);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => handleNav({ view: 'home' })}
          className="font-display text-xl font-bold tracking-tight text-[#0F2A44] dark:text-white whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 rounded"
        >
          MyPrivateTutor
        </button>

        {/* Zone 2: 4–5 clean single-line navigation links */}
        <nav className="hidden md:flex items-center gap-7" aria-label="Primary navigation">
          <button type="button" onClick={() => handleNav({ view: 'marketplace' })} className={navLinkClass(route.view === 'marketplace' || route.view === 'product')}>
            Marketplace
          </button>
          <button type="button" onClick={() => handleNav({ view: 'offers' })} className={navLinkClass(route.view === 'offers')}>
            Offers
          </button>
          <button type="button" onClick={() => handleNav({ view: 'seller' })} className={navLinkClass(route.view === 'seller')}>
            Sell Notes
          </button>
          {user && (
            <button type="button" onClick={() => handleNav({ view: 'buyer' })} className={navLinkClass(route.view === 'buyer')}>
              Library
            </button>
          )}
          {user?.roles.includes('admin') && (
            <button type="button" onClick={() => handleNav({ view: 'admin' })} className={navLinkClass(route.view === 'admin')}>
              Admin
            </button>
          )}
        </nav>

        {/* Zone 3: Compact utility icons + 1 primary action */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleDarkMode}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
          >
            {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {user && (
            <button
              type="button"
              onClick={onOpenNotifications}
              className="relative flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              aria-label="Open notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadNotifications > 0 && (
                <span className="absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#1D4ED8] px-1 font-mono text-[10px] font-semibold text-white tabular-nums">
                  {unreadNotifications > 9 ? '9+' : unreadNotifications}
                </span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onOpenCart}
            className="relative flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Open shopping cart"
          >
            <ShoppingBag className="h-4 w-4" />
            {cartCount > 0 && (
              <span className="absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#0F2A44] dark:bg-sky-500 px-1 font-mono text-[10px] font-semibold text-white tabular-nums">
                {cartCount}
              </span>
            )}
          </button>

          {user ? (
            <button
              type="button"
              onClick={() => handleNav({ view: 'buyer' })}
              className="hidden sm:inline-flex items-center rounded-lg bg-[#0F2A44] dark:bg-sky-600 px-4 py-2 text-xs font-medium text-white hover:bg-[#16395C] dark:hover:bg-sky-500 transition-colors whitespace-nowrap shrink-0"
            >
              {user.fullName.split(' ')[0]}
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="hidden sm:inline-flex items-center rounded-lg bg-[#0F2A44] dark:bg-sky-600 px-4 py-2 text-xs font-medium text-white hover:bg-[#16395C] dark:hover:bg-sky-500 transition-colors whitespace-nowrap shrink-0"
            >
              Sign In
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="flex md:hidden h-9 w-9 items-center justify-center rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Toggle menu"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-4 py-4 md:hidden">
          <div className="flex flex-col space-y-1">
            <button type="button" onClick={() => handleNav({ view: 'home' })} className="rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800">
              Home
            </button>
            <button type="button" onClick={() => handleNav({ view: 'marketplace' })} className="rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800">
              Marketplace
            </button>
            <button type="button" onClick={() => handleNav({ view: 'offers' })} className="rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800">
              BOGO &amp; Offers
            </button>
            <button type="button" onClick={() => handleNav({ view: 'seller' })} className="rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800">
              Seller Dashboard
            </button>
            {user ? (
              <>
                <button type="button" onClick={() => handleNav({ view: 'buyer' })} className="rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800">
                  My Library &amp; Orders
                </button>
                {user.roles.includes('admin') && (
                  <button type="button" onClick={() => handleNav({ view: 'admin' })} className="rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800">
                    Admin Console
                  </button>
                )}
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onOpenAuth();
                }}
                className="mt-2 rounded-lg bg-[#0F2A44] dark:bg-sky-600 px-4 py-2.5 text-center text-sm font-medium text-white"
              >
                Sign In / Create Account
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
