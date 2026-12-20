import React, { useMemo, useRef, useState } from 'react';
import {
  X,
  Plus,
  Upload,
  Trash2,
  Check,
  FolderKanban,
  CopyPlus,
  Download,
  BookmarkCheck,
  RotateCcw,
  Search,
  Film,
} from 'lucide-react';
import {
  AspectRatioMode,
  FilmProject,
  Language,
  MasterDeliveryProfile,
} from '../types/cinema';
import { DEFAULT_PROJECT } from '../data/starterProject';

interface ProjectManagerModalProps {
  projects: FilmProject[];
  activeProjectId: string;
  language: Language;
  onSelectProject: (id: string) => void;
  onCreateProject: (
    title: string,
    director: string,
    aspectRatio?: AspectRatioMode,
    fps?: 24 | 30,
    masterProfile?: MasterDeliveryProfile
  ) => void;
  onUpdateActiveMeta: (
    patch: Partial<
      Pick<FilmProject, 'title' | 'director' | 'aspectRatio' | 'fps' | 'masterProfile' | 'notes'>
    >
  ) => void;
  onDuplicateProject: (id: string) => void;
  onSaveSnapshot: (label?: string) => void;
  onRestoreSnapshot: (snapshotId: string) => void;
  onDeleteSnapshot: (snapshotId: string) => void;
  onImportProject: (project: FilmProject) => void;
  onDeleteProject: (id: string) => void;
  onOpenExport?: () => void;
  onClose: () => void;
}

const MASTER_TEMPLATES: Array<{
  id: string;
  labelKm: string;
  labelEn: string;
  aspectRatio: AspectRatioMode;
  fps: 24 | 30;
  profile: MasterDeliveryProfile;
}> = [
  {
    id: 'cinema',
    labelKm: 'ភាពយន្ត Master (2.39:1 · 24fps)',
    labelEn: 'Cinema Feature (2.39:1 · 24fps)',
    aspectRatio: '2.39:1',
    fps: 24,
    profile: 'cinema_master',
  },
  {
    id: 'reels',
    labelKm: 'Reels / TikTok (9:16 · 30fps)',
    labelEn: 'Social Reels (9:16 · 30fps)',
    aspectRatio: '9:16',
    fps: 30,
    profile: 'social_reels',
  },
  {
    id: 'broadcast',
    labelKm: 'YouTube / TV HD (16:9 · 30fps)',
    labelEn: 'Broadcast HD (16:9 · 30fps)',
    aspectRatio: '16:9',
    fps: 30,
    profile: 'broadcast_hd',
  },
  {
    id: 'trailer',
    labelKm: 'Trailer / Ad (1:1 · 30fps)',
    labelEn: 'Square Cut (1:1 · 30fps)',
    aspectRatio: '1:1',
    fps: 30,
    profile: 'trailer_cut',
  },
];

const PROFILE_LABELS: Record<MasterDeliveryProfile, { km: string; en: string }> = {
  cinema_master: { km: 'Cinema Master', en: 'Cinema Master' },
  social_reels: { km: 'Social Reels', en: 'Social Reels' },
  broadcast_hd: { km: 'Broadcast HD', en: 'Broadcast HD' },
  trailer_cut: { km: 'Trailer Cut', en: 'Trailer Cut' },
};

