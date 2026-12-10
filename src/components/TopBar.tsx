import React from 'react';
import { Language, WorkspaceTab } from '../types/cinema';
import { TRANSLATIONS } from '../i18n/translations';
import { PWAInstallButton } from './PWAInstallButton';
import { ShareReachButton } from './ShareReachButton';

interface TopBarProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  onOpenExport: () => void;
  language: Language;
  projectTitle?: string;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
  onSelectTab,
  onOpenExport,
  language,
  projectTitle,
}) => {
  const t = TRANSLATIONS[language];

  const navItems: Array<{ id: WorkspaceTab; label: string }> = [
    { id: 'timeline', label: t.navTimeline },
    { id: 'screenplay', label: t.navScreenplay },
    { id: 'storyboard', label: t.navStoryboard },
    { id: 'marketing', label: t.navMarketing },
    { id: 'agent', label: t.navAgent },
    { id: 'models', label: t.navModels },
  ];

  return (
    <header className="h-14 border-b border-white/8 bg-[#0E1014] px-6 flex items-center justify-between gap-6 shrink-0">
      <button
        type="button"
        onClick={() => onSelectTab('timeline')}
        className="font-display text-lg font-semibold tracking-tight text-zinc-100 whitespace-nowrap shrink-0 text-left hover:text-amber-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded"
      >
        {t.brand}
      </button>

      <nav className="flex items-center gap-6 overflow-x-auto no-scrollbar">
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
                <span className="absolute inset-x-0 -bottom-[11px] h-[2px] bg-amber-400" />
              )}
            </button>
          );
        })}
      </nav>

      <div className="flex items-center gap-2.5 shrink-0">
        <ShareReachButton language={language} projectTitle={projectTitle} />
        <PWAInstallButton language={language} />
        <button
          type="button"
          onClick={onOpenExport}
          className="px-4 py-2 text-xs font-semibold bg-amber-400 text-zinc-950 rounded-md hover:bg-amber-300 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200"
        >
          {t.exportFilm}
        </button>
      </div>
    </header>
  );
};
