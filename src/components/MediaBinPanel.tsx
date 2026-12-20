import React, { useRef, useState } from 'react';
import {
  Plus,
  Upload,
  Mic,
  Music,
  Captions,
  Loader2,
  FolderOpen,
  Square,
  Sparkles,
  Trash2,
  Film,
} from 'lucide-react';
import {
  AmbientScoreMood,
  AudioTrackClip,
  Language,
  ShotClip,
  SubtitleCue,
} from '../types/cinema';
import { LUT_PRESETS } from '../data/starterProject';
import {
  KHMER_STAR_VOICES,
  KhmerVoicePreset,
  deleteClonedVoice,
  findKhmerVoiceById,
  loadClonedVoices,
  saveClonedVoice,
} from '../data/khmerVoices';
import { shapeVoiceAudioDataUrl } from '../utils/audioProcessor';
import { SOUND_FX_LIBRARY, SoundFxPreset, generateSfxWavBlob } from '../utils/sfxGenerator';
import { TRANSLATIONS } from '../i18n/translations';
import { saveBlobToMediaStore } from '../utils/mediaStore';

interface MediaBinPanelProps {
  language: Language;
  currentTime: number;
  totalDuration: number;
  onAddShot: (shot: ShotClip) => void;
  onAddAudioClip: (audio: AudioTrackClip) => void;
  onSetAmbientScore: (mood: AmbientScoreMood, volume: number) => void;
  onAddSubtitle: (cue: SubtitleCue) => void;
  onAddSubtitlesBatch: (cues: SubtitleCue[]) => void;
}

