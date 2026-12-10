import React, { useRef, useState } from 'react';
import { Send, Loader2, MessageSquare, Sparkles, Check } from 'lucide-react';
import {
  DirectorMessage,
  FilmProject,
  FlowCreditState,
  Language,
  LutPresetId,
  TransitionType,
} from '../types/cinema';
import { TRANSLATIONS } from '../i18n/translations';

interface CutAnalysis {
  critique: string;
  recommendedLut: LutPresetId;
  adjustments: Array<{
    clipId: string;
    recommendedDurationSec: number;
    recommendedTransition: TransitionType;
  }>;
}

interface DirectorAgentViewProps {
  project: FilmProject;
  language: Language;
  messages: DirectorMessage[];
  credits: FlowCreditState;
  onAddMessage: (msg: DirectorMessage) => void;
  onIncrementAgentCount: () => void;
  onApplyCutPolish: (analysis: CutAnalysis) => void;
}

export const DirectorAgentView: React.FC<DirectorAgentViewProps> = ({
  project,
  language,
  messages,
  credits,
  onAddMessage,
  onIncrementAgentCount,
  onApplyCutPolish,
}) => {
  const t = TRANSLATIONS[language];
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [analyzingCut, setAnalyzingCut] = useState(false);
  const [cutAnalysis, setCutAnalysis] = useState<CutAnalysis | null>(null);
  const [appliedPolish, setAppliedPolish] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const quickPrompts =
    language === 'km'
      ? [
          'សូមណែនាំប្លង់កាមេរ៉ា និងពន្លឺបែប Anamorphic សម្រាប់ឈុតភ្លៀងរាត្រី',
          'តើខ្ញុំគួររៀបចំចង្វាក់កាត់ត (Pacing) យ៉ាងណាដើម្បីបង្កើនភាពរំភើប?',
          'សរសេរការអត្ថាធិប្បាយជាភាសាខ្មែរសម្រាប់ឈុតបើកឆាកប្រាសាទ',
        ]
      : [
          'Suggest anamorphic lens & lighting ratios for our nocturnal rain scene',
          'How can I tighten the editing pacing across these 6 shots?',
          'Write a poetic opening voiceover narration for Scene 1',
        ];

  const handleAnalyzeCut = async () => {
    setAnalyzingCut(true);
    setError(null);
    setAppliedPolish(false);
    try {
      const resp = await fetch('/api/director/analyze-cut', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          aspectRatio: project.aspectRatio,
          language,
          clips: project.clips.map((c) => ({
            id: c.id,
            title: c.title,
            durationSec: c.durationSec,
            shotSize: c.shotSize,
            cameraMove: c.cameraMove,
          })),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Cut analysis failed.');
      setCutAnalysis(data);
      onIncrementAgentCount();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to analyze cut.');
    } finally {
      setAnalyzingCut(false);
    }
  };

  const sendMessage = async (textToSend?: string) => {
    const clean = (textToSend ?? input).trim();
    if (!clean || loading) return;

    const userMsg: DirectorMessage = {
      id: `msg-${Date.now()}`,
      role: 'user',
      text: clean,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    onAddMessage(userMsg);
    if (!textToSend) setInput('');
    setLoading(true);
    setError(null);

    try {
      const projectSummary = `Title: ${project.title}
Aspect Ratio: ${project.aspectRatio}, FPS: ${project.fps}
Shots (${project.clips.length}):
${project.clips
  .map(
    (c, i) =>
      `${i + 1}. ${c.title} (${c.slugline}) - ${c.shotSize}, ${c.lens}, ${c.cameraMove}, ${c.durationSec}s, LUT: ${c.grade.lut}`
  )
  .join('\n')}`;

      const payloadMessages = [...messages, userMsg].map((m) => ({
        role: m.role,
        text: m.text,
      }));

      const resp = await fetch('/api/director/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: payloadMessages,
          projectContext: projectSummary,
          language,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Director Agent unavailable.');
      }

      onIncrementAgentCount();
      onAddMessage({
        id: `msg-${Date.now()}-ai`,
        role: 'assistant',
        text: data.reply || 'No response received.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      });

      setTimeout(() => {
        scrollRef.current?.scrollTo({
          top: scrollRef.current.scrollHeight,
          behavior: 'smooth',
        });
      }, 60);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach Director Agent.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex-1 overflow-hidden bg-[#0B0C0E] flex flex-col">
      <div className="max-w-5xl w-full mx-auto flex-1 min-h-0 flex flex-col p-6 lg:p-8 gap-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-white/8 pb-4 shrink-0">
          <div>
            <h1 className="font-display text-2xl font-semibold text-zinc-100 tracking-tight">
              {t.agentHeading}
            </h1>
            <p className="text-sm text-zinc-400 mt-1">{t.agentSub}</p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className="text-xs font-mono-tc text-zinc-400">
              0 Flow credits · {credits.agentMessagesToday} / {credits.agentDailyLimit}
            </span>
            <button
              type="button"
              onClick={handleAnalyzeCut}
              disabled={analyzingCut}
              className="px-3.5 py-2 bg-[#1A1E28] hover:bg-zinc-800 border border-amber-400/40 rounded-md text-xs font-medium text-amber-200 flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              {analyzingCut ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              )}
              <span>
                {language === 'km' ? 'វិភាគចង្វាក់កាត់ត Timeline' : 'Analyze Timeline Cut'}
              </span>
            </button>
          </div>
        </div>

        {cutAnalysis && (
          <div className="bg-[#12161F] border border-amber-400/30 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shrink-0">
            <div className="space-y-1">
              <div className="text-xs font-mono-tc text-amber-300">
                Director Cut Critique · Suggested LUT: {cutAnalysis.recommendedLut}
              </div>
              <p className="text-xs text-zinc-200 leading-relaxed">{cutAnalysis.critique}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                onApplyCutPolish(cutAnalysis);
                setAppliedPolish(true);
              }}
              className="px-4 py-2 bg-amber-400 hover:bg-amber-300 text-zinc-950 font-semibold text-xs rounded-md flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              {appliedPolish && <Check className="w-3.5 h-3.5" />}
              <span>
                {appliedPolish
                  ? language === 'km'
                    ? 'បានអនុវត្តរួចរាល់'
                    : 'Applied to Timeline'
                  : language === 'km'
                  ? 'អនុវត្តចង្វាក់ & LUT នេះ'
                  : 'Apply Pacing & LUT'}
              </span>
            </button>
          </div>
        )}

        <div className="flex flex-wrap gap-2 shrink-0">
          {quickPrompts.map((qp) => (
            <button
              key={qp}
              type="button"
              onClick={() => void sendMessage(qp)}
              className="px-3 py-1.5 text-xs bg-[#14171F] hover:bg-[#1C202B] border border-white/10 rounded-md text-zinc-300 text-left transition-colors"
            >
              {qp}
            </button>
          ))}
        </div>

        <div
          ref={scrollRef}
          className="flex-1 min-h-0 overflow-y-auto bg-[#101217] border border-white/8 rounded-lg p-5 space-y-4"
        >
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto space-y-2 text-zinc-500">
              <MessageSquare className="w-8 h-8 text-amber-400/70" />
              <div className="text-sm font-medium text-zinc-300">
                {language === 'km'
                  ? 'ចាប់ផ្ដើមពិភាក្សាជាមួយអ្នកដឹកនាំភាពយន្ត AI'
                  : 'Start a session with your AI Film Director'}
              </div>
              <p className="text-xs leading-relaxed">
                {language === 'km'
                  ? 'ភ្នាក់ងារដឹកនាំស្គាល់ឈុតទាំងអស់ក្នុង Timeline បច្ចុប្បន្នរបស់អ្នក ហើយមិនកាត់ក្រេឌីត Flow ឡើយ។'
                  : 'The Director Agent sees every shot, lens, and LUT in your active timeline and uses zero Flow credits.'}
              </p>
            </div>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div className="text-[11px] font-mono-tc text-zinc-500 mb-1">
                  {m.role === 'user' ? 'Filmmaker' : 'Director Agent'} · {m.timestamp}
                </div>
                <div
                  className={`max-w-[82%] rounded-lg px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'bg-amber-400/15 border border-amber-400/30 text-amber-50'
                      : 'bg-[#171A22] border border-white/8 text-zinc-200'
                  }`}
                >
                  {m.text}
                </div>
              </div>
            ))
          )}
          {loading && (
            <div className="flex items-center gap-2 text-xs text-zinc-400">
              <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
              <span>{language === 'km' ? 'កំពុងគិតប្លង់កាមេរ៉ា...' : 'Analyzing scene blocking...'}</span>
            </div>
          )}
        </div>

        {error && (
          <div className="p-3 rounded-md bg-red-950/60 border border-red-500/30 text-xs text-red-200 shrink-0">
            {error}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage();
          }}
          className="flex items-center gap-3 shrink-0"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t.agentPlaceholder}
            className="flex-1 bg-[#12141A] border border-white/12 rounded-md px-4 py-2.5 text-sm text-zinc-100 focus:outline-none focus:border-amber-400/60"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="px-5 py-2.5 bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-zinc-950 font-semibold text-xs rounded-md flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{t.send}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
