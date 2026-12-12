import React, { useState } from 'react';
import { Bell, CheckCheck, Trash2, X } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type { AppRoute, NotificationItem } from '../types.ts';

interface Props {
  open: boolean;
  items: NotificationItem[];
  onClose: () => void;
  onRefresh: () => void;
  onNavigate: (route: AppRoute) => void;
}

export const NotificationDrawer: React.FC<Props> = ({ open, items, onClose, onRefresh, onNavigate }) => {
  const [pushStatus, setPushStatus] = useState<string>('');

  if (!open) return null;

  const markRead = async (id: string) => {
    await apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
    onRefresh();
  };

  const markAllRead = async () => {
    await apiFetch('/api/notifications/read-all', { method: 'POST' });
    onRefresh();
  };

  const removeItem = async (id: string) => {
    await apiFetch(`/api/notifications/${id}`, { method: 'DELETE' });
    onRefresh();
  };

  const requestPushPermission = async () => {
    if (!('Notification' in window)) {
      setPushStatus('Browser notifications are not supported on this device.');
      return;
    }
    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      await apiFetch('/api/push/subscribe', {
        method: 'POST',
        body: JSON.stringify({
          endpoint: `local-demo-${Date.now()}`,
          keys: { mode: 'browser-permission-granted' },
        }),
      }).catch(() => undefined);
      setPushStatus('Browser notifications enabled locally. Remote push requires VAPID keys in production.');
    } else {
      setPushStatus('Permission dismissed. In-app notifications remain active.');
    }
  };

  const followLink = (link: string | null) => {
    if (!link) return;
    if (link.includes('buyer')) onNavigate({ view: 'buyer' });
    else if (link.includes('seller')) onNavigate({ view: 'seller' });
    else if (link.includes('admin')) onNavigate({ view: 'admin' });
    else if (link.includes('offer')) onNavigate({ view: 'offers' });
    else onNavigate({ view: 'marketplace' });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/50" role="dialog" aria-modal="true" aria-label="Notifications">
      <div className="flex h-full w-full max-w-md flex-col border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-[#0F2A44] dark:text-sky-400" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">Notifications</h2>
          </div>
          <div className="flex items-center gap-2">
            {items.some((i) => !i.is_read) && (
              <button
                type="button"
                onClick={() => void markAllRead()}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] dark:text-sky-400 hover:underline"
              >
                <CheckCheck className="h-3.5 w-3.5" /> Mark all read
              </button>
            )}
            <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Close">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-5 py-3">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-slate-600 dark:text-slate-400">In-app feed active · optional web push</p>
            <button
              type="button"
              onClick={() => void requestPushPermission()}
              className="rounded-md border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 whitespace-nowrap"
            >
              Enable Push
            </button>
          </div>
          {pushStatus && <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">{pushStatus}</p>}
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
          {items.length === 0 ? (
            <div className="py-16 text-center text-sm text-slate-500">No notifications yet.</div>
          ) : (
            items.map((item) => (
              <div
                key={item.id}
                className={`p-4 transition-colors ${item.is_read ? 'bg-white dark:bg-slate-900' : 'bg-sky-50/50 dark:bg-sky-950/20'}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      void markRead(item.id);
                      followLink(item.link);
                    }}
                    className="flex-1 text-left"
                  >
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{item.title}</p>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{item.message}</p>
                    <p className="mt-1.5 text-[11px] text-slate-400">
                      {new Date(item.created_at).toLocaleDateString()} · {item.category}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => void removeItem(item.id)}
                    aria-label="Delete notification"
                    className="rounded p-1 text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
