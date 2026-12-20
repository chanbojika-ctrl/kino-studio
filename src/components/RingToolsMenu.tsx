import React, { useEffect, useMemo, useState } from 'react';
import {
  Wand2,
  Scissors,
  Gauge,
  Move,
  Crop,
  FlipHorizontal,
  RefreshCw,
  Trash2,
  Sparkles,
  Eraser,
  CircleDot,
  Layers,
  Sticker,
  Contrast,
  Palette,
  Captions,
  Music,
  Mic,
  ClipboardPaste,
  AudioWaveform,
  Clapperboard,
  Film,
  Megaphone,
  Bot,
  X,
  Disc,
  FolderKanban,
  FilePlus2,
  CopyPlus,
  BookmarkCheck,
  Film as FilmExportIcon,
  FileJson,
  Grid3X3,
  Cpu,
} from 'lucide-react';
import { Language, RingCategoryId, RingToolId } from '../types/cinema';

interface RingToolItem {
  id: RingToolId;
  labelKm: string;
  labelEn: string;
  hintKm: string;
  hintEn: string;
  icon: React.ComponentType<{ className?: string }>;
  tone?: 'amber' | 'emerald' | 'sky' | 'danger' | 'neutral';
  disabled?: boolean;
}

interface RingToolsMenuProps {
  isOpen: boolean;
  language: Language;
  activeTool: RingToolId | null;
  projectTitle?: string;
  projectsCount?: number;
  hasSelectedClip: boolean;
  hasSelectedAudio: boolean;
  hasVolumeClipboard: boolean;
  canDeleteClip: boolean;
  autoEditionLoading?: boolean;
  onClose: () => void;
  onSelectTool: (toolId: RingToolId) => void;
  onOpenReels?: () => void;
}

const RING_CATEGORIES: Array<{
  id: RingCategoryId;
  labelKm: string;
  labelEn: string;
}> = [
  { id: 'edit', labelKm: 'កែ', labelEn: 'Edit' },
  { id: 'fx', labelKm: 'FX', labelEn: 'FX' },
  { id: 'audio_studio', labelKm: 'សំឡេង', labelEn: 'Audio' },
  { id: 'master', labelKm: 'Master', labelEn: 'Master' },
];

