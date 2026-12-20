import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  ChevronLeft,
  ChevronRight,
  Volume2,
  VolumeX,
  Camera,
  ArrowUp,
  ArrowDown,
  Copy,
  Trash2,
  Plus,
  Wand2,
  Loader2,
  Check,
  Film,
  Captions,
  Palette,
  Music,
  Sparkles,
  Download,
} from 'lucide-react';
import {
  AiEngineMode,
  AmbientScoreMood,
  AspectRatioMode,
  AudioTrackClip,
  CaptionStyle,
  CaptionStyleConfig,
  ColorGrade,
  FilmProject,
  Language,
  LutPresetId,
  ReelSafeZonePlatform,
  ShotClip,
  SubtitleCue,
  TransitionType,
} from '../types/cinema';
import { LUT_PRESETS, blendLutGrade } from '../data/starterProject';
import { FilterPresetGrid } from './FilterPresetGrid';
import { CAPTION_ACCENT_SWATCHES, CAPTION_EFFECT_PRESETS } from '../data/captionPresets';
import { preloadAllSvgStickers } from '../data/svgStickers';
import { buildClipTimeline, renderTimelineFrame } from '../utils/canvasRenderer';
import { getMonitorCanvasDimensions, processLogoToCanvas } from '../utils/logoProcessor';
import { resolveMediaUrl, saveBlobToMediaStore } from '../utils/mediaStore';
import { generateSfxWavBlob, SOUND_FX_LIBRARY, SoundFxPreset } from '../utils/sfxGenerator';
import { formatTimecode } from '../utils/timecode';
import { cinemaAudioEngine } from '../utils/audioSynth';
import { ReelSafeZoneOverlay } from './ReelSafeZoneOverlay';
import { AudioWaveformCanvas } from './AudioWaveformCanvas';

interface ReelStudioViewProps {
  project: FilmProject;
  language: Language;
  preferredAiEngine?: AiEngineMode;
  autoEditionLoading?: boolean;
  onChangeAiEngine?: (engine: AiEngineMode) => void;
  onChangeAspectRatio: (ratio: AspectRatioMode) => void;
  onChangeFps: (fps: 24 | 30) => void;
  onUpdateProjectMeta: (
    patch: Partial<Pick<FilmProject, 'masterProfile' | 'aspectRatio' | 'fps'>>
  ) => void;
  onUpdateClip: (id: string, patch: Partial<ShotClip>) => void;
  onReorderClip: (fromId: string, toId: string) => void;
  onDuplicateClip: (id: string) => void;
  onDeleteClip: (id: string) => void;
  onAddShot: (shot: ShotClip) => void;
  onApplyGradeToAll: (grade: ColorGrade) => void;
  onChangeCaptionStyle: (style: CaptionStyle) => void;
  onChangeCaptionConfig: (cfg: CaptionStyleConfig) => void;
  onSyncSubtitlesFromShots: () => void;
  onAddSubtitle: (sub: SubtitleCue) => void;
  onUpdateSubtitle: (id: string, patch: Partial<SubtitleCue>) => void;
  onSetAmbientScore: (mood: AmbientScoreMood, volume: number) => void;
  onAddAudioClip: (audio: AudioTrackClip) => void;
  onApplyBreakdown: (
    title: string,
    clips: ShotClip[],
    subtitles: SubtitleCue[],
    characterBible?: string,
    audioClips?: AudioTrackClip[]
  ) => void;
  onAutoEdition: () => void;
  onGoToTimeline: () => void;
  onOpenExport: () => void;
}

type ReelInspectorTab = 'ai' | 'caption' | 'look' | 'audio';

interface GeneratedReelShot {
  actBeat: string;
  title: string;
  slugline: string;
  shotSize: string;
  lens: string;
  cameraMove: string;
  lighting: string;
  dialogue: string;
  soundCue: string;
  durationSec: number;
  imagePrompt: string;
  videoPrompt: string;
}

interface ReelAiKit {
  campaignName: string;
  metaPrimaryText: string;
  reelsHook3s: string;
  abTestHooks: string[];
  igCarouselSlides: Array<{ headline: string; body: string }>;
  messengerAutoReply: string;
  audienceTargeting: {
    locations: string;
    ageRange: string;
    interests: string[];
    placements: string[];
  };
  budgetStrategy: string;
  suggestedLut: LutPresetId;
  modelUsed?: string;
  shots: GeneratedReelShot[];
}

const REEL_BLUEPRINTS: Array<{
  id: string;
  labelKm: string;
  labelEn: string;
  descKm: string;
  descEn: string;
  targetSec: number;
  durations: number[];
  beats: string[];
}> = [
  {
    id: 'launch_15',
    labelKm: '01. បង្ហាញផលិតផល (15s)',
    labelEn: '01. Product Launch (15s)',
    descKm: 'Hook លឿន 2.5s → បញ្ហា → ដំណោះស្រាយ → CTA',
    descEn: '2.5s Hook → Pain → Demo → Direct CTA',
    targetSec: 15,
    durations: [2.5, 3.5, 5.0, 4.0],
    beats: ['HOOK 0–2.5s', 'PROBLEM', 'PRODUCT DEMO', 'CALL TO ACTION'],
  },
  {
    id: 'story_30',
    labelKm: '02. សាច់រឿងខ្លី (30s)',
    labelEn: '02. Story Hook (30s)',
    descKm: 'ឈុតទាក់ទាញ → ផ្ដើមរឿង → កំពូល → បញ្ចប់',
    descEn: 'Teaser → Setup → Turning Point → Payoff',
    targetSec: 30,
    durations: [3.0, 7.0, 12.0, 8.0],
    beats: ['TEASER HOOK', 'SETUP', 'CLIMAX TURN', 'PAYOFF'],
  },
  {
    id: 'tutorial_20',
    labelKm: '03. បង្រៀនរហ័ស (20s)',
    labelEn: '03. Quick Tutorial (20s)',
    descKm: 'លទ្ធផល → ជំហាន ១ → ជំហាន ២ → សង្ខេប',
    descEn: 'Result → Step 1 → Step 2 → Wrap-up',
    targetSec: 20,
    durations: [3.0, 6.0, 6.0, 5.0],
    beats: ['FINAL RESULT', 'STEP 1', 'STEP 2', 'SAVE & FOLLOW'],
  },
  {
    id: 'showcase_18',
    labelKm: '04. Lookbook (18s)',
    labelEn: '04. Showcase Beat (18s)',
    descKm: 'បើកស៊ុម → រូបភាពច្បាស់ៗ → បញ្ចប់',
    descEn: 'Intro → Fast Visual Beats → End Card',
    targetSec: 18,
    durations: [2.5, 3.5, 3.5, 4.0, 4.5],
    beats: ['OPEN', 'ANGLE 1', 'ANGLE 2', 'DETAIL', 'OUTRO'],
  },
];

const SCORE_MOODS: Array<{ id: AmbientScoreMood; km: string; en: string }> = [
  { id: 'none', km: 'បិទភ្លេង', en: 'None' },
  { id: 'tension_pulse', km: 'ចង្វាក់រំភើប', en: 'Tension Pulse' },
  { id: 'horizon_strings', km: 'ខ្សែវីយូឡុង', en: 'Strings' },
  { id: 'ancient_drone', km: 'បរិយាកាសបុរាណ', en: 'Ancient Drone' },
  { id: 'noir_rain', km: 'ភ្លៀងរាត្រី', en: 'Noir Rain' },
];

