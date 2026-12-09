import React, { useMemo, useRef, useState } from 'react';
import {
  Scissors,
  Copy,
  Trash2,
  ArrowLeft,
  ArrowRight,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Undo2,
  Redo2,
  Film,
  Type as TypeIcon,
  Mic,
  Music,
  Captions,
} from 'lucide-react';
import { AudioTrackClip, Language, ShotClip, SubtitleCue } from '../types/cinema';
import { buildClipTimeline } from '../utils/canvasRenderer';
import { formatShortSec } from '../utils/timecode';
import { TRANSLATIONS } from '../i18n/translations';

interface TimelinePanelProps {
  clips: ShotClip[];
  audioClips: AudioTrackClip[];
  subtitles: SubtitleCue[];
  selectedClipId: string | null;
  currentTime: number;
  language: Language;
  canUndo: boolean;
  canRedo: boolean;
  onSelectClip: (id: string) => void;
  onSeek: (t: number) => void;
  onSplitAtPlayhead: () => void;
  onDuplicateClip: (id: string) => void;
  onDeleteClip: (id: string) => void;
  onMoveClip: (id: string, dir: -1 | 1) => void;
  onResizeClip: (id: string, durationSec: number) => void;
  onDeleteAudioClip: (id: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  onResetProject: () => void;
}

export const TimelinePanel: React.FC<TimelinePanelProps> = ({
  clips,
  audioClips,
  subtitles,
  selectedClipId,
  currentTime,
  language,
  canUndo,
  canRedo,
  onSelectClip,
  onSeek,
  onSplitAtPlayhead,
  onDuplicateClip,
  onDeleteClip,
  onMoveClip,
  onResizeClip,
  onDeleteAudioClip,
  onUndo,
  onRedo,
  onResetProject,
}) => {
  const t = TRANSLATIONS[language];
  const [pxPerSec, setPxPerSec] = useState(34);
  const trackContainerRef = useRef<HTMLDivElement | null>(null);
  const isScrubbingRef = useRef(false);
  const resizingRef = useRef<{
    clipId: string;
    startX: number;
    startDur: number;
  } | null>(null);

  const { windows, totalDuration } = useMemo(() => buildClipTimeline(clips), [clips]);
  const timelineWidth = Math.max(760, Math.ceil((totalDuration + 4) * pxPerSec));

  const seekFromClientX = (clientX: number) => {
    const el = trackContainerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = clientX - rect.left + el.scrollLeft;
    const nextTime = Math.max(0, Math.min(totalDuration, x / pxPerSec));
    onSeek(nextTime);
  };

  const ticks = useMemo(() => {
    const arr: number[] = [];
    const step = pxPerSec < 25 ? 5 : 2;
    const maxSec = Math.ceil(totalDuration + 4);
    for (let s = 0; s <= maxSec; s += step) {
      arr.push(s);
    }
    return arr;
  }, [totalDuration, pxPerSec]);

  const a1Clips = audioClips.filter((a) => a.track === 'A1');
  const a2Clips = audioClips.filter((a) => a.track === 'A2');

  return (
    <section className="h-[270px] border-t border-white/8 bg-[#0E1014] flex flex-col shrink-0">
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
            className="p-1.5 text-zinc-300 bg-[#1B1F27] hover:bg-zinc-700/70 disabled:opacity-35 rounded transition-colors shrink-0 mr-1"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onSplitAtPlayhead}
            title="Split at Playhead (S)"
            className="px-2.5 py-1 text-xs text-zinc-200 bg-[#1B1F27] hover:bg-zinc-700/70 rounded flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <Scissors className="w-3.5 h-3.5 text-amber-400" />
            <span>{t.splitAtPlayhead}</span>
          </button>

          {selectedClipId && (
            <>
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
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span className="hidden xl:inline text-[11px] font-mono-tc text-zinc-500">
            Space Play · S Split · ←/→ Frame
          </span>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPxPerSec((p) => Math.max(18, p - 6))}
              className="p-1 text-zinc-400 hover:text-zinc-100 rounded"
              title="Zoom Out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <input
              type="range"
              min={18}
              max={64}
              value={pxPerSec}
              onChange={(e) => setPxPerSec(Number(e.target.value))}
              className="w-20 h-1 cursor-pointer"
            />
            <button
              type="button"
              onClick={() => setPxPerSec((p) => Math.min(64, p + 6))}
              className="p-1 text-zinc-400 hover:text-zinc-100 rounded"
              title="Zoom In"
            >
              <ZoomIn className="w-3.5 h-3.5" />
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
        {/* Track Labels Column */}
        <div className="w-28 border-r border-white/8 bg-[#101217] flex flex-col shrink-0">
          <div className="h-6 border-b border-white/8 px-2 flex items-center text-[10px] font-mono-tc text-zinc-500">
            TC
          </div>
          <div className="h-14 border-b border-white/5 px-2.5 flex items-center gap-2 text-xs text-zinc-300 font-medium">
            <Film className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="truncate">V1 Video</span>
          </div>
          <div className="h-9 border-b border-white/5 px-2.5 flex items-center gap-2 text-xs text-zinc-400">
            <TypeIcon className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span className="truncate">V2 Titles</span>
          </div>
          <div className="h-10 border-b border-white/5 px-2.5 flex items-center gap-2 text-xs text-zinc-400">
            <Mic className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="truncate">A1 Voice</span>
          </div>
          <div className="h-10 border-b border-white/5 px-2.5 flex items-center gap-2 text-xs text-zinc-400">
            <Music className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
            <span className="truncate">A2 Score</span>
          </div>
          <div className="h-9 px-2.5 flex items-center gap-2 text-xs text-zinc-400">
            <Captions className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
            <span className="truncate">S1 Subs</span>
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
                1.5,
                Math.min(15, Number((resizingRef.current.startDur + deltaSec).toFixed(1)))
              );
              onResizeClip(resizingRef.current.clipId, nextDur);
              return;
            }
            if (isScrubbingRef.current) {
              seekFromClientX(e.clientX);
            }
          }}
          onMouseUp={() => {
            isScrubbingRef.current = false;
            resizingRef.current = null;
          }}
          onMouseLeave={() => {
            isScrubbingRef.current = false;
            resizingRef.current = null;
          }}
          className="flex-1 overflow-x-auto overflow-y-hidden relative bg-[#0B0C0E] select-none"
        >
          <div style={{ width: timelineWidth }} className="relative h-full flex flex-col">
            {/* Time Ruler */}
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
            </div>

            {/* V1 Video Track */}
            <div className="h-14 border-b border-white/5 relative bg-[#0D0F13]">
              {windows.map((win) => {
                const isSelected = win.clip.id === selectedClipId;
                const widthPx = Math.max(28, win.clip.durationSec * pxPerSec - 2);
                return (
                  <div
                    key={win.clip.id}
                    style={{
                      left: win.startSec * pxPerSec,
                      width: widthPx,
                    }}
                    className={`absolute top-1.5 bottom-1.5 rounded overflow-hidden border transition-colors flex items-center group ${
                      isSelected
                        ? 'border-amber-400 ring-1 ring-amber-400/50 bg-[#1F2430]'
                        : 'border-white/12 bg-[#161920] hover:border-white/30'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectClip(win.clip.id);
                        onSeek(win.startSec + 0.05);
                      }}
                      className="flex-1 h-full flex items-center text-left min-w-0"
                    >
                      {win.clip.mediaType === 'image' && (
                        <img
                          src={win.clip.mediaUrl}
                          alt={win.clip.title}
                          referrerPolicy="no-referrer"
                          className="w-12 h-full object-cover shrink-0 opacity-85"
                        />
                      )}
                      <div className="px-2 min-w-0 flex-1">
                        <div className="text-[11px] font-medium text-zinc-100 truncate">
                          {win.clip.title}
                        </div>
                        <div className="text-[10px] font-mono-tc text-zinc-400 truncate">
                          {win.clip.durationSec.toFixed(1)}s · {win.clip.shotSize}
                        </div>
                      </div>
                    </button>
                    {/* Drag-trim right edge handle */}
                    <div
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        onSelectClip(win.clip.id);
                        resizingRef.current = {
                          clipId: win.clip.id,
                          startX: e.clientX,
                          startDur: win.clip.durationSec,
                        };
                      }}
                      title="Drag to trim duration"
                      className="w-2 h-full cursor-ew-resize bg-transparent group-hover:bg-amber-400/40 hover:bg-amber-400 transition-colors shrink-0"
                    />
                  </div>
                );
              })}
            </div>

            {/* V2 Titles Track */}
            <div className="h-9 border-b border-white/5 relative bg-[#0B0C0E]">
              {windows
                .filter((w) => w.clip.titleOverlay && w.clip.titlePosition !== 'none')
                .map((win) => (
                  <button
                    key={`title-${win.clip.id}`}
                    type="button"
                    onClick={() => {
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

            {/* A1 Voiceover Track */}
            <div className="h-10 border-b border-white/5 relative bg-[#0D0F13]">
              {a1Clips.map((ac) => {
                const wPx = Math.max(36, ac.durationSec * pxPerSec - 2);
                const barCount = Math.min(48, Math.max(6, Math.floor(wPx / 6)));
                return (
                  <div
                    key={ac.id}
                    style={{
                      left: ac.startTimeSec * pxPerSec,
                      width: wPx,
                    }}
                    className="absolute top-1 bottom-1 rounded bg-emerald-500/16 border border-emerald-400/35 px-2 flex items-center justify-between gap-2 overflow-hidden"
                  >
                    <div className="absolute inset-0 flex items-end gap-[2px] px-1 opacity-25 pointer-events-none">
                      {Array.from({ length: barCount }).map((_, idx) => {
                        const pct = 22 + Math.round(68 * Math.abs(Math.sin((idx + 1) * 1.7 + ac.durationSec)));
                        return (
                          <div
                            key={idx}
                            style={{ height: `${pct}%` }}
                            className="flex-1 bg-emerald-300 rounded-t-[1px]"
                          />
                        );
                      })}
                    </div>
                    <span className="relative z-10 text-[10px] text-emerald-100 truncate">{ac.title}</span>
                    <button
                      type="button"
                      onClick={() => onDeleteAudioClip(ac.id)}
                      className="relative z-10 text-emerald-200/80 hover:text-red-300 text-[10px] shrink-0"
                      title="Remove Audio"
                    >
                      ×
                    </button>
                  </div>
                );
              })}
            </div>

            {/* A2 Score Track */}
            <div className="h-10 border-b border-white/5 relative bg-[#0B0C0E]">
              {a2Clips.map((ac) => {
                const wPx = Math.max(48, ac.durationSec * pxPerSec - 2);
                const barCount = Math.min(64, Math.max(8, Math.floor(wPx / 7)));
                return (
                  <div
                    key={ac.id}
                    style={{
                      left: ac.startTimeSec * pxPerSec,
                      width: wPx,
                    }}
                    className="absolute top-1 bottom-1 rounded bg-indigo-500/16 border border-indigo-400/35 px-2 flex items-center justify-between gap-2 overflow-hidden"
                  >
                    <div className="absolute inset-0 flex items-center gap-[2px] px-1 opacity-25 pointer-events-none">
                      {Array.from({ length: barCount }).map((_, idx) => {
                        const pct = 20 + Math.round(60 * Math.abs(Math.cos((idx + 1) * 0.9)));
                        return (
                          <div
                            key={idx}
                            style={{ height: `${pct}%` }}
                            className="flex-1 bg-indigo-300 rounded-full"
                          />
                        );
                      })}
                    </div>
                    <span className="relative z-10 text-[10px] text-indigo-100 truncate">{ac.title}</span>
                    <button
                      type="button"
                      onClick={() => onDeleteAudioClip(ac.id)}
                      className="relative z-10 text-indigo-200/80 hover:text-red-300 text-[10px] shrink-0"
                      title="Remove Score"
                    >
                      ×
                    </button>
                  </div>
                );
              })}
            </div>

            {/* S1 Subtitles Track */}
            <div className="h-9 relative bg-[#0D0F13]">
              {subtitles.map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => onSeek(sub.startTimeSec)}
                  style={{
                    left: sub.startTimeSec * pxPerSec,
                    width: Math.max(32, (sub.endTimeSec - sub.startTimeSec) * pxPerSec - 2),
                  }}
                  className="absolute top-1 bottom-1 rounded bg-zinc-800/90 border border-white/10 px-2 text-[10px] text-zinc-200 truncate text-left hover:border-amber-400/40"
                >
                  {sub.text}
                </button>
              ))}
            </div>

            {/* Playhead Needle */}
            <div
              style={{ left: currentTime * pxPerSec }}
              className="absolute top-0 bottom-0 w-[2px] bg-amber-400 pointer-events-none z-20"
            >
              <div className="w-3 h-3 -ml-[5px] bg-amber-400 rotate-45 -mt-1 rounded-[1px]" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
