import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { Language } from '../types/cinema';

interface OfflineIndicatorProps {
  language: Language;
}

export const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({ language }) => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  const isKm = language === 'km';

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#14171D]/95 border border-amber-400/40 text-amber-200 text-xs shadow-xl backdrop-blur-md"
    >
      <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
      <span>
        {isKm
          ? 'កំពុងដំណើរការក្រៅបណ្ដាញ — ការកែសម្រួលត្រូវបានរក្សាទុកក្នុងម៉ាស៊ីន'
          : 'Offline mode — timeline edits are saved locally'}
      </span>
    </div>
  );
};
