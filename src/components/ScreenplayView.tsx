import React, { useState } from 'react';
import { Clapperboard, Loader2, ArrowRight, Sparkles } from 'lucide-react';
import {
  CameraMotion,
  Language,
  LutPresetId,
  ShotClip,
  SubtitleCue,
} from '../types/cinema';
import { LUT_PRESETS, STARTER_STILLS } from '../data/starterProject';
import { TRANSLATIONS } from '../i18n/translations';

interface BreakdownShot {
  title: string;
  slugline: string;
  shotSize: string;
  lens: string;
  cameraMove: CameraMotion;
  lighting: string;
  durationSec: number;
  dialogue: string;
  visualPrompt: string;
}

interface BreakdownResult {
  projectTitle: string;
  logline: string;
  suggestedLut: LutPresetId;
  shots: BreakdownShot[];
}

interface ScreenplayViewProps {
  language: Language;
  onApplyBreakdown: (
    title: string,
    clips: ShotClip[],
    subtitles: SubtitleCue[]
  ) => void;
}

export const ScreenplayView: React.FC<ScreenplayViewProps> = ({
  language,
  onApplyBreakdown,
}) => {
  const t = TRANSLATIONS[language];
  const [premise, setPremise] = useState(
    'អ្នកដឹកនាំភាពយន្តវ័យក្មេងម្នាក់ធ្វើដំណើរទៅកាន់ប្រាសាទបុរាណកណ្តាលអ័ព្ទភ្នំ ដើម្បីស្វែងរកដុំហ្វីល ៣៥ មីលីម៉ែត្រចុងក្រោយរបស់ឪពុកគាត់ ដែលលាក់ទុកអាថ៌កំបាំងប្រវត្តិសាស្ត្រ។'
  );
  const [genre, setGenre] = useState('Cinema Mystery Drama');
  const [shotCount, setShotCount] = useState(6);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<BreakdownResult | null>(null);

  const handleGenerate = async () => {
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch('/api/screenplay/breakdown', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          premise,
          genre,
          shotCount,
          language,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Failed to generate screenplay breakdown.');
      }
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach breakdown service.');
    } finally {
      setLoading(false);
    }
  };

  const handleLoadToTimeline = () => {
    if (!result || !Array.isArray(result.shots)) return;
    const lutKey: LutPresetId = LUT_PRESETS[result.suggestedLut] ? result.suggestedLut : 'angkor_amber';
    const grade = { lut: lutKey, ...LUT_PRESETS[lutKey].grade };

    let cursor = 0;
    const newClips: ShotClip[] = [];
    const newSubs: SubtitleCue[] = [];

    result.shots.forEach((s, idx) => {
      const still = STARTER_STILLS[idx % STARTER_STILLS.length];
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

      newClips.push({
        id: `clip-gen-${Date.now()}-${idx}`,
        title: s.title || `Shot ${idx + 1}`,
        slugline: s.slugline || `SCENE ${idx + 1}`,
        mediaType: 'image',
        mediaUrl: still.url,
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
        visualPrompt: s.visualPrompt || '',
        grade,
      });

      if (s.dialogue && s.dialogue.trim()) {
        newSubs.push({
          id: `sub-gen-${Date.now()}-${idx}`,
          startTimeSec: cursor + 0.4,
          endTimeSec: cursor + dur - 0.3,
          text: s.dialogue.trim(),
        });
      }
      cursor += dur;
    });

    onApplyBreakdown(result.projectTitle || 'Untitled Film', newClips, newSubs);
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
          <div className="text-xs text-zinc-400 font-mono-tc whitespace-nowrap">
            Model: gemini-4-hydrogen · 0 Flow credits
          </div>
        </div>

        {/* Input Architect Form */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-[#12141A] border border-white/8 rounded-lg p-5 space-y-4">
            <label className="block text-xs font-medium text-zinc-300">
              {language === 'km'
                ? 'គំនិតសាច់រឿង ឬអត្ថបទភាពយន្ត (ខ្មែរ ឬ អង់គ្លេស)'
                : 'Story Premise or Script Excerpt'}
            </label>
            <textarea
              rows={5}
              value={premise}
              onChange={(e) => setPremise(e.target.value)}
              className="w-full bg-[#0B0C0E] border border-white/10 rounded-md p-3 text-sm text-zinc-100 leading-relaxed focus:outline-none focus:border-amber-400/60"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-zinc-400 mb-1.5">
                  {language === 'km' ? 'ប្រភេទភាពយន្ត (Genre)' : 'Cinema Genre'}
                </label>
                <select
                  value={genre}
                  onChange={(e) => setGenre(e.target.value)}
                  className="w-full bg-[#0B0C0E] border border-white/10 rounded-md px-3 py-2 text-xs text-zinc-100"
                >
                  <option value="Cinema Mystery Drama">Cinema Mystery Drama</option>
                  <option value="Sci-Fi Atmospheric Epic">Sci-Fi Atmospheric Epic</option>
                  <option value="Neo-Noir Thriller">Neo-Noir Thriller</option>
                  <option value="Historical Documentary">Historical Documentary</option>
                  <option value="Luxury Brand Commercial">Luxury Brand Commercial</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1.5">
                  {language === 'km' ? 'ចំនួនប្លង់ថត' : 'Target Shot Count'} ({shotCount})
                </label>
                <input
                  type="range"
                  min={3}
                  max={8}
                  value={shotCount}
                  onChange={(e) => setShotCount(Number(e.target.value))}
                  className="w-full mt-2"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={handleGenerate}
                disabled={loading || !premise.trim()}
                className="px-5 py-2.5 bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-zinc-950 font-semibold text-xs rounded-md flex items-center gap-2 transition-colors"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Clapperboard className="w-4 h-4" />
                )}
                <span>{t.generateBreakdown}</span>
              </button>

              {result && (
                <button
                  type="button"
                  onClick={handleLoadToTimeline}
                  className="px-4 py-2.5 bg-[#1D222D] hover:bg-zinc-700 text-zinc-100 border border-amber-400/40 font-medium text-xs rounded-md flex items-center gap-2 transition-colors"
                >
                  <span>{t.sendToTimeline}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-amber-300" />
                </button>
              )}
            </div>

            {error && (
              <div className="p-3 rounded-md bg-red-950/60 border border-red-500/30 text-xs text-red-200">
                {error}
              </div>
            )}
          </div>

          <div className="bg-[#12141A] border border-white/8 rounded-lg p-5 space-y-3">
            <div className="text-xs font-semibold text-zinc-200">
              {language === 'km' ? 'គន្លឹះសរសេរសាច់រឿងកម្រិតខ្ពស់' : 'Production Breakdown Guide'}
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed">
              {language === 'km'
                ? 'បញ្ជាក់ទីតាំង ពេលវេលា (ព្រលឹម, រាត្រីភ្លៀង) អារម្មណ៍តួអង្គ និងរចនាបថពន្លឺ ដើម្បីឱ្យ AI បង្កើតតារាងប្លង់ថតដែលមានលក្ខណៈបច្ចេកទេសត្រឹមត្រូវ។'
                : 'Include location, time of day, emotional beat, and atmosphere so the architect outputs lens specs, blocking, lighting ratios, and Flow-ready prompts.'}
            </p>
            <div className="pt-2 border-t border-white/8 space-y-2 text-xs text-zinc-400">
              <div className="flex justify-between">
                <span>Shot Sizes</span>
                <span className="font-mono-tc text-zinc-300">EWS · WS · MCU · ECU</span>
              </div>
              <div className="flex justify-between">
                <span>Optical Lenses</span>
                <span className="font-mono-tc text-zinc-300">24mm · 35mm · 50mm · 85mm</span>
              </div>
              <div className="flex justify-between">
                <span>Auto Sync</span>
                <span className="text-amber-300">Timeline V1 + S1 Subs</span>
              </div>
            </div>
          </div>
        </div>

        {/* Breakdown Results Table / Cards */}
        {result && (
          <div className="space-y-4">
            <div className="bg-[#12141A] border border-white/8 rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-amber-300">
                  {result.projectTitle}
                </h2>
                <p className="text-xs text-zinc-300 mt-1">{result.logline}</p>
              </div>
              <div className="text-xs font-mono-tc text-zinc-400 shrink-0">
                LUT: {result.suggestedLut} · {result.shots?.length ?? 0} Shots
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {result.shots?.map((shot, idx) => (
                <div
                  key={`${shot.slugline}-${idx}`}
                  className="bg-[#12141A] border border-white/8 rounded-lg p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs font-mono-tc text-amber-300">
                        SHOT {String(idx + 1).padStart(2, '0')} · {shot.shotSize} · {shot.lens}
                      </div>
                      <h3 className="text-sm font-semibold text-zinc-100 mt-0.5">{shot.title}</h3>
                    </div>
                    <span className="text-xs font-mono-tc text-zinc-400 shrink-0">
                      {shot.durationSec}s
                    </span>
                  </div>

                  <div className="text-[11px] font-mono-tc text-zinc-400">{shot.slugline}</div>

                  <div className="text-xs text-zinc-300 space-y-1">
                    <div>
                      <span className="text-zinc-500">Camera:</span> {shot.cameraMove}
                    </div>
                    <div>
                      <span className="text-zinc-500">Lighting:</span> {shot.lighting}
                    </div>
                    {shot.dialogue && (
                      <div className="pt-1 text-zinc-200 italic">“{shot.dialogue}”</div>
                    )}
                  </div>

                  <div className="pt-2 border-t border-white/8 text-[11px] text-zinc-400 flex items-start gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                    <span>{shot.visualPrompt}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
