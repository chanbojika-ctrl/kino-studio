import React, { useState } from 'react';
import { Share2, Check } from 'lucide-react';
import { Language } from '../types/cinema';

interface ShareReachButtonProps {
  language: Language;
  projectTitle?: string;
}

export const ShareReachButton: React.FC<ShareReachButtonProps> = ({ language, projectTitle }) => {
  const [copied, setCopied] = useState(false);
  const isKm = language === 'km';

  const handleShare = async () => {
    const shareUrl = window.location.href;
    const shareTitle = projectTitle
      ? `${projectTitle} — KinoFlow Studio`
      : 'KinoFlow Studio — Khmer AI Film & Cinema Editor';
    const shareText = isKm
      ? 'សាកល្បងផលិតភាពយន្ត AI និពន្ធសាច់រឿង និងកាត់តភាពយន្តនៅលើ KinoFlow Studio'
      : 'Create Khmer & English films with AI screenplay breakdown, storyboard prompts, and NLE timeline editing.';

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: shareTitle,
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Ignore clipboard failure in restricted iframes
    }
  };

  return (
    <button
      type="button"
      onClick={handleShare}
      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-zinc-900 border border-white/12 text-zinc-300 rounded-md hover:text-zinc-100 hover:border-white/25 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
      title={isKm ? 'ចែករំលែកតំណកម្មវិធី' : 'Share KinoFlow Studio link'}
    >
      {copied ? (
        <>
          <Check className="w-3.5 h-3.5 text-emerald-400" />
          <span className="text-emerald-300">{isKm ? 'បានចម្លងតំណ!' : 'Link copied!'}</span>
        </>
      ) : (
        <>
          <Share2 className="w-3.5 h-3.5 text-zinc-400" />
          <span>{isKm ? 'ចែករំលែក' : 'Share'}</span>
        </>
      )}
    </button>
  );
};
