import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Grid3X3,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  FolderKanban,
  SplitSquareHorizontal,
  Camera,
  Disc,
  Film,
  Palette,
} from 'lucide-react';
import {
  AspectRatioMode,
  AudioTrackClip,
  BrandOverlayConfig,
  CaptionStyle,
  CaptionStyleConfig,
  ColorGrade,
  FilmGrainConfig,
  FilmGrainStock,
  Language,
  ReelSafeZonePlatform,
  ShotClip,
  SubtitleCue,
} from '../types/cinema';
import { DEFAULT_FILM_GRAIN } from '../utils/filmGrain';
import { LUT_PRESETS, blendLutGrade } from '../data/starterProject';
import { FilterPresetGrid } from './FilterPresetGrid';
import { ReelSafeZoneOverlay } from './ReelSafeZoneOverlay';
import { buildClipTimeline, renderTimelineFrame } from '../utils/canvasRenderer';
import { getMonitorCanvasDimensions, processLogoToCanvas } from '../utils/logoProcessor';
import { preloadAllSvgStickers } from '../data/svgStickers';
import { formatTimecode } from '../utils/timecode';
import { cinemaAudioEngine } from '../utils/audioSynth';
import { playheadBus } from '../utils/playheadBus';
import { resolveMediaUrl } from '../utils/mediaStore';
import { TRANSLATIONS } from '../i18n/translations';

interface CinemaMonitorProps {
  projectTitle: string;
  clips: ShotClip[];
  audioClips: AudioTrackClip[];
  subtitles: SubtitleCue[];
  aspectRatio: AspectRatioMode;
  captionStyle: CaptionStyle;
  captionConfig?: CaptionStyleConfig;
  fps: 24 | 30;
  currentTime: number;
  isPlaying: boolean;
  playbackSpeed: number;
  isMuted: boolean;
  muteA1: boolean;
  muteA2: boolean;
  hideTitles: boolean;
  hideSubs: boolean;
  showGuides: boolean;
  brandOverlay?: BrandOverlayConfig;
  filmGrain?: FilmGrainConfig;
  language: Language;
  onTimeUpdate: (t: number) => void;
  onTogglePlay: () => void;
  onChangePlaybackSpeed: (speed: number) => void;
  onChangeFps: (fps: 24 | 30) => void;
  onToggleMute: () => void;
  onToggleGuides: () => void;
  onToggleBrandOverlay?: () => void;
  onChangeFilmGrain?: (grain: FilmGrainConfig) => void;
  onChangeClipGrade?: (clipId: string, grade: ColorGrade) => void;
  onApplyGradeToAll?: (grade: ColorGrade) => void;
  onChangeAspectRatio: (ratio: AspectRatioMode) => void;
  onChangeLanguage: (lang: Language) => void;
  onOpenProjectManager: () => void;
  onOpenRingTools?: () => void;
}

