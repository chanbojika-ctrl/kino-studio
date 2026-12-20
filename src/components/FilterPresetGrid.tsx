import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  RotateCcw,
  Star,
  Shuffle,
  Search,
  Eye,
  Trash2,
  BookmarkPlus,
  X,
} from 'lucide-react';
import { ColorGrade, Language, LutPresetId } from '../types/cinema';
import {
  LUT_CATEGORIES,
  LUT_PRESETS,
  LutCategory,
  blendLutGrade,
} from '../data/starterProject';
import { buildCanvasFilter } from '../utils/canvasRenderer';
import { resolveMediaUrl } from '../utils/mediaStore';
import {
  CustomFilterPreset,
  loadCustomFilters,
  loadFavoriteFilters,
  saveCustomFilters,
  saveFavoriteFilters,
} from '../utils/customFilters';

type ExtendedFilterTab = LutCategory | 'saved';

interface FilterPresetGridProps {
  activeLut: LutPresetId;
  intensity: number; // 0 to 100
  language: Language;
  compact?: boolean;
  previewUrl?: string;
  previewType?: 'image' | 'video';
  activeGrade?: ColorGrade;
  showApplyAll?: boolean;
  allowSaveCustom?: boolean;
  showQuickTone?: boolean;
  onSelectFilter: (grade: ColorGrade) => void;
  onAdjustGrade?: (patch: Partial<ColorGrade>) => void;
  onReset?: () => void;
  onApplyAll?: (grade: ColorGrade) => void;
  onBypassChange?: (bypassing: boolean) => void;
}

