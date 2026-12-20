import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AiEngineMode,
  AmbientScoreMood,
  AspectRatioMode,
  AudioTrackClip,
  AudioVolumeClipboard,
  BrandOverlayConfig,
  CameraMotion,
  CaptionStyle,
  CaptionStyleConfig,
  ClipKeyframe,
  ColorGrade,
  DirectorMessage,
  FilmProject,
  FlowCreditState,
  Language,
  LutPresetId,
  MasterDeliveryProfile,
  ProjectSnapshot,
  RingToolId,
  ShotClip,
  SubtitleCue,
  TransitionType,
  WorkspaceTab,
} from './types/cinema';
import { DEFAULT_PROJECT, LUT_PRESETS } from './data/starterProject';
import { CAPTION_EFFECT_PRESETS } from './data/captionPresets';
import { buildClipTimeline } from './utils/canvasRenderer';
import { clampKeyframesToDuration } from './utils/keyframes';
import { generateSfxWavBlob, SOUND_FX_LIBRARY, SoundFxPreset } from './utils/sfxGenerator';
import { saveBlobToMediaStore } from './utils/mediaStore';
import { playheadBus } from './utils/playheadBus';
import { TopBar } from './components/TopBar';
import { MediaBinPanel } from './components/MediaBinPanel';
import { CinemaMonitor } from './components/CinemaMonitor';
import { InspectorPanel } from './components/InspectorPanel';
import { TimelinePanel } from './components/TimelinePanel';
import { ScreenplayView } from './components/ScreenplayView';
import { StoryboardView } from './components/StoryboardView';
import { MarketingStudioView } from './components/MarketingStudioView';
import { DirectorAgentView } from './components/DirectorAgentView';
import { ModelsCreditsView } from './components/ModelsCreditsView';
import { ExportModal } from './components/ExportModal';
import { ProjectManagerModal } from './components/ProjectManagerModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { RingToolsMenu } from './components/RingToolsMenu';
import { ReelStudioView } from './components/ReelStudioView';
import { KeyboardShortcutsModal } from './components/KeyboardShortcutsModal';

const PROJECT_STORAGE_KEY = 'kinoflow_studio_project_v1';
const LIBRARY_STORAGE_KEY = 'kinoflow_studio_library_v1';
const CREDITS_STORAGE_KEY = 'kinoflow_studio_credits_v1';

function getTodayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

function sanitizeProject(proj: FilmProject): FilmProject {
  const legacyPattern = /\bxyz\b|xyz_logo|image_5f864fa5|012\s*985\s*587|រោងចក្រ\s*xyz|ក្រុមហ៊ុន\s*xyz/i;
  const demoMediaPattern = /\/src\/assets\/images\/scene_|\/assets\/aistudio\/image_(2f2e61b2|3083c916)/i;
  let next: FilmProject = proj;

  // Completely wipe legacy built-in demo project from browser cache
  if (next.id === 'kinoflow-demo-01') {
    return DEFAULT_PROJECT;
  }

  const logoUrl = next.brandOverlay?.logoUrl ?? '';
  if (logoUrl && (legacyPattern.test(logoUrl) || demoMediaPattern.test(logoUrl))) {
    next = { ...next, brandOverlay: undefined };
  }

  const metaText = `${next.title ?? ''} ${next.director ?? ''} ${next.notes ?? ''}`;
  if (legacyPattern.test(metaText)) {
    next = {
      ...next,
      title: legacyPattern.test(next.title ?? '') ? DEFAULT_PROJECT.title : next.title,
      director: legacyPattern.test(next.director ?? '') ? DEFAULT_PROJECT.director : next.director,
      notes: legacyPattern.test(next.notes ?? '') ? '' : next.notes,
    };
  }

  if (Array.isArray(next.subtitles) && next.subtitles.some((s) => legacyPattern.test(s.text ?? ''))) {
    next = {
      ...next,
      subtitles: next.subtitles.filter((s) => !legacyPattern.test(s.text ?? '')),
    };
  }

  if (Array.isArray(next.clips)) {
    const cleanedClips = next.clips
      .filter((c) => !demoMediaPattern.test(c.mediaUrl ?? ''))
      .map((c) => {
        if (!legacyPattern.test(`${c.title ?? ''} ${c.dialogue ?? ''} ${c.titleOverlay ?? ''} ${c.visualPrompt ?? ''}`)) {
          return c;
        }
        return {
          ...c,
          title: legacyPattern.test(c.title ?? '') ? 'Scene' : c.title,
          dialogue: legacyPattern.test(c.dialogue ?? '') ? '' : c.dialogue,
          titleOverlay: legacyPattern.test(c.titleOverlay ?? '') ? '' : c.titleOverlay,
          visualPrompt: legacyPattern.test(c.visualPrompt ?? '') ? '' : c.visualPrompt,
        };
      });
    if (cleanedClips.length !== next.clips.length || cleanedClips.some((c, i) => c !== next.clips[i])) {
      next = { ...next, clips: cleanedClips };
    }
  }

  return next;
}

function loadInitialProject(): FilmProject {
  try {
    const raw = localStorage.getItem(PROJECT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as FilmProject;
      if (parsed && Array.isArray(parsed.clips)) {
        return sanitizeProject(parsed);
      }
    }
  } catch {
    // Fallback to default
  }
  return DEFAULT_PROJECT;
}

function loadInitialCredits(): FlowCreditState {
  const today = getTodayStr();
  try {
    const raw = localStorage.getItem(CREDITS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as FlowCreditState;
      if (parsed.lastResetDate === today) {
        return parsed;
      }
    }
  } catch {
    // Fallback to fresh daily quota
  }
  return {
    dailyCreditsRemaining: 50,
    dailyCreditsMax: 50,
    agentMessagesToday: 0,
    agentDailyLimit: 50,
    selectedImageModel: 'nano_banana_2',
    selectedVideoModel: 'veo_omni_fast',
    selectedEditPlan: 'capcut_free',
    preferredAiEngine: 'auto',
    lastResetDate: today,
  };
}

function loadInitialLibrary(): FilmProject[] {
  try {
    const rawLib = localStorage.getItem(LIBRARY_STORAGE_KEY);
    if (rawLib) {
      const parsed = JSON.parse(rawLib) as FilmProject[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map(sanitizeProject);
      }
    }
  } catch {
    // Ignore
  }
  return [loadInitialProject()];
}

