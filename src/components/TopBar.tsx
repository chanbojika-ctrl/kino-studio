import React from 'react';
import { Undo2, Redo2, FolderKanban, Keyboard } from 'lucide-react';
import { Language, WorkspaceTab } from '../types/cinema';
import { TRANSLATIONS } from '../i18n/translations';
import { PWAInstallButton } from './PWAInstallButton';
import { ShareReachButton } from './ShareReachButton';

interface TopBarProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  onOpenExport: () => void;
  onOpenProjects?: () => void;
  onOpenShortcuts?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
  language: Language;
  projectTitle?: string;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
  onSelectTab,
  onOpenExport,
  onOpenProjects,
  onOpenShortcuts,
  canUndo = false,
  canRedo = false,
  onUndo,
  onRedo,
  language,
  projectTitle,
}) => {
  const t = TRANSLATIONS[language];
  const isKm = language === 'km';

  const navItems: Array<{ id: WorkspaceTab; label: string }> = [
    { id: 'timeline', label: t.navTimeline },
    { id: 'reels', label: t.navReels },
    { id: 'screenplay', label: t.navScreenplay },
    { id: 'storyboard', label: t.navStoryboard },
    { id: 'marketing', label: t.navMarketing },
    { id: 'agent', label: t.navAgent },
    { id: 'models', label: t.navModels },
  ];

  return (
    <header className="h-14 border-b border-white/8 bg-[#0E1014] px-4 lg:px-6 flex items-center justify-between gap-4 shrink-0">
      <div className="flex items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={() => onSelectTab('timeline')}
          className="font-display text-lg font-semibold tracking-tight text-zinc-100 whitespace-nowrap shrink-0 text-left hover:text-amber-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded"
        >
          {t.brand}
        </button>

        {(onUndo || onRedo) && (
          <div className="hidden md:flex items-center gap-0.5 pl-2 border-l border-white/10">
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              title={isKm ? 'ត្រឡប់ក្រោយ (Ctrl+Z)' : 'Undo (Ctrl+Z)'}
              className="p-1.5 rounded text-zinc-400 hover:text-zinc-100 hover:bg-white/6 disabled:opacity-30 disabled:pointer-events-none transition-colors"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              title={isKm ? 'ធ្វើឡើងវិញ (Ctrl+Shift+Z)' : 'Redo (Ctrl+Shift+Z)'}
              className="p-1.5 rounded text-zinc-400 hover:text-zinc-100 hover:bg-white/6 disabled:opacity-30 disabled:pointer-events-none transition-colors"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      <nav className="flex items-center gap-5 lg:gap-7 overflow-x-auto no-scrollbar">
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded ${
                isActive ? 'text-amber-300' : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {item.label}
              {isActive && (
                <span className="absolute inset-x-0 -bottom-[10px] h-[2px] bg-amber-400" />
              )}
            </button>
          );
        })}
      </nav>

      <div className="flex items-center gap-1.5 lg:gap-2 shrink-0">
        {onOpenProjects && (
          <button
            type="button"
            onClick={onOpenProjects}
            title={isKm ? 'មជ្ឈមណ្ឌលគម្រោង Master (P)' : 'Master Projects Hub (P)'}
            className="p-2 text-zinc-400 hover:text-amber-300 bg-[#171A22] hover:bg-zinc-800 border border-white/8 rounded-md transition-colors shrink-0"
          >
            <FolderKanban className="w-3.5 h-3.5" />
          </button>
        )}
        {onOpenShortcuts && (
          <button
            type="button"
            onClick={onOpenShortcuts}
            title={isKm ? 'ផ្លូវកាត់ក្ដារចុច (?)' : 'Keyboard Shortcuts (?)'}
            className="hidden sm:inline-flex p-2 text-zinc-400 hover:text-zinc-100 bg-[#171A22] hover:bg-zinc-800 border border-white/8 rounded-md transition-colors shrink-0"
          >
            <Keyboard className="w-3.5 h-3.5" />
          </button>
        )}
        <ShareReachButton language={language} projectTitle={projectTitle} />
        <PWAInstallButton language={language} />
        <button
          type="button"
          onClick={onOpenExport}
          className="px-3.5 lg:px-4 py-2 text-xs font-semibold bg-amber-400 text-zinc-950 rounded-md hover:bg-amber-300 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200"
        >
          {t.exportFilm}
        </button>
      </div>
    </header>
  );
};
