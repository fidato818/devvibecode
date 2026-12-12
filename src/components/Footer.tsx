import React from 'react';
import type { AppRoute } from '../types.ts';
import { PWAInstallButton } from './PWAInstallButton.tsx';

interface Props {
  onNavigate: (route: AppRoute) => void;
}

export const Footer: React.FC<Props> = ({ onNavigate }) => {
  return (
    <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-4">
          <div className="md:col-span-1">
            <p className="font-display text-lg font-bold text-[#0F2A44] dark:text-white">MyPrivateTutor.com</p>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              A trusted digital study marketplace where tutors, students, and educators publish verified notes, solved papers, and course packs.
            </p>
            <div className="mt-4">
              <PWAInstallButton variant="subtle" />
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Marketplace</h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-400">
              <li>
                <button type="button" onClick={() => onNavigate({ view: 'marketplace' })} className="hover:text-slate-900 dark:hover:text-white transition-colors">
                  Browse All Materials
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate({ view: 'offers' })} className="hover:text-slate-900 dark:hover:text-white transition-colors">
                  BOGO &amp; Offers
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate({ view: 'marketplace', subject: 'mathematics' })} className="hover:text-slate-900 dark:hover:text-white transition-colors">
                  Mathematics Notes
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate({ view: 'marketplace', subject: 'computer-science' })} className="hover:text-slate-900 dark:hover:text-white transition-colors">
                  Computer Science
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">For Accounts</h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-400">
              <li>
                <button type="button" onClick={() => onNavigate({ view: 'buyer' })} className="hover:text-slate-900 dark:hover:text-white transition-colors">
                  Buyer Library
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate({ view: 'seller' })} className="hover:text-slate-900 dark:hover:text-white transition-colors">
                  Start Selling
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate({ view: 'admin' })} className="hover:text-slate-900 dark:hover:text-white transition-colors">
                  Admin Console
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Policies &amp; Support</h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-400">
              <li>Academic Integrity &amp; Moderation Policy</li>
              <li>Protected Digital Download Terms</li>
              <li>Seller Commission &amp; Payout Schedule</li>
              <li>support@myprivatetutor.com</li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-slate-100 dark:border-slate-800 pt-6 text-xs text-slate-500 dark:text-slate-400 sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} MyPrivateTutor.com. All rights reserved.</p>
          <p>Local development payment simulator active · Production gateways require server configuration.</p>
        </div>
      </div>
    </footer>
  );
};
