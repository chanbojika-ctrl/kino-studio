import React, { useState } from 'react';
import {
  Wand2,
  Loader2,
  ArrowUpRight,
  AlertCircle,
  FileDown,
  Copy,
  Check,
  Link2,
  Lock,
  Calculator,
  Braces,
} from 'lucide-react';
import {
  AiEngineMode,
  AspectRatioMode,
  FlowCreditState,
  Language,
  ShotClip,
} from '../types/cinema';
import { buildCanvasFilter } from '../utils/canvasRenderer';
import { TRANSLATIONS } from '../i18n/translations';

interface StoryboardViewProps {
  clips: ShotClip[];
  aspectRatio?: AspectRatioMode;
  characterBible?: string;
  preferredAiEngine?: AiEngineMode;
  language: Language;
  credits: FlowCreditState;
  onUpdateClip: (id: string, patch: Partial<ShotClip>) => void;
  onUpdateCharacterBible?: (nextBible: string) => void;
  onSelectShotInTimeline: (id: string) => void;
  onChangeCreditState: (patch: Partial<FlowCreditState>) => void;
  onGoToModels: () => void;
}

export const StoryboardView: React.FC<StoryboardViewProps> = ({
  clips,
  aspectRatio = '16:9',
  characterBible = '',
  preferredAiEngine = 'auto',
  language,
  credits,
  onUpdateClip,
  onUpdateCharacterBible,
  onSelectShotInTimeline,
  onChangeCreditState,
  onGoToModels,
}) => {
  const t = TRANSLATIONS[language];
  const [enhancingId, setEnhancingId] = useState<string | null>(null);
  const [batchProgress, setBatchProgress] = useState<string | null>(null);
  const [chainingContinuity, setChainingContinuity] = useState(false);
  const [bridgeNotes, setBridgeNotes] = useState<Record<string, string>>({});
  const [targetEngine, setTargetEngine] = useState<'video' | 'image'>('video');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // 90-Minute Feature Film Scale & Retakes Estimator
  const [showEstimator, setShowEstimator] = useState(true);
  const [targetRuntimeMin, setTargetRuntimeMin] = useState<number>(90);
  const [avgShotSec, setAvgShotSec] = useState<number>(5);
  const [retakeFactor, setRetakeFactor] = useState<number>(4);

  const imageCost = credits.selectedImageModel === 'nano_banana_3' ? 4 : 2;
  const videoCost = credits.selectedVideoModel === 'veo_omni_pro' ? 15 : 10;

  const activeTotalSec = clips.reduce((acc, c) => acc + c.durationSec, 0);
  const targetTotalSec = targetRuntimeMin * 60;
  const targetShotsNeeded = Math.round(targetTotalSec / avgShotSec);
  const estimatedVideoTakes = targetShotsNeeded * retakeFactor;
  const estimatedCreditsNeeded = targetShotsNeeded * (imageCost + videoCost * retakeFactor);
  const assembledPct = Math.min(100, (activeTotalSec / Math.max(1, targetTotalSec)) * 100);

  const handleEnhance = async (clip: ShotClip) => {
    setEnhancingId(clip.id);
    setNotice(null);
    try {
      const resp = await fetch('/api/prompt/enhance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawPrompt: clip.visualPrompt || clip.title,
          shotSize: clip.shotSize,
          lens: clip.lens,
          cameraMove: clip.cameraMove,
          lighting: clip.lighting,
          characterBible,
          visualStyle: 'Live-action 35mm cinema, ARRI Alexa, real Cambodian human actors, natural skin texture, zero CGI',
          targetEngine,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Prompt enhancement failed');
      onUpdateClip(clip.id, { visualPrompt: data.enhancedPrompt });
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to enhance prompt.');
    } finally {
      setEnhancingId(null);
    }
  };

  const handleEnhanceAll = async () => {
    if (clips.length === 0 || batchProgress || chainingContinuity) return;
    setNotice(null);
    for (let i = 0; i < clips.length; i++) {
      const clip = clips[i];
      setBatchProgress(`${i + 1}/${clips.length}`);
      setEnhancingId(clip.id);
      try {
        const resp = await fetch('/api/prompt/enhance', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            rawPrompt: clip.visualPrompt || clip.title,
            shotSize: clip.shotSize,
            lens: clip.lens,
            cameraMove: clip.cameraMove,
            lighting: clip.lighting,
            characterBible,
            visualStyle: 'Live-action 35mm cinema, ARRI Alexa, real Cambodian human actors, natural skin texture, zero CGI',
            targetEngine,
          }),
        });
        const data = await resp.json();
        if (resp.ok && data.enhancedPrompt) {
          onUpdateClip(clip.id, { visualPrompt: data.enhancedPrompt });
        }
      } catch {
        // Continue enhancing remaining shots even if one fails
      }
    }
    setEnhancingId(null);
    setBatchProgress(null);
  };

  const handleChainContinuity = async () => {
    if (clips.length === 0 || chainingContinuity || batchProgress) return;
    setChainingContinuity(true);
    setNotice(null);
    try {
      const resp = await fetch('/api/storyboard/chain-continuity', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shots: clips.map((c) => ({
            id: c.id,
            title: c.title,
            shotSize: c.shotSize,
            lens: c.lens,
            cameraMove: c.cameraMove,
            lighting: c.lighting,
            visualPrompt: c.visualPrompt || c.title,
          })),
          characterBible,
          language,
          aiEngine: preferredAiEngine,
        }),
      });
      const data = (await resp.json()) as {
        error?: string;
        summary?: string;
        chainedShots?: Array<{
          clipId: string;
          continuityBridgeNote?: string;
          chainedPrompt?: string;
        }>;
      };
      if (!resp.ok) throw new Error(data.error || 'Continuity chaining failed.');

      const nextNotes: Record<string, string> = {};
      if (Array.isArray(data.chainedShots)) {
        data.chainedShots.forEach((cs) => {
          if (cs.clipId && cs.chainedPrompt) {
            onUpdateClip(cs.clipId, { visualPrompt: cs.chainedPrompt });
          }
          if (cs.clipId && cs.continuityBridgeNote) {
            nextNotes[cs.clipId] = cs.continuityBridgeNote;
          }
        });
      }
      setBridgeNotes(nextNotes);
      setNotice(
        data.summary ||
          (language === 'km'
            ? 'បានភ្ជាប់សាច់ប្លង់ Shot-to-Shot ជាប់លាប់ ដើម្បីការពារការផ្លាស់ប្ដូរមុខមាត់តួអង្គ។'
            : 'Chained all sequential shots with last-frame visual continuity anchors.')
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to chain shot continuity.');
    } finally {
      setChainingContinuity(false);
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1500);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleDownloadCallSheet = () => {
    const lines = [
      'KINOFLOW STUDIO — PRODUCTION SHOT LIST & CALL SHEET',
      `Generated: ${new Date().toISOString().slice(0, 10)}`,
      `Asset Continuity Lock: ${characterBible || 'None'}`,
      `Total Shots: ${clips.length} | Total Duration: ${activeTotalSec.toFixed(1)}s`,
      '========================================================================',
      '',
      ...clips.map((c, idx) =>
        [
          `SHOT ${String(idx + 1).padStart(2, '0')}: ${c.title}`,
          `Slugline: ${c.slugline}`,
          `Camera: ${c.shotSize} | Lens: ${c.lens} | Move: ${c.cameraMove} (${c.motionIntensity}%) | Dur: ${c.durationSec}s`,
          `Lighting: ${c.lighting}`,
          `Color Grade LUT: ${c.grade.lut}`,
          c.dialogue ? `Dialogue: "${c.dialogue}"` : '',
          bridgeNotes[c.id] ? `Continuity Bridge: ${bridgeNotes[c.id]}` : '',
          `Flow Prompt: ${c.visualPrompt}`,
          '------------------------------------------------------------------------',
        ]
          .filter(Boolean)
          .join('\n')
      ),
    ].join('\n');

    const blob = new Blob([lines], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'kinoflow-shot-list.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportContinuityJson = () => {
    const pack = {
      exportedAt: new Date().toISOString(),
      aspectRatio,
      characterContinuityLock: characterBible,
      featureBudgetEstimate: {
        targetRuntimeMin,
        avgShotSec,
        retakeFactor,
        targetShotsNeeded,
        estimatedVideoTakes,
        estimatedCreditsNeeded,
      },
      shots: clips.map((c, idx) => ({
        order: idx + 1,
        id: c.id,
        title: c.title,
        slugline: c.slugline,
        shotSize: c.shotSize,
        lens: c.lens,
        cameraMove: c.cameraMove,
        lighting: c.lighting,
        durationSec: c.durationSec,
        continuityBridgeNote: bridgeNotes[c.id] || null,
        flowPrompt: c.visualPrompt,
      })),
    };
    const blob = new Blob([JSON.stringify(pack, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'kinoflow-continuity-pack.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#0B0C0E] p-6 lg:p-8">
      <div className="max-w-7xl mx-auto space-y-5">
        <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4 border-b border-white/8 pb-5">
          <div>
            <h1 className="font-display text-2xl font-semibold text-zinc-100 tracking-tight">
              {t.storyboardHeading}
            </h1>
            <p className="text-sm text-zinc-400 mt-1">{t.storyboardSub}</p>
          </div>

          {/* Flow Prompt Box & Continuity Action Bar */}
          <div className="bg-[#12151C] border border-white/10 rounded-lg px-4 py-2.5 flex flex-wrap items-center gap-3 text-xs shrink-0">
            <div>
              <span className="text-zinc-400">Credits: </span>
              <span className="font-mono-tc tabular-nums font-semibold text-amber-300">
                {credits.dailyCreditsRemaining}/{credits.dailyCreditsMax}
              </span>
            </div>
            <span className="text-zinc-700">|</span>
            <div className="flex items-center gap-1.5">
              <span className="text-zinc-400">Image:</span>
              <select
                value={credits.selectedImageModel}
                onChange={(e) =>
                  onChangeCreditState({
                    selectedImageModel: e.target.value as 'nano_banana_2' | 'nano_banana_3',
                  })
                }
                className="bg-[#0B0C0E] border border-white/10 rounded px-2 py-1 text-xs text-zinc-100"
              >
                <option value="nano_banana_2">Nano Banana 2 (2 cr)</option>
                <option value="nano_banana_3">Nano Banana 3 (4 cr)</option>
              </select>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-zinc-400">Video:</span>
              <select
                value={credits.selectedVideoModel}
                onChange={(e) =>
                  onChangeCreditState({
                    selectedVideoModel: e.target.value as 'veo_omni_fast' | 'veo_omni_pro',
                  })
                }
                className="bg-[#0B0C0E] border border-white/10 rounded px-2 py-1 text-xs text-zinc-100"
              >
                <option value="veo_omni_fast">Veo / Omni Fast (10 cr)</option>
                <option value="veo_omni_pro">Veo / Omni 4K (15 cr)</option>
              </select>
            </div>
            <div className="flex items-center gap-1.5">
              <select
                value={targetEngine}
                onChange={(e) => setTargetEngine(e.target.value as 'video' | 'image')}
                className="bg-[#0B0C0E] border border-white/10 rounded px-2 py-1 text-xs text-amber-200"
              >
                <option value="video">Veo Motion</option>
                <option value="image">Nano Banana 2 Still</option>
              </select>
            </div>

            <button
              type="button"
              disabled={chainingContinuity || Boolean(batchProgress) || clips.length === 0}
              onClick={handleChainContinuity}
              className="px-2.5 py-1 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-emerald-200 rounded font-medium flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
              title={
                language === 'km'
                  ? 'តភ្ជាប់ចលនា និងទម្រង់មុខតួអង្គពីប្លង់មួយទៅប្លង់មួយ (Anti-Drift)'
                  : 'Chain last-frame continuity from Shot N-1 into Shot N to stop morphing'
              }
            >
              {chainingContinuity ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Link2 className="w-3.5 h-3.5 text-emerald-400" />
              )}
              <span>
                {chainingContinuity
                  ? language === 'km'
                    ? 'កំពុងភ្ជាប់ប្លង់...'
                    : 'Chaining...'
                  : language === 'km'
                  ? 'ភ្ជាប់ Continuity គ្រប់ប្លង់'
                  : 'Chain Continuity'}
              </span>
            </button>

            <button
              type="button"
              disabled={Boolean(batchProgress) || chainingContinuity || clips.length === 0}
              onClick={handleEnhanceAll}
              className="px-2.5 py-1 bg-amber-400 hover:bg-amber-300 text-zinc-950 rounded font-semibold flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
            >
              {batchProgress ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Wand2 className="w-3.5 h-3.5" />
              )}
              <span>
                {batchProgress
                  ? `${language === 'km' ? 'កំពុងពង្រឹង' : 'Enhancing'} ${batchProgress}`
                  : language === 'km'
                  ? 'ពង្រឹងគ្រប់ឈុត AI'
                  : 'Enhance All Shots'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleDownloadCallSheet}
              className="px-2.5 py-1 bg-[#1B1F28] hover:bg-zinc-700 border border-white/10 rounded text-zinc-200 flex items-center gap-1.5 whitespace-nowrap"
            >
              <FileDown className="w-3.5 h-3.5 text-amber-400" />
              <span>.TXT</span>
            </button>

            <button
              type="button"
              onClick={handleExportContinuityJson}
              className="px-2.5 py-1 bg-[#1B1F28] hover:bg-zinc-700 border border-white/10 rounded text-zinc-200 flex items-center gap-1.5 whitespace-nowrap"
              title="Export Locked Continuity Pack (.json)"
            >
              <Braces className="w-3.5 h-3.5 text-sky-400" />
              <span>.JSON</span>
            </button>

            <button
              type="button"
              onClick={() => setShowEstimator((v) => !v)}
              className={`px-2 py-1 rounded border text-xs flex items-center gap-1 whitespace-nowrap ${
                showEstimator
                  ? 'bg-amber-400/12 border-amber-400/40 text-amber-200'
                  : 'bg-[#1B1F28] border-white/10 text-zinc-400'
              }`}
            >
              <Calculator className="w-3.5 h-3.5" />
              <span>{language === 'km' ? 'គណនា 90m' : '90m Budget'}</span>
            </button>

            <button
              type="button"
              onClick={onGoToModels}
              className="text-amber-300 hover:text-amber-200 underline underline-offset-4 whitespace-nowrap"
            >
              {language === 'km' ? 'ក្រេឌីត' : 'Credits'}
            </button>
          </div>
        </div>

        {/* 90-Min Feature Production Scale & Retakes Estimator */}
        {showEstimator && (
          <div className="bg-[#12141A] border border-white/8 rounded-lg p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <div className="flex items-center gap-1.5 text-amber-300 font-medium">
                <Calculator className="w-3.5 h-3.5" />
                <span>{language === 'km' ? 'ផែនការភាពយន្តខ្នាតវែង៖' : 'Feature Film Scale:'}</span>
              </div>

              <label className="flex items-center gap-1.5 text-zinc-400">
                <span>{language === 'km' ? 'ប្រវែងរឿង' : 'Runtime'}</span>
                <select
                  value={targetRuntimeMin}
                  onChange={(e) => setTargetRuntimeMin(Number(e.target.value))}
                  className="bg-[#0B0C0E] border border-white/10 rounded px-2 py-1 text-zinc-100 font-mono-tc tabular-nums"
                >
                  <option value={15}>15 min</option>
                  <option value={30}>30 min</option>
                  <option value={60}>60 min</option>
                  <option value={90}>90 min</option>
                </select>
              </label>

              <label className="flex items-center gap-1.5 text-zinc-400">
                <span>{language === 'km' ? 'មធ្យម ១ ប្លង់' : 'Avg Cut'}</span>
                <select
                  value={avgShotSec}
                  onChange={(e) => setAvgShotSec(Number(e.target.value))}
                  className="bg-[#0B0C0E] border border-white/10 rounded px-2 py-1 text-zinc-100 font-mono-tc tabular-nums"
                >
                  <option value={4}>4s</option>
                  <option value={5}>5s</option>
                  <option value={6}>6s</option>
                </select>
              </label>

              <label className="flex items-center gap-1.5 text-zinc-400">
                <span>{language === 'km' ? 'ថតឡើងវិញ (Retakes)' : 'AI Retakes'}</span>
                <select
                  value={retakeFactor}
                  onChange={(e) => setRetakeFactor(Number(e.target.value))}
                  className="bg-[#0B0C0E] border border-white/10 rounded px-2 py-1 text-zinc-100 font-mono-tc tabular-nums"
                >
                  <option value={3}>3× / shot</option>
                  <option value={4}>4× / shot</option>
                  <option value={5}>5× / shot</option>
                  <option value={6}>6× / shot</option>
                </select>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-5 text-xs font-mono-tc tabular-nums">
              <div>
                <span className="text-zinc-500">{language === 'km' ? 'ប្លង់ត្រូវការ៖ ' : 'Shots Needed: '}</span>
                <span className="text-zinc-100 font-semibold">{targetShotsNeeded.toLocaleString()}</span>
              </div>
              <div>
                <span className="text-zinc-500">{language === 'km' ? 'វីដេអូ AI សរុប៖ ' : 'Est. Renders: '}</span>
                <span className="text-amber-300 font-semibold">{estimatedVideoTakes.toLocaleString()} clips</span>
              </div>
              <div>
                <span className="text-zinc-500">{language === 'km' ? 'ក្រេឌីតប្រហែល៖ ' : 'Est. Credits: '}</span>
                <span className="text-sky-300 font-semibold">{estimatedCreditsNeeded.toLocaleString()} cr</span>
              </div>
              <div>
                <span className="text-zinc-500">{language === 'km' ? 'ក្នុង Timeline៖ ' : 'Assembled: '}</span>
                <span className="text-emerald-300 font-semibold">
                  {activeTotalSec.toFixed(0)}s / {targetTotalSec.toLocaleString()}s ({assembledPct.toFixed(1)}%)
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Locked Character & Asset Consistency Bar */}
        <div className="bg-[#12141A] border border-white/8 rounded-lg px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-300 shrink-0 whitespace-nowrap">
            <Lock className="w-3.5 h-3.5" />
            <span>{language === 'km' ? 'ចាក់សោតួអង្គ និងសម្លៀកបំពាក់៖' : 'Character & Asset Lock:'}</span>
          </div>
          <input
            type="text"
            value={characterBible}
            onChange={(e) => onUpdateCharacterBible?.(e.target.value)}
            placeholder="Lock real actor face, age, wardrobe, hair & camera stock across every shot..."
            className="flex-1 bg-[#0B0C0E] border border-white/10 rounded px-3 py-1.5 text-xs text-zinc-200 focus:outline-none focus:border-emerald-400/50"
          />
          <span className="text-[11px] font-mono-tc tabular-nums text-zinc-500 shrink-0">
            {clips.length} {language === 'km' ? 'ប្លង់សកម្ម' : 'active shots'}
          </span>
        </div>

        {notice && (
          <div className="p-3 rounded-md bg-amber-950/40 border border-amber-500/30 text-xs text-amber-200 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {clips.map((clip, idx) => (
            <div
              key={clip.id}
              className="bg-[#12141A] border border-white/8 rounded-lg overflow-hidden flex flex-col"
            >
              <div className="relative h-52 bg-[#07080B] flex items-center justify-center overflow-hidden">
                <div
                  className={`relative overflow-hidden bg-black ${
                    aspectRatio === '9:16'
                      ? 'h-full aspect-[9/16]'
                      : aspectRatio === '4:5'
                      ? 'h-full aspect-[4/5]'
                      : aspectRatio === '1:1'
                      ? 'h-full aspect-square'
                      : aspectRatio === '4:3'
                      ? 'h-full aspect-[4/3]'
                      : aspectRatio === '21:9'
                      ? 'w-full aspect-[21/9]'
                      : aspectRatio === '2.39:1'
                      ? 'w-full aspect-[2.39/1]'
                      : 'w-full h-full'
                  }`}
                >
                  {clip.mediaType === 'video' ? (
                    <video
                      src={clip.mediaUrl}
                      muted
                      className="w-full h-full object-cover"
                      style={{ filter: buildCanvasFilter(clip.grade) }}
                    />
                  ) : (
                    <img
                      src={clip.mediaUrl}
                      alt={clip.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                      style={{ filter: buildCanvasFilter(clip.grade) }}
                    />
                  )}
                </div>
                <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/85 via-black/40 to-transparent pointer-events-none" />
                <div className="absolute bottom-2.5 left-3 right-3 flex items-end justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] font-mono-tc text-amber-300">
                      {String(idx + 1).padStart(2, '0')} · {clip.shotSize} · {clip.lens}
                    </div>
                    <div className="text-sm font-medium text-white truncate">{clip.title}</div>
                  </div>
                  <span className="text-xs font-mono-tc tabular-nums text-zinc-300 shrink-0">
                    {clip.durationSec.toFixed(1)}s
                  </span>
                </div>
              </div>

              <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                <div className="space-y-2">
                  <div className="text-[11px] font-mono-tc text-zinc-400">
                    {clip.slugline} · {clip.cameraMove}
                  </div>
                  {bridgeNotes[clip.id] && (
                    <div className="text-[11px] text-emerald-200/90 bg-emerald-500/8 border border-emerald-400/25 rounded px-2.5 py-1.5 leading-relaxed">
                      <span className="font-medium text-emerald-300">
                        {language === 'km' ? 'តំណភ្ជាប់ Continuity៖ ' : 'Continuity Bridge: '}
                      </span>
                      {bridgeNotes[clip.id]}
                    </div>
                  )}
                  <div>
                    <div className="flex items-center justify-between text-[11px] text-zinc-400 mb-1">
                      <span>Flow Prompt Box</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono-tc tabular-nums text-zinc-500">
                          Img {imageCost} cr / Vid {videoCost} cr
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopy(clip.id, clip.visualPrompt)}
                          className="text-zinc-400 hover:text-zinc-100 flex items-center gap-1"
                          title="Copy prompt"
                        >
                          {copiedId === clip.id ? (
                            <Check className="w-3 h-3 text-emerald-400" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                        </button>
                      </div>
                    </div>
                    <textarea
                      rows={3}
                      value={clip.visualPrompt}
                      onChange={(e) => onUpdateClip(clip.id, { visualPrompt: e.target.value })}
                      className="w-full bg-[#0B0C0E] border border-white/10 rounded p-2 text-xs text-zinc-200 resize-none focus:outline-none focus:border-amber-400/50"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/8">
                  <button
                    type="button"
                    onClick={() => handleEnhance(clip)}
                    disabled={enhancingId === clip.id}
                    className="px-3 py-1.5 bg-[#1B1F28] hover:bg-zinc-700 text-zinc-200 rounded text-xs font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors"
                  >
                    {enhancingId === clip.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Wand2 className="w-3.5 h-3.5 text-amber-400" />
                    )}
                    <span>{t.enhancePrompt}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onSelectShotInTimeline(clip.id)}
                    className="px-3 py-1.5 text-xs text-amber-300 hover:text-amber-200 flex items-center gap-1 whitespace-nowrap transition-colors"
                  >
                    <span>{language === 'km' ? 'បើកក្នុង Timeline' : 'Edit Shot'}</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

