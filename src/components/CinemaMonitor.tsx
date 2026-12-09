import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  ChevronLeft,
  ChevronRight,
  Grid3X3,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  FolderKanban,
} from 'lucide-react';
import {
  AspectRatioMode,
  AudioTrackClip,
  Language,
  ShotClip,
  SubtitleCue,
} from '../types/cinema';
import { buildClipTimeline, renderTimelineFrame } from '../utils/canvasRenderer';
import { formatTimecode } from '../utils/timecode';
import { cinemaAudioEngine } from '../utils/audioSynth';
import { TRANSLATIONS } from '../i18n/translations';

interface CinemaMonitorProps {
  projectTitle: string;
  clips: ShotClip[];
  audioClips: AudioTrackClip[];
  subtitles: SubtitleCue[];
  aspectRatio: AspectRatioMode;
  fps: 24 | 30;
  currentTime: number;
  isPlaying: boolean;
  isMuted: boolean;
  showGuides: boolean;
  language: Language;
  onTimeUpdate: (t: number) => void;
  onTogglePlay: () => void;
  onToggleMute: () => void;
  onToggleGuides: () => void;
  onChangeAspectRatio: (ratio: AspectRatioMode) => void;
  onChangeLanguage: (lang: Language) => void;
  onOpenProjectManager: () => void;
}