export const MediaBinPanel: React.FC<MediaBinPanelProps> = ({
  language,
  currentTime,
  totalDuration,
  onAddShot,
  onAddAudioClip,
  onSetAmbientScore,
  onAddSubtitle,
  onAddSubtitlesBatch,
}) => {
  const t = TRANSLATIONS[language];
  const [subTab, setSubTab] = useState<'media' | 'voice' | 'score'>('media');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const transcribeInputRef = useRef<HTMLInputElement | null>(null);
  const cloneFileInputRef = useRef<HTMLInputElement | null>(null);

  // Voiceover + Khmer Star + Voice Clone state
  const [clonedVoices, setClonedVoices] = useState<KhmerVoicePreset[]>(() => loadClonedVoices());
  const [voMode, setVoMode] = useState<'single' | 'dialogue'>('single');
  const [voText, setVoText] = useState(
    'នាពេលព្រឹកព្រលឹម ពន្លឺថ្ងៃចាំងលើផ្ទះខ្មែរដ៏កក់ក្ដៅ និងរឿងរ៉ាវថ្មីចាប់ផ្ដើម។'
  );
  const [selectedVoiceId, setSelectedVoiceId] = useState<string>(KHMER_STAR_VOICES[0].id);
  const [voStyle, setVoStyle] = useState<string>(KHMER_STAR_VOICES[0].stylePrompt);
  const [voPitch, setVoPitch] = useState<number>(KHMER_STAR_VOICES[0].pitchSemitones);
  const [voRate, setVoRate] = useState<number>(KHMER_STAR_VOICES[0].speakingRate);
  const [speakerA, setSpeakerA] = useState('តួឯកប្រុស');
  const [speakerB, setSpeakerB] = useState('តួឯកស្រី');
  const [voiceAId, setVoiceAId] = useState<string>(KHMER_STAR_VOICES[0].id);
  const [voiceBId, setVoiceBId] = useState<string>(KHMER_STAR_VOICES[1].id);
  const [lineA, setLineA] = useState('បងនៅចាំកន្លែងដើមជានិច្ច មិនថាពេលវេលាផ្លាស់ប្ដូរយ៉ាងណាទេ។');
  const [lineB, setLineB] = useState('អរគុណណាស់ |mhm| អូនក៏មិនដែលភ្លេចដែរ។');
  const [voLoading, setVoLoading] = useState(false);
  const [voError, setVoError] = useState<string | null>(null);

  // Voice Cloner state
  const [cloneName, setCloneName] = useState('');
  const [cloneNotes, setCloneNotes] = useState('');
  const [cloningLoading, setCloningLoading] = useState(false);
  const [cloneStatus, setCloneStatus] = useState<string | null>(null);
  const [cloneError, setCloneError] = useState<string | null>(null);
  const [isRecordingCloneSample, setIsRecordingCloneSample] = useState(false);
  const [cloneRecSec, setCloneRecSec] = useState(0);
  const cloneRecRef = useRef<MediaRecorder | null>(null);
  const cloneTimerRef = useRef<number | null>(null);

  // Transcribe state
  const [transcribing, setTranscribing] = useState(false);
  const [transcribeError, setTranscribeError] = useState<string | null>(null);

  // Score synth & SFX state
  const [selectedMood, setSelectedMood] = useState<AmbientScoreMood>('ancient_drone');
  const [scoreVol, setScoreVol] = useState(0.55);
  const [busySfxId, setBusySfxId] = useState<string | null>(null);

  // Live microphone recording state
  const [isRecordingMic, setIsRecordingMic] = useState(false);
  const [micSeconds, setMicSeconds] = useState(0);
  const [autoTranscribeMic, setAutoTranscribeMic] = useState(true);
  const [micError, setMicError] = useState<string | null>(null);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const micTimerRef = useRef<number | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);

  const handleSelectVoicePreset = (id: string) => {
    setSelectedVoiceId(id);
    const preset = findKhmerVoiceById(id, clonedVoices);
    if (preset) {
      setVoStyle(preset.stylePrompt);
      setVoPitch(preset.pitchSemitones);
      setVoRate(preset.speakingRate);
    }
  };

  const runVoiceCloneAnalysis = async (blob: Blob, mimeType: string) => {
    setCloningLoading(true);
    setCloneError(null);
    setCloneStatus(null);
    try {
      const base64Audio = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || '').split(',')[1] || '');
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
      const resp = await fetch('/api/audio/voice-clone', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          base64Audio,
          mimeType,
          profileName: cloneName.trim(),
          referenceNotes: cloneNotes.trim(),
          language,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Voice clone analysis failed.');

      const newProfile: KhmerVoicePreset = {
        id: `clone_${Date.now()}`,
        nameKm: data.suggestedNameKm || cloneName.trim() || 'សំឡេង Clone ថ្មី',
        nameEn: data.suggestedNameEn || cloneName.trim() || 'Cloned Voice',
        category: 'cloned',
        baseVoice: data.matchedBaseVoice || 'Charon',
        stylePrompt: data.voiceDesignStyle,
        pitchSemitones: Number(data.pitchShiftSemitones) || 0,
        speakingRate: Number(data.speakingRate) || 1,
        summaryKm: data.summaryKm || 'សំឡេង Clone ពីគំរូដើម',
        summaryEn: data.summaryEn || 'Cloned vocal profile',
        isCloned: true,
        createdAt: new Date().toISOString(),
      };
      const updatedList = saveClonedVoice(newProfile);
      setClonedVoices(updatedList);
      setSelectedVoiceId(newProfile.id);
      setVoStyle(newProfile.stylePrompt);
      setVoPitch(newProfile.pitchSemitones);
      setVoRate(newProfile.speakingRate);
      setCloneName('');
      setCloneNotes('');
      setCloneStatus(
        language === 'km'
          ? `បាន Clone "${newProfile.nameKm}" រួចរាល់! សាកល្បងវាយអត្ថបទខាងក្រោម។`
          : `Cloned "${newProfile.nameEn}"! Generate speech below.`
      );
    } catch (err) {
      setCloneError(err instanceof Error ? err.message : 'Unable to clone voice sample.');
    } finally {
      setCloningLoading(false);
    }
  };

  const handleCloneFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    void runVoiceCloneAnalysis(file, file.type || 'audio/mp3');
  };

  const toggleCloneMicSample = async () => {
    if (isRecordingCloneSample) {
      cloneRecRef.current?.stop();
      setIsRecordingCloneSample(false);
      if (cloneTimerRef.current) {
        window.clearInterval(cloneTimerRef.current);
        cloneTimerRef.current = null;
      }
      return;
    }
    setCloneError(null);
    setCloneStatus(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const mime = rec.mimeType || 'audio/webm';
        const blob = new Blob(chunks, { type: mime });
        setCloneRecSec(0);
        void runVoiceCloneAnalysis(blob, mime);
      };
      cloneRecRef.current = rec;
      rec.start();
      setIsRecordingCloneSample(true);
      setCloneRecSec(0);
      cloneTimerRef.current = window.setInterval(() => {
        setCloneRecSec((s) => s + 1);
      }, 1000);
    } catch (err) {
      setCloneError(err instanceof Error ? err.message : 'Microphone access denied.');
    }
  };

  const toggleMicRecording = async () => {
    if (isRecordingMic) {
      mediaRecRef.current?.stop();
      setIsRecordingMic(false);
      if (micTimerRef.current) {
        window.clearInterval(micTimerRef.current);
        micTimerRef.current = null;
      }
      return;
    }

    setMicError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      const startedAt = Date.now();

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const mime = recorder.mimeType || 'audio/webm';
        const blob = new Blob(chunks, { type: mime });
        const storedUrl = await saveBlobToMediaStore(blob, `mic-${Date.now()}`);
        const durSec = Math.max(1.5, Number(((Date.now() - startedAt) / 1000).toFixed(1)));
        const startAt = currentTime;
        onAddAudioClip({
          id: `mic-${Date.now()}`,
          track: 'A1',
          title: language === 'km' ? `ថតផ្ទាល់ (${durSec}s)` : `Mic VO (${durSec}s)`,
          sourceType: 'mic',
          audioUrl: storedUrl,
          startTimeSec: startAt,
          durationSec: durSec,
          volume: 1.0,
        });
        setMicSeconds(0);

        if (autoTranscribeMic) {
          const reader = new FileReader();
          reader.onload = async () => {
            try {
              const base64Audio = String(reader.result || '').split(',')[1] || '';
              if (!base64Audio) return;
              const resp = await fetch('/api/audio/smart-captions', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  base64Audio,
                  mimeType: mime,
                  durationSec: durSec,
                  language,
                }),
              });
              const data = await resp.json();
              const segs: Array<{ startOffsetSec: number; endOffsetSec: number; text: string }> =
                Array.isArray(data.segments) ? data.segments : [];
              if (resp.ok && segs.length > 0) {
                onAddSubtitlesBatch(
                  segs.map((s, idx) => ({
                    id: `sub-mic-${Date.now()}-${idx}`,
                    startTimeSec: Number((startAt + s.startOffsetSec).toFixed(1)),
                    endTimeSec: Number((startAt + s.endOffsetSec).toFixed(1)),
                    text: s.text,
                  }))
                );
              } else if (resp.ok && data.transcript) {
                onAddSubtitle({
                  id: `sub-mic-${Date.now()}`,
                  startTimeSec: Number(startAt.toFixed(1)),
                  endTimeSec: Number((startAt + durSec).toFixed(1)),
                  text: data.transcript,
                });
              }
            } catch {
              // Silent fallback if transcription fails
            }
          };
          reader.readAsDataURL(blob);
        }
      };

      mediaRecRef.current = recorder;
      recorder.start();
      setIsRecordingMic(true);
      setMicSeconds(0);
      micTimerRef.current = window.setInterval(() => {
        setMicSeconds((s) => s + 1);
      }, 1000);
    } catch (err) {
      setMicError(
        err instanceof Error
          ? err.message
          : 'Microphone access denied. Check browser permissions.'
      );
    }
  };

  const handleImportMedia = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    files.forEach(async (file, idx) => {
      const uniqueSuffix = `${Date.now()}-${idx}`;
      const tempObjUrl = URL.createObjectURL(file);
      const persistedUrl = await saveBlobToMediaStore(file, `media-${uniqueSuffix}`);

      if (file.type.startsWith('audio/')) {
        const audioEl = new Audio(tempObjUrl);
        audioEl.onloadedmetadata = () => {
          onAddAudioClip({
            id: `audio-${uniqueSuffix}`,
            track: 'A1',
            title: file.name,
            sourceType: 'upload',
            audioUrl: persistedUrl,
            startTimeSec: currentTime,
            durationSec: Math.max(2, Number((audioEl.duration || 6).toFixed(1))),
            volume: 0.9,
          });
          URL.revokeObjectURL(tempObjUrl);
        };
      } else if (file.type.startsWith('video/')) {
        const videoEl = document.createElement('video');
        videoEl.src = tempObjUrl;
        videoEl.onloadedmetadata = () => {
          const naturalDur = Math.max(2, Number((videoEl.duration || 5).toFixed(1)));
          onAddShot({
            id: `clip-${uniqueSuffix}`,
            title: file.name.replace(/\.[^/.]+$/, ''),
            slugline: 'IMPORTED FOOTAGE',
            mediaType: 'video',
            mediaUrl: persistedUrl,
            durationSec: Math.min(120, naturalDur),
            sourceDurationSec: naturalDur,
            trimStartSec: 0,
            playbackRate: 1,
            videoVolume: 1,
            videoMuted: false,
            fitMode: 'cover',
            shotSize: 'MS',
            lens: 'Original',
            cameraMove: 'static',
            motionIntensity: 0,
            transitionIn: 'crossfade',
            transitionDurationSec: 0.5,
            lighting: 'Captured On Set',
            dialogue: '',
            titleOverlay: '',
            titlePosition: 'none',
            visualPrompt: file.name,
            grade: { lut: 'rec709', ...LUT_PRESETS.rec709.grade },
          });
          URL.revokeObjectURL(tempObjUrl);
        };
      } else if (file.type.startsWith('image/')) {
        URL.revokeObjectURL(tempObjUrl);
        onAddShot({
          id: `clip-${uniqueSuffix}`,
          title: file.name.replace(/\.[^/.]+$/, ''),
          slugline: 'IMPORTED STILL',
          mediaType: 'image',
          mediaUrl: persistedUrl,
          durationSec: 4.5,
          trimStartSec: 0,
          fitMode: 'cover',
          shotSize: 'WS',
          lens: '35mm',
          cameraMove: 'dolly_in',
          motionIntensity: 55,
          transitionIn: 'crossfade',
          transitionDurationSec: 0.6,
          lighting: 'Imported Frame',
          dialogue: '',
          titleOverlay: '',
          titlePosition: 'none',
          visualPrompt: file.name,
          grade: { lut: 'rec709', ...LUT_PRESETS.rec709.grade },
        });
      } else {
        URL.revokeObjectURL(tempObjUrl);
      }
    });
    e.target.value = '';
  };

  const handleGenerateVo = async () => {
    setVoLoading(true);
    setVoError(null);
    try {
      const activePreset = findKhmerVoiceById(selectedVoiceId, clonedVoices);
      const voiceAPreset = findKhmerVoiceById(voiceAId, clonedVoices);
      const voiceBPreset = findKhmerVoiceById(voiceBId, clonedVoices);

      const resp = await fetch('/api/audio/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: voMode,
          text: voText,
          style: voStyle || activePreset?.stylePrompt,
          voiceName: activePreset?.baseVoice || 'Charon',
          useVoiceDesign: true,
          speakerA,
          speakerB,
          voiceA: voiceAPreset?.baseVoice || 'Charon',
          voiceB: voiceBPreset?.baseVoice || 'Kore',
          lineA,
          lineB,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Voiceover generation failed.');
      }

      const pitchVal = voMode === 'single' ? voPitch : 0;
      const rateVal = voMode === 'single' ? voRate : 1;
      const shaped = await shapeVoiceAudioDataUrl(data.audioDataUrl, pitchVal, rateVal);

      const wavBlob = await (await fetch(shaped.audioDataUrl)).blob();
      const persistedUrl = await saveBlobToMediaStore(wavBlob, `vo-${Date.now()}`);

      const voiceLabel =
        voMode === 'dialogue'
          ? `${speakerA} & ${speakerB}`
          : activePreset
          ? language === 'km'
            ? activePreset.nameKm
            : activePreset.nameEn
          : 'Voice AI';

      onAddAudioClip({
        id: `vo-${Date.now()}`,
        track: 'A1',
        title: `VO · ${voiceLabel}`,
        sourceType: 'tts',
        audioUrl: persistedUrl,
        startTimeSec: currentTime,
        durationSec: Math.max(1.5, shaped.durationSec),
        volume: 0.95,
      });
    } catch (err) {
      setVoError(err instanceof Error ? err.message : 'Unable to generate voiceover.');
    } finally {
      setVoLoading(false);
    }
  };

  const handleTranscribeUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setTranscribing(true);
    setTranscribeError(null);
    try {
      const objUrl = URL.createObjectURL(file);
      const audioDur = await new Promise<number>((resolve) => {
        const a = new Audio(objUrl);
        a.onloadedmetadata = () => resolve(Math.max(2, a.duration || 6));
        a.onerror = () => resolve(Math.max(4, totalDuration || 6));
      });
      URL.revokeObjectURL(objUrl);

      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const res = String(reader.result || '');
          resolve(res.split(',')[1] || '');
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

      const resp = await fetch('/api/audio/smart-captions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          base64Audio: base64,
          mimeType: file.type || 'audio/mp3',
          durationSec: audioDur,
          language,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Smart caption transcription failed.');
      }
      const segs: Array<{ startOffsetSec: number; endOffsetSec: number; text: string }> =
        Array.isArray(data.segments) ? data.segments : [];
      if (segs.length > 0) {
        onAddSubtitlesBatch(
          segs.map((s, idx) => ({
            id: `sub-smart-${Date.now()}-${idx}`,
            startTimeSec: Number((currentTime + s.startOffsetSec).toFixed(1)),
            endTimeSec: Number((currentTime + s.endOffsetSec).toFixed(1)),
            text: s.text,
          }))
        );
      } else if (data.transcript) {
        onAddSubtitle({
          id: `sub-${Date.now()}`,
          startTimeSec: currentTime,
          endTimeSec: currentTime + audioDur,
          text: data.transcript,
        });
      }
    } catch (err) {
      setTranscribeError(err instanceof Error ? err.message : 'Unable to transcribe audio.');
    } finally {
      setTranscribing(false);
      e.target.value = '';
    }
  };

  return (
    <aside className="w-[272px] bg-[#101217] flex flex-col shrink-0 min-h-0">
      {/* Sub-navigation */}
      <div className="p-2.5 border-b border-white/8 flex items-center gap-1 bg-[#12151B] shrink-0">
        <button
          type="button"
          onClick={() => setSubTab('media')}
          className={`flex-1 py-1.5 px-2 text-xs font-medium rounded flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
            subTab === 'media'
              ? 'bg-[#20242E] text-amber-300'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <FolderOpen className="w-3.5 h-3.5 shrink-0" />
          <span>{language === 'km' ? 'មេឌៀ' : 'Media'}</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('voice')}
          className={`flex-1 py-1.5 px-2 text-xs font-medium rounded flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
            subTab === 'voice'
              ? 'bg-[#20242E] text-amber-300'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Mic className="w-3.5 h-3.5 shrink-0" />
          <span>{language === 'km' ? 'សំឡេង' : 'Voice'}</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('score')}
          className={`flex-1 py-1.5 px-2 text-xs font-medium rounded flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
            subTab === 'score'
              ? 'bg-[#20242E] text-amber-300'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Music className="w-3.5 h-3.5 shrink-0" />
          <span>{language === 'km' ? 'ភ្លេង & SFX' : 'Audio FX'}</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {subTab === 'media' && (
          <>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="video/*,image/*,audio/*"
              onChange={handleImportMedia}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full py-2 px-3 rounded-md border border-dashed border-white/18 hover:border-amber-400/60 bg-[#151820] text-xs font-medium text-zinc-200 flex items-center justify-center gap-2 transition-colors"
            >
              <Upload className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>{t.importMedia}</span>
            </button>

            <div className="pt-2">
              <div className="rounded-md border border-white/8 bg-[#12151C] p-4 text-center space-y-2">
                <Film className="w-5 h-5 text-zinc-500 mx-auto" />
                <div className="text-xs font-medium text-zinc-300">
                  {language === 'km' ? 'មិនទាន់មានឯកសារមេឌាទេ' : 'No media loaded yet'}
                </div>
                <p className="text-[11px] leading-relaxed text-zinc-500">
                  {language === 'km'
                    ? 'ផ្ទុកវីដេអូ រូបភាព ឬសំឡេងផ្ទាល់ខ្លួនរបស់អ្នក ដើម្បីចាប់ផ្ដើមកាត់ត។'
                    : 'Upload your own video clips, images, or audio files to start editing.'}
                </p>
              </div>
            </div>
          </>
        )}

        {subTab === 'voice' && (
          <div className="space-y-3">
            {/* AI Voice Cloner Card (Clone any Cambodian Star / Custom Voice) */}
            <div className="rounded-lg border border-amber-400/25 bg-[#151821] p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-300">
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>{language === 'km' ? 'Clone សំឡេងតារាខ្មែរ / ផ្ទាល់ខ្លួន' : 'AI Voice Cloner'}</span>
                </div>
                {isRecordingCloneSample && (
                  <span className="font-mono-tc text-[10px] text-red-400 tabular-nums">
                    {cloneRecSec}s
                  </span>
                )}
              </div>

              <input
                type="text"
                value={cloneName}
                onChange={(e) => setCloneName(e.target.value)}
                placeholder={language === 'km' ? 'ឈ្មោះតារា ឬ ម្ចាស់សំឡេង...' : 'Actor / speaker name...'}
                className="w-full bg-[#0E1015] border border-white/10 rounded px-2 py-1 text-[11px] text-zinc-100 placeholder:text-zinc-500"
              />
              <input
                type="text"
                value={cloneNotes}
                onChange={(e) => setCloneNotes(e.target.value)}
                placeholder={language === 'km' ? 'ស្ទីលសម្ដែង (ឧ. កំប្លែង / ទឹកភ្នែក / ស្ពត)' : 'Delivery hint (e.g. comedy, drama)'}
                className="w-full bg-[#0E1015] border border-white/10 rounded px-2 py-1 text-[11px] text-zinc-100 placeholder:text-zinc-500"
              />

              <input
                ref={cloneFileInputRef}
                type="file"
                accept="audio/*,video/*"
                onChange={handleCloneFileUpload}
                className="hidden"
              />
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={cloningLoading || isRecordingCloneSample}
                  onClick={() => cloneFileInputRef.current?.click()}
                  className="py-1.5 px-2 rounded bg-[#202430] hover:bg-[#292F3F] border border-white/10 text-[11px] text-zinc-100 flex items-center justify-center gap-1 whitespace-nowrap disabled:opacity-50"
                >
                  {cloningLoading && !isRecordingCloneSample ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Upload className="w-3 h-3 text-amber-400" />
                  )}
                  <span>{language === 'km' ? 'បញ្ចូលសំឡេង' : 'Upload Sample'}</span>
                </button>
                <button
                  type="button"
                  disabled={cloningLoading}
                  onClick={toggleCloneMicSample}
                  className={`py-1.5 px-2 rounded border text-[11px] flex items-center justify-center gap-1 whitespace-nowrap disabled:opacity-50 ${
                    isRecordingCloneSample
                      ? 'bg-red-500/20 border-red-400 text-red-200'
                      : 'bg-[#202430] hover:bg-[#292F3F] border-white/10 text-zinc-100'
                  }`}
                >
                  {isRecordingCloneSample ? (
                    <Square className="w-3 h-3 fill-current" />
                  ) : (
                    <Mic className="w-3 h-3 text-emerald-400" />
                  )}
                  <span>
                    {isRecordingCloneSample
                      ? language === 'km'
                        ? 'វិភាគ Clone'
                        : 'Stop & Clone'
                      : language === 'km'
                      ? 'ថតគំរូ 5s'
                      : 'Record 5s'}
                  </span>
                </button>
              </div>

              {cloneStatus && (
                <div className="text-[10px] text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 rounded px-2 py-1 leading-snug">
                  {cloneStatus}
                </div>
              )}
              {cloneError && (
                <div className="text-[10px] text-red-200 bg-red-950/60 border border-red-500/30 rounded px-2 py-1 leading-snug">
                  {cloneError}
                </div>
              )}

              {clonedVoices.length > 0 && (
                <div className="pt-1 border-t border-white/8 space-y-1 max-h-24 overflow-y-auto">
                  {clonedVoices.map((cv) => (
                    <div
                      key={cv.id}
                      className={`flex items-center justify-between gap-1.5 px-2 py-1 rounded text-[10px] cursor-pointer ${
                        selectedVoiceId === cv.id
                          ? 'bg-amber-400/15 text-amber-200 border border-amber-400/35'
                          : 'bg-[#0E1015] text-zinc-300 border border-white/5 hover:border-white/15'
                      }`}
                      onClick={() => handleSelectVoicePreset(cv.id)}
                    >
                      <span className="truncate font-medium">
                        {language === 'km' ? cv.nameKm : cv.nameEn}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const next = deleteClonedVoice(cv.id);
                          setClonedVoices(next);
                          if (selectedVoiceId === cv.id) {
                            handleSelectVoicePreset(KHMER_STAR_VOICES[0].id);
                          }
                        }}
                        className="text-zinc-500 hover:text-red-400 shrink-0"
                        title="Delete cloned voice"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="text-xs font-medium text-zinc-200">{t.voiceoverStudio}</div>
            <div className="flex items-center gap-1 p-1 bg-[#161922] rounded-md border border-white/8">
              <button
                type="button"
                onClick={() => setVoMode('single')}
                className={`flex-1 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                  voMode === 'single' ? 'bg-amber-400 text-zinc-950' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {language === 'km' ? 'អ្នកនិទានរឿង ១' : 'Single Narrator'}
              </button>
              <button
                type="button"
                onClick={() => setVoMode('dialogue')}
                className={`flex-1 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                  voMode === 'dialogue' ? 'bg-amber-400 text-zinc-950' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {language === 'km' ? 'សន្ទនា ២ នាក់' : 'Dual Dialogue'}
              </button>
            </div>

            {voMode === 'single' ? (
              <div className="space-y-2.5">
                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">
                    {language === 'km' ? 'សំឡេងតារាខ្មែរ និង Clone' : 'Khmer Star / Cloned Voice'}
                  </label>
                  <select
                    value={selectedVoiceId}
                    onChange={(e) => handleSelectVoicePreset(e.target.value)}
                    className="w-full bg-[#161922] border border-white/10 rounded px-2.5 py-1.5 text-xs text-zinc-100"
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
                    <optgroup label={language === 'km' ? 'តារា និង តួអង្គភាពយន្តខ្មែរ' : 'Cambodian Star Presets'}>
                      {KHMER_STAR_VOICES.map((v) => (
                        <option key={v.id} value={v.id}>
                          {language === 'km' ? v.nameKm : v.nameEn}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                  {(() => {
                    const active = findKhmerVoiceById(selectedVoiceId, clonedVoices);
                    if (!active) return null;
                    return (
                      <p className="text-[10px] text-zinc-500 mt-1 leading-snug">
                        {language === 'km' ? active.summaryKm : active.summaryEn}
                      </p>
                    );
                  })()}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <div className="flex justify-between text-[10px] text-zinc-400 mb-0.5">
                      <span>{language === 'km' ? 'កម្ពស់សំឡេង' : 'Pitch'}</span>
                      <span className="font-mono-tc tabular-nums">
                        {voPitch > 0 ? `+${voPitch.toFixed(1)}` : voPitch.toFixed(1)} st
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-4}
                      max={4}
                      step={0.5}
                      value={voPitch}
                      onChange={(e) => setVoPitch(Number(e.target.value))}
                      className="w-full"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[10px] text-zinc-400 mb-0.5">
                      <span>{language === 'km' ? 'ល្បឿននិយាយ' : 'Speed'}</span>
                      <span className="font-mono-tc tabular-nums">{voRate.toFixed(2)}x</span>
                    </div>
                    <input
                      type="range"
                      min={0.85}
                      max={1.2}
                      step={0.02}
                      value={voRate}
                      onChange={(e) => setVoRate(Number(e.target.value))}
                      className="w-full"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">
                    {language === 'km' ? 'អត្ថបទពណ៌នា' : 'Narration Script'}
                  </label>
                  <textarea
                    rows={3}
                    value={voText}
                    onChange={(e) => setVoText(e.target.value)}
                    className="w-full bg-[#161922] border border-white/10 rounded p-2 text-xs text-zinc-100 resize-none focus:outline-none focus:border-amber-400/50"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">
                    {language === 'km' ? 'ការដឹកនាំអារម្មណ៍សំឡេង' : 'Voice Directing Style'}
                  </label>
                  <input
                    type="text"
                    value={voStyle}
                    onChange={(e) => setVoStyle(e.target.value)}
                    className="w-full bg-[#161922] border border-white/10 rounded px-2.5 py-1.5 text-xs text-zinc-100"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-1.5">
                  <div className="space-y-1">
                    <input
                      type="text"
                      value={speakerA}
                      onChange={(e) => setSpeakerA(e.target.value)}
                      placeholder="Speaker A"
                      className="w-full bg-[#161922] border border-white/10 rounded px-2 py-1 text-xs text-zinc-100"
                    />
                    <select
                      value={voiceAId}
                      onChange={(e) => setVoiceAId(e.target.value)}
                      className="w-full bg-[#161922] border border-white/10 rounded px-1.5 py-1 text-[10px] text-zinc-300"
                    >
                      {[...clonedVoices, ...KHMER_STAR_VOICES].map((v) => (
                        <option key={v.id} value={v.id}>
                          {language === 'km' ? v.nameKm : v.nameEn}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <input
                      type="text"
                      value={speakerB}
                      onChange={(e) => setSpeakerB(e.target.value)}
                      placeholder="Speaker B"
                      className="w-full bg-[#161922] border border-white/10 rounded px-2 py-1 text-xs text-zinc-100"
                    />
                    <select
                      value={voiceBId}
                      onChange={(e) => setVoiceBId(e.target.value)}
                      className="w-full bg-[#161922] border border-white/10 rounded px-1.5 py-1 text-[10px] text-zinc-300"
                    >
                      {[...clonedVoices, ...KHMER_STAR_VOICES].map((v) => (
                        <option key={v.id} value={v.id}>
                          {language === 'km' ? v.nameKm : v.nameEn}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <textarea
                  rows={2}
                  value={lineA}
                  onChange={(e) => setLineA(e.target.value)}
                  className="w-full bg-[#161922] border border-white/10 rounded p-2 text-xs text-zinc-100 resize-none"
                />
                <textarea
                  rows={2}
                  value={lineB}
                  onChange={(e) => setLineB(e.target.value)}
                  className="w-full bg-[#161922] border border-white/10 rounded p-2 text-xs text-zinc-100 resize-none"
                />
              </div>
            )}

            <button
              type="button"
              onClick={handleGenerateVo}
              disabled={voLoading}
              className="w-full py-2 px-3 bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-zinc-950 rounded-md text-xs font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              {voLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mic className="w-3.5 h-3.5" />}
              <span>
                {voLoading
                  ? language === 'km'
                    ? 'កំពុងបង្កើតសំឡេង...'
                    : 'Generating Audio...'
                  : language === 'km'
                  ? 'បង្កើត និងដាក់លើ A1'
                  : 'Generate & Add to A1'}
              </span>
            </button>

            {voError && (
              <div className="p-2 rounded bg-red-950/60 border border-red-500/30 text-[11px] text-red-200">
                {voError}
              </div>
            )}

            {/* Live Microphone Voiceover Recorder */}
            <div className="pt-3 border-t border-white/8 space-y-2">
              <div className="text-xs font-medium text-zinc-300 flex items-center justify-between">
                <span>{language === 'km' ? 'ថតសំឡេងផ្ទាល់ពីមីក្រូហ្វូន' : 'Live Mic Voiceover'}</span>
                {isRecordingMic && (
                  <span className="font-mono-tc text-[11px] text-red-400">
                    REC {String(Math.floor(micSeconds / 60)).padStart(2, '0')}:
                    {String(micSeconds % 60).padStart(2, '0')}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={toggleMicRecording}
                className={`w-full py-1.5 px-3 rounded text-xs font-medium flex items-center justify-center gap-2 border transition-colors ${
                  isRecordingMic
                    ? 'bg-red-500/20 border-red-400 text-red-200 hover:bg-red-500/30'
                    : 'bg-[#181B24] hover:bg-zinc-800 border-white/10 text-zinc-200'
                }`}
              >
                {isRecordingMic ? <Square className="w-3.5 h-3.5 fill-current" /> : <Mic className="w-3.5 h-3.5 text-amber-400" />}
                <span>
                  {isRecordingMic
                    ? language === 'km'
                      ? 'បញ្ឈប់ និងដាក់លើ A1'
                      : 'Stop & Add to A1'
                    : language === 'km'
                    ? 'ចាប់ផ្ដើមថតសំឡេងផ្ទាល់'
                    : 'Record Mic Voiceover'}
                </span>
              </button>
              <label className="flex items-center gap-2 text-[11px] text-zinc-400 cursor-pointer pt-0.5">
                <input
                  type="checkbox"
                  checked={autoTranscribeMic}
                  onChange={(e) => setAutoTranscribeMic(e.target.checked)}
                  className="rounded border-white/20 bg-[#161922] accent-amber-400"
                />
                <span>
                  {language === 'km'
                    ? 'បំប្លែងសំឡេងថតទៅជាអក្សររត់ (S1) ស្វ័យប្រវត្តិ'
                    : 'Auto-transcribe mic to Subtitles (S1)'}
                </span>
              </label>
              {micError && (
                <div className="p-2 rounded bg-red-950/60 border border-red-500/30 text-[11px] text-red-200">
                  {micError}
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-white/8 space-y-2">
              <div className="text-xs font-medium text-zinc-300 flex items-center gap-1.5">
                <Captions className="w-3.5 h-3.5 text-zinc-400" />
                <span>{language === 'km' ? 'ដកស្រង់អក្សររត់ពីសំឡេង' : 'Audio to Subtitles (S1)'}</span>
              </div>
              <input
                ref={transcribeInputRef}
                type="file"
                accept="audio/*"
                onChange={handleTranscribeUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => transcribeInputRef.current?.click()}
                disabled={transcribing}
                className="w-full py-1.5 px-3 bg-[#181B24] hover:bg-zinc-800 border border-white/10 rounded text-xs text-zinc-200 flex items-center justify-center gap-2"
              >
                {transcribing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                <span>{language === 'km' ? 'បញ្ចូលឯកសារសំឡេងដើម្បីបំប្លែង' : 'Transcribe Audio File'}</span>
              </button>
              {transcribeError && (
                <div className="p-2 rounded bg-red-950/60 border border-red-500/30 text-[11px] text-red-200">
                  {transcribeError}
                </div>
              )}
            </div>
          </div>
        )}

        {subTab === 'score' && (
          <div className="space-y-4">
            {/* Pro Sound FX WAV Library */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-amber-300">
                  {language === 'km' ? 'សំឡេង Sound FX (WAV)' : 'Pro Sound FX Library'}
                </span>
                <span className="text-[10px] font-mono-tc text-zinc-500">A2</span>
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                {SOUND_FX_LIBRARY.map((sfx: SoundFxPreset) => {
                  const isBusy = busySfxId === sfx.id;
                  return (
                    <div
                      key={sfx.id}
                      className="px-2.5 py-2 rounded border border-white/8 bg-[#151821] flex items-center justify-between gap-2"
                    >
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={async () => {
                          setBusySfxId(sfx.id);
                          try {
                            const { wavBlob } = await generateSfxWavBlob(sfx.id);
                            const url = URL.createObjectURL(wavBlob);
                            const audio = new Audio(url);
                            audio.onended = () => URL.revokeObjectURL(url);
                            void audio.play().catch(() => {});
                          } finally {
                            setBusySfxId(null);
                          }
                        }}
                        className="text-left min-w-0 flex-1 hover:text-amber-200 transition-colors"
                        title={language === 'km' ? 'ចុចដើម្បីស្ដាប់សាកល្បង' : 'Preview Sound FX'}
                      >
                        <div className="text-[11px] font-medium text-zinc-200 truncate">
                          {language === 'km' ? sfx.nameKm : sfx.nameEn}
                        </div>
                        <div className="text-[10px] font-mono-tc text-zinc-500 tabular-nums">
                          {language === 'km' ? sfx.categoryKm : sfx.categoryEn} · {sfx.durationSec.toFixed(1)}s
                        </div>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={async () => {
                          setBusySfxId(sfx.id);
                          try {
                            const { wavBlob, durationSec } = await generateSfxWavBlob(sfx.id);
                            const storedUrl = await saveBlobToMediaStore(wavBlob, `sfx-${sfx.id}-${Date.now()}`);
                            onAddAudioClip({
                              id: `sfx-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                              track: 'A2',
                              title: `SFX · ${language === 'km' ? sfx.nameKm : sfx.nameEn}`,
                              sourceType: 'upload',
                              audioUrl: storedUrl,
                              startTimeSec: Number(currentTime.toFixed(1)),
                              durationSec,
                              volume: 0.9,
                            });
                          } finally {
                            setBusySfxId(null);
                          }
                        }}
                        className="px-2 py-1 rounded bg-amber-400/15 hover:bg-amber-400 hover:text-zinc-950 border border-amber-400/35 text-amber-300 text-[10px] font-semibold flex items-center gap-1 shrink-0 transition-colors"
                        title={language === 'km' ? 'បញ្ចូលទៅ Track A2 ត្រង់ Playhead' : 'Insert at Playhead (A2)'}
                      >
                        {isBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />}
                        <span>A2</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="pt-3 border-t border-white/8 space-y-2.5">
              <div className="text-xs font-medium text-zinc-200">{t.scoreSynth}</div>
              <p className="text-[11px] text-zinc-400 leading-relaxed">
                {language === 'km'
                  ? 'សំយោគភ្លេងបរិយាកាសភាពយន្តផ្ទាល់ដោយ Web Audio Engine ដាក់លើ Track A2។'
                  : 'Synthesize real-time atmospheric cinema soundbeds directly on Track A2.'}
              </p>
              <div className="space-y-1.5">
                {(
                  [
                    { id: 'ancient_drone', label: 'Ancient Horizon Drone', desc: 'Deep resonant D-minor pad' },
                    { id: 'noir_rain', label: 'Nocturnal Rain Ambience', desc: 'Filtered city rainfall texture' },
                    { id: 'tension_pulse', label: 'Thriller Tension Pulse', desc: 'Sub bass + rhythmic sonar' },
                    { id: 'horizon_strings', label: 'Horizon Fifths', desc: 'Warm sustained open harmonics' },
                    { id: 'none', label: 'Mute Score Track', desc: 'Remove ambient synth' },
                  ] as Array<{ id: AmbientScoreMood; label: string; desc: string }>
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setSelectedMood(m.id);
                      onSetAmbientScore(m.id, scoreVol);
                    }}
                    className={`w-full text-left px-3 py-2 rounded border transition-colors ${
                      selectedMood === m.id
                        ? 'bg-amber-400/12 border-amber-400/50 text-amber-200'
                        : 'bg-[#161922] border-white/8 text-zinc-300 hover:border-white/20'
                    }`}
                  >
                    <div className="text-xs font-medium">{m.label}</div>
                    <div className="text-[10px] text-zinc-500">{m.desc}</div>
                  </button>
                ))}
              </div>
              <div>
                <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
                  <span>{language === 'km' ? 'កម្រិតសំឡេងភ្លេង' : 'Score Volume'}</span>
                  <span className="font-mono-tc">{Math.round(scoreVol * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={scoreVol}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setScoreVol(v);
                    onSetAmbientScore(selectedMood, v);
                  }}
                  className="w-full"
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
