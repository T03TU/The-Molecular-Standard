import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../lib/usePWAInstall';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 px-3.5 py-2 rounded-lg border border-gold/45 bg-panel-elevated text-gold-bright text-xs font-medium shadow-xl"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Offline — showing cached view</span>
    </div>
  );
}
