import React, { useState } from 'react';
import { Wand2, Loader2, ArrowUpRight, AlertCircle, FileDown, Copy, Check } from 'lucide-react';
import { AspectRatioMode, FlowCreditState, Language, ShotClip } from '../types/cinema';
import { buildCanvasFilter } from '../utils/canvasRenderer';
import { TRANSLATIONS } from '../i18n/translations';

interface StoryboardViewProps {
  clips: ShotClip[];
  aspectRatio?: AspectRatioMode;
  characterBible?: string;
  language: Language;
  credits: FlowCreditState;
  onUpdateClip: (id: string, patch: Partial<ShotClip>) => void;
  onSelectShotInTimeline: (id: string) => void;
  onChangeCreditState: (patch: Partial<FlowCreditState>) => void;
  onGoToModels: () => void;
}

export const StoryboardView: React.FC<StoryboardViewProps> = ({
  clips,
  aspectRatio = '16:9',
  characterBible,
  language,
  credits,
  onUpdateClip,
  onSelectShotInTimeline,
  onChangeCreditState,
  onGoToModels,
}) => {
  const t = TRANSLATIONS[language];
  const [enhancingId, setEnhancingId] = useState<string | null>(null);
  const [batchProgress, setBatchProgress] = useState<string | null>(null);
  const [targetEngine, setTargetEngine] = useState<'video' | 'image'>('video');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const imageCost = credits.selectedImageModel === 'nano_banana_3' ? 4 : 2;
  const videoCost = credits.selectedVideoModel === 'veo_omni_pro' ? 15 : 10;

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
    if (clips.length === 0 || batchProgress) return;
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
      `Total Shots: ${clips.length} | Total Duration: ${clips.reduce((a, c) => a + c.durationSec, 0).toFixed(1)}s`,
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

  return (
    <div className="flex-1 overflow-y-auto bg-[#0B0C0E] p-6 lg:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-white/8 pb-5">
          <div>
            <h1 className="font-display text-2xl font-semibold text-zinc-100 tracking-tight">
              {t.storyboardHeading}
            </h1>
            <p className="text-sm text-zinc-400 mt-1">{t.storyboardSub}</p>
          </div>

          {/* Flow Prompt Box Credit Check Bar */}
          <div className="bg-[#12151C] border border-white/10 rounded-lg px-4 py-2.5 flex flex-wrap items-center gap-4 text-xs shrink-0">
            <div>
              <span className="text-zinc-400">Daily Flow Credits: </span>
              <span className="font-mono-tc font-semibold text-amber-300">
                {credits.dailyCreditsRemaining} / {credits.dailyCreditsMax}
              </span>
            </div>
            <span className="text-zinc-600">·</span>
            <div className="flex items-center gap-2">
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
            <div className="flex items-center gap-2">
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
            <div className="flex items-center gap-2">
              <span className="text-zinc-400">{language === 'km' ? 'ពង្រឹង Prompt៖' : 'Optimize:'}</span>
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
              disabled={Boolean(batchProgress) || clips.length === 0}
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
              <span>{language === 'km' ? 'ទាញយកតារាងប្លង់ថត' : 'Shot List (.txt)'}</span>
            </button>
            <button
              type="button"
              onClick={onGoToModels}
              className="text-amber-300 hover:text-amber-200 underline underline-offset-4 whitespace-nowrap"
            >
              {language === 'km' ? 'ពិនិត្យតម្លៃក្រេឌីត' : 'Credit Rules'}
            </button>
          </div>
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
                  <span className="text-xs font-mono-tc text-zinc-300 shrink-0">
                    {clip.durationSec.toFixed(1)}s
                  </span>
                </div>
              </div>

              <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                <div className="space-y-2">
                  <div className="text-[11px] font-mono-tc text-zinc-400">
                    {clip.slugline} · {clip.cameraMove}
                  </div>
                  <div>
                    <div className="flex items-center justify-between text-[11px] text-zinc-400 mb-1">
                      <span>Flow Prompt Box</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono-tc text-zinc-500">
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
                    className="px-3 py-1.5 bg-[#1B1F28] hover:bg-zinc-700 text-zinc-200 rounded text-xs font-medium flex items-center gap-1.5 transition-colors"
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
                    className="px-3 py-1.5 text-xs text-amber-300 hover:text-amber-200 flex items-center gap-1 transition-colors"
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