export const FilterPresetGrid: React.FC<FilterPresetGridProps> = ({
  activeLut,
  intensity,
  language,
  compact = false,
  previewUrl,
  previewType = 'image',
  activeGrade,
  showApplyAll = false,
  allowSaveCustom = false,
  showQuickTone = false,
  onSelectFilter,
  onAdjustGrade,
  onReset,
  onApplyAll,
  onBypassChange,
}) => {
  const isKm = language === 'km';
  const [category, setCategory] = useState<ExtendedFilterTab>('all');
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [favorites, setFavorites] = useState<LutPresetId[]>(() => loadFavoriteFilters());
  const [customFilters, setCustomFilters] = useState<CustomFilterPreset[]>(() => loadCustomFilters());
  const [savingLook, setSavingLook] = useState(false);
  const [customName, setCustomName] = useState('');
  const [resolvedThumb, setResolvedThumb] = useState<string>('');
  const [bypassing, setBypassing] = useState(false);
  const [activeCustomId, setActiveCustomId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!previewUrl || previewType !== 'image') {
      setResolvedThumb('');
      return;
    }
    void resolveMediaUrl(previewUrl).then((url) => {
      if (!cancelled) setResolvedThumb(url || '');
    });
    return () => {
      cancelled = true;
    };
  }, [previewUrl, previewType]);

  const toggleFavorite = (e: React.MouseEvent, lutKey: LutPresetId) => {
    e.stopPropagation();
    setFavorites((prev) => {
      const next = prev.includes(lutKey) ? prev.filter((id) => id !== lutKey) : [...prev, lutKey];
      saveFavoriteFilters(next);
      return next;
    });
  };

  const handleSaveCustom = () => {
    if (!activeGrade) return;
    const label = customName.trim() || `${LUT_PRESETS[activeLut]?.name ?? 'Custom'} Mix`;
    const newItem: CustomFilterPreset = {
      id: `custom-lut-${Date.now()}`,
      name: label,
      grade: { ...activeGrade },
      createdAt: new Date().toISOString(),
    };
    const next = [newItem, ...customFilters].slice(0, 24);
    setCustomFilters(next);
    saveCustomFilters(next);
    setActiveCustomId(newItem.id);
    setCustomName('');
    setSavingLook(false);
    setCategory('saved');
  };

  const handleDeleteCustom = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    const next = customFilters.filter((item) => item.id !== id);
    setCustomFilters(next);
    saveCustomFilters(next);
    if (activeCustomId === id) setActiveCustomId(null);
  };

  const effectiveIntensity = Math.max(0, Math.min(100, intensity ?? 100));

  const visibleLuts = useMemo(() => {
    const allKeys = Object.keys(LUT_PRESETS) as LutPresetId[];
    const trimmed = query.trim().toLowerCase();
    return allKeys.filter((k) => {
      if (category === 'saved' && !favorites.includes(k)) return false;
      if (category !== 'all' && category !== 'saved' && LUT_PRESETS[k].category !== category) {
        return false;
      }
      if (!trimmed) return true;
      const p = LUT_PRESETS[k];
      return (
        p.name.toLowerCase().includes(trimmed) ||
        p.nameKm.toLowerCase().includes(trimmed) ||
        p.category.toLowerCase().includes(trimmed)
      );
    });
  }, [category, favorites, query]);

  const visibleCustom = useMemo(() => {
    if (category !== 'saved' && category !== 'all') return [];
    const trimmed = query.trim().toLowerCase();
    return customFilters.filter((c) => !trimmed || c.name.toLowerCase().includes(trimmed));
  }, [category, customFilters, query]);

  const handleShuffle = () => {
    const candidates = (Object.keys(LUT_PRESETS) as LutPresetId[]).filter(
      (k) => k !== 'rec709' && k !== activeLut
    );
    if (candidates.length === 0) return;
    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    setActiveCustomId(null);
    onSelectFilter(blendLutGrade(pick, Math.max(65, effectiveIntensity || 85)));
  };

  const setBypass = (val: boolean) => {
    setBypassing(val);
    onBypassChange?.(val);
  };

  const tabs: Array<{ id: ExtendedFilterTab; label: string }> = [
    ...LUT_CATEGORIES.map((c) => ({ id: c.id as ExtendedFilterTab, label: isKm ? c.labelKm : c.labelEn })),
    {
      id: 'saved',
      label: `${isKm ? 'រក្សាទុក' : 'Saved'}${favorites.length + customFilters.length > 0 ? ` (${favorites.length + customFilters.length})` : ''}`,
    },
  ];

  return (
    <div className="space-y-2.5">
      {/* Utility Bar: Search / Shuffle / Hold-to-Compare / Save Custom */}
      <div className="flex items-center gap-1">
        {searchOpen ? (
          <div className="flex-1 flex items-center gap-1.5 px-2 py-1 rounded-md bg-[#0B0D12] border border-amber-400/45">
            <Search className="w-3 h-3 text-amber-300 shrink-0" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={isKm ? 'ស្វែងរក Filter...' : 'Search filter...'}
              className="flex-1 min-w-0 bg-transparent text-[11px] text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setSearchOpen(false);
              }}
              className="text-zinc-500 hover:text-zinc-200"
              aria-label="Close search"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            title={isKm ? 'ស្វែងរក Filter' : 'Search Filters'}
            className="flex-1 px-2 py-1 rounded-md bg-[#0B0D12] border border-white/8 hover:border-white/20 text-[11px] text-zinc-400 hover:text-zinc-200 flex items-center gap-1.5 transition-colors"
          >
            <Search className="w-3 h-3 shrink-0" />
            <span className="truncate">{isKm ? 'ស្វែងរក...' : 'Search...'}</span>
          </button>
        )}

        <button
          type="button"
          onClick={handleShuffle}
          title={isKm ? 'សាកល្បង Filter ចៃដន្យ' : 'Shuffle Random Look'}
          className="p-1.5 rounded-md bg-[#161922] hover:bg-zinc-800 border border-white/8 text-zinc-300 hover:text-amber-300 transition-colors shrink-0"
        >
          <Shuffle className="w-3.5 h-3.5" />
        </button>

        {onBypassChange && (
          <button
            type="button"
            onMouseDown={() => setBypass(true)}
            onMouseUp={() => setBypass(false)}
            onMouseLeave={() => bypassing && setBypass(false)}
            onTouchStart={() => setBypass(true)}
            onTouchEnd={() => setBypass(false)}
            title={isKm ? 'ចុចឱ្យជាប់ដើម្បីមើលពណ៌ដើម (Before / After)' : 'Hold to Compare Original (Before / After)'}
            className={`p-1.5 rounded-md border transition-colors shrink-0 ${
              bypassing
                ? 'bg-amber-400 text-zinc-950 border-amber-400'
                : 'bg-[#161922] border-white/8 text-zinc-300 hover:text-zinc-100'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
          </button>
        )}

        {allowSaveCustom && activeGrade && (
          <button
            type="button"
            onClick={() => setSavingLook((v) => !v)}
            title={isKm ? 'រក្សាទុកពណ៌បច្ចុប្បន្នជា Filter ផ្ទាល់ខ្លួន' : 'Save Current Grade as Custom Filter'}
            className={`p-1.5 rounded-md border transition-colors shrink-0 ${
              savingLook
                ? 'bg-amber-400/20 border-amber-400/50 text-amber-200'
                : 'bg-[#161922] border-white/8 text-zinc-300 hover:text-amber-300'
            }`}
          >
            <BookmarkPlus className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Inline Save Custom Filter Form */}
      {savingLook && allowSaveCustom && (
        <div className="flex items-center gap-1.5 p-2 rounded-md bg-[#0E1118] border border-amber-400/35">
          <input
            type="text"
            autoFocus
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleSaveCustom();
              if (e.key === 'Escape') setSavingLook(false);
            }}
            placeholder={isKm ? 'ដាក់ឈ្មោះ Filter ផ្ទាល់ខ្លួន...' : 'Name custom filter...'}
            className="flex-1 min-w-0 bg-transparent text-[11px] text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={handleSaveCustom}
            className="px-2 py-1 rounded bg-amber-400 hover:bg-amber-300 text-zinc-950 text-[10px] font-semibold shrink-0"
          >
            {isKm ? 'រក្សាទុក' : 'Save'}
          </button>
        </div>
      )}

      {/* Category Tabs */}
      <div className="flex items-center gap-0.5 overflow-x-auto no-scrollbar p-0.5 rounded-md bg-[#0B0D12] border border-white/8">
        {tabs.map((tab) => {
          const isActive = category === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategory(tab.id)}
              className={`px-2 py-1 text-[10px] font-medium rounded whitespace-nowrap shrink-0 transition-colors ${
                isActive
                  ? 'bg-zinc-200 text-zinc-950 font-semibold'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Swatch / Live Thumbnail Filter Buttons Grid */}
      <div className={`grid grid-cols-2 gap-1.5 ${compact ? 'max-h-56 overflow-y-auto pr-0.5' : ''}`}>
        {visibleCustom.map((item) => {
          const isSelected = activeCustomId === item.id;
          return (
            <div
              key={item.id}
              onClick={() => {
                setActiveCustomId(item.id);
                onSelectFilter({ ...item.grade });
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setActiveCustomId(item.id);
                  onSelectFilter({ ...item.grade });
                }
              }}
              className={`group rounded-md border overflow-hidden text-left cursor-pointer transition-all ${
                isSelected
                  ? 'border-amber-400 bg-amber-400/12'
                  : 'border-white/10 bg-[#151821] hover:border-white/25'
              }`}
            >
              <div className="h-9 w-full relative overflow-hidden bg-[#0E1016]">
                {resolvedThumb ? (
                  <img
                    src={resolvedThumb}
                    alt=""
                    className="w-full h-full object-cover"
                    style={{ filter: buildCanvasFilter(item.grade) }}
                  />
                ) : (
                  <div
                    className="w-full h-full"
                    style={{ background: LUT_PRESETS[item.grade.lut]?.swatch }}
                  />
                )}
                <button
                  type="button"
                  onClick={(e) => handleDeleteCustom(e, item.id)}
                  title={isKm ? 'លុប' : 'Delete custom filter'}
                  className="absolute top-1 left-1 p-0.5 rounded bg-black/60 text-zinc-300 hover:text-red-300 opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  <Trash2 className="w-2.5 h-2.5" />
                </button>
                <span className="absolute bottom-0.5 left-1 text-[8px] font-mono-tc uppercase px-1 rounded bg-black/60 text-amber-200">
                  My
                </span>
                {isSelected && (
                  <span className="absolute top-1 right-1 w-3.5 h-3.5 rounded-full bg-amber-400 text-zinc-950 flex items-center justify-center shadow">
                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                  </span>
                )}
              </div>
              <div className="px-2 py-1 flex items-center justify-between gap-1">
                <span className="text-[11px] truncate text-zinc-200 font-medium">
                  {item.name}
                </span>
              </div>
            </div>
          );
        })}

        {visibleLuts.map((lutKey) => {
          const preset = LUT_PRESETS[lutKey];
          const isSelected = !activeCustomId && activeLut === lutKey;
          const isFav = favorites.includes(lutKey);
          const previewGrade = { lut: lutKey, ...preset.grade };

          return (
            <div
              key={lutKey}
              onClick={() => {
                setActiveCustomId(null);
                onSelectFilter(
                  blendLutGrade(lutKey, lutKey === 'rec709' ? 100 : effectiveIntensity || 100)
                );
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setActiveCustomId(null);
                  onSelectFilter(
                    blendLutGrade(lutKey, lutKey === 'rec709' ? 100 : effectiveIntensity || 100)
                  );
                }
              }}
              className={`group rounded-md border overflow-hidden text-left cursor-pointer transition-all ${
                isSelected
                  ? 'border-amber-400 bg-amber-400/12'
                  : 'border-white/8 bg-[#151821] hover:border-white/25'
              }`}
            >
              <div className={`${resolvedThumb ? 'h-10' : 'h-6'} w-full relative overflow-hidden bg-[#0E1016]`}>
                {resolvedThumb ? (
                  <img
                    src={resolvedThumb}
                    alt=""
                    className="w-full h-full object-cover"
                    style={{ filter: buildCanvasFilter(previewGrade) }}
                  />
                ) : (
                  <div className="w-full h-full" style={{ background: preset.swatch }} />
                )}
                <button
                  type="button"
                  onClick={(e) => toggleFavorite(e, lutKey)}
                  title={isFav ? (isKm ? 'ដកចេញពីចំណូលចិត្ត' : 'Unfavorite') : (isKm ? 'ដាក់ចូលចំណូលចិត្ត' : 'Favorite')}
                  className={`absolute top-1 left-1 p-0.5 rounded bg-black/55 transition-opacity ${
                    isFav ? 'opacity-100 text-amber-300' : 'opacity-0 group-hover:opacity-100 text-zinc-200 hover:text-amber-300'
                  }`}
                >
                  <Star className={`w-2.5 h-2.5 ${isFav ? 'fill-current' : ''}`} />
                </button>
                {isSelected && (
                  <span className="absolute top-1 right-1 w-3.5 h-3.5 rounded-full bg-amber-400 text-zinc-950 flex items-center justify-center shadow">
                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                  </span>
                )}
              </div>
              <div className="px-2 py-1.5 flex items-center justify-between gap-1">
                <span
                  className={`text-[11px] truncate ${
                    isSelected ? 'text-amber-200 font-semibold' : 'text-zinc-200 font-medium'
                  }`}
                >
                  {isKm ? preset.nameKm : preset.name}
                </span>
              </div>
            </div>
          );
        })}

        {visibleLuts.length === 0 && visibleCustom.length === 0 && (
          <div className="col-span-2 py-4 text-center text-[11px] text-zinc-500">
            {category === 'saved'
              ? isKm
                ? 'ចុចរូបផ្កាយ ឬរក្សាទុក Filter ផ្ទាល់ខ្លួន។'
                : 'Star any preset or save your custom look.'
              : isKm
              ? 'រកមិនឃើញ Filter ទេ។'
              : 'No matching filters found.'}
          </div>
        )}
      </div>

      {/* Filter Intensity Blend Slider + Quick Stops */}
      <div className="pt-1.5 border-t border-white/8 space-y-1.5">
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="text-zinc-300">{isKm ? 'កម្រិត Filter' : 'Filter Strength'}</span>
          <div className="flex items-center gap-1">
            {[25, 50, 75, 100].map((stop) => (
              <button
                key={stop}
                type="button"
                onClick={() => {
                  setActiveCustomId(null);
                  onSelectFilter(blendLutGrade(activeLut, stop));
                }}
                className={`px-1 py-0.5 rounded text-[9px] font-mono-tc tabular-nums transition-colors ${
                  effectiveIntensity === stop
                    ? 'bg-amber-400/20 text-amber-300 font-semibold'
                    : 'text-zinc-500 hover:text-zinc-200'
                }`}
              >
                {stop}%
              </button>
            ))}
          </div>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={effectiveIntensity}
          onChange={(e) => {
            setActiveCustomId(null);
            onSelectFilter(blendLutGrade(activeLut, Number(e.target.value)));
          }}
          className="w-full h-1.5 accent-amber-400 cursor-pointer"
        />
      </div>

      {/* Quick White Balance & Shadow Tone Sliders (for Monitor Popover) */}
      {showQuickTone && activeGrade && onAdjustGrade && (
        <div className="pt-2 border-t border-white/8 space-y-2">
          <div className="text-[10px] font-medium uppercase tracking-wider text-zinc-400">
            {isKm ? 'តុល្យភាពពណ៌ & ស្រមោល' : 'Temp · Tint · Shadows'}
          </div>
          {(
            [
              {
                key: 'temperature' as const,
                label: isKm ? 'សីតុណ្ហភាព (Temp)' : 'Temperature',
                min: -30,
                max: 30,
                val: activeGrade.temperature ?? 0,
                gradient: 'linear-gradient(90deg, #3b82f6 0%, #52525b 50%, #f59e0b 100%)',
              },
              {
                key: 'tint' as const,
                label: isKm ? 'លំអៀងពណ៌ (Tint)' : 'Tint',
                min: -30,
                max: 30,
                val: activeGrade.tint ?? 0,
                gradient: 'linear-gradient(90deg, #22c55e 0%, #52525b 50%, #ec4899 100%)',
              },
              {
                key: 'shadows' as const,
                label: isKm ? 'ស្រមោល (Shadows)' : 'Shadows',
                min: -40,
                max: 40,
                val: activeGrade.shadows ?? 0,
                gradient: 'linear-gradient(90deg, #09090b 0%, #52525b 50%, #a1a1aa 100%)',
              },
            ]
          ).map((ctrl) => (
            <div key={ctrl.key} className="space-y-0.5">
              <div className="flex items-center justify-between text-[10px]">
                <span className="text-zinc-300">{ctrl.label}</span>
                <button
                  type="button"
                  onClick={() => onAdjustGrade({ [ctrl.key]: 0 })}
                  title={isKm ? 'ចុចដើម្បីកំណត់ 0' : 'Click to reset to 0'}
                  className="font-mono-tc tabular-nums text-zinc-400 hover:text-amber-300"
                >
                  {ctrl.val > 0 ? `+${ctrl.val}` : ctrl.val}
                </button>
              </div>
              <div className="relative h-2 flex items-center">
                <div
                  className="w-full h-1 rounded-full opacity-75 pointer-events-none"
                  style={{ background: ctrl.gradient }}
                />
                <input
                  type="range"
                  min={ctrl.min}
                  max={ctrl.max}
                  step={1}
                  value={ctrl.val}
                  onChange={(e) => onAdjustGrade({ [ctrl.key]: Number(e.target.value) })}
                  className="absolute inset-0 w-full h-full opacity-95 cursor-pointer accent-amber-400 bg-transparent"
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {(onReset || (showApplyAll && onApplyAll)) && (
        <div className="grid grid-cols-3 gap-1.5 pt-1">
          {onReset && (
            <button
              type="button"
              onClick={() => {
                setActiveCustomId(null);
                onReset();
              }}
              className={`py-1.5 px-2 rounded border border-white/10 bg-[#161922] hover:bg-zinc-800 text-[11px] text-zinc-300 flex items-center justify-center gap-1 transition-colors ${
                showApplyAll && onApplyAll ? 'col-span-1' : 'col-span-3'
              }`}
            >
              <RotateCcw className="w-3 h-3 shrink-0" />
              <span>{isKm ? 'ពណ៌ដើម' : 'Reset'}</span>
            </button>
          )}
          {showApplyAll && onApplyAll && (
            <button
              type="button"
              onClick={() => onApplyAll(activeGrade ?? blendLutGrade(activeLut, effectiveIntensity))}
              className={`${
                onReset ? 'col-span-2' : 'col-span-3'
              } py-1.5 px-2.5 rounded border border-amber-400/35 bg-amber-400/12 hover:bg-amber-400/20 text-[11px] font-medium text-amber-200 transition-colors`}
            >
              {isKm ? 'អនុវត្តលើគ្រប់ឈុត' : 'Apply to All Shots'}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