export const CinemaMonitor: React.FC<CinemaMonitorProps> = ({
  projectTitle,
  clips,
  audioClips,
  subtitles,
  aspectRatio,
  fps,
  currentTime,
  isPlaying,
  isMuted,
  showGuides,
  language,
  onTimeUpdate,
  onTogglePlay,
  onToggleMute,
  onToggleGuides,
  onChangeAspectRatio,
  onChangeLanguage,
  onOpenProjectManager,
}) => {
  const t = TRANSLATIONS[language];
  const [theaterMode, setTheaterMode] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mediaCacheRef = useRef<Map<string, HTMLImageElement | HTMLVideoElement>>(new Map());
  const audioElCacheRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const currentTimeRef = useRef(currentTime);
  currentTimeRef.current = currentTime;

  const { windows, totalDuration } = useMemo(() => buildClipTimeline(clips), [clips]);

  // Preload images and videos into cache
  useEffect(() => {
    clips.forEach((clip) => {
      if (!clip.mediaUrl) return;
      const existing = mediaCacheRef.current.get(clip.id + clip.mediaUrl);
      if (existing) return;

      if (clip.mediaType === 'video') {
        const video = document.createElement('video');
        video.src = clip.mediaUrl;
        video.crossOrigin = 'anonymous';
        video.muted = true;
        video.playsInline = true;
        video.preload = 'auto';
        mediaCacheRef.current.set(clip.id + clip.mediaUrl, video);
      } else {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.src = clip.mediaUrl;
        img.onload = () => {
          // Trigger repaint once image loads
          const canvas = canvasRef.current;
          if (!canvas) return;
          const ctx = canvas.getContext('2d');
          if (!ctx) return;
          renderTimelineFrame({
            ctx,
            width: canvas.width,
            height: canvas.height,
            currentTime: currentTimeRef.current,
            windows,
            subtitles,
            aspectRatio,
            showGuides,
            getMediaElement: (c) => mediaCacheRef.current.get(c.id + c.mediaUrl) || null,
          });
        };
        mediaCacheRef.current.set(clip.id + clip.mediaUrl, img);
      }
    });
  }, [clips, windows, subtitles, aspectRatio, showGuides]);

  // Sync audio playback (TTS / uploaded audio + procedural ambient score)
  useEffect(() => {
    if (!isPlaying || isMuted) {
      cinemaAudioEngine.stopAmbient();
      audioElCacheRef.current.forEach((audioEl) => {
        if (!audioEl.paused) audioEl.pause();
      });
      return;
    }

    const activeSynth = audioClips.find(
      (a) =>
        a.sourceType === 'synth' &&
        a.synthMood &&
        a.synthMood !== 'none' &&
        currentTime >= a.startTimeSec &&
        currentTime <= a.startTimeSec + a.durationSec
    );

    if (activeSynth && activeSynth.synthMood) {
      cinemaAudioEngine.startAmbient(activeSynth.synthMood, activeSynth.volume);
    } else {
      cinemaAudioEngine.stopAmbient();
    }

    // Check file/TTS audio clips
    audioClips
      .filter((a) => a.sourceType !== 'synth' && a.audioUrl)
      .forEach((ac) => {
        if (!ac.audioUrl) return;
        let el = audioElCacheRef.current.get(ac.id + ac.audioUrl);
        if (!el) {
          el = new Audio(ac.audioUrl);
          el.volume = ac.volume;
          audioElCacheRef.current.set(ac.id + ac.audioUrl, el);
        }
        el.volume = ac.volume;
        const inRange = currentTime >= ac.startTimeSec && currentTime < ac.startTimeSec + ac.durationSec;
        if (inRange) {
          const targetOffset = currentTime - ac.startTimeSec;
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
  }, [isPlaying, isMuted, currentTime, audioClips]);

  useEffect(() => {
    return () => {
      cinemaAudioEngine.stopAmbient();
      audioElCacheRef.current.forEach((el) => el.pause());
    };
  }, []);

  // Playback animation loop
  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = (now - lastTs) / 1000;
      lastTs = now;
      const next = currentTimeRef.current + dt;
      if (totalDuration > 0 && next >= totalDuration) {
        onTimeUpdate(0);
      } else {
        onTimeUpdate(next);
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, totalDuration, onTimeUpdate]);

  // Paint frame whenever currentTime or project settings change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Sync any active HTMLVideoElement time
    const activeWin = windows.find((w) => currentTime >= w.startSec && currentTime < w.endSec);
    if (activeWin && activeWin.clip.mediaType === 'video') {
      const vid = mediaCacheRef.current.get(activeWin.clip.id + activeWin.clip.mediaUrl);
      if (vid instanceof HTMLVideoElement) {
        const rate = activeWin.clip.playbackRate ?? 1;
        vid.playbackRate = rate;
        const local = Math.max(0, currentTime - activeWin.startSec) * rate + activeWin.clip.trimStartSec;
        if (Math.abs(vid.currentTime - local) > 0.2) {
          vid.currentTime = local;
        }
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
      currentTime,
      windows,
      subtitles,
      aspectRatio,
      showGuides,
      getMediaElement: (c) => mediaCacheRef.current.get(c.id + c.mediaUrl) || null,
    });
  }, [currentTime, windows, subtitles, aspectRatio, showGuides, isPlaying]);

  const canvasDims = aspectRatio === '9:16' ? { w: 540, h: 960 } : { w: 1280, h: 720 };

  const activeClip = useMemo(() => {
    const w = windows.find((win) => currentTime >= win.startSec && currentTime < win.endSec);
    return w?.clip || clips[0];
  }, [windows, currentTime, clips]);

  const hasActiveAudio = useMemo(() => {
    if (!isPlaying || isMuted) return false;
    return audioClips.some(
      (a) =>
        (a.sourceType === 'synth' ? a.synthMood && a.synthMood !== 'none' : Boolean(a.audioUrl)) &&
        currentTime >= a.startTimeSec &&
        currentTime <= a.startTimeSec + a.durationSec
    );
  }, [isPlaying, isMuted, audioClips, currentTime]);

  return (
    <section
      className={
        theaterMode
          ? 'fixed inset-0 z-50 flex flex-col bg-[#050608]'
          : 'flex flex-col flex-1 min-w-0 bg-[#0B0C0E] border-x border-white/8'
      }
    >
      {/* Studio Toolbar */}
      <div className="h-11 px-4 border-b border-white/8 bg-[#101217] flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onOpenProjectManager}
            className="px-2.5 py-1 bg-[#181B22] hover:bg-zinc-800 border border-white/10 rounded text-xs font-medium text-zinc-200 flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            title={language === 'km' ? 'ប្តូរ ឬបង្កើតគម្រោងភាពយន្ត' : 'Switch or Create Film Project'}
          >
            <FolderKanban className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="max-w-[150px] truncate">{projectTitle}</span>
          </button>

          <span className="text-xs text-zinc-400 truncate hidden lg:inline">
            {activeClip ? `${activeClip.slugline} · ${activeClip.shotSize} · ${activeClip.lens}` : ''}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center bg-[#181B22] rounded-md p-0.5 border border-white/8">
            {(['2.39:1', '16:9', '9:16'] as AspectRatioMode[]).map((ratio) => (
              <button
                key={ratio}
                type="button"
                onClick={() => onChangeAspectRatio(ratio)}
                className={`px-2 py-1 text-[11px] font-mono-tc rounded transition-colors whitespace-nowrap shrink-0 ${
                  aspectRatio === ratio
                    ? 'bg-amber-400 text-zinc-950 font-semibold'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {ratio}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onToggleGuides}
            title={t.safeGuides}
            className={`px-2.5 py-1.5 text-xs rounded-md border flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              showGuides
                ? 'bg-amber-400/15 border-amber-400/40 text-amber-300'
                : 'bg-[#181B22] border-white/8 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Grid3X3 className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">{t.safeGuides}</span>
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
            className="w-full h-full object-contain block"
          />
        </div>
      </div>

      {/* Transport Bar */}
      <div className="h-12 px-4 border-t border-white/8 bg-[#101217] flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 font-mono-tc text-xs">
          <span className="text-amber-300 font-medium">{formatTimecode(currentTime, fps)}</span>
          <span className="text-zinc-600">/</span>
          <span className="text-zinc-400">{formatTimecode(totalDuration, fps)}</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onTimeUpdate(0)}
            className="p-2 text-zinc-400 hover:text-zinc-100 rounded-md hover:bg-white/5 transition-colors"
            title="Start"
          >
            <SkipBack className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onTimeUpdate(Math.max(0, currentTime - 1 / fps))}
            className="p-2 text-zinc-400 hover:text-zinc-100 rounded-md hover:bg-white/5 transition-colors"
            title="-1 Frame"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            className="px-4 py-1.5 bg-amber-400 hover:bg-amber-300 text-zinc-950 rounded-md font-semibold text-xs flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
            <span>{isPlaying ? t.pause : t.play}</span>
          </button>
          <button
            type="button"
            onClick={() => onTimeUpdate(Math.min(totalDuration, currentTime + 1 / fps))}
            className="p-2 text-zinc-400 hover:text-zinc-100 rounded-md hover:bg-white/5 transition-colors"
            title="+1 Frame"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onTimeUpdate(totalDuration)}
            className="p-2 text-zinc-400 hover:text-zinc-100 rounded-md hover:bg-white/5 transition-colors"
            title="End"
          >
            <SkipForward className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-3">
          {/* Audio Level Meter */}
          <div className="hidden sm:flex items-end gap-0.5 h-4 px-1" aria-label="Audio output level">
            {[0.45, 0.75, 0.92, 0.65, 0.38].map((h, i) => {
              const activeHeight = hasActiveAudio
                ? Math.max(20, Math.round((0.35 + 0.65 * Math.abs(Math.sin(currentTime * 7 + i * 1.4))) * h * 100))
                : 15;
              return (
                <div
                  key={i}
                  style={{ height: `${activeHeight}%` }}
                  className={`w-1 rounded-sm transition-all duration-75 ${
                    hasActiveAudio ? (i === 2 ? 'bg-amber-400' : 'bg-emerald-400') : 'bg-zinc-700'
                  }`}
                />
              );
            })}
          </div>
          <span className="font-mono-tc text-[11px] text-zinc-500 hidden sm:inline">
            {fps} FPS
          </span>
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
