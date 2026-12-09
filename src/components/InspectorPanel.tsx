import React, { useState } from 'react';
import { Sliders, Palette, Type as TypeIcon, Mic, Loader2, Plus, Trash2 } from 'lucide-react';
import {
  AudioTrackClip,
  CameraMotion,
  ColorGrade,
  Language,
  LutPresetId,
  ShotClip,
  SubtitleCue,
  TransitionType,
} from '../types/cinema';
import { LUT_PRESETS } from '../data/starterProject';
import { TRANSLATIONS } from '../i18n/translations';
import { VideoScope } from './VideoScope';

interface InspectorPanelProps {
  clip: ShotClip | null;
  clipStartTime: number;
  currentTime: number;
  subtitles: SubtitleCue[];
  language: Language;
  onUpdateClip: (id: string, patch: Partial<ShotClip>) => void;
  onApplyGradeToAll: (grade: ColorGrade) => void;
  onAddAudioClip: (audio: AudioTrackClip) => void;
  onAddSubtitle: (cue: SubtitleCue) => void;
  onUpdateSubtitle: (id: string, patch: Partial<SubtitleCue>) => void;
  onDeleteSubtitle: (id: string) => void;
  onSyncSubtitlesFromShots: () => void;
}

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  clip,
  clipStartTime,
  currentTime,
  subtitles,
  language,
  onUpdateClip,
  onApplyGradeToAll,
  onAddAudioClip,
  onAddSubtitle,
  onUpdateSubtitle,
  onDeleteSubtitle,
  onSyncSubtitlesFromShots,
}) => {
  const t = TRANSLATIONS[language];
  const [tab, setTab] = useState<'motion' | 'color' | 'text'>('motion');
  const [generatingVo, setGeneratingVo] = useState(false);
  const [voMsg, setVoMsg] = useState<string | null>(null);

  if (!clip) {
    return (
      <aside className="w-[300px] bg-[#101217] p-4 text-xs text-zinc-500 shrink-0">
        {language === 'km' ? 'ជ្រើសរើសឈុតមួយនៅលើ Timeline ដើម្បីកែសម្រួល។' : 'Select a shot on the timeline to inspect.'}
      </aside>
    );
  }

  const updateGrade = (patch: Partial<ColorGrade>) => {
    onUpdateClip(clip.id, {
      grade: { ...clip.grade, ...patch },
    });
  };

  const handleShotVo = async () => {
    if (!clip.dialogue.trim()) return;
    setGeneratingVo(true);
    setVoMsg(null);
    try {
      const resp = await fetch('/api/audio/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'single',
          text: clip.dialogue,
          voiceName: 'Charon',
          style: 'Dramatic cinema voiceover, measured emotional pacing',
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Voiceover failed');
      onAddAudioClip({
        id: `vo-${Date.now()}`,
        track: 'A1',
        title: `VO · ${clip.title}`,
        sourceType: 'tts',
        audioUrl: data.audioDataUrl,
        startTimeSec: clipStartTime,
        durationSec: Math.min(clip.durationSec, 5.5),
        volume: 0.95,
      });
      setVoMsg(language === 'km' ? 'បានបន្ថែមសំឡេងទៅ A1 រួចរាល់!' : 'Added voiceover to Track A1.');
    } catch (err) {
      setVoMsg(err instanceof Error ? err.message : 'Error generating voiceover');
    } finally {
      setGeneratingVo(false);
    }
  };

  return (
    <aside className="w-[300px] bg-[#101217] flex flex-col shrink-0 min-h-0">
      <div className="p-2.5 border-b border-white/8 flex items-center gap-1 bg-[#12151B] shrink-0">
        <button
          type="button"
          onClick={() => setTab('motion')}
          className={`flex-1 py-1.5 px-2 text-xs font-medium rounded flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
            tab === 'motion'
              ? 'bg-[#20242E] text-amber-300'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Sliders className="w-3.5 h-3.5 shrink-0" />
          <span>{language === 'km' ? 'ចលនា' : 'Motion'}</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('color')}
          className={`flex-1 py-1.5 px-2 text-xs font-medium rounded flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
            tab === 'color'
              ? 'bg-[#20242E] text-amber-300'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Palette className="w-3.5 h-3.5 shrink-0" />
          <span>{language === 'km' ? 'កែពណ៌' : 'Color'}</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('text')}
          className={`flex-1 py-1.5 px-2 text-xs font-medium rounded flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
            tab === 'text'
              ? 'bg-[#20242E] text-amber-300'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <TypeIcon className="w-3.5 h-3.5 shrink-0" />
          <span>{language === 'km' ? 'អក្សរ' : 'Titles'}</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        <div className="pb-2.5 border-b border-white/8">
          <div className="text-xs font-semibold text-zinc-100 truncate">{clip.title}</div>
          <div className="text-[11px] font-mono-tc text-zinc-500 mt-0.5 truncate">
            {clip.shotSize} · {clip.lens}
          </div>
        </div>

        {tab === 'motion' && (
          <div className="space-y-3.5">
            <div>
              <div className="flex justify-between text-xs text-zinc-300 mb-1">
                <span>{t.duration}</span>
                <span className="font-mono-tc text-amber-300">{clip.durationSec.toFixed(1)}s</span>
              </div>
              <input
                type="range"
                min={1.5}
                max={15}
                step={0.5}
                value={clip.durationSec}
                onChange={(e) => onUpdateClip(clip.id, { durationSec: Number(e.target.value) })}
                className="w-full"
              />
            </div>

            {clip.mediaType === 'video' && (
              <div>
                <div className="flex justify-between text-xs text-zinc-300 mb-1">
                  <span>{language === 'km' ? 'ល្បឿនវីដេអូ' : 'Playback Speed'}</span>
                  <span className="font-mono-tc text-amber-300">
                    {(clip.playbackRate ?? 1).toFixed(2)}x
                  </span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={2}
                  step={0.25}
                  value={clip.playbackRate ?? 1}
                  onChange={(e) => onUpdateClip(clip.id, { playbackRate: Number(e.target.value) })}
                  className="w-full"
                />
              </div>
            )}

            <div>
              <label className="block text-xs text-zinc-300 mb-1.5">{t.cameraMove}</label>
              <select
                value={clip.cameraMove}
                onChange={(e) => onUpdateClip(clip.id, { cameraMove: e.target.value as CameraMotion })}
                className="w-full bg-[#161922] border border-white/10 rounded px-2.5 py-1.5 text-xs text-zinc-100"
              >
                <option value="dolly_in">Dolly In (Push Forward)</option>
                <option value="dolly_out">Dolly Out (Pull Back)</option>
                <option value="pan_left">Pan Left</option>
                <option value="pan_right">Pan Right</option>
                <option value="handheld">Handheld Organic Drift</option>
                <option value="static">Static Tripod Lock</option>
              </select>
            </div>

            <div>
              <div className="flex justify-between text-xs text-zinc-300 mb-1">
                <span>{language === 'km' ? 'កម្លាំងចលនា' : 'Motion Intensity'}</span>
                <span className="font-mono-tc text-zinc-400">{clip.motionIntensity}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={clip.motionIntensity}
                onChange={(e) => onUpdateClip(clip.id, { motionIntensity: Number(e.target.value) })}
                className="w-full"
              />
            </div>

            <div>
              <label className="block text-xs text-zinc-300 mb-1.5">{t.transition}</label>
              <select
                value={clip.transitionIn}
                onChange={(e) => onUpdateClip(clip.id, { transitionIn: e.target.value as TransitionType })}
                className="w-full bg-[#161922] border border-white/10 rounded px-2.5 py-1.5 text-xs text-zinc-100"
              >
                <option value="cut">Hard Cut</option>
                <option value="crossfade">Crossfade Dissolve</option>
                <option value="dip_black">Dip to Black</option>
                <option value="wipe_left">Cinema Wipe</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5 items-end">
              <div>
                <div className="flex justify-between text-[11px] text-zinc-400 mb-0.5">
                  <span>{language === 'km' ? 'បន្ថយងងឹតចុងឈុត' : 'Fade Out'}</span>
                  <span className="font-mono-tc">{(clip.fadeOutSec ?? 0).toFixed(1)}s</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={2}
                  step={0.2}
                  value={clip.fadeOutSec ?? 0}
                  onChange={(e) => onUpdateClip(clip.id, { fadeOutSec: Number(e.target.value) })}
                  className="w-full"
                />
              </div>
              <button
                type="button"
                onClick={() => onUpdateClip(clip.id, { flipH: !clip.flipH })}
                className={`py-1.5 px-2 rounded border text-xs transition-colors ${
                  clip.flipH
                    ? 'bg-amber-400/15 border-amber-400/50 text-amber-200'
                    : 'bg-[#161922] border-white/10 text-zinc-300 hover:border-white/25'
                }`}
              >
                {language === 'km' ? 'ត្រឡប់ឆ្វេង-ស្តាំ' : 'Flip Horizontal'}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">Shot Size</label>
                <input
                  type="text"
                  value={clip.shotSize}
                  onChange={(e) => onUpdateClip(clip.id, { shotSize: e.target.value })}
                  className="w-full bg-[#161922] border border-white/10 rounded px-2 py-1 text-xs text-zinc-100 font-mono-tc"
                />
              </div>
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">Lens</label>
                <input
                  type="text"
                  value={clip.lens}
                  onChange={(e) => onUpdateClip(clip.id, { lens: e.target.value })}
                  className="w-full bg-[#161922] border border-white/10 rounded px-2 py-1 text-xs text-zinc-100 font-mono-tc"
                />
              </div>
            </div>
          </div>
        )}

        {tab === 'color' && (
          <div className="space-y-3">
            <VideoScope
              grade={clip.grade}
              currentTime={currentTime}
              selectedClipId={clip.id}
            />

            <div>
              <label className="block text-xs text-zinc-300 mb-1.5">{t.lutPreset}</label>
              <div className="grid grid-cols-2 gap-1.5">
                {(Object.keys(LUT_PRESETS) as LutPresetId[]).map((lutKey) => {
                  const preset = LUT_PRESETS[lutKey];
                  const active = clip.grade.lut === lutKey;
                  return (
                    <button
                      key={lutKey}
                      type="button"
                      onClick={() => updateGrade({ lut: lutKey, ...preset.grade })}
                      className={`px-2 py-1.5 rounded border text-left text-[11px] transition-colors truncate ${
                        active
                          ? 'bg-amber-400/15 border-amber-400/50 text-amber-200 font-medium'
                          : 'bg-[#161922] border-white/8 text-zinc-300 hover:border-white/25'
                      }`}
                    >
                      {language === 'km' ? preset.nameKm : preset.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {(
              [
                { key: 'exposure', label: t.exposure, min: -40, max: 40 },
                { key: 'contrast', label: t.contrast, min: 70, max: 150 },
                { key: 'saturation', label: t.saturation, min: 0, max: 160 },
                { key: 'temperature', label: t.temperature, min: -30, max: 30 },
                { key: 'vignette', label: t.vignette, min: 0, max: 100 },
                { key: 'grain', label: t.grain, min: 0, max: 60 },
              ] as const
            ).map((ctrl) => (
              <div key={ctrl.key}>
                <div className="flex justify-between text-[11px] text-zinc-400 mb-0.5">
                  <span>{ctrl.label}</span>
                  <span className="font-mono-tc text-zinc-300">{clip.grade[ctrl.key]}</span>
                </div>
                <input
                  type="range"
                  min={ctrl.min}
                  max={ctrl.max}
                  value={clip.grade[ctrl.key]}
                  onChange={(e) => updateGrade({ [ctrl.key]: Number(e.target.value) })}
                  className="w-full"
                />
              </div>
            ))}

            <div>
              <div className="flex justify-between text-[11px] text-zinc-400 mb-0.5">
                <span>{language === 'km' ? 'ពន្លឺហាលហ្វីល (Halation)' : 'Film Halation'}</span>
                <span className="font-mono-tc text-zinc-300">{clip.grade.halation ?? 0}</span>
              </div>
              <input
                type="range"
                min={0}
                max={60}
                value={clip.grade.halation ?? 0}
                onChange={(e) => updateGrade({ halation: Number(e.target.value) })}
                className="w-full"
              />
            </div>

            <button
              type="button"
              onClick={() => onApplyGradeToAll(clip.grade)}
              className="w-full py-1.5 px-3 bg-[#1A1E28] hover:bg-zinc-800 border border-white/10 rounded text-xs text-zinc-200 transition-colors"
            >
              {language === 'km' ? 'អនុវត្តពណ៌នេះលើគ្រប់ឈុត' : 'Apply Color Grade to All Shots'}
            </button>
          </div>
        )}

        {tab === 'text' && (
          <div className="space-y-3.5">
            <div>
              <label className="block text-xs text-zinc-300 mb-1">{t.titleOverlay}</label>
              <input
                type="text"
                value={clip.titleOverlay}
                onChange={(e) => onUpdateClip(clip.id, { titleOverlay: e.target.value })}
                placeholder="e.g. ACT I · THE BEGINNING"
                className="w-full bg-[#161922] border border-white/10 rounded px-2.5 py-1.5 text-xs text-zinc-100"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs text-zinc-300 mb-1">
                  {language === 'km' ? 'ទីតាំងចំណងជើង' : 'Placement'}
                </label>
                <select
                  value={clip.titlePosition}
                  onChange={(e) =>
                    onUpdateClip(clip.id, {
                      titlePosition: e.target.value as 'center' | 'lower_third' | 'none',
                    })
                  }
                  className="w-full bg-[#161922] border border-white/10 rounded px-2 py-1.5 text-xs text-zinc-100"
                >
                  <option value="none">Hidden</option>
                  <option value="center">Center Title Card</option>
                  <option value="lower_third">Lower Third Slate</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-zinc-300 mb-1">
                  {language === 'km' ? 'ពុម្ពអក្សរ' : 'Typography'}
                </label>
                <select
                  value={clip.titleStyle ?? 'display'}
                  onChange={(e) =>
                    onUpdateClip(clip.id, {
                      titleStyle: e.target.value as 'display' | 'mono' | 'editorial',
                    })
                  }
                  className="w-full bg-[#161922] border border-white/10 rounded px-2 py-1.5 text-xs text-zinc-100"
                >
                  <option value="display">Modern Sans</option>
                  <option value="editorial">Cinema Serif</option>
                  <option value="mono">Technical Mono</option>
                </select>
              </div>
            </div>

            <div className="pt-2 border-t border-white/8">
              <label className="block text-xs text-zinc-300 mb-1">{t.dialogueLine}</label>
              <textarea
                rows={2}
                value={clip.dialogue}
                onChange={(e) => onUpdateClip(clip.id, { dialogue: e.target.value })}
                className="w-full bg-[#161922] border border-white/10 rounded p-2 text-xs text-zinc-100 resize-none"
              />
              <button
                type="button"
                onClick={handleShotVo}
                disabled={generatingVo || !clip.dialogue.trim()}
                className="mt-2 w-full py-2 px-3 bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-zinc-950 rounded text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
              >
                {generatingVo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mic className="w-3.5 h-3.5" />}
                <span>{t.generateVoForShot}</span>
              </button>
              {voMsg && <div className="text-[11px] text-amber-300 mt-1.5">{voMsg}</div>}
            </div>

            {/* Interactive S1 Subtitles Editor */}
            <div className="pt-3 border-t border-white/8 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-200">
                  {language === 'km' ? 'កម្មវិធីកែអក្សររត់ (S1)' : 'Subtitle Track (S1)'}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onSyncSubtitlesFromShots}
                    className="px-2 py-1 text-[10px] bg-[#1A1E28] hover:bg-zinc-800 border border-white/10 rounded text-zinc-300"
                    title="Auto-sync subtitles from shot dialogues"
                  >
                    {language === 'km' ? 'ធ្វើសមកាលកម្ម' : 'Sync Shots'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onAddSubtitle({
                        id: `sub-${Date.now()}`,
                        startTimeSec: Number(currentTime.toFixed(1)),
                        endTimeSec: Number((currentTime + 3.5).toFixed(1)),
                        text: clip.dialogue || 'New subtitle line',
                      })
                    }
                    className="p-1 bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/40 rounded text-amber-300"
                    title="Add Subtitle at Playhead"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="space-y-2 max-h-48 overflow-y-auto pr-0.5">
                {subtitles.map((sub) => (
                  <div
                    key={sub.id}
                    className="p-2 rounded bg-[#151820] border border-white/8 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1 font-mono-tc text-[10px] text-zinc-400">
                        <input
                          type="number"
                          step={0.1}
                          min={0}
                          value={sub.startTimeSec}
                          onChange={(e) =>
                            onUpdateSubtitle(sub.id, { startTimeSec: Number(e.target.value) })
                          }
                          className="w-12 bg-[#0B0C0E] border border-white/10 rounded px-1 py-0.5 text-zinc-200"
                        />
                        <span>→</span>
                        <input
                          type="number"
                          step={0.1}
                          min={0.5}
                          value={sub.endTimeSec}
                          onChange={(e) =>
                            onUpdateSubtitle(sub.id, { endTimeSec: Number(e.target.value) })
                          }
                          className="w-12 bg-[#0B0C0E] border border-white/10 rounded px-1 py-0.5 text-zinc-200"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteSubtitle(sub.id)}
                        className="text-zinc-500 hover:text-red-400 p-0.5"
                        title="Delete subtitle"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                    <input
                      type="text"
                      value={sub.text}
                      onChange={(e) => onUpdateSubtitle(sub.id, { text: e.target.value })}
                      className="w-full bg-[#0B0C0E] border border-white/10 rounded px-2 py-1 text-[11px] text-zinc-100"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
