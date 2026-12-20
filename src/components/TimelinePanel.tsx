import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Scissors,
  Copy,
  Trash2,
  ArrowLeft,
  ArrowRight,
  ZoomIn,
  ZoomOut,
  Maximize,
  RotateCcw,
  Undo2,
  Redo2,
  Film,
  Type as TypeIcon,
  Mic,
  Music,
  Captions,
  Bookmark,
  Magnet,
  Eye,
  EyeOff,
  Volume2,
  VolumeX,
  Wand2,
  Loader2,
  Disc,
} from 'lucide-react';
import {
  AudioTrackClip,
  Language,
  ShotClip,
  SubtitleCue,
  TimelineMarker,
} from '../types/cinema';
import { buildClipTimeline } from '../utils/canvasRenderer';
import {
  evaluateKeyframeProperty,
  hasPropertyKeyframes,
  sortKeyframes,
  updateKeyframeTime,
  upsertClipKeyframe,
  evaluateClipTransform,
} from '../utils/keyframes';
import { formatShortSec } from '../utils/timecode';
import { playheadBus } from '../utils/playheadBus';
import { resolveMediaUrl, getSyncResolvedUrl } from '../utils/mediaStore';
import { AudioWaveformCanvas } from './AudioWaveformCanvas';
import { TRANSLATIONS } from '../i18n/translations';

interface TimelinePanelProps {
  clips: ShotClip[];
  audioClips: AudioTrackClip[];
  subtitles: SubtitleCue[];
  markers: TimelineMarker[];
  selectedClipId: string | null;
  selectedAudioId: string | null;
  selectedSubtitleId: string | null;
  currentTime: number;
  language: Language;
  canUndo: boolean;
  canRedo: boolean;
  muteA1: boolean;
  muteA2: boolean;
  hideTitles: boolean;
  hideSubs: boolean;
  onToggleMuteA1: () => void;
  onToggleMuteA2: () => void;
  onToggleHideTitles: () => void;
  onToggleHideSubs: () => void;
  onSelectClip: (id: string) => void;
  onSelectAudio: (id: string | null) => void;
  onSelectSubtitle: (id: string | null) => void;
  onSeek: (t: number) => void;
  onSplitAtPlayhead: () => void;
  onDuplicateClip: (id: string) => void;
  onDeleteClip: (id: string) => void;
  onMoveClip: (id: string, dir: -1 | 1) => void;
  onReorderClip: (fromId: string, toId: string) => void;
  onResizeClip: (id: string, durationSec: number) => void;
  onTrimClipStart: (id: string, trimStartSec: number, durationSec: number) => void;
  onMoveAudioClip: (id: string, startTimeSec: number) => void;
  onResizeAudioClip: (id: string, durationSec: number) => void;
  onUpdateAudioClip?: (id: string, patch: Partial<AudioTrackClip>) => void;
  onDeleteAudioClip: (id: string) => void;
  onMoveSubtitle: (id: string, startTimeSec: number) => void;
  onResizeSubtitle: (id: string, endTimeSec: number) => void;
  onAddMarkerAtPlayhead: () => void;
  onDeleteMarker: (id: string) => void;
  onUpdateClip: (id: string, patch: Partial<ShotClip>) => void;
  onUndo: () => void;
  onRedo: () => void;
  onResetProject: () => void;
  autoEditionLoading?: boolean;
  onAutoEdition?: () => void;
  onOpenRingTools?: () => void;
}

