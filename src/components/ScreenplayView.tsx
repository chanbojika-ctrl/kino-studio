import React, { useState } from 'react';
import {
  Clapperboard,
  Loader2,
  ArrowRight,
  Sparkles,
  Wand2,
  Copy,
  Check,
  FileText,
  Film,
  Image as ImageIcon,
  FileDown,
  UserCheck,
  Volume2,
  Mic,
  Users,
  Layers,
  Lock,
  PlusCircle,
  MapPin,
} from 'lucide-react';
import {
  AiEngineMode,
  AspectRatioMode,
  AudioTrackClip,
  CameraMotion,
  Language,
  LutPresetId,
  ShotClip,
  SubtitleCue,
} from '../types/cinema';
import { LUT_PRESETS } from '../data/starterProject';
import {
  KHMER_STAR_VOICES,
  findKhmerVoiceById,
  loadClonedVoices,
} from '../data/khmerVoices';
import { shapeVoiceAudioDataUrl } from '../utils/audioProcessor';
import { saveBlobToMediaStore } from '../utils/mediaStore';
import { TRANSLATIONS } from '../i18n/translations';

interface BreakdownShot {
  actBeat?: string;
  title: string;
  slugline: string;
  shotSize: string;
  lens: string;
  cameraMove: CameraMotion;
  lighting: string;
  soundCue?: string;
  actionDirection?: string;
  actingDirection?: string;
  durationSec: number;
  dialogue: string;
  imagePrompt?: string;
  videoPrompt?: string;
  visualPrompt: string;
}

interface BreakdownResult {
  projectTitle: string;
  logline: string;
  themeNote?: string;
  castProfile?: string;
  characterContinuity?: string;
  suggestedLut: LutPresetId;
  shots: BreakdownShot[];
}

interface FeatureBlueprintAct {
  actNumber: number;
  actTitle: string;
  runtimeTargetMin: number;
  estimatedShots: number;
  locationRef: string;
  summary: string;
  sceneSeedPrompt: string;
}

interface FeatureBlueprintResult {
  filmTitle: string;
  logline: string;
  runtimeMinutes: number;
  masterContinuityBible: string;
  lockedCharacters: Array<{
    name: string;
    role: string;
    appearanceAnchor: string;
    wardrobeAnchor: string;
  }>;
  lockedLocations: Array<{
    name: string;
    lightingSpec: string;
    architectureAnchor: string;
  }>;
  acts: FeatureBlueprintAct[];
}

interface ScreenplayViewProps {
  language: Language;
  aspectRatio: AspectRatioMode;
  preferredAiEngine?: AiEngineMode;
  onApplyBreakdown: (
    title: string,
    clips: ShotClip[],
    subtitles: SubtitleCue[],
    characterBible?: string,
    audioClips?: AudioTrackClip[]
  ) => void;
  onAppendBreakdown?: (
    title: string,
    clips: ShotClip[],
    subtitles: SubtitleCue[],
    characterBible?: string,
    audioClips?: AudioTrackClip[]
  ) => void;
}

const STORY_TEMPLATES = [
  {
    id: 'battambang_promise',
    labelKm: 'សន្យានៅវាលស្រែព្រលឹម (គ្រួសារ)',
    labelEn: 'Battambang Dawn Promise (Drama)',
    genre: 'Cinema Mystery Drama',
    style: 'ARRI Alexa 35mm Natural Live-Action',
    tone: 'Intimate & Tactile',
    premiseKm:
      'ព្រឹកព្រលឹមនៅខេត្តបាត់ដំបង កូនប្រុសម្នាក់ត្រឡប់មកផ្ទះឈើជនបទវិញក្រោយចាកចេញ ៥ ឆ្នាំ ហើយជួបឪពុកវ័យចំណាស់ដែលកំពុងថែរក្សាស្រែចុងក្រោយទាំងទឹកមុខស្ងប់ស្ងាត់ និងសំឡេងខ្យល់បក់។',
    premiseEn:
      'At dawn in Battambang, a son returns to his family’s wooden stilt house after five years in the city, reuniting with his aging father tending the rice paddy in quiet emotional tension.',
    bible:
      'Live-action 35mm cinema, real Cambodian human actors: 28-year-old Cambodian man in faded cotton button-up shirt with dusty canvas backpack, and 64-year-old Cambodian father with sun-weathered face, silver hair, faded indigo work shirt, and checkered krama around neck, natural skin pores, zero CGI.',
  },
  {
    id: 'phnom_penh_noir',
    labelKm: 'រាត្រីភ្លៀងនៅភ្នំពេញ (ស៊ើបអង្កេត)',
    labelEn: 'Phnom Penh Rain Night (Neo-Noir)',
    genre: 'Neo-Noir Thriller',
    style: 'Live-Action Wong Kar-wai Neon Rain 35mm',
    tone: 'Tense & Melancholic',
    premiseKm:
      'កណ្ដាលភ្លៀងធ្លាក់យប់ជ្រៅលើវិថីចាស់ក្រុងភ្នំពេញ អ្នកសារព័ត៌មានស្រីវ័យក្មេងម្នាក់ត្រូវប្រគល់ខ្សែអាត់សំឡេងសម្ងាត់នៅហាងកាហ្វេកែងផ្លូវ ខណៈរថយន្តខ្មៅមួយគ្រឿងឈប់រង់ចាំនៅម្ខាងថ្នល់។',
    premiseEn:
      'In a midnight downpour in old Phnom Penh, a young female journalist ducks under a wet storefront awning clutching an audio cassette while headlights gleam across the rain-slicked street.',
    bible:
      'Live-action 35mm cinema, real Cambodian woman actress early 30s, rain-damp dark hair pinned back, charcoal linen jacket over simple blouse, holding a small cassette recorder, authentic street neon reflections on natural skin, zero CGI.',
  },
  {
    id: 'temple_film_reel',
    labelKm: 'អាថ៌កំបាំងប្រាសាទបុរាណ (ភាពយន្ត)',
    labelEn: 'Misty Sanctuary 35mm Reel',
    genre: 'Cinema Mystery Drama',
    style: 'Live-Action Cooke Anamorphic 35mm Film',
    tone: 'Atmospheric & Poetic',
    premiseKm:
      'អ្នកដឹកនាំភាពយន្តវ័យក្មេងម្នាក់ធ្វើដំណើរទៅកាន់ប្រាសាទថ្មភក់បុរាណកណ្ដាលអ័ព្ទភ្នំ ដើម្បីស្វែងរកដុំហ្វីល ៣៥ មីលីម៉ែត្រចុងក្រោយរបស់ឪពុកគាត់ ដែលលាក់ទុកអនុស្សាវរីយ៍ពិតនៃសម័យមុន។',
    premiseEn:
      'A young Cambodian director walks through misty sandstone temple galleries at sunrise, searching for his late father’s final 35mm film canister hidden inside an old wooden chest.',
    bible:
      'Live-action 35mm cinema, real Cambodian male actor late 20s, natural tousled black hair, olive cotton field jacket, worn leather strap camera bag, carrying a dented metal 35mm film canister, genuine morning mist, zero CGI.',
  },
  {
    id: 'silk_craft',
    labelKm: 'តម្បាញហូលផាមួងខ្មែរ (វប្បធម៌)',
    labelEn: 'Golden Silk Loom (Human Portrait)',
    genre: 'Historical Documentary',
    style: 'Live-Action Natural Window Light 50mm',
    tone: 'Intimate & Tactile',
    premiseKm:
      'ក្រោមពន្លឺថ្ងៃរសៀលចាំងចូលផ្ទះឈើ តម្បាញការីវ័យចំណាស់ម្នាក់បង្រៀនចៅស្រីឱ្យរៀនត្បាញក្បាច់ហូលពណ៌មាសដោយផ្ទាល់ដៃ ជាមួយចលនាដៃទន់ភ្លន់ និងសំឡេងកីតម្បាញឈើ។',
    premiseEn:
      'Inside a sunlit wooden stilt house, an elderly Khmer master weaver guides her granddaughter’s hands across golden silk threads on a traditional wooden loom.',
    bible:
      'Live-action 35mm cinema, real elderly Cambodian woman 68 with silver hair in bun and dark sampot, alongside 20-year-old Cambodian granddaughter in simple cotton blouse, warm golden sunbeams through wooden slats, authentic skin wrinkles and hands, zero CGI.',
  },
];