export const ProjectManagerModal: React.FC<ProjectManagerModalProps> = ({
  projects,
  activeProjectId,
  language,
  onSelectProject,
  onCreateProject,
  onUpdateActiveMeta,
  onDuplicateProject,
  onSaveSnapshot,
  onRestoreSnapshot,
  onDeleteSnapshot,
  onImportProject,
  onDeleteProject,
  onOpenExport,
  onClose,
}) => {
  const isKm = language === 'km';
  const active = projects.find((p) => p.id === activeProjectId) || projects[0];

  const [editTitle, setEditTitle] = useState(active?.title ?? '');
  const [editDirector, setEditDirector] = useState(active?.director ?? 'Director Cut');
  const [editRatio, setEditRatio] = useState<AspectRatioMode>(active?.aspectRatio ?? '2.39:1');
  const [editFps, setEditFps] = useState<24 | 30>(active?.fps ?? 24);
  const [editProfile, setEditProfile] = useState<MasterDeliveryProfile>(
    active?.masterProfile ?? 'cinema_master'
  );
  const [editNotes, setEditNotes] = useState(active?.notes ?? '');
  const [savedNotice, setSavedNotice] = useState(false);

  const [newTitle, setNewTitle] = useState('');
  const [templateId, setTemplateId] = useState('cinema');
  const [snapshotLabel, setSnapshotLabel] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [ratioFilter, setRatioFilter] = useState<'all' | 'widescreen' | 'vertical'>('all');
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return projects.filter((p) => {
      if (ratioFilter === 'widescreen' && !['2.39:1', '21:9', '16:9'].includes(p.aspectRatio)) {
        return false;
      }
      if (ratioFilter === 'vertical' && !['9:16', '4:5', '1:1'].includes(p.aspectRatio)) {
        return false;
      }
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.director.toLowerCase().includes(q) ||
        (p.notes ?? '').toLowerCase().includes(q)
      );
    });
  }, [projects, searchQuery, ratioFilter]);

  const handleDownloadProjectJson = (proj: FilmProject) => {
    const blob = new Blob([JSON.stringify(proj, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${proj.id}-master.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as FilmProject;
      if (!parsed || !Array.isArray(parsed.clips)) {
        throw new Error('Invalid KinoFlow project JSON file.');
      }
      onImportProject({
        ...DEFAULT_PROJECT,
        ...parsed,
        id: `proj-${Date.now()}`,
        updatedAt: new Date().toISOString(),
      });
      onClose();
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Unable to parse project JSON.');
    } finally {
      e.target.value = '';
    }
  };

  const activeSnapshots = active?.snapshots ?? [];
  const activeTotalDuration = (active?.clips ?? []).reduce((acc, c) => acc + c.durationSec, 0);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isKm ? 'មជ្ឈមណ្ឌលគ្រប់គ្រងគម្រោង Master' : 'Master Project Hub'}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-4xl bg-[#111318] border border-white/10 rounded-lg overflow-hidden shadow-2xl flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-white/8 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <FolderKanban className="w-4 h-4 text-amber-400 shrink-0" />
            <h2 className="font-display text-base font-semibold text-zinc-100 truncate">
              {isKm ? 'មជ្ឈមណ្ឌលគ្រប់គ្រងគម្រោង Master' : 'Master Projects Hub'}
            </h2>
            <span className="text-xs font-mono-tc text-zinc-400 tabular-nums hidden sm:inline">
              · {projects.length} {isKm ? 'គម្រោង' : 'Projects'}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onOpenExport && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenExport();
                }}
                className="px-3 py-1.5 rounded bg-amber-400 hover:bg-amber-300 text-zinc-950 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <Film className="w-3.5 h-3.5" />
                <span>{isKm ? 'នាំចេញ Master' : 'Render Master'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-zinc-400 hover:text-zinc-100 rounded transition-colors"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* 1. Active Master Configurator */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-zinc-200">
                {isKm ? 'ការកំណត់គម្រោង Master បច្ចុប្បន្ន' : 'Active Master Configuration'}
              </h3>
              <div className="text-[11px] font-mono-tc text-zinc-400 tabular-nums">
                {active?.clips.length ?? 0} Shots · {activeTotalDuration.toFixed(1)}s ·{' '}
                {active?.audioClips.length ?? 0} Audio · {active?.subtitles.length ?? 0} Subs
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-[11px] text-zinc-400 mb-1">
                  {isKm ? 'ចំណងជើងភាពយន្ត / គម្រោង' : 'Master Title'}
                </label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  placeholder="Film Title"
                  className="w-full bg-[#0B0C0E] border border-white/10 rounded px-3 py-1.5 text-xs text-zinc-100 focus:outline-none focus:border-amber-400"
                />
              </div>
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">
                  {isKm ? 'អ្នកដឹកនាំ / Cut' : 'Director / Cut'}
                </label>
                <input
                  type="text"
                  value={editDirector}
                  onChange={(e) => setEditDirector(e.target.value)}
                  placeholder="Director Cut"
                  className="w-full bg-[#0B0C0E] border border-white/10 rounded px-3 py-1.5 text-xs text-zinc-100 focus:outline-none focus:border-amber-400"
                />
              </div>
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">
                  {isKm ? 'ប្រភេទ Master' : 'Master Profile'}
                </label>
                <select
                  value={editProfile}
                  onChange={(e) => setEditProfile(e.target.value as MasterDeliveryProfile)}
                  className="w-full bg-[#0B0C0E] border border-white/10 rounded px-2.5 py-1.5 text-xs text-zinc-100 focus:outline-none focus:border-amber-400"
                >
                  {(Object.keys(PROFILE_LABELS) as MasterDeliveryProfile[]).map((k) => (
                    <option key={k} value={k}>
                      {isKm ? PROFILE_LABELS[k].km : PROFILE_LABELS[k].en}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-3">
                <label className="block text-[11px] text-zinc-400 mb-1">
                  {isKm ? 'សមាមាត្រស៊ុម' : 'Aspect Ratio'}
                </label>
                <select
                  value={editRatio}
                  onChange={(e) => setEditRatio(e.target.value as AspectRatioMode)}
                  className="w-full bg-[#0B0C0E] border border-white/10 rounded px-2.5 py-1.5 text-xs font-mono-tc text-amber-300 focus:outline-none focus:border-amber-400"
                >
                  <option value="2.39:1">2.39:1 · Cinema</option>
                  <option value="21:9">21:9 · UltraWide</option>
                  <option value="16:9">16:9 · Landscape</option>
                  <option value="4:3">4:3 · Classic</option>
                  <option value="1:1">1:1 · Square</option>
                  <option value="4:5">4:5 · Feed</option>
                  <option value="9:16">9:16 · Reels</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] text-zinc-400 mb-1">FPS</label>
                <select
                  value={editFps}
                  onChange={(e) => setEditFps(Number(e.target.value) as 24 | 30)}
                  className="w-full bg-[#0B0C0E] border border-white/10 rounded px-2.5 py-1.5 text-xs font-mono-tc text-zinc-100 focus:outline-none focus:border-amber-400"
                >
                  <option value={24}>24 FPS</option>
                  <option value={30}>30 FPS</option>
                </select>
              </div>
              <div className="sm:col-span-5">
                <label className="block text-[11px] text-zinc-400 mb-1">
                  {isKm ? 'កំណត់ចំណាំផលិតកម្ម' : 'Production Notes'}
                </label>
                <input
                  type="text"
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder={isKm ? 'កំណត់ចំណាំពណ៌ សំឡេង ឬ Client brief...' : 'Color, audio mix, or client notes...'}
                  className="w-full bg-[#0B0C0E] border border-white/10 rounded px-3 py-1.5 text-xs text-zinc-100 focus:outline-none focus:border-amber-400"
                />
              </div>
              <div className="sm:col-span-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onUpdateActiveMeta({
                      title: editTitle.trim() || 'Untitled Master',
                      director: editDirector.trim() || 'Director Cut',
                      aspectRatio: editRatio,
                      fps: editFps,
                      masterProfile: editProfile,
                      notes: editNotes.trim(),
                    });
                    setSavedNotice(true);
                    window.setTimeout(() => setSavedNotice(false), 1800);
                  }}
                  className="w-full py-1.5 px-3 bg-amber-400 hover:bg-amber-300 text-zinc-950 font-semibold text-xs rounded whitespace-nowrap transition-colors"
                >
                  {savedNotice ? (isKm ? 'បានរក្សាទុក' : 'Saved') : isKm ? 'រក្សាទុក' : 'Save'}
                </button>
              </div>
            </div>
          </section>

          {/* 2. Master Snapshots / Version Checkpoints */}
          <section className="pt-5 border-t border-white/8 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold text-zinc-200">
                  {isKm ? 'កំណត់ត្រាស្ដារ Master (Checkpoints)' : 'Master Checkpoints & Snapshots'}
                </h3>
                <p className="text-[11px] text-zinc-500">
                  {isKm
                    ? 'រក្សាទុកស្ថានភាពកាត់តបច្ចុប្បន្ន ដើម្បីអាចត្រឡប់ក្រោយបានគ្រប់ពេល។'
                    : 'Save instant restore points before major edits or color passes.'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={snapshotLabel}
                  onChange={(e) => setSnapshotLabel(e.target.value)}
                  placeholder={isKm ? 'ឈ្មោះ Snapshot (ស្រេចចិត្ត)' : 'Checkpoint label...'}
                  className="w-44 bg-[#0B0C0E] border border-white/10 rounded px-2.5 py-1.5 text-xs text-zinc-100"
                />
                <button
                  type="button"
                  onClick={() => {
                    onSaveSnapshot(snapshotLabel.trim() || undefined);
                    setSnapshotLabel('');
                  }}
                  className="px-3 py-1.5 bg-[#191D26] hover:bg-zinc-800 border border-white/10 rounded text-xs font-medium text-emerald-300 flex items-center gap-1.5 whitespace-nowrap"
                >
                  <BookmarkCheck className="w-3.5 h-3.5" />
                  <span>{isKm ? 'រក្សាទុក Snapshot' : 'Save Snapshot'}</span>
                </button>
              </div>
            </div>

            {activeSnapshots.length > 0 && (
              <div className="divide-y divide-white/6 border border-white/8 rounded-md overflow-hidden">
                {activeSnapshots.map((snap) => (
                  <div
                    key={snap.id}
                    className="px-3.5 py-2 bg-[#14171F] flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0 flex items-center gap-2">
                      <span className="font-medium text-zinc-200 truncate">{snap.label}</span>
                      <span className="text-[11px] font-mono-tc text-zinc-500 tabular-nums shrink-0">
                        {snap.clipsCount} Shots · {snap.durationSec.toFixed(1)}s ·{' '}
                        {new Date(snap.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onRestoreSnapshot(snap.id)}
                        className="px-2 py-1 rounded bg-[#1B202C] hover:bg-amber-400 hover:text-zinc-950 text-[11px] text-amber-300 flex items-center gap-1 transition-colors whitespace-nowrap"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>{isKm ? 'ស្ដារឡើងវិញ' : 'Restore'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteSnapshot(snap.id)}
                        className="p-1 text-zinc-500 hover:text-red-400 rounded"
                        title="Delete snapshot"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 3. Create New Master Project / Import JSON */}
          <section className="pt-5 border-t border-white/8 space-y-3">
            <h3 className="text-xs font-semibold text-zinc-200">
              {isKm ? 'បង្កើតគម្រោង Master ថ្មី ឬនាំចូល' : 'Create New Master or Import Archive'}
            </h3>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder={isKm ? 'ឈ្មោះគម្រោងភាពយន្តថ្មី...' : 'New Master film title...'}
                className="flex-1 bg-[#0B0C0E] border border-white/10 rounded px-3 py-2 text-xs text-zinc-100"
              />
              <select
                value={templateId}
                onChange={(e) => setTemplateId(e.target.value)}
                className="bg-[#0B0C0E] border border-white/10 rounded px-2.5 py-2 text-xs text-zinc-200"
              >
                {MASTER_TEMPLATES.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {isKm ? tpl.labelKm : tpl.labelEn}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  const tpl = MASTER_TEMPLATES.find((t) => t.id === templateId) ?? MASTER_TEMPLATES[0];
                  onCreateProject(
                    newTitle.trim() || (isKm ? 'គម្រោង Master ថ្មី' : 'Untitled Master'),
                    'Director Cut',
                    tpl.aspectRatio,
                    tpl.fps,
                    tpl.profile
                  );
                  setNewTitle('');
                  onClose();
                }}
                className="px-4 py-2 bg-amber-400 hover:bg-amber-300 text-zinc-950 font-semibold text-xs rounded flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isKm ? 'បង្កើត Master' : 'New Master'}</span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleImportJson}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-3.5 py-2 bg-[#1A1E28] hover:bg-zinc-800 border border-white/10 text-zinc-200 font-medium text-xs rounded flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5 text-amber-400" />
                <span>{isKm ? 'នាំចូល .JSON' : 'Import'}</span>
              </button>
            </div>

            {importError && (
              <div className="p-2.5 rounded bg-red-950/60 border border-red-500/30 text-xs text-red-200">
                {importError}
              </div>
            )}
          </section>

          {/* 4. Master Library Table / List */}
          <section className="pt-5 border-t border-white/8 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 bg-[#0B0C0E] border border-white/10 rounded px-2.5 py-1.5 w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={isKm ? 'ស្វែងរកគម្រោង...' : 'Search projects...'}
                  className="bg-transparent text-xs text-zinc-100 w-full focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-1 p-0.5 bg-[#0B0C0E] border border-white/10 rounded">
                {(
                  [
                    { id: 'all', km: 'ទាំងអស់', en: 'All' },
                    { id: 'widescreen', km: 'ភាពយន្ត', en: 'Cinema' },
                    { id: 'vertical', km: 'Reels / 1:1', en: 'Social' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setRatioFilter(f.id)}
                    className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                      ratioFilter === f.id
                        ? 'bg-[#20242E] text-amber-300'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {isKm ? f.km : f.en}
                  </button>
                ))}
              </div>
            </div>

            <div className="divide-y divide-white/8 border border-white/8 rounded-md overflow-hidden">
              {filteredProjects.length === 0 ? (
                <div className="px-4 py-6 text-center text-xs text-zinc-500">
                  {isKm ? 'មិនមានគម្រោងត្រូវនឹងការស្វែងរកទេ។' : 'No matching projects found.'}
                </div>
              ) : (
                filteredProjects.map((p) => {
                  const isActive = p.id === activeProjectId;
                  const totalDur = p.clips.reduce((acc, c) => acc + c.durationSec, 0);
                  const prof = p.masterProfile
                    ? PROFILE_LABELS[p.masterProfile]?.[isKm ? 'km' : 'en']
                    : 'Cinema Master';
                  return (
                    <div
                      key={p.id}
                      className={`px-4 py-3 flex items-center justify-between gap-4 ${
                        isActive ? 'bg-amber-400/8' : 'bg-[#14171F] hover:bg-[#191D27]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onSelectProject(p.id);
                          onClose();
                        }}
                        className="flex-1 text-left min-w-0"
                      >
                        <div className="flex items-center gap-2">
                          {isActive && <Check className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                          <span className="text-sm font-medium text-zinc-100 truncate">
                            {p.title}
                          </span>
                        </div>
                        <div className="text-[11px] font-mono-tc text-zinc-400 mt-0.5 tabular-nums truncate">
                          {p.director} · {prof} · {p.clips.length} Shots · {totalDur.toFixed(1)}s ·{' '}
                          {p.aspectRatio} · {p.fps}fps
                        </div>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onDuplicateProject(p.id)}
                          className="p-1.5 text-zinc-400 hover:text-emerald-300 rounded transition-colors"
                          title={isKm ? 'ចម្លងគម្រោងជា Master ថ្មី' : 'Duplicate as new Master'}
                        >
                          <CopyPlus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadProjectJson(p)}
                          className="p-1.5 text-zinc-400 hover:text-amber-300 rounded transition-colors"
                          title={isKm ? 'ទាញយកឯកសារបម្រុង .JSON' : 'Download Master .JSON'}
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        {projects.length > 1 && (
                          <button
                            type="button"
                            onClick={() => onDeleteProject(p.id)}
                            className="p-1.5 text-zinc-500 hover:text-red-400 rounded transition-colors"
                            title={isKm ? 'លុបគម្រោង' : 'Delete Project'}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
