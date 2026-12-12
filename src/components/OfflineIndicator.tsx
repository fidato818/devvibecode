import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../lib/usePWA.ts';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-600 px-3.5 py-2 text-xs font-medium text-white shadow-lg"
      role="status"
      aria-live="polite"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>Offline mode — showing cached study catalog and local cart.</span>
    </div>
  );
};
