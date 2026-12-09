import React, { useRef, useState } from 'react';
import { X, Plus, Upload, Trash2, Check, FolderKanban } from 'lucide-react';
import { FilmProject, Language } from '../types/cinema';
import { DEFAULT_PROJECT } from '../data/starterProject';

interface ProjectManagerModalProps {
  projects: FilmProject[];
  activeProjectId: string;
  language: Language;
  onSelectProject: (id: string) => void;
  onCreateProject: (title: string, director: string) => void;
  onRenameActive: (title: string, director: string) => void;
  onImportProject: (project: FilmProject) => void;
  onDeleteProject: (id: string) => void;
  onClose: () => void;
}

export const ProjectManagerModal: React.FC<ProjectManagerModalProps> = ({
  projects,
  activeProjectId,
  language,
  onSelectProject,
  onCreateProject,
  onRenameActive,
  onImportProject,
  onDeleteProject,
  onClose,
}) => {
  const active = projects.find((p) => p.id === activeProjectId) || projects[0];
  const [editTitle, setEditTitle] = useState(active?.title ?? '');
  const [editDirector, setEditDirector] = useState(active?.director ?? 'Director Cut');
  const [newTitle, setNewTitle] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as FilmProject;
      if (!parsed || !Array.isArray(parsed.clips) || parsed.clips.length === 0) {
        throw new Error('Invalid KinoFlow project JSON file.');
      }
      onImportProject({
        ...DEFAULT_PROJECT,
        ...parsed,
        id: `proj-${Date.now()}`,
      });
      onClose();
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Unable to parse project JSON.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-[#12141A] border border-white/12 rounded-lg overflow-hidden shadow-2xl">
        <div className="px-5 py-4 border-b border-white/8 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FolderKanban className="w-4 h-4 text-amber-400" />
            <h2 className="font-display text-base font-semibold text-zinc-100">
              {language === 'km' ? 'ការគ្រប់គ្រងគម្រោងភាពយន្ត' : 'Film Project Library'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-zinc-400 hover:text-zinc-100 rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[80vh] overflow-y-auto">
          {/* Active Project Rename */}
          <div className="bg-[#161922] border border-white/8 rounded-md p-4 space-y-3">
            <div className="text-xs font-medium text-zinc-300">
              {language === 'km' ? 'គម្រោងកំពុងកាត់តបច្ចុប្បន្ន' : 'Active Project Details'}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                placeholder="Film Title"
                className="bg-[#0B0C0E] border border-white/10 rounded px-3 py-1.5 text-xs text-zinc-100"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  value={editDirector}
                  onChange={(e) => setEditDirector(e.target.value)}
                  placeholder="Director Name"
                  className="flex-1 bg-[#0B0C0E] border border-white/10 rounded px-3 py-1.5 text-xs text-zinc-100"
                />
                <button
                  type="button"
                  onClick={() => onRenameActive(editTitle.trim() || 'Untitled Film', editDirector.trim() || 'Director Cut')}
                  className="px-3 py-1.5 bg-amber-400 hover:bg-amber-300 text-zinc-950 font-semibold text-xs rounded whitespace-nowrap"
                >
                  {language === 'km' ? 'រក្សាទុក' : 'Save'}
                </button>
              </div>
            </div>
          </div>

          {/* Create / Import */}
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder={language === 'km' ? 'ឈ្មោះគម្រោងភាពយន្តថ្មី...' : 'New film project title...'}
              className="flex-1 bg-[#0B0C0E] border border-white/10 rounded px-3 py-2 text-xs text-zinc-100"
            />
            <button
              type="button"
              onClick={() => {
                onCreateProject(newTitle.trim() || 'គម្រោងភាពយន្តថ្មី', 'Director Cut');
                setNewTitle('');
                onClose();
              }}
              className="px-4 py-2 bg-amber-400 hover:bg-amber-300 text-zinc-950 font-semibold text-xs rounded flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{language === 'km' ? 'បង្កើតគម្រោងថ្មី' : 'New Film'}</span>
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
              className="px-4 py-2 bg-[#1A1E28] hover:bg-zinc-800 border border-white/10 text-zinc-200 font-medium text-xs rounded flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5 text-amber-400" />
              <span>{language === 'km' ? 'នាំចូល (.json)' : 'Import (.json)'}</span>
            </button>
          </div>

          {importError && (
            <div className="p-2.5 rounded bg-red-950/60 border border-red-500/30 text-xs text-red-200">
              {importError}
            </div>
          )}

          {/* Project List */}
          <div className="space-y-2">
            <div className="text-xs font-medium text-zinc-400">
              {language === 'km' ? `គម្រោងទាំងអស់ (${projects.length})` : `Saved Projects (${projects.length})`}
            </div>
            <div className="divide-y divide-white/8 border border-white/8 rounded-md overflow-hidden">
              {projects.map((p) => {
                const isActive = p.id === activeProjectId;
                const totalDur = p.clips.reduce((acc, c) => acc + c.durationSec, 0);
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
                        <span className="text-sm font-medium text-zinc-100 truncate">{p.title}</span>
                      </div>
                      <div className="text-[11px] font-mono-tc text-zinc-400 mt-0.5">
                        {p.director} · {p.clips.length} Shots · {totalDur.toFixed(1)}s · {p.aspectRatio}
                      </div>
                    </button>

                    {projects.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onDeleteProject(p.id)}
                        className="p-1.5 text-zinc-500 hover:text-red-400 rounded shrink-0"
                        title="Delete Project"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