export const CinemaMonitor: React.FC<CinemaMonitorProps> = ({
  projectTitle,
  clips,
  audioClips,
  subtitles,
  aspectRatio,
  captionStyle,
  captionConfig,
  fps,
  currentTime,
  isPlaying,
  playbackSpeed,
  isMuted,
  muteA1,
  muteA2,
  hideTitles,
  hideSubs,
  showGuides,
  brandOverlay,
  filmGrain,
  language,
  onTimeUpdate,
  onTogglePlay,
  onChangePlaybackSpeed,
  onChangeFps,
  onToggleMute,
  onToggleGuides,
  onToggleBrandOverlay,
  onChangeFilmGrain,
  onChangeClipGrade,
  onApplyGradeToAll,
  onChangeAspectRatio,
  onChangeLanguage,
  onOpenProjectManager,
  onOpenRingTools,
}) => {
  const t = TRANSLATIONS[language];
  const [theaterMode, setTheaterMode] = useState(false);
  const [compareSplit, setCompareSplit] = useState(false);
  const [compareSplitPos, setCompareSplitPos] = useState(0.5);
  const [reelSafeZone, setReelSafeZone] = useState<ReelSafeZonePlatform>('off');
  const [grainMenuOpen, setGrainMenuOpen] = useState(false);
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);
  const [bypassGrade, setBypassGrade] = useState(false);
  const grainMenuRef = useRef<HTMLDivElement | null>(null);
  const filterMenuRef = useRef<HTMLDivElement | null>(null);
  const activeGrain: FilmGrainConfig = filmGrain ?? DEFAULT_FILM_GRAIN;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const tcTextRef = useRef<HTMLSpanElement | null>(null);
  const sluglineTextRef = useRef<HTMLSpanElement | null>(null);
  const meterBarRefs = useRef<Array<HTMLDivElement | null>>([]);
  const mediaCacheRef = useRef<Map<string, HTMLImageElement | HTMLVideoElement>>(new Map());
  const auxImageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const audioElCacheRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const brandLogoCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const liveTimeRef = useRef(currentTime);
  const wasPlayingRef = useRef(isPlaying);
  const draggingSplitRef = useRef(false);
  const splitMovedRef = useRef(false);

  const { windows, totalDuration } = useMemo(() => buildClipTimeline(clips), [clips]);

  // Keep liveTimeRef synced when paused or externally sought
  useEffect(() => {
    if (!isPlaying) {
      liveTimeRef.current = currentTime;
      playheadBus.emit(currentTime);
    }
  }, [currentTime, isPlaying]);

  // Close grain & filter popovers on outside click or Escape
  useEffect(() => {
    if (!grainMenuOpen && !filterMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (grainMenuOpen && grainMenuRef.current && !grainMenuRef.current.contains(e.target as Node)) {
        setGrainMenuOpen(false);
      }
      if (filterMenuOpen && filterMenuRef.current && !filterMenuRef.current.contains(e.target as Node)) {
        setFilterMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setGrainMenuOpen(false);
        setFilterMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKey);
    };
  }, [grainMenuOpen, filterMenuOpen]);

  // Commit final playhead time back to React state when playback stops
  useEffect(() => {
    if (wasPlayingRef.current && !isPlaying) {
      onTimeUpdate(liveTimeRef.current);
    }
    wasPlayingRef.current = isPlaying;
  }, [isPlaying, onTimeUpdate]);

  const paintAtTime = useCallback(
    (timeSec: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const activeWin = windows.find((w) => timeSec >= w.startSec && timeSec < w.endSec);
      const activeKey = activeWin ? activeWin.clip.id + activeWin.clip.mediaUrl : '';

      // Pause any inactive videos cleanly so background audio/decoding never leaks
      mediaCacheRef.current.forEach((el, key) => {
        if (el instanceof HTMLVideoElement && key !== activeKey && !el.paused) {
          el.pause();
          el.muted = true;
        }
      });

      if (activeWin && activeWin.clip.mediaType === 'video') {
        const vid = mediaCacheRef.current.get(activeKey);
        if (vid instanceof HTMLVideoElement) {
          const clipRate = activeWin.clip.playbackRate ?? 1;
          vid.playbackRate = clipRate * playbackSpeed;

          const localElapsed = Math.max(0, timeSec - activeWin.startSec);
          const rawTarget = localElapsed * clipRate + activeWin.clip.trimStartSec;
          const clampedTarget =
            vid.duration && Number.isFinite(vid.duration) && vid.duration > 0.1
              ? Math.min(vid.duration - 0.05, Math.max(0, rawTarget))
              : Math.max(0, rawTarget);

          if (Math.abs(vid.currentTime - clampedTarget) > 0.22) {
            vid.currentTime = clampedTarget;
          }

          // Fade envelope for native video audio
          const fadeInDur = Math.min(activeWin.clip.fadeInSec ?? 0, activeWin.clip.durationSec * 0.45);
          const fadeOutDur = Math.min(activeWin.clip.fadeOutSec ?? 0, activeWin.clip.durationSec * 0.45);
          const inEnv = fadeInDur > 0 && localElapsed < fadeInDur ? localElapsed / fadeInDur : 1;
          const rem = Math.max(0, activeWin.endSec - timeSec);
          const outEnv = fadeOutDur > 0 && rem < fadeOutDur ? rem / fadeOutDur : 1;

          vid.muted = !isPlaying || isMuted || Boolean(activeWin.clip.videoMuted);
          vid.volume = Math.max(0, Math.min(1, (activeWin.clip.videoVolume ?? 1) * inEnv * outEnv));

          if (isPlaying && vid.paused) {
            void vid.play().catch(() => {});
          } else if (!isPlaying && !vid.paused) {
            vid.pause();
          }
        }
      }

      renderTimelineFrame({
        ctx,
        width: canvas.width,
        height: canvas.height,
        currentTime: timeSec,
        windows,
        subtitles,
        aspectRatio,
        captionStyle,
        captionConfig,
        showGuides,
        compareSplit,
        compareSplitPos,
        bypassGrade,
        hideTitles,
        hideSubs,
        filmGrain: activeGrain,
        fps,
        brandLogoCanvas: brandOverlay?.enabled ? brandLogoCanvasRef.current : null,
        brandLogoOptions: brandOverlay
          ? {
              position: brandOverlay.position,
              sizePct: brandOverlay.sizePct,
              opacity: brandOverlay.opacity,
            }
          : undefined,
        getMediaElement: (c) => mediaCacheRef.current.get(c.id + c.mediaUrl) || null,
        getAuxImage: (url) => auxImageCacheRef.current.get(url) || null,
      });

      if (tcTextRef.current) {
        tcTextRef.current.textContent = formatTimecode(timeSec, fps);
      }
      if (sluglineTextRef.current && activeWin) {
        sluglineTextRef.current.textContent = `${activeWin.clip.slugline} · ${activeWin.clip.shotSize} · ${activeWin.clip.lens}`;
      }
    },
    [
      windows,
      subtitles,
      aspectRatio,
      captionStyle,
      captionConfig,
      showGuides,
      compareSplit,
      compareSplitPos,
      bypassGrade,
      hideTitles,
      hideSubs,
      activeGrain,
      brandOverlay,
      fps,
      isPlaying,
      isMuted,
      playbackSpeed,
    ]
  );

  // Process transparent 3D Brand Logo for CinemaMonitor when enabled
  useEffect(() => {
    if (!brandOverlay?.enabled || !brandOverlay.logoUrl) {
      brandLogoCanvasRef.current = null;
      paintAtTime(liveTimeRef.current);
      return;
    }
    let cancelled = false;
    void resolveMediaUrl(brandOverlay.logoUrl).then((resolved) => {
      if (cancelled || !resolved) return;
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (cancelled) return;
        brandLogoCanvasRef.current = processLogoToCanvas(img, {
          bgMode: brandOverlay.bgMode,
          threshold: brandOverlay.threshold,
          enable3D: brandOverlay.enable3D,
          depth3D: brandOverlay.depth3D,
          autoCrop: true,
        });
        paintAtTime(liveTimeRef.current);
      };
      img.src = resolved;
    });
    return () => {
      cancelled = true;
    };
  }, [brandOverlay, paintAtTime]);

  // Preload images, videos, overlay images, and SVG stickers into cache (resolving idb:// URIs transparently)
  useEffect(() => {
    let cancelled = false;
    void preloadAllSvgStickers().then(() => {
      if (!cancelled) paintAtTime(liveTimeRef.current);
    });
    clips.forEach((clip) => {
      if (clip.overlay?.url && !auxImageCacheRef.current.has(clip.overlay.url)) {
        const ovKey = clip.overlay.url;
        void resolveMediaUrl(ovKey).then((resolved) => {
          if (cancelled || !resolved || auxImageCacheRef.current.has(ovKey)) return;
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => paintAtTime(liveTimeRef.current);
          img.src = resolved;
          auxImageCacheRef.current.set(ovKey, img);
        });
      }

      if (!clip.mediaUrl) return;
      const key = clip.id + clip.mediaUrl;
      if (mediaCacheRef.current.has(key)) return;

      void resolveMediaUrl(clip.mediaUrl).then((resolvedUrl) => {
        if (cancelled || !resolvedUrl || mediaCacheRef.current.has(key)) return;

        if (clip.mediaType === 'video') {
          const video = document.createElement('video');
          video.src = resolvedUrl;
          video.crossOrigin = 'anonymous';
          video.muted = true;
          video.playsInline = true;
          video.preload = 'auto';
          video.onloadeddata = () => paintAtTime(liveTimeRef.current);
          mediaCacheRef.current.set(key, video);
        } else {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.src = resolvedUrl;
          img.onload = () => paintAtTime(liveTimeRef.current);
          mediaCacheRef.current.set(key, img);
        }
      });
    });

    return () => {
      cancelled = true;
    };
  }, [clips, paintAtTime]);

  const syncAudioAtTime = useCallback(
    (tSec: number, playingNow: boolean) => {
      if (!playingNow || isMuted) {
        cinemaAudioEngine.stopAmbient();
        audioElCacheRef.current.forEach((audioEl) => {
          if (!audioEl.paused) audioEl.pause();
        });
        return;
      }

      const activeSynth = !muteA2
        ? audioClips.find(
            (a) =>
              a.sourceType === 'synth' &&
              a.synthMood &&
              a.synthMood !== 'none' &&
              tSec >= a.startTimeSec &&
              tSec <= a.startTimeSec + a.durationSec
          )
        : undefined;

      if (activeSynth && activeSynth.synthMood) {
        const localSynth = tSec - activeSynth.startTimeSec;
        const remSynth = activeSynth.startTimeSec + activeSynth.durationSec - tSec;
        const inEnv =
          activeSynth.fadeInSec && localSynth < activeSynth.fadeInSec
            ? localSynth / activeSynth.fadeInSec
            : 1;
        const outEnv =
          activeSynth.fadeOutSec && remSynth < activeSynth.fadeOutSec
            ? Math.max(0, remSynth / activeSynth.fadeOutSec)
            : 1;
        cinemaAudioEngine.startAmbient(activeSynth.synthMood, activeSynth.volume * inEnv * outEnv);
      } else {
        cinemaAudioEngine.stopAmbient();
      }

      audioClips
        .filter((a) => a.sourceType !== 'synth' && a.audioUrl)
        .forEach((ac) => {
          if (!ac.audioUrl) return;
          const cacheKey = ac.id + ac.audioUrl;
          let el = audioElCacheRef.current.get(cacheKey);
          if (!el) {
            void resolveMediaUrl(ac.audioUrl).then((resolved) => {
              if (!resolved || audioElCacheRef.current.has(cacheKey)) return;
              audioElCacheRef.current.set(cacheKey, new Audio(resolved));
            });
            return;
          }
          const trackMuted = (ac.track === 'A1' && muteA1) || (ac.track === 'A2' && muteA2);
          const inRange = !trackMuted && tSec >= ac.startTimeSec && tSec < ac.startTimeSec + ac.durationSec;
          if (inRange) {
            const targetOffset = tSec - ac.startTimeSec;
            const rem = ac.startTimeSec + ac.durationSec - tSec;
            const inEnv = ac.fadeInSec && targetOffset < ac.fadeInSec ? targetOffset / ac.fadeInSec : 1;
            const outEnv = ac.fadeOutSec && rem < ac.fadeOutSec ? Math.max(0, rem / ac.fadeOutSec) : 1;
            el.volume = Math.max(0, Math.min(1, ac.volume * inEnv * outEnv));
            el.playbackRate = playbackSpeed;

            if (Math.abs(el.currentTime - targetOffset) > 0.35) {
              el.currentTime = Math.max(0, targetOffset);
            }
            if (el.paused) {
              void el.play().catch(() => {});
            }
          } else if (!el.paused) {
            el.pause();
          }
        });
    },
    [audioClips, isMuted, muteA1, muteA2, playbackSpeed]
  );

  // Stop audio on mute/pause/unmount
  useEffect(() => {
    if (!isPlaying || isMuted) {
      syncAudioAtTime(liveTimeRef.current, false);
    } else {
      syncAudioAtTime(liveTimeRef.current, true);
    }
  }, [isPlaying, isMuted, syncAudioAtTime]);

  useEffect(() => {
    return () => {
      cinemaAudioEngine.stopAmbient();
      audioElCacheRef.current.forEach((el) => el.pause());
      mediaCacheRef.current.forEach((el) => {
        if (el instanceof HTMLVideoElement) el.pause();
      });
    };
  }, []);

  // Zero-rerender 60 FPS playback loop (renders canvas + updates DOM needle/timecode/meter directly)
  useEffect(() => {
    if (!isPlaying) {
      meterBarRefs.current.forEach((bar) => {
        if (bar) {
          bar.style.height = '15%';
          bar.className = 'w-1 rounded-sm bg-zinc-700';
        }
      });
      return;
    }

    let rafId = 0;
    let lastTs = performance.now();
    let lastAudioSyncTs = 0;
    const meterScales = [0.45, 0.75, 0.92, 0.65, 0.38];

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000) * playbackSpeed;
      lastTs = now;

      let next = liveTimeRef.current + dt;
      if (totalDuration > 0 && next >= totalDuration) {
        next = 0;
      }
      liveTimeRef.current = next;

      paintAtTime(next);
      playheadBus.emit(next);

      const activeWin = windows.find((w) => next >= w.startSec && next < w.endSec);
      const nativeVideoAudioActive =
        !isMuted &&
        activeWin?.clip.mediaType === 'video' &&
        !activeWin.clip.videoMuted &&
        (activeWin.clip.videoVolume ?? 1) > 0.02;

      const audioActive =
        !isMuted &&
        (nativeVideoAudioActive ||
          audioClips.some(
            (a) =>
              !(a.track === 'A1' && muteA1) &&
              !(a.track === 'A2' && muteA2) &&
              (a.sourceType === 'synth' ? a.synthMood && a.synthMood !== 'none' : Boolean(a.audioUrl)) &&
              next >= a.startTimeSec &&
              next <= a.startTimeSec + a.durationSec
          ));

      meterBarRefs.current.forEach((bar, i) => {
        if (!bar) return;
        if (audioActive) {
          const pct = Math.max(
            20,
            Math.round((0.35 + 0.65 * Math.abs(Math.sin(next * 7 + i * 1.4))) * meterScales[i] * 100)
          );
          bar.style.height = `${pct}%`;
          bar.className = `w-1 rounded-sm ${i === 2 ? 'bg-amber-400' : 'bg-emerald-400'}`;
        } else {
          bar.style.height = '15%';
          bar.className = 'w-1 rounded-sm bg-zinc-700';
        }
      });

      if (now - lastAudioSyncTs > 95) {
        lastAudioSyncTs = now;
        syncAudioAtTime(next, true);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, isMuted, muteA1, muteA2, playbackSpeed, totalDuration, audioClips, windows, paintAtTime, syncAudioAtTime]);

  // Paint immediately when paused/scrubbed/props updated
  useEffect(() => {
    paintAtTime(isPlaying ? liveTimeRef.current : currentTime);
  }, [currentTime, isPlaying, paintAtTime]);

  const handleGrabStill = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const dataUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `${projectTitle.replace(/\s+/g, '-').toLowerCase()}-frame-${liveTimeRef.current.toFixed(1)}s.png`;
      a.click();
    } catch {
      // Ignore tainted canvas errors if any cross-origin media lacks CORS
    }
  };

  const handleJumpPrevCut = () => {
    const tNow = liveTimeRef.current;
    const prevBoundary = [...windows]
      .reverse()
      .find((w) => w.startSec < tNow - 0.15);
    const target = prevBoundary ? prevBoundary.startSec : 0;
    liveTimeRef.current = target;
    onTimeUpdate(target);
  };

  const handleJumpNextCut = () => {
    const tNow = liveTimeRef.current;
    const nextBoundary = windows.find((w) => w.startSec > tNow + 0.15);
    const target = nextBoundary ? nextBoundary.startSec : totalDuration;
    liveTimeRef.current = target;
    onTimeUpdate(target);
  };

  const updateCompareFromPointer = (clientX: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const ratio = (clientX - rect.left) / Math.max(1, rect.width);
    setCompareSplitPos(Math.max(0.1, Math.min(0.9, ratio)));
  };

  const canvasDims = getMonitorCanvasDimensions(aspectRatio);

  const activeClip = useMemo(() => {
    const w = windows.find((win) => currentTime >= win.startSec && currentTime < win.endSec);
    return w?.clip || clips[0];
  }, [windows, currentTime, clips]);

  return (
    <section
      className={
        theaterMode
          ? 'fixed inset-0 z-50 flex flex-col bg-[#050608]'
          : 'flex flex-col flex-1 min-w-0 bg-[#0B0C0E] border-x border-white/8'
      }
    >
      {/* Studio Toolbar */}
      <div className="h-11 px-4 border-b border-white/8 bg-[#101217] flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onOpenProjectManager}
            className="px-2.5 py-1 bg-[#181B22] hover:bg-zinc-800 border border-white/10 rounded text-xs font-medium text-zinc-200 flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            title={language === 'km' ? 'ប្តូរ ឬបង្កើតគម្រោងភាពយន្ត' : 'Switch or Create Film Project'}
          >
            <FolderKanban className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="max-w-[140px] truncate">{projectTitle}</span>
          </button>

          <span ref={sluglineTextRef} className="text-xs text-zinc-400 truncate hidden lg:inline">
            {activeClip ? `${activeClip.slugline} · ${activeClip.shotSize} · ${activeClip.lens}` : ''}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <select
            value={aspectRatio}
            onChange={(e) => onChangeAspectRatio(e.target.value as AspectRatioMode)}
            aria-label={t.aspectRatio}
            className="bg-[#181B22] border border-white/10 rounded-md px-2 py-1 text-[11px] font-mono-tc text-amber-300 font-semibold focus:outline-none focus:border-amber-400 whitespace-nowrap shrink-0"
          >
            <option value="2.39:1">2.39:1 · Cinema</option>
            <option value="21:9">21:9 · UltraWide</option>
            <option value="16:9">16:9 · Landscape</option>
            <option value="4:3">4:3 · Classic</option>
            <option value="1:1">1:1 · Square</option>
            <option value="4:5">4:5 · Feed Portrait</option>
            <option value="9:16">9:16 · Reels / TikTok</option>
          </select>

          <button
            type="button"
            onClick={() => setCompareSplit((v) => !v)}
            title={
              language === 'km'
                ? 'ប្រៀបធៀបពណ៌មុន និងក្រោយ (អាចអូសបន្ទាត់ A/B)'
                : 'Compare Raw vs Graded (Draggable A/B Slider)'
            }
            className={`px-2 py-1.5 text-xs rounded-md border flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 ${
              compareSplit
                ? 'bg-amber-400/15 border-amber-400/40 text-amber-300'
                : 'bg-[#181B22] border-white/8 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <SplitSquareHorizontal className="w-3.5 h-3.5" />
            <span className="hidden xl:inline text-[11px]">A/B</span>
          </button>

          <button
            type="button"
            onClick={onToggleGuides}
            title={t.safeGuides}
            className={`px-2 py-1.5 text-xs rounded-md border flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 ${
              showGuides
                ? 'bg-amber-400/15 border-amber-400/40 text-amber-300'
                : 'bg-[#181B22] border-white/8 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Grid3X3 className="w-3.5 h-3.5" />
            <span className="hidden xl:inline text-[11px]">{t.safeGuides}</span>
          </button>

          {onChangeClipGrade && (
            <div ref={filterMenuRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => {
                  setGrainMenuOpen(false);
                  setFilterMenuOpen((v) => !v);
                }}
                title={
                  language === 'km'
                    ? 'ជ្រើសរើស Filter ពណ៌ភាពយន្ត 12 ម៉ូដ និងកម្រិត Blend'
                    : 'Cinema Color Filter Presets & Blend Strength'
                }
                className={`px-2 py-1.5 text-xs rounded-md border flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  activeClip && activeClip.grade.lut !== 'rec709'
                    ? 'bg-amber-400/15 border-amber-400/45 text-amber-200'
                    : 'bg-[#181B22] border-white/8 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {activeClip && activeClip.grade.lut !== 'rec709' ? (
                  <span
                    className="w-2.5 h-2.5 rounded-full border border-white/30 shrink-0"
                    style={{ background: LUT_PRESETS[activeClip.grade.lut]?.swatch }}
                  />
                ) : (
                  <Palette className="w-3.5 h-3.5 shrink-0" />
                )}
                <span className="text-[11px] font-medium max-w-[84px] truncate">
                  {activeClip && activeClip.grade.lut !== 'rec709'
                    ? language === 'km'
                      ? LUT_PRESETS[activeClip.grade.lut]?.nameKm ?? 'Filter'
                      : LUT_PRESETS[activeClip.grade.lut]?.name ?? 'Filter'
                    : language === 'km'
                    ? 'Filter'
                    : 'Filter'}
                </span>
              </button>

              {filterMenuOpen && (
                <div className="absolute right-0 top-full mt-2 w-80 rounded-lg bg-[#12151C] border border-white/12 shadow-2xl p-3.5 z-40 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-zinc-100">
                      {language === 'km' ? 'Filter ពណ៌ភាពយន្ត' : 'Cinema Color Filters'}
                    </span>
                    {activeClip && (
                      <span className="text-[10px] font-mono-tc tabular-nums text-amber-300 truncate max-w-[120px]">
                        {bypassGrade
                          ? language === 'km'
                            ? 'ពណ៌ដើម (RAW)'
                            : 'ORIGINAL'
                          : `${activeClip.grade.filterIntensity ?? 100}%`}
                      </span>
                    )}
                  </div>

                  {activeClip ? (
                    <FilterPresetGrid
                      activeLut={activeClip.grade.lut}
                      intensity={activeClip.grade.filterIntensity ?? 100}
                      activeGrade={activeClip.grade}
                      previewUrl={activeClip.mediaUrl}
                      previewType={activeClip.mediaType}
                      allowSaveCustom
                      showQuickTone
                      language={language}
                      compact
                      onSelectFilter={(nextGrade) => onChangeClipGrade(activeClip.id, nextGrade)}
                      onAdjustGrade={(patch) =>
                        onChangeClipGrade(activeClip.id, { ...activeClip.grade, ...patch })
                      }
                      onReset={() =>
                        onChangeClipGrade(activeClip.id, blendLutGrade('rec709', 100))
                      }
                      showApplyAll={Boolean(onApplyGradeToAll && clips.length > 1)}
                      onApplyAll={onApplyGradeToAll}
                      onBypassChange={setBypassGrade}
                    />
                  ) : (
                    <div className="py-5 text-center text-xs text-zinc-400">
                      {language === 'km'
                        ? 'សូមផ្ទុកឈុតវីដេអូ ឬរូបភាពជាមុនសិនដើម្បីដាក់ Filter។'
                        : 'Add a video clip or image to apply filters.'}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {onChangeFilmGrain && (
            <div ref={grainMenuRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => {
                  setFilterMenuOpen(false);
                  setGrainMenuOpen((v) => !v);
                }}
                title={
                  language === 'km'
                    ? 'កំណត់គ្រាប់ហ្វីល 16mm / 35mm លើអេក្រង់ម៉ូនីទ័រ'
                    : 'Adjustable 16mm / 35mm Film Grain Overlay'
                }
                className={`px-2 py-1.5 text-xs rounded-md border flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 ${
                  activeGrain.stock !== 'off' && activeGrain.intensity > 0
                    ? 'bg-amber-400/15 border-amber-400/40 text-amber-300'
                    : 'bg-[#181B22] border-white/8 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Film className="w-3.5 h-3.5 shrink-0" />
                <span className="text-[11px] font-mono-tc tabular-nums">
                  {activeGrain.stock === 'off'
                    ? language === 'km'
                      ? 'ហ្វីល'
                      : 'Grain'
                    : `${activeGrain.stock}`}
                </span>
              </button>

              {grainMenuOpen && (
                <div className="absolute right-0 top-full mt-2 w-64 rounded-lg bg-[#12151C] border border-white/12 shadow-2xl p-3.5 z-40 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-zinc-100">
                      {language === 'km' ? 'គ្រាប់ហ្វីលភាពយន្ត' : 'Film Grain Texture'}
                    </span>
                    <span className="text-[10px] font-mono-tc tabular-nums text-amber-300">
                      {activeGrain.stock === 'off' ? 'OFF' : `${activeGrain.stock.toUpperCase()} · ${activeGrain.intensity}%`}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-1 p-0.5 rounded-md bg-[#0B0D12] border border-white/8">
                    {(['off', '16mm', '35mm'] as FilmGrainStock[]).map((stock) => (
                      <button
                        key={stock}
                        type="button"
                        onClick={() =>
                          onChangeFilmGrain({
                            ...activeGrain,
                            stock,
                            intensity:
                              stock === 'off'
                                ? activeGrain.intensity
                                : activeGrain.stock === 'off' && activeGrain.intensity < 10
                                ? 35
                                : activeGrain.intensity,
                          })
                        }
                        className={`py-1.5 text-[11px] font-mono-tc font-medium rounded transition-colors ${
                          activeGrain.stock === stock
                            ? 'bg-amber-400 text-zinc-950 font-semibold'
                            : 'text-zinc-400 hover:text-zinc-100'
                        }`}
                      >
                        {stock === 'off' ? (language === 'km' ? 'បិទ' : 'Off') : stock}
                      </button>
                    ))}
                  </div>

                  <div className={activeGrain.stock === 'off' ? 'opacity-45 pointer-events-none space-y-2.5' : 'space-y-2.5'}>
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-zinc-300">
                          {language === 'km' ? 'កម្រិតគ្រាប់ហ្វីល' : 'Intensity'}
                        </span>
                        <span className="font-mono-tc tabular-nums text-zinc-400">
                          {activeGrain.intensity}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        value={activeGrain.intensity}
                        onChange={(e) =>
                          onChangeFilmGrain({
                            ...activeGrain,
                            intensity: Number(e.target.value),
                          })
                        }
                        className="w-full h-1.5 accent-amber-400 cursor-pointer"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-zinc-300">
                          {language === 'km' ? 'ទំហំគ្រាប់' : 'Grain Size'}
                        </span>
                        <span className="font-mono-tc tabular-nums text-zinc-400">
                          {(activeGrain.size ?? 1).toFixed(2)}x
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.6}
                        max={1.8}
                        step={0.05}
                        value={activeGrain.size ?? 1}
                        onChange={(e) =>
                          onChangeFilmGrain({
                            ...activeGrain,
                            size: Number(e.target.value),
                          })
                        }
                        className="w-full h-1.5 accent-amber-400 cursor-pointer"
                      />
                    </div>

                    <div className="space-y-1.5 pt-1 border-t border-white/8">
                      <label className="flex items-center justify-between text-[11px] text-zinc-300 cursor-pointer">
                        <span>{language === 'km' ? 'ចលនាតាមស៊ុម (24fps)' : 'Animate Per Frame'}</span>
                        <input
                          type="checkbox"
                          checked={activeGrain.animate !== false}
                          onChange={(e) =>
                            onChangeFilmGrain({ ...activeGrain, animate: e.target.checked })
                          }
                          className="rounded border-white/20 bg-[#171A22] accent-amber-400"
                        />
                      </label>
                      <label className="flex items-center justify-between text-[11px] text-zinc-300 cursor-pointer">
                        <span>{language === 'km' ? 'ពណ៌គ្រាប់ហ្វីលធម្មជាតិ' : 'Color Halide'}</span>
                        <input
                          type="checkbox"
                          checked={Boolean(activeGrain.colorNoise)}
                          onChange={(e) =>
                            onChangeFilmGrain({ ...activeGrain, colorNoise: e.target.checked })
                          }
                          className="rounded border-white/20 bg-[#171A22] accent-amber-400"
                        />
                      </label>
                      <label className="flex items-center justify-between text-[11px] text-zinc-300 cursor-pointer">
                        <span>{language === 'km' ? 'ធូលី និងពន្លឺកញ្ចក់ហ្វីល' : 'Dust & Gate Flicker'}</span>
                        <input
                          type="checkbox"
                          checked={Boolean(activeGrain.dustAndHair)}
                          onChange={(e) =>
                            onChangeFilmGrain({ ...activeGrain, dustAndHair: e.target.checked })
                          }
                          className="rounded border-white/20 bg-[#171A22] accent-amber-400"
                        />
                      </label>
                    </div>
                  </div>

                  <p className="text-[10px] leading-relaxed text-zinc-400 border-t border-white/8 pt-2">
                    {activeGrain.stock === '16mm'
                      ? language === 'km'
                        ? '16mm · គ្រាប់ហ្វីលធំបន្តិច បែបភាពយន្តឯកសារ និងក្លាស៊ិក។'
                        : '16mm · Organic coarser emulsion for indie & archival warmth.'
                      : activeGrain.stock === '35mm'
                      ? language === 'km'
                        ? '35mm · គ្រាប់ហ្វីលល្អិតស្មើ បែបរោងភាពយន្ត។'
                        : '35mm · Fine silver-halide texture for theatrical cinema.'
                      : language === 'km'
                      ? 'ជ្រើសរើស 16mm ឬ 35mm ដើម្បីបន្ថែមវាយនភាពហ្វីលទាំងពេលមើល និងនាំចេញ។'
                      : 'Select 16mm or 35mm to preview live and bake into exports.'}
                  </p>
                </div>
              )}
            </div>
          )}

          {aspectRatio === '9:16' && (
            <button
              type="button"
              onClick={() => {
                const order: ReelSafeZonePlatform[] = ['off', 'instagram', 'tiktok', 'youtube_shorts'];
                const next = order[(order.indexOf(reelSafeZone) + 1) % order.length];
                setReelSafeZone(next);
              }}
              title={
                language === 'km'
                  ? 'ប្ដូរស៊ុមសុវត្ថិភាព Reels / TikTok / Shorts'
                  : 'Cycle Reels UI Safe-Zone Overlay'
              }
              className={`px-2 py-1.5 text-[11px] rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                reelSafeZone !== 'off'
                  ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                  : 'bg-[#181B22] border-white/8 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {reelSafeZone === 'off'
                ? 'Reels UI'
                : reelSafeZone === 'instagram'
                ? 'IG Zone'
                : reelSafeZone === 'tiktok'
                ? 'TikTok Zone'
                : 'Shorts Zone'}
            </button>
          )}

          {brandOverlay?.logoUrl && onToggleBrandOverlay && (
            <button
              type="button"
              onClick={onToggleBrandOverlay}
              title={language === 'km' ? 'បិទ/បើក ឡូហ្គោ 3D លើវីដេអូ' : 'Toggle 3D Brand Logo Overlay'}
              className={`px-2 py-1.5 text-[11px] rounded-md border flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 ${
                brandOverlay.enabled
                  ? 'bg-amber-400/15 border-amber-400/40 text-amber-300'
                  : 'bg-[#181B22] border-white/8 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <span>3D Logo</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleGrabStill}
            title={language === 'km' ? 'រក្សាទុករូបភាពស៊ុមនេះ (.png)' : 'Grab Graded Still (.png)'}
            className="p-1.5 rounded-md border bg-[#181B22] border-white/8 text-zinc-400 hover:text-zinc-100 transition-colors shrink-0"
          >
            <Camera className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setTheaterMode((v) => !v)}
            title={language === 'km' ? 'មើលពេញអេក្រង់រោងភាពយន្ត' : 'Theater Preview'}
            className={`p-1.5 rounded-md border transition-colors shrink-0 ${
              theaterMode
                ? 'bg-amber-400 text-zinc-950 border-amber-400'
                : 'bg-[#181B22] border-white/8 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {theaterMode ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>

          <div className="flex items-center bg-[#181B22] rounded-md p-0.5 border border-white/8">
            <button
              type="button"
              onClick={() => onChangeLanguage('km')}
              className={`px-2 py-1 text-[11px] rounded transition-colors whitespace-nowrap shrink-0 ${
                language === 'km' ? 'bg-zinc-200 text-zinc-950 font-semibold' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              ខ្មែរ
            </button>
            <button
              type="button"
              onClick={() => onChangeLanguage('en')}
              className={`px-2 py-1 text-[11px] rounded transition-colors whitespace-nowrap shrink-0 ${
                language === 'en' ? 'bg-zinc-200 text-zinc-950 font-semibold' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              EN
            </button>
          </div>
        </div>
      </div>

      {/* Cinema Canvas Viewport */}
      <div className="flex-1 min-h-0 flex items-center justify-center p-4 bg-[#07080A] relative overflow-hidden">
        <div
          className={`relative flex items-center justify-center max-w-full max-h-full shadow-2xl border border-white/10 bg-black ${
            aspectRatio === '9:16'
              ? 'h-full aspect-[9/16]'
              : aspectRatio === '4:5'
              ? 'h-full aspect-[4/5]'
              : aspectRatio === '1:1'
              ? 'h-full aspect-square'
              : aspectRatio === '4:3'
              ? 'h-full aspect-[4/3]'
              : aspectRatio === '21:9'
              ? theaterMode
                ? 'w-full max-w-[1360px] aspect-[21/9]'
                : 'w-full max-w-[920px] aspect-[21/9]'
              : theaterMode
              ? 'w-full max-w-[1360px] aspect-video'
              : 'w-full max-w-[920px] aspect-video'
          }`}
        >
          <canvas
            id="kinoflow-monitor-canvas"
            ref={canvasRef}
            width={canvasDims.w}
            height={canvasDims.h}
            onMouseDown={(e) => {
              if (!compareSplit) return;
              draggingSplitRef.current = true;
              splitMovedRef.current = false;
              updateCompareFromPointer(e.clientX);
            }}
            onMouseMove={(e) => {
              if (!draggingSplitRef.current) return;
              splitMovedRef.current = true;
              updateCompareFromPointer(e.clientX);
            }}
            onMouseUp={() => {
              draggingSplitRef.current = false;
            }}
            onMouseLeave={() => {
              draggingSplitRef.current = false;
            }}
            onClick={() => {
              if (splitMovedRef.current) {
                splitMovedRef.current = false;
                return;
              }
              onTogglePlay();
            }}
            title={
              compareSplit
                ? language === 'km'
                  ? 'អូសឆ្វេង/ស្ដាំដើម្បីប្រៀបធៀប A/B ឬចុចដើម្បីចាក់'
                  : 'Drag horizontally to slide A/B compare, or click to Play/Pause'
                : language === 'km'
                ? 'ចុចដើម្បីចាក់ ឬផ្អាក (Space)'
                : 'Click to Play / Pause (Space)'
            }
            className={`w-full h-full object-contain block ${compareSplit ? 'cursor-ew-resize' : 'cursor-pointer'}`}
          />
          {clips.length === 0 && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 text-center px-6">
              <Film className="w-7 h-7 text-zinc-600" />
              <div className="text-xs font-medium text-zinc-300">
                {language === 'km'
                  ? 'ផ្ទុកវីដេអូ ឬរូបភាពដើម្បីចាប់ផ្ដើមកាត់ត'
                  : 'Import video or images to start editing'}
              </div>
              <div className="text-[11px] text-zinc-500">
                {language === 'km'
                  ? 'ប្រើផ្ទាំង Media ខាងឆ្វេង ឬបើកម៉ឺនុយ Ring Tools (R)'
                  : 'Use the Media panel on the left or press R for Ring Tools'}
              </div>
            </div>
          )}
          {bypassGrade && clips.length > 0 && (
            <div className="pointer-events-none absolute top-3 left-3 px-2 py-0.5 rounded bg-black/75 border border-white/20 text-[10px] font-mono-tc font-semibold text-zinc-100 tracking-wide">
              ORIGINAL
            </div>
          )}
          {aspectRatio === '9:16' && <ReelSafeZoneOverlay platform={reelSafeZone} />}
        </div>

        {onOpenRingTools && (
          <button
            type="button"
            onClick={onOpenRingTools}
            title={language === 'km' ? 'បើកម៉ឺនុយរង្វង់ Ring Tools (R)' : 'Open Ring Tools Dial (R)'}
            className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#101217]/90 hover:bg-amber-400 text-amber-200 hover:text-zinc-950 border border-amber-400/35 shadow-xl text-[11px] font-semibold transition-colors z-20 absolute bottom-3 right-3 backdrop-blur-sm whitespace-nowrap"
          >
            <Disc className="w-3.5 h-3.5" />
            <span>Ring Tools</span>
            <kbd className="ml-0.5 px-1 py-0.2 rounded bg-white/10 text-[9px] font-mono-tc opacity-80">
              R
            </kbd>
          </button>
        )}
      </div>

      {/* Transport Bar */}
      <div className="h-12 px-4 border-t border-white/8 bg-[#101217] flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-2.5 font-mono-tc text-xs tabular-nums">
          <span ref={tcTextRef} className="text-amber-300 font-medium">
            {formatTimecode(currentTime, fps)}
          </span>
          <span className="text-zinc-600">/</span>
          <span className="text-zinc-400">{formatTimecode(totalDuration, fps)}</span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              liveTimeRef.current = 0;
              onTimeUpdate(0);
            }}
            className="p-1.5 text-zinc-400 hover:text-zinc-100 rounded-md hover:bg-white/5 transition-colors"
            title={language === 'km' ? 'ទៅដើមបំផុត' : 'Jump to Start'}
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleJumpPrevCut}
            className="p-1.5 text-zinc-400 hover:text-zinc-100 rounded-md hover:bg-white/5 transition-colors"
            title={language === 'km' ? 'ឈុតមុន (Previous Cut)' : 'Previous Cut'}
          >
            <ChevronsLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              const prevT = Math.max(0, liveTimeRef.current - 1 / fps);
              liveTimeRef.current = prevT;
              onTimeUpdate(prevT);
            }}
            className="p-1.5 text-zinc-400 hover:text-zinc-100 rounded-md hover:bg-white/5 transition-colors"
            title="-1 Frame (ArrowLeft)"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            className="mx-1 px-4 py-1.5 bg-amber-400 hover:bg-amber-300 text-zinc-950 rounded-md font-semibold text-xs flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
            <span>{isPlaying ? t.pause : t.play}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const nextT = Math.min(totalDuration, liveTimeRef.current + 1 / fps);
              liveTimeRef.current = nextT;
              onTimeUpdate(nextT);
            }}
            className="p-1.5 text-zinc-400 hover:text-zinc-100 rounded-md hover:bg-white/5 transition-colors"
            title="+1 Frame (ArrowRight)"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleJumpNextCut}
            className="p-1.5 text-zinc-400 hover:text-zinc-100 rounded-md hover:bg-white/5 transition-colors"
            title={language === 'km' ? 'ឈុតបន្ទាប់ (Next Cut)' : 'Next Cut'}
          >
            <ChevronsRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              liveTimeRef.current = totalDuration;
              onTimeUpdate(totalDuration);
            }}
            className="p-1.5 text-zinc-400 hover:text-zinc-100 rounded-md hover:bg-white/5 transition-colors"
            title={language === 'km' ? 'ទៅចុងបញ្ចប់' : 'Jump to End'}
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => onChangePlaybackSpeed(playbackSpeed === 1 ? 1.5 : playbackSpeed === 1.5 ? 2 : 1)}
            title="Shuttle Speed (1x / 1.5x / 2x)"
            className={`ml-1 px-2 py-1 rounded font-mono-tc text-[11px] border transition-colors ${
              playbackSpeed > 1
                ? 'bg-amber-400/15 border-amber-400/40 text-amber-300'
                : 'bg-[#181B22] border-white/8 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {playbackSpeed}x
          </button>
        </div>

        <div className="flex items-center gap-2.5">
          {/* Audio Level Meter (DOM-driven during playback) */}
          <div className="hidden sm:flex items-end gap-0.5 h-4 px-1" aria-label="Audio output level">
            {[0, 1, 2, 3, 4].map((idx) => (
              <div
                key={idx}
                ref={(el) => {
                  meterBarRefs.current[idx] = el;
                }}
                style={{ height: '15%' }}
                className="w-1 rounded-sm bg-zinc-700"
              />
            ))}
          </div>
          <button
            type="button"
            onClick={() => onChangeFps(fps === 24 ? 30 : 24)}
            title={language === 'km' ? 'ប្តូរល្បឿនស៊ុម 24/30 FPS' : 'Toggle 24 / 30 FPS'}
            className="font-mono-tc text-[11px] px-1.5 py-0.5 rounded bg-[#181B22] border border-white/8 text-zinc-400 hover:text-zinc-100 hidden sm:inline transition-colors"
          >
            {fps} FPS
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            className="p-2 text-zinc-400 hover:text-zinc-100 rounded-md hover:bg-white/5 transition-colors"
            title={isMuted ? 'Unmute' : 'Mute'}
          >
            {isMuted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </section>
  );
};