export const ScreenplayView: React.FC<ScreenplayViewProps> = ({
  language,
  aspectRatio,
  preferredAiEngine = 'auto',
  onApplyBreakdown,
  onAppendBreakdown,
}) => {
  const t = TRANSLATIONS[language];
  const [workflowMode, setWorkflowMode] = useState<'single_scene' | 'feature_pipeline'>('single_scene');
  const [featureTargetMin, setFeatureTargetMin] = useState<number>(90);
  const [featureBlueprint, setFeatureBlueprint] = useState<FeatureBlueprintResult | null>(null);
  const [blueprintLoading, setBlueprintLoading] = useState(false);
  const [activeActNumber, setActiveActNumber] = useState<number | null>(null);

  const [productionMode, setProductionMode] = useState<'khmer_live_action' | 'documentary' | 'global_live_action'>('khmer_live_action');
  const [premise, setPremise] = useState(STORY_TEMPLATES[0].premiseKm);
  const [characterBible, setCharacterBible] = useState(STORY_TEMPLATES[0].bible);
  const [genre, setGenre] = useState('Cinema Mystery Drama');
  const [visualStyle, setVisualStyle] = useState('ARRI Alexa 35mm Natural Live-Action');
  const [tone, setTone] = useState('Intimate & Tactile');
  const [targetEngine, setTargetEngine] = useState<'dual' | 'video' | 'image'>('dual');
  const [shotCount, setShotCount] = useState(6);

  const [selectedVoiceId, setSelectedVoiceId] = useState<string>(KHMER_STAR_VOICES[0].id);
  const [expanding, setExpanding] = useState(false);
  const [loading, setLoading] = useState(false);
  const [voBuilding, setVoBuilding] = useState(false);
  const [voProgressText, setVoProgressText] = useState<string | null>(null);
  const [enhancingShotIdx, setEnhancingShotIdx] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<BreakdownResult | null>(null);
  const [outputMode, setOutputMode] = useState<'shots' | 'script'>('shots');
  const [promptTabByShot, setPromptTabByShot] = useState<Record<number, 'video' | 'image'>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleApplyTemplate = (tpl: (typeof STORY_TEMPLATES)[number]) => {
    setPremise(language === 'km' ? tpl.premiseKm : tpl.premiseEn);
    setCharacterBible(tpl.bible);
    setGenre(tpl.genre);
    setVisualStyle(tpl.style);
    setTone(tpl.tone);
    setError(null);
  };

  const handleExpandIdea = async () => {
    if (!premise.trim()) return;
    setExpanding(true);
    setError(null);
    try {
      const resp = await fetch('/api/screenplay/expand-idea', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          seedIdea: premise,
          genre,
          visualStyle,
          tone,
          productionMode,
          language,
          aiEngine: preferredAiEngine,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Failed to expand story idea.');
      if (data.expandedPremise) setPremise(data.expandedPremise);
      if (data.characterBible) setCharacterBible(data.characterBible);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to expand story idea.');
    } finally {
      setExpanding(false);
    }
  };

  const handleBuildFeatureBlueprint = async () => {
    if (!premise.trim()) return;
    setBlueprintLoading(true);
    setError(null);
    setActiveActNumber(null);
    try {
      const resp = await fetch('/api/screenplay/feature-blueprint', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          premise,
          targetMinutes: featureTargetMin,
          genre,
          visualStyle,
          tone,
          productionMode,
          characterBible,
          language,
          aiEngine: preferredAiEngine,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Failed to build feature film blueprint.');
      setFeatureBlueprint(data);
      if (data.masterContinuityBible) {
        setCharacterBible(data.masterContinuityBible);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to build feature blueprint.');
    } finally {
      setBlueprintLoading(false);
    }
  };

  const runBreakdown = async (overridePremise?: string, overrideBible?: string, actNum?: number) => {
    setLoading(true);
    setError(null);
    if (typeof actNum === 'number') setActiveActNumber(actNum);
    try {
      const resp = await fetch('/api/screenplay/breakdown', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          premise: overridePremise ?? premise,
          genre,
          visualStyle,
          tone,
          productionMode,
          characterBible: overrideBible ?? characterBible,
          aspectRatio,
          shotCount,
          targetEngine,
          language,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Failed to generate screenplay breakdown.');
      }
      setResult(data);
      if (data.characterContinuity && !(overrideBible ?? characterBible).trim()) {
        setCharacterBible(data.characterContinuity);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach breakdown service.');
    } finally {
      setLoading(false);
    }
  };

  const handleGenerate = () => {
    setActiveActNumber(null);
    void runBreakdown();
  };

  const handleWriteActShots = (act: FeatureBlueprintAct) => {
    const lockedLoc = featureBlueprint?.lockedLocations?.find(
      (loc) =>
        loc.name.toLowerCase().includes(act.locationRef.toLowerCase()) ||
        act.locationRef.toLowerCase().includes(loc.name.toLowerCase())
    );
    const enrichedBible = [
      featureBlueprint?.masterContinuityBible || characterBible,
      lockedLoc ? `Location anchor: ${lockedLoc.name} (${lockedLoc.architectureAnchor}, ${lockedLoc.lightingSpec})` : '',
    ]
      .filter(Boolean)
      .join(' | ');
    const actPrompt = `Act ${act.actNumber} — ${act.actTitle} (${act.locationRef}): ${act.sceneSeedPrompt}`;
    void runBreakdown(actPrompt, enrichedBible, act.actNumber);
  };

  const handleUpgradeShotPrompt = async (idx: number, mode: 'video' | 'image') => {
    if (!result?.shots?.[idx]) return;
    const shot = result.shots[idx];
    const currentPrompt =
      mode === 'image'
        ? shot.imagePrompt || shot.visualPrompt
        : shot.videoPrompt || shot.visualPrompt;

    setEnhancingShotIdx(idx);
    setError(null);
    try {
      const resp = await fetch('/api/prompt/enhance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawPrompt: currentPrompt,
          shotSize: shot.shotSize,
          lens: shot.lens,
          cameraMove: shot.cameraMove,
          lighting: shot.lighting,
          characterBible: result.characterContinuity || characterBible,
          visualStyle: `${visualStyle}, real Cambodian human actors, live-action 35mm cinema, no CGI`,
          targetEngine: mode,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Prompt upgrade failed.');

      setResult((prev) => {
        if (!prev) return prev;
        const nextShots = prev.shots.map((s, sIdx) => {
          if (sIdx !== idx) return s;
          return mode === 'image'
            ? { ...s, imagePrompt: data.enhancedPrompt, visualPrompt: data.enhancedPrompt }
            : { ...s, videoPrompt: data.enhancedPrompt, visualPrompt: data.enhancedPrompt };
        });
        return { ...prev, shots: nextShots };
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upgrade shot prompt.');
    } finally {
      setEnhancingShotIdx(null);
    }
  };

  const handleCopyPrompt = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1600);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleExportScript = () => {
    if (!result) return;
    const lines = [
      `TITLE: ${result.projectTitle}`,
      `LOGLINE: ${result.logline}`,
      result.castProfile ? `CAST & PERFORMANCE: ${result.castProfile}` : '',
      result.themeNote ? `THEME & MOTIF: ${result.themeNote}` : '',
      `FORMAT: ${productionMode} | ASPECT: ${aspectRatio} | STYLE: ${visualStyle} | LUT: ${result.suggestedLut}`,
      `REAL-ACTOR CONTINUITY: ${result.characterContinuity || characterBible}`,
      '========================================================================',
      '',
      ...result.shots.map((s, idx) =>
        [
          `SCENE ${idx + 1} [${s.actBeat || 'BEAT'}] — ${s.slugline}`,
          `TITLE: ${s.title} (${s.shotSize} · ${s.lens} · ${s.cameraMove} · ${s.durationSec}s)`,
          s.actionDirection ? `ACTION: ${s.actionDirection}` : '',
          s.actingDirection ? `ACTING DIRECTION: ${s.actingDirection}` : '',
          s.lighting ? `LIGHTING: ${s.lighting}` : '',
          s.soundCue ? `SFX / SCORE: ${s.soundCue}` : '',
          s.dialogue ? `DIALOGUE: "${s.dialogue}"` : '',
          `[NANO BANANA 2 LIVE-ACTION STILL PROMPT]: ${s.imagePrompt || s.visualPrompt}`,
          `[FLOW / VEO LIVE-ACTION MOTION PROMPT]: ${s.videoPrompt || s.visualPrompt}`,
          '------------------------------------------------------------------------',
        ]
          .filter(Boolean)
          .join('\n')
      ),
    ]
      .filter(Boolean)
      .join('\n\n');

    const blob = new Blob([lines], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(result.projectTitle || 'screenplay').toLowerCase().replace(/[^a-z0-9]+/gi, '-')}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const buildTimelinePayload = () => {
    if (!result || !Array.isArray(result.shots)) return null;
    const lutKey: LutPresetId = LUT_PRESETS[result.suggestedLut] ? result.suggestedLut : 'angkor_amber';
    const grade = { lut: lutKey, ...LUT_PRESETS[lutKey].grade };

    let cursor = 0;
    const newClips: ShotClip[] = [];
    const newSubs: SubtitleCue[] = [];
    const dialogueAnchors: Array<{ startSec: number; durSec: number; title: string; text: string }> = [];

    result.shots.forEach((s, idx) => {
      const dur = Math.min(12, Math.max(3, Number(s.durationSec) || 5));
      const validMoves: CameraMotion[] = [
        'dolly_in',
        'dolly_out',
        'pan_left',
        'pan_right',
        'handheld',
        'static',
      ];
      const move = validMoves.includes(s.cameraMove) ? s.cameraMove : 'dolly_in';

      const masterPrompt =
        targetEngine === 'image'
          ? s.imagePrompt || s.visualPrompt
          : s.videoPrompt || s.visualPrompt || s.imagePrompt || '';

      newClips.push({
        id: `clip-gen-${Date.now()}-${idx}`,
        title: s.title || `Shot ${idx + 1}`,
        slugline: s.slugline || `SCENE ${idx + 1}`,
        mediaType: 'image',
        mediaUrl: '',
        durationSec: dur,
        trimStartSec: 0,
        shotSize: s.shotSize || 'WS',
        lens: s.lens || '35mm Anamorphic',
        cameraMove: move,
        motionIntensity: 58,
        transitionIn: idx === 0 ? 'dip_black' : 'crossfade',
        transitionDurationSec: 0.7,
        lighting: s.lighting || 'Natural Chiaroscuro',
        dialogue: s.dialogue || '',
        titleOverlay: idx === 0 ? result.projectTitle : '',
        titlePosition: idx === 0 ? 'center' : 'none',
        visualPrompt: masterPrompt,
        grade,
      });

      if (s.dialogue && s.dialogue.trim()) {
        newSubs.push({
          id: `sub-gen-${Date.now()}-${idx}`,
          startTimeSec: Number((cursor + 0.4).toFixed(1)),
          endTimeSec: Number((cursor + dur - 0.3).toFixed(1)),
          text: s.dialogue.trim(),
        });
        dialogueAnchors.push({
          startSec: Number((cursor + 0.35).toFixed(1)),
          durSec: Math.max(2.5, dur - 0.5),
          title: s.title || `Shot ${idx + 1}`,
          text: s.dialogue.trim(),
        });
      }
      cursor += dur;
    });

    return { newClips, newSubs, dialogueAnchors };
  };

  const handleLoadToTimeline = () => {
    const payload = buildTimelinePayload();
    if (!payload || !result) return;
    onApplyBreakdown(
      featureBlueprint?.filmTitle || result.projectTitle || 'Untitled Film',
      payload.newClips,
      payload.newSubs,
      result.characterContinuity || characterBible
    );
  };

  const handleAppendToTimeline = () => {
    const payload = buildTimelinePayload();
    if (!payload || !result || !onAppendBreakdown) return;
    onAppendBreakdown(
      featureBlueprint?.filmTitle || result.projectTitle || 'Untitled Film',
      payload.newClips,
      payload.newSubs,
      result.characterContinuity || characterBible
    );
  };

  const handleBuildWithAutoVoiceover = async (appendMode = false) => {
    const payload = buildTimelinePayload();
    if (!payload || !result) return;
    if (payload.dialogueAnchors.length === 0) {
      if (appendMode && onAppendBreakdown) {
        handleAppendToTimeline();
      } else {
        handleLoadToTimeline();
      }
      return;
    }

    setVoBuilding(true);
    setError(null);
    const builtAudio: AudioTrackClip[] = [];

    try {
      const cloned = loadClonedVoices();
      const chosenVoice = findKhmerVoiceById(selectedVoiceId, cloned) ?? KHMER_STAR_VOICES[0];
      for (let i = 0; i < payload.dialogueAnchors.length; i++) {
        const anchor = payload.dialogueAnchors[i];
        setVoProgressText(`${i + 1}/${payload.dialogueAnchors.length}`);
        const resp = await fetch('/api/audio/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: 'single',
            text: anchor.text,
            voiceName: chosenVoice.baseVoice,
            useVoiceDesign: true,
            style: chosenVoice.stylePrompt,
          }),
        });
        const data = await resp.json();
        if (!resp.ok) throw new Error(data.error || 'Voiceover batch failed.');
        const shaped = await shapeVoiceAudioDataUrl(
          data.audioDataUrl,
          chosenVoice.pitchSemitones,
          chosenVoice.speakingRate
        );
        const wavBlob = await (await fetch(shaped.audioDataUrl)).blob();
        const persistedUrl = await saveBlobToMediaStore(wavBlob, `script-vo-${Date.now()}-${i}`);
        builtAudio.push({
          id: `vo-batch-${Date.now()}-${i}`,
          track: 'A1',
          title: `VO · ${anchor.title}`,
          sourceType: 'tts',
          audioUrl: persistedUrl,
          startTimeSec: anchor.startSec,
          durationSec: Math.max(1.5, Math.min(anchor.durSec + 1.5, shaped.durationSec)),
          volume: 0.95,
          fadeInSec: 0.2,
          fadeOutSec: 0.2,
        });
      }

      const targetFn = appendMode && onAppendBreakdown ? onAppendBreakdown : onApplyBreakdown;
      targetFn(
        featureBlueprint?.filmTitle || result.projectTitle || 'Untitled Film',
        payload.newClips,
        payload.newSubs,
        result.characterContinuity || characterBible,
        builtAudio
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate batch voiceover.');
    } finally {
      setVoBuilding(false);
      setVoProgressText(null);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#0B0C0E] p-6 lg:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/8 pb-5">
          <div>
            <h1 className="font-display text-2xl font-semibold text-zinc-100 tracking-tight">
              {t.screenplayHeading}
            </h1>
            <p className="text-sm text-zinc-400 mt-1 max-w-2xl">{t.screenplaySub}</p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <div className="bg-[#12141A] border border-white/10 rounded-md p-0.5 flex items-center text-xs">
              <button
                type="button"
                onClick={() => setWorkflowMode('single_scene')}
                className={`px-3 py-1.5 rounded flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                  workflowMode === 'single_scene'
                    ? 'bg-amber-400 text-zinc-950 font-semibold'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Clapperboard className="w-3.5 h-3.5" />
                <span>{language === 'km' ? 'ឈុតទោល' : 'Single Scene'}</span>
              </button>
              <button
                type="button"
                onClick={() => setWorkflowMode('feature_pipeline')}
                className={`px-3 py-1.5 rounded flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                  workflowMode === 'feature_pipeline'
                    ? 'bg-amber-400 text-zinc-950 font-semibold'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>{language === 'km' ? 'ភាពយន្តខ្នាតធំ 90 នាទី' : '90-Min Feature Pipeline'}</span>
              </button>
            </div>
            <div className="hidden xl:block text-xs text-zinc-400 font-mono-tc whitespace-nowrap">
              {aspectRatio}
            </div>
          </div>
        </div>

        {/* Concept Spark Presets */}
        <div className="space-y-2">
          <div className="text-[11px] font-medium text-zinc-400">
            {language === 'km' ? 'គំរូភាពយន្តខ្មែរសម្ដែងដោយមនុស្សពិត (ចុចដើម្បីជ្រើស)៖' : 'Khmer Live-Action Film Templates:'}
          </div>
          <div className="flex flex-wrap gap-2">
            {STORY_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => handleApplyTemplate(tpl)}
                className="px-3 py-1.5 rounded-md bg-[#12141A] hover:bg-[#1B1F2A] border border-white/10 hover:border-amber-400/45 text-xs text-zinc-200 transition-colors"
              >
                {language === 'km' ? tpl.labelKm : tpl.labelEn}
              </button>
            ))}
          </div>
        </div>

        {/* Input Architect Form */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-[#12141A] border border-white/8 rounded-lg p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(
                [
                  {
                    id: 'khmer_live_action',
                    label: language === 'km' ? 'ភាពយន្តខ្មែរពិត (មនុស្សសម្ដែង)' : 'Khmer Live-Action',
                  },
                  {
                    id: 'documentary',
                    label: language === 'km' ? 'ភាពយន្តឯកសារជីវិតពិត' : 'Live Documentary',
                  },
                  {
                    id: 'global_live_action',
                    label: language === 'km' ? 'ភាពយន្តអន្តរជាតិ (Live)' : 'Global Live-Action',
                  },
                ] as const
              ).map((pm) => (
                <button
                  key={pm.id}
                  type="button"
                  onClick={() => setProductionMode(pm.id)}
                  className={`py-2 px-3 rounded border text-xs font-medium transition-colors text-center ${
                    productionMode === pm.id
                      ? 'bg-amber-400/15 border-amber-400 text-amber-200'
                      : 'bg-[#0B0C0E] border-white/10 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {pm.label}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-medium text-zinc-300">
                {language === 'km'
                  ? 'គំនិតសាច់រឿង ឬអត្ថបទភាពយន្ត (ខ្មែរ ឬ អង់គ្លេស)'
                  : 'Story Premise or Script Excerpt'}
              </label>
              <button
                type="button"
                onClick={handleExpandIdea}
                disabled={expanding || !premise.trim()}
                className="px-2.5 py-1 bg-[#1B1F2A] hover:bg-zinc-700 disabled:opacity-50 border border-amber-400/35 rounded text-[11px] text-amber-300 flex items-center gap-1.5 transition-colors"
              >
                {expanding ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Wand2 className="w-3 h-3" />
                )}
                <span>{language === 'km' ? 'ពង្រីកគំនិតដោយ AI' : 'AI Idea Expand'}</span>
              </button>
            </div>

            <textarea
              rows={4}
              value={premise}
              onChange={(e) => setPremise(e.target.value)}
              placeholder={
                language === 'km'
                  ? 'សរសេរគំនិតខ្លី ១–២ ប្រយោគ ឬចុច «ពង្រីកគំនិតដោយ AI» ដើម្បីនិពន្ធជាភាពយន្តមនុស្សពិត...'
                  : 'Write a 1-2 sentence seed idea or click AI Idea Expand...'
              }
              className="w-full bg-[#0B0C0E] border border-white/10 rounded-md p-3 text-sm text-zinc-100 leading-relaxed focus:outline-none focus:border-amber-400/60"
            />

            <div>
              <label className="flex items-center gap-1.5 text-xs font-medium text-zinc-300 mb-1.5">
                <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span>
                  {language === 'km'
                    ? 'តួអង្គមនុស្សពិត និងសម្លៀកបំពាក់ជាប់លាប់ (Casting Anchor)'
                    : 'Real-Actor Casting & Wardrobe Continuity (English for Flow/Veo)'}
                </span>
              </label>
              <input
                type="text"
                value={characterBible}
                onChange={(e) => setCharacterBible(e.target.value)}
                placeholder="e.g. Live-action real Cambodian actor, late 20s, cotton shirt, natural skin texture..."
                className="w-full bg-[#0B0C0E] border border-white/10 rounded-md px-3 py-2 text-xs text-zinc-200 focus:outline-none focus:border-emerald-400/50"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">
                  {language === 'km' ? 'ប្រភេទភាពយន្ត (Genre)' : 'Cinema Genre'}
                </label>
                <select
                  value={genre}
                  onChange={(e) => setGenre(e.target.value)}
                  className="w-full bg-[#0B0C0E] border border-white/10 rounded-md px-3 py-2 text-xs text-zinc-100"
                >
                  <option value="Cinema Mystery Drama">Cinema Mystery Drama</option>
                  <option value="Family Rural Social Drama">Family Rural Social Drama</option>
                  <option value="Neo-Noir Thriller">Neo-Noir Thriller</option>
                  <option value="Romantic Melodrama">Romantic Melodrama</option>
                  <option value="Action Suspense">Action Suspense</option>
                  <option value="Historical Documentary">Historical Documentary</option>
                  <option value="Luxury Brand Commercial">Luxury Brand Commercial</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">
                  {language === 'km' ? 'កាមេរ៉ា និងរចនាបថរូបភាពពិត' : 'Live-Action Camera & Look'}
                </label>
                <select
                  value={visualStyle}
                  onChange={(e) => setVisualStyle(e.target.value)}
                  className="w-full bg-[#0B0C0E] border border-white/10 rounded-md px-3 py-2 text-xs text-zinc-100"
                >
                  <option value="ARRI Alexa 35mm Natural Live-Action">ARRI Alexa 35mm Natural Live-Action</option>
                  <option value="Live-Action Cooke Anamorphic 35mm Film">Cooke Anamorphic 35mm Film</option>
                  <option value="Live-Action Wong Kar-wai Neon Rain 35mm">Neon Rain Street Realism 35mm</option>
                  <option value="Live-Action Natural Window Light 50mm">Natural Golden Hour 50mm Prime</option>
                  <option value="Handheld Observational 16mm Realism">Handheld Observational 16mm Realism</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">
                  {language === 'km' ? 'អារម្មណ៍ និងការសម្ដែង' : 'Emotional Tone'}
                </label>
                <select
                  value={tone}
                  onChange={(e) => setTone(e.target.value)}
                  className="w-full bg-[#0B0C0E] border border-white/10 rounded-md px-3 py-2 text-xs text-zinc-100"
                >
                  <option value="Intimate & Tactile">Intimate & Tactile</option>
                  <option value="Atmospheric & Poetic">Atmospheric & Poetic</option>
                  <option value="Tense & Melancholic">Tense & Melancholic</option>
                  <option value="Heartfelt & Grounded">Heartfelt & Grounded</option>
                  <option value="Fast-Paced & Kinetic">Fast-Paced & Kinetic</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">
                  {language === 'km' ? 'គោលដៅ Prompt (Flow Engine)' : 'Prompt Target Engine'}
                </label>
                <select
                  value={targetEngine}
                  onChange={(e) => setTargetEngine(e.target.value as 'dual' | 'video' | 'image')}
                  className="w-full bg-[#0B0C0E] border border-white/10 rounded-md px-3 py-2 text-xs text-zinc-100"
                >
                  <option value="dual">
                    {language === 'km' ? 'ទាំងរូបភាព & វីដេអូ (Nano Banana 2 + Veo)' : 'Dual (Nano Banana 2 + Veo)'}
                  </option>
                  <option value="video">
                    {language === 'km' ? 'ផ្ដោតវីដេអូមនុស្សពិត (Veo / Flow)' : 'Video Motion Focus (Veo)'}
                  </option>
                  <option value="image">
                    {language === 'km' ? 'ផ្ដោតប្លង់រូបភាពស្អាត (Nano Banana 2)' : 'Keyframe Still Focus (Nano Banana 2)'}
                  </option>
                </select>
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs text-zinc-400 mb-1">
                <span>{language === 'km' ? 'ចំនួនប្លង់ថត (សរុប)' : 'Target Shot Count'}</span>
                <span className="font-mono-tc text-amber-300">{shotCount} Shots</span>
              </div>
              <input
                type="range"
                min={3}
                max={10}
                value={shotCount}
                onChange={(e) => setShotCount(Number(e.target.value))}
                className="w-full"
              />
            </div>

            {workflowMode === 'feature_pipeline' && (
              <div className="bg-[#0B0C0E] border border-amber-400/25 rounded-md p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-amber-200">
                    <Layers className="w-3.5 h-3.5 text-amber-400" />
                    <span>
                      {language === 'km'
                        ? 'រយៈពេលភាពយន្តពេញខ្នាត (បំបែក Act & ចាក់សោតួអង្គ)'
                        : 'Feature Film Runtime Target (Modular Act & Asset Lock)'}
                    </span>
                  </div>
                  <span className="text-[11px] font-mono-tc tabular-nums text-zinc-400">
                    ~{Math.round((featureTargetMin * 60) / 5)} {language === 'km' ? 'ប្លង់សរុប' : 'shots @ 5s'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {[15, 30, 60, 90].map((minVal) => (
                    <button
                      key={minVal}
                      type="button"
                      onClick={() => setFeatureTargetMin(minVal)}
                      className={`px-3 py-1.5 rounded border text-xs font-mono-tc tabular-nums transition-colors ${
                        featureTargetMin === minVal
                          ? 'bg-amber-400/15 border-amber-400 text-amber-200 font-semibold'
                          : 'bg-[#12141A] border-white/10 text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {minVal} min
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={handleBuildFeatureBlueprint}
                    disabled={blueprintLoading || !premise.trim()}
                    className="ml-auto px-4 py-1.5 bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-zinc-950 font-semibold text-xs rounded-md flex items-center gap-1.5 whitespace-nowrap transition-colors"
                  >
                    {blueprintLoading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Lock className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {blueprintLoading
                        ? language === 'km'
                          ? 'កំពុងរៀបចំប្លង់ភាពយន្ត...'
                          : 'Architecting Blueprint...'
                        : language === 'km'
                        ? 'បង្កើតគ្រោងភាពយន្ត 90 នាទី'
                        : 'Build Feature Blueprint'}
                    </span>
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleGenerate}
                disabled={loading || !premise.trim()}
                className="px-4 py-2.5 bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-zinc-950 font-semibold text-xs rounded-md flex items-center gap-2 whitespace-nowrap transition-colors"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Clapperboard className="w-4 h-4" />
                )}
                <span>
                  {loading
                    ? language === 'km'
                      ? 'កំពុងនិពន្ធ និងរៀបចំប្លង់សម្ដែង...'
                      : 'Writing Live-Action Screenplay...'
                    : t.generateBreakdown}
                </span>
              </button>

              {result && (
                <>
                  <button
                    type="button"
                    onClick={handleLoadToTimeline}
                    disabled={voBuilding}
                    className="px-3.5 py-2.5 bg-[#1D222D] hover:bg-zinc-700 disabled:opacity-50 text-zinc-100 border border-amber-400/40 font-medium text-xs rounded-md flex items-center gap-1.5 whitespace-nowrap transition-colors"
                  >
                    <span>{t.sendToTimeline}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-amber-300" />
                  </button>

                  {onAppendBreakdown && (
                    <button
                      type="button"
                      onClick={handleAppendToTimeline}
                      disabled={voBuilding}
                      className="px-3.5 py-2.5 bg-[#1D222D] hover:bg-zinc-700 disabled:opacity-50 text-emerald-200 border border-emerald-400/40 font-medium text-xs rounded-md flex items-center gap-1.5 whitespace-nowrap transition-colors"
                      title={
                        language === 'km'
                          ? 'បន្ថែមឈុត/Act នេះតភ្ជាប់ពីក្រោយឈុតចាស់ដោយមិនលុបឈុតមុន'
                          : 'Append this scene/Act onto the end of your existing movie timeline'
                      }
                    >
                      <PlusCircle className="w-3.5 h-3.5 text-emerald-400" />
                      <span>{language === 'km' ? 'បន្ថែមចូលភាពយន្ត' : 'Append to Movie'}</span>
                    </button>
                  )}

                  <select
                    value={selectedVoiceId}
                    onChange={(e) => setSelectedVoiceId(e.target.value)}
                    disabled={voBuilding}
                    className="bg-[#161922] border border-white/10 rounded-md px-2.5 py-2 text-xs text-zinc-200 max-w-[185px]"
                    title={language === 'km' ? 'ជ្រើសសំឡេងតារាខ្មែរ / Clone' : 'Khmer Star / Cloned Voice'}
                  >
                    {loadClonedVoices().map((cv) => (
                      <option key={cv.id} value={cv.id}>
                        ★ {language === 'km' ? cv.nameKm : cv.nameEn}
                      </option>
                    ))}
                    {KHMER_STAR_VOICES.map((v) => (
                      <option key={v.id} value={v.id}>
                        {language === 'km' ? v.nameKm : v.nameEn}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => void handleBuildWithAutoVoiceover(workflowMode === 'feature_pipeline' && Boolean(onAppendBreakdown))}
                    disabled={voBuilding}
                    className="px-3.5 py-2.5 bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-50 text-emerald-200 border border-emerald-400/40 font-medium text-xs rounded-md flex items-center gap-1.5 whitespace-nowrap transition-colors"
                    title={
                      language === 'km'
                        ? 'បង្កើតសំឡេងនិយាយ AI គ្រប់ឃ្លាសន្ទនា ដាក់លើ A1 ព្រមជាមួយ Timeline'
                        : 'Synthesize AI voiceovers for all shot dialogues onto Track A1'
                    }
                  >
                    {voBuilding ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Mic className="w-3.5 h-3.5 text-emerald-400" />
                    )}
                    <span>
                      {voBuilding
                        ? language === 'km'
                          ? `កំពុងបង្កើតសំឡេង (${voProgressText})...`
                          : `Generating VO (${voProgressText})...`
                        : workflowMode === 'feature_pipeline' && onAppendBreakdown
                        ? language === 'km'
                          ? 'បន្ថែមឈុត + សំឡេង AI'
                          : 'Append + Auto VO'
                        : language === 'km'
                        ? 'បញ្ជូន + សំឡេង AI (A1)'
                        : 'Send + Auto Voiceover'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleExportScript}
                    disabled={voBuilding}
                    className="px-3.5 py-2.5 bg-[#161922] hover:bg-zinc-800 text-zinc-200 border border-white/10 text-xs rounded-md flex items-center gap-1.5 whitespace-nowrap transition-colors"
                  >
                    <FileDown className="w-3.5 h-3.5 text-amber-400" />
                    <span>{language === 'km' ? 'ទាញយកអត្ថបទ (.txt)' : 'Export Script'}</span>
                  </button>
                </>
              )}
            </div>

            {error && (
              <div className="p-3 rounded-md bg-red-950/60 border border-red-500/30 text-xs text-red-200">
                {error}
              </div>
            )}
          </div>

          <div className="bg-[#12141A] border border-white/8 rounded-lg p-5 space-y-3.5">
            <div className="text-xs font-semibold text-zinc-200">
              {language === 'km' ? 'ស្ដង់ដារភាពយន្តខ្មែរមនុស្សពិត' : 'Live-Action Realism Architecture'}
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed">
              {language === 'km'
                ? 'រាល់អត្ថបទ និង Prompt ទាំងអស់ត្រូវបានបង្កើតសម្រាប់ការថតភាពយន្តពិតដែលសម្ដែងដោយតួអង្គមនុស្សខ្មែរ ទីតាំងធម្មជាតិ ការសម្ដែងទឹកមុខធម្មជាតិ និងពន្លឺកាមេរ៉ា ៣៥ ម.ម (មិនប្រើរចនាបថគំនូរជីវចល ឬ 3D CGI ឡើយ)។'
                : 'Every prompt enforces real Cambodian human actors, natural skin texture, practical lighting, physical lens optics, and grounded Cambodian locations—explicitly preventing 3D CGI or cartoon looks.'}
            </p>
            <div className="pt-2.5 border-t border-white/8 space-y-2 text-xs text-zinc-400">
              <div className="flex justify-between">
                <span>{language === 'km' ? 'តួអង្គសម្ដែង' : 'Cast Standard'}</span>
                <span className="text-emerald-300">{language === 'km' ? 'មនុស្សពិត (No CGI)' : 'Real Human Actors'}</span>
              </div>
              <div className="flex justify-between">
                <span>{language === 'km' ? 'កាយវិការសម្ដែង' : 'Acting Notes'}</span>
                <span className="text-zinc-300">{language === 'km' ? 'ទឹកមុខ និងសំឡេងធម្មជាតិ' : 'Micro-expressions'}</span>
              </div>
              <div className="flex justify-between">
                <span>{language === 'km' ? 'ប្រព័ន្ធ Prompt ភ្លោះ' : 'Dual Prompts'}</span>
                <span className="font-mono-tc text-zinc-300">Nano Banana 2 + Veo</span>
              </div>
              <div className="flex justify-between">
                <span>{language === 'km' ? 'អក្ខរាវិរុទ្ធខ្មែរ' : 'Khmer Standard'}</span>
                <span className="text-amber-300">វចនានុក្រមខ្មែរ</span>
              </div>
            </div>
          </div>
        </div>

        {/* Feature Blueprint Acts & Asset Lock Matrix */}
        {workflowMode === 'feature_pipeline' && featureBlueprint && (
          <div className="bg-[#12141A] border border-amber-400/25 rounded-lg p-5 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-white/8 pb-4">
              <div>
                <div className="text-[11px] font-mono-tc text-amber-300">
                  FEATURE BLUEPRINT · {featureBlueprint.runtimeMinutes} MIN · {featureBlueprint.acts?.length ?? 0} ACTS
                </div>
                <h2 className="font-display text-lg font-semibold text-zinc-100 mt-0.5">
                  {featureBlueprint.filmTitle}
                </h2>
                <p className="text-xs text-zinc-300 mt-1 leading-relaxed">{featureBlueprint.logline}</p>
              </div>
              <button
                type="button"
                onClick={() => handleCopyPrompt('master-bible', featureBlueprint.masterContinuityBible)}
                className="px-3 py-1.5 bg-[#1B1F2A] hover:bg-zinc-700 border border-white/10 rounded text-xs text-emerald-300 flex items-center gap-1.5 shrink-0 whitespace-nowrap"
              >
                {copiedKey === 'master-bible' ? <Check className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                <span>{language === 'km' ? 'ចម្លង Continuity Lock' : 'Copy Asset Lock'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-[#0B0C0E] border border-white/8 rounded-md p-3.5 space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>{language === 'km' ? 'តួអង្គ និងសម្លៀកបំពាក់ជាប់លាប់ (Locked Cast)' : 'Locked Cast & Wardrobe'}</span>
                </div>
                <div className="space-y-2">
                  {featureBlueprint.lockedCharacters?.map((ch, idx) => (
                    <div key={`${ch.name}-${idx}`} className="border-t border-white/6 pt-2 first:border-t-0 first:pt-0 text-xs">
                      <div className="font-medium text-zinc-100">
                        {ch.name} <span className="text-zinc-500 font-normal">· {ch.role}</span>
                      </div>
                      <div className="text-[11px] text-zinc-400 mt-0.5">{ch.appearanceAnchor}</div>
                      <div className="text-[11px] text-amber-200/80 mt-0.5">{ch.wardrobeAnchor}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-[#0B0C0E] border border-white/8 rounded-md p-3.5 space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                  <MapPin className="w-3.5 h-3.5" />
                  <span>{language === 'km' ? 'ទីតាំង និងពន្លឺកាមេរ៉ាជាប់លាប់ (Locked Sets)' : 'Locked Locations & Lighting'}</span>
                </div>
                <div className="space-y-2">
                  {featureBlueprint.lockedLocations?.map((loc, idx) => (
                    <div key={`${loc.name}-${idx}`} className="border-t border-white/6 pt-2 first:border-t-0 first:pt-0 text-xs">
                      <div className="font-medium text-zinc-100">{loc.name}</div>
                      <div className="text-[11px] text-zinc-400 mt-0.5">{loc.architectureAnchor}</div>
                      <div className="text-[11px] text-sky-300/80 mt-0.5">{loc.lightingSpec}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {featureBlueprint.acts?.map((act) => {
                const isActiveAct = activeActNumber === act.actNumber;
                return (
                  <div
                    key={act.actNumber}
                    className={`bg-[#0B0C0E] border rounded-md p-3.5 flex flex-col justify-between space-y-3 ${
                      isActiveAct ? 'border-amber-400' : 'border-white/8'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-mono-tc tabular-nums">
                        <span className="text-amber-300 font-semibold">ACT 0{act.actNumber}</span>
                        <span className="text-zinc-400">
                          {act.runtimeTargetMin}m · ~{act.estimatedShots} shots
                        </span>
                      </div>
                      <div className="text-sm font-semibold text-zinc-100">{act.actTitle}</div>
                      <div className="text-[11px] text-emerald-300/90">{act.locationRef}</div>
                      <p className="text-xs text-zinc-400 leading-relaxed">{act.summary}</p>
                    </div>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => handleWriteActShots(act)}
                      className="w-full py-2 px-3 rounded bg-[#1B1F2A] hover:bg-amber-400 hover:text-zinc-950 border border-white/10 text-xs font-medium text-zinc-100 flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                    >
                      {loading && isActiveAct ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Clapperboard className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {language === 'km'
                          ? `និពន្ធប្លង់ Act ${act.actNumber}`
                          : `Write Act ${act.actNumber} Shots`}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Breakdown Results Workspace */}
        {result && (
          <div className="space-y-4">
            <div className="bg-[#12141A] border border-white/8 rounded-lg p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="space-y-1">
                  <h2 className="font-display text-lg font-semibold text-amber-300">
                    {result.projectTitle}
                  </h2>
                  <p className="text-xs text-zinc-200 leading-relaxed">{result.logline}</p>
                  {result.themeNote && (
                    <p className="text-[11px] text-zinc-400">{result.themeNote}</p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="bg-[#0B0C0E] border border-white/10 rounded-md p-0.5 flex items-center text-[11px]">
                    <button
                      type="button"
                      onClick={() => setOutputMode('shots')}
                      className={`px-2.5 py-1 rounded flex items-center gap-1.5 transition-colors ${
                        outputMode === 'shots'
                          ? 'bg-[#20242E] text-amber-300 font-medium'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      <Clapperboard className="w-3 h-3" />
                      <span>{language === 'km' ? 'ប្លង់ និង Prompt' : 'Shots & Prompts'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setOutputMode('script')}
                      className={`px-2.5 py-1 rounded flex items-center gap-1.5 transition-colors ${
                        outputMode === 'script'
                          ? 'bg-[#20242E] text-amber-300 font-medium'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      <FileText className="w-3 h-3" />
                      <span>{language === 'km' ? 'អត្ថបទភាពយន្ត' : 'Screenplay'}</span>
                    </button>
                  </div>
                </div>
              </div>

              {result.castProfile && (
                <div className="pt-2.5 border-t border-white/8 flex items-start gap-2 text-xs text-zinc-300">
                  <Users className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
                  <div>
                    <span className="text-amber-300 font-medium">
                      {language === 'km' ? 'តួអង្គសម្ដែង៖ ' : 'Cast Profile: '}
                    </span>
                    <span>{result.castProfile}</span>
                  </div>
                </div>
              )}

              {(result.characterContinuity || characterBible) && (
                <div className="pt-2.5 border-t border-white/8 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px]">
                  <div className="text-zinc-400">
                    <span className="text-emerald-300 font-medium">Real-Actor Continuity: </span>
                    <span className="text-zinc-300">
                      {result.characterContinuity || characterBible}
                    </span>
                  </div>
                  <span className="font-mono-tc text-zinc-500 shrink-0">
                    LUT: {result.suggestedLut} · {result.shots?.length ?? 0} Shots
                  </span>
                </div>
              )}
            </div>

            {outputMode === 'shots' ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {result.shots?.map((shot, idx) => {
                  const activePromptTab =
                    promptTabByShot[idx] ?? (targetEngine === 'image' ? 'image' : 'video');
                  const promptText =
                    activePromptTab === 'image'
                      ? shot.imagePrompt || shot.visualPrompt
                      : shot.videoPrompt || shot.visualPrompt;
                  const copyId = `shot-${idx}-${activePromptTab}`;

                  return (
                    <div
                      key={`${shot.slugline}-${idx}`}
                      className="bg-[#12141A] border border-white/8 rounded-lg p-4 flex flex-col justify-between space-y-3"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="flex items-center gap-2 text-[11px] font-mono-tc text-amber-300">
                              <span>
                                SHOT {String(idx + 1).padStart(2, '0')} · {shot.shotSize} · {shot.lens}
                              </span>
                              {shot.actBeat && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-400/12 border border-amber-400/30 text-[10px] text-amber-200">
                                  {shot.actBeat}
                                </span>
                              )}
                            </div>
                            <h3 className="text-sm font-semibold text-zinc-100 mt-1">{shot.title}</h3>
                          </div>
                          <span className="text-xs font-mono-tc text-zinc-400 shrink-0">
                            {shot.durationSec}s
                          </span>
                        </div>

                        <div className="text-[11px] font-mono-tc text-zinc-400">{shot.slugline}</div>

                        {shot.actionDirection && (
                          <p className="text-xs text-zinc-200 leading-relaxed">
                            {shot.actionDirection}
                          </p>
                        )}

                        {shot.actingDirection && (
                          <div className="text-[11px] text-sky-200/90 bg-sky-500/8 border border-sky-400/20 rounded px-2.5 py-1.5 leading-relaxed">
                            <span className="font-medium text-sky-300">
                              {language === 'km' ? 'ការសម្ដែងតួអង្គ៖ ' : 'Acting Note: '}
                            </span>
                            {shot.actingDirection}
                          </div>
                        )}

                        <div className="text-[11px] text-zinc-400 space-y-1">
                          <div>
                            <span className="text-zinc-500">Camera & Lighting: </span>
                            {shot.cameraMove} · {shot.lighting}
                          </div>
                          {shot.soundCue && (
                            <div className="flex items-center gap-1.5 text-emerald-300/90">
                              <Volume2 className="w-3 h-3 shrink-0" />
                              <span>{shot.soundCue}</span>
                            </div>
                          )}
                          {shot.dialogue && (
                            <div className="pt-1 text-zinc-100 italic">“{shot.dialogue}”</div>
                          )}
                        </div>
                      </div>

                      {/* Dual Prompt Box */}
                      <div className="pt-2.5 border-t border-white/8 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1 bg-[#0B0C0E] p-0.5 rounded border border-white/10 text-[10px]">
                            <button
                              type="button"
                              onClick={() =>
                                setPromptTabByShot((prev) => ({ ...prev, [idx]: 'video' }))
                              }
                              className={`px-2 py-0.5 rounded flex items-center gap-1 transition-colors ${
                                activePromptTab === 'video'
                                  ? 'bg-[#20242E] text-amber-300 font-medium'
                                  : 'text-zinc-400 hover:text-zinc-200'
                              }`}
                            >
                              <Film className="w-2.5 h-2.5" />
                              <span>Veo Motion</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setPromptTabByShot((prev) => ({ ...prev, [idx]: 'image' }))
                              }
                              className={`px-2 py-0.5 rounded flex items-center gap-1 transition-colors ${
                                activePromptTab === 'image'
                                  ? 'bg-[#20242E] text-emerald-300 font-medium'
                                  : 'text-zinc-400 hover:text-zinc-200'
                              }`}
                            >
                              <ImageIcon className="w-2.5 h-2.5" />
                              <span>Nano Banana 2</span>
                            </button>
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleUpgradeShotPrompt(idx, activePromptTab)}
                              disabled={enhancingShotIdx === idx}
                              className="px-2 py-1 rounded bg-[#1A1E28] hover:bg-zinc-700 text-[10px] text-amber-300 flex items-center gap-1 border border-white/10"
                              title="Upgrade live-action realism & optical camera prompt"
                            >
                              {enhancingShotIdx === idx ? (
                                <Loader2 className="w-2.5 h-2.5 animate-spin" />
                              ) : (
                                <Sparkles className="w-2.5 h-2.5" />
                              )}
                              <span>{language === 'km' ? 'ពង្រឹង' : 'Enhance'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCopyPrompt(copyId, promptText)}
                              className="px-2 py-1 rounded bg-[#1A1E28] hover:bg-zinc-700 text-[10px] text-zinc-200 flex items-center gap-1 border border-white/10"
                            >
                              {copiedKey === copyId ? (
                                <Check className="w-2.5 h-2.5 text-emerald-400" />
                              ) : (
                                <Copy className="w-2.5 h-2.5" />
                              )}
                              <span>
                                {copiedKey === copyId
                                  ? language === 'km'
                                    ? 'បានចម្លង'
                                    : 'Copied'
                                  : language === 'km'
                                  ? 'ចម្លង'
                                  : 'Copy'}
                              </span>
                            </button>
                          </div>
                        </div>

                        <div className="bg-[#0B0C0E] border border-white/8 rounded p-2.5 text-[11px] text-zinc-300 leading-relaxed">
                          {promptText}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              /* Formatted Screenplay View */
              <div className="bg-[#111319] border border-white/10 rounded-lg p-6 sm:p-8 max-w-4xl mx-auto space-y-6 font-mono-tc">
                <div className="text-center border-b border-white/10 pb-5 space-y-1.5">
                  <div className="text-xs text-zinc-500 uppercase tracking-widest">
                    KINOFLOW STUDIO · LIVE-ACTION SCREENPLAY
                  </div>
                  <h2 className="text-xl font-bold text-amber-300">{result.projectTitle}</h2>
                  <p className="text-xs text-zinc-300 max-w-2xl mx-auto font-sans">
                    {result.logline}
                  </p>
                  {result.castProfile && (
                    <p className="text-[11px] text-emerald-300/90 max-w-2xl mx-auto font-sans pt-1">
                      {result.castProfile}
                    </p>
                  )}
                </div>

                <div className="space-y-6">
                  {result.shots?.map((shot, idx) => (
                    <div key={`script-${idx}`} className="space-y-2 border-b border-white/6 pb-5">
                      <div className="flex items-center justify-between text-xs font-bold text-zinc-100">
                        <span>
                          {idx + 1}. {shot.slugline}
                        </span>
                        <span className="text-zinc-500 font-normal">
                          [{shot.shotSize} · {shot.lens} · {shot.durationSec}s]
                        </span>
                      </div>

                      {shot.actionDirection && (
                        <p className="text-xs text-zinc-200 leading-relaxed font-sans">
                          {shot.actionDirection}
                        </p>
                      )}

                      {shot.actingDirection && (
                        <p className="text-[11px] text-sky-300/90 font-sans">
                          [ACTING]: {shot.actingDirection}
                        </p>
                      )}

                      {shot.soundCue && (
                        <div className="text-[11px] text-emerald-400">
                          [SFX / SCORE]: {shot.soundCue}
                        </div>
                      )}

                      {shot.dialogue && (
                        <div className="pl-8 sm:pl-14 pr-6 py-1.5 text-xs text-amber-100 font-sans italic">
                          “{shot.dialogue}”
                        </div>
                      )}

                      <div className="text-[11px] text-zinc-500 pt-1">
                        [LIVE-ACTION FLOW PROMPT]: {shot.videoPrompt || shot.visualPrompt}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
