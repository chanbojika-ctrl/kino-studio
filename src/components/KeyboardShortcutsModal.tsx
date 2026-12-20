import React, { useEffect } from 'react';
import { X, Keyboard } from 'lucide-react';
import { Language } from '../types/cinema';

interface KeyboardShortcutsModalProps {
  language: Language;
  onClose: () => void;
}

interface ShortcutGroup {
  titleKm: string;
  titleEn: string;
  items: Array<{ keys: string; descKm: string; descEn: string }>;
}

const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    titleKm: 'ការចាក់ និង Timeline',
    titleEn: 'Playback & Timeline',
    items: [
      { keys: 'Space', descKm: 'ចាក់ / ផ្អាកវីដេអូ', descEn: 'Play / Pause' },
      { keys: 'J / K / L', descKm: 'ថយក្រោយ 2s / ផ្អាក / លឿន 1x-2x', descEn: 'Jump Back 2s / Stop / Shuttle Speed' },
      { keys: '← / →', descKm: 'រំកិលម្តង 1 ស៊ុម', descEn: 'Step -1 / +1 Frame' },
      { keys: 'S', descKm: 'កាត់បំបែកឈុតត្រង់ Playhead', descEn: 'Split Clip at Playhead' },
      { keys: 'M', descKm: 'ដាក់ចំណាំ Marker', descEn: 'Add Marker at Playhead' },
      { keys: 'Del', descKm: 'លុបធាតុដែលបានជ្រើស', descEn: 'Delete Selected Item' },
    ],
  },
  {
    titleKm: 'ឧបករណ៍ Studio & កម្រិតខ្ពស់',
    titleEn: 'Studio Tools & Master',
    items: [
      { keys: 'R', descKm: 'បើក / បិទ Ring Tools Dial', descEn: 'Toggle Ring Tools Dial' },
      { keys: 'G', descKm: 'បើក / បិទ បន្ទាត់ស៊ុមកាមេរ៉ា', descEn: 'Toggle Safe Frame Guides' },
      { keys: 'P', descKm: 'បើកមជ្ឈមណ្ឌលគ្រប់គ្រងគម្រោង', descEn: 'Open Master Projects Hub' },
      { keys: 'E', descKm: 'បើកផ្ទាំងនាំចេញវីដេអូ', descEn: 'Open Export Modal' },
      { keys: 'Ctrl / ⌘ + Z', descKm: 'ត្រឡប់ក្រោយ (Undo)', descEn: 'Undo Last Action' },
      { keys: 'Ctrl / ⌘ + Shift + Z', descKm: 'ធ្វើឡើងវិញ (Redo)', descEn: 'Redo Action' },
      { keys: '?', descKm: 'បើក / បិទ បញ្ជីផ្លូវកាត់', descEn: 'Toggle Shortcuts Guide' },
    ],
  },
];

export const KeyboardShortcutsModal: React.FC<KeyboardShortcutsModalProps> = ({
  language,
  onClose,
}) => {
  const isKm = language === 'km';

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isKm ? 'ផ្លូវកាត់ក្ដារចុច' : 'Keyboard Shortcuts'}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-[#12141A] border border-white/12 rounded-lg overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-white/8 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Keyboard className="w-4 h-4 text-amber-400" />
            <h2 className="font-display text-base font-semibold text-zinc-100">
              {isKm ? 'ផ្លូវកាត់ក្ដារចុច Studio' : 'Studio Keyboard Shortcuts'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-zinc-400 hover:text-zinc-100 rounded"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-5 max-h-[75vh] overflow-y-auto">
          {SHORTCUT_GROUPS.map((group) => (
            <div key={group.titleEn} className="space-y-2.5">
              <div className="text-xs font-semibold text-amber-300 border-b border-white/8 pb-1.5">
                {isKm ? group.titleKm : group.titleEn}
              </div>
              <div className="space-y-2">
                {group.items.map((item) => (
                  <div
                    key={item.keys}
                    className="flex items-center justify-between gap-3 text-xs"
                  >
                    <span className="text-zinc-300 leading-snug">
                      {isKm ? item.descKm : item.descEn}
                    </span>
                    <kbd className="px-2 py-0.5 rounded bg-[#181B22] border border-white/12 font-mono-tc text-[10px] text-zinc-200 whitespace-nowrap shrink-0">
                      {item.keys}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