export default function App() {
  const [language, setLanguage] = useState<Language>('km');
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('timeline');
  const [projects, setProjects] = useState<FilmProject[]>(loadInitialLibrary);
  const [project, setProject] = useState<FilmProject>(() => loadInitialLibrary()[0] ?? DEFAULT_PROJECT);
  const [past, setPast] = useState<FilmProject[]>([]);
  const [future, setFuture] = useState<FilmProject[]>([]);
  const [credits, setCredits] = useState<FlowCreditState>(loadInitialCredits);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(
    () => (loadInitialLibrary()[0] ?? DEFAULT_PROJECT).clips[0]?.id ?? null
  );
  const [selectedAudioId, setSelectedAudioId] = useState<string | null>(null);
  const [selectedSubtitleId, setSelectedSubtitleId] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [muteA1, setMuteA1] = useState(false);
  const [muteA2, setMuteA2] = useState(false);
  const [hideTitles, setHideTitles] = useState(false);
  const [hideSubs, setHideSubs] = useState(false);
  const [showGuides, setShowGuides] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [projectManagerOpen, setProjectManagerOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [directorMessages, setDirectorMessages] = useState<DirectorMessage[]>([]);
  const [volumeClipboard, setVolumeClipboard] = useState<AudioVolumeClipboard | null>(null);
  const [autoEditionLoading, setAutoEditionLoading] = useState(false);
  const [autoEditionStatus, setAutoEditionStatus] = useState<string | null>(null);
  const [ringToolsOpen, setRingToolsOpen] = useState(false);
  const [activeFocusTool, setActiveFocusTool] = useState<RingToolId | null>(null);
  const [replaceRequestTick, setReplaceRequestTick] = useState(0);

  const [masterToast, setMasterToast] = useState<string | null>(null);
  const lastHistoryPushRef = useRef(0);

  const showMasterToast = useCallback((msg: string) => {
    setMasterToast(msg);
  }, []);

  useEffect(() => {
    if (!masterToast) return;
    const t = window.setTimeout(() => setMasterToast(null), 2600);
    return () => window.clearTimeout(t);
  }, [masterToast]);

  const commitProjectChange = useCallback(
    (updater: (prev: FilmProject) => FilmProject, coalesceMs: number = 0) => {
      setProject((prev) => {
        const next = updater(prev);
        if (next === prev) return prev;
        const stampedNext: FilmProject = {
          ...next,
          updatedAt: new Date().toISOString(),
        };
        const now = Date.now();
        if (coalesceMs === 0 || now - lastHistoryPushRef.current > coalesceMs) {
          setPast((p) => [...p.slice(-24), prev]);
          setFuture([]);
          lastHistoryPushRef.current = now;
        }
        return stampedNext;
      });
    },
    []
  );

  const handleUndo = useCallback(() => {
    setPast((p) => {
      if (p.length === 0) return p;
      const previous = p[p.length - 1];
      setProject((curr) => {
        setFuture((f) => [curr, ...f.slice(0, 24)]);
        return previous;
      });
      return p.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setFuture((f) => {
      if (f.length === 0) return f;
      const next = f[0];
      setProject((curr) => {
        setPast((p) => [...p.slice(-24), curr]);
        return next;
      });
      return f.slice(1);
    });
  }, []);

  useEffect(() => {
    setProjects((prevLib) => {
      const exists = prevLib.some((p) => p.id === project.id);
      return exists
        ? prevLib.map((p) => (p.id === project.id ? project : p))
        : [project, ...prevLib];
    });

    const timer = window.setTimeout(() => {
      try {
        setProjects((latestLib) => {
          localStorage.setItem(LIBRARY_STORAGE_KEY, JSON.stringify(latestLib));
          return latestLib;
        });
        localStorage.setItem(PROJECT_STORAGE_KEY, JSON.stringify(project));
      } catch {
        // Ignore quota errors on large blob URLs
      }
    }, 450);

    return () => window.clearTimeout(timer);
  }, [project]);

  useEffect(() => {
    try {
      localStorage.setItem(CREDITS_STORAGE_KEY, JSON.stringify(credits));
    } catch {
      // Ignore storage errors
    }
  }, [credits]);

  useEffect(() => {
    let cancelled = false;
    void fetch('/api/health')
      .then((r) => r.json())
      .then((data: { hasKey?: boolean; hasMetaAiKey?: boolean }) => {
        if (!cancelled && data.hasKey && !data.hasMetaAiKey) {
          setCredits((prev) =>
            prev.preferredAiEngine === 'meta_llama'
              ? { ...prev, preferredAiEngine: 'auto' }
              : prev
          );
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const { windows, totalDuration } = useMemo(
    () => buildClipTimeline(project.clips),
    [project.clips]
  );

  const selectedWindow = useMemo(
    () => windows.find((w) => w.clip.id === selectedClipId) ?? windows[0] ?? null,
    [windows, selectedClipId]
  );

  const selectedAudioClip = useMemo(
    () => project.audioClips.find((a) => a.id === selectedAudioId) ?? null,
    [project.audioClips, selectedAudioId]
  );

  const handleUpdateClip = useCallback(
    (id: string, patch: Partial<ShotClip>) => {
      commitProjectChange(
        (prev) => ({
          ...prev,
          clips: prev.clips.map((c) => (c.id === id ? { ...c, ...patch } : c)),
        }),
        450
      );
    },
    [commitProjectChange]
  );

  const handleResizeClip = useCallback(
    (id: string, durationSec: number) => {
      commitProjectChange(
        (prev) => ({
          ...prev,
          clips: prev.clips.map((c) =>
            c.id === id
              ? {
                  ...c,
                  durationSec,
                  keyframes: clampKeyframesToDuration(c.keyframes, durationSec),
                }
              : c
          ),
        }),
        600
      );
    },
    [commitProjectChange]
  );

  const handleTrimClipStart = useCallback(
    (id: string, trimStartSec: number, durationSec: number) => {
      commitProjectChange(
        (prev) => ({
          ...prev,
          clips: prev.clips.map((c) =>
            c.id === id
              ? {
                  ...c,
                  trimStartSec,
                  durationSec,
                  keyframes: clampKeyframesToDuration(c.keyframes, durationSec),
                }
              : c
          ),
        }),
        600
      );
    },
    [commitProjectChange]
  );

  const handleApplyGradeToAll = useCallback(
    (grade: ColorGrade) => {
      commitProjectChange((prev) => ({
        ...prev,
        clips: prev.clips.map((c) => ({ ...c, grade: { ...grade } })),
      }));
    },
    [commitProjectChange]
  );

  const handleAddShot = useCallback(
    (shot: ShotClip) => {
      commitProjectChange((prev) => ({
        ...prev,
        clips: [...prev.clips, shot],
      }));
      setSelectedClipId(shot.id);
    },
    [commitProjectChange]
  );

  const handleDuplicateClip = useCallback(
    (id: string) => {
      commitProjectChange((prev) => {
        const idx = prev.clips.findIndex((c) => c.id === id);
        if (idx < 0) return prev;
        const orig = prev.clips[idx];
        const copy: ShotClip = {
          ...orig,
          id: `clip-${Date.now()}`,
          title: `${orig.title} (Copy)`,
        };
        const next = [...prev.clips];
        next.splice(idx + 1, 0, copy);
        return { ...prev, clips: next };
      });
    },
    [commitProjectChange]
  );

  const handleDeleteClip = useCallback(
    (id: string) => {
      commitProjectChange((prev) => {
        if (prev.clips.length <= 1) return prev;
        const filtered = prev.clips.filter((c) => c.id !== id);
        if (selectedClipId === id) {
          setSelectedClipId(filtered[0]?.id ?? null);
        }
        return { ...prev, clips: filtered };
      });
    },
    [selectedClipId, commitProjectChange]
  );

  const handleMoveClip = useCallback(
    (id: string, dir: -1 | 1) => {
      commitProjectChange((prev) => {
        const idx = prev.clips.findIndex((c) => c.id === id);
        const target = idx + dir;
        if (idx < 0 || target < 0 || target >= prev.clips.length) return prev;
        const next = [...prev.clips];
        const [moved] = next.splice(idx, 1);
        next.splice(target, 0, moved);
        return { ...prev, clips: next };
      });
    },
    [commitProjectChange]
  );

  const handleReorderClip = useCallback(
    (fromId: string, toId: string) => {
      if (fromId === toId) return;
      commitProjectChange((prev) => {
        const fromIdx = prev.clips.findIndex((c) => c.id === fromId);
        const toIdx = prev.clips.findIndex((c) => c.id === toId);
        if (fromIdx < 0 || toIdx < 0) return prev;
        const next = [...prev.clips];
        const [moved] = next.splice(fromIdx, 1);
        next.splice(toIdx, 0, moved);
        return { ...prev, clips: next };
      });
    },
    [commitProjectChange]
  );

  const handleSplitAtPlayhead = useCallback(() => {
    const activeT = isPlaying ? playheadBus.get() : currentTime;
    const win = windows.find((w) => activeT > w.startSec + 0.5 && activeT < w.endSec - 0.5);
    if (!win) return;
    const firstDur = Number((activeT - win.startSec).toFixed(1));
    const secondDur = Number((win.endSec - activeT).toFixed(1));
    const rate = win.clip.playbackRate ?? 1;

    commitProjectChange((prev) => {
      const idx = prev.clips.findIndex((c) => c.id === win.clip.id);
      if (idx < 0) return prev;
      const existingKfs = win.clip.keyframes ?? [];
      const kfsA = existingKfs.filter((kf) => kf.timeSec <= firstDur);
      const kfsB = existingKfs
        .filter((kf) => kf.timeSec > firstDur)
        .map((kf) => ({
          ...kf,
          id: `${kf.id}-b`,
          timeSec: Number((kf.timeSec - firstDur).toFixed(2)),
        }));
      const partA: ShotClip = {
        ...win.clip,
        durationSec: firstDur,
        fadeOutSec: 0,
        keyframes: kfsA,
      };
      const partB: ShotClip = {
        ...win.clip,
        id: `clip-${Date.now()}`,
        title: `${win.clip.title} (B)`,
        trimStartSec: Number((win.clip.trimStartSec + firstDur * rate).toFixed(2)),
        durationSec: secondDur,
        transitionIn: 'cut',
        fadeInSec: 0,
        keyframes: kfsB,
      };
      const next = [...prev.clips];
      next.splice(idx, 1, partA, partB);
      setSelectedClipId(partB.id);
      return { ...prev, clips: next };
    });
  }, [windows, isPlaying, currentTime, commitProjectChange]);

  const handleAddAudioClip = useCallback(
    (audio: AudioTrackClip) => {
      commitProjectChange((prev) => ({
        ...prev,
        audioClips: [...prev.audioClips, audio],
      }));
    },
    [commitProjectChange]
  );

  const handleUpdateAudioClip = useCallback(
    (id: string, patch: Partial<AudioTrackClip>) => {
      commitProjectChange(
        (prev) => ({
          ...prev,
          audioClips: prev.audioClips.map((a) => (a.id === id ? { ...a, ...patch } : a)),
        }),
        450
      );
    },
    [commitProjectChange]
  );

  const handleMoveAudioClip = useCallback(
    (id: string, startTimeSec: number) => {
      commitProjectChange(
        (prev) => ({
          ...prev,
          audioClips: prev.audioClips.map((a) => (a.id === id ? { ...a, startTimeSec } : a)),
        }),
        600
      );
    },
    [commitProjectChange]
  );

  const handleResizeAudioClip = useCallback(
    (id: string, durationSec: number) => {
      commitProjectChange(
        (prev) => ({
          ...prev,
          audioClips: prev.audioClips.map((a) => (a.id === id ? { ...a, durationSec } : a)),
        }),
        600
      );
    },
    [commitProjectChange]
  );

  const handleSplitAudioAtPlayhead = useCallback(
    (id: string) => {
      const activeT = isPlaying ? playheadBus.get() : currentTime;
      commitProjectChange((prev) => {
        const idx = prev.audioClips.findIndex((a) => a.id === id);
        if (idx < 0) return prev;
        const orig = prev.audioClips[idx];
        const endT = orig.startTimeSec + orig.durationSec;
        if (activeT <= orig.startTimeSec + 0.4 || activeT >= endT - 0.4) return prev;
        const firstDur = Number((activeT - orig.startTimeSec).toFixed(1));
        const secondDur = Number((endT - activeT).toFixed(1));
        const partA: AudioTrackClip = { ...orig, durationSec: firstDur, fadeOutSec: 0 };
        const partB: AudioTrackClip = {
          ...orig,
          id: `aud-${Date.now()}`,
          title: `${orig.title} (B)`,
          startTimeSec: Number(activeT.toFixed(1)),
          durationSec: secondDur,
          fadeInSec: 0,
        };
        const next = [...prev.audioClips];
        next.splice(idx, 1, partA, partB);
        setSelectedAudioId(partB.id);
        return { ...prev, audioClips: next };
      });
    },
    [isPlaying, currentTime, commitProjectChange]
  );

  const handleDuplicateAudioClip = useCallback(
    (id: string) => {
      commitProjectChange((prev) => {
        const orig = prev.audioClips.find((a) => a.id === id);
        if (!orig) return prev;
        const copy: AudioTrackClip = {
          ...orig,
          id: `aud-${Date.now()}`,
          title: `${orig.title} (Copy)`,
          startTimeSec: Number((orig.startTimeSec + orig.durationSec + 0.3).toFixed(1)),
        };
        setSelectedAudioId(copy.id);
        return { ...prev, audioClips: [...prev.audioClips, copy] };
      });
    },
    [commitProjectChange]
  );

  const handleDeleteAudioClip = useCallback(
    (id: string) => {
      if (selectedAudioId === id) setSelectedAudioId(null);
      commitProjectChange((prev) => ({
        ...prev,
        audioClips: prev.audioClips.filter((a) => a.id !== id),
      }));
    },
    [selectedAudioId, commitProjectChange]
  );

  const handleAddMarkerAtPlayhead = useCallback(() => {
    const activeT = isPlaying ? playheadBus.get() : currentTime;
    const snappedTime = Number(activeT.toFixed(1));
    commitProjectChange((prev) => {
      const existing = prev.markers ?? [];
      return {
        ...prev,
        markers: [
          ...existing,
          {
            id: `mk-${Date.now()}`,
            timeSec: snappedTime,
            label: `M${existing.length + 1}`,
          },
        ],
      };
    });
  }, [isPlaying, currentTime, commitProjectChange]);

  const handleDeleteMarker = useCallback(
    (id: string) => {
      commitProjectChange((prev) => ({
        ...prev,
        markers: (prev.markers ?? []).filter((m) => m.id !== id),
      }));
    },
    [commitProjectChange]
  );

  const handleSetAmbientScore = useCallback(
    (mood: AmbientScoreMood, volume: number) => {
      commitProjectChange((prev) => {
        const withoutOldSynth = prev.audioClips.filter((a) => a.sourceType !== 'synth');
        if (mood === 'none') {
          return { ...prev, audioClips: withoutOldSynth };
        }
        return {
          ...prev,
          audioClips: [
            ...withoutOldSynth,
            {
              id: 'audio-score-active',
              track: 'A2',
              title: `Score · ${mood.replace('_', ' ')}`,
              sourceType: 'synth',
              synthMood: mood,
              startTimeSec: 0,
              durationSec: Math.max(10, totalDuration || 30),
              volume,
            },
          ],
        };
      }, 400);
    },
    [totalDuration, commitProjectChange]
  );

  const handleAddSubtitle = useCallback(
    (cue: SubtitleCue) => {
      commitProjectChange((prev) => ({
        ...prev,
        subtitles: [...prev.subtitles, cue],
      }));
    },
    [commitProjectChange]
  );

  const handleAddSubtitlesBatch = useCallback(
    (cues: SubtitleCue[]) => {
      if (cues.length === 0) return;
      commitProjectChange((prev) => ({
        ...prev,
        subtitles: [...prev.subtitles, ...cues],
      }));
    },
    [commitProjectChange]
  );

  const handleReplaceSubtitles = useCallback(
    (cues: SubtitleCue[]) => {
      commitProjectChange((prev) => ({
        ...prev,
        subtitles: cues,
      }));
    },
    [commitProjectChange]
  );

  const handleUpdateSubtitle = useCallback(
    (id: string, patch: Partial<SubtitleCue>) => {
      commitProjectChange(
        (prev) => ({
          ...prev,
          subtitles: prev.subtitles.map((s) => (s.id === id ? { ...s, ...patch } : s)),
        }),
        450
      );
    },
    [commitProjectChange]
  );

  const handleMoveSubtitle = useCallback(
    (id: string, startTimeSec: number) => {
      commitProjectChange(
        (prev) => ({
          ...prev,
          subtitles: prev.subtitles.map((s) => {
            if (s.id !== id) return s;
            const dur = Math.max(0.5, s.endTimeSec - s.startTimeSec);
            const cleanStart = Math.max(0, Number(startTimeSec.toFixed(1)));
            return {
              ...s,
              startTimeSec: cleanStart,
              endTimeSec: Number((cleanStart + dur).toFixed(1)),
            };
          }),
        }),
        600
      );
    },
    [commitProjectChange]
  );

  const handleResizeSubtitle = useCallback(
    (id: string, endTimeSec: number) => {
      commitProjectChange(
        (prev) => ({
          ...prev,
          subtitles: prev.subtitles.map((s) =>
            s.id === id
              ? { ...s, endTimeSec: Math.max(Number((s.startTimeSec + 0.5).toFixed(1)), Number(endTimeSec.toFixed(1))) }
              : s
          ),
        }),
        600
      );
    },
    [commitProjectChange]
  );

  const handleDeleteSubtitle = useCallback(
    (id: string) => {
      if (selectedSubtitleId === id) setSelectedSubtitleId(null);
      commitProjectChange((prev) => ({
        ...prev,
        subtitles: prev.subtitles.filter((s) => s.id !== id),
      }));
    },
    [selectedSubtitleId, commitProjectChange]
  );

  const handleSyncSubtitlesFromShots = useCallback(() => {
    commitProjectChange((prev) => {
      let cursor = 0;
      const synced: SubtitleCue[] = [];
      prev.clips.forEach((c) => {
        if (c.dialogue.trim()) {
          synced.push({
            id: `sub-sync-${c.id}`,
            startTimeSec: Number((cursor + 0.3).toFixed(1)),
            endTimeSec: Number((cursor + Math.max(1.2, c.durationSec - 0.3)).toFixed(1)),
            text: c.dialogue.trim(),
          });
        }
        cursor += c.durationSec;
      });
      return { ...prev, subtitles: synced };
    });
  }, [commitProjectChange]);

  const handleResetProject = useCallback(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    commitProjectChange(() => ({
      ...DEFAULT_PROJECT,
      clips: [],
      audioClips: [],
      subtitles: [],
      markers: [],
    }));
    setSelectedClipId(null);
    setSelectedAudioId(null);
    setSelectedSubtitleId(null);
  }, [commitProjectChange]);

  const handleApplyBreakdown = useCallback(
    (
      title: string,
      newClips: ShotClip[],
      newSubs: SubtitleCue[],
      characterBible?: string,
      newAudioClips?: AudioTrackClip[]
    ) => {
      setIsPlaying(false);
      setCurrentTime(0);
      commitProjectChange((prev) => ({
        ...prev,
        title,
        characterBible: characterBible ?? prev.characterBible,
        clips: newClips,
        subtitles: newSubs,
        audioClips: newAudioClips ?? prev.audioClips,
      }));
      setSelectedClipId(newClips[0]?.id ?? null);
      setActiveTab('timeline');
    },
    [commitProjectChange]
  );

  const handleAppendBreakdown = useCallback(
    (
      title: string,
      newClips: ShotClip[],
      newSubs: SubtitleCue[],
      characterBible?: string,
      newAudioClips?: AudioTrackClip[]
    ) => {
      if (newClips.length === 0) return;
      setIsPlaying(false);
      let appendOffsetSec = 0;
      commitProjectChange((prev) => {
        const existingTotal = prev.clips.reduce((acc, c) => acc + c.durationSec, 0);
        appendOffsetSec = Number(existingTotal.toFixed(1));
        const shiftedSubs = newSubs.map((s) => ({
          ...s,
          startTimeSec: Number((s.startTimeSec + appendOffsetSec).toFixed(1)),
          endTimeSec: Number((s.endTimeSec + appendOffsetSec).toFixed(1)),
        }));
        const shiftedAudio = (newAudioClips ?? []).map((a) => ({
          ...a,
          startTimeSec: Number((a.startTimeSec + appendOffsetSec).toFixed(1)),
        }));
        return {
          ...prev,
          title: prev.title === DEFAULT_PROJECT.title ? title : prev.title,
          characterBible: characterBible ?? prev.characterBible,
          clips: [...prev.clips, ...newClips],
          subtitles: [...prev.subtitles, ...shiftedSubs],
          audioClips: [...prev.audioClips, ...shiftedAudio],
        };
      });
      setCurrentTime(appendOffsetSec);
      setSelectedClipId(newClips[0]?.id ?? null);
      setActiveTab('timeline');
    },
    [commitProjectChange]
  );

  const handleApplyCutPolish = useCallback(
    (analysis: {
      recommendedLut: LutPresetId;
      adjustments: Array<{
        clipId: string;
        recommendedDurationSec: number;
        recommendedTransition: TransitionType;
      }>;
    }) => {
      const lutKey: LutPresetId = LUT_PRESETS[analysis.recommendedLut]
        ? analysis.recommendedLut
        : 'angkor_amber';
      const baseGrade = LUT_PRESETS[lutKey].grade;
      const validTransitions: TransitionType[] = ['cut', 'crossfade', 'dip_black', 'wipe_left', 'slide_left'];

      commitProjectChange((prev) => ({
        ...prev,
        clips: prev.clips.map((c) => {
          const adj = analysis.adjustments?.find((a) => a.clipId === c.id);
          return {
            ...c,
            durationSec: adj
              ? Math.min(12, Math.max(2, Number(adj.recommendedDurationSec) || c.durationSec))
              : c.durationSec,
            transitionIn:
              adj && validTransitions.includes(adj.recommendedTransition)
                ? adj.recommendedTransition
                : c.transitionIn,
            grade: { lut: lutKey, ...baseGrade },
          };
        }),
      }));
    },
    [commitProjectChange]
  );

  const handleApplyVolumeToAllAudio = useCallback(
    (vol: AudioVolumeClipboard) => {
      commitProjectChange((prev) => ({
        ...prev,
        clips: prev.clips.map((c) =>
          c.mediaType === 'video'
            ? {
                ...c,
                videoVolume: vol.volume,
                videoMuted: vol.muted ?? false,
              }
            : c
        ),
        audioClips: prev.audioClips.map((ac) => ({
          ...ac,
          volume: vol.volume,
          ...(typeof vol.fadeInSec === 'number' ? { fadeInSec: vol.fadeInSec } : {}),
          ...(typeof vol.fadeOutSec === 'number' ? { fadeOutSec: vol.fadeOutSec } : {}),
        })),
      }));
    },
    [commitProjectChange]
  );

  const handleAutoEdition = useCallback(async () => {
    if (autoEditionLoading || project.clips.length === 0) return;
    setAutoEditionLoading(true);
    setAutoEditionStatus(null);
    setIsPlaying(false);
    try {
      const res = await fetch('/api/director/auto-edition', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clips: project.clips.map((c) => ({
            id: c.id,
            title: c.title,
            durationSec: c.durationSec,
            shotSize: c.shotSize,
            cameraMove: c.cameraMove,
            dialogue: c.dialogue,
            mediaType: c.mediaType,
          })),
          aspectRatio: project.aspectRatio,
          language,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        summary?: string;
        recommendedLut?: string;
        recommendedCaptionStyle?: string;
        recommendedScoreMood?: string;
        clips?: Array<{
          clipId: string;
          durationSec?: number;
          cameraMove?: string;
          motionIntensity?: number;
          transitionIn?: string;
          playbackRate?: number;
          retouchSmooth?: number;
          retouchBrighten?: number;
          zoomStart?: number;
          zoomEnd?: number;
          sfxId?: string;
        }>;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Auto Edition request failed.');
      }

      const validLuts = Object.keys(LUT_PRESETS) as LutPresetId[];
      const nextLut: LutPresetId = validLuts.includes(data.recommendedLut as LutPresetId)
        ? (data.recommendedLut as LutPresetId)
        : 'angkor_amber';
      const baseGrade = LUT_PRESETS[nextLut].grade;

      const validCaptions = CAPTION_EFFECT_PRESETS.map((p) => p.id);
      const nextCaption: CaptionStyle | undefined = validCaptions.includes(
        data.recommendedCaptionStyle as CaptionStyle
      )
        ? (data.recommendedCaptionStyle as CaptionStyle)
        : undefined;

      const validMoods: AmbientScoreMood[] = [
        'none',
        'ancient_drone',
        'noir_rain',
        'tension_pulse',
        'horizon_strings',
      ];
      const nextMood: AmbientScoreMood | undefined = validMoods.includes(
        data.recommendedScoreMood as AmbientScoreMood
      )
        ? (data.recommendedScoreMood as AmbientScoreMood)
        : undefined;

      const validMoves: CameraMotion[] = [
        'dolly_in',
        'dolly_out',
        'pan_left',
        'pan_right',
        'handheld',
        'static',
      ];
      const validTransitions: TransitionType[] = [
        'cut',
        'crossfade',
        'dip_black',
        'wipe_left',
        'slide_left',
      ];

      const aiClips = Array.isArray(data.clips) ? data.clips : [];

      const updatedClips: ShotClip[] = project.clips.map((c) => {
        const adj = aiClips.find((a) => a.clipId === c.id);
        const maxDur =
          c.mediaType === 'video' && c.sourceDurationSec
            ? Math.max(2, c.sourceDurationSec / Math.max(0.5, Number(adj?.playbackRate) || 1))
            : 15;
        const nextDur = adj?.durationSec
          ? Number(Math.min(maxDur, Math.max(1.8, adj.durationSec)).toFixed(1))
          : c.durationSec;

        const nextRate = adj?.playbackRate
          ? Number(Math.min(4, Math.max(0.5, adj.playbackRate)).toFixed(2))
          : c.playbackRate ?? 1;

        const zStart =
          typeof adj?.zoomStart === 'number'
            ? Math.min(1.4, Math.max(0.85, Number(adj.zoomStart.toFixed(2))))
            : null;
        const zEnd =
          typeof adj?.zoomEnd === 'number'
            ? Math.min(1.5, Math.max(0.85, Number(adj.zoomEnd.toFixed(2))))
            : null;

        let nextKeyframes: ClipKeyframe[] | undefined = c.keyframes;
        if (zStart !== null && zEnd !== null && Math.abs(zEnd - zStart) >= 0.03) {
          nextKeyframes = [
            {
              id: `kf-auto-a-${c.id}-${Date.now()}`,
              timeSec: 0,
              scale: zStart,
              opacity: 1,
              easing: 'ease_in_out',
            },
            {
              id: `kf-auto-b-${c.id}-${Date.now()}`,
              timeSec: nextDur,
              scale: zEnd,
              opacity: 1,
              easing: 'ease_out',
            },
          ];
        } else if (c.keyframes) {
          nextKeyframes = clampKeyframesToDuration(c.keyframes, nextDur);
        }

        return {
          ...c,
          durationSec: nextDur,
          playbackRate: nextRate,
          cameraMove:
            adj?.cameraMove && validMoves.includes(adj.cameraMove as CameraMotion)
              ? (adj.cameraMove as CameraMotion)
              : c.cameraMove,
          motionIntensity:
            typeof adj?.motionIntensity === 'number'
              ? Math.min(100, Math.max(0, Math.round(adj.motionIntensity)))
              : c.motionIntensity,
          transitionIn:
            adj?.transitionIn && validTransitions.includes(adj.transitionIn as TransitionType)
              ? (adj.transitionIn as TransitionType)
              : c.transitionIn,
          retouch: {
            smooth:
              typeof adj?.retouchSmooth === 'number'
                ? Math.min(80, Math.max(0, Math.round(adj.retouchSmooth)))
                : c.retouch?.smooth ?? 18,
            brighten:
              typeof adj?.retouchBrighten === 'number'
                ? Math.min(60, Math.max(0, Math.round(adj.retouchBrighten)))
                : c.retouch?.brighten ?? 12,
            clarity: c.retouch?.clarity ?? 15,
            warmth: c.retouch?.warmth ?? 0,
          },
          keyframes: nextKeyframes,
          grade: {
            ...c.grade,
            lut: nextLut,
            ...baseGrade,
          },
        };
      });

      // Synthesize subtle transition SFX clips at AI-selected cut boundaries
      const validSfxIds = new Set(SOUND_FX_LIBRARY.map((s) => s.id));
      const newSfxAudio: AudioTrackClip[] = [];
      let timelineCursor = 0;
      for (let i = 0; i < updatedClips.length; i++) {
        const clipItem = updatedClips[i];
        const adj = aiClips.find((a) => a.clipId === clipItem.id);
        const sfxId = adj?.sfxId;
        if (i > 0 && sfxId && validSfxIds.has(sfxId as SoundFxPreset['id'])) {
          try {
            const { wavBlob, durationSec: sfxDur } = await generateSfxWavBlob(
              sfxId as SoundFxPreset['id']
            );
            const sfxIdKey = `sfx-auto-${clipItem.id}-${Date.now()}`;
            const storedUrl = await saveBlobToMediaStore(wavBlob, sfxIdKey);
            const presetMeta = SOUND_FX_LIBRARY.find((s) => s.id === sfxId);
            newSfxAudio.push({
              id: sfxIdKey,
              track: 'A2',
              title: `SFX · ${presetMeta?.nameEn ?? sfxId}`,
              sourceType: 'upload',
              audioUrl: storedUrl,
              startTimeSec: Math.max(0, Number((timelineCursor - 0.15).toFixed(2))),
              durationSec: Number(sfxDur.toFixed(2)),
              volume: 0.45,
              fadeInSec: 0.05,
              fadeOutSec: 0.15,
            });
          } catch {
            // Skip failed SFX synthesis safely
          }
        }
        timelineCursor += clipItem.durationSec;
      }

      const nextTotalDur = Math.max(10, timelineCursor);

      commitProjectChange((prev) => {
        const baseAudio = prev.audioClips.filter((a) => !a.id.startsWith('sfx-auto-'));
        let nextAudio = [...baseAudio, ...newSfxAudio];
        if (nextMood) {
          const withoutSynth = nextAudio.filter((a) => a.sourceType !== 'synth');
          if (nextMood === 'none') {
            nextAudio = withoutSynth;
          } else {
            nextAudio = [
              ...withoutSynth,
              {
                id: 'audio-score-active',
                track: 'A2',
                title: `Score · ${nextMood.replace('_', ' ')}`,
                sourceType: 'synth',
                synthMood: nextMood,
                startTimeSec: 0,
                durationSec: nextTotalDur,
                volume: 0.35,
              },
            ];
          }
        }
        return {
          ...prev,
          captionStyle: nextCaption ?? prev.captionStyle,
          clips: updatedClips,
          audioClips: nextAudio,
        };
      });

      setAutoEditionStatus(
        data.summary ||
          (language === 'km'
            ? 'បានកាត់ត AI រួចរាល់ (ពណ៌ ចង្វាក់ Keyframe & SFX)'
            : 'Auto Edition complete (pacing, grade, keyframes & SFX)')
      );
    } catch (err) {
      setAutoEditionStatus(err instanceof Error ? err.message : 'Auto Edition failed.');
    } finally {
      setAutoEditionLoading(false);
    }
  }, [autoEditionLoading, project.clips, project.aspectRatio, language, commitProjectChange]);

  const handleCreateMasterProject = useCallback(
    (
      title: string,
      director: string,
      aspectRatio: AspectRatioMode = '2.39:1',
      fps: 24 | 30 = 24,
      masterProfile: MasterDeliveryProfile = 'cinema_master'
    ) => {
      const nowIso = new Date().toISOString();
      const fresh: FilmProject = {
        ...DEFAULT_PROJECT,
        id: `proj-${Date.now()}`,
        title: title.trim() || (language === 'km' ? 'គម្រោង Master ថ្មី' : 'New Master Film'),
        director: director.trim() || 'Director Cut',
        aspectRatio,
        fps,
        masterProfile,
        updatedAt: nowIso,
        notes: '',
        snapshots: [],
        clips: [],
        audioClips: [],
        subtitles: [],
        markers: [],
      };
      setIsPlaying(false);
      setCurrentTime(0);
      setPast([]);
      setFuture([]);
      setProjects((prev) => [fresh, ...prev]);
      setProject(fresh);
      setSelectedClipId(null);
      setSelectedAudioId(null);
      setSelectedSubtitleId(null);
      setActiveTab('timeline');
      showMasterToast(
        language === 'km'
          ? `បានបង្កើតគម្រោង Master៖ ${fresh.title}`
          : `Created Master project: ${fresh.title}`
      );
    },
    [language, showMasterToast]
  );

  const handleDuplicateProject = useCallback(
    (id: string) => {
      const source = projects.find((p) => p.id === id) ?? project;
      const nowMs = Date.now();
      const cloned: FilmProject = {
        ...JSON.parse(JSON.stringify(source)),
        id: `proj-${nowMs}`,
        title: `${source.title} · Master Copy`,
        updatedAt: new Date().toISOString(),
        snapshots: [],
      };
      setIsPlaying(false);
      setCurrentTime(0);
      setPast([]);
      setFuture([]);
      setProjects((prev) => [cloned, ...prev]);
      setProject(cloned);
      setSelectedClipId(cloned.clips[0]?.id ?? null);
      setSelectedAudioId(null);
      setSelectedSubtitleId(null);
      setActiveTab('timeline');
      showMasterToast(
        language === 'km'
          ? `បានចម្លងគម្រោង៖ ${cloned.title}`
          : `Cloned Master cut: ${cloned.title}`
      );
    },
    [projects, project, language, showMasterToast]
  );

  const handleSaveMasterSnapshot = useCallback(
    (label?: string) => {
      setProject((prev) => {
        const { snapshots: existingSnapshots = [], ...projectWithoutSnapshots } = prev;
        const nextIndex = existingSnapshots.length + 1;
        const { totalDuration: dur } = buildClipTimeline(prev.clips);
        const snap: ProjectSnapshot = {
          id: `snap-${Date.now()}`,
          label:
            label?.trim() ||
            (language === 'km' ? `កំណែ Master #${nextIndex}` : `Master Cut #${nextIndex}`),
          createdAt: new Date().toISOString(),
          clipsCount: prev.clips.length,
          durationSec: dur,
          projectData: JSON.stringify(projectWithoutSnapshots),
        };
        return {
          ...prev,
          updatedAt: new Date().toISOString(),
          snapshots: [snap, ...existingSnapshots].slice(0, 8),
        };
      });
      showMasterToast(
        language === 'km'
          ? 'បានរក្សាទុក Snapshot គម្រោង Master រួចរាល់'
          : 'Saved Master Snapshot checkpoint'
      );
    },
    [language, showMasterToast]
  );

  const handleRestoreMasterSnapshot = useCallback(
    (snapshotId: string) => {
      const target = project.snapshots?.find((s) => s.id === snapshotId);
      if (!target) return;
      try {
        const parsed = sanitizeProject(JSON.parse(target.projectData) as FilmProject);
        if (!parsed || !Array.isArray(parsed.clips)) return;
        setIsPlaying(false);
        setCurrentTime(0);
        commitProjectChange((prev) => ({
          ...parsed,
          id: prev.id,
          snapshots: prev.snapshots ?? [],
        }));
        setSelectedClipId(parsed.clips[0]?.id ?? null);
        setSelectedAudioId(null);
        setSelectedSubtitleId(null);
        showMasterToast(
          language === 'km'
            ? `បានស្ដារ Snapshot៖ ${target.label}`
            : `Restored checkpoint: ${target.label}`
        );
      } catch {
        // Ignore malformed snapshot payload
      }
    },
    [project.snapshots, commitProjectChange, language, showMasterToast]
  );

  const handleDeleteMasterSnapshot = useCallback((snapshotId: string) => {
    setProject((prev) => ({
      ...prev,
      snapshots: (prev.snapshots ?? []).filter((s) => s.id !== snapshotId),
    }));
  }, []);

  const handleDownloadMasterJson = useCallback(() => {
    const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.id}-master.json`;
    a.click();
    URL.revokeObjectURL(url);
    showMasterToast(
      language === 'km'
        ? 'បានទាញយកឯកសារបម្រុង JSON រួចរាល់'
        : 'Downloaded Master JSON archive'
    );
  }, [project, language, showMasterToast]);

  const handleSelectRingTool = useCallback(
    (toolId: RingToolId) => {
      switch (toolId) {
        case 'project_hub':
          setIsPlaying(false);
          setProjectManagerOpen(true);
          break;
        case 'new_master':
          handleCreateMasterProject(
            language === 'km' ? 'គម្រោង Master ថ្មី' : 'New Master Film',
            'Director Cut',
            '2.39:1',
            24,
            'cinema_master'
          );
          break;
        case 'duplicate_project':
          handleDuplicateProject(project.id);
          break;
        case 'save_snapshot':
          handleSaveMasterSnapshot();
          break;
        case 'export_master':
          setIsPlaying(false);
          setExportOpen(true);
          break;
        case 'export_json':
          handleDownloadMasterJson();
          break;
        case 'toggle_guides':
          setShowGuides((g) => !g);
          setActiveTab('timeline');
          break;
        case 'models_credits':
          setIsPlaying(false);
          setActiveTab('models');
          break;
        case 'auto_edition':
          setActiveTab('timeline');
          void handleAutoEdition();
          break;
        case 'split':
          setActiveTab('timeline');
          if (selectedAudioId) {
            handleSplitAudioAtPlayhead(selectedAudioId);
          } else {
            handleSplitAtPlayhead();
          }
          break;
        case 'mirror':
          if (selectedWindow?.clip) {
            handleUpdateClip(selectedWindow.clip.id, {
              flipH: !selectedWindow.clip.flipH,
            });
          }
          break;
        case 'replace':
          setSelectedAudioId(null);
          setActiveTab('timeline');
          setActiveFocusTool('transform');
          setReplaceRequestTick((n) => n + 1);
          break;
        case 'delete':
          if (selectedAudioId) {
            handleDeleteAudioClip(selectedAudioId);
          } else if (selectedClipId && project.clips.length > 1) {
            handleDeleteClip(selectedClipId);
          }
          break;
        case 'paste_volume':
          if (volumeClipboard) {
            if (selectedAudioId) {
              handleUpdateAudioClip(selectedAudioId, {
                volume: volumeClipboard.volume,
                fadeInSec: volumeClipboard.fadeInSec,
                fadeOutSec: volumeClipboard.fadeOutSec,
              });
            } else if (selectedWindow?.clip) {
              handleUpdateClip(selectedWindow.clip.id, {
                videoVolume: volumeClipboard.volume,
                videoMuted: Boolean(volumeClipboard.muted),
                fadeInSec: volumeClipboard.fadeInSec ?? selectedWindow.clip.fadeInSec,
                fadeOutSec: volumeClipboard.fadeOutSec ?? selectedWindow.clip.fadeOutSec,
              });
            }
          }
          break;
        case 'voice_enhance': {
          setActiveTab('timeline');
          if (!selectedAudioId) {
            const audioCandidate =
              project.audioClips.find((a) => Boolean(a.audioUrl)) ?? project.audioClips[0];
            if (audioCandidate) {
              setSelectedAudioId(audioCandidate.id);
            }
          }
          break;
        }
        case 'screenplay':
          setIsPlaying(false);
          setActiveTab('screenplay');
          break;
        case 'storyboard':
          setIsPlaying(false);
          setActiveTab('storyboard');
          break;
        case 'marketing':
          setIsPlaying(false);
          setActiveTab('marketing');
          break;
        case 'director_ai':
          setIsPlaying(false);
          setActiveTab('agent');
          break;
        default:
          setSelectedAudioId(null);
          setActiveFocusTool(toolId);
          setActiveTab('timeline');
          break;
      }
    },
    [
      handleCreateMasterProject,
      handleDuplicateProject,
      handleSaveMasterSnapshot,
      handleDownloadMasterJson,
      language,
      project.id,
      handleAutoEdition,
      selectedAudioId,
      handleSplitAudioAtPlayhead,
      handleSplitAtPlayhead,
      selectedWindow,
      handleUpdateClip,
      selectedClipId,
      project.clips.length,
      project.audioClips,
      handleDeleteAudioClip,
      handleDeleteClip,
      volumeClipboard,
      handleUpdateAudioClip,
    ]
  );

  // Global NLE Keyboard Shortcuts (when not typing in inputs)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
        return;
      }

      if (e.key === '?' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
        return;
      }

      if (exportOpen || projectManagerOpen || shortcutsOpen) return;

      if (e.key.toLowerCase() === 'r' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setRingToolsOpen((v) => !v);
        return;
      }
      if (e.key.toLowerCase() === 'e' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setIsPlaying(false);
        setExportOpen(true);
        return;
      }
      if (e.key.toLowerCase() === 'p' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setIsPlaying(false);
        setProjectManagerOpen(true);
        return;
      }
      if (e.key.toLowerCase() === 'g' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setShowGuides((g) => !g);
        return;
      }

      if (activeTab !== 'timeline' || ringToolsOpen) return;

      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsPlaying(false);
        setPlaybackSpeed(1);
      } else if (e.key.toLowerCase() === 'l') {
        e.preventDefault();
        if (!isPlaying) {
          setPlaybackSpeed(1);
          setIsPlaying(true);
        } else {
          setPlaybackSpeed((s) => (s === 1 ? 1.5 : s === 1.5 ? 2 : 1));
        }
      } else if (e.key.toLowerCase() === 'j') {
        e.preventDefault();
        setIsPlaying(false);
        setCurrentTime((t) => Math.max(0, t - 2));
      } else if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        handleAddMarkerAtPlayhead();
      } else if (e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSplitAtPlayhead();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setCurrentTime((t) => Math.max(0, t - 1 / project.fps));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setCurrentTime((t) => Math.min(totalDuration, t + 1 / project.fps));
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        if (selectedAudioId) {
          handleDeleteAudioClip(selectedAudioId);
        } else if (selectedSubtitleId) {
          handleDeleteSubtitle(selectedSubtitleId);
        } else if (selectedClipId) {
          handleDeleteClip(selectedClipId);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeTab,
    exportOpen,
    projectManagerOpen,
    shortcutsOpen,
    ringToolsOpen,
    isPlaying,
    project.fps,
    project.clips.length,
    totalDuration,
    selectedAudioId,
    selectedSubtitleId,
    selectedClipId,
    handleSplitAtPlayhead,
    handleAddMarkerAtPlayhead,
    handleDeleteAudioClip,
    handleDeleteSubtitle,
    handleDeleteClip,
    handleUndo,
    handleRedo,
  ]);

  return (
    <div className="h-screen w-screen overflow-hidden bg-[#0B0C0E] text-zinc-100 flex flex-col">
      <TopBar
        activeTab={activeTab}
        onSelectTab={(tab) => {
          if (tab !== 'timeline') setIsPlaying(false);
          setActiveTab(tab);
        }}
        onOpenExport={() => {
          setIsPlaying(false);
          setExportOpen(true);
        }}
        onOpenProjects={() => {
          setIsPlaying(false);
          setProjectManagerOpen(true);
        }}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        canUndo={past.length > 0}
        canRedo={future.length > 0}
        onUndo={handleUndo}
        onRedo={handleRedo}
        language={language}
        projectTitle={project.title}
      />

      {activeTab === 'timeline' && (
        <main className="flex-1 min-h-0 flex flex-col">
          <div className="flex-1 min-h-0 flex overflow-hidden">
            <MediaBinPanel
              language={language}
              currentTime={currentTime}
              totalDuration={totalDuration}
              onAddShot={handleAddShot}
              onAddAudioClip={handleAddAudioClip}
              onSetAmbientScore={handleSetAmbientScore}
              onAddSubtitle={handleAddSubtitle}
              onAddSubtitlesBatch={handleAddSubtitlesBatch}
            />

            <CinemaMonitor
              projectTitle={project.title}
              clips={project.clips}
              audioClips={project.audioClips}
              subtitles={project.subtitles}
              aspectRatio={project.aspectRatio}
              captionStyle={project.captionStyle ?? 'cinema_box'}
              captionConfig={project.captionConfig}
              fps={project.fps}
              currentTime={currentTime}
              isPlaying={isPlaying}
              playbackSpeed={playbackSpeed}
              isMuted={isMuted}
              muteA1={muteA1}
              muteA2={muteA2}
              hideTitles={hideTitles}
              hideSubs={hideSubs}
              showGuides={showGuides}
              brandOverlay={project.brandOverlay}
              filmGrain={project.filmGrain}
              language={language}
              onTimeUpdate={setCurrentTime}
              onTogglePlay={() => setIsPlaying((p) => !p)}
              onChangePlaybackSpeed={setPlaybackSpeed}
              onChangeFps={(nextFps) =>
                commitProjectChange((prev) => ({ ...prev, fps: nextFps }))
              }
              onToggleMute={() => setIsMuted((m) => !m)}
              onToggleGuides={() => setShowGuides((g) => !g)}
              onToggleBrandOverlay={() =>
                commitProjectChange((prev) => ({
                  ...prev,
                  brandOverlay: prev.brandOverlay
                    ? { ...prev.brandOverlay, enabled: !prev.brandOverlay.enabled }
                    : undefined,
                }))
              }
              onChangeFilmGrain={(nextGrain) =>
                commitProjectChange((prev) => ({ ...prev, filmGrain: nextGrain }))
              }
              onChangeClipGrade={(clipId, nextGrade) =>
                handleUpdateClip(clipId, { grade: nextGrade })
              }
              onApplyGradeToAll={handleApplyGradeToAll}
              onChangeAspectRatio={(ratio: AspectRatioMode) =>
                commitProjectChange((prev) => ({ ...prev, aspectRatio: ratio }))
              }
              onChangeLanguage={setLanguage}
              onOpenProjectManager={() => {
                setIsPlaying(false);
                setProjectManagerOpen(true);
              }}
              onOpenRingTools={() => setRingToolsOpen(true)}
            />

            <InspectorPanel
              clip={selectedWindow?.clip ?? null}
              totalClipsCount={project.clips.length}
              selectedAudioClip={selectedAudioClip}
              selectedSubtitleId={selectedSubtitleId}
              clipStartTime={selectedWindow?.startSec ?? 0}
              currentTime={currentTime}
              subtitles={project.subtitles}
              captionStyle={project.captionStyle ?? 'cinema_box'}
              captionConfig={project.captionConfig}
              language={language}
              autoEditionLoading={autoEditionLoading}
              autoEditionStatus={autoEditionStatus}
              volumeClipboard={volumeClipboard}
              activeFocusTool={activeFocusTool}
              replaceRequestTick={replaceRequestTick}
              onOpenRingTools={() => setRingToolsOpen(true)}
              onClearFocusTool={() => setActiveFocusTool(null)}
              onAutoEdition={() => void handleAutoEdition()}
              onUpdateClip={handleUpdateClip}
              onDeleteClip={handleDeleteClip}
              onUpdateAudioClip={handleUpdateAudioClip}
              onSplitAudioAtPlayhead={handleSplitAudioAtPlayhead}
              onDuplicateAudioClip={handleDuplicateAudioClip}
              onDeleteAudioClip={handleDeleteAudioClip}
              onClearAudioSelection={() => setSelectedAudioId(null)}
              onCopyVolume={setVolumeClipboard}
              onApplyVolumeToAllAudio={handleApplyVolumeToAllAudio}
              onApplyGradeToAll={handleApplyGradeToAll}
              onAddAudioClip={handleAddAudioClip}
              onAddSubtitle={handleAddSubtitle}
              onAddSubtitlesBatch={handleAddSubtitlesBatch}
              onReplaceSubtitles={handleReplaceSubtitles}
              onUpdateSubtitle={handleUpdateSubtitle}
              onDeleteSubtitle={handleDeleteSubtitle}
              onSelectSubtitle={setSelectedSubtitleId}
              onSyncSubtitlesFromShots={handleSyncSubtitlesFromShots}
              onChangeCaptionStyle={(style: CaptionStyle) =>
                commitProjectChange((prev) => ({ ...prev, captionStyle: style }))
              }
              onChangeCaptionConfig={(cfg: CaptionStyleConfig) =>
                commitProjectChange((prev) => ({ ...prev, captionConfig: cfg }))
              }
              onSeek={(t) => setCurrentTime(t)}
            />
          </div>

          <TimelinePanel
            clips={project.clips}
            audioClips={project.audioClips}
            subtitles={project.subtitles}
            markers={project.markers ?? []}
            selectedClipId={selectedWindow?.clip.id ?? null}
            selectedAudioId={selectedAudioId}
            selectedSubtitleId={selectedSubtitleId}
            currentTime={currentTime}
            language={language}
            canUndo={past.length > 0}
            canRedo={future.length > 0}
            muteA1={muteA1}
            muteA2={muteA2}
            hideTitles={hideTitles}
            hideSubs={hideSubs}
            onToggleMuteA1={() => setMuteA1((v) => !v)}
            onToggleMuteA2={() => setMuteA2((v) => !v)}
            onToggleHideTitles={() => setHideTitles((v) => !v)}
            onToggleHideSubs={() => setHideSubs((v) => !v)}
            onSelectClip={(id) => {
              setSelectedSubtitleId(null);
              setSelectedClipId(id);
            }}
            onSelectAudio={(id) => {
              if (id) setSelectedSubtitleId(null);
              setSelectedAudioId(id);
            }}
            onSelectSubtitle={(id) => {
              setSelectedAudioId(null);
              setSelectedSubtitleId(id);
            }}
            onSeek={(t) => setCurrentTime(t)}
            onSplitAtPlayhead={handleSplitAtPlayhead}
            onDuplicateClip={handleDuplicateClip}
            onDeleteClip={handleDeleteClip}
            onMoveClip={handleMoveClip}
            onReorderClip={handleReorderClip}
            onResizeClip={handleResizeClip}
            onTrimClipStart={handleTrimClipStart}
            onMoveAudioClip={handleMoveAudioClip}
            onResizeAudioClip={handleResizeAudioClip}
            onUpdateAudioClip={handleUpdateAudioClip}
            onDeleteAudioClip={handleDeleteAudioClip}
            onMoveSubtitle={handleMoveSubtitle}
            onResizeSubtitle={handleResizeSubtitle}
            onAddMarkerAtPlayhead={handleAddMarkerAtPlayhead}
            onDeleteMarker={handleDeleteMarker}
            onUpdateClip={handleUpdateClip}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onResetProject={handleResetProject}
            autoEditionLoading={autoEditionLoading}
            onAutoEdition={() => void handleAutoEdition()}
            onOpenRingTools={() => setRingToolsOpen(true)}
          />
        </main>
      )}

      {activeTab === 'reels' && (
        <ReelStudioView
          project={project}
          language={language}
          preferredAiEngine={credits.preferredAiEngine ?? 'auto'}
          autoEditionLoading={autoEditionLoading}
          onChangeAiEngine={(engine: AiEngineMode) =>
            setCredits((prev) => ({ ...prev, preferredAiEngine: engine }))
          }
          onChangeAspectRatio={(ratio: AspectRatioMode) =>
            commitProjectChange((prev) => ({ ...prev, aspectRatio: ratio }))
          }
          onChangeFps={(nextFps) =>
            commitProjectChange((prev) => ({ ...prev, fps: nextFps }))
          }
          onUpdateProjectMeta={(patch) =>
            commitProjectChange((prev) => ({ ...prev, ...patch }))
          }
          onUpdateClip={handleUpdateClip}
          onReorderClip={handleReorderClip}
          onDuplicateClip={handleDuplicateClip}
          onDeleteClip={handleDeleteClip}
          onAddShot={handleAddShot}
          onApplyGradeToAll={handleApplyGradeToAll}
          onChangeCaptionStyle={(style: CaptionStyle) =>
            commitProjectChange((prev) => ({ ...prev, captionStyle: style }))
          }
          onChangeCaptionConfig={(cfg: CaptionStyleConfig) =>
            commitProjectChange((prev) => ({ ...prev, captionConfig: cfg }))
          }
          onSyncSubtitlesFromShots={handleSyncSubtitlesFromShots}
          onAddSubtitle={handleAddSubtitle}
          onUpdateSubtitle={handleUpdateSubtitle}
          onSetAmbientScore={handleSetAmbientScore}
          onAddAudioClip={handleAddAudioClip}
          onApplyBreakdown={handleApplyBreakdown}
          onAutoEdition={() => void handleAutoEdition()}
          onGoToTimeline={() => setActiveTab('timeline')}
          onOpenExport={() => setExportOpen(true)}
        />
      )}

      {activeTab === 'screenplay' && (
        <ScreenplayView
          language={language}
          aspectRatio={project.aspectRatio}
          preferredAiEngine={credits.preferredAiEngine ?? 'auto'}
          onApplyBreakdown={handleApplyBreakdown}
          onAppendBreakdown={handleAppendBreakdown}
        />
      )}

      {activeTab === 'storyboard' && (
        <StoryboardView
          clips={project.clips}
          aspectRatio={project.aspectRatio}
          characterBible={project.characterBible}
          preferredAiEngine={credits.preferredAiEngine ?? 'auto'}
          language={language}
          credits={credits}
          onUpdateClip={handleUpdateClip}
          onUpdateCharacterBible={(nextBible) =>
            commitProjectChange((prev) => ({ ...prev, characterBible: nextBible }))
          }
          onSelectShotInTimeline={(id) => {
            setSelectedClipId(id);
            const targetWin = windows.find((w) => w.clip.id === id);
            if (targetWin) setCurrentTime(targetWin.startSec + 0.05);
            setActiveTab('timeline');
          }}
          onChangeCreditState={(patch) =>
            setCredits((prev) => ({ ...prev, ...patch }))
          }
          onGoToModels={() => setActiveTab('models')}
        />
      )}

      {activeTab === 'marketing' && (
        <MarketingStudioView
          language={language}
          project={project}
          preferredAiEngine={credits.preferredAiEngine ?? 'auto'}
          onChangeAiEngine={(engine: AiEngineMode) =>
            setCredits((prev) => ({ ...prev, preferredAiEngine: engine }))
          }
          onApplyBreakdown={handleApplyBreakdown}
          onAddShot={handleAddShot}
          onUpdateClip={handleUpdateClip}
          onChangeAspectRatio={(ratio: AspectRatioMode) =>
            commitProjectChange((prev) => ({ ...prev, aspectRatio: ratio }))
          }
          onUpdateBrandOverlay={(overlay: BrandOverlayConfig) =>
            commitProjectChange((prev) => ({ ...prev, brandOverlay: overlay }))
          }
          onGoToTimeline={() => setActiveTab('timeline')}
        />
      )}

      {activeTab === 'agent' && (
        <DirectorAgentView
          project={project}
          language={language}
          messages={directorMessages}
          credits={credits}
          onChangeAiEngine={(engine: AiEngineMode) =>
            setCredits((prev) => ({ ...prev, preferredAiEngine: engine }))
          }
          onAddMessage={(msg) =>
            setDirectorMessages((prev) => [...prev, msg])
          }
          onIncrementAgentCount={() =>
            setCredits((prev) => ({
              ...prev,
              agentMessagesToday: prev.agentMessagesToday + 1,
            }))
          }
          onApplyCutPolish={handleApplyCutPolish}
        />
      )}

      {activeTab === 'models' && (
        <ModelsCreditsView
          language={language}
          credits={credits}
          onChangeCredits={(patch) =>
            setCredits((prev) => ({ ...prev, ...patch }))
          }
          onResetDailyCredits={() =>
            setCredits((prev) => ({
              ...prev,
              dailyCreditsRemaining: prev.dailyCreditsMax,
              lastResetDate: getTodayStr(),
            }))
          }
        />
      )}

      {exportOpen && (
        <ExportModal
          project={project}
          language={language}
          onChangeFilmGrain={(nextGrain) =>
            commitProjectChange((prev) => ({ ...prev, filmGrain: nextGrain }))
          }
          onChangeAspectRatio={(ratio: AspectRatioMode) =>
            commitProjectChange((prev) => ({ ...prev, aspectRatio: ratio }))
          }
          onClose={() => setExportOpen(false)}
        />
      )}

      {shortcutsOpen && (
        <KeyboardShortcutsModal
          language={language}
          onClose={() => setShortcutsOpen(false)}
        />
      )}

      {projectManagerOpen && (
        <ProjectManagerModal
          projects={projects}
          activeProjectId={project.id}
          language={language}
          onSelectProject={(id) => {
            const target = projects.find((p) => p.id === id);
            if (target) {
              setIsPlaying(false);
              setCurrentTime(0);
              setPast([]);
              setFuture([]);
              setProject(target);
              setSelectedClipId(target.clips[0]?.id ?? null);
              setSelectedAudioId(null);
              setSelectedSubtitleId(null);
            }
          }}
          onCreateProject={handleCreateMasterProject}
          onUpdateActiveMeta={(patch) => {
            commitProjectChange((prev) => ({ ...prev, ...patch }));
          }}
          onDuplicateProject={handleDuplicateProject}
          onSaveSnapshot={handleSaveMasterSnapshot}
          onRestoreSnapshot={handleRestoreMasterSnapshot}
          onDeleteSnapshot={handleDeleteMasterSnapshot}
          onImportProject={(imported) => {
            const clean = sanitizeProject(imported);
            setIsPlaying(false);
            setCurrentTime(0);
            setPast([]);
            setFuture([]);
            setProjects((prev) => [clean, ...prev]);
            setProject(clean);
            setSelectedClipId(clean.clips[0]?.id ?? null);
            setSelectedAudioId(null);
            setSelectedSubtitleId(null);
            setActiveTab('timeline');
          }}
          onDeleteProject={(id) => {
            setProjects((prev) => {
              if (prev.length <= 1) return prev;
              const remaining = prev.filter((p) => p.id !== id);
              if (project.id === id && remaining[0]) {
                setProject(remaining[0]);
                setSelectedClipId(remaining[0].clips[0]?.id ?? null);
                setSelectedAudioId(null);
                setSelectedSubtitleId(null);
                setCurrentTime(0);
              }
              return remaining;
            });
          }}
          onOpenExport={() => {
            setProjectManagerOpen(false);
            setExportOpen(true);
          }}
          onClose={() => setProjectManagerOpen(false)}
        />
      )}
      <RingToolsMenu
        isOpen={ringToolsOpen}
        language={language}
        activeTool={activeFocusTool}
        projectTitle={project.title}
        projectsCount={projects.length}
        hasSelectedClip={Boolean(selectedWindow?.clip)}
        hasSelectedAudio={Boolean(selectedAudioClip)}
        hasVolumeClipboard={Boolean(volumeClipboard)}
        canDeleteClip={Boolean(selectedAudioClip) || (Boolean(selectedClipId) && project.clips.length > 1)}
        autoEditionLoading={autoEditionLoading}
        onClose={() => setRingToolsOpen(false)}
        onSelectTool={handleSelectRingTool}
        onOpenReels={() => {
          setIsPlaying(false);
          setActiveTab('reels');
        }}
      />
      {masterToast && (
        <div className="fixed bottom-4 right-4 z-[70] px-3.5 py-2 rounded-lg bg-[#161922] border border-amber-400/40 text-xs text-amber-200 shadow-2xl pointer-events-none">
          {masterToast}
        </div>
      )}
      <OfflineIndicator language={language} />
    </div>
  );
}
