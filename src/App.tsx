import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AmbientScoreMood,
  AspectRatioMode,
  AudioTrackClip,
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
import { TopBar } from './components/TopBar';
import { MediaBinPanel } from './components/MediaBinPanel';
import { CinemaMonitor } from './components/CinemaMonitor';
import { InspectorPanel } from './components/InspectorPanel';
import { TimelinePanel } from './components/TimelinePanel';
import { ScreenplayView } from './components/ScreenplayView';
import { StoryboardView } from './components/StoryboardView';
import { DirectorAgentView } from './components/DirectorAgentView';
import { ModelsCreditsView } from './components/ModelsCreditsView';
import { ExportModal } from './components/ExportModal';
import { ProjectManagerModal } from './components/ProjectManagerModal';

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
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('timeline');
  const [projects, setProjects] = useState<FilmProject[]>(loadInitialLibrary);
  const [project, setProject] = useState<FilmProject>(() => loadInitialLibrary()[0] ?? DEFAULT_PROJECT);
  const [past, setPast] = useState<FilmProject[]>([]);
  const [future, setFuture] = useState<FilmProject[]>([]);
  const [credits, setCredits] = useState<FlowCreditState>(loadInitialCredits);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(
    () => (loadInitialLibrary()[0] ?? DEFAULT_PROJECT).clips[0]?.id ?? null
  );
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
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
      const updated = exists
        ? prevLib.map((p) => (p.id === project.id ? project : p))
        : [project, ...prevLib];
      try {
        localStorage.setItem(LIBRARY_STORAGE_KEY, JSON.stringify(updated));
        localStorage.setItem(PROJECT_STORAGE_KEY, JSON.stringify(project));
      } catch {
        // Ignore quota errors on large blob URLs
      }
      return updated;
    });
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
          clips: prev.clips.map((c) => (c.id === id ? { ...c, durationSec } : c)),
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

  const handleSplitAtPlayhead = useCallback(() => {
    const win = windows.find((w) => currentTime > w.startSec + 0.5 && currentTime < w.endSec - 0.5);
    if (!win) return;
    const firstDur = Number((currentTime - win.startSec).toFixed(1));
    const secondDur = Number((win.endSec - currentTime).toFixed(1));

    commitProjectChange((prev) => {
      const idx = prev.clips.findIndex((c) => c.id === win.clip.id);
      if (idx < 0) return prev;
      const partA: ShotClip = { ...win.clip, durationSec: firstDur };
      const partB: ShotClip = {
        ...win.clip,
        id: `clip-${Date.now()}`,
        title: `${win.clip.title} (B)`,
        trimStartSec: win.clip.trimStartSec + firstDur,
        durationSec: secondDur,
        transitionIn: 'cut',
      };
      const next = [...prev.clips];
      next.splice(idx, 1, partA, partB);
      setSelectedClipId(partB.id);
      return { ...prev, clips: next };
    });
  }, [windows, currentTime, commitProjectChange]);

  const handleAddAudioClip = useCallback(
    (audio: AudioTrackClip) => {
      commitProjectChange((prev) => ({
        ...prev,
        audioClips: [...prev.audioClips, audio],
      }));
    },
    [commitProjectChange]
  );

  const handleDeleteAudioClip = useCallback(
    (id: string) => {
      commitProjectChange((prev) => ({
        ...prev,
        audioClips: prev.audioClips.filter((a) => a.id !== id),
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

  const handleDeleteSubtitle = useCallback(
    (id: string) => {
      commitProjectChange((prev) => ({
        ...prev,
        subtitles: prev.subtitles.filter((s) => s.id !== id),
      }));
    },
    [commitProjectChange]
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
    (title: string, newClips: ShotClip[], newSubs: SubtitleCue[]) => {
      setIsPlaying(false);
      setCurrentTime(0);
      commitProjectChange((prev) => ({
        ...prev,
        title,
        clips: newClips,
        subtitles: newSubs,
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
      const validTransitions: TransitionType[] = ['cut', 'crossfade', 'dip_black', 'wipe_left'];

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
      } else if (e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSplitAtPlayhead();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setCurrentTime((t) => Math.max(0, t - 1 / project.fps));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setCurrentTime((t) => Math.min(totalDuration, t + 1 / project.fps));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeTab,
    exportOpen,
    project.fps,
    totalDuration,
    handleSplitAtPlayhead,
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
            />

            <CinemaMonitor
              projectTitle={project.title}
              clips={project.clips}
              audioClips={project.audioClips}
              subtitles={project.subtitles}
              aspectRatio={project.aspectRatio}
              fps={project.fps}
              currentTime={currentTime}
              isPlaying={isPlaying}
              isMuted={isMuted}
              showGuides={showGuides}
              language={language}
              onTimeUpdate={setCurrentTime}
              onTogglePlay={() => setIsPlaying((p) => !p)}
              onToggleMute={() => setIsMuted((m) => !m)}
              onToggleGuides={() => setShowGuides((g) => !g)}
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
              clipStartTime={selectedWindow?.startSec ?? 0}
              currentTime={currentTime}
              subtitles={project.subtitles}
              language={language}
              onUpdateClip={handleUpdateClip}
              onApplyGradeToAll={handleApplyGradeToAll}
              onAddAudioClip={handleAddAudioClip}
              onAddSubtitle={handleAddSubtitle}
              onUpdateSubtitle={handleUpdateSubtitle}
              onDeleteSubtitle={handleDeleteSubtitle}
              onSyncSubtitlesFromShots={handleSyncSubtitlesFromShots}
            />
          </div>

          <TimelinePanel
            clips={project.clips}
            audioClips={project.audioClips}
            subtitles={project.subtitles}
            selectedClipId={selectedWindow?.clip.id ?? null}
            currentTime={currentTime}
            language={language}
            canUndo={past.length > 0}
            canRedo={future.length > 0}
            onSelectClip={setSelectedClipId}
            onSeek={(t) => setCurrentTime(t)}
            onSplitAtPlayhead={handleSplitAtPlayhead}
            onDuplicateClip={handleDuplicateClip}
            onDeleteClip={handleDeleteClip}
            onMoveClip={handleMoveClip}
            onResizeClip={handleResizeClip}
            onDeleteAudioClip={handleDeleteAudioClip}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onResetProject={handleResetProject}
          />
        </main>
      )}

      {activeTab === 'screenplay' && (
        <ScreenplayView
          language={language}
          onApplyBreakdown={handleApplyBreakdown}
        />
      )}

      {activeTab === 'storyboard' && (
        <StoryboardView
          clips={project.clips}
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
    </div>
  );
}
