import React, { useEffect, useState } from 'react';
import {
  Sliders,
  Palette,
  Type as TypeIcon,
  Mic,
  Loader2,
  Plus,
  Trash2,
  Volume2,
  VolumeX,
  ArrowLeft,
  Captions,
  CheckCircle2,
  RotateCw,
  RotateCcw,
  Scissors,
  Copy,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import {
  AudioTrackClip,
  CameraMotion,
  CaptionStyle,
  CaptionStyleConfig,
  ColorGrade,
  FitMode,
  KeyframeEasing,
  Language,
  LutPresetId,
  ShotClip,
  SubtitleCue,
  TransitionType,
} from '../types/cinema';
import { LUT_PRESETS } from '../data/starterProject';
import { CAPTION_ACCENT_SWATCHES, CAPTION_EFFECT_PRESETS } from '../data/captionPresets';
import {
  KHMER_STAR_VOICES,
  findKhmerVoiceById,
  loadClonedVoices,
} from '../data/khmerVoices';
import { shapeVoiceAudioDataUrl } from '../utils/audioProcessor';
import { saveBlobToMediaStore } from '../utils/mediaStore';
import {
  evaluateClipTransform,
  findKeyframeNearTime,
  getAdjacentKeyframes,
  hasPropertyKeyframes,
  removeKeyframeProperty,
  sortKeyframes,
  upsertClipKeyframe,
} from '../utils/keyframes';
import { TRANSLATIONS } from '../i18n/translations';
import { VideoScope } from './VideoScope';

interface InspectorPanelProps {
  clip: ShotClip | null;
  selectedAudioClip: AudioTrackClip | null;
  selectedSubtitleId: string | null;
  clipStartTime: number;
  currentTime: number;
  subtitles: SubtitleCue[];
  captionStyle: CaptionStyle;
  captionConfig?: CaptionStyleConfig;
  language: Language;
  onUpdateClip: (id: string, patch: Partial<ShotClip>) => void;
  onUpdateAudioClip: (id: string, patch: Partial<AudioTrackClip>) => void;
  onSplitAudioAtPlayhead: (id: string) => void;
  onDuplicateAudioClip: (id: string) => void;
  onClearAudioSelection: () => void;
  onApplyGradeToAll: (grade: ColorGrade) => void;
  onAddAudioClip: (audio: AudioTrackClip) => void;
  onAddSubtitle: (cue: SubtitleCue) => void;
  onAddSubtitlesBatch: (cues: SubtitleCue[]) => void;
  onReplaceSubtitles: (cues: SubtitleCue[]) => void;
  onUpdateSubtitle: (id: string, patch: Partial<SubtitleCue>) => void;
  onDeleteSubtitle: (id: string) => void;
  onSelectSubtitle: (id: string | null) => void;
  onSyncSubtitlesFromShots: () => void;
  onChangeCaptionStyle: (style: CaptionStyle) => void;
  onChangeCaptionConfig: (cfg: CaptionStyleConfig) => void;
  onSeek: (timeSec: number) => void;
}

const TITLE_SWATCHES = ['#F8FAFC', '#FCD34D', '#93C5FD', '#FDA4AF'];

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  clip,
  selectedAudioClip,
  selectedSubtitleId,
  clipStartTime,
  currentTime,
  subtitles,
  captionStyle,
  captionConfig,
  language,
  onUpdateClip,
  onUpdateAudioClip,
  onSplitAudioAtPlayhead,
  onDuplicateAudioClip,
  onClearAudioSelection,
  onApplyGradeToAll,
  onAddAudioClip,
  onAddSubtitle,
  onAddSubtitlesBatch,
  onReplaceSubtitles,
  onUpdateSubtitle,
  onDeleteSubtitle,
  onSelectSubtitle,
  onSyncSubtitlesFromShots,
  onChangeCaptionStyle,
  onChangeCaptionConfig,
  onSeek,
}) => {
  const t = TRANSLATIONS[language];
  const [tab, setTab] = useState<'motion' | 'color' | 'text'>('motion');
  const [shotVoiceId, setShotVoiceId] = useState<string>(KHMER_STAR_VOICES[0].id);
  const [clonedVoices, setClonedVoices] = useState(() => loadClonedVoices());
  const [generatingVo, setGeneratingVo] = useState(false);
  const [voMsg, setVoMsg] = useState<string | null>(null);
  const [smartCapLoading, setSmartCapLoading] = useState(false);
  const [smartCapStatus, setSmartCapStatus] = useState<string | null>(null);
  const [orthoLoading, setOrthoLoading] = useState(false);
  const [orthoStatus, setOrthoStatus] = useState<string | null>(null);

  useEffect(() => {
    if (selectedSubtitleId) {
      setTab('text');
    }
  }, [selectedSubtitleId]);

  useEffect(() => {
    if (tab === 'text') {
      setClonedVoices(loadClonedVoices());
    }
  }, [tab]);

  const handleCheckKhmerOrthography = async () => {
    if (subtitles.length === 0) return;
    setOrthoLoading(true);
    setOrthoStatus(null);
    try {
      const resp = await fetch('/api/text/khmer-orthography', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: subtitles.map((s) => ({ id: s.id, text: s.text })),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Orthography check failed.');
      const correctedList: Array<{ id: string; correctedText: string }> = Array.isArray(data.items)
        ? data.items
        : [];
      const map = new Map(correctedList.map((c) => [c.id, c.correctedText]));
      let changedCount = 0;
      const nextSubtitles = subtitles.map((sub) => {
        const nextText = map.get(sub.id)?.trim();
        if (nextText && nextText !== sub.text) {
          changedCount += 1;
          return { ...sub, text: nextText };
        }
        return sub;
      });
      if (changedCount > 0) {
        onReplaceSubtitles(nextSubtitles);
        setOrthoStatus(
          language === 'km'
            ? `បានកែអក្ខរាវិរុទ្ធតាមវចនានុក្រមខ្មែរ ${changedCount} ឃ្លា!`
            : `Normalized ${changedCount} subtitle line(s) to Khmer Dictionary.`
        );
      } else {
        setOrthoStatus(
          language === 'km'
            ? 'អក្សររត់ទាំងអស់ត្រឹមត្រូវតាមវចនានុក្រមខ្មែររួចហើយ!'
            : 'All subtitles already match Khmer Dictionary orthography.'
        );
      }
    } catch (err) {
      setOrthoStatus(err instanceof Error ? err.message : 'Unable to verify Khmer spelling.');
    } finally {
      setOrthoLoading(false);
    }
  };

  const handleSmartCaptionAudioClip = async () => {
    if (!selectedAudioClip?.audioUrl) return;
    setSmartCapLoading(true);
    setSmartCapStatus(null);
    try {
      const { resolveMediaUrl } = await import('../utils/mediaStore');
      const resolvedUrl = await resolveMediaUrl(selectedAudioClip.audioUrl);
      const respBlob = await fetch(resolvedUrl);
      const blob = await respBlob.blob();
      const base64Audio = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || '').split(',')[1] || '');
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
      const resp = await fetch('/api/audio/smart-captions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          base64Audio,
          mimeType: blob.type || 'audio/wav',
          durationSec: selectedAudioClip.durationSec,
          language,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Smart captioning failed.');
      const segs: Array<{ startOffsetSec: number; endOffsetSec: number; text: string }> =
        Array.isArray(data.segments) ? data.segments : [];
      if (segs.length === 0) {
        setSmartCapStatus(language === 'km' ? 'រកមិនឃើញពាក្យនិយាយក្នុងសំឡេងនេះទេ។' : 'No speech detected in audio clip.');
        return;
      }
      const cues: SubtitleCue[] = segs.map((s, idx) => ({
        id: `sub-smart-${Date.now()}-${idx}`,
        startTimeSec: Number((selectedAudioClip.startTimeSec + s.startOffsetSec).toFixed(1)),
        endTimeSec: Number((selectedAudioClip.startTimeSec + s.endOffsetSec).toFixed(1)),
        text: s.text,
      }));
      onAddSubtitlesBatch(cues);
      setSmartCapStatus(
        language === 'km'
          ? `បានបង្កើតអក្សររត់ឆ្លាតវៃ ${cues.length} ឃ្លា ទៅកាន់ S1!`
          : `Added ${cues.length} smart timed captions to S1!`
      );
    } catch (err) {
      setSmartCapStatus(err instanceof Error ? err.message : 'Unable to auto-caption audio.');
    } finally {
      setSmartCapLoading(false);
    }
  };

  if (selectedAudioClip) {
    const canSplitAudio =
      currentTime > selectedAudioClip.startTimeSec + 0.4 &&
      currentTime < selectedAudioClip.startTimeSec + selectedAudioClip.durationSec - 0.4;

    return (
      <aside className="w-[300px] bg-[#101217] flex flex-col shrink-0 min-h-0">
        <div className="p-2.5 border-b border-white/8 flex items-center justify-between bg-[#12151B] shrink-0">
          <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-300">
            <Volume2 className="w-3.5 h-3.5" />
            <span>{language === 'km' ? 'កែសម្រួលត្រាក់សំឡេង' : 'Audio Track Mixer'}</span>
          </div>
          <button
            type="button"
            onClick={onClearAudioSelection}
            className="text-[11px] text-zinc-400 hover:text-zinc-100 flex items-center gap-1"
          >
            <ArrowLeft className="w-3 h-3" />
            <span>{language === 'km' ? 'ឈុតវីដេអូ' : 'Shot'}</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
          <div>
            <label className="block text-[11px] text-zinc-400 mb-1">
              {language === 'km' ? 'ឈ្មោះសំឡេង' : 'Audio Clip Name'}
            </label>
            <input
              type="text"
              value={selectedAudioClip.title}
              onChange={(e) => onUpdateAudioClip(selectedAudioClip.id, { title: e.target.value })}
              className="w-full bg-[#161922] border border-white/10 rounded px-2.5 py-1.5 text-xs text-zinc-100"
            />
          </div>

          <div>
            <label className="block text-[11px] text-zinc-400 mb-1">
              {language === 'km' ? 'ប្ដូរត្រាក់ (Track)' : 'Assign Audio Track'}
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {(['A1', 'A2'] as const).map((trk) => (
                <button
                  key={trk}
                  type="button"
                  onClick={() => onUpdateAudioClip(selectedAudioClip.id, { track: trk })}
                  className={`py-1.5 px-2 rounded border text-xs font-medium transition-colors ${
                    selectedAudioClip.track === trk
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                      : 'bg-[#161922] border-white/10 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {trk === 'A1' ? 'A1 Voice' : 'A2 Score'}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">
                {language === 'km' ? 'ចាប់ផ្ដើម (វិនាទី)' : 'Start (sec)'}
              </label>
              <input
                type="number"
                step={0.1}
                min={0}
                value={selectedAudioClip.startTimeSec}
                onChange={(e) =>
                  onUpdateAudioClip(selectedAudioClip.id, {
                    startTimeSec: Math.max(0, Number(e.target.value)),
                  })
                }
                className="w-full bg-[#161922] border border-white/10 rounded px-2 py-1 text-xs font-mono-tc text-zinc-100"
              />
            </div>
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">
                {language === 'km' ? 'រយៈពេល (វិនាទី)' : 'Duration (sec)'}
              </label>
              <input
                type="number"
                step={0.5}
                min={0.8}
                value={selectedAudioClip.durationSec}
                onChange={(e) =>
                  onUpdateAudioClip(selectedAudioClip.id, {
                    durationSec: Math.max(0.8, Number(e.target.value)),
                  })
                }
                className="w-full bg-[#161922] border border-white/10 rounded px-2 py-1 text-xs font-mono-tc text-zinc-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={!canSplitAudio}
              onClick={() => onSplitAudioAtPlayhead(selectedAudioClip.id)}
              title={
                canSplitAudio
                  ? language === 'km'
                    ? 'កាត់សំឡេងត្រង់ Playhead'
                    : 'Split Audio at Playhead'
                  : language === 'km'
                  ? 'ដាក់ Playhead លើសំឡេងនេះដើម្បីកាត់'
                  : 'Place playhead inside audio clip to split'
              }
              className="py-1.5 px-2 bg-[#161922] hover:bg-zinc-800 disabled:opacity-40 border border-white/10 rounded text-xs text-zinc-200 flex items-center justify-center gap-1.5 transition-colors"
            >
              <Scissors className="w-3.5 h-3.5 text-amber-400" />
              <span>{language === 'km' ? 'កាត់សំឡេង' : 'Split'}</span>
            </button>
            <button
              type="button"
              onClick={() => onDuplicateAudioClip(selectedAudioClip.id)}
              className="py-1.5 px-2 bg-[#161922] hover:bg-zinc-800 border border-white/10 rounded text-xs text-zinc-200 flex items-center justify-center gap-1.5 transition-colors"
            >
              <Copy className="w-3.5 h-3.5 text-emerald-400" />
              <span>{language === 'km' ? 'ចម្លង' : 'Duplicate'}</span>
            </button>
          </div>

          <div>
            <div className="flex justify-between text-xs text-zinc-300 mb-1">
              <span>{language === 'km' ? 'កម្រិតសំឡេង' : 'Track Gain / Volume'}</span>
              <span className="font-mono-tc text-emerald-300">
                {Math.round(selectedAudioClip.volume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={selectedAudioClip.volume}
              onChange={(e) =>
                onUpdateAudioClip(selectedAudioClip.id, { volume: Number(e.target.value) })
              }
              className="w-full"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <div className="flex justify-between text-[11px] text-zinc-400 mb-0.5">
                <span>{language === 'km' ? 'សំឡេងចូល' : 'Fade In'}</span>
                <span className="font-mono-tc">{(selectedAudioClip.fadeInSec ?? 0).toFixed(1)}s</span>
              </div>
              <input
                type="range"
                min={0}
                max={2}
                step={0.2}
                value={selectedAudioClip.fadeInSec ?? 0}
                onChange={(e) =>
                  onUpdateAudioClip(selectedAudioClip.id, { fadeInSec: Number(e.target.value) })
                }
                className="w-full"
              />
            </div>
            <div>
              <div className="flex justify-between text-[11px] text-zinc-400 mb-0.5">
                <span>{language === 'km' ? 'សំឡេងចេញ' : 'Fade Out'}</span>
                <span className="font-mono-tc">{(selectedAudioClip.fadeOutSec ?? 0).toFixed(1)}s</span>
              </div>
              <input
                type="range"
                min={0}
                max={2}
                step={0.2}
                value={selectedAudioClip.fadeOutSec ?? 0}
                onChange={(e) =>
                  onUpdateAudioClip(selectedAudioClip.id, { fadeOutSec: Number(e.target.value) })
                }
                className="w-full"
              />
            </div>
          </div>

          {selectedAudioClip.audioUrl && (
            <div className="pt-3 border-t border-white/8 space-y-2">
              <div className="text-[11px] text-zinc-400">
                {language === 'km'
                  ? 'ស្ដាប់សំឡេងដោយ AI ហើយបំបែកជាអក្សររត់ត្រូវពេលវេលាស្វ័យប្រវត្តិ៖'
                  : 'Listen to this audio clip and auto-sync timed captions on S1:'}
              </div>
              <button
                type="button"
                onClick={handleSmartCaptionAudioClip}
                disabled={smartCapLoading}
                className="w-full py-2 px-3 bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-zinc-950 font-semibold rounded text-xs flex items-center justify-center gap-1.5 transition-colors"
              >
                {smartCapLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Captions className="w-3.5 h-3.5" />
                )}
                <span>
                  {smartCapLoading
                    ? language === 'km'
                      ? 'កំពុងស្ដាប់ និងបង្កើត Caption...'
                      : 'Analyzing Speech...'
                    : language === 'km'
                    ? 'បង្កើត Caption ឆ្លាតវៃតាមសំឡេង'
                    : 'Smart Auto-Caption (S1)'}
                </span>
              </button>
              {smartCapStatus && (
                <div className="text-[11px] text-amber-300 leading-relaxed">{smartCapStatus}</div>
              )}
            </div>
          )}
        </div>
      </aside>
    );
  }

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
      const voicePreset = findKhmerVoiceById(shotVoiceId, clonedVoices) ?? KHMER_STAR_VOICES[0];
      const resp = await fetch('/api/audio/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'single',
          text: clip.dialogue,
          voiceName: voicePreset.baseVoice,
          useVoiceDesign: true,
          style: voicePreset.stylePrompt,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Voiceover failed');
      const shaped = await shapeVoiceAudioDataUrl(
        data.audioDataUrl,
        voicePreset.pitchSemitones,
        voicePreset.speakingRate
      );
      const wavBlob = await (await fetch(shaped.audioDataUrl)).blob();
      const persistedUrl = await saveBlobToMediaStore(wavBlob, `shot-vo-${Date.now()}`);

      onAddAudioClip({
        id: `vo-${Date.now()}`,
        track: 'A1',
        title: `VO · ${clip.title}`,
        sourceType: 'tts',
        audioUrl: persistedUrl,
        startTimeSec: clipStartTime,
        durationSec: Math.min(Math.max(1.5, shaped.durationSec), Math.max(clip.durationSec, 8)),
        volume: 0.95,
      });
      setVoMsg(language === 'km' ? 'បានបន្ថែមសំឡេងទៅ A1 រួចរាល់!' : 'Added voiceover to Track A1.');
    } catch (err) {
      setVoMsg(err instanceof Error ? err.message : 'Error generating voiceover');
    } finally {
      setGeneratingVo(false);
    }
  };

  const maxTrimStart = clip.sourceDurationSec
    ? Math.max(0, Number((clip.sourceDurationSec - 1).toFixed(1)))
    : 60;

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
          <span>{language === 'km' ? 'កាត់ត & ប្លង់' : 'Edit'}</span>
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
            {clip.shotSize} · {clip.lens} · {clip.mediaType === 'video' ? 'VIDEO' : 'STILL'}
          </div>
        </div>

        {tab === 'motion' && (
          <div className="space-y-3.5">
            <div>
              <div className="flex justify-between items-center text-xs text-zinc-300 mb-1">
                <span>{t.duration}</span>
                <input
                  type="number"
                  min={1}
                  max={120}
                  step={0.5}
                  value={clip.durationSec}
                  onChange={(e) =>
                    onUpdateClip(clip.id, {
                      durationSec: Math.max(1, Math.min(120, Number(e.target.value) || 1)),
                    })
                  }
                  className="w-16 bg-[#161922] border border-white/10 rounded px-1.5 py-0.5 text-right font-mono-tc text-xs text-amber-300"
                />
              </div>
              <input
                type="range"
                min={1}
                max={60}
                step={0.5}
                value={Math.min(60, clip.durationSec)}
                onChange={(e) => onUpdateClip(clip.id, { durationSec: Number(e.target.value) })}
                className="w-full"
              />
            </div>

            {clip.mediaType === 'video' && (
              <div className="p-2.5 rounded-md bg-[#14171F] border border-white/8 space-y-2.5">
                <div>
                  <div className="flex justify-between text-[11px] text-zinc-300 mb-1">
                    <span>{language === 'km' ? 'ចាប់ផ្ដើមពីវិនាទី (Trim In)' : 'Video In-Point (Trim Start)'}</span>
                    <span className="font-mono-tc text-amber-300">{clip.trimStartSec.toFixed(1)}s</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={maxTrimStart}
                    step={0.2}
                    value={clip.trimStartSec}
                    onChange={(e) => onUpdateClip(clip.id, { trimStartSec: Number(e.target.value) })}
                    className="w-full"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-[11px] text-zinc-300 mb-1">
                    <span>{language === 'km' ? 'ល្បឿនវីដេអូ' : 'Playback Speed'}</span>
                    <span className="font-mono-tc text-amber-300">{(clip.playbackRate ?? 1).toFixed(2)}x</span>
                  </div>
                  <div className="grid grid-cols-4 gap-1 mb-1.5">
                    {[0.5, 1, 1.5, 2].map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => onUpdateClip(clip.id, { playbackRate: spd })}
                        className={`py-1 rounded text-[10px] font-mono-tc border transition-colors ${
                          (clip.playbackRate ?? 1) === spd
                            ? 'bg-amber-400/20 border-amber-400 text-amber-200'
                            : 'bg-[#101217] border-white/8 text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {spd}x
                      </button>
                    ))}
                  </div>
                  <input
                    type="range"
                    min={0.25}
                    max={2.5}
                    step={0.25}
                    value={clip.playbackRate ?? 1}
                    onChange={(e) => onUpdateClip(clip.id, { playbackRate: Number(e.target.value) })}
                    className="w-full"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11px] text-zinc-300 mb-1">
                    <span>{language === 'km' ? 'សំឡេងដើមវីដេអូ' : 'Original Video Audio'}</span>
                    <button
                      type="button"
                      onClick={() => onUpdateClip(clip.id, { videoMuted: !clip.videoMuted })}
                      className={`px-1.5 py-0.5 rounded border text-[10px] flex items-center gap-1 ${
                        clip.videoMuted
                          ? 'bg-red-500/15 border-red-400/40 text-red-300'
                          : 'bg-[#101217] border-white/10 text-zinc-300'
                      }`}
                    >
                      {clip.videoMuted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                      <span>{clip.videoMuted ? (language === 'km' ? 'បិទ' : 'Muted') : `${Math.round((clip.videoVolume ?? 1) * 100)}%`}</span>
                    </button>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    disabled={Boolean(clip.videoMuted)}
                    value={clip.videoVolume ?? 1}
                    onChange={(e) => onUpdateClip(clip.id, { videoVolume: Number(e.target.value) })}
                    className="w-full disabled:opacity-40"
                  />
                </div>
              </div>
            )}

            {/* Framing & Transform + Keyframe Interpolation (Opacity & Scale) */}
            {(() => {
              const localTime = Number(
                Math.max(0, Math.min(clip.durationSec, currentTime - clipStartTime)).toFixed(2)
              );
              const isInClip =
                currentTime >= clipStartTime - 0.05 &&
                currentTime <= clipStartTime + clip.durationSec + 0.05;
              const evaluated = evaluateClipTransform(clip, localTime);
              const hasScaleKf = hasPropertyKeyframes(clip.keyframes, 'scale');
              const hasOpacityKf = hasPropertyKeyframes(clip.keyframes, 'opacity');
              const scaleKfHere = findKeyframeNearTime(clip.keyframes, localTime, 'scale');
              const opacityKfHere = findKeyframeNearTime(clip.keyframes, localTime, 'opacity');
              const adjScale = getAdjacentKeyframes(clip.keyframes, localTime, 'scale');
              const adjOpacity = getAdjacentKeyframes(clip.keyframes, localTime, 'opacity');
              const sortedKfs = sortKeyframes(clip.keyframes);

              const handleToggleScaleKf = () => {
                if (scaleKfHere) {
                  onUpdateClip(clip.id, {
                    keyframes: removeKeyframeProperty(clip.keyframes, scaleKfHere.id, 'scale'),
                  });
                } else {
                  onUpdateClip(clip.id, {
                    keyframes: upsertClipKeyframe(
                      clip.keyframes,
                      localTime,
                      { scale: evaluated.scale },
                      clip.durationSec
                    ),
                  });
                }
              };

              const handleToggleOpacityKf = () => {
                if (opacityKfHere) {
                  onUpdateClip(clip.id, {
                    keyframes: removeKeyframeProperty(clip.keyframes, opacityKfHere.id, 'opacity'),
                  });
                } else {
                  onUpdateClip(clip.id, {
                    keyframes: upsertClipKeyframe(
                      clip.keyframes,
                      localTime,
                      { opacity: evaluated.opacity },
                      clip.durationSec
                    ),
                  });
                }
              };

              return (
                <div className="p-2.5 rounded-md bg-[#14171F] border border-white/8 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-zinc-200 truncate">
                      {language === 'km' ? 'ស៊ុម ពង្រីក & ភាពថ្លា' : 'Transform & Keyframes'}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onSeek(clipStartTime + localTime)}
                        title={
                          language === 'km'
                            ? 'ទីតាំងពេលវេលាក្នុងឈុត'
                            : 'Playhead position inside this clip'
                        }
                        className={`text-[10px] font-mono-tc tabular-nums px-1.5 py-0.5 rounded border ${
                          isInClip
                            ? 'border-amber-400/35 bg-amber-400/10 text-amber-200'
                            : 'border-white/10 bg-[#101217] text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {localTime.toFixed(1)}s
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateClip(clip.id, {
                            fitMode: 'cover',
                            opacity: 1,
                            zoomScale: 1,
                            panX: 0,
                            panY: 0,
                            rotationDeg: 0,
                            flipH: false,
                            keyframes: [],
                          })
                        }
                        className="text-[10px] text-zinc-400 hover:text-amber-300 flex items-center gap-1"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>{language === 'km' ? 'ដើម' : 'Reset'}</span>
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">
                      {language === 'km' ? 'ការតម្រៀបទំហំ (Fit Mode)' : 'Aspect Fit Mode'}
                    </label>
                    <select
                      value={clip.fitMode ?? 'cover'}
                      onChange={(e) => onUpdateClip(clip.id, { fitMode: e.target.value as FitMode })}
                      className="w-full bg-[#101217] border border-white/10 rounded px-2 py-1 text-xs text-zinc-100"
                    >
                      <option value="cover">{language === 'km' ? 'ពេញស៊ុម (Cover Fill)' : 'Fill Frame (Cover)'}</option>
                      <option value="contain_blur">{language === 'km' ? 'សមរូបភាព + ផ្ទៃក្រោយព្រិល' : 'Fit + Blurred Cinema Backdrop'}</option>
                      <option value="contain_black">{language === 'km' ? 'សមរូបភាព + គែមខ្មៅ' : 'Fit Whole Frame (Letterbox)'}</option>
                    </select>
                  </div>

                  {/* Opacity with Keyframe Controls */}
                  <div>
                    <div className="flex items-center justify-between text-[11px] text-zinc-400 mb-0.5">
                      <span>{language === 'km' ? 'ភាពថ្លា (Opacity)' : 'Opacity'}</span>
                      <div className="flex items-center gap-1">
                        <span className="font-mono-tc tabular-nums text-emerald-300 mr-1">
                          {Math.round(evaluated.opacity * 100)}%
                        </span>
                        <button
                          type="button"
                          disabled={!adjOpacity.prev}
                          onClick={() => adjOpacity.prev && onSeek(clipStartTime + adjOpacity.prev.timeSec)}
                          title="Previous Opacity Keyframe"
                          className="p-0.5 rounded text-zinc-400 hover:text-zinc-100 disabled:opacity-25"
                        >
                          <ChevronLeft className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={handleToggleOpacityKf}
                          title={
                            opacityKfHere
                              ? language === 'km'
                                ? 'លុប Keyframe ភាពថ្លានៅទីតាំងនេះ'
                                : 'Remove Opacity Keyframe'
                              : language === 'km'
                              ? 'បន្ថែម Keyframe ភាពថ្លានៅទីតាំងនេះ'
                              : 'Add Opacity Keyframe at Playhead'
                          }
                          className={`p-1 rounded transition-colors ${
                            opacityKfHere
                              ? 'text-emerald-300 bg-emerald-500/15'
                              : hasOpacityKf
                              ? 'text-emerald-400/60 hover:text-emerald-300'
                              : 'text-zinc-500 hover:text-zinc-200'
                          }`}
                        >
                          <span
                            className={`block w-2.5 h-2.5 rotate-45 border ${
                              opacityKfHere
                                ? 'bg-emerald-400 border-emerald-200'
                                : 'border-current bg-transparent'
                            }`}
                          />
                        </button>
                        <button
                          type="button"
                          disabled={!adjOpacity.next}
                          onClick={() => adjOpacity.next && onSeek(clipStartTime + adjOpacity.next.timeSec)}
                          title="Next Opacity Keyframe"
                          className="p-0.5 rounded text-zinc-400 hover:text-zinc-100 disabled:opacity-25"
                        >
                          <ChevronRight className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={evaluated.opacity}
                      onChange={(e) => {
                        const nextVal = Number(e.target.value);
                        if (hasOpacityKf) {
                          onUpdateClip(clip.id, {
                            keyframes: upsertClipKeyframe(
                              clip.keyframes,
                              localTime,
                              { opacity: nextVal },
                              clip.durationSec
                            ),
                          });
                        } else {
                          onUpdateClip(clip.id, { opacity: nextVal });
                        }
                      }}
                      className="w-full"
                    />
                  </div>

                  {/* Scale / Zoom with Keyframe Controls */}
                  <div>
                    <div className="flex items-center justify-between text-[11px] text-zinc-400 mb-0.5">
                      <span>{language === 'km' ? 'ពង្រីក / បង្រួម (Scale)' : 'Scale / Zoom'}</span>
                      <div className="flex items-center gap-1">
                        <span className="font-mono-tc tabular-nums text-amber-300 mr-1">
                          {Math.round(evaluated.scale * 100)}%
                        </span>
                        <button
                          type="button"
                          disabled={!adjScale.prev}
                          onClick={() => adjScale.prev && onSeek(clipStartTime + adjScale.prev.timeSec)}
                          title="Previous Scale Keyframe"
                          className="p-0.5 rounded text-zinc-400 hover:text-zinc-100 disabled:opacity-25"
                        >
                          <ChevronLeft className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={handleToggleScaleKf}
                          title={
                            scaleKfHere
                              ? language === 'km'
                                ? 'លុប Keyframe ទំហំនៅទីតាំងនេះ'
                                : 'Remove Scale Keyframe'
                              : language === 'km'
                              ? 'បន្ថែម Keyframe ទំហំនៅទីតាំងនេះ'
                              : 'Add Scale Keyframe at Playhead'
                          }
                          className={`p-1 rounded transition-colors ${
                            scaleKfHere
                              ? 'text-amber-300 bg-amber-400/15'
                              : hasScaleKf
                              ? 'text-amber-400/60 hover:text-amber-300'
                              : 'text-zinc-500 hover:text-zinc-200'
                          }`}
                        >
                          <span
                            className={`block w-2.5 h-2.5 rotate-45 border ${
                              scaleKfHere
                                ? 'bg-amber-400 border-amber-200'
                                : 'border-current bg-transparent'
                            }`}
                          />
                        </button>
                        <button
                          type="button"
                          disabled={!adjScale.next}
                          onClick={() => adjScale.next && onSeek(clipStartTime + adjScale.next.timeSec)}
                          title="Next Scale Keyframe"
                          className="p-0.5 rounded text-zinc-400 hover:text-zinc-100 disabled:opacity-25"
                        >
                          <ChevronRight className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                    <input
                      type="range"
                      min={0.3}
                      max={2.8}
                      step={0.05}
                      value={evaluated.scale}
                      onChange={(e) => {
                        const nextVal = Number(e.target.value);
                        if (hasScaleKf) {
                          onUpdateClip(clip.id, {
                            keyframes: upsertClipKeyframe(
                              clip.keyframes,
                              localTime,
                              { scale: nextVal },
                              clip.durationSec
                            ),
                          });
                        } else {
                          onUpdateClip(clip.id, { zoomScale: nextVal });
                        }
                      }}
                      className="w-full"
                    />
                  </div>

                  {/* Active Keyframes List & Easing */}
                  {sortedKfs.length > 0 && (
                    <div className="pt-2 border-t border-white/8 space-y-1.5">
                      <div className="flex items-center justify-between text-[10px] text-zinc-400">
                        <span>
                          {language === 'km'
                            ? `Keyframes (${sortedKfs.length})`
                            : `Keyframes (${sortedKfs.length})`}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateClip(clip.id, { keyframes: [] })}
                          className="text-zinc-500 hover:text-red-400"
                        >
                          {language === 'km' ? 'លុបទាំងអស់' : 'Clear all'}
                        </button>
                      </div>
                      <div className="space-y-1 max-h-36 overflow-y-auto pr-0.5">
                        {sortedKfs.map((kf) => {
                          const isNear = Math.abs(kf.timeSec - localTime) <= 0.15;
                          return (
                            <div
                              key={kf.id}
                              className={`px-2 py-1 rounded border flex items-center justify-between gap-1.5 text-[10px] ${
                                isNear
                                  ? 'bg-amber-400/12 border-amber-400/45'
                                  : 'bg-[#101217] border-white/8'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => onSeek(clipStartTime + kf.timeSec)}
                                className="font-mono-tc tabular-nums text-amber-300 hover:underline shrink-0"
                              >
                                {kf.timeSec.toFixed(1)}s
                              </button>
                              <div className="flex items-center gap-1.5 text-zinc-300 font-mono-tc tabular-nums truncate min-w-0">
                                {typeof kf.opacity === 'number' && (
                                  <span className="text-emerald-300">O:{Math.round(kf.opacity * 100)}%</span>
                                )}
                                {typeof kf.scale === 'number' && (
                                  <span className="text-amber-200">S:{Math.round(kf.scale * 100)}%</span>
                                )}
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <select
                                  value={kf.easing ?? 'ease_in_out'}
                                  onChange={(e) =>
                                    onUpdateClip(clip.id, {
                                      keyframes: sortedKfs.map((item) =>
                                        item.id === kf.id
                                          ? { ...item, easing: e.target.value as KeyframeEasing }
                                          : item
                                      ),
                                    })
                                  }
                                  className="bg-[#161922] border border-white/10 rounded px-1 py-0.5 text-[9px] text-zinc-200"
                                  title="Interpolation Easing"
                                >
                                  <option value="ease_in_out">Ease</option>
                                  <option value="linear">Linear</option>
                                  <option value="ease_in">In</option>
                                  <option value="ease_out">Out</option>
                                  <option value="hold">Hold</option>
                                </select>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateClip(clip.id, {
                                      keyframes: removeKeyframeProperty(clip.keyframes, kf.id),
                                    })
                                  }
                                  className="text-zinc-500 hover:text-red-400 p-0.5"
                                  title="Delete keyframe"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <div className="flex justify-between text-[10px] text-zinc-400 mb-0.5">
                        <span>Pos X</span>
                        <span className="font-mono-tc">{clip.panX ?? 0}%</span>
                      </div>
                      <input
                        type="range"
                        min={-50}
                        max={50}
                        value={clip.panX ?? 0}
                        onChange={(e) => onUpdateClip(clip.id, { panX: Number(e.target.value) })}
                        className="w-full"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-[10px] text-zinc-400 mb-0.5">
                        <span>Pos Y</span>
                        <span className="font-mono-tc">{clip.panY ?? 0}%</span>
                      </div>
                      <input
                        type="range"
                        min={-50}
                        max={50}
                        value={clip.panY ?? 0}
                        onChange={(e) => onUpdateClip(clip.id, { panY: Number(e.target.value) })}
                        className="w-full"
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="flex-1">
                      <div className="flex justify-between text-[10px] text-zinc-400 mb-0.5">
                        <span>{language === 'km' ? 'បង្វិល (Rotate)' : 'Rotate'}</span>
                        <span className="font-mono-tc">{clip.rotationDeg ?? 0}°</span>
                      </div>
                      <input
                        type="range"
                        min={-180}
                        max={180}
                        value={clip.rotationDeg ?? 0}
                        onChange={(e) => onUpdateClip(clip.id, { rotationDeg: Number(e.target.value) })}
                        className="w-full"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const nextRot = ((clip.rotationDeg ?? 0) + 90 + 180) % 360 - 180;
                        onUpdateClip(clip.id, { rotationDeg: nextRot });
                      }}
                      title="Rotate +90°"
                      className="mt-3 p-1.5 rounded bg-[#101217] border border-white/10 text-zinc-300 hover:text-amber-300"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => onUpdateClip(clip.id, { flipH: !clip.flipH })}
                    className={`w-full py-1.5 px-2 rounded border text-xs transition-colors ${
                      clip.flipH
                        ? 'bg-amber-400/15 border-amber-400/50 text-amber-200'
                        : 'bg-[#101217] border-white/10 text-zinc-300 hover:border-white/25'
                    }`}
                  >
                    {language === 'km' ? 'ត្រឡប់រូបភាពឆ្វេង-ស្ដាំ (Flip H)' : 'Flip Horizontal Mirror'}
                  </button>
                </div>
              );
            })()}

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

            <div className="space-y-2">
              <label className="block text-xs text-zinc-300">{t.transition}</label>
              <select
                value={clip.transitionIn}
                onChange={(e) => onUpdateClip(clip.id, { transitionIn: e.target.value as TransitionType })}
                className="w-full bg-[#161922] border border-white/10 rounded px-2.5 py-1.5 text-xs text-zinc-100"
              >
                <option value="cut">Hard Cut</option>
                <option value="crossfade">Crossfade Dissolve</option>
                <option value="dip_black">Dip to Black</option>
                <option value="wipe_left">Cinema Wipe</option>
                <option value="slide_left">Slide Push Left</option>
              </select>
              {clip.transitionIn !== 'cut' && (
                <div>
                  <div className="flex justify-between text-[11px] text-zinc-400 mb-0.5">
                    <span>{language === 'km' ? 'រយៈពេលប្ដូរឈុត' : 'Transition Duration'}</span>
                    <span className="font-mono-tc">{(clip.transitionDurationSec ?? 0.6).toFixed(1)}s</span>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={2.0}
                    step={0.1}
                    value={clip.transitionDurationSec ?? 0.6}
                    onChange={(e) => onUpdateClip(clip.id, { transitionDurationSec: Number(e.target.value) })}
                    className="w-full"
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <div className="flex justify-between text-[11px] text-zinc-400 mb-0.5">
                  <span>{language === 'km' ? 'បើកពន្លឺដើមឈុត' : 'Fade In'}</span>
                  <span className="font-mono-tc">{(clip.fadeInSec ?? 0).toFixed(1)}s</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={2}
                  step={0.2}
                  value={clip.fadeInSec ?? 0}
                  onChange={(e) => onUpdateClip(clip.id, { fadeInSec: Number(e.target.value) })}
                  className="w-full"
                />
              </div>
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
            <VideoScope grade={clip.grade} selectedClipId={clip.id} />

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
                      onClick={() => updateGrade({ lut: lutKey, ...preset.grade, blur: 0, halation: 0 })}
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

            <div>
              <div className="flex justify-between text-[11px] text-zinc-400 mb-0.5">
                <span>{language === 'km' ? 'ព្រិលស្រទន់ (Soft Blur)' : 'Softness / Blur'}</span>
                <span className="font-mono-tc text-zinc-300">{(clip.grade.blur ?? 0).toFixed(1)}px</span>
              </div>
              <input
                type="range"
                min={0}
                max={12}
                step={0.5}
                value={clip.grade.blur ?? 0}
                onChange={(e) => updateGrade({ blur: Number(e.target.value) })}
                className="w-full"
              />
            </div>

            <div className="grid grid-cols-3 gap-1.5 pt-1">
              <button
                type="button"
                onClick={() =>
                  updateGrade({
                    lut: 'rec709',
                    ...LUT_PRESETS.rec709.grade,
                    halation: 0,
                    blur: 0,
                  })
                }
                className="py-1.5 px-2 bg-[#161922] hover:bg-zinc-800 border border-white/10 rounded text-[11px] text-zinc-300 transition-colors"
              >
                {language === 'km' ? 'ពណ៌ដើម' : 'Reset'}
              </button>
              <button
                type="button"
                onClick={() => onApplyGradeToAll(clip.grade)}
                className="col-span-2 py-1.5 px-2.5 bg-[#1A1E28] hover:bg-zinc-800 border border-white/10 rounded text-[11px] text-zinc-200 transition-colors"
              >
                {language === 'km' ? 'អនុវត្តលើគ្រប់ឈុត' : 'Apply to All Shots'}
              </button>
            </div>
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

            <div className="flex items-center justify-between">
              <span className="text-[11px] text-zinc-400">
                {language === 'km' ? 'ពណ៌អក្សរលើអេក្រង់' : 'Title Color'}
              </span>
              <div className="flex items-center gap-1.5">
                {TITLE_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => onUpdateClip(clip.id, { titleColor: hex })}
                    style={{ backgroundColor: hex }}
                    className={`w-4 h-4 rounded-full border ${
                      (clip.titleColor || '#F8FAFC') === hex ? 'border-amber-400 scale-110' : 'border-white/25'
                    }`}
                    title={hex}
                  />
                ))}
              </div>
            </div>

            <div className="pt-2 border-t border-white/8 space-y-2">
              <label className="block text-xs text-zinc-300">{t.dialogueLine}</label>
              <textarea
                rows={2}
                value={clip.dialogue}
                onChange={(e) => onUpdateClip(clip.id, { dialogue: e.target.value })}
                className="w-full bg-[#161922] border border-white/10 rounded p-2 text-xs text-zinc-100 resize-none"
              />
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">
                  {language === 'km' ? 'ជ្រើសសំឡេងតារាខ្មែរ / Clone' : 'Khmer Star / Cloned Voice'}
                </label>
                <select
                  value={shotVoiceId}
                  onChange={(e) => setShotVoiceId(e.target.value)}
                  className="w-full bg-[#161922] border border-white/10 rounded px-2 py-1.5 text-[11px] text-zinc-100"
                >
                  {clonedVoices.length > 0 && (
                    <optgroup label={language === 'km' ? 'សំឡេង Clone របស់អ្នក' : 'Your Cloned Voices'}>
                      {clonedVoices.map((cv) => (
                        <option key={cv.id} value={cv.id}>
                          ★ {language === 'km' ? cv.nameKm : cv.nameEn}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  <optgroup label={language === 'km' ? 'តារាខ្មែរពេញនិយម' : 'Cambodian Star Presets'}>
                    {KHMER_STAR_VOICES.map((v) => (
                      <option key={v.id} value={v.id}>
                        {language === 'km' ? v.nameKm : v.nameEn}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>
              <button
                type="button"
                onClick={handleShotVo}
                disabled={generatingVo || !clip.dialogue.trim()}
                className="w-full py-2 px-3 bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-zinc-950 rounded text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
              >
                {generatingVo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mic className="w-3.5 h-3.5" />}
                <span>{t.generateVoForShot}</span>
              </button>
              {voMsg && <div className="text-[11px] text-amber-300">{voMsg}</div>}
            </div>

            {/* Interactive S1 Subtitles Editor + 10 Caption Effects */}
            <div className="pt-3 border-t border-white/8 space-y-2.5">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-[11px] font-medium text-zinc-300">
                    {language === 'km' ? 'រចនាបថ Caption Effects (១០ ម៉ូត)' : 'Caption Effects (10 Presets)'}
                  </label>
                  <span className="text-[10px] font-mono-tc text-amber-300">
                    {CAPTION_EFFECT_PRESETS.find((p) => p.id === captionStyle)?.[language === 'km' ? 'nameKm' : 'nameEn']}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {CAPTION_EFFECT_PRESETS.map((st) => {
                    const active = captionStyle === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => onChangeCaptionStyle(st.id)}
                        className={`px-2 py-1.5 rounded border text-left transition-colors ${
                          active
                            ? 'bg-amber-400/18 border-amber-400 text-amber-200'
                            : 'bg-[#161922] border-white/8 text-zinc-300 hover:border-white/20'
                        }`}
                      >
                        <div className="text-[10px] font-semibold truncate">
                          {language === 'km' ? st.nameKm : st.nameEn}
                        </div>
                        <div className="text-[9px] text-zinc-500 truncate">
                          {language === 'km' ? st.tagKm : st.tagEn}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Caption Size, Position & Accent Color Controls */}
                <div className="mt-2.5 p-2 rounded bg-[#141720] border border-white/8 space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <div className="flex justify-between text-[10px] text-zinc-400 mb-0.5">
                        <span>{language === 'km' ? 'ទំហំអក្សរ' : 'Size'}</span>
                        <span className="font-mono-tc tabular-nums">
                          {Math.round((captionConfig?.sizeScale ?? 1) * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.7}
                        max={1.5}
                        step={0.05}
                        value={captionConfig?.sizeScale ?? 1}
                        onChange={(e) =>
                          onChangeCaptionConfig({
                            ...captionConfig,
                            sizeScale: Number(e.target.value),
                          })
                        }
                        className="w-full"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-[10px] text-zinc-400 mb-0.5">
                        <span>{language === 'km' ? 'កម្ពស់ Y' : 'Y Offset'}</span>
                        <span className="font-mono-tc tabular-nums">
                          {Math.round(captionConfig?.yOffsetPct ?? 6)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={3}
                        max={45}
                        step={1}
                        value={captionConfig?.yOffsetPct ?? 6}
                        onChange={(e) =>
                          onChangeCaptionConfig({
                            ...captionConfig,
                            yOffsetPct: Number(e.target.value),
                          })
                        }
                        className="w-full"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-zinc-400">
                      {language === 'km' ? 'ពណ៌រំលេច Effect' : 'Effect Accent'}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {CAPTION_ACCENT_SWATCHES.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() =>
                            onChangeCaptionConfig({
                              ...captionConfig,
                              accentColor: hex,
                            })
                          }
                          style={{ backgroundColor: hex }}
                          className={`w-4 h-4 rounded-full border transition-transform ${
                            (captionConfig?.accentColor || '#FCD34D') === hex
                              ? 'border-white scale-110 ring-1 ring-amber-400'
                              : 'border-white/25'
                          }`}
                          title={hex}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-medium text-zinc-200 truncate">
                  {language === 'km' ? 'អក្សររត់ (S1)' : 'Subtitles (S1)'}
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={handleCheckKhmerOrthography}
                    disabled={orthoLoading || subtitles.length === 0}
                    className="px-1.5 py-1 text-[10px] bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-50 border border-emerald-400/35 rounded text-emerald-300 flex items-center gap-1"
                    title={
                      language === 'km'
                        ? 'ពិនិត្យអក្ខរាវិរុទ្ធតាមវចនានុក្រមខ្មែរ (ជួន ណាត)'
                        : 'Proofread subtitles to Chuon Nath Khmer Dictionary'
                    }
                  >
                    {orthoLoading ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-3 h-3" />
                    )}
                    <span>{language === 'km' ? 'អក្ខរាវិរុទ្ធ' : 'Khmer Check'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onSyncSubtitlesFromShots}
                    className="px-1.5 py-1 text-[10px] bg-[#1A1E28] hover:bg-zinc-800 border border-white/10 rounded text-zinc-300"
                    title="Auto-sync subtitles from shot dialogues"
                  >
                    {language === 'km' ? 'ធ្វើសមកាលកម្ម' : 'Sync'}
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

              {orthoStatus && (
                <div className="text-[11px] text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 rounded px-2 py-1 leading-relaxed">
                  {orthoStatus}
                </div>
              )}

              <div className="space-y-2 max-h-52 overflow-y-auto pr-0.5">
                {subtitles.map((sub) => {
                  const isSel = sub.id === selectedSubtitleId;
                  return (
                    <div
                      key={sub.id}
                      onClick={() => onSelectSubtitle(sub.id)}
                      className={`p-2 rounded border space-y-1.5 transition-colors ${
                        isSel
                          ? 'bg-amber-400/10 border-amber-400/60'
                          : 'bg-[#151820] border-white/8 hover:border-white/20'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <div className="flex items-center gap-1 font-mono-tc text-[10px] text-zinc-400">
                          <input
                            type="number"
                            step={0.1}
                            min={0}
                            value={sub.startTimeSec}
                            onChange={(e) =>
                              onUpdateSubtitle(sub.id, { startTimeSec: Number(e.target.value) })
                            }
                            className="w-11 bg-[#0B0C0E] border border-white/10 rounded px-1 py-0.5 text-zinc-200"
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
                            className="w-11 bg-[#0B0C0E] border border-white/10 rounded px-1 py-0.5 text-zinc-200"
                          />
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              const tClean = Number(currentTime.toFixed(1));
                              onUpdateSubtitle(sub.id, {
                                startTimeSec: tClean,
                                endTimeSec: Math.max(tClean + 0.8, sub.endTimeSec),
                              });
                            }}
                            title={language === 'km' ? 'កំណត់ចាប់ផ្ដើមត្រង់ Playhead' : 'Set Start to Playhead'}
                            className="px-1 py-0.5 text-[9px] font-mono-tc rounded bg-[#0B0C0E] border border-white/10 text-zinc-400 hover:text-amber-300"
                          >
                            In
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              const tClean = Number(currentTime.toFixed(1));
                              onUpdateSubtitle(sub.id, {
                                endTimeSec: Math.max(sub.startTimeSec + 0.5, tClean),
                              });
                            }}
                            title={language === 'km' ? 'កំណត់បញ្ចប់ត្រង់ Playhead' : 'Set End to Playhead'}
                            className="px-1 py-0.5 text-[9px] font-mono-tc rounded bg-[#0B0C0E] border border-white/10 text-zinc-400 hover:text-amber-300"
                          >
                            Out
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteSubtitle(sub.id);
                            }}
                            className="text-zinc-500 hover:text-red-400 p-0.5"
                            title="Delete subtitle"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                      <input
                        type="text"
                        value={sub.text}
                        onChange={(e) => onUpdateSubtitle(sub.id, { text: e.target.value })}
                        className="w-full bg-[#0B0C0E] border border-white/10 rounded px-2 py-1 text-[11px] text-zinc-100"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
