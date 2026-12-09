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
} from 'lucide-react';
import {
  AmbientScoreMood,
  AudioTrackClip,
  Language,
  ShotClip,
  SubtitleCue,
} from '../types/cinema';
import { LUT_PRESETS, STARTER_STILLS } from '../data/starterProject';
import { TRANSLATIONS } from '../i18n/translations';

interface MediaBinPanelProps {
  language: Language;
  currentTime: number;
  totalDuration: number;
  onAddShot: (shot: ShotClip) => void;
  onAddAudioClip: (audio: AudioTrackClip) => void;
  onSetAmbientScore: (mood: AmbientScoreMood, volume: number) => void;
  onAddSubtitle: (cue: SubtitleCue) => void;
}

export const MediaBinPanel: React.FC<MediaBinPanelProps> = ({
  language,
  currentTime,
  totalDuration,
  onAddShot,
  onAddAudioClip,
  onSetAmbientScore,
  onAddSubtitle,
}) => {
  const t = TRANSLATIONS[language];
  const [subTab, setSubTab] = useState<'media' | 'voice' | 'score'>('media');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const transcribeInputRef = useRef<HTMLInputElement | null>(null);

  // Voiceover state
  const [voMode, setVoMode] = useState<'single' | 'dialogue'>('single');
  const [voText, setVoText] = useState(
    'At dawn, the ancient stones remember every story the wind carries.'
  );
  const [voVoice, setVoVoice] = useState('Charon');
  const [voStyle, setVoStyle] = useState('Deep cinematic documentary narrator, calm and resonant');
  const [speakerA, setSpeakerA] = useState('Director');
  const [speakerB, setSpeakerB] = useState('Archivist');
  const [lineA, setLineA] = useState('Did you find the lost 35mm reel in the vault?');
  const [lineB, setLineB] = useState('Yes, |mhm| it was waiting right beside the amber lens.');
  const [voLoading, setVoLoading] = useState(false);
  const [voError, setVoError] = useState<string | null>(null);

  // Transcribe state
  const [transcribing, setTranscribing] = useState(false);
  const [transcribeError, setTranscribeError] = useState<string | null>(null);

  // Score synth state
  const [selectedMood, setSelectedMood] = useState<AmbientScoreMood>('ancient_drone');
  const [scoreVol, setScoreVol] = useState(0.55);

  // Live microphone recording state
  const [isRecordingMic, setIsRecordingMic] = useState(false);
  const [micSeconds, setMicSeconds] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const micTimerRef = useRef<number | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);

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

      recorder.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        const url = URL.createObjectURL(blob);
        const durSec = Math.max(1.5, Number(((Date.now() - startedAt) / 1000).toFixed(1)));
        onAddAudioClip({
          id: `mic-${Date.now()}`,
          track: 'A1',
          title: language === 'km' ? `ថតផ្ទាល់ (${durSec}s)` : `Mic VO (${durSec}s)`,
          sourceType: 'mic',
          audioUrl: url,
          startTimeSec: currentTime,
          durationSec: durSec,
          volume: 1.0,
        });
        setMicSeconds(0);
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
    const file = e.target.files?.[0];
    if (!file) return;
    const objectUrl = URL.createObjectURL(file);

    if (file.type.startsWith('audio/')) {
      const audioEl = new Audio(objectUrl);
      audioEl.onloadedmetadata = () => {
        onAddAudioClip({
          id: `audio-${Date.now()}`,
          track: 'A1',
          title: file.name,
          sourceType: 'upload',
          audioUrl: objectUrl,
          startTimeSec: currentTime,
          durationSec: Math.max(2, Math.round(audioEl.duration || 6)),
          volume: 0.9,
        });
      };
    } else if (file.type.startsWith('video/')) {
      const videoEl = document.createElement('video');
      videoEl.src = objectUrl;
      videoEl.onloadedmetadata = () => {
        onAddShot({
          id: `clip-${Date.now()}`,
          title: file.name.replace(/\.[^/.]+$/, ''),
          slugline: 'IMPORTED FOOTAGE',
          mediaType: 'video',
          mediaUrl: objectUrl,
          durationSec: Math.min(15, Math.max(2, Math.round(videoEl.duration || 5))),
          trimStartSec: 0,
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
      };
    } else if (file.type.startsWith('image/')) {
      onAddShot({
        id: `clip-${Date.now()}`,
        title: file.name.replace(/\.[^/.]+$/, ''),
        slugline: 'IMPORTED STILL',
        mediaType: 'image',
        mediaUrl: objectUrl,
        durationSec: 4.5,
        trimStartSec: 0,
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
    }
    e.target.value = '';
  };

  const handleGenerateVo = async () => {
    setVoLoading(true);
    setVoError(null);
    try {
      const resp = await fetch('/api/audio/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: voMode,
          text: voText,
          style: voStyle,
          voiceName: voVoice,
          speakerA,
          speakerB,
          voiceA: 'Charon',
          voiceB: 'Kore',
          lineA,
          lineB,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Voiceover generation failed.');
      }
      const audioEl = new Audio(data.audioDataUrl);
      audioEl.onloadedmetadata = () => {
        onAddAudioClip({
          id: `vo-${Date.now()}`,
          track: 'A1',
          title: voMode === 'dialogue' ? `${speakerA} & ${speakerB}` : `VO · ${voVoice}`,
          sourceType: 'tts',
          audioUrl: data.audioDataUrl,
          startTimeSec: currentTime,
          durationSec: Math.max(2, Number((audioEl.duration || 5).toFixed(1))),
          volume: 0.95,
        });
      };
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
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const res = String(reader.result || '');
          resolve(res.split(',')[1] || '');
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

      const resp = await fetch('/api/audio/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          base64Audio: base64,
          mimeType: file.type || 'audio/mp3',
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Transcription failed.');
      }
      if (data.transcript) {
        onAddSubtitle({
          id: `sub-${Date.now()}`,
          startTimeSec: currentTime,
          endTimeSec: Math.min(Math.max(totalDuration, currentTime + 4), currentTime + 4.5),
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
          <span>{language === 'km' ? 'ភ្លេង' : 'Score'}</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {subTab === 'media' && (
          <>
            <input
              ref={fileInputRef}
              type="file"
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

            <div className="pt-1">
              <div className="text-[11px] font-medium text-zinc-400 mb-2">
                {language === 'km' ? 'ប្លង់រូបភាពភាពយន្តគំរូ' : 'Cinema Reference Stills'}
              </div>
              <div className="space-y-2">
                {STARTER_STILLS.map((still) => (
                  <div
                    key={still.id}
                    className="group rounded-md border border-white/8 bg-[#151820] overflow-hidden hover:border-white/20 transition-colors"
                  >
                    <div className="relative aspect-video bg-black">
                      <img
                        src={still.url}
                        alt={still.titleEn}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onAddShot({
                            id: `clip-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                            title: language === 'km' ? still.title : still.titleEn,
                            slugline: still.titleEn.toUpperCase(),
                            mediaType: 'image',
                            mediaUrl: still.url,
                            durationSec: 4.5,
                            trimStartSec: 0,
                            shotSize: still.shotSize,
                            lens: still.lens,
                            cameraMove: 'dolly_in',
                            motionIntensity: 55,
                            transitionIn: 'crossfade',
                            transitionDurationSec: 0.6,
                            lighting: 'Natural Cinema Grade',
                            dialogue: '',
                            titleOverlay: '',
                            titlePosition: 'none',
                            visualPrompt: still.titleEn,
                            grade: { lut: 'angkor_amber', ...LUT_PRESETS.angkor_amber.grade },
                          })
                        }
                        className="absolute bottom-2 right-2 px-2 py-1 rounded bg-amber-400 text-zinc-950 text-[11px] font-semibold flex items-center gap-1 opacity-95 hover:bg-amber-300 shadow"
                      >
                        <Plus className="w-3 h-3" />
                        <span>{t.addShot}</span>
                      </button>
                    </div>
                    <div className="px-2.5 py-2">
                      <div className="text-xs font-medium text-zinc-200 truncate">
                        {language === 'km' ? still.title : still.titleEn}
                      </div>
                      <div className="text-[11px] text-zinc-500 mt-0.5 font-mono-tc">
                        {still.shotSize} · {still.lens}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {subTab === 'voice' && (
          <div className="space-y-3">
            <div className="text-xs font-medium text-zinc-200">{t.voiceoverStudio}</div>
            <div className="flex items-center gap-1 p-1 bg-[#161922] rounded-md border border-white/8">
              <button
                type="button"
                onClick={() => setVoMode('single')}
                className={`flex-1 py-1 text-[11px] font-medium rounded transition-colors ${
                  voMode === 'single' ? 'bg-amber-400 text-zinc-950' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {language === 'km' ? 'អ្នកនិទានរឿង ១' : 'Single Narrator'}
              </button>
              <button
                type="button"
                onClick={() => setVoMode('dialogue')}
                className={`flex-1 py-1 text-[11px] font-medium rounded transition-colors ${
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
                    {language === 'km' ? 'ជ្រើសរើសសំឡេង' : 'Voice Persona'}
                  </label>
                  <select
                    value={voVoice}
                    onChange={(e) => setVoVoice(e.target.value)}
                    className="w-full bg-[#161922] border border-white/10 rounded px-2.5 py-1.5 text-xs text-zinc-100"
                  >
                    <option value="Charon">Charon · Deep Cinema</option>
                    <option value="Kore">Kore · Warm Dramatic</option>
                    <option value="Fenrir">Fenrir · Gritty Trailer</option>
                    <option value="Puck">Puck · Expressive Youth</option>
                    <option value="Zephyr">Zephyr · Poetic Calm</option>
                  </select>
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
                    {language === 'km' ? 'អារម្មណ៍សំឡេង' : 'Directing Style'}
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
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={speakerA}
                    onChange={(e) => setSpeakerA(e.target.value)}
                    placeholder="Speaker A"
                    className="bg-[#161922] border border-white/10 rounded px-2 py-1 text-xs text-zinc-100"
                  />
                  <input
                    type="text"
                    value={speakerB}
                    onChange={(e) => setSpeakerB(e.target.value)}
                    placeholder="Speaker B"
                    className="bg-[#161922] border border-white/10 rounded px-2 py-1 text-xs text-zinc-100"
                  />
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
              className="w-full py-2 px-3 bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-zinc-950 rounded-md text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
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
                    ? 'ចាប់ផ្តើមថតសំឡេងផ្ទាល់'
                    : 'Record Mic Voiceover'}
                </span>
              </button>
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
                <span>{language === 'km' ? 'បញ្ចូលឯកសារសំឡេងដើម្បីបម្លែង' : 'Transcribe Audio File'}</span>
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
          <div className="space-y-3">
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
        )}
      </div>
    </aside>
  );
};
