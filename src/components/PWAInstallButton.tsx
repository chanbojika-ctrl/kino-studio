import React, { useState } from 'react';
import { Download, Share, PlusSquare, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Language } from '../types/cinema';

interface PWAInstallButtonProps {
  language: Language;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ language }) => {
  const { canInstall, isIOS, isInstalled, promptInstall } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled || (!canInstall && !isIOS)) {
    return null;
  }

  const isKm = language === 'km';

  const handleClick = async () => {
    if (canInstall) {
      await promptInstall();
    } else if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-zinc-800/90 border border-amber-400/35 text-amber-300 rounded-md hover:bg-zinc-800 hover:border-amber-400/60 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
        title={isKm ? 'ដំឡើង KinoFlow ជាកម្មវិធីលើឧបករណ៍' : 'Install KinoFlow Studio App'}
      >
        <Download className="w-3.5 h-3.5" />
        <span>{isKm ? 'ដំឡើងកម្មវិធី' : 'Install App'}</span>
      </button>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={isKm ? 'ការណែនាំដំឡើងលើ iOS' : 'Install on iOS'}
        >
          <div className="w-full max-w-sm rounded-xl bg-[#14171D] border border-white/12 p-5 shadow-2xl text-zinc-100">
            <div className="flex items-start justify-between gap-4 mb-3">
              <div>
                <h3 className="text-sm font-semibold text-amber-300">
                  {isKm ? 'ដំឡើង KinoFlow Studio លើ iPhone / iPad' : 'Install KinoFlow Studio on iOS'}
                </h3>
                <p className="text-xs text-zinc-400 mt-1">
                  {isKm
                    ? 'បន្ថែមកម្មវិធីទៅអេក្រង់ដើម ដើម្បីប្រើពេញអេក្រង់ និងលឿនជាងមុន។'
                    : 'Add this studio to your Home Screen for full-screen offline access.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="p-1 text-zinc-400 hover:text-zinc-100 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <ol className="space-y-3 text-xs text-zinc-300 bg-[#0B0C0E] rounded-lg p-3.5 border border-white/8">
              <li className="flex items-center gap-2.5">
                <span className="w-5 h-5 rounded-full bg-amber-400/15 text-amber-300 font-semibold flex items-center justify-center shrink-0">
                  1
                </span>
                <span className="flex items-center gap-1.5 flex-wrap">
                  {isKm ? 'ចុចប៊ូតុងចែករំលែក' : 'Tap the'}
                  <Share className="w-3.5 h-3.5 text-amber-300 inline" />
                  {isKm ? 'នៅផ្នែកខាងក្រោមនៃ Safari' : 'Share button in Safari'}
                </span>
              </li>
              <li className="flex items-center gap-2.5">
                <span className="w-5 h-5 rounded-full bg-amber-400/15 text-amber-300 font-semibold flex items-center justify-center shrink-0">
                  2
                </span>
                <span className="flex items-center gap-1.5 flex-wrap">
                  {isKm ? 'រើសយក' : 'Select'}
                  <PlusSquare className="w-3.5 h-3.5 text-amber-300 inline" />
                  <strong className="text-zinc-100">
                    {isKm ? 'បន្ថែមទៅអេក្រង់ដើម (Add to Home Screen)' : 'Add to Home Screen'}
                  </strong>
                </span>
              </li>
            </ol>

            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-4 w-full py-2 text-xs font-semibold bg-amber-400 text-zinc-950 rounded-md hover:bg-amber-300 transition-colors"
            >
              {isKm ? 'យល់ព្រម' : 'Got it'}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