export const ReelStudioView: React.FC<ReelStudioViewProps> = ({
  project,
  language,
  preferredAiEngine = 'auto',
  autoEditionLoading = false,
  onChangeAiEngine,
  onChangeAspectRatio,
  onChangeFps,
  onUpdateProjectMeta,
  onUpdateClip,
  onReorderClip,
  onDuplicateClip,
  onDeleteClip,
  onAddShot,
  onApplyGradeToAll,
  onChangeCaptionStyle,
  onChangeCaptionConfig,
  onSyncSubtitlesFromShots,
  onAddSubtitle,
  onUpdateSubtitle,
  onSetAmbientScore,
  onAddAudioClip,
  onApplyBreakdown,
  onAutoEdition,
  onGoToTimeline,
  onOpenExport,
}) => {
  const isKm = language === 'km';
  const [rightTab, setRightTab] = useState<ReelInspectorTab>('ai');
  const [safeZone, setSafeZone] = useState<ReelSafeZonePlatform>('instagram');
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(
    project.clips[0]?.id ?? null
  );
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [sfxBusyId, setSfxBusyId] = useState<string | null>(null);

  // Meta Reels AI Kit form state
  const [topic, setTopic] = useState('');
  const [offer, setOffer] = useState('');
  const [audience, setAudience] = useState(
    isKm ? 'យុវវ័យ និងអតិថិជនអនឡាញនៅកម្ពុជា' : 'Young online shoppers in Cambodia'
  );
  const [tone, setTone] = useState('Vibrant, scroll-stopping, direct-response');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiKit, setAiKit] = useState<ReelAiKit | null>(null);

  // Quick subtitle input
  const [newSubText, setNewSubText] = useState('');

  // Preview rendering refs
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mediaCacheRef = useRef<Map<string, HTMLImageElement | HTMLVideoElement>>(new Map());
  const auxImageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const audioElCacheRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const brandLogoCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const liveTimeRef = useRef(0);

  const { windows, totalDuration } = useMemo(
    () => buildClipTimeline(project.clips),
    [project.clips]
  );

  const activeWin = useMemo(
    () =>
      windows.find((w) => currentTime >= w.startSec && currentTime < w.endSec) ??
      windows[0] ??
      null,
    [windows, currentTime]
  );

  const selectedClip = useMemo(
    () => project.clips.find((c) => c.id === selectedClipId) ?? project.clips[0] ?? null,
    [project.clips, selectedClipId]
  );

  const activeSubtitle = useMemo(
    () =>
      project.subtitles.find(
        (s) => currentTime >= s.startTimeSec && currentTime <= s.endTimeSec
      ) ?? project.subtitles[0] ?? null,
    [project.subtitles, currentTime]
  );

  const previewDims = useMemo(
    () => getMonitorCanvasDimensions(project.aspectRatio),
    [project.aspectRatio]
  );

  const flashStatus = useCallback((msg: string) => {
    setStatusMsg(msg);
  }, []);

  useEffect(() => {
    if (!statusMsg) return;
    const t = window.setTimeout(() => setStatusMsg(null), 2600);
    return () => window.clearTimeout(t);
  }, [statusMsg]);

  useEffect(() => {
    void preloadAllSvgStickers();
  }, []);

  // Preload active clips media & overlays
  useEffect(() => {
    let cancelled = false;
    project.clips.forEach((clip) => {
      const key = clip.id + clip.mediaUrl;
      if (clip.mediaUrl && !mediaCacheRef.current.has(key)) {
        void resolveMediaUrl(clip.mediaUrl).then((resolved) => {
          if (cancelled || !resolved) return;
          if (clip.mediaType === 'video') {
            const v = document.createElement('video');
            v.src = resolved;
            v.crossOrigin = 'anonymous';
            v.playsInline = true;
            v.preload = 'auto';
            v.muted = true;
            mediaCacheRef.current.set(key, v);
          } else {
            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.src = resolved;
            img.onload = () => {
              mediaCacheRef.current.set(key, img);
            };
          }
        });
      }
      if (clip.overlay?.url && !auxImageCacheRef.current.has(clip.overlay.url)) {
        const ovUrl = clip.overlay.url;
        void resolveMediaUrl(ovUrl).then((resolved) => {
          if (cancelled || !resolved) return;
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.src = resolved;
          img.onload = () => auxImageCacheRef.current.set(ovUrl, img);
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [project.clips]);

  // Preload optional brand overlay logo
  useEffect(() => {
    if (!project.brandOverlay?.enabled || !project.brandOverlay.logoUrl) {
      brandLogoCanvasRef.current = null;
      return;
    }
    let cancelled = false;
    void resolveMediaUrl(project.brandOverlay.logoUrl).then((resolved) => {
      if (cancelled || !resolved) return;
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (cancelled) return;
        brandLogoCanvasRef.current = processLogoToCanvas(img, {
          bgMode: project.brandOverlay!.bgMode,
          threshold: project.brandOverlay!.threshold,
          enable3D: project.brandOverlay!.enable3D,
          depth3D: project.brandOverlay!.depth3D,
          autoCrop: true,
        });
      };
      img.src = resolved;
    });
    return () => {
      cancelled = true;
    };
  }, [project.brandOverlay]);

  // Clean up audio on unmount
  useEffect(() => {
    return () => {
      cinemaAudioEngine.stopAmbient();
      audioElCacheRef.current.forEach((el) => {
        el.pause();
      });
    };
  }, []);

  const paintFrame = useCallback(
    (timeSec: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const win = windows.find((w) => timeSec >= w.startSec && timeSec < w.endSec);
      if (win && win.clip.mediaType === 'video') {
        const key = win.clip.id + win.clip.mediaUrl;
        const vid = mediaCacheRef.current.get(key);
        if (vid instanceof HTMLVideoElement) {
          const rate = win.clip.playbackRate ?? 1;
          vid.playbackRate = rate;
          const targetT = Math.max(0, timeSec - win.startSec) * rate + win.clip.trimStartSec;
          if (Math.abs(vid.currentTime - targetT) > 0.25) {
            vid.currentTime = targetT;
          }
          if (isPlaying && vid.paused) {
            void vid.play().catch(() => {});
          } else if (!isPlaying && !vid.paused) {
            vid.pause();
          }
          vid.muted = isMuted || Boolean(win.clip.videoMuted);
          vid.volume = Math.max(0, Math.min(1, win.clip.videoVolume ?? 1));
        }
      }

      renderTimelineFrame({
        ctx,
        width: canvas.width,
        height: canvas.height,
        currentTime: timeSec,
        windows,
        subtitles: project.subtitles,
        aspectRatio: project.aspectRatio,
        captionStyle: project.captionStyle ?? 'cinema_box',
        captionConfig: project.captionConfig,
        showGuides: false,
        brandLogoCanvas: brandLogoCanvasRef.current,
        brandLogoOptions: project.brandOverlay
          ? {
              position: project.brandOverlay.position,
              sizePct: project.brandOverlay.sizePct,
              opacity: project.brandOverlay.opacity,
            }
          : undefined,
        getMediaElement: (c) => mediaCacheRef.current.get(c.id + c.mediaUrl) ?? null,
        getAuxImage: (url) => auxImageCacheRef.current.get(url) ?? null,
      });
    },
    [
      windows,
      project.subtitles,
      project.aspectRatio,
      project.captionStyle,
      project.captionConfig,
      project.brandOverlay,
      isPlaying,
      isMuted,
    ]
  );

  // Sync canvas frame when paused/editing
  useEffect(() => {
    liveTimeRef.current = currentTime;
    paintFrame(currentTime);
  }, [currentTime, paintFrame]);

  // Playback loop + audio track sync
  useEffect(() => {
    if (!isPlaying) {
      cinemaAudioEngine.stopAmbient();
      audioElCacheRef.current.forEach((a) => a.pause());
      mediaCacheRef.current.forEach((el) => {
        if (el instanceof HTMLVideoElement && !el.paused) el.pause();
      });
      return;
    }

    let rafId = 0;
    let lastTs = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      let nextT = liveTimeRef.current + dt;
      if (nextT >= totalDuration) {
        nextT = 0;
        setIsPlaying(false);
        setCurrentTime(0);
        liveTimeRef.current = 0;
        paintFrame(0);
        return;
      }

      liveTimeRef.current = nextT;
      setCurrentTime(nextT);
      paintFrame(nextT);

      // Sync ambient score
      const activeSynth = project.audioClips.find(
        (a) =>
          a.sourceType === 'synth' &&
          a.synthMood &&
          a.synthMood !== 'none' &&
          nextT >= a.startTimeSec &&
          nextT <= a.startTimeSec + a.durationSec
      );
      if (activeSynth && !isMuted) {
        cinemaAudioEngine.startAmbient(activeSynth.synthMood!, activeSynth.volume * 0.55);
      } else {
        cinemaAudioEngine.stopAmbient();
      }

      // Sync real audio clips (A1/A2)
      project.audioClips
        .filter((a) => a.sourceType !== 'synth' && a.audioUrl)
        .forEach((ac) => {
          const cacheKey = ac.id + ac.audioUrl;
          let el = audioElCacheRef.current.get(cacheKey);
          if (!el && ac.audioUrl) {
            el = new Audio();
            el.crossOrigin = 'anonymous';
            audioElCacheRef.current.set(cacheKey, el);
            void resolveMediaUrl(ac.audioUrl).then((resolved) => {
              if (resolved && el) el.src = resolved;
            });
          }
          if (!el || !el.src) return;
          const inRange = !isMuted && nextT >= ac.startTimeSec && nextT < ac.startTimeSec + ac.durationSec;
          if (inRange) {
            const offset = nextT - ac.startTimeSec;
            if (Math.abs(el.currentTime - offset) > 0.25) el.currentTime = offset;
            el.volume = Math.max(0, Math.min(1, ac.volume ?? 1));
            if (el.paused) void el.play().catch(() => {});
          } else if (!el.paused) {
            el.pause();
          }
        });

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, isMuted, totalDuration, project.audioClips, paintFrame]);

  const handleApplyBlueprint = (bp: (typeof REEL_BLUEPRINTS)[number]) => {
    onUpdateProjectMeta({
      aspectRatio: '9:16',
      fps: 30,
      masterProfile: 'social_reels',
    });

    const existing = project.clips;
    if (existing.length === 0) return;

    const updatedClips: ShotClip[] = bp.durations.map((dur, idx) => {
      const base = existing[idx % existing.length];
      const isExistingOriginal = idx < existing.length;
      return {
        ...base,
        id: isExistingOriginal ? base.id : `clip-reel-${Date.now()}-${idx}`,
        durationSec: dur,
        titleOverlay: idx === 0 ? base.titleOverlay || bp.beats[0] : base.titleOverlay,
        transitionIn: idx === 0 ? 'cut' : 'crossfade',
        transitionDurationSec: 0.35,
      };
    });

    const nextSubs: SubtitleCue[] = project.subtitles;
    onApplyBreakdown(project.title, updatedClips, nextSubs, project.characterBible, project.audioClips);
    setCurrentTime(0);
    setSelectedClipId(updatedClips[0]?.id ?? null);
    flashStatus(
      isKm
        ? `បានរៀបចំទម្រង់ ${bp.labelKm} រួចរាល់ (9:16 · 30fps)`
        : `Applied ${bp.labelEn} blueprint (9:16 · 30fps)`
    );
  };

  const handleCopy = (key: string, text: string) => {
    if (!text) return;
    void navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleGrabCoverStill = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    paintFrame(currentTime);
    const dataUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${project.id}-reel-cover.png`;
    a.click();
    flashStatus(isKm ? 'បានទាញយករូប Cover Reel (.png)' : 'Saved Reel cover frame (.png)');
  };

  const handleGenerateReelKit = async () => {
    if (!topic.trim() || aiLoading) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const resp = await fetch('/api/meta-ai/reels-ads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productName: topic.trim(),
          offerOrPrice: offer.trim() || undefined,
          targetAudience: audience.trim() || undefined,
          aspectRatio: '9:16',
          tone,
          language,
          aiEngine: preferredAiEngine,
        }),
      });
      const data = (await resp.json()) as ReelAiKit & { error?: string };
      if (!resp.ok) throw new Error(data.error || 'Failed to generate Reel kit.');
      setAiKit(data);
      flashStatus(
        isKm
          ? `បានបង្កើតស្គ្រីប និងឈុត Reels (${data.modelUsed || 'AI'})`
          : `Generated Reel launch kit (${data.modelUsed || 'AI'})`
      );
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Failed to generate Reel kit.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleLoadAiShotsToReel = () => {
    if (!aiKit || !Array.isArray(aiKit.shots) || aiKit.shots.length === 0) return;
    const lutId = LUT_PRESETS[aiKit.suggestedLut] ? aiKit.suggestedLut : 'angkor_amber';
    const lutGrade = LUT_PRESETS[lutId].grade;
    let cursor = 0;
    const newClips: ShotClip[] = aiKit.shots.map((s, idx) => {
      const dur = Math.max(2, Math.min(12, Number(s.durationSec) || 4));
      return {
        id: `reel-shot-${Date.now()}-${idx}`,
        title: s.title || s.actBeat || `Scene ${idx + 1}`,
        slugline: s.slugline || s.actBeat || 'REEL 9:16',
        mediaType: 'image',
        mediaUrl: '',
        durationSec: dur,
        trimStartSec: 0,
        shotSize: s.shotSize || 'MCU',
        lens: s.lens || '35mm',
        cameraMove: 'dolly_in',
        motionIntensity: 55,
        transitionIn: idx === 0 ? 'cut' : 'slide_left',
        transitionDurationSec: 0.35,
        lighting: s.lighting || 'Clean natural key',
        dialogue: s.dialogue || '',
        titleOverlay: idx === 0 ? (aiKit.reelsHook3s || s.title).slice(0, 42) : '',
        titlePosition: idx === 0 ? 'center' : 'none',
        visualPrompt: s.videoPrompt || s.imagePrompt || s.title,
        grade: { lut: lutId, ...lutGrade },
      };
    });
    const newSubs: SubtitleCue[] = newClips
      .map((clip, idx) => {
        const start = cursor;
        cursor += clip.durationSec;
        return {
          id: `reel-sub-${Date.now()}-${idx}`,
          startTimeSec: Number((start + 0.15).toFixed(1)),
          endTimeSec: Number((cursor - 0.15).toFixed(1)),
          text: clip.dialogue || clip.title,
        };
      })
      .filter((s) => s.text.trim().length > 0);

    onUpdateProjectMeta({
      aspectRatio: '9:16',
      fps: 30,
      masterProfile: 'social_reels',
    });
    onApplyBreakdown(aiKit.campaignName || topic.trim(), newClips, newSubs);
    setSelectedClipId(newClips[0]?.id ?? null);
    setCurrentTime(0);
    flashStatus(isKm ? 'បានបញ្ជូនឈុត AI ទៅ Reel រួចរាល់!' : 'Loaded AI shots into Reel!');
  };

  const handleDropSfx = async (preset: SoundFxPreset) => {
    if (sfxBusyId) return;
    setSfxBusyId(preset.id);
    try {
      const { wavBlob, durationSec: sfxDur } = await generateSfxWavBlob(preset.id);
      const idbUri = await saveBlobToMediaStore(wavBlob, `sfx-${preset.id}-${Date.now()}`);
      onAddAudioClip({
        id: `aud-sfx-${Date.now()}`,
        track: 'A2',
        title: isKm ? preset.nameKm : preset.nameEn,
        sourceType: 'upload',
        audioUrl: idbUri,
        startTimeSec: Number(currentTime.toFixed(1)),
        durationSec: sfxDur || preset.durationSec,
        volume: 0.85,
        fadeOutSec: 0.2,
      });
      flashStatus(
        isKm
          ? `បានដាក់ ${preset.nameKm} ត្រង់ ${currentTime.toFixed(1)}s`
          : `Added ${preset.nameEn} at ${currentTime.toFixed(1)}s`
      );
    } catch {
      flashStatus(isKm ? 'មិនអាចបង្កើតសំឡេង SFX បានទេ' : 'Failed to generate SFX clip');
    } finally {
      setSfxBusyId(null);
    }
  };

  const handleApplyGlobalSpeed = (rate: number) => {
    project.clips.forEach((c) => {
      onUpdateClip(c.id, { playbackRate: rate });
    });
    flashStatus(
      isKm ? `បានកំណត់ល្បឿន ${rate}x គ្រប់ឈុត` : `Applied ${rate}x speed to all Reel clips`
    );
  };

  const handleApplyGlobalTransition = (tr: TransitionType) => {
    project.clips.forEach((c, idx) => {
      onUpdateClip(c.id, {
        transitionIn: idx === 0 ? 'cut' : tr,
        transitionDurationSec: tr === 'cut' ? 0 : 0.35,
      });
    });
    flashStatus(isKm ? `បានអនុវត្ត ${tr} គ្រប់ឈុត` : `Applied ${tr} transitions across Reel`);
  };

  const captionConfig = project.captionConfig ?? {};
  const activeScoreMood: AmbientScoreMood =
    project.audioClips.find((a) => a.sourceType === 'synth')?.synthMood ?? 'none';

  const pacingLabel =
    totalDuration <= 30
      ? isKm
        ? 'រយៈពេលល្អបំផុត (15–30s)'
        : 'Sweet Spot (≤30s)'
      : totalDuration <= 60
      ? isKm
        ? 'សមស្រប Reels (30–60s)'
        : 'Standard Reel (≤60s)'
      : isKm
      ? 'វែងជាង 60s (គួរកាត់ខ្លី)'
      : 'Long Cut (>60s)';

  const pacingTone =
    totalDuration <= 30
      ? 'text-emerald-400'
      : totalDuration <= 60
      ? 'text-amber-300'
      : 'text-red-400';

  const checkRatio = project.aspectRatio === '9:16';
  const checkDuration = totalDuration > 0 && totalDuration <= 60;
  const checkCaptions = project.subtitles.length > 0;
  const checkSafeOffset = (captionConfig.yOffsetPct ?? 12) >= 20;

  return (
    <main className="flex-1 min-h-0 flex flex-col bg-[#0B0C0E] overflow-hidden">
      {/* Compact Reel System Header Bar */}
      <div className="h-12 px-5 border-b border-white/8 bg-[#101217] flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="font-display text-sm font-semibold text-zinc-100 whitespace-nowrap">
            {isKm ? 'ស្ទូឌីយោ Reels 9:16' : 'Reels Studio'}
          </h1>
          <span className="text-zinc-600" aria-hidden="true">·</span>
          <span className="text-xs font-mono-tc tabular-nums text-zinc-400 whitespace-nowrap truncate">
            {project.aspectRatio} · {project.fps} FPS · {totalDuration.toFixed(1)}s · {project.clips.length}{' '}
            {isKm ? 'ឈុត' : 'shots'}
          </span>
          {statusMsg && (
            <>
              <span className="text-zinc-600 hidden lg:inline" aria-hidden="true">·</span>
              <span className="text-xs text-amber-300 hidden lg:inline truncate">{statusMsg}</span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Format Switcher */}
          <div className="hidden md:flex items-center gap-0.5 p-0.5 rounded-md bg-[#171A22] border border-white/8">
            {(['9:16', '4:5', '1:1', '16:9'] as AspectRatioMode[]).map((ratio) => (
              <button
                key={ratio}
                type="button"
                onClick={() => onChangeAspectRatio(ratio)}
                className={`px-2.5 py-1 text-[11px] font-mono-tc rounded transition-colors whitespace-nowrap ${
                  project.aspectRatio === ratio
                    ? 'bg-amber-400 text-zinc-950 font-semibold'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {ratio}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onChangeFps(project.fps === 30 ? 24 : 30)}
            className="px-2.5 py-1.5 text-[11px] font-mono-tc bg-[#171A22] hover:bg-zinc-800 border border-white/8 text-zinc-300 rounded-md whitespace-nowrap"
          >
            {project.fps} FPS
          </button>

          <button
            type="button"
            onClick={onGoToTimeline}
            className="px-3 py-1.5 text-xs bg-[#171A22] hover:bg-zinc-800 border border-white/10 text-zinc-200 rounded-md whitespace-nowrap transition-colors"
          >
            {isKm ? 'បើក Timeline' : 'Open Timeline'}
          </button>

          <button
            type="button"
            onClick={onOpenExport}
            className="px-3.5 py-1.5 text-xs font-semibold bg-amber-400 hover:bg-amber-300 text-zinc-950 rounded-md flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isKm ? 'នាំចេញ Reel' : 'Export Reel'}</span>
          </button>
        </div>
      </div>

      {/* 3-Column Organized Reel Workspace */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[310px_minmax(0,1fr)_360px] overflow-hidden">
        {/* LEFT COLUMN: Reel Blueprints + Shot Sequence */}
        <aside className="border-r border-white/8 bg-[#0E1014] flex flex-col min-h-0 overflow-y-auto">
          {/* Pacing Summary */}
          <div className="p-4 border-b border-white/8 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-zinc-300 font-medium">
                {isKm ? 'ចង្វាក់រយៈពេល Reel' : 'Reel Pacing Target'}
              </span>
              <span className={`font-mono-tc tabular-nums text-[11px] ${pacingTone}`}>
                {totalDuration.toFixed(1)}s / 60s
              </span>
            </div>
            <div className="h-1.5 bg-[#1B1F27] rounded-full overflow-hidden">
              <div
                style={{ width: `${Math.min(100, (totalDuration / 60) * 100)}%` }}
                className={`h-full transition-all duration-200 ${
                  totalDuration <= 30
                    ? 'bg-emerald-400'
                    : totalDuration <= 60
                    ? 'bg-amber-400'
                    : 'bg-red-400'
                }`}
              />
            </div>
            <div className="text-[11px] text-zinc-500">{pacingLabel}</div>
          </div>

          {/* Blueprint Templates */}
          <div className="p-4 border-b border-white/8 space-y-2.5">
            <div className="text-xs font-semibold text-zinc-200">
              {isKm ? 'គំរូរចនាសម្ព័ន្ធ Reel' : 'Reel Blueprints'}
            </div>
            <div className="space-y-1.5">
              {REEL_BLUEPRINTS.map((bp) => (
                <button
                  key={bp.id}
                  type="button"
                  onClick={() => handleApplyBlueprint(bp)}
                  className="w-full text-left px-3 py-2 rounded-md bg-[#14171F] hover:bg-[#1C202B] border border-white/6 hover:border-amber-400/40 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-zinc-200 truncate">
                      {isKm ? bp.labelKm : bp.labelEn}
                    </span>
                    <span className="text-[10px] font-mono-tc tabular-nums text-amber-300 shrink-0">
                      {bp.targetSec}s
                    </span>
                  </div>
                  <div className="text-[11px] text-zinc-500 mt-0.5 truncate">
                    {isKm ? bp.descKm : bp.descEn}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Ordered Reel Shots */}
          <div className="p-4 space-y-2.5 flex-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-200">
                {isKm ? 'លំដាប់ឈុត Reel' : 'Shot Sequence'} ({project.clips.length})
              </span>
              <button
                type="button"
                onClick={() => {
                  const base = project.clips[0];
                  const newShot: ShotClip = {
                    id: `reel-add-${Date.now()}`,
                    title: `${isKm ? 'ឈុតថ្មី' : 'New Shot'} ${project.clips.length + 1}`,
                    slugline: 'REEL 9:16',
                    mediaType: 'image',
                    mediaUrl: '',
                    durationSec: 3.0,
                    trimStartSec: 0,
                    shotSize: base?.shotSize ?? 'MCU',
                    lens: base?.lens ?? '35mm',
                    cameraMove: base?.cameraMove ?? 'dolly_in',
                    motionIntensity: base?.motionIntensity ?? 55,
                    transitionIn: 'cut',
                    transitionDurationSec: 0.35,
                    lighting: base?.lighting ?? 'Natural key',
                    dialogue: '',
                    titleOverlay: '',
                    titlePosition: 'none',
                    visualPrompt: '',
                    grade: base?.grade ?? { lut: 'rec709', ...LUT_PRESETS.rec709.grade },
                  };
                  onAddShot(newShot);
                  setSelectedClipId(newShot.id);
                }}
                className="text-xs text-amber-300 hover:text-amber-200 flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isKm ? 'បន្ថែម' : 'Add'}</span>
              </button>
            </div>

            <div className="divide-y divide-white/6 border border-white/8 rounded-md bg-[#12151C] overflow-hidden">
              {windows.map((win, idx) => {
                const c = win.clip;
                const isSel = c.id === selectedClip?.id;
                return (
                  <div
                    key={c.id}
                    onClick={() => {
                      setSelectedClipId(c.id);
                      setCurrentTime(win.startSec + 0.05);
                    }}
                    className={`p-2.5 cursor-pointer transition-colors space-y-2 ${
                      isSel ? 'bg-amber-400/10' : 'hover:bg-white/[0.03]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0 flex items-center gap-2">
                        <span className="text-[10px] font-mono-tc tabular-nums text-zinc-500 w-4">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span
                          className={`text-xs truncate font-medium ${
                            isSel ? 'text-amber-200' : 'text-zinc-200'
                          }`}
                        >
                          {c.title}
                        </span>
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={(e) => {
                            e.stopPropagation();
                            onReorderClip(c.id, windows[idx - 1].clip.id);
                          }}
                          className="p-1 text-zinc-500 hover:text-zinc-200 disabled:opacity-25"
                          title="Move Up"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === windows.length - 1}
                          onClick={(e) => {
                            e.stopPropagation();
                            onReorderClip(c.id, windows[idx + 1].clip.id);
                          }}
                          className="p-1 text-zinc-500 hover:text-zinc-200 disabled:opacity-25"
                          title="Move Down"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDuplicateClip(c.id);
                          }}
                          className="p-1 text-zinc-500 hover:text-zinc-200"
                          title="Duplicate"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={project.clips.length <= 1}
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteClip(c.id);
                          }}
                          className="p-1 text-zinc-500 hover:text-red-400 disabled:opacity-25"
                          title="Delete"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pl-6">
                      <input
                        type="range"
                        min={1}
                        max={12}
                        step={0.5}
                        value={c.durationSec}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) =>
                          onUpdateClip(c.id, { durationSec: Number(e.target.value) })
                        }
                        className="flex-1 h-1 accent-amber-400 cursor-pointer"
                      />
                      <span className="text-[10px] font-mono-tc tabular-nums text-zinc-400 w-9 text-right">
                        {c.durationSec.toFixed(1)}s
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </aside>

        {/* CENTER STAGE: Vertical Phone Preview + Safe-Zone Overlay + Transport */}
        <section className="flex flex-col min-h-0 bg-[#07080A] relative overflow-hidden">
          {/* Top Safe-Zone Controls */}
          <div className="h-11 px-4 border-b border-white/6 bg-[#0C0E12] flex items-center justify-between gap-3 shrink-0">
            <span className="text-xs text-zinc-400 truncate">
              {activeWin ? activeWin.clip.title : project.title}
            </span>
            <div className="flex items-center gap-0.5 p-0.5 rounded-md bg-[#161922] border border-white/8 shrink-0">
              {([
                { id: 'off', label: isKm ? 'បិទ' : 'Off' },
                { id: 'instagram', label: 'IG Reels' },
                { id: 'tiktok', label: 'TikTok' },
                { id: 'youtube_shorts', label: 'Shorts' },
              ] as Array<{ id: ReelSafeZonePlatform; label: string }>).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSafeZone(p.id)}
                  className={`px-2 py-0.5 text-[11px] rounded transition-colors whitespace-nowrap ${
                    safeZone === p.id
                      ? 'bg-zinc-200 text-zinc-950 font-semibold'
                      : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Live Vertical Preview Canvas */}
          <div className="flex-1 min-h-0 flex items-center justify-center p-5 overflow-hidden">
            <div
              className={`relative bg-black rounded-xl border border-white/15 shadow-2xl overflow-hidden flex items-center justify-center max-h-full max-w-full ${
                project.aspectRatio === '9:16'
                  ? 'h-full aspect-[9/16]'
                  : project.aspectRatio === '4:5'
                  ? 'h-full aspect-[4/5]'
                  : project.aspectRatio === '1:1'
                  ? 'h-full aspect-square'
                  : 'w-full max-w-[680px] aspect-video'
              }`}
            >
              <canvas
                ref={canvasRef}
                width={previewDims.w}
                height={previewDims.h}
                onClick={() => setIsPlaying((p) => !p)}
                className="w-full h-full object-contain block cursor-pointer"
              />
              {project.aspectRatio === '9:16' && (
                <ReelSafeZoneOverlay platform={safeZone} />
              )}
            </div>
          </div>

          {/* Scrubber + Transport Bar */}
          <div className="border-t border-white/8 bg-[#101217] px-4 py-2.5 space-y-2 shrink-0">
            <input
              type="range"
              min={0}
              max={Math.max(0.1, totalDuration)}
              step={0.05}
              value={Math.min(currentTime, totalDuration)}
              onChange={(e) => setCurrentTime(Number(e.target.value))}
              className="w-full h-1 accent-amber-400 cursor-pointer"
            />
            <div className="flex items-center justify-between gap-4">
              <div className="font-mono-tc text-xs tabular-nums text-zinc-400">
                <span className="text-amber-300 font-medium">
                  {formatTimecode(currentTime, project.fps)}
                </span>{' '}
                / {formatTimecode(totalDuration, project.fps)}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    setCurrentTime(0);
                  }}
                  className="p-1.5 text-zinc-400 hover:text-zinc-100 rounded hover:bg-white/5"
                  title="Restart"
                >
                  <SkipBack className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setCurrentTime((t) => Math.max(0, t - 1 / project.fps))}
                  className="p-1.5 text-zinc-400 hover:text-zinc-100 rounded hover:bg-white/5"
                  title="Prev Frame"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsPlaying((p) => !p)}
                  className="w-9 h-9 rounded-full bg-amber-400 hover:bg-amber-300 text-zinc-950 flex items-center justify-center transition-colors"
                  title={isPlaying ? 'Pause' : 'Play'}
                >
                  {isPlaying ? (
                    <Pause className="w-4 h-4 fill-current" />
                  ) : (
                    <Play className="w-4 h-4 fill-current ml-0.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setCurrentTime((t) => Math.min(totalDuration, t + 1 / project.fps))
                  }
                  className="p-1.5 text-zinc-400 hover:text-zinc-100 rounded hover:bg-white/5"
                  title="Next Frame"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsMuted((m) => !m)}
                  className="p-1.5 text-zinc-400 hover:text-zinc-100 rounded hover:bg-white/5"
                  title={isMuted ? 'Unmute' : 'Mute'}
                >
                  {isMuted ? <VolumeX className="w-3.5 h-3.5 text-red-400" /> : <Volume2 className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={handleGrabCoverStill}
                  className="p-1.5 text-zinc-400 hover:text-zinc-100 rounded hover:bg-white/5"
                  title={isKm ? 'ទាញយករូប Cover (.png)' : 'Save Cover Frame (.png)'}
                >
                  <Camera className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* RIGHT COLUMN: Tabbed Reel Tools & AI Kit */}
        <aside className="border-l border-white/8 bg-[#0E1014] flex flex-col min-h-0 overflow-hidden">
          <div className="grid grid-cols-4 border-b border-white/8 bg-[#12151B] shrink-0">
            {([
              { id: 'ai', icon: Sparkles, labelKm: 'AI Hook', labelEn: 'AI Hook' },
              { id: 'caption', icon: Captions, labelKm: 'អក្សររត់', labelEn: 'Caption' },
              { id: 'look', icon: Palette, labelKm: 'ពណ៌/ល្បឿន', labelEn: 'Look' },
              { id: 'audio', icon: Music, labelKm: 'សំឡេង', labelEn: 'Audio' },
            ] as const).map((tab) => {
              const Icon = tab.icon;
              const active = rightTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRightTab(tab.id)}
                  className={`relative py-2.5 text-[11px] font-medium flex flex-col items-center gap-1 transition-colors ${
                    active ? 'text-amber-300' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{isKm ? tab.labelKm : tab.labelEn}</span>
                  {active && <span className="absolute bottom-0 inset-x-0 h-[2px] bg-amber-400" />}
                </button>
              );
            })}
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {/* TAB 1: AI HOOK & SCRIPT KIT */}
            {rightTab === 'ai' && (
              <>
                <div className="space-y-3">
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">
                      {isKm ? 'ប្រធានបទ ឬផលិតផល Reel' : 'Reel Topic or Product'}
                    </label>
                    <input
                      type="text"
                      value={topic}
                      onChange={(e) => setTopic(e.target.value)}
                      placeholder={
                        isKm ? 'ឧ. កាហ្វេពិសេសភ្នំពេញ / ម៉ូដសម្លៀកបំពាក់' : 'e.g. Specialty Coffee Launch'
                      }
                      className="w-full px-3 py-2 text-xs rounded-md bg-[#161922] border border-white/10 text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] text-zinc-400 mb-1">
                        {isKm ? 'ការផ្ដល់ជូន / CTA' : 'Offer / CTA'}
                      </label>
                      <input
                        type="text"
                        value={offer}
                        onChange={(e) => setOffer(e.target.value)}
                        placeholder={isKm ? 'បញ្ចុះ 20%' : 'Save 20%'}
                        className="w-full px-2.5 py-1.5 text-xs rounded-md bg-[#161922] border border-white/10 text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-400"
                      />
                    </div>
                    {onChangeAiEngine && (
                      <div>
                        <label className="block text-[11px] text-zinc-400 mb-1">
                          {isKm ? 'ម៉ាស៊ីន AI' : 'AI Engine'}
                        </label>
                        <select
                          value={preferredAiEngine}
                          onChange={(e) => onChangeAiEngine(e.target.value as AiEngineMode)}
                          className="w-full px-2 py-1.5 text-xs rounded-md bg-[#161922] border border-white/10 text-zinc-100 focus:outline-none focus:border-amber-400"
                        >
                          <option value="auto">Auto</option>
                          <option value="meta_llama">Llama 4</option>
                          <option value="gemini">Gemini</option>
                        </select>
                      </div>
                    )}
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">
                      {isKm ? 'អតិថិជនគោលដៅ' : 'Target Audience'}
                    </label>
                    <input
                      type="text"
                      value={audience}
                      onChange={(e) => setAudience(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs rounded-md bg-[#161922] border border-white/10 text-zinc-100 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">
                      {isKm ? 'រចនាបថ' : 'Creative Tone'}
                    </label>
                    <select
                      value={tone}
                      onChange={(e) => setTone(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs rounded-md bg-[#161922] border border-white/10 text-zinc-100 focus:outline-none focus:border-amber-400"
                    >
                      <option value="Vibrant, scroll-stopping, direct-response">
                        {isKm ? 'រស់រវើក & លក់ដាច់' : 'Vibrant & Direct-Response'}
                      </option>
                      <option value="Cinematic storytelling, warm emotional hook">
                        {isKm ? 'ភាពយន្ត & រំជួលចិត្ត' : 'Cinematic Storytelling'}
                      </option>
                      <option value="Minimalist luxury editorial tone">
                        {isKm ? 'ប្រណិត & ទំនើប' : 'Minimal Luxury'}
                      </option>
                    </select>
                  </div>

                  {aiError && (
                    <div className="p-2.5 rounded-md bg-red-950/50 border border-red-500/30 text-xs text-red-200">
                      {aiError}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleGenerateReelKit()}
                    disabled={!topic.trim() || aiLoading}
                    className="w-full py-2.5 px-4 rounded-md bg-amber-400 hover:bg-amber-300 disabled:opacity-45 text-zinc-950 text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                  >
                    {aiLoading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {isKm ? 'បង្កើតស្គ្រីប & ឈុត Reels' : 'Generate Reel Hook & Script'}
                    </span>
                  </button>
                </div>

                {aiKit && (
                  <div className="pt-4 border-t border-white/8 space-y-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-zinc-100 truncate">
                        {aiKit.campaignName}
                      </span>
                      <button
                        type="button"
                        onClick={handleLoadAiShotsToReel}
                        className="px-2.5 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-[11px] font-medium whitespace-nowrap"
                      >
                        {isKm ? 'បញ្ជូនទៅ Reel' : 'Load Shots'}
                      </button>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] text-amber-300 font-medium">
                        <span>{isKm ? 'Hook 0–3 វិនាទីដំបូង' : '0–3s Opening Hook'}</span>
                        <button
                          type="button"
                          onClick={() => handleCopy('hook', aiKit.reelsHook3s)}
                          className="text-zinc-400 hover:text-zinc-100"
                        >
                          {copiedKey === 'hook' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                        </button>
                      </div>
                      <p className="text-xs text-zinc-200 leading-relaxed">{aiKit.reelsHook3s}</p>
                    </div>

                    <div className="pt-3 border-t border-white/6 space-y-1">
                      <div className="flex items-center justify-between text-[11px] text-zinc-300 font-medium">
                        <span>{isKm ? 'អត្ថបទផុស FB / IG Reels' : 'Primary Caption Copy'}</span>
                        <button
                          type="button"
                          onClick={() => handleCopy('caption', aiKit.metaPrimaryText)}
                          className="text-zinc-400 hover:text-zinc-100"
                        >
                          {copiedKey === 'caption' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                        </button>
                      </div>
                      <p className="text-xs text-zinc-400 whitespace-pre-wrap leading-relaxed max-h-40 overflow-y-auto">
                        {aiKit.metaPrimaryText}
                      </p>
                    </div>

                    {Array.isArray(aiKit.abTestHooks) && aiKit.abTestHooks.length > 0 && (
                      <div className="pt-3 border-t border-white/6 space-y-1.5">
                        <div className="text-[11px] text-zinc-300 font-medium">
                          {isKm ? 'A/B Test Hooks' : 'A/B Test Hooks'}
                        </div>
                        <ul className="space-y-1.5">
                          {aiKit.abTestHooks.map((hk, i) => (
                            <li
                              key={i}
                              className="text-[11px] text-zinc-400 leading-snug flex gap-2"
                            >
                              <span className="font-mono-tc text-amber-300 shrink-0">0{i + 1}.</span>
                              <span>{hk}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}

            {/* TAB 2: CAPTIONS & SAFE ZONE */}
            {rightTab === 'caption' && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-zinc-200">
                      {isKm ? 'ម៉ូតអក្សររត់ (10 Presets)' : 'Caption Styles'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onChangeCaptionConfig({ ...captionConfig, yOffsetPct: 24 });
                        flashStatus(
                          isKm ? 'បានលើកអក្សរផុតប៊ូតុង Reels (24%)' : 'Moved captions to Reels safe zone (24%)'
                        );
                      }}
                      className="text-[11px] text-emerald-400 hover:text-emerald-300"
                    >
                      {isKm ? 'ដាក់ផុតប៊ូតុង Reels' : 'Auto Safe Pos'}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {CAPTION_EFFECT_PRESETS.map((p) => {
                      const active = (project.captionStyle ?? 'cinema_box') === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => onChangeCaptionStyle(p.id)}
                          className={`text-left px-2.5 py-2 rounded-md border transition-colors ${
                            active
                              ? 'bg-amber-400/15 border-amber-400 text-amber-200'
                              : 'bg-[#14171F] border-white/6 text-zinc-300 hover:border-white/20'
                          }`}
                        >
                          <div className="text-[11px] font-medium truncate">
                            {isKm ? p.nameKm : p.nameEn}
                          </div>
                          <div className="text-[10px] text-zinc-500 truncate">
                            {isKm ? p.tagKm : p.tagEn}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-3 border-t border-white/8 space-y-3">
                  <div>
                    <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
                      <span>{isKm ? 'ទំហំអក្សរ' : 'Font Scale'}</span>
                      <span className="font-mono-tc tabular-nums text-zinc-200">
                        {(captionConfig.sizeScale ?? 1).toFixed(2)}x
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.7}
                      max={1.5}
                      step={0.05}
                      value={captionConfig.sizeScale ?? 1}
                      onChange={(e) =>
                        onChangeCaptionConfig({
                          ...captionConfig,
                          sizeScale: Number(e.target.value),
                        })
                      }
                      className="w-full h-1 accent-amber-400"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
                      <span>{isKm ? 'កម្ពស់ពីបាតអេក្រង់' : 'Bottom Safe Offset'}</span>
                      <span
                        className={`font-mono-tc tabular-nums ${
                          checkSafeOffset ? 'text-emerald-400' : 'text-amber-300'
                        }`}
                      >
                        {Math.round(captionConfig.yOffsetPct ?? 12)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={4}
                      max={48}
                      step={1}
                      value={captionConfig.yOffsetPct ?? 12}
                      onChange={(e) =>
                        onChangeCaptionConfig({
                          ...captionConfig,
                          yOffsetPct: Number(e.target.value),
                        })
                      }
                      className="w-full h-1 accent-amber-400"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-zinc-400">
                      {isKm ? 'ពណ៌រំលេច' : 'Accent Color'}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {CAPTION_ACCENT_SWATCHES.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() =>
                            onChangeCaptionConfig({ ...captionConfig, accentColor: hex })
                          }
                          style={{ backgroundColor: hex }}
                          className={`w-5 h-5 rounded-full border ${
                            captionConfig.accentColor === hex
                              ? 'border-white ring-2 ring-amber-400/60 scale-110'
                              : 'border-white/20'
                          }`}
                          aria-label={hex}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                {/* Quick Subtitle Edit & Add */}
                <div className="pt-3 border-t border-white/8 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-zinc-200">
                      {isKm ? 'អត្ថបទអក្សររត់' : 'Quick Subtitles'}
                    </span>
                    <button
                      type="button"
                      onClick={onSyncSubtitlesFromShots}
                      className="text-[11px] text-amber-300 hover:text-amber-200"
                    >
                      {isKm ? 'ទាញពីឈុតទាំងអស់' : 'Sync from shots'}
                    </button>
                  </div>

                  {activeSubtitle && (
                    <textarea
                      rows={2}
                      value={activeSubtitle.text}
                      onChange={(e) =>
                        onUpdateSubtitle(activeSubtitle.id, { text: e.target.value })
                      }
                      className="w-full px-2.5 py-1.5 text-xs rounded-md bg-[#161922] border border-white/10 text-zinc-100 focus:outline-none focus:border-amber-400"
                    />
                  )}

                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={newSubText}
                      onChange={(e) => setNewSubText(e.target.value)}
                      placeholder={isKm ? 'បន្ថែមអក្សររត់ត្រង់ Playhead...' : 'Add cue at playhead...'}
                      className="flex-1 px-2.5 py-1.5 text-xs rounded-md bg-[#161922] border border-white/10 text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-400"
                    />
                    <button
                      type="button"
                      disabled={!newSubText.trim()}
                      onClick={() => {
                        onAddSubtitle({
                          id: `sub-reel-${Date.now()}`,
                          startTimeSec: Number(currentTime.toFixed(1)),
                          endTimeSec: Number(Math.min(totalDuration, currentTime + 3.0).toFixed(1)),
                          text: newSubText.trim(),
                        });
                        setNewSubText('');
                      }}
                      className="px-3 py-1.5 rounded-md bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-zinc-950 text-xs font-semibold"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: LOOK, LUT, SPEED & COVER */}
            {rightTab === 'look' && (
              <div className="space-y-4">
                <button
                  type="button"
                  disabled={autoEditionLoading}
                  onClick={onAutoEdition}
                  className="w-full py-2.5 px-4 rounded-md bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/40 text-amber-200 text-xs font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-45"
                >
                  {autoEditionLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Wand2 className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {isKm ? 'AI Auto Edit ពណ៌ & ចង្វាក់' : '1-Click AI Auto Edit'}
                  </span>
                </button>

                <div className="space-y-2">
                  <div className="text-xs font-semibold text-zinc-200">
                    {isKm ? 'ពណ៌ភាពយន្ត (Apply to Reel)' : 'Color Look (All Shots)'}
                  </div>
                  <FilterPresetGrid
                    activeLut={selectedClip?.grade.lut ?? 'rec709'}
                    intensity={selectedClip?.grade.filterIntensity ?? 100}
                    activeGrade={selectedClip?.grade}
                    previewUrl={selectedClip?.mediaUrl}
                    previewType={selectedClip?.mediaType}
                    allowSaveCustom
                    language={language}
                    onSelectFilter={(nextGrade) => {
                      onApplyGradeToAll(nextGrade);
                      const p = LUT_PRESETS[nextGrade.lut];
                      flashStatus(
                        isKm ? `បានដាក់ពណ៌ ${p.nameKm}` : `Applied ${p.name}`
                      );
                    }}
                    onReset={() => {
                      onApplyGradeToAll(blendLutGrade('rec709', 100));
                      flashStatus(isKm ? 'បានស្ដារពណ៌ដើម' : 'Reset to Rec.709');
                    }}
                  />
                </div>

                <div className="pt-3 border-t border-white/8 space-y-2">
                  <div className="text-xs font-semibold text-zinc-200">
                    {isKm ? 'ល្បឿនរួមរបស់ Reel' : 'Global Reel Speed'}
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[0.75, 1, 1.25, 1.5].map((rate) => (
                      <button
                        key={rate}
                        type="button"
                        onClick={() => handleApplyGlobalSpeed(rate)}
                        className="py-1.5 text-xs font-mono-tc bg-[#14171F] hover:bg-amber-400 hover:text-zinc-950 border border-white/8 text-zinc-300 rounded-md transition-colors"
                      >
                        {rate}x
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-white/8 space-y-2">
                  <div className="text-xs font-semibold text-zinc-200">
                    {isKm ? 'បែបផែនប្ដូរឈុត' : 'Transitions'}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {([
                      { id: 'cut', label: isKm ? 'កាត់ត្រង់ (Cut)' : 'Hard Cut' },
                      { id: 'crossfade', label: 'Crossfade' },
                      { id: 'wipe_left', label: 'Wipe Left' },
                      { id: 'slide_left', label: 'Slide Left' },
                    ] as Array<{ id: TransitionType; label: string }>).map((tr) => (
                      <button
                        key={tr.id}
                        type="button"
                        onClick={() => handleApplyGlobalTransition(tr.id)}
                        className="py-1.5 px-2.5 text-xs bg-[#14171F] hover:border-amber-400/50 border border-white/8 text-zinc-300 rounded-md transition-colors"
                      >
                        {tr.label}
                      </button>
                    ))}
                  </div>
                </div>

                {selectedClip && (
                  <div className="pt-3 border-t border-white/8 space-y-2">
                    <div className="text-xs font-semibold text-zinc-200">
                      {isKm ? 'ចំណងជើងលើឈុតជ្រើស' : 'Selected Shot Title'}
                    </div>
                    <input
                      type="text"
                      value={selectedClip.titleOverlay}
                      onChange={(e) =>
                        onUpdateClip(selectedClip.id, {
                          titleOverlay: e.target.value,
                          titlePosition: e.target.value.trim() ? 'center' : 'none',
                        })
                      }
                      placeholder={isKm ? 'វាយចំណងជើង Hook...' : 'Hook overlay headline...'}
                      className="w-full px-3 py-1.5 text-xs rounded-md bg-[#161922] border border-white/10 text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                )}
              </div>
            )}

            {/* TAB 4: AUDIO, SFX & EXPORT CHECKLIST */}
            {rightTab === 'audio' && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-zinc-200">
                    {isKm ? 'ភ្លេងបរិយាកាស (A2 Score)' : 'Ambient Score Mood'}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {SCORE_MOODS.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => onSetAmbientScore(m.id, m.id === 'none' ? 0 : 0.55)}
                        className={`px-2.5 py-2 text-xs rounded-md border transition-colors text-left ${
                          activeScoreMood === m.id
                            ? 'bg-indigo-500/20 border-indigo-400 text-indigo-200'
                            : 'bg-[#14171F] border-white/6 text-zinc-300 hover:border-white/20'
                        }`}
                      >
                        {isKm ? m.km : m.en}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Mini Waveform Preview of Active Audio Tracks */}
                {project.audioClips.length > 0 && (
                  <div className="pt-3 border-t border-white/8 space-y-2">
                    <div className="text-xs font-semibold text-zinc-200">
                      {isKm ? 'រលកសំឡេងក្នុង Reel' : 'Audio Waveforms'}
                    </div>
                    <div className="space-y-1.5">
                      {project.audioClips.slice(0, 4).map((ac) => (
                        <div
                          key={ac.id}
                          className="rounded-md border border-white/8 bg-[#12151C] p-2 space-y-1"
                        >
                          <div className="flex items-center justify-between text-[10px]">
                            <span className="text-zinc-200 truncate">{ac.title}</span>
                            <span className="font-mono-tc tabular-nums text-zinc-500 shrink-0 ml-2">
                              {ac.track} · {ac.durationSec.toFixed(1)}s
                            </span>
                          </div>
                          <div className="h-6 rounded overflow-hidden bg-[#0B0C0E]">
                            <AudioWaveformCanvas
                              audioUrl={ac.sourceType !== 'synth' ? ac.audioUrl : undefined}
                              synthMood={ac.synthMood}
                              isSynth={ac.sourceType === 'synth'}
                              durationSec={ac.durationSec}
                              volume={ac.volume}
                              fadeInSec={ac.fadeInSec}
                              fadeOutSec={ac.fadeOutSec}
                              variant={ac.track === 'A1' ? 'voice' : 'score'}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Quick SFX Drop */}
                <div className="pt-3 border-t border-white/8 space-y-2">
                  <div className="text-xs font-semibold text-zinc-200">
                    {isKm ? 'ដាក់ Sound FX ត្រង់ Playhead' : 'Drop Sound FX'}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {SOUND_FX_LIBRARY.slice(0, 6).map((fx) => (
                      <button
                        key={fx.id}
                        type="button"
                        disabled={Boolean(sfxBusyId)}
                        onClick={() => void handleDropSfx(fx)}
                        className="px-2.5 py-2 text-left rounded-md bg-[#14171F] hover:border-emerald-400/50 border border-white/6 text-[11px] text-zinc-300 transition-colors disabled:opacity-50"
                      >
                        <div className="truncate font-medium">
                          {sfxBusyId === fx.id ? '...' : isKm ? fx.nameKm : fx.nameEn}
                        </div>
                        <div className="text-[10px] font-mono-tc text-zinc-500">
                          {fx.durationSec.toFixed(1)}s
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Reel Readiness Checklist */}
                <div className="pt-3 border-t border-white/8 space-y-2">
                  <div className="text-xs font-semibold text-zinc-200">
                    {isKm ? 'បញ្ជីត្រួតពិនិត្យមុននាំចេញ' : 'Reel Delivery Checklist'}
                  </div>
                  <div className="space-y-1.5 text-xs">
                    {[
                      {
                        ok: checkRatio,
                        label: isKm ? 'សមាមាត្រ 9:16 បញ្ឈរ' : 'Vertical 9:16 format',
                      },
                      {
                        ok: checkDuration,
                        label: isKm ? 'រយៈពេលសមស្រប (≤ 60s)' : 'Duration within 60s',
                      },
                      {
                        ok: checkCaptions,
                        label: isKm ? 'មានអក្សររត់ (Captions)' : 'Captions added',
                      },
                      {
                        ok: checkSafeOffset,
                        label: isKm ? 'អក្សរផុតតំបន់ប៊ូតុង (≥ 20%)' : 'Captions clear UI zone (≥20%)',
                      },
                    ].map((row, idx) => (
                      <div key={idx} className="flex items-center justify-between text-[11px]">
                        <span className="text-zinc-300">{row.label}</span>
                        <span className={row.ok ? 'text-emerald-400' : 'text-amber-300'}>
                          {row.ok ? (isKm ? 'រួចរាល់' : 'Ready') : isKm ? 'ពិនិត្យ' : 'Check'}
                        </span>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={onOpenExport}
                    className="w-full mt-2 py-2.5 px-4 rounded-md bg-amber-400 hover:bg-amber-300 text-zinc-950 text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                  >
                    <Film className="w-3.5 h-3.5" />
                    <span>{isKm ? 'បើកផ្ទាំងនាំចេញ Reel 1080p' : 'Export 1080p Reel'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>
    </main>
  );
};
