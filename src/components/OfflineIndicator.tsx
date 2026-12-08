import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-offline-banner="true"
      className="fixed bottom-3 left-3 z-50 flex items-center gap-2 rounded border border-amber-500/75 bg-[#19140e]/95 px-3 py-1.5 text-xs font-medium text-amber-200 shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
      <span>离线模式 · 使用本地缓存与存档游玩中</span>
    </div>
  );
};