export const TimelinePanel: React.FC<TimelinePanelProps> = ({
  clips,
  audioClips,
  subtitles,
  markers,
  selectedClipId,
  selectedAudioId,
  selectedSubtitleId,
  currentTime,
  language,
  canUndo,
  canRedo,
  muteA1,
  muteA2,
  hideTitles,
  hideSubs,
  onToggleMuteA1,
  onToggleMuteA2,
  onToggleHideTitles,
  onToggleHideSubs,
  onSelectClip,
  onSelectAudio,
  onSelectSubtitle,
  onSeek,
  onSplitAtPlayhead,
  onDuplicateClip,
  onDeleteClip,
  onMoveClip,
  onReorderClip,
  onResizeClip,
  onTrimClipStart,
  onMoveAudioClip,
  onResizeAudioClip,
  onUpdateAudioClip,
  onDeleteAudioClip,
  onMoveSubtitle,
  onResizeSubtitle,
  onAddMarkerAtPlayhead,
  onDeleteMarker,
  onUpdateClip,
  onUndo,
  onRedo,
  onResetProject,
  autoEditionLoading,
  onAutoEdition,
  onOpenRingTools,
}) => {
  const t = TRANSLATIONS[language];
  const [pxPerSec, setPxPerSec] = useState(34);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [draggedClipId, setDraggedClipId] = useState<string | null>(null);
  const [dropTargetClipId, setDropTargetClipId] = useState<string | null>(null);
  const [trimReadout, setTrimReadout] = useState<string | null>(null);
  const [resolvedThumbs, setResolvedThumbs] = useState<Record<string, string>>({});
  const [hoverAudioCue, setHoverAudioCue] = useState<{
    audioId: string;
    xPx: number;
    timeSec: number;
  } | null>(null);

  const trackContainerRef = useRef<HTMLDivElement | null>(null);
  const needleRef = useRef<HTMLDivElement | null>(null);
  const isScrubbingRef = useRef(false);

  // Resolve any idb:// image thumbnails for V1 strip
  useEffect(() => {
    let cancelled = false;
    clips.forEach((c) => {
      if (c.mediaType === 'image' && c.mediaUrl.startsWith('idb://') && !resolvedThumbs[c.id]) {
        void resolveMediaUrl(c.mediaUrl).then((url) => {
          if (!cancelled && url) {
            setResolvedThumbs((prev) => ({ ...prev, [c.id]: url }));
          }
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [clips, resolvedThumbs]);

  useEffect(() => {
    if (needleRef.current) {
      needleRef.current.style.transform = `translate3d(${currentTime * pxPerSec}px, 0, 0)`;
    }
    return playheadBus.subscribe((liveTime) => {
      const x = liveTime * pxPerSec;
      if (needleRef.current) {
        needleRef.current.style.transform = `translate3d(${x}px, 0, 0)`;
      }
      const el = trackContainerRef.current;
      if (el && !isScrubbingRef.current) {
        const viewLeft = el.scrollLeft;
        const viewRight = viewLeft + el.clientWidth;
        if (x > viewRight - 32 || x < viewLeft) {
          el.scrollLeft = Math.max(0, x - el.clientWidth * 0.25);
        }
      }
    });
  }, [currentTime, pxPerSec]);

  const resizingRef = useRef<{
    clipId: string;
    startX: number;
    startDur: number;
    maxDur: number;
  } | null>(null);
  const trimmingStartRef = useRef<{
    clipId: string;
    startX: number;
    origTrimStart: number;
    origDur: number;
    rate: number;
  } | null>(null);
  const draggingAudioRef = useRef<{
    audioId: string;
    startX: number;
    origStartSec: number;
  } | null>(null);
  const resizingAudioRef = useRef<{
    audioId: string;
    startX: number;
    origStartSec: number;
    origDur: number;
  } | null>(null);
  const draggingSubRef = useRef<{
    subId: string;
    startX: number;
    origStartSec: number;
  } | null>(null);
  const resizingSubRef = useRef<{
    subId: string;
    startX: number;
    startTimeSec: number;
    origEndSec: number;
  } | null>(null);
  const draggingFadeRef = useRef<{
    audioId: string;
    side: 'in' | 'out';
    startX: number;
    origFadeSec: number;
    durationSec: number;
  } | null>(null);
  const draggingKfRef = useRef<{
    clipId: string;
    kfId: string;
    startX: number;
    origTimeSec: number;
    durationSec: number;
  } | null>(null);

  const { windows, totalDuration } = useMemo(() => buildClipTimeline(clips), [clips]);
  const timelineWidth = Math.max(760, Math.ceil((totalDuration + 4) * pxPerSec));

  const snapPoints = useMemo(() => {
    const pts = new Set<number>([0, Number(currentTime.toFixed(1))]);
    windows.forEach((w) => {
      pts.add(w.startSec);
      pts.add(w.endSec);
    });
    markers.forEach((m) => pts.add(m.timeSec));
    return Array.from(pts);
  }, [windows, markers, currentTime]);

  const applySnap = (rawSec: number) => {
    if (!snapEnabled) return Math.max(0, Number(rawSec.toFixed(1)));
    let best = rawSec;
    let minDiff = 0.28;
    for (const pt of snapPoints) {
      const diff = Math.abs(pt - rawSec);
      if (diff < minDiff) {
        minDiff = diff;
        best = pt;
      }
    }
    return Math.max(0, Number(best.toFixed(1)));
  };

  const seekFromClientX = (clientX: number) => {
    const el = trackContainerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = clientX - rect.left + el.scrollLeft;
    const nextTime = Math.max(0, Math.min(totalDuration, x / pxPerSec));
    onSeek(nextTime);
  };

  const handleZoomToFit = () => {
    const el = trackContainerRef.current;
    if (!el || totalDuration <= 0) return;
    const targetPx = Math.floor((el.clientWidth - 48) / Math.max(4, totalDuration + 1));
    setPxPerSec(Math.max(10, Math.min(64, targetPx)));
    el.scrollLeft = 0;
  };

  const ticks = useMemo(() => {
    const arr: number[] = [];
    const step = pxPerSec < 18 ? 10 : pxPerSec < 28 ? 5 : 2;
    const maxSec = Math.ceil(totalDuration + 4);
    for (let s = 0; s <= maxSec; s += step) {
      arr.push(s);
    }
    return arr;
  }, [totalDuration, pxPerSec]);

  const a1Clips = audioClips.filter((a) => a.track === 'A1');
  const a2Clips = audioClips.filter((a) => a.track === 'A2');

  const clearDragStates = () => {
    isScrubbingRef.current = false;
    resizingRef.current = null;
    trimmingStartRef.current = null;
    draggingAudioRef.current = null;
    resizingAudioRef.current = null;
    draggingFadeRef.current = null;
    draggingSubRef.current = null;
    resizingSubRef.current = null;
    draggingKfRef.current = null;
    setTrimReadout(null);
  };

  return (
    <section className="h-[286px] border-t border-white/8 bg-[#0E1014] flex flex-col shrink-0">
      {/* Timeline Action Bar */}
      <div className="h-10 px-4 border-b border-white/8 bg-[#12151B] flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            title="Undo (Ctrl+Z)"
            className="p-1.5 text-zinc-300 bg-[#1B1F27] hover:bg-zinc-700/70 disabled:opacity-35 rounded transition-colors shrink-0"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            title="Redo (Ctrl+Shift+Z)"
            className="p-1.5 text-zinc-300 bg-[#1B1F27] hover:bg-zinc-700/70 disabled:opacity-35 rounded transition-colors shrink-0"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>

          <div className="w-px h-4 bg-white/10 mx-1 shrink-0" />

          <button
            type="button"
            onClick={onSplitAtPlayhead}
            title="Split Video at Playhead (S)"
            className="px-2.5 py-1 text-xs text-zinc-200 bg-[#1B1F27] hover:bg-zinc-700/70 rounded flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <Scissors className="w-3.5 h-3.5 text-amber-400" />
            <span>{t.splitAtPlayhead}</span>
          </button>

          {onAutoEdition && (
            <button
              type="button"
              onClick={onAutoEdition}
              disabled={autoEditionLoading || clips.length === 0}
              title={language === 'km' ? 'កាត់តស្វ័យប្រវត្តិដោយ AI (Auto Edition)' : 'AI 1-Click Auto Edition'}
              className="px-2.5 py-1 text-xs text-amber-200 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 disabled:opacity-45 rounded flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              {autoEditionLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-300" />
              ) : (
                <Wand2 className="w-3.5 h-3.5 text-amber-300" />
              )}
              <span>{language === 'km' ? 'កាត់ត AI' : 'Auto Edit'}</span>
            </button>
          )}

          {onOpenRingTools && (
            <button
              type="button"
              onClick={onOpenRingTools}
              title={language === 'km' ? 'បើកម៉ឺនុយរង្វង់ Ring Tools (R)' : 'Open Ring Tools Dial (R)'}
              className="px-2.5 py-1 text-xs text-amber-200 bg-[#1B1F27] hover:bg-amber-400 hover:text-zinc-950 border border-amber-400/30 rounded-full flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <Disc className="w-3.5 h-3.5" />
              <span>Ring Tools</span>
            </button>
          )}

          <div className="w-px h-4 bg-white/10 mx-1 shrink-0" />

          <button
            type="button"
            onClick={onAddMarkerAtPlayhead}
            title="Add Cue Marker (M)"
            className="px-2 py-1 text-xs text-zinc-200 bg-[#1B1F27] hover:bg-zinc-700/70 rounded flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
          >
            <Bookmark className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden lg:inline">{language === 'km' ? 'ចំណាំ (M)' : 'Marker'}</span>
          </button>

          <button
            type="button"
            onClick={() => setSnapEnabled((s) => !s)}
            title={language === 'km' ? 'បើក/បិទការទាក់គែមឈុត' : 'Magnetic Snap'}
            className={`p-1.5 rounded border transition-colors shrink-0 ${
              snapEnabled
                ? 'bg-amber-400/15 border-amber-400/40 text-amber-300'
                : 'bg-[#1B1F27] border-transparent text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Magnet className="w-3.5 h-3.5" />
          </button>

          {selectedClipId && (
            <>
              <div className="w-px h-4 bg-white/10 mx-1 shrink-0" />
              <button
                type="button"
                onClick={() => {
                  const win = windows.find((w) => w.clip.id === selectedClipId);
                  if (!win) return;
                  const activeT = playheadBus.get();
                  const localT = Math.max(0, Math.min(win.clip.durationSec, activeT - win.startSec));
                  const evalVal = evaluateClipTransform(win.clip, localT);
                  onUpdateClip(win.clip.id, {
                    keyframes: upsertClipKeyframe(
                      win.clip.keyframes,
                      localT,
                      { opacity: evalVal.opacity, scale: evalVal.scale },
                      win.clip.durationSec
                    ),
                  });
                }}
                title={
                  language === 'km'
                    ? 'បន្ថែម Keyframe (ភាពថ្លា & ទំហំ) ត្រង់ Playhead'
                    : 'Add Opacity & Scale Keyframe at Playhead'
                }
                className="px-2 py-1 text-xs text-amber-200 bg-[#1B1F27] hover:bg-amber-400/15 border border-amber-400/30 rounded flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              >
                <span className="w-2 h-2 rotate-45 bg-amber-400 inline-block shrink-0" />
                <span className="hidden lg:inline">
                  {language === 'km' ? 'Keyframe' : 'Keyframe'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => onMoveClip(selectedClipId, -1)}
                className="p-1.5 text-zinc-300 bg-[#1B1F27] hover:bg-zinc-700/70 rounded transition-colors shrink-0"
                title="Move Left"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onMoveClip(selectedClipId, 1)}
                className="p-1.5 text-zinc-300 bg-[#1B1F27] hover:bg-zinc-700/70 rounded transition-colors shrink-0"
                title="Move Right"
              >
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onDuplicateClip(selectedClipId)}
                className="px-2.5 py-1 text-xs text-zinc-200 bg-[#1B1F27] hover:bg-zinc-700/70 rounded flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{t.duplicateShot}</span>
              </button>
              <button
                type="button"
                onClick={() => onDeleteClip(selectedClipId)}
                disabled={clips.length <= 1}
                className="px-2.5 py-1 text-xs text-red-300 bg-[#1B1F27] hover:bg-red-950/60 disabled:opacity-40 rounded flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{t.deleteShot}</span>
              </button>
            </>
          )}

          {trimReadout && (
            <span className="ml-2 px-2 py-0.5 rounded bg-amber-400/15 border border-amber-400/30 text-[11px] font-mono-tc text-amber-300 whitespace-nowrap shrink-0">
              {trimReadout}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <span className="hidden 2xl:inline text-[11px] font-mono-tc text-zinc-500">
            Space Play · J/L Shuttle · S Split · Del Remove
          </span>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setPxPerSec((p) => Math.max(10, p - 6))}
              className="p-1 text-zinc-400 hover:text-zinc-100 rounded"
              title="Zoom Out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <input
              type="range"
              min={10}
              max={64}
              value={pxPerSec}
              onChange={(e) => setPxPerSec(Number(e.target.value))}
              className="w-16 h-1 cursor-pointer"
            />
            <button
              type="button"
              onClick={() => setPxPerSec((p) => Math.min(64, p + 6))}
              className="p-1 text-zinc-400 hover:text-zinc-100 rounded"
              title="Zoom In"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleZoomToFit}
              title={language === 'km' ? 'ពង្រីកបង្រួមឱ្យសមនឹងអេក្រង់' : 'Zoom to Fit Timeline'}
              className="px-1.5 py-0.5 text-[10px] font-mono-tc bg-[#1B1F27] hover:bg-zinc-700/70 text-zinc-300 rounded flex items-center gap-1 shrink-0"
            >
              <Maximize className="w-3 h-3" />
              <span>Fit</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onResetProject}
            className="px-2.5 py-1 text-xs text-zinc-400 hover:text-zinc-100 bg-[#1B1F27] rounded flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <RotateCcw className="w-3 h-3" />
            <span>{t.resetProject}</span>
          </button>
        </div>
      </div>

      {/* Track Headers + Scrollable Ruler & Tracks */}
      <div className="flex-1 min-h-0 flex">
        {/* Track Labels Column with Mute & Visibility Switches */}
        <div className="w-32 border-r border-white/8 bg-[#101217] flex flex-col shrink-0">
          <div className="h-6 border-b border-white/8 px-2.5 flex items-center text-[10px] font-mono-tc text-zinc-500">
            TC
          </div>
          <div className="h-14 border-b border-white/5 px-2.5 flex items-center gap-2 text-xs text-zinc-300 font-medium">
            <Film className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="truncate">V1 Video</span>
          </div>
          <div className="h-9 border-b border-white/5 px-2.5 flex items-center justify-between gap-1 text-xs text-zinc-400">
            <div className="flex items-center gap-1.5 min-w-0">
              <TypeIcon className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span className="truncate">V2 Titles</span>
            </div>
            <button
              type="button"
              onClick={onToggleHideTitles}
              title={hideTitles ? 'Show Titles (V2)' : 'Hide Titles (V2)'}
              className={`p-1 rounded transition-colors ${hideTitles ? 'text-red-400 bg-red-500/10' : 'text-zinc-500 hover:text-zinc-200'}`}
            >
              {hideTitles ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
            </button>
          </div>
          <div className="h-12 border-b border-white/5 px-2.5 flex items-center justify-between gap-1 text-xs text-zinc-400">
            <div className="flex items-center gap-1.5 min-w-0">
              <Mic className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="truncate">A1 Voice</span>
            </div>
            <button
              type="button"
              onClick={onToggleMuteA1}
              title={muteA1 ? 'Unmute A1 Voice' : 'Mute A1 Voice'}
              className={`p-1 rounded transition-colors ${muteA1 ? 'text-red-400 bg-red-500/10' : 'text-zinc-500 hover:text-zinc-200'}`}
            >
              {muteA1 ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
            </button>
          </div>
          <div className="h-12 border-b border-white/5 px-2.5 flex items-center justify-between gap-1 text-xs text-zinc-400">
            <div className="flex items-center gap-1.5 min-w-0">
              <Music className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
              <span className="truncate">A2 Score</span>
            </div>
            <button
              type="button"
              onClick={onToggleMuteA2}
              title={muteA2 ? 'Unmute A2 Score' : 'Mute A2 Score'}
              className={`p-1 rounded transition-colors ${muteA2 ? 'text-red-400 bg-red-500/10' : 'text-zinc-500 hover:text-zinc-200'}`}
            >
              {muteA2 ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
            </button>
          </div>
          <div className="h-9 px-2.5 flex items-center justify-between gap-1 text-xs text-zinc-400">
            <div className="flex items-center gap-1.5 min-w-0">
              <Captions className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
              <span className="truncate">S1 Subs</span>
            </div>
            <button
              type="button"
              onClick={onToggleHideSubs}
              title={hideSubs ? 'Show Subtitles (S1)' : 'Hide Subtitles (S1)'}
              className={`p-1 rounded transition-colors ${hideSubs ? 'text-red-400 bg-red-500/10' : 'text-zinc-500 hover:text-zinc-200'}`}
            >
              {hideSubs ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
            </button>
          </div>
        </div>

        {/* Scrollable Tracks */}
        <div
          ref={trackContainerRef}
          onMouseDown={(e) => {
            if ((e.target as HTMLElement).dataset.ruler === 'true') {
              isScrubbingRef.current = true;
              seekFromClientX(e.clientX);
            }
          }}
          onMouseMove={(e) => {
            if (resizingRef.current) {
              const deltaPx = e.clientX - resizingRef.current.startX;
              const deltaSec = deltaPx / pxPerSec;
              const nextDur = Math.max(
                1.0,
                Math.min(resizingRef.current.maxDur, Number((resizingRef.current.startDur + deltaSec).toFixed(1)))
              );
              setTrimReadout(`${nextDur.toFixed(1)}s`);
              onResizeClip(resizingRef.current.clipId, nextDur);
              return;
            }
            if (trimmingStartRef.current) {
              const { clipId, startX, origTrimStart, origDur, rate } = trimmingStartRef.current;
              const deltaSec = (e.clientX - startX) / pxPerSec;
              const clampedDelta = Math.max(-origTrimStart / rate, Math.min(origDur - 1.0, deltaSec));
              const nextTrim = Math.max(0, Number((origTrimStart + clampedDelta * rate).toFixed(1)));
              const nextDur = Math.max(1.0, Number((origDur - clampedDelta).toFixed(1)));
              setTrimReadout(`In ${nextTrim.toFixed(1)}s · ${nextDur.toFixed(1)}s`);
              onTrimClipStart(clipId, nextTrim, nextDur);
              return;
            }
            if (draggingFadeRef.current && onUpdateAudioClip) {
              const { audioId, side, startX, origFadeSec, durationSec } = draggingFadeRef.current;
              const deltaSec = (e.clientX - startX) / pxPerSec;
              const maxFade = Math.min(2.0, durationSec * 0.45);
              const rawFade = side === 'in' ? origFadeSec + deltaSec : origFadeSec - deltaSec;
              const nextFade = Math.max(0, Math.min(maxFade, Number(rawFade.toFixed(1))));
              setTrimReadout(`${side === 'in' ? 'Fade In' : 'Fade Out'} ${nextFade.toFixed(1)}s`);
              onUpdateAudioClip(
                audioId,
                side === 'in' ? { fadeInSec: nextFade } : { fadeOutSec: nextFade }
              );
              return;
            }
            if (draggingAudioRef.current) {
              const deltaPx = e.clientX - draggingAudioRef.current.startX;
              const rawStart = draggingAudioRef.current.origStartSec + deltaPx / pxPerSec;
              const snapped = applySnap(rawStart);
              setTrimReadout(`@${snapped.toFixed(1)}s`);
              onMoveAudioClip(draggingAudioRef.current.audioId, snapped);
              return;
            }
            if (resizingAudioRef.current) {
              const { audioId, startX, origStartSec, origDur } = resizingAudioRef.current;
              const deltaSec = (e.clientX - startX) / pxPerSec;
              const rawEnd = origStartSec + origDur + deltaSec;
              const snappedEnd = applySnap(rawEnd);
              const nextDur = Math.max(0.8, Number((snappedEnd - origStartSec).toFixed(1)));
              setTrimReadout(`${nextDur.toFixed(1)}s`);
              onResizeAudioClip(audioId, nextDur);
              return;
            }
            if (draggingSubRef.current) {
              const deltaPx = e.clientX - draggingSubRef.current.startX;
              const rawStart = draggingSubRef.current.origStartSec + deltaPx / pxPerSec;
              const snapped = applySnap(rawStart);
              setTrimReadout(`Sub @${snapped.toFixed(1)}s`);
              onMoveSubtitle(draggingSubRef.current.subId, snapped);
              return;
            }
            if (resizingSubRef.current) {
              const { subId, startX, startTimeSec, origEndSec } = resizingSubRef.current;
              const deltaSec = (e.clientX - startX) / pxPerSec;
              const snappedEnd = applySnap(origEndSec + deltaSec);
              const nextEnd = Math.max(startTimeSec + 0.5, snappedEnd);
              setTrimReadout(`${(nextEnd - startTimeSec).toFixed(1)}s`);
              onResizeSubtitle(subId, nextEnd);
              return;
            }
            if (draggingKfRef.current) {
              const { clipId, kfId, startX, origTimeSec, durationSec } = draggingKfRef.current;
              const deltaSec = (e.clientX - startX) / pxPerSec;
              const nextTime = Math.max(0, Math.min(durationSec, Number((origTimeSec + deltaSec).toFixed(2))));
              const targetClip = clips.find((c) => c.id === clipId);
              if (targetClip) {
                setTrimReadout(`◆ ${nextTime.toFixed(2)}s`);
                onUpdateClip(clipId, {
                  keyframes: updateKeyframeTime(targetClip.keyframes, kfId, nextTime, durationSec),
                });
              }
              return;
            }
            if (isScrubbingRef.current) {
              seekFromClientX(e.clientX);
            }
          }}
          onMouseUp={clearDragStates}
          onMouseLeave={clearDragStates}
          className="flex-1 overflow-x-auto overflow-y-hidden relative bg-[#0B0C0E] select-none"
        >
          <div style={{ width: timelineWidth }} className="relative h-full flex flex-col">
            {/* Time Ruler + Cue Markers */}
            <div
              data-ruler="true"
              onClick={(e) => seekFromClientX(e.clientX)}
              className="h-6 border-b border-white/8 bg-[#13161D] relative cursor-pointer"
            >
              {ticks.map((sec) => (
                <div
                  key={sec}
                  data-ruler="true"
                  style={{ left: sec * pxPerSec }}
                  className="absolute top-0 bottom-0 border-l border-white/12 pl-1 flex items-center pointer-events-none"
                >
                  <span className="text-[10px] font-mono-tc text-zinc-500">
                    {formatShortSec(sec)}
                  </span>
                </div>
              ))}

              {markers.map((mk) => (
                <div
                  key={mk.id}
                  style={{ left: mk.timeSec * pxPerSec }}
                  className="absolute top-0.5 bottom-0.5 z-10 flex items-center gap-1 -ml-1.5 group"
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSeek(mk.timeSec);
                    }}
                    title={`${mk.label} (${mk.timeSec.toFixed(1)}s)`}
                    className="px-1.5 h-4 rounded-sm bg-amber-400 text-zinc-950 text-[9px] font-mono-tc font-semibold flex items-center gap-1 shadow"
                  >
                    <span>{mk.label}</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteMarker(mk.id);
                    }}
                    className="opacity-0 group-hover:opacity-100 text-[10px] text-zinc-300 hover:text-red-400 bg-[#12151B] rounded px-1"
                    title="Remove marker"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>

            {/* V1 Video Track (Left Slip-Trim + Drag-to-Reorder + Right Trim Duration) */}
            <div className="h-14 border-b border-white/5 relative bg-[#0D0F13]">
              {windows.map((win) => {
                const isSelected = win.clip.id === selectedClipId;
                const isDropTarget = win.clip.id === dropTargetClipId && draggedClipId !== win.clip.id;
                const widthPx = Math.max(28, win.clip.durationSec * pxPerSec - 2);
                const thumbUrl =
                  win.clip.mediaType === 'image'
                    ? resolvedThumbs[win.clip.id] || getSyncResolvedUrl(win.clip.mediaUrl) || win.clip.mediaUrl
                    : '';
                const maxClipDur =
                  win.clip.mediaType === 'video' && win.clip.sourceDurationSec
                    ? Math.max(15, Math.min(120, win.clip.sourceDurationSec / (win.clip.playbackRate ?? 1)))
                    : 120;

                return (
                  <div
                    key={win.clip.id}
                    draggable
                    onDragStart={(e) => {
                      if (resizingRef.current || trimmingStartRef.current || draggingKfRef.current) {
                        e.preventDefault();
                        return;
                      }
                      setDraggedClipId(win.clip.id);
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', win.clip.id);
                    }}
                    onDragOver={(e) => {
                      if (!draggedClipId || draggedClipId === win.clip.id) return;
                      e.preventDefault();
                      setDropTargetClipId(win.clip.id);
                    }}
                    onDragLeave={() => {
                      if (dropTargetClipId === win.clip.id) setDropTargetClipId(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const sourceId = draggedClipId || e.dataTransfer.getData('text/plain');
                      if (sourceId && sourceId !== win.clip.id) {
                        onReorderClip(sourceId, win.clip.id);
                      }
                      setDraggedClipId(null);
                      setDropTargetClipId(null);
                    }}
                    onDragEnd={() => {
                      setDraggedClipId(null);
                      setDropTargetClipId(null);
                    }}
                    style={{
                      left: win.startSec * pxPerSec,
                      width: widthPx,
                    }}
                    className={`absolute top-1.5 bottom-1.5 rounded overflow-hidden border transition-colors flex items-center group ${
                      isDropTarget
                        ? 'border-emerald-400 ring-2 ring-emerald-400/50 bg-[#1B2A26]'
                        : isSelected
                        ? 'border-amber-400 ring-1 ring-amber-400/50 bg-[#1F2430]'
                        : 'border-white/12 bg-[#161920] hover:border-white/30'
                    }`}
                  >
                    {/* Left-edge trim handle */}
                    <div
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        onSelectAudio(null);
                        onSelectClip(win.clip.id);
                        trimmingStartRef.current = {
                          clipId: win.clip.id,
                          startX: e.clientX,
                          origTrimStart: win.clip.trimStartSec,
                          origDur: win.clip.durationSec,
                          rate: win.clip.playbackRate ?? 1,
                        };
                      }}
                      title={language === 'km' ? 'អូសដើម្បីកាត់ក្បាលឈុត (Trim In)' : 'Drag to trim In-point'}
                      className="w-1.5 h-full cursor-ew-resize bg-transparent group-hover:bg-amber-400/35 hover:bg-amber-400 transition-colors shrink-0"
                    />

                    <button
                      type="button"
                      onClick={() => {
                        onSelectAudio(null);
                        onSelectClip(win.clip.id);
                        onSeek(win.startSec + 0.05);
                      }}
                      className="flex-1 h-full flex items-center text-left min-w-0"
                    >
                      {win.clip.mediaType === 'image' && thumbUrl && (
                        <img
                          src={thumbUrl}
                          alt={win.clip.title}
                          referrerPolicy="no-referrer"
                          className="w-11 h-full object-cover shrink-0 opacity-85 pointer-events-none"
                        />
                      )}
                      <div className="px-2 min-w-0 flex-1 relative z-10">
                        <div className="text-[11px] font-medium text-zinc-100 truncate flex items-center gap-1">
                          <span className="truncate">{win.clip.title}</span>
                          {win.clip.mediaType === 'video' && win.clip.videoMuted && (
                            <VolumeX className="w-2.5 h-2.5 text-red-400 shrink-0" />
                          )}
                        </div>
                        <div className="text-[10px] font-mono-tc text-zinc-400 truncate">
                          {win.clip.durationSec.toFixed(1)}s · {win.clip.shotSize}
                          {win.clip.playbackRate && win.clip.playbackRate !== 1
                            ? ` · ${win.clip.playbackRate}x`
                            : ''}
                          {win.clip.transitionIn !== 'cut' ? ` · ${win.clip.transitionIn}` : ''}
                        </div>
                      </div>
                    </button>

                    {/* Native audio waveform cue strip for V1 video clips */}
                    {win.clip.mediaType === 'video' && win.clip.mediaUrl && (
                      <div className="absolute left-0 right-0 bottom-0 h-4 pointer-events-none z-0 opacity-85">
                        <AudioWaveformCanvas
                          audioUrl={win.clip.mediaUrl}
                          durationSec={win.clip.durationSec}
                          sourceOffsetSec={win.clip.trimStartSec}
                          playbackRate={win.clip.playbackRate ?? 1}
                          volume={win.clip.videoVolume ?? 1}
                          muted={Boolean(win.clip.videoMuted)}
                          fadeInSec={win.clip.fadeInSec ?? 0}
                          fadeOutSec={win.clip.fadeOutSec ?? 0}
                          variant="video"
                          compact
                          showEmptyLine={false}
                        />
                      </div>
                    )}

                    {/* Keyframe Interpolation Curve Overlay & Interactive Diamond Markers */}
                    {win.clip.keyframes && win.clip.keyframes.length > 0 && (() => {
                      const kfs = sortKeyframes(win.clip.keyframes);
                      const hasOp = hasPropertyKeyframes(kfs, 'opacity');
                      const hasSc = hasPropertyKeyframes(kfs, 'scale');
                      const sampleCount = 24;
                      const dur = Math.max(0.5, win.clip.durationSec);

                      const opPoints = hasOp
                        ? Array.from({ length: sampleCount + 1 })
                            .map((_, i) => {
                              const xPct = (i / sampleCount) * 100;
                              const t = (i / sampleCount) * dur;
                              const val = evaluateKeyframeProperty(kfs, 'opacity', t, win.clip.opacity ?? 1);
                              const yPct = 92 - Math.max(0, Math.min(1, val)) * 78;
                              return `${xPct.toFixed(1)},${yPct.toFixed(1)}`;
                            })
                            .join(' ')
                        : '';

                      const scPoints = hasSc
                        ? Array.from({ length: sampleCount + 1 })
                            .map((_, i) => {
                              const xPct = (i / sampleCount) * 100;
                              const t = (i / sampleCount) * dur;
                              const val = evaluateKeyframeProperty(kfs, 'scale', t, win.clip.zoomScale ?? 1);
                              const norm = Math.max(0, Math.min(1, (val - 0.3) / 2.5));
                              const yPct = 92 - norm * 78;
                              return `${xPct.toFixed(1)},${yPct.toFixed(1)}`;
                            })
                            .join(' ')
                        : '';

                      return (
                        <>
                          <svg
                            viewBox="0 0 100 100"
                            preserveAspectRatio="none"
                            className="absolute inset-0 w-full h-full pointer-events-none z-10"
                          >
                            {hasOp && (
                              <>
                                <polyline
                                  fill="none"
                                  stroke="rgba(52, 211, 153, 0.72)"
                                  strokeWidth="1.8"
                                  points={opPoints}
                                />
                                <polygon
                                  fill="rgba(52, 211, 153, 0.08)"
                                  points={`0,100 ${opPoints} 100,100`}
                                />
                              </>
                            )}
                            {hasSc && (
                              <polyline
                                fill="none"
                                stroke="rgba(252, 211, 77, 0.78)"
                                strokeWidth="1.6"
                                strokeDasharray="3 2"
                                points={scPoints}
                              />
                            )}
                          </svg>

                          {kfs.map((kf) => {
                            const leftPct = Math.max(2, Math.min(98, (kf.timeSec / dur) * 100));
                            const isAtPlayhead =
                              Math.abs(currentTime - (win.startSec + kf.timeSec)) <= 0.15;
                            const hasBoth = typeof kf.opacity === 'number' && typeof kf.scale === 'number';
                            const colorCls = hasBoth
                              ? 'bg-amber-300 border-emerald-300'
                              : typeof kf.opacity === 'number'
                              ? 'bg-emerald-400 border-emerald-100'
                              : 'bg-amber-400 border-amber-100';

                            return (
                              <div
                                key={kf.id}
                                onMouseDown={(e) => {
                                  e.stopPropagation();
                                  e.preventDefault();
                                  onSelectAudio(null);
                                  onSelectClip(win.clip.id);
                                  onSeek(win.startSec + kf.timeSec);
                                  draggingKfRef.current = {
                                    clipId: win.clip.id,
                                    kfId: kf.id,
                                    startX: e.clientX,
                                    origTimeSec: kf.timeSec,
                                    durationSec: dur,
                                  };
                                }}
                                style={{ left: `${leftPct}%` }}
                                title={`${kf.timeSec.toFixed(1)}s${
                                  typeof kf.opacity === 'number' ? ` · O:${Math.round(kf.opacity * 100)}%` : ''
                                }${
                                  typeof kf.scale === 'number' ? ` · S:${Math.round(kf.scale * 100)}%` : ''
                                }`}
                                className={`absolute bottom-1 -translate-x-1/2 w-2.5 h-2.5 rotate-45 border cursor-ew-resize z-20 transition-transform hover:scale-125 ${colorCls} ${
                                  isAtPlayhead ? 'ring-2 ring-white scale-110' : ''
                                }`}
                              />
                            );
                          })}
                        </>
                      );
                    })()}

                    {/* Drag-trim right edge handle */}
                    <div
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        onSelectAudio(null);
                        onSelectClip(win.clip.id);
                        resizingRef.current = {
                          clipId: win.clip.id,
                          startX: e.clientX,
                          startDur: win.clip.durationSec,
                          maxDur: maxClipDur,
                        };
                      }}
                      title={language === 'km' ? 'អូសដើម្បីប្ដូររយៈពេលឈុត' : 'Drag to trim duration'}
                      className="w-2 h-full cursor-ew-resize bg-transparent group-hover:bg-amber-400/40 hover:bg-amber-400 transition-colors shrink-0 relative z-20"
                    />
                  </div>
                );
              })}
            </div>

            {/* V2 Titles Track */}
            <div className={`h-9 border-b border-white/5 relative bg-[#0B0C0E] transition-opacity ${hideTitles ? 'opacity-35' : ''}`}>
              {windows
                .filter((w) => w.clip.titleOverlay && w.clip.titlePosition !== 'none')
                .map((win) => (
                  <button
                    key={`title-${win.clip.id}`}
                    type="button"
                    onClick={() => {
                      onSelectAudio(null);
                      onSelectClip(win.clip.id);
                      onSeek(win.startSec + 0.05);
                    }}
                    style={{
                      left: win.startSec * pxPerSec,
                      width: Math.max(24, win.clip.durationSec * pxPerSec - 2),
                    }}
                    className="absolute top-1 bottom-1 rounded bg-sky-500/18 border border-sky-400/35 px-2 text-[10px] text-sky-200 truncate text-left hover:bg-sky-500/28"
                  >
                    {win.clip.titleOverlay}
                  </button>
                ))}
            </div>

            {/* A1 & A2 Audio Tracks (High-DPI Peak+RMS Waveforms, Fade Handles, Hover Cue Crosshair) */}
            {([
              { id: 'A1', clips: a1Clips, muted: muteA1, bg: 'bg-[#0D0F13]', minW: 36, variant: 'voice' as const },
              { id: 'A2', clips: a2Clips, muted: muteA2, bg: 'bg-[#0B0C0E]', minW: 48, variant: 'score' as const },
            ]).map((track) => {
              const isVoice = track.variant === 'voice';
              return (
                <div
                  key={track.id}
                  className={`h-12 border-b border-white/5 relative ${track.bg} transition-opacity ${
                    track.muted ? 'opacity-40' : ''
                  }`}
                >
                  {track.clips.map((ac) => {
                    const wPx = Math.max(track.minW, ac.durationSec * pxPerSec - 2);
                    const isAudioSel = ac.id === selectedAudioId;
                    const cueFracs = markers
                      .filter(
                        (mk) =>
                          mk.timeSec > ac.startTimeSec &&
                          mk.timeSec < ac.startTimeSec + ac.durationSec
                      )
                      .map((mk) => (mk.timeSec - ac.startTimeSec) / Math.max(0.1, ac.durationSec));
                    const hover =
                      hoverAudioCue && hoverAudioCue.audioId === ac.id ? hoverAudioCue : null;
                    const fadeInFrac = Math.min(0.48, (ac.fadeInSec ?? 0) / Math.max(0.1, ac.durationSec));
                    const fadeOutFrac = Math.min(0.48, (ac.fadeOutSec ?? 0) / Math.max(0.1, ac.durationSec));
                    const fadeInPx = Math.max(0, fadeInFrac * wPx);
                    const fadeOutPx = Math.max(0, fadeOutFrac * wPx);
                    const volPct = Math.round((ac.volume ?? 1) * 100);

                    return (
                      <div
                        key={ac.id}
                        onMouseDown={(e) => {
                          e.stopPropagation();
                          onSelectAudio(ac.id);
                          draggingAudioRef.current = {
                            audioId: ac.id,
                            startX: e.clientX,
                            origStartSec: ac.startTimeSec,
                          };
                        }}
                        onMouseMove={(e) => {
                          if (
                            draggingAudioRef.current ||
                            resizingAudioRef.current ||
                            draggingFadeRef.current
                          ) {
                            return;
                          }
                          const rect = e.currentTarget.getBoundingClientRect();
                          const localX = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
                          const cueTime =
                            ac.startTimeSec + (localX / Math.max(1, rect.width)) * ac.durationSec;
                          setHoverAudioCue({
                            audioId: ac.id,
                            xPx: localX,
                            timeSec: cueTime,
                          });
                        }}
                        onMouseLeave={() => {
                          setHoverAudioCue((prev) => (prev?.audioId === ac.id ? null : prev));
                        }}
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          const rect = e.currentTarget.getBoundingClientRect();
                          const localX = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
                          const cueTime =
                            ac.startTimeSec + (localX / Math.max(1, rect.width)) * ac.durationSec;
                          onSelectAudio(ac.id);
                          onSeek(cueTime);
                        }}
                        style={{
                          left: ac.startTimeSec * pxPerSec,
                          width: wPx,
                        }}
                        title={
                          language === 'km'
                            ? 'អូសឆ្វេង/ស្ដាំ · ចុចពីរដងដើម្បី Seek ត្រង់រលកសំឡេង · ទាញចំណុចកាច់ជ្រុងសម្រាប់ Fade'
                            : 'Drag to move · Double-click waveform to seek · Drag corner handles to fade'
                        }
                        className={`group absolute top-1 bottom-1 rounded border overflow-hidden cursor-grab active:cursor-grabbing ${
                          isVoice
                            ? isAudioSel
                              ? 'bg-emerald-950/70 border-emerald-300 ring-1 ring-emerald-400/50'
                              : 'bg-emerald-950/45 border-emerald-400/35 hover:border-emerald-300/70'
                            : isAudioSel
                            ? 'bg-indigo-950/70 border-indigo-300 ring-1 ring-indigo-400/50'
                            : 'bg-indigo-950/45 border-indigo-400/35 hover:border-indigo-300/70'
                        }`}
                      >
                        {/* High-DPI Peak + RMS Waveform Canvas */}
                        <div className="absolute inset-0 pointer-events-none">
                          <AudioWaveformCanvas
                            audioUrl={ac.sourceType !== 'synth' ? ac.audioUrl : undefined}
                            synthMood={ac.synthMood}
                            isSynth={ac.sourceType === 'synth'}
                            durationSec={ac.durationSec}
                            volume={ac.volume}
                            muted={track.muted || (ac.volume ?? 1) <= 0.001}
                            fadeInSec={ac.fadeInSec ?? 0}
                            fadeOutSec={ac.fadeOutSec ?? 0}
                            variant={track.variant}
                            cueFracs={cueFracs}
                          />
                        </div>

                        {/* Top label strip kept crisp over waveform */}
                        <div className="relative z-10 flex items-center justify-between gap-1 px-1.5 pt-0.5 pointer-events-none">
                          <span
                            className={`text-[10px] leading-tight truncate px-1 rounded-sm bg-[#0B0C0E]/65 backdrop-blur-[1px] ${
                              isVoice ? 'text-emerald-100' : 'text-indigo-100'
                            }`}
                          >
                            {ac.title}
                          </span>
                          <div className="flex items-center gap-0.5 shrink-0 pointer-events-auto">
                            {volPct !== 100 && wPx >= 72 && (
                              <span
                                className={`text-[9px] font-mono-tc tabular-nums px-1 rounded-sm bg-[#0B0C0E]/65 ${
                                  isVoice ? 'text-emerald-300/90' : 'text-indigo-300/90'
                                }`}
                              >
                                {volPct}%
                              </span>
                            )}
                            <button
                              type="button"
                              onMouseDown={(e) => e.stopPropagation()}
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteAudioClip(ac.id);
                              }}
                              className={`text-[10px] leading-none px-1 py-0.5 rounded-sm bg-[#0B0C0E]/60 hover:text-red-300 opacity-0 group-hover:opacity-100 transition-opacity ${
                                isVoice ? 'text-emerald-200/80' : 'text-indigo-200/80'
                              }`}
                              title={isVoice ? 'Remove Audio' : 'Remove Score'}
                            >
                              ×
                            </button>
                          </div>
                        </div>

                        {/* Interactive Fade-In / Fade-Out corner handles */}
                        {onUpdateAudioClip && wPx >= 56 && (
                          <>
                            <div
                              onMouseDown={(e) => {
                                e.stopPropagation();
                                onSelectAudio(ac.id);
                                draggingFadeRef.current = {
                                  audioId: ac.id,
                                  side: 'in',
                                  startX: e.clientX,
                                  origFadeSec: ac.fadeInSec ?? 0,
                                  durationSec: ac.durationSec,
                                };
                              }}
                              style={{ left: Math.max(2, fadeInPx) }}
                              title={
                                language === 'km'
                                  ? `អូសកែ Fade In (${(ac.fadeInSec ?? 0).toFixed(1)}s)`
                                  : `Drag Fade In (${(ac.fadeInSec ?? 0).toFixed(1)}s)`
                              }
                              className="absolute top-0 -translate-x-1/2 w-2.5 h-2.5 cursor-ew-resize z-20 flex items-start justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                            >
                              <span
                                className={`w-1.5 h-1.5 rotate-45 mt-0.5 border border-zinc-950 ${
                                  isVoice ? 'bg-emerald-200' : 'bg-indigo-200'
                                }`}
                              />
                            </div>
                            <div
                              onMouseDown={(e) => {
                                e.stopPropagation();
                                onSelectAudio(ac.id);
                                draggingFadeRef.current = {
                                  audioId: ac.id,
                                  side: 'out',
                                  startX: e.clientX,
                                  origFadeSec: ac.fadeOutSec ?? 0,
                                  durationSec: ac.durationSec,
                                };
                              }}
                              style={{ right: Math.max(2, fadeOutPx) }}
                              title={
                                language === 'km'
                                  ? `អូសកែ Fade Out (${(ac.fadeOutSec ?? 0).toFixed(1)}s)`
                                  : `Drag Fade Out (${(ac.fadeOutSec ?? 0).toFixed(1)}s)`
                              }
                              className="absolute top-0 translate-x-1/2 w-2.5 h-2.5 cursor-ew-resize z-20 flex items-start justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                            >
                              <span
                                className={`w-1.5 h-1.5 rotate-45 mt-0.5 border border-zinc-950 ${
                                  isVoice ? 'bg-emerald-200' : 'bg-indigo-200'
                                }`}
                              />
                            </div>
                          </>
                        )}

                        {/* Hover Cue Crosshair + Exact Timecode Readout */}
                        {hover && (
                          <div
                            style={{ left: hover.xPx }}
                            className="absolute top-0 bottom-0 w-px bg-amber-300/80 pointer-events-none z-20"
                          >
                            <span
                              className={`absolute bottom-0.5 px-1 rounded-sm bg-[#0B0C0E]/85 text-[9px] font-mono-tc tabular-nums text-amber-200 whitespace-nowrap ${
                                hover.xPx > wPx - 46 ? 'right-1' : 'left-1'
                              }`}
                            >
                              {hover.timeSec.toFixed(1)}s
                            </span>
                          </div>
                        )}

                        {/* Right-edge duration resize handle */}
                        <div
                          onMouseDown={(e) => {
                            e.stopPropagation();
                            onSelectAudio(ac.id);
                            resizingAudioRef.current = {
                              audioId: ac.id,
                              startX: e.clientX,
                              origStartSec: ac.startTimeSec,
                              origDur: ac.durationSec,
                            };
                          }}
                          title={isVoice ? 'Drag to resize audio duration' : 'Drag to resize score duration'}
                          className={`absolute top-0 right-0 bottom-0 z-20 w-1.5 cursor-ew-resize bg-transparent transition-colors ${
                            isVoice
                              ? 'group-hover:bg-emerald-300/35 hover:bg-emerald-300'
                              : 'group-hover:bg-indigo-300/35 hover:bg-indigo-300'
                          }`}
                        />
                      </div>
                    );
                  })}
                </div>
              );
            })}

            {/* S1 Subtitles Track (Selectable + Draggable + Right-Edge Resize) */}
            <div className={`h-9 relative bg-[#0D0F13] transition-opacity ${hideSubs ? 'opacity-35' : ''}`}>
              {subtitles.map((sub) => {
                const isSubSel = sub.id === selectedSubtitleId;
                return (
                  <div
                    key={sub.id}
                    onMouseDown={(e) => {
                      e.stopPropagation();
                      onSelectSubtitle(sub.id);
                      draggingSubRef.current = {
                        subId: sub.id,
                        startX: e.clientX,
                        origStartSec: sub.startTimeSec,
                      };
                    }}
                    onClick={() => {
                      onSelectSubtitle(sub.id);
                      onSeek(sub.startTimeSec);
                    }}
                    style={{
                      left: sub.startTimeSec * pxPerSec,
                      width: Math.max(32, (sub.endTimeSec - sub.startTimeSec) * pxPerSec - 2),
                    }}
                    title={language === 'km' ? 'អូសឆ្វេង/ស្ដាំ ឬទាញគែមស្ដាំដើម្បីកែប្រវែងអក្សររត់' : 'Drag to move or resize subtitle'}
                    className={`group absolute top-1 bottom-1 rounded border pl-2 pr-0 flex items-center justify-between overflow-hidden cursor-grab active:cursor-grabbing ${
                      isSubSel
                        ? 'bg-amber-400/20 border-amber-400 text-amber-100 ring-1 ring-amber-400/40'
                        : 'bg-zinc-800/90 border-white/10 text-zinc-200 hover:border-amber-400/50'
                    }`}
                  >
                    <span className="text-[10px] truncate flex-1">{sub.text}</span>
                    <div
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        onSelectSubtitle(sub.id);
                        resizingSubRef.current = {
                          subId: sub.id,
                          startX: e.clientX,
                          startTimeSec: sub.startTimeSec,
                          origEndSec: sub.endTimeSec,
                        };
                      }}
                      title="Drag to resize subtitle end time"
                      className="w-1.5 h-full cursor-ew-resize bg-transparent group-hover:bg-amber-400/40 hover:bg-amber-400 shrink-0"
                    />
                  </div>
                );
              })}
            </div>

            {/* GPU-accelerated Playhead Needle */}
            <div
              ref={needleRef}
              style={{ transform: `translate3d(${currentTime * pxPerSec}px, 0, 0)` }}
              className="absolute left-0 top-0 bottom-0 w-[2px] bg-amber-400 pointer-events-none z-20 will-change-transform"
            >
              <div className="w-3 h-3 -ml-[5px] bg-amber-400 rotate-45 -mt-1 rounded-[1px]" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
