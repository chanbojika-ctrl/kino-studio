import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AmbientScoreMood,
  AspectRatioMode,
  AudioTrackClip,
  BrandOverlayConfig,
  CaptionStyle,
  CaptionStyleConfig,
  ColorGrade,
  DirectorMessage,
  FilmProject,
  FlowCreditState,
  Language,
  LutPresetId,
  ShotClip,
  SubtitleCue,
  TransitionType,
  WorkspaceTab,
} from './types/cinema';
import { DEFAULT_PROJECT, LUT_PRESETS } from './data/starterProject';
import { buildClipTimeline } from './utils/canvasRenderer';
import { clampKeyframesToDuration } from './utils/keyframes';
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

const PROJECT_STORAGE_KEY = 'kinoflow_studio_project_v1';
const LIBRARY_STORAGE_KEY = 'kinoflow_studio_library_v1';
const CREDITS_STORAGE_KEY = 'kinoflow_studio_credits_v1';

function getTodayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

function loadInitialProject(): FilmProject {
  try {
    const raw = localStorage.getItem(PROJECT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as FilmProject;
      if (parsed && Array.isArray(parsed.clips) && parsed.clips.length > 0) {
        return parsed;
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
    lastResetDate: today,
  };
}

function loadInitialLibrary(): FilmProject[] {
  try {
    const rawLib = localStorage.getItem(LIBRARY_STORAGE_KEY);
    if (rawLib) {
      const parsed = JSON.parse(rawLib) as FilmProject[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // Ignore
  }
  return [loadInitialProject()];
}

export default function App() {
  const [language, setLanguage] = useState<Language>('km');
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('marketing');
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
  const [directorMessages, setDirectorMessages] = useState<DirectorMessage[]>([]);

  const lastHistoryPushRef = useRef(0);

  const commitProjectChange = useCallback(
    (updater: (prev: FilmProject) => FilmProject, coalesceMs: number = 0) => {
      setProject((prev) => {
        const next = updater(prev);
        if (next === prev) return prev;
        const now = Date.now();
        if (coalesceMs === 0 || now - lastHistoryPushRef.current > coalesceMs) {
          setPast((p) => [...p.slice(-24), prev]);
          setFuture([]);
          lastHistoryPushRef.current = now;
        }
        return next;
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
    commitProjectChange(() => DEFAULT_PROJECT);
    setSelectedClipId(DEFAULT_PROJECT.clips[0]?.id ?? null);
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

      if (activeTab !== 'timeline' || exportOpen) return;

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
        } else if (selectedClipId && project.clips.length > 1) {
          handleDeleteClip(selectedClipId);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeTab,
    exportOpen,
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
              onChangeAspectRatio={(ratio: AspectRatioMode) =>
                commitProjectChange((prev) => ({ ...prev, aspectRatio: ratio }))
              }
              onChangeLanguage={setLanguage}
              onOpenProjectManager={() => {
                setIsPlaying(false);
                setProjectManagerOpen(true);
              }}
            />

            <InspectorPanel
              clip={selectedWindow?.clip ?? null}
              selectedAudioClip={selectedAudioClip}
              selectedSubtitleId={selectedSubtitleId}
              clipStartTime={selectedWindow?.startSec ?? 0}
              currentTime={currentTime}
              subtitles={project.subtitles}
              captionStyle={project.captionStyle ?? 'cinema_box'}
              captionConfig={project.captionConfig}
              language={language}
              onUpdateClip={handleUpdateClip}
              onUpdateAudioClip={handleUpdateAudioClip}
              onSplitAudioAtPlayhead={handleSplitAudioAtPlayhead}
              onDuplicateAudioClip={handleDuplicateAudioClip}
              onClearAudioSelection={() => setSelectedAudioId(null)}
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
            onDeleteAudioClip={handleDeleteAudioClip}
            onMoveSubtitle={handleMoveSubtitle}
            onResizeSubtitle={handleResizeSubtitle}
            onAddMarkerAtPlayhead={handleAddMarkerAtPlayhead}
            onDeleteMarker={handleDeleteMarker}
            onUpdateClip={handleUpdateClip}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onResetProject={handleResetProject}
          />
        </main>
      )}

      {activeTab === 'screenplay' && (
        <ScreenplayView
          language={language}
          aspectRatio={project.aspectRatio}
          onApplyBreakdown={handleApplyBreakdown}
        />
      )}

      {activeTab === 'storyboard' && (
        <StoryboardView
          clips={project.clips}
          aspectRatio={project.aspectRatio}
          characterBible={project.characterBible}
          language={language}
          credits={credits}
          onUpdateClip={handleUpdateClip}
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
          onClose={() => setExportOpen(false)}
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
            }
          }}
          onCreateProject={(title, director) => {
            const fresh: FilmProject = {
              ...DEFAULT_PROJECT,
              id: `proj-${Date.now()}`,
              title,
              director,
              clips: [
                {
                  ...DEFAULT_PROJECT.clips[0],
                  id: `clip-${Date.now()}`,
                  titleOverlay: title.toUpperCase(),
                },
              ],
              audioClips: [],
              subtitles: [],
            };
            setIsPlaying(false);
            setCurrentTime(0);
            setPast([]);
            setFuture([]);
            setProjects((prev) => [fresh, ...prev]);
            setProject(fresh);
            setSelectedClipId(fresh.clips[0].id);
          }}
          onRenameActive={(title, director) => {
            commitProjectChange((prev) => ({ ...prev, title, director }));
          }}
          onImportProject={(imported) => {
            setIsPlaying(false);
            setCurrentTime(0);
            setPast([]);
            setFuture([]);
            setProjects((prev) => [imported, ...prev]);
            setProject(imported);
            setSelectedClipId(imported.clips[0]?.id ?? null);
          }}
          onDeleteProject={(id) => {
            setProjects((prev) => {
              if (prev.length <= 1) return prev;
              const remaining = prev.filter((p) => p.id !== id);
              if (project.id === id && remaining[0]) {
                setProject(remaining[0]);
                setSelectedClipId(remaining[0].clips[0]?.id ?? null);
                setCurrentTime(0);
              }
              return remaining;
            });
          }}
          onClose={() => setProjectManagerOpen(false)}
        />
      )}
      <OfflineIndicator language={language} />
    </div>
  );
}
