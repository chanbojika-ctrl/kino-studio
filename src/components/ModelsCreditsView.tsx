import React from 'react';
import { FlowCreditState, Language } from '../types/cinema';
import { TRANSLATIONS } from '../i18n/translations';

interface ModelsCreditsViewProps {
  language: Language;
  credits: FlowCreditState;
  onChangeCredits: (patch: Partial<FlowCreditState>) => void;
  onResetDailyCredits: () => void;
}

export const ModelsCreditsView: React.FC<ModelsCreditsViewProps> = ({
  language,
  credits,
  onChangeCredits,
  onResetDailyCredits,
}) => {
  const t = TRANSLATIONS[language];

  const activeEngine = credits.preferredAiEngine ?? 'auto';

  const modelTable = [
    {
      name: 'Meta AI · Llama 4 Maverick',
      modelId: 'Llama-4-Maverick-17B-128E-Instruct-FP8',
      cost: '0 Flow credits',
      availability: 'Active via META_AI_API_KEY or Smart Auto',
      purpose:
        language === 'km'
          ? 'យុទ្ធសាស្ត្រ Meta Reels, Ads Copy និងភ្នាក់ងារដឹកនាំ'
          : 'Meta Reels & FB Ads copy, creative hooks & director chat',
    },
    {
      name: 'Meta AI · Llama 4 Scout',
      modelId: 'Llama-4-Scout-17B-16E-Instruct-FP8',
      cost: '0 Flow credits',
      availability: 'Optional fast reasoning via META_AI_MODEL',
      purpose:
        language === 'km'
          ? 'ពង្រីកគំនិតរឿងរហ័ស និងបំបែកអក្ខរាវិរុទ្ធ'
          : 'High-speed story expansion & multi-platform localization',
    },
    {
      name: 'Flow Agent / Director Chat',
      modelId: 'gemini-4-hydrogen',
      cost: '0 credits',
      availability: 'Active now · Daily message limit per plan',
      purpose: language === 'km' ? 'ប្រឹក្សាសាច់រឿង ប្លង់កាមេរ៉ា និងពន្លឺ' : 'Script breakdown, camera blocking & directing',
    },
    {
      name: 'Nano Banana 2 (Gemini 3.1 Flash Image)',
      modelId: 'gemini-3.1-flash-lite-image',
      cost: '2 credits / frame',
      availability: 'Gemini app · Google AI Studio · Google Flow (Paid API key)',
      purpose: language === 'km' ? 'បង្កើតរូបភាព Storyboard រហ័ស' : 'Fast storyboard keyframes & concept art',
    },
    {
      name: 'Nano Banana 3',
      modelId: 'gemini-nano-banana-3',
      cost: '4 credits / frame',
      availability: 'Google AI Studio · Google Flow (Paid API key)',
      purpose: language === 'km' ? 'រូបភាពភាពយន្ត 1K–4K កម្រិតខ្ពស់' : '1K–4K production stills & search-grounded frames',
    },
    {
      name: 'Veo / Gemini Omni Video',
      modelId: 'gemini-omni-1.2-flash',
      cost: '10–15 credits / clip',
      availability: 'Google Flow · AI Studio (Paid API key)',
      purpose: language === 'km' ? 'បង្កើតវីដេអូ 3–15 វិនាទី និងពង្រីកឈុត' : 'Text/Image-to-Video, editing & clip extension',
    },
    {
      name: 'Cinema Voiceover & Dialogue TTS',
      modelId: 'gemini-3.8-flash-tts',
      cost: '0 Flow credits',
      availability: 'Active now in Voice Studio',
      purpose: language === 'km' ? 'បង្កើតសំឡេងពណ៌នា និងសន្ទនាតួអង្គ ២ នាក់' : 'Narrator & dual-speaker screenplay dialogue',
    },
  ];

  return (
    <div className="flex-1 overflow-y-auto bg-[#0B0C0E] p-6 lg:p-8">
      <div className="max-w-6xl mx-auto space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/8 pb-5">
          <div>
            <h1 className="font-display text-2xl font-semibold text-zinc-100 tracking-tight">
              {t.modelsHeading}
            </h1>
            <p className="text-sm text-zinc-400 mt-1">{t.modelsSub}</p>
          </div>
          <button
            type="button"
            onClick={onResetDailyCredits}
            className="px-3.5 py-2 text-xs font-medium bg-[#181B22] hover:bg-zinc-800 border border-white/10 rounded-md text-zinc-200 whitespace-nowrap shrink-0 transition-colors"
          >
            {language === 'km' ? 'កំណត់ក្រេឌីតប្រចាំថ្ងៃឡើងវិញ (50)' : 'Reset Daily Credits (50)'}
          </button>
        </div>

        {/* Daily Quota Summary Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-[#12141A] border border-white/8 rounded-lg p-5">
            <div className="text-xs text-zinc-400">
              {language === 'km' ? 'ក្រេឌីត Flow ប្រចាំថ្ងៃ' : 'Daily Flow Credits'}
            </div>
            <div className="font-mono-tc text-2xl font-semibold text-amber-300 mt-1.5">
              {credits.dailyCreditsRemaining} / {credits.dailyCreditsMax}
            </div>
            <div className="text-xs text-zinc-500 mt-2">
              {language === 'km'
                ? 'វីដេអូប្រើក្រេឌីតច្រើនជាងរូបភាព។ ពិនិត្យតម្លៃមុនពេលបង្កើត។'
                : 'Video generation costs more credits than image generation.'}
            </div>
          </div>

          <div className="bg-[#12141A] border border-white/8 rounded-lg p-5">
            <div className="text-xs text-zinc-400">
              {language === 'km' ? 'ការសន្ទនា Flow Agent' : 'Flow Agent Messages'}
            </div>
            <div className="font-mono-tc text-2xl font-semibold text-zinc-100 mt-1.5">
              {credits.agentMessagesToday} / {credits.agentDailyLimit}
            </div>
            <div className="text-xs text-zinc-500 mt-2">
              {language === 'km'
                ? '0 ក្រេឌីត Flow · មានដែនកំណត់សារប្រចាំថ្ងៃតាមគម្រោង។'
                : '0 Flow credits used · Subject to daily plan message limit.'}
            </div>
          </div>

          <div className="bg-[#12141A] border border-white/8 rounded-lg p-5">
            <div className="text-xs text-zinc-400">
              {language === 'km' ? 'គម្រោងកាត់ត និងនាំចេញ' : 'Editing & Export Tier'}
            </div>
            <div className="mt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={() => onChangeCredits({ selectedEditPlan: 'capcut_free' })}
                className={`px-3 py-1.5 rounded text-xs font-medium border transition-colors ${
                  credits.selectedEditPlan === 'capcut_free'
                    ? 'bg-amber-400 text-zinc-950 border-amber-400'
                    : 'bg-[#181B22] text-zinc-300 border-white/10'
                }`}
              >
                Free Plan
              </button>
              <button
                type="button"
                onClick={() => onChangeCredits({ selectedEditPlan: 'capcut_pro' })}
                className={`px-3 py-1.5 rounded text-xs font-medium border transition-colors ${
                  credits.selectedEditPlan === 'capcut_pro'
                    ? 'bg-amber-400 text-zinc-950 border-amber-400'
                    : 'bg-[#181B22] text-zinc-300 border-white/10'
                }`}
              >
                Paid Pro Plan
              </button>
            </div>
            <div className="text-xs text-zinc-500 mt-2">
              {language === 'km'
                ? 'CapCut និងកម្មវិធីនាំចេញខ្លះទាមទារគម្រោងបង់ប្រាក់សម្រាប់ Effects កម្រិតខ្ពស់។'
                : 'Some effects and high-bitrate exports require a paid plan.'}
            </div>
          </div>
        </div>

        {/* Active AI Reasoning Engine Switch */}
        <div className="bg-[#12141A] border border-white/8 rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-sm font-semibold text-zinc-100">
              {language === 'km' ? 'ម៉ាស៊ីនគិតវិភាគ AI ចម្បង (Meta AI & Gemini)' : 'Primary AI Reasoning Engine'}
            </div>
            <p className="text-xs text-zinc-400 mt-0.5">
              {language === 'km'
                ? 'ជ្រើសរើស Meta AI (Llama 4) ឬ Gemini 4 ឬប្រើ Smart Auto ដើម្បីភ្ជាប់ទាំងពីរដោយស្វ័យប្រវត្តិ។'
                : 'Route Director Chat, Screenplay Expansion, and Meta Reels Ads through Meta Llama 4, Gemini 4, or Smart Auto.'}
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-md bg-[#0B0C0E] border border-white/10 shrink-0">
            {(
              [
                { id: 'auto', labelKm: 'Smart Auto (Meta + Gemini)', labelEn: 'Smart Auto' },
                { id: 'meta_llama', labelKm: 'Meta AI · Llama 4', labelEn: 'Meta Llama 4' },
                { id: 'gemini', labelKm: 'Gemini 4 Hydrogen', labelEn: 'Gemini 4' },
              ] as const
            ).map((eng) => (
              <button
                key={eng.id}
                type="button"
                onClick={() => onChangeCredits({ preferredAiEngine: eng.id })}
                className={`px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeEngine === eng.id
                    ? 'bg-amber-400 text-zinc-950 font-semibold'
                    : 'text-zinc-300 hover:text-zinc-100'
                }`}
              >
                {language === 'km' ? eng.labelKm : eng.labelEn}
              </button>
            ))}
          </div>
        </div>

        {/* Models & Credit Cost Matrix */}
        <div className="bg-[#12141A] border border-white/8 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-white/8 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-zinc-100">
              {language === 'km' ? 'តារាងម៉ូដែល AI និងតម្លៃក្រេឌីត' : 'Model & Credit Verification Table'}
            </h2>
            <span className="text-xs text-zinc-500">
              {language === 'km'
                ? 'ម៉ូដែល មុខងារ និងតម្លៃអាចផ្លាស់ប្តូរញឹកញាប់'
                : 'Models, features & prices change frequently'}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/8 text-[11px] font-mono-tc text-zinc-400 bg-[#151820]">
                  <th className="py-2.5 px-4 font-medium">Model</th>
                  <th className="py-2.5 px-4 font-medium">Identifier</th>
                  <th className="py-2.5 px-4 font-medium">Credit Cost</th>
                  <th className="py-2.5 px-4 font-medium">Availability</th>
                  <th className="py-2.5 px-4 font-medium">Studio Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/6 text-xs">
                {modelTable.map((row) => (
                  <tr key={row.modelId} className="hover:bg-white/[0.02]">
                    <td className="py-3 px-4 font-medium text-zinc-100 whitespace-nowrap">{row.name}</td>
                    <td className="py-3 px-4 font-mono-tc text-zinc-400 whitespace-nowrap">{row.modelId}</td>
                    <td className="py-3 px-4 font-mono-tc text-amber-300 whitespace-nowrap">{row.cost}</td>
                    <td className="py-3 px-4 text-zinc-300">{row.availability}</td>
                    <td className="py-3 px-4 text-zinc-400">{row.purpose}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Editing & Export Plan Comparison */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="bg-[#12141A] border border-white/8 rounded-lg p-5 space-y-3">
            <div className="text-xs text-zinc-400">For solo creators & rough cuts</div>
            <div className="flex items-baseline justify-between">
              <h3 className="font-display text-lg font-semibold text-zinc-100">Free Studio & CapCut Free</h3>
              <span className="font-mono-tc text-sm text-zinc-300">$0 / month</span>
            </div>
            <div className="border-t border-white/8 pt-3 space-y-2 text-xs text-zinc-300">
              <div className="flex justify-between">
                <span>Daily Flow Credits</span>
                <span className="font-mono-tc text-zinc-200">50 credits / day</span>
              </div>
              <div className="flex justify-between">
                <span>Browser NLE Canvas Export</span>
                <span className="font-mono-tc text-zinc-200">720p & 1080p WebM + SRT</span>
              </div>
              <div className="flex justify-between">
                <span>Color Grading & LUTs</span>
                <span className="font-mono-tc text-zinc-200">6 Built-in Cinema LUTs</span>
              </div>
              <div className="flex justify-between">
                <span>Flow Agent Chat</span>
                <span className="font-mono-tc text-zinc-200">0 credits (50 msgs / day)</span>
              </div>
            </div>
          </div>

          <div className="bg-[#12141A] border border-amber-400/30 rounded-lg p-5 space-y-3">
            <div className="text-xs text-amber-300">For commercial studios & finishing</div>
            <div className="flex items-baseline justify-between">
              <h3 className="font-display text-lg font-semibold text-zinc-100">Paid API Key & Pro Finishing</h3>
              <span className="font-mono-tc text-sm text-amber-300">Billing Enabled</span>
            </div>
            <div className="border-t border-white/8 pt-3 space-y-2 text-xs text-zinc-300">
              <div className="flex justify-between">
                <span>Cloud Image Generation</span>
                <span className="font-mono-tc text-zinc-200">Nano Banana 2 & 3 (up to 4K)</span>
              </div>
              <div className="flex justify-between">
                <span>Cloud Video Generation</span>
                <span className="font-mono-tc text-zinc-200">Veo / Omni Flash (up to 4K)</span>
              </div>
              <div className="flex justify-between">
                <span>Pro Effects & Finishing</span>
                <span className="font-mono-tc text-zinc-200">Advanced optical & export tiers</span>
              </div>
              <div className="flex justify-between">
                <span>API Key Management</span>
                <span className="font-mono-tc text-zinc-200">Settings &gt; Secrets</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