export const RingToolsMenu: React.FC<RingToolsMenuProps> = ({
  isOpen,
  language,
  activeTool,
  projectTitle,
  projectsCount = 1,
  hasSelectedClip,
  hasSelectedAudio,
  hasVolumeClipboard,
  canDeleteClip,
  autoEditionLoading,
  onClose,
  onSelectTool,
  onOpenReels,
}) => {
  const [category, setCategory] = useState<RingCategoryId>('edit');
  const [hoveredId, setHoveredId] = useState<RingToolId | null>(null);

  const toolsByCategory: Record<RingCategoryId, RingToolItem[]> = useMemo(
    () => ({
      edit: [
        {
          id: 'auto_edition',
          labelKm: 'កាត់ត AI',
          labelEn: 'Auto Edit',
          hintKm: 'កាត់តចង្វាក់ ពណ៌ Keyframe និង SFX ដោយ AI',
          hintEn: '1-click AI pacing, LUT, keyframes & SFX',
          icon: Wand2,
          tone: 'amber',
          disabled: !hasSelectedClip || Boolean(autoEditionLoading),
        },
        {
          id: 'split',
          labelKm: 'កាត់ឈុត',
          labelEn: 'Split',
          hintKm: 'កាត់បំបែកឈុតត្រង់ Playhead (S)',
          hintEn: 'Split active shot at playhead (S)',
          icon: Scissors,
          tone: 'amber',
          disabled: !hasSelectedClip,
        },
        {
          id: 'speed',
          labelKm: 'ល្បឿន',
          labelEn: 'Speed',
          hintKm: 'បង្កើន ឬបន្ថយល្បឿន 0.25x – 4.0x',
          hintEn: 'Adjust playback speed 0.25x – 4.0x',
          icon: Gauge,
          disabled: !hasSelectedClip,
        },
        {
          id: 'transform',
          labelKm: 'ទ្រង់ទ្រាយ',
          labelEn: 'Transform',
          hintKm: 'ពង្រីក បង្វិល ទីតាំង X/Y និង Keyframe',
          hintEn: 'Scale, pan, rotate & keyframe motion',
          icon: Move,
          disabled: !hasSelectedClip,
        },
        {
          id: 'crop',
          labelKm: 'កាត់ស៊ុម',
          labelEn: 'Crop',
          hintKm: 'កាត់ស៊ុមរូបភាព 16:9 / 9:16 / 1:1',
          hintEn: 'Crop frame edges or aspect presets',
          icon: Crop,
          disabled: !hasSelectedClip,
        },
        {
          id: 'mirror',
          labelKm: 'ឆ្លុះត្រឡប់',
          labelEn: 'Mirror',
          hintKm: 'ឆ្លុះរូបភាពឆ្វេង-ស្ដាំ ភ្លាមៗ',
          hintEn: 'Mirror horizontal flip on active shot',
          icon: FlipHorizontal,
          disabled: !hasSelectedClip,
        },
        {
          id: 'replace',
          labelKm: 'ប្ដូរឈុត',
          labelEn: 'Replace',
          hintKm: 'ជំនួសរូបភាព ឬវីដេអូថ្មីលើឈុតនេះ',
          hintEn: 'Swap photo or video file in place',
          icon: RefreshCw,
          tone: 'sky',
          disabled: !hasSelectedClip,
        },
        {
          id: 'delete',
          labelKm: 'លុបឈុត',
          labelEn: 'Delete',
          hintKm: 'លុបឈុត ឬសំឡេងដែលបានជ្រើស',
          hintEn: 'Remove selected shot or audio clip',
          icon: Trash2,
          tone: 'danger',
          disabled: !hasSelectedAudio && !canDeleteClip,
        },
      ],
      fx: [
        {
          id: 'retouch',
          labelKm: 'កែសម្ផស្ស',
          labelEn: 'Retouch',
          hintKm: 'ធ្វើឱ្យស្បែកម៉ដ្ឋ រលោង និងភ្លឺច្បាស់',
          hintEn: 'Smooth skin, brighten & enhance clarity',
          icon: Sparkles,
          tone: 'amber',
          disabled: !hasSelectedClip,
        },
        {
          id: 'cutout',
          labelKm: 'កាត់ផ្ទៃ',
          labelEn: 'Cutout',
          hintKm: 'លុបផ្ទៃបៃតង ខៀវ ខ្មៅ ឬផ្ទៃស',
          hintEn: 'Chroma key & background cutout removal',
          icon: Eraser,
          tone: 'emerald',
          disabled: !hasSelectedClip,
        },
        {
          id: 'mask',
          labelKm: 'ម៉ាសស៊ុម',
          labelEn: 'Mask',
          hintKm: 'កាត់ម៉ាសរាងរង្វង់ ផ្កាយ បេះដូង ឬ Split',
          hintEn: 'Geometric circle, heart, star & strip masks',
          icon: CircleDot,
          tone: 'sky',
          disabled: !hasSelectedClip,
        },
        {
          id: 'overlay',
          labelKm: 'ត្រួតលើ',
          labelEn: 'Overlay',
          hintKm: 'បន្ថែមរូបភាព PIP ឬ Light Leak Blend',
          hintEn: 'PIP image overlay & blend modes',
          icon: Layers,
          disabled: !hasSelectedClip,
        },
        {
          id: 'sticker',
          labelKm: 'ស្ទីគ័រ SVG',
          labelEn: 'Sticker',
          hintKm: 'ដាក់ស្ទីគ័រ Vector និងរូបតំណាងមានចលនា',
          hintEn: 'Scalable animated SVG badges & stickers',
          icon: Sticker,
          tone: 'amber',
          disabled: !hasSelectedClip,
        },
        {
          id: 'opacity',
          labelKm: 'ភាពថ្លា',
          labelEn: 'Opacity',
          hintKm: 'កំណត់ភាពថ្លា និង Keyframe Fade',
          hintEn: 'Opacity fade level & keyframe curve',
          icon: Contrast,
          tone: 'emerald',
          disabled: !hasSelectedClip,
        },
        {
          id: 'color',
          labelKm: 'ពណ៌ LUT',
          labelEn: 'Color LUT',
          hintKm: 'កែពណ៌ភាពយន្ត LUT និង VideoScope',
          hintEn: 'Cinema LUTs, exposure, halation & scopes',
          icon: Palette,
          disabled: !hasSelectedClip,
        },
        {
          id: 'caption',
          labelKm: 'អក្សររត់',
          labelEn: 'Caption',
          hintKm: 'Caption Effects ១០ ម៉ូត & អក្ខរាវិរុទ្ធខ្មែរ',
          hintEn: '10 Khmer caption presets & dictionary check',
          icon: Captions,
          tone: 'amber',
          disabled: !hasSelectedClip,
        },
      ],
      audio_studio: [
        {
          id: 'sfx',
          labelKm: 'Sound FX',
          labelEn: 'Sound FX',
          hintKm: 'ដាក់សំឡេង Swoosh / Boom / Pop លើ A2',
          hintEn: 'Drop synthesized cinema SFX at playhead',
          icon: Music,
          tone: 'emerald',
          disabled: !hasSelectedClip,
        },
        {
          id: 'voice_enhance',
          labelKm: 'ច្បាស់សំឡេង',
          labelEn: 'Voice Pro',
          hintKm: 'កាត់សំឡេងរំខាន និងលើកសំឡេងនិយាយ',
          hintEn: 'Studio EQ & loudness clarity enhancement',
          icon: AudioWaveform,
          tone: 'emerald',
        },
        {
          id: 'paste_volume',
          labelKm: 'បិទភ្ជាប់ Vol',
          labelEn: 'Paste Vol',
          hintKm: 'អនុវត្តកម្រិតសំឡេងដែលបានចម្លង',
          hintEn: 'Paste copied audio volume & fade envelope',
          icon: ClipboardPaste,
          disabled: !hasVolumeClipboard,
        },
        {
          id: 'khmer_voice',
          labelKm: 'សំឡេងតារាខ្មែរ',
          labelEn: 'Star Voice',
          hintKm: 'បង្កើតសំឡេងតារាខ្មែរ & Voice Clone',
          hintEn: 'Generate Khmer star TTS & cloned voice',
          icon: Mic,
          tone: 'amber',
        },
        {
          id: 'screenplay',
          labelKm: 'និពន្ធ 90m',
          labelEn: 'Screenplay',
          hintKm: 'ប្ដូរទៅស្ទូឌីយោនិពន្ធភាពយន្ត 90 នាទី',
          hintEn: 'Switch to 90-min Feature Screenplay Architect',
          icon: Clapperboard,
          tone: 'sky',
        },
        {
          id: 'storyboard',
          labelKm: 'Storyboard',
          labelEn: 'Storyboard',
          hintKm: 'ប្ដូរទៅ Storyboard & Shot Continuity',
          hintEn: 'Switch to Shot Continuity & 90m Budget',
          icon: Film,
        },
        {
          id: 'marketing',
          labelKm: 'ផ្សព្វផ្សាយ',
          labelEn: 'Marketing',
          hintKm: 'ប្ដូរទៅស្ទូឌីយោ Meta Reels & Ads',
          hintEn: 'Switch to Marketing & Meta Reels Studio',
          icon: Megaphone,
        },
        {
          id: 'director_ai',
          labelKm: 'Director AI',
          labelEn: 'Director AI',
          hintKm: 'ពិគ្រោះជាមួយអ្នកដឹកនាំភាពយន្ត AI',
          hintEn: 'Open AI Director & Llama 4 Studio Chat',
          icon: Bot,
          tone: 'amber',
        },
      ],
      master: [
        {
          id: 'project_hub',
          labelKm: 'គម្រោងទាំងអស់',
          labelEn: 'Projects Hub',
          hintKm: `គ្រប់គ្រង និងប្ដូរគម្រោង Master (${projectsCount})`,
          hintEn: `Open Master Project Library (${projectsCount} saved)`,
          icon: FolderKanban,
          tone: 'amber',
        },
        {
          id: 'new_master',
          labelKm: 'បង្កើតថ្មី',
          labelEn: 'New Master',
          hintKm: 'បង្កើតគម្រោងភាពយន្ត Master ថ្មី',
          hintEn: 'Create a fresh Master Film Project',
          icon: FilePlus2,
          tone: 'sky',
        },
        {
          id: 'duplicate_project',
          labelKm: 'ចម្លង Master',
          labelEn: 'Clone Cut',
          hintKm: 'ចម្លងគម្រោងបច្ចុប្បន្នទុកជា Version ថ្មី',
          hintEn: 'Duplicate active project as a new Master Cut',
          icon: CopyPlus,
          tone: 'emerald',
        },
        {
          id: 'save_snapshot',
          labelKm: 'រក្សាកំណត់ត្រា',
          labelEn: 'Snapshot',
          hintKm: 'រក្សាទុកចំណុចស្ដារឡើងវិញ (Master Checkpoint)',
          hintEn: 'Save instant Master Project checkpoint',
          icon: BookmarkCheck,
          tone: 'emerald',
        },
        {
          id: 'export_master',
          labelKm: 'នាំចេញ Master',
          labelEn: 'Render Film',
          hintKm: 'បើកផ្ទាំងនាំចេញវីដេអូ 1080p MP4 / WebM',
          hintEn: 'Open Master Video Render & Delivery',
          icon: FilmExportIcon,
          tone: 'amber',
        },
        {
          id: 'export_json',
          labelKm: 'បម្រុង .JSON',
          labelEn: 'Backup JSON',
          hintKm: 'ទាញយកឯកសារគម្រោង Master (.json) ទុក',
          hintEn: 'Download full Master Project JSON archive',
          icon: FileJson,
        },
        {
          id: 'toggle_guides',
          labelKm: 'ស៊ុមកាមេរ៉ា',
          labelEn: 'Safe Guides',
          hintKm: 'បើក ឬបិទបន្ទាត់ស៊ុមសុវត្ថិភាពលើ Monitor',
          hintEn: 'Toggle cinema aspect & safe-zone guides',
          icon: Grid3X3,
        },
        {
          id: 'models_credits',
          labelKm: 'គំរូ & ក្រេឌីត',
          labelEn: 'Models AI',
          hintKm: 'កំណត់ម៉ូដែល Llama 4 / Gemini & Flow Credits',
          hintEn: 'Configure AI models, engines & daily credits',
          icon: Cpu,
          tone: 'sky',
        },
      ],
    }),
    [hasSelectedClip, hasSelectedAudio, hasVolumeClipboard, canDeleteClip, autoEditionLoading, projectsCount]
  );

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === '1') {
        setCategory('edit');
        setHoveredId(null);
      } else if (e.key === '2') {
        setCategory('fx');
        setHoveredId(null);
      } else if (e.key === '3') {
        setCategory('audio_studio');
        setHoveredId(null);
      } else if (e.key === '4') {
        setCategory('master');
        setHoveredId(null);
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        setCategory((prev) => {
          const idx = RING_CATEGORIES.findIndex((c) => c.id === prev);
          const dir = e.key === 'ArrowRight' ? 1 : -1;
          const nextIdx = (idx + dir + RING_CATEGORIES.length) % RING_CATEGORIES.length;
          return RING_CATEGORIES[nextIdx].id;
        });
        setHoveredId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const items = toolsByCategory[category];
  const focusedItem =
    items.find((it) => it.id === hoveredId) ??
    items.find((it) => it.id === activeTool) ??
    items[0];
  const focusedIdx = items.findIndex((it) => it.id === focusedItem?.id);

  // Ring geometry: 460px square orbital stage, 168px orbital radius
  const STAGE_SIZE = 460;
  const CENTER = STAGE_SIZE / 2;
  const RADIUS = 168;
  const activeAngleDeg = focusedIdx >= 0 ? focusedIdx * (360 / items.length) - 90 : -90;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={language === 'km' ? 'ម៉ឺនុយឧបករណ៍ Ring Tools' : 'KinoFlow Ring Tools'}
      onClick={onClose}
      className="fixed inset-0 z-50 bg-[#050608]/80 backdrop-blur-md flex flex-col items-center justify-center p-4 gap-3"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ width: STAGE_SIZE, height: STAGE_SIZE }}
        className="relative max-w-[92vw] max-h-[92vw] flex items-center justify-center animate-ring-reveal select-none"
      >
        {/* Architectural SVG Orbital Dial Track */}
        <svg
          viewBox={`0 0 ${STAGE_SIZE} ${STAGE_SIZE}`}
          className="absolute inset-0 w-full h-full pointer-events-none"
        >
          {/* Outer subtle horizon ring */}
          <circle
            cx={CENTER}
            cy={CENTER}
            r={RADIUS + 38}
            fill="rgba(12, 14, 19, 0.76)"
            stroke="rgba(255, 255, 255, 0.08)"
            strokeWidth="1"
          />
          {/* Node orbit track */}
          <circle
            cx={CENTER}
            cy={CENTER}
            r={RADIUS}
            fill="none"
            stroke="rgba(255, 255, 255, 0.1)"
            strokeWidth="1"
            strokeDasharray="3 6"
          />
          {/* Inner hub halo */}
          <circle
            cx={CENTER}
            cy={CENTER}
            r={96}
            fill="rgba(16, 19, 26, 0.96)"
            stroke="rgba(245, 158, 11, 0.3)"
            strokeWidth="1.25"
          />
          {/* Radial spokes & directional amber beam */}
          {items.map((item, idx) => {
            const rad = ((idx * (360 / items.length) - 90) * Math.PI) / 180;
            const x1 = CENTER + Math.cos(rad) * 92;
            const y1 = CENTER + Math.sin(rad) * 92;
            const x2 = CENTER + Math.cos(rad) * (RADIUS - 32);
            const y2 = CENTER + Math.sin(rad) * (RADIUS - 32);
            const isHighlighted = item.id === focusedItem?.id;
            return (
              <line
                key={item.id}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={isHighlighted ? 'rgba(245, 158, 11, 0.55)' : 'rgba(255, 255, 255, 0.06)'}
                strokeWidth={isHighlighted ? '1.6' : '1'}
              />
            );
          })}
          {/* Rotating active orbital arc segment */}
          <g transform={`rotate(${activeAngleDeg + 90} ${CENTER} ${CENTER})`}>
            <path
              d={`M ${CENTER - 26} ${CENTER - RADIUS} A ${RADIUS} ${RADIUS} 0 0 1 ${CENTER + 26} ${
                CENTER - RADIUS
              }`}
              fill="none"
              stroke="rgba(245, 158, 11, 0.85)"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          </g>
        </svg>

        {/* 8 Orbital Tool Nodes */}
        {items.map((item, idx) => {
          const angleRad = ((idx * (360 / items.length) - 90) * Math.PI) / 180;
          const x = CENTER + Math.cos(angleRad) * RADIUS;
          const y = CENTER + Math.sin(angleRad) * RADIUS;
          const IconComp = item.icon;
          const isActive = item.id === activeTool;
          const isFocused = item.id === focusedItem?.id;

          const toneBorder =
            isActive || isFocused
              ? item.tone === 'danger'
                ? 'border-red-400 bg-red-950/70 text-red-200 shadow-lg shadow-red-950/50'
                : item.tone === 'emerald'
                ? 'border-emerald-400 bg-[#14231E] text-emerald-200 shadow-lg shadow-emerald-950/40'
                : item.tone === 'sky'
                ? 'border-sky-400 bg-[#131E2A] text-sky-200 shadow-lg shadow-sky-950/40'
                : 'border-amber-400 bg-[#231D12] text-amber-200 shadow-lg shadow-amber-950/40'
              : 'border-white/12 bg-[#141720]/95 text-zinc-300 hover:border-white/30 hover:text-white';

          return (
            <button
              key={item.id}
              type="button"
              disabled={item.disabled}
              onMouseEnter={() => setHoveredId(item.id)}
              onFocus={() => setHoveredId(item.id)}
              onClick={() => {
                onSelectTool(item.id);
                onClose();
              }}
              style={{
                left: x,
                top: y,
                transform: `translate(-50%, -50%) scale(${isFocused ? 1.07 : 1})`,
              }}
              className={`absolute w-[74px] h-[74px] rounded-full border flex flex-col items-center justify-center gap-1 px-1 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 disabled:opacity-35 disabled:cursor-not-allowed ${toneBorder}`}
            >
              <IconComp className="w-4 h-4 shrink-0" />
              <span className="text-[10px] font-medium leading-tight text-center max-w-[64px] truncate">
                {language === 'km' ? item.labelKm : item.labelEn}
              </span>
            </button>
          );
        })}

        {/* Central Hub: Active Tool Detail + 4-Ring Category Switch */}
        <div className="relative z-10 w-[182px] h-[182px] rounded-full flex flex-col items-center justify-between py-4 px-3 text-center">
          <div className="grid grid-cols-2 gap-1 w-[134px]">
            {RING_CATEGORIES.map((cat, cIdx) => {
              const selected = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setCategory(cat.id);
                    setHoveredId(null);
                  }}
                  title={`${language === 'km' ? cat.labelKm : cat.labelEn} (${cIdx + 1})`}
                  className={`px-1.5 py-0.5 rounded text-[9px] font-medium transition-colors whitespace-nowrap truncate ${
                    selected
                      ? 'bg-amber-400 text-zinc-950 font-semibold'
                      : 'text-zinc-400 hover:text-zinc-100 bg-white/5'
                  }`}
                >
                  {cIdx + 1}. {language === 'km' ? cat.labelKm : cat.labelEn}
                </button>
              );
            })}
          </div>

          <div className="space-y-0.5 px-1">
            <div className="flex items-center justify-center gap-1 text-amber-300">
              <Disc className="w-3.5 h-3.5 shrink-0" />
              <span className="text-xs font-semibold truncate max-w-[136px]">
                {focusedItem
                  ? language === 'km'
                    ? focusedItem.labelKm
                    : focusedItem.labelEn
                  : 'Ring Tools'}
              </span>
            </div>
            <p className="text-[10px] text-zinc-400 leading-snug line-clamp-2 min-h-[26px]">
              {focusedItem
                ? language === 'km'
                  ? focusedItem.hintKm
                  : focusedItem.hintEn
                : ''}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-2.5 py-0.5 rounded-full border border-white/10 bg-[#1A1D26] hover:bg-zinc-700 text-[10px] text-zinc-300 flex items-center gap-1 transition-colors"
            title="Close (Esc / R)"
          >
            <X className="w-2.5 h-2.5" />
            <span>Esc / R</span>
          </button>
        </div>
      </div>

      {(projectTitle || onOpenReels) && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="text-[11px] text-zinc-400 flex items-center gap-3 font-mono-tc tabular-nums"
        >
          {projectTitle && (
            <span className="text-zinc-200 font-medium truncate max-w-[240px]">{projectTitle}</span>
          )}
          <span aria-hidden="true">·</span>
          <span>1–4 / ← →</span>
          {onOpenReels && (
            <>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => {
                  onOpenReels();
                  onClose();
                }}
                className="text-amber-300 hover:text-amber-200 underline underline-offset-4 transition-colors whitespace-nowrap"
              >
                {language === 'km' ? 'បើក Reels 9:16' : 'Open Reels Studio'}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
};
