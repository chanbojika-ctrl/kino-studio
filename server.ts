import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '32mb' }));

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const GEMINI_TEXT_FALLBACK_CHAIN = [
  'gemini-4-hydrogen',
  'gemini-helium',
  'gemini-3.5-flash-lite',
] as const;

async function generateWithFallback(
  params: Parameters<typeof ai.models.generateContent>[0]
): Promise<{ response: Awaited<ReturnType<typeof ai.models.generateContent>>; modelUsed: string }> {
  const candidates =
    params.model === 'gemini-4-hydrogen'
      ? GEMINI_TEXT_FALLBACK_CHAIN
      : ([params.model] as const);

  let lastErr: unknown;
  for (const model of candidates) {
    try {
      const response = await ai.models.generateContent({
        ...params,
        model,
      });
      return { response, modelUsed: model };
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient =
        msg.includes('503') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('high demand') ||
        msg.includes('overloaded') ||
        msg.includes('429') ||
        msg.includes('RESOURCE_EXHAUSTED');
      if (!isTransient) throw err;
    }
  }
  throw lastErr;
}

function formatApiError(err: unknown): { status: number; error: string } {
  const message = err instanceof Error ? err.message : String(err);
  if (message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED') || message.includes('403')) {
    return {
      status: 403,
      error: 'API key is missing or invalid. Check GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
    return {
      status: 429,
      error: 'API quota reached. Please wait a moment or check your billing tier in Settings > Secrets.',
    };
  }
  return {
    status: 500,
    error: message || 'Unexpected server error while calling Gemini API.',
  };
}

const KHMER_ORTHOGRAPHY_RULE = `When outputting Khmer text, strictly follow the official Khmer Dictionary (វចនានុក្រមខ្មែរ សម្ដេចព្រះសង្ឃរាជ ជួន ណាត / National Institute of Khmer Language) orthography rules:
- Use subscript ដ (្ដ) instead of ត (្ត) in words such as: កណ្ដាល, ស្ដាប់, ស្ដាំ, ស្ដារ, ចាប់ផ្ដើម, ផ្ដល់, ផ្ដេក, បណ្ដាល, បណ្ដាញ, សម្ដេច, អណ្ដាត.
- Use standard Chuon Nath spellings: បំប្លែង (not បម្លែង), រចនាបថ (not រចនាប័ទ្ម), កម្រិត (not កំរិត), សំឡេង (not សំលេង), ឱ្យ (not អោយ), តុល្យភាព, អក្ខរាវិរុទ្ធ, ផ្ទាល់ខ្លួន.
- Ensure proper Khmer Unicode consonant-subscript (ជើងអក្សរ) and vowel ordering without stray spaces inside words.`;

const LIVE_ACTION_HUMAN_CINEMA_RULE = `Production Realism Standard (Live-Action Human Cinema):
- Write as authentic LIVE-ACTION FILM performed by REAL HUMAN ACTORS on real physical sets/locations (never 3D CGI, never animation, never cartoon, never stylized plastic AI faces).
- For Khmer Live-Action Cinema: cast real Cambodian human actors with authentic Southeast Asian features, natural skin pores, candid micro-expressions, sweat/wind in hair, realistic local wardrobe (cotton/silk krama, linen shirts, everyday Cambodian attire), and grounded real-world locations in Cambodia (stilt houses, golden rice paddies, wet Phnom Penh streets, mossy temple courtyards, local cafés).
- Write Khmer dialogue that sounds natural, heartfelt, and idiomatic to real Cambodian speech—not stiff literal translation.
- Every imagePrompt (Nano Banana 2) and videoPrompt (Google Flow / Veo) MUST explicitly state "Live-action 35mm cinema photograph / footage, real human Cambodian actors, natural skin texture, ARRI Alexa / Cooke Anamorphic optics, practical lighting, realistic motion physics, no CGI, no animation, no 3D render".`;

type RequestedAiEngine = 'auto' | 'meta_llama' | 'gemini';

function getMetaAiConfig() {
  const apiKey = (process.env.META_AI_API_KEY || process.env.LLAMA_API_KEY || '').trim();
  const baseUrl = (process.env.META_AI_BASE_URL || 'https://api.llama.com/v1').replace(/\/+$/, '');
  const model = (process.env.META_AI_MODEL || 'Llama-4-Maverick-17B-128E-Instruct-FP8').trim();
  return { apiKey, baseUrl, model };
}

function shouldUseMetaLlama(
  requested?: RequestedAiEngine
): { useMeta: boolean; fallbackFromMeta?: boolean; error?: string } {
  const metaCfg = getMetaAiConfig();
  const hasGemini = Boolean(process.env.GEMINI_API_KEY);
  if (requested === 'meta_llama') {
    if (!metaCfg.apiKey) {
      if (hasGemini) {
        return { useMeta: false, fallbackFromMeta: true };
      }
      return {
        useMeta: false,
        error:
          'Neither META_AI_API_KEY nor GEMINI_API_KEY is configured in Settings > Secrets.',
      };
    }
    return { useMeta: true };
  }
  if (requested === 'auto' && metaCfg.apiKey) {
    return { useMeta: true };
  }
  return { useMeta: false };
}

function stripMarkdownJsonFence(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match ? match[1].trim() : trimmed;
}

async function callMetaAiLlama(opts: {
  systemInstruction: string;
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  expectJson?: boolean;
}): Promise<{ text: string; modelUsed: string }> {
  const { apiKey, baseUrl, model } = getMetaAiConfig();
  if (!apiKey) {
    throw new Error('META_AI_API_KEY is not configured in Settings > Secrets.');
  }

  const payload: Record<string, unknown> = {
    model,
    messages: [
      { role: 'system', content: opts.systemInstruction },
      ...opts.messages,
    ],
    temperature: 0.65,
  };

  if (opts.expectJson) {
    payload.response_format = { type: 'json_object' };
  }

  const resp = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(payload),
  });

  const data = (await resp.json().catch(() => ({}))) as {
    error?: { message?: string } | string;
    choices?: Array<{ message?: { content?: string | Array<{ text?: string }> } }>;
    completion_message?: { content?: { text?: string } | string };
  };

  if (!resp.ok) {
    const errMsg =
      typeof data.error === 'string'
        ? data.error
        : data.error?.message || `Meta AI Llama API error (HTTP ${resp.status})`;
    throw new Error(errMsg);
  }

  const rawContent =
    data.choices?.[0]?.message?.content ??
    (typeof data.completion_message?.content === 'string'
      ? data.completion_message.content
      : data.completion_message?.content?.text) ??
    '';

  const text = Array.isArray(rawContent)
    ? rawContent.map((p) => p?.text || '').join('')
    : String(rawContent);

  return { text: opts.expectJson ? stripMarkdownJsonFence(text) : text.trim(), modelUsed: model };
}

app.get('/api/health', (_req, res) => {
  const metaCfg = getMetaAiConfig();
  res.json({
    ok: true,
    hasKey: Boolean(process.env.GEMINI_API_KEY),
    hasMetaAiKey: Boolean(metaCfg.apiKey),
    metaModel: metaCfg.model,
  });
});

app.post('/api/director/chat', async (req, res) => {
  try {
    const { messages, projectContext, language, aiEngine } = req.body as {
      messages: Array<{ role: 'user' | 'assistant'; text: string }>;
      projectContext?: string;
      language?: 'km' | 'en';
      aiEngine?: RequestedAiEngine;
    };

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: 'Messages array is required.' });
    }

    const routing = shouldUseMetaLlama(aiEngine);
    if (routing.error) {
      return res.status(400).json({ error: routing.error });
    }

    const systemInstruction = `You are an elite Film Director, Cinematographer (DP), Social Reels Strategist, and Post-Production Supervisor inside KinoFlow Studio.
Respond concisely, practically, and creatively in ${language === 'en' ? 'English' : 'Khmer (with clear cinema technical terms in English where helpful, e.g., Anamorphic 35mm, Dolly In, Key Light, Meta Reels Hook)'}.
Help the filmmaker with:
- Story pacing, dramatic tension, and shot composition
- Camera blocking, focal lengths, lighting ratios, and color grading notes
- Meta Facebook/Instagram Reels viral hooks, captions, and commercial pacing
- Writing compelling scene dialogue, voiceovers, and Flow / Veo / Nano Banana 2 visual prompts
- Editing rhythm and sound design cues
${language === 'en' ? '' : `\n${KHMER_ORTHOGRAPHY_RULE}\n`}
Active project context:
${projectContext || 'No active project metadata supplied.'}`;

    if (routing.useMeta) {
      const metaOut = await callMetaAiLlama({
        systemInstruction,
        messages: messages.map((m) => ({
          role: m.role === 'assistant' ? 'assistant' : 'user',
          content: m.text,
        })),
      });
      return res.json({
        reply: metaOut.text,
        modelUsed: metaOut.modelUsed,
      });
    }

    if (!process.env.GEMINI_API_KEY) {
      return res.status(400).json({ error: 'GEMINI_API_KEY is not configured in Settings > Secrets.' });
    }

    const historyText = messages
      .map((m) => `${m.role === 'user' ? 'Filmmaker' : 'Director Agent'}: ${m.text}`)
      .join('\n\n');

    const { response, modelUsed } = await generateWithFallback({
      model: 'gemini-4-hydrogen',
      contents: historyText,
      config: {
        systemInstruction,
      },
    });

    res.json({
      reply: response.text ?? '',
      modelUsed,
    });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.error });
  }
});

app.post('/api/director/analyze-cut', async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(400).json({ error: 'GEMINI_API_KEY is not configured in Settings > Secrets.' });
    }
    const { clips, aspectRatio, language } = req.body as {
      clips: Array<{
        id: string;
        title: string;
        durationSec: number;
        shotSize: string;
        cameraMove: string;
      }>;
      aspectRatio: string;
      language?: 'km' | 'en';
    };

    if (!Array.isArray(clips) || clips.length === 0) {
      return res.status(400).json({ error: 'At least one clip is required to analyze.' });
    }

    const { response } = await generateWithFallback({
      model: 'gemini-4-hydrogen',
      contents: `Analyze this film edit cut and recommend tight, cinematic pacing & color polish.
Language for explanation: ${language === 'en' ? 'English' : 'Khmer'}.
Aspect ratio: ${aspectRatio}
Clips:
${clips.map((c, i) => `${i + 1}. id="${c.id}" | ${c.title} | ${c.durationSec}s | ${c.shotSize} | ${c.cameraMove}`).join('\n')}`,
      config: {
        systemInstruction:
          `You are an Academy Award-caliber Film Editor & Colorist. Return concise pacing feedback, a recommended LUT preset, and adjusted shot durations (between 2.5 and 10 seconds) to sharpen dramatic rhythm.\n${KHMER_ORTHOGRAPHY_RULE}`,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            critique: { type: Type.STRING, description: 'Concise directorial editing & pacing critique' },
            recommendedLut: {
              type: Type.STRING,
              description: 'One of: rec709, angkor_amber, noir_mono, teal_orange, kodak_2383, bleach_bypass',
            },
            adjustments: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  clipId: { type: Type.STRING },
                  recommendedDurationSec: { type: Type.NUMBER },
                  recommendedTransition: {
                    type: Type.STRING,
                    description: 'One of: cut, crossfade, dip_black, wipe_left',
                  },
                },
              },
            },
          },
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    res.json(parsed);
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.error });
  }
});

app.post('/api/director/auto-edition', async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(400).json({ error: 'GEMINI_API_KEY is not configured in Settings > Secrets.' });
    }

    const { clips, aspectRatio, language, editGoal } = req.body as {
      clips: Array<{
        id: string;
        title: string;
        durationSec: number;
        shotSize: string;
        cameraMove: string;
        dialogue?: string;
        mediaType?: string;
      }>;
      aspectRatio?: string;
      language?: 'km' | 'en';
      editGoal?: string;
    };

    if (!Array.isArray(clips) || clips.length === 0) {
      return res.status(400).json({ error: 'Timeline has no clips to auto-edit.' });
    }

    const { response } = await generateWithFallback({
      model: 'gemini-4-hydrogen',
      contents: `Perform an intelligent 1-click Pro Auto Edition across these timeline clips.
Language for summary: ${language === 'en' ? 'English' : 'Khmer'}.
Aspect ratio: ${aspectRatio || '16:9'}.
Style Goal: ${editGoal || 'Balanced high-retention cinema & social polish'}.
Clips:
${clips
  .map(
    (c, i) =>
      `${i + 1}. id="${c.id}" | title="${c.title}" | type=${c.mediaType || 'image'} | dur=${c.durationSec}s | size=${c.shotSize} | move=${c.cameraMove} | dialogue="${c.dialogue || ''}"`
  )
  .join('\n')}`,
      config: {
        systemInstruction: `You are an elite Commercial & Cinema NLE Editor. Design a cohesive Auto Edition pass:
- Pick the best overall LUT preset from: rec709, angkor_amber, noir_mono, teal_orange, kodak_2383, bleach_bypass
- Pick the best animated Caption Style from: cinema_box, kinetic_word, outline_clean, tiktok_pop, neon_glow, pill_highlight, typewriter_fade, khmer_gold_serif, karaoke_fill, broadcast_lower
- Pick a matching ambient score mood from: none, ancient_drone, noir_rain, tension_pulse, horizon_strings
- For every clipId, output tight pacing durationSec (2.2 to 7.5s), dynamic cameraMove (dolly_in, dolly_out, pan_left, pan_right, handheld, static), motionIntensity (25 to 85), transitionIn (cut, crossfade, dip_black, wipe_left, slide_left), playbackRate (0.75 to 1.5), subtle skin retouchSmooth (10 to 40) & retouchBrighten (5 to 25), keyframe zoomStart (0.95 to 1.15) & zoomEnd (1.0 to 1.25), and optional transition sfxId (none, whoosh_swoosh, cinema_boom, pop_ding, shutter_click, glitch_spark, coin_chime).
${KHMER_ORTHOGRAPHY_RULE}`,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            recommendedLut: { type: Type.STRING },
            recommendedCaptionStyle: { type: Type.STRING },
            recommendedScoreMood: { type: Type.STRING },
            clips: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  clipId: { type: Type.STRING },
                  durationSec: { type: Type.NUMBER },
                  cameraMove: { type: Type.STRING },
                  motionIntensity: { type: Type.NUMBER },
                  transitionIn: { type: Type.STRING },
                  playbackRate: { type: Type.NUMBER },
                  retouchSmooth: { type: Type.NUMBER },
                  retouchBrighten: { type: Type.NUMBER },
                  zoomStart: { type: Type.NUMBER },
                  zoomEnd: { type: Type.NUMBER },
                  sfxId: { type: Type.STRING },
                },
              },
            },
          },
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    res.json(parsed);
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.error });
  }
});

app.post('/api/screenplay/expand-idea', async (req, res) => {
  try {
    const { seedIdea, genre, visualStyle, tone, productionMode, language, aiEngine } = req.body as {
      seedIdea: string;
      genre?: string;
      visualStyle?: string;
      tone?: string;
      productionMode?: 'khmer_live_action' | 'documentary' | 'global_live_action';
      language?: 'km' | 'en';
      aiEngine?: RequestedAiEngine;
    };

    if (!seedIdea?.trim()) {
      return res.status(400).json({ error: 'Please enter a short film idea first.' });
    }

    const routing = shouldUseMetaLlama(aiEngine);
    if (routing.error) {
      return res.status(400).json({ error: routing.error });
    }

    const prodContext =
      productionMode === 'documentary'
        ? 'Real observational live-action documentary filmed on location in Cambodia with real everyday people.'
        : productionMode === 'global_live_action'
        ? 'International live-action feature film performed by real human actors on physical locations.'
        : 'Authentic Cambodian / Khmer live-action feature film performed by real Cambodian human actors on real Cambodian locations.';

    const expandPrompt = `Expand this short film concept into a rich, vivid LIVE-ACTION screenplay premise (3-4 dramatic sentences focused on real human emotion, physical conflict, and realistic scenes) plus a consistent English Real-Actor Character & Wardrobe Continuity Anchor for live-action photography.

Production Format: ${prodContext}
Seed Idea: ${seedIdea.trim()}
Genre: ${genre || 'Cinema Mystery Drama'}
Visual Style: ${visualStyle || 'ARRI Alexa 35mm Live-Action Film'}
Tone: ${tone || 'Atmospheric & Poetic'}
Output language for expandedPremise & themeNote: ${language === 'en' ? 'English' : 'Khmer (natural cinematic Khmer speech and storytelling)'}.
Output language for characterBible: English (concise real human actor casting description: ethnicity/Cambodian features, realistic age, natural hair, specific everyday wardrobe, and signature physical prop—explicitly live-action photographic realism, zero CGI).`;

    const sysInst = `You are an award-winning Cambodian & International Live-Action Film Director and Screenwriter.\n${KHMER_ORTHOGRAPHY_RULE}\n${LIVE_ACTION_HUMAN_CINEMA_RULE}`;

    if (routing.useMeta) {
      const metaOut = await callMetaAiLlama({
        systemInstruction: `${sysInst}\nReturn valid JSON with exact keys: "expandedPremise", "characterBible", "themeNote".`,
        messages: [{ role: 'user', content: expandPrompt }],
        expectJson: true,
      });
      const parsed = JSON.parse(metaOut.text || '{}');
      return res.json({ ...parsed, modelUsed: metaOut.modelUsed });
    }

    if (!process.env.GEMINI_API_KEY) {
      return res.status(400).json({ error: 'GEMINI_API_KEY is not configured in Settings > Secrets.' });
    }

    const { response } = await generateWithFallback({
      model: 'gemini-4-hydrogen',
      contents: expandPrompt,
      config: {
        systemInstruction: sysInst,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            expandedPremise: { type: Type.STRING },
            characterBible: { type: Type.STRING },
            themeNote: { type: Type.STRING },
          },
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    res.json({ ...parsed, modelUsed: 'gemini-4-hydrogen' });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.error });
  }
});

app.post('/api/screenplay/breakdown', async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(400).json({ error: 'GEMINI_API_KEY is not configured in Settings > Secrets.' });
    }

    const {
      premise,
      genre,
      visualStyle,
      tone,
      productionMode,
      characterBible,
      aspectRatio,
      shotCount,
      targetEngine,
      language,
    } = req.body as {
      premise: string;
      genre: string;
      visualStyle?: string;
      tone?: string;
      productionMode?: 'khmer_live_action' | 'documentary' | 'global_live_action';
      characterBible?: string;
      aspectRatio?: string;
      shotCount: number;
      targetEngine?: 'dual' | 'video' | 'image';
      language?: 'km' | 'en';
    };

    if (!premise || !premise.trim()) {
      return res.status(400).json({ error: 'Please provide a story premise or script excerpt.' });
    }

    const count = Math.min(Math.max(Number(shotCount) || 6, 3), 10);
    const formatNote =
      productionMode === 'documentary'
        ? 'Live-Action Observational Documentary in Cambodia with real non-fiction subjects, handheld 35mm realism, natural ambient light.'
        : productionMode === 'global_live_action'
        ? 'Live-Action International Cinema performed by real human actors on physical locations, photographed on 35mm / ARRI Alexa.'
        : 'Authentic Khmer Live-Action Feature Film performed by REAL CAMBODIAN HUMAN ACTORS on real physical Cambodian locations (zero CGI, zero animation).';

    const { response } = await generateWithFallback({
      model: 'gemini-4-hydrogen',
      contents: `Create a master LIVE-ACTION screenplay & directorial prompt breakdown for this premise in the "${genre}" genre with exactly ${count} shots forming a cohesive human dramatic arc (Setup -> Rising Tension -> Emotional Climax -> Resolution).

Production Realism Mode: ${formatNote}
Premise / Script Input:
${premise.trim()}

Visual Cinematography Style: ${visualStyle || 'ARRI Alexa 35mm Live-Action Film'}
Emotional Tone & Pacing: ${tone || 'Atmospheric & Dramatic'}
Aspect Ratio: ${aspectRatio || '2.39:1'}
Primary Prompt Target: ${targetEngine || 'dual'}
Real-Actor Continuity Input: ${characterBible?.trim() || 'Cast real Cambodian human actors with realistic age, natural skin, authentic everyday wardrobe, and physical props, enforcing identical actor appearance across every shot.'}

Language preference for projectTitle, logline, themeNote, castProfile, shot titles, actionDirection, actingDirection, and dialogue: ${language === 'en' ? 'English' : 'Natural Spoken Khmer (with standard English screenplay scene tags like EXT./INT., lens mm)'}.
Keep slugline in classic live-action screenplay format (e.g. EXT. BATTAMBANG RICE FIELD - DAWN).
Every imagePrompt (Nano Banana 2) and videoPrompt (Google Flow / Veo) MUST describe REAL HUMAN ACTORS in live-action photography with natural skin texture, physical camera optics, natural lighting, realistic human body movement, and explicitly avoid any CGI/3D/anime look.`,
      config: {
        systemInstruction:
          `You are an Academy-level Live-Action Film Director, Screenwriter, and Flow/Veo Prompt Architect specializing in authentic Khmer human-acted cinema.\n${KHMER_ORTHOGRAPHY_RULE}\n${LIVE_ACTION_HUMAN_CINEMA_RULE}`,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            projectTitle: { type: Type.STRING, description: 'Cinematic film title' },
            logline: { type: Type.STRING, description: 'One-sentence dramatic logline' },
            themeNote: { type: Type.STRING, description: 'Core thematic & human emotion note' },
            castProfile: { type: Type.STRING, description: 'Real-actor casting & performance overview (who acts in the film and their emotional arc)' },
            characterContinuity: {
              type: Type.STRING,
              description: 'Consistent English real-actor appearance, Cambodian features, wardrobe, and physical props echoed across shot prompts',
            },
            suggestedLut: {
              type: Type.STRING,
              description: 'One of: rec709, angkor_amber, noir_mono, teal_orange, kodak_2383, bleach_bypass',
            },
            shots: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  actBeat: { type: Type.STRING, description: 'One of: Setup, Rising, Climax, Resolution' },
                  title: { type: Type.STRING, description: 'Short shot title' },
                  slugline: { type: Type.STRING, description: 'Scene heading e.g. EXT. VILLAGE WOODEN HOUSE - MORNING' },
                  shotSize: { type: Type.STRING, description: 'e.g. EWS, WS, MS, MCU, CU, ECU' },
                  lens: { type: Type.STRING, description: 'e.g. 24mm f/2.0, 35mm Cooke Anamorphic, 50mm Prime, 85mm' },
                  cameraMove: {
                    type: Type.STRING,
                    description: 'One of: dolly_in, dolly_out, pan_left, pan_right, handheld, static',
                  },
                  lighting: { type: Type.STRING, description: 'Practical / natural key-rim lighting ratio and atmosphere' },
                  soundCue: { type: Type.STRING, description: 'Real-world location foley / acoustic score cue' },
                  actionDirection: { type: Type.STRING, description: 'Live-action screenplay action line describing physical blocking on set' },
                  actingDirection: { type: Type.STRING, description: 'Directing note for the real human actor: facial micro-expression, breath, eye line, gesture' },
                  durationSec: { type: Type.NUMBER, description: 'Recommended shot duration between 3 and 10 seconds' },
                  dialogue: { type: Type.STRING, description: 'Natural spoken dialogue or voiceover line (empty string if silent acting beat)' },
                  imagePrompt: { type: Type.STRING, description: 'Photorealistic live-action 35mm film still prompt for Nano Banana 2 featuring real human actor, natural skin, authentic location, lens, practical lighting, no CGI' },
                  videoPrompt: { type: Type.STRING, description: 'Photorealistic live-action motion prompt for Google Flow / Veo featuring real human actor performance, natural physics, camera movement, ambient wind/light, no CGI' },
                  visualPrompt: { type: Type.STRING, description: 'Master combined live-action Flow prompt in English' },
                },
              },
            },
          },
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    res.json(parsed);
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.error });
  }
});

app.post('/api/prompt/enhance', async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(400).json({ error: 'GEMINI_API_KEY is not configured in Settings > Secrets.' });
    }
    const {
      rawPrompt,
      shotSize,
      lens,
      cameraMove,
      lighting,
      characterBible,
      visualStyle,
      targetEngine,
    } = req.body as {
      rawPrompt: string;
      shotSize?: string;
      lens?: string;
      cameraMove?: string;
      lighting?: string;
      characterBible?: string;
      visualStyle?: string;
      targetEngine?: 'video' | 'image' | 'hybrid';
    };

    if (!rawPrompt?.trim()) {
      return res.status(400).json({ error: 'Prompt text is required.' });
    }

    const modeHint =
      targetEngine === 'image'
        ? 'Optimize for Nano Banana 2 (Gemini 3.1 Flash Image): focus on photographic framing, optical depth of field, skin/material micro-texture, lighting ratio, and static composition.'
        : targetEngine === 'video'
        ? 'Optimize for Google Flow / Veo video generation: emphasize temporal continuity, subject motion choreography, camera speed/trajectory, atmospheric particles, and natural motion physics.'
        : 'Optimize as a master Flow prompt usable for both keyframe generation and cinematic video synthesis.';

    const { response } = await generateWithFallback({
      model: 'gemini-4-hydrogen',
      contents: `Upgrade this film shot idea into a single crisp, photorealistic LIVE-ACTION 35mm cinematography prompt in English for Google Flow.
${modeHint}
Realism mandate: Must depict real human actors on real physical locations, natural unretouched skin texture, authentic lens depth of field, and realistic physics—strictly NO CGI, NO 3D render, NO animation, NO plastic skin.
Base idea: ${rawPrompt}
Shot size: ${shotSize || 'Medium Shot'}
Lens: ${lens || '35mm Anamorphic'}
Camera movement: ${cameraMove || 'Slow Dolly In'}
Lighting: ${lighting || 'Natural practical chiaroscuro'}
Visual style: ${visualStyle || 'Live-action 35mm film, ARRI Alexa, real human actors'}
${characterBible?.trim() ? `Real-actor continuity anchor (preserve accurately): ${characterBible.trim()}` : ''}
Return ONLY the refined prompt string with no quotes, labels, or preamble.`,
    });

    res.json({ enhancedPrompt: (response.text ?? rawPrompt).trim() });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.error });
  }
});

app.post('/api/screenplay/feature-blueprint', async (req, res) => {
  try {
    const {
      premise,
      targetMinutes,
      genre,
      visualStyle,
      tone,
      productionMode,
      characterBible,
      language,
      aiEngine,
    } = req.body as {
      premise: string;
      targetMinutes?: number;
      genre?: string;
      visualStyle?: string;
      tone?: string;
      productionMode?: 'khmer_live_action' | 'documentary' | 'global_live_action';
      characterBible?: string;
      language?: 'km' | 'en';
      aiEngine?: RequestedAiEngine;
    };

    if (!premise?.trim()) {
      return res.status(400).json({ error: 'Story premise is required to generate a feature film blueprint.' });
    }

    const routing = shouldUseMetaLlama(aiEngine);
    if (routing.error) {
      return res.status(400).json({ error: routing.error });
    }

    const runtimeMin = Math.min(120, Math.max(15, Number(targetMinutes) || 90));
    const actCount = runtimeMin >= 60 ? 5 : 4;
    const isKm = language !== 'en';
    const formatNote =
      productionMode === 'documentary'
        ? 'Real observational live-action documentary filmed on location.'
        : productionMode === 'global_live_action'
        ? 'International live-action feature cinema performed by real human actors.'
        : 'Authentic Cambodian / Khmer live-action feature cinema performed by real Cambodian human actors.';

    const systemInstruction = `You are an experienced Feature Film Showrunner & AI Movie Pipeline Architect.
You break long-form feature concepts (up to 90+ minutes) into modular, continuity-locked Acts/Chapters and reusable Character & Location Asset Sheets so AI video clips never morph or lose actor identity across hundreds of cuts.
${KHMER_ORTHOGRAPHY_RULE}
${LIVE_ACTION_HUMAN_CINEMA_RULE}`;

    const userPrompt = `Architect a complete ${runtimeMin}-minute modular Feature Film Blueprint (${actCount} structured Acts) for this concept:
- Production Format: ${formatNote}
- Premise: ${premise.trim()}
- Genre: ${genre || 'Cinema Mystery Drama'}
- Visual Camera Style: ${visualStyle || 'ARRI Alexa 35mm Natural Live-Action'}
- Emotional Tone: ${tone || 'Intimate & Tactile'}
- Existing Actor/Wardrobe Notes: ${characterBible?.trim() || 'None supplied — design consistent lead actors.'}
- Output Language for filmTitle, logline, act titles, act summaries, and location/character descriptions: ${isKm ? 'Natural Khmer (with English prompt anchors)' : 'English'}.
- Output Language for "appearanceAnchor", "wardrobeAnchor", "lightingSpec", "architectureAnchor", and "masterContinuityBible": STRICTLY ENGLISH (ready to paste verbatim into Flow / Veo / Nano Banana 2 prompts).

Deliver strict JSON with:
1. "filmTitle": string
2. "logline": string
3. "runtimeMinutes": number (${runtimeMin})
4. "masterContinuityBible": single crisp 45-70 word English continuity prompt locking lead actors, exact wardrobe, hair, and optical camera look across the whole film.
5. "lockedCharacters": 2 to 4 objects { name, role, appearanceAnchor, wardrobeAnchor }
6. "lockedLocations": 2 to 3 objects { name, lightingSpec, architectureAnchor }
7. "acts": exactly ${actCount} sequential feature acts { actNumber, actTitle, runtimeTargetMin, estimatedShots, locationRef, summary, sceneSeedPrompt } where "sceneSeedPrompt" is a rich 2-3 sentence dramatic beat prompt ready to feed directly into scene shot breakdown (sums cleanly to ~${runtimeMin} minutes).`;

    if (routing.useMeta) {
      const metaOut = await callMetaAiLlama({
        systemInstruction: `${systemInstruction}\nReturn strict JSON matching all 7 required keys.`,
        messages: [{ role: 'user', content: userPrompt }],
        expectJson: true,
      });
      const parsed = JSON.parse(metaOut.text || '{}');
      return res.json({ ...parsed, modelUsed: metaOut.modelUsed });
    }

    if (!process.env.GEMINI_API_KEY) {
      return res.status(400).json({ error: 'GEMINI_API_KEY is not configured in Settings > Secrets.' });
    }

    const { response } = await generateWithFallback({
      model: 'gemini-4-hydrogen',
      contents: userPrompt,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            filmTitle: { type: Type.STRING },
            logline: { type: Type.STRING },
            runtimeMinutes: { type: Type.NUMBER },
            masterContinuityBible: { type: Type.STRING },
            lockedCharacters: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  role: { type: Type.STRING },
                  appearanceAnchor: { type: Type.STRING },
                  wardrobeAnchor: { type: Type.STRING },
                },
              },
            },
            lockedLocations: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  lightingSpec: { type: Type.STRING },
                  architectureAnchor: { type: Type.STRING },
                },
              },
            },
            acts: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  actNumber: { type: Type.NUMBER },
                  actTitle: { type: Type.STRING },
                  runtimeTargetMin: { type: Type.NUMBER },
                  estimatedShots: { type: Type.NUMBER },
                  locationRef: { type: Type.STRING },
                  summary: { type: Type.STRING },
                  sceneSeedPrompt: { type: Type.STRING },
                },
              },
            },
          },
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    res.json({ ...parsed, modelUsed: 'gemini-4-hydrogen' });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.error });
  }
});

app.post('/api/storyboard/chain-continuity', async (req, res) => {
  try {
    const { shots, characterBible, language, aiEngine } = req.body as {
      shots: Array<{
        id: string;
        title: string;
        shotSize: string;
        lens: string;
        cameraMove: string;
        lighting: string;
        visualPrompt: string;
      }>;
      characterBible?: string;
      language?: 'km' | 'en';
      aiEngine?: RequestedAiEngine;
    };

    if (!Array.isArray(shots) || shots.length === 0) {
      return res.status(400).json({ error: 'At least one storyboard shot is required for continuity chaining.' });
    }

    const routing = shouldUseMetaLlama(aiEngine);
    if (routing.error) {
      return res.status(400).json({ error: routing.error });
    }

    const isKm = language !== 'en';
    const systemInstruction = `You are a Feature Film Continuity Supervisor & Google Flow / Veo Shot-Chaining Specialist.
Your job is to eliminate character morphing, wardrobe drift, and lighting jumps between sequential AI video clips by chaining every shot N directly onto the ending frame state of shot N-1.
${KHMER_ORTHOGRAPHY_RULE}
${LIVE_ACTION_HUMAN_CINEMA_RULE}`;

    const userPrompt = `Chain these ${shots.length} sequential storyboard shots so they cut together seamlessly like a single continuous live-action 35mm movie scene.
Locked Character & Asset Anchor (MUST stay identical in every shot):
"${characterBible?.trim() || 'Real Cambodian human actors, natural skin texture, consistent everyday wardrobe, grounded physical location, 35mm ARRI Alexa optics, zero CGI.'}"

Sequential Shots:
${shots
  .map(
    (s, i) =>
      `${i + 1}. clipId="${s.id}" | title="${s.title}" | ${s.shotSize} · ${s.lens} · ${s.cameraMove} | lighting="${s.lighting}" | basePrompt="${s.visualPrompt}"`
  )
  .join('\n')}

For EVERY shot in order, return:
- "clipId": exact matching clipId
- "continuityBridgeNote": concise 1-sentence note in ${isKm ? 'Khmer' : 'English'} explaining how this cut visually matches the previous shot's ending frame, gaze/eyeline, lighting, and costume.
- "chainedPrompt": refined ENGLISH Flow/Veo prompt that begins with the visual handoff state from Shot N-1 (for Shot 1, establish the master anchor), includes the locked actor/wardrobe anchor verbatim, specifies camera trajectory + natural motion physics, and preserves photorealistic 35mm live-action texture (no CGI).`;

    if (routing.useMeta) {
      const metaOut = await callMetaAiLlama({
        systemInstruction: `${systemInstruction}\nReturn strict JSON: { "summary": string, "chainedShots": [{ "clipId": string, "continuityBridgeNote": string, "chainedPrompt": string }] }`,
        messages: [{ role: 'user', content: userPrompt }],
        expectJson: true,
      });
      const parsed = JSON.parse(metaOut.text || '{}');
      return res.json({ ...parsed, modelUsed: metaOut.modelUsed });
    }

    if (!process.env.GEMINI_API_KEY) {
      return res.status(400).json({ error: 'GEMINI_API_KEY is not configured in Settings > Secrets.' });
    }

    const { response } = await generateWithFallback({
      model: 'gemini-4-hydrogen',
      contents: userPrompt,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            chainedShots: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  clipId: { type: Type.STRING },
                  continuityBridgeNote: { type: Type.STRING },
                  chainedPrompt: { type: Type.STRING },
                },
              },
            },
          },
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    res.json({ ...parsed, modelUsed: 'gemini-4-hydrogen' });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.error });
  }
});

app.post('/api/audio/tts', async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(400).json({ error: 'GEMINI_API_KEY is not configured in Settings > Secrets.' });
    }
    const {
      mode,
      text,
      style,
      voiceName,
      useVoiceDesign,
      speakerA,
      speakerB,
      voiceA,
      voiceB,
      lineA,
      lineB,
    } = req.body as {
      mode?: 'single' | 'dialogue';
      text?: string;
      style?: string;
      voiceName?: string;
      useVoiceDesign?: boolean;
      speakerA?: string;
      speakerB?: string;
      voiceA?: string;
      voiceB?: string;
      lineA?: string;
      lineB?: string;
    };

    if (mode === 'dialogue') {
      if (!lineA?.trim() || !lineB?.trim()) {
        return res.status(400).json({ error: 'Both speaker lines are required for dual-speaker dialogue.' });
      }
      const spA = (speakerA || 'Narrator').trim();
      const spB = (speakerB || 'Lead').trim();
      const response = await ttsAi.models.generateContent({
        model: 'gemini-3.8-flash-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `${spA}: ${lineA.trim()}`,
                speechMetadata: {
                  speaker: spA,
                  style: style || 'Cinematic dramatic film dialogue, restrained emotional weight',
                },
              },
              {
                text: `${spB}: ${lineB.trim()}`,
                speechMetadata: {
                  speaker: spB,
                  style: style || 'Intimate cinematic film response, natural breath',
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            multiSpeakerVoiceConfig: {
              speakerVoiceConfigs: [
                {
                  speaker: spA,
                  voiceConfig: {
                    prebuiltVoiceConfig: { voiceName: voiceA || 'Charon' },
                  },
                },
                {
                  speaker: spB,
                  voiceConfig: {
                    prebuiltVoiceConfig: { voiceName: voiceB || 'Kore' },
                  },
                },
              ],
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        return res.status(502).json({ error: 'TTS model returned no audio data.' });
      }
      return res.json({
        audioDataUrl: `data:audio/wav;base64,${base64Audio}`,
        mimeType: 'audio/wav',
      });
    }

    if (!text?.trim()) {
      return res.status(400).json({ error: 'Voiceover text is required.' });
    }

    const ttsModel = useVoiceDesign ? 'gemini-3.8-flash-tts' : 'gemini-3.8-flash-lite-tts';
    const response = await ttsAi.models.generateContent({
      model: ttsModel,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: text.trim(),
              speechMetadata: {
                style: style || 'Deep cinematic film trailer narrator, measured pacing',
              },
            },
          ],
        },
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: voiceName || 'Charon' },
          },
        },
      },
    });

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
      return res.status(502).json({ error: 'TTS model returned no audio data.' });
    }

    res.json({
      audioDataUrl: `data:audio/wav;base64,${base64Audio}`,
      mimeType: 'audio/wav',
    });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.error });
  }
});

app.post('/api/audio/voice-clone', async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(400).json({ error: 'GEMINI_API_KEY is not configured in Settings > Secrets.' });
    }
    const { base64Audio, mimeType, profileName, referenceNotes, language } = req.body as {
      base64Audio: string;
      mimeType: string;
      profileName?: string;
      referenceNotes?: string;
      language?: 'km' | 'en';
    };

    if (!base64Audio || !mimeType) {
      return res.status(400).json({ error: 'Audio sample (base64Audio + mimeType) is required to clone a voice.' });
    }

    const { response } = await generateWithFallback({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType,
              data: base64Audio,
            },
          },
          {
            text: `Listen carefully to the primary speaker in this audio sample (which may be a Cambodian actor, comedian, host, singer, or user's own voice).
Perform a forensic vocal casting and Voice Design profile extraction so an AI TTS Voice Design model can accurately emulate this exact vocal persona.

User label: "${profileName || ''}"
Extra character/actor notes: "${referenceNotes || ''}"
Preferred UI language: ${language === 'en' ? 'English' : 'Khmer'}

Analyze:
1. Vocal timbre & gender/age register -> choose the closest matchedBaseVoice ONLY from: ["Charon", "Kore", "Fenrir", "Puck", "Zephyr"].
   - Charon: deep warm baritone, authoritative or cinematic hero
   - Kore: expressive warm female, emotional or soft dramatic lead
   - Fenrir: crisp energetic male, commercial punch or gritty action
   - Puck: bright playful animated tone, comedy or youthful creator
   - Zephyr: smooth gentle melodic/calm tone, refined host or poetic voice
2. Rich "voiceDesignStyle" (35-65 words in English) instructing Voice Design TTS on exact vocal color, resonance, breathiness or grit, speech rhythm, Cambodian intonation habits, comedic or emotional pauses, and microphone closeness.
3. "pitchShiftSemitones": subtle acoustic shift between -3.5 and 3.5 to match the sample's pitch center.
4. "speakingRate": natural cadence factor between 0.85 and 1.18.
5. "suggestedNameKm" and "suggestedNameEn": concise profile name (incorporate user label if provided).
6. "summaryKm" and "summaryEn": 1 short sentence describing the cloned voice characteristics.

${KHMER_ORTHOGRAPHY_RULE}`,
          },
        ],
      },
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            suggestedNameKm: { type: Type.STRING },
            suggestedNameEn: { type: Type.STRING },
            matchedBaseVoice: { type: Type.STRING },
            voiceDesignStyle: { type: Type.STRING },
            pitchShiftSemitones: { type: Type.NUMBER },
            speakingRate: { type: Type.NUMBER },
            summaryKm: { type: Type.STRING },
            summaryEn: { type: Type.STRING },
          },
          required: [
            'suggestedNameKm',
            'suggestedNameEn',
            'matchedBaseVoice',
            'voiceDesignStyle',
            'pitchShiftSemitones',
            'speakingRate',
            'summaryKm',
            'summaryEn',
          ],
        },
      },
    });

    const parsed = JSON.parse(response.text || '{}') as {
      suggestedNameKm?: string;
      suggestedNameEn?: string;
      matchedBaseVoice?: string;
      voiceDesignStyle?: string;
      pitchShiftSemitones?: number;
      speakingRate?: number;
      summaryKm?: string;
      summaryEn?: string;
    };

    const allowedVoices = ['Charon', 'Kore', 'Fenrir', 'Puck', 'Zephyr'];
    const matchedBaseVoice = allowedVoices.includes(parsed.matchedBaseVoice || '')
      ? (parsed.matchedBaseVoice as 'Charon' | 'Kore' | 'Fenrir' | 'Puck' | 'Zephyr')
      : 'Charon';

    res.json({
      suggestedNameKm: (profileName?.trim() || parsed.suggestedNameKm || 'សំឡេង Clone ថ្មី').slice(0, 60),
      suggestedNameEn: (profileName?.trim() || parsed.suggestedNameEn || 'Custom Cloned Voice').slice(0, 60),
      matchedBaseVoice,
      voiceDesignStyle:
        parsed.voiceDesignStyle ||
        'Natural expressive Cambodian speaker with authentic conversational cadence and clear studio presence',
      pitchShiftSemitones: Math.max(-3.5, Math.min(3.5, Number(parsed.pitchShiftSemitones) || 0)),
      speakingRate: Math.max(0.85, Math.min(1.18, Number(parsed.speakingRate) || 1)),
      summaryKm: parsed.summaryKm || 'សំឡេង Clone ផ្ទាល់ខ្លួនតាមគំរូដើម',
      summaryEn: parsed.summaryEn || 'Custom cloned vocal profile from reference sample',
    });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.error });
  }
});

app.post('/api/audio/transcribe', async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(400).json({ error: 'GEMINI_API_KEY is not configured in Settings > Secrets.' });
    }
    const { base64Audio, mimeType } = req.body as {
      base64Audio: string;
      mimeType: string;
    };

    if (!base64Audio || !mimeType) {
      return res.status(400).json({ error: 'Audio data and mimeType are required.' });
    }

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-transcribe',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType,
              data: base64Audio,
            },
          },
          {
            text: `Transcribe this film audio accurately as concise subtitle dialogue lines. ${KHMER_ORTHOGRAPHY_RULE}`,
          },
        ],
      },
    });

    res.json({ transcript: (response.text ?? '').trim() });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.error });
  }
});

app.post('/api/audio/smart-captions', async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(400).json({ error: 'GEMINI_API_KEY is not configured in Settings > Secrets.' });
    }
    const { base64Audio, mimeType, durationSec, language } = req.body as {
      base64Audio: string;
      mimeType: string;
      durationSec?: number;
      language?: 'km' | 'en';
    };

    if (!base64Audio || !mimeType) {
      return res.status(400).json({ error: 'Audio data and mimeType are required.' });
    }

    const transcribeResp = await ai.models.generateContent({
      model: 'gemini-3.5-transcribe',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType,
              data: base64Audio,
            },
          },
          {
            text:
              language === 'km'
                ? `Listen carefully and transcribe every spoken phrase verbatim in the original spoken language (Khmer or English). Do not translate. ${KHMER_ORTHOGRAPHY_RULE}`
                : `Listen carefully and transcribe every spoken phrase verbatim. Return only the spoken text. If any Khmer is spoken, follow standard Chuon Nath Khmer Dictionary orthography.`,
          },
        ],
      },
    });

    const rawTranscript = (transcribeResp.text ?? '').trim();
    if (!rawTranscript) {
      return res.json({ transcript: '', segments: [] });
    }

    const totalSec = Math.max(1.5, Number(durationSec) || 6);

    const { response: segResp } = await generateWithFallback({
      model: 'gemini-4-hydrogen',
      contents: `Split this spoken audio transcript into short, readable cinema subtitle segments covering 0 to ${totalSec.toFixed(1)} seconds total duration.
Transcript:
"${rawTranscript}"

Rules:
- Keep exact original words and language (do NOT translate).
- If Khmer text is present, normalize spelling strictly to the Chuon Nath Khmer Dictionary (វចនានុក្រមខ្មែរ: e.g., ឱ្យ, ស្ដាប់, ស្ដាំ, កណ្ដាល, ចាប់ផ្ដើម, សំឡេង, កម្រិត, រចនាបថ, បំប្លែង).
- Each segment should be concise (4 to 8 words, or ~30-45 characters).
- Assign realistic proportional startOffsetSec and endOffsetSec within [0, ${totalSec.toFixed(1)}].
- Ensure segments are sequential and do not overlap.`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            segments: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  startOffsetSec: { type: Type.NUMBER },
                  endOffsetSec: { type: Type.NUMBER },
                  text: { type: Type.STRING },
                },
              },
            },
          },
        },
      },
    });

    const parsed = JSON.parse((segResp.text ?? '{"segments":[]}').trim()) as {
      segments?: Array<{ startOffsetSec: number; endOffsetSec: number; text: string }>;
    };

    const segments = Array.isArray(parsed.segments) && parsed.segments.length > 0
      ? parsed.segments
          .filter((s) => s.text && s.text.trim())
          .map((s) => ({
            startOffsetSec: Math.max(0, Math.min(totalSec - 0.4, Number(s.startOffsetSec) || 0)),
            endOffsetSec: Math.max(0.5, Math.min(totalSec, Number(s.endOffsetSec) || totalSec)),
            text: s.text.trim(),
          }))
      : [{ startOffsetSec: 0, endOffsetSec: totalSec, text: rawTranscript }];

    res.json({ transcript: rawTranscript, segments });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.error });
  }
});

app.post('/api/text/khmer-orthography', async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(400).json({ error: 'GEMINI_API_KEY is not configured in Settings > Secrets.' });
    }
    const { items } = req.body as {
      items?: Array<{ id: string; text: string }>;
    };

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Items array is required.' });
    }

    const cleanItems = items
      .filter((item) => item && typeof item.id === 'string' && typeof item.text === 'string' && item.text.trim())
      .slice(0, 60);

    if (cleanItems.length === 0) {
      return res.json({ items: [] });
    }

    const { response } = await generateWithFallback({
      model: 'gemini-4-hydrogen',
      contents: `Proofread and standardize every Khmer subtitle/dialogue string below strictly according to the official Khmer Dictionary (វចនានុក្រមខ្មែរ សម្ដេចព្រះសង្ឃរាជ ជួន ណាត / National Institute of Khmer Language).
Preserve the exact meaning, tone, punctuation, and any English/Latin words verbatim. Do NOT translate. Only fix Khmer spelling/orthography and Unicode consonant-subscript order.

Input items JSON:
${JSON.stringify(cleanItems)}`,
      config: {
        systemInstruction: `You are a Khmer Language Orthography Specialist (អ្នកជំនាញអក្ខរាវិរុទ្ធវចនានុក្រមខ្មែរ សម្ដេចព្រះសង្ឃរាជ ជួន ណាត).\n${KHMER_ORTHOGRAPHY_RULE}`,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            items: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  correctedText: { type: Type.STRING },
                },
              },
            },
          },
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{"items":[]}').trim()) as {
      items?: Array<{ id: string; correctedText: string }>;
    };

    res.json({
      items: Array.isArray(parsed.items) ? parsed.items : [],
    });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.error });
  }
});

app.post('/api/marketing/generate', async (req, res) => {
  try {
    const {
      toolMode,
      productName,
      targetAudience,
      offerOrPrice,
      goal,
      platform,
      aspectRatio,
      tone,
      durationSec,
      sourceDescription,
      lightingPreset,
      productImageBase64,
      productImageMime,
      language,
      aiEngine,
    } = req.body as {
      toolMode: string;
      productName: string;
      targetAudience?: string;
      offerOrPrice?: string;
      goal?: string;
      platform?: string;
      aspectRatio?: string;
      tone?: string;
      durationSec?: number;
      sourceDescription?: string;
      lightingPreset?: string;
      productImageBase64?: string;
      productImageMime?: string;
      language?: 'km' | 'en';
      aiEngine?: RequestedAiEngine;
    };

    if (!productName?.trim() && !sourceDescription?.trim()) {
      return res.status(400).json({ error: 'Product name or campaign description is required.' });
    }

    const routing = shouldUseMetaLlama(aiEngine);
    if (routing.error) {
      return res.status(400).json({ error: routing.error });
    }

    const modeInstructions: Record<string, string> = {
      listing_images:
        'Generate high-converting e-commerce listing copy (headline, 5 crisp benefit bullets, SEO description) plus a commercial studio photography prompt (Nano Banana 2) for clean marketplace conversion.',
      short_drama_ad:
        'Write an emotional, relatable micro-drama commercial featuring REAL HUMAN ACTORS where the product appears naturally as the turning point of a short story (4-6 live-action shots, natural dialogue, hooks, and CTA).',
      video_recreator:
        'Analyze the user reference ad concept/notes and rebuild a high-retention 5-beat viral ad structure (0-3s Scroll-Stop Hook -> Problem -> Product Reveal -> Proof/Demo -> Urgent CTA) with fresh shot-by-shot camera directions.',
      product_swap:
        'Design a seamless commercial product-swap concept: describe how the target product replaces the hero object inside a realistic live-action scene with matching shadows, reflections, hand grip, and Nano Banana 2 + Veo prompts.',
      product_shoot:
        'Create a luxury virtual tabletop commercial photoshoot direction matching the chosen studio lighting setup, surface textures, lens macro details, and crisp marketing copy.',
      product_ads:
        'Create a full multi-platform social video ad campaign (TikTok, Facebook Reels, YouTube Shorts) with 3 A/B scroll-stopping hooks, persuasive Khmer & English captions, hashtags, CTA, and voiceover-ready shot sequence.',
      meta_reels_ads:
        'Create a high-converting Meta Facebook Reels, Instagram Reels & Messenger Click-to-Chat campaign optimized for Cambodia and regional buyers, complete with 3 A/B scroll-stopping hooks, Khmer + English primary post text, and 4-5 vertical shot breakdowns.',
      image_resizer:
        'Create concise multi-ratio social banner headlines, safe-zone caption copy, and platform placement recommendations for 1:1, 4:5, 9:16, and 16:9 exports.',
      reframe_video:
        'Create social-first caption hooks, safe-zone title overlays, and framing notes optimized for vertical 9:16 Reels/TikTok and 4:5 Feeds.',
    };

    const selectedModeGuide = modeInstructions[toolMode] || modeInstructions.product_ads;
    const targetDuration = Math.min(45, Math.max(12, Number(durationSec) || 20));
    const isKm = language !== 'en';

    const systemInstruction = `You are a Senior Creative Director, E-Commerce Brand Strategist, and Commercial Film Director inside KinoFlow Studio.
Mode: ${toolMode || 'product_ads'}
Mode Objective: ${selectedModeGuide}

Language & Orthography:
- Primary copy language: ${isKm ? 'Khmer (natural, persuasive Cambodian commercial & conversational tone) paired with clear English ad copy' : 'English paired with concise Khmer localization'}
${KHMER_ORTHOGRAPHY_RULE}

Live-Action & Commercial Realism:
${LIVE_ACTION_HUMAN_CINEMA_RULE}
- When the product is the hero (product_shoot / listing_images / product_swap), keep packaging shape, label, and colors faithful and photorealistic under real studio physics (ARRI / Phase One 100MP / 85mm macro / softbox reflections).
- Keep total duration of all shots combined close to ${targetDuration} seconds.
- Suggest a fitting LUT from: rec709, angkor_amber, noir_mono, teal_orange, kodak_2383, bleach_bypass.`;

    const promptText = `Create a complete Marketing Assets Studio package:
- Tool Mode: ${toolMode}
- Product / Brand: ${productName || 'Featured Product'}
- Offer / Price: ${offerOrPrice || 'Launch offer'}
- Target Audience: ${targetAudience || 'Social shoppers in Cambodia & regional online buyers'}
- Campaign Goal: ${goal || 'Conversions & product awareness'}
- Platform & Aspect Ratio: ${platform || 'TikTok / Facebook Reels'} (${aspectRatio || '9:16'})
- Tone / Style: ${tone || 'Authentic, energetic, modern'}
- Studio Lighting / Visual Direction: ${lightingPreset || 'Natural sunlit studio'}
- Extra Reference / Concept Notes: ${sourceDescription || 'None'}

If an image is attached, analyze the actual product design, colors, materials, and vibe in your headline, bullets, studio prompt, and shot breakdown.
Generate 4 to 5 tightly paced commercial shots (each 3 to 6 seconds) with engaging dialogue/voiceover lines suitable for AI TTS narration.`;

    if (routing.useMeta && !productImageBase64) {
      const metaOut = await callMetaAiLlama({
        systemInstruction: `${systemInstruction}
Return strict JSON with keys: campaignTitle, listingHeadline, listingBullets (array of strings), hooks (array of 3 strings), adCopyKm, adCopyEn, hashtags (array of strings), ctaLine, suggestedLut, brandCastingBible, studioPrompt, shots (array of { actBeat, title, slugline, shotSize, lens, cameraMove, lighting, dialogue, soundCue, durationSec, imagePrompt, videoPrompt }).`,
        messages: [{ role: 'user', content: promptText }],
        expectJson: true,
      });
      const parsed = JSON.parse(metaOut.text || '{}');
      return res.json({ ...parsed, modelUsed: metaOut.modelUsed });
    }

    if (!process.env.GEMINI_API_KEY) {
      return res.status(400).json({ error: 'GEMINI_API_KEY is not configured in Settings > Secrets.' });
    }

    const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
    if (productImageBase64 && productImageMime) {
      parts.push({
        inlineData: {
          mimeType: productImageMime,
          data: productImageBase64,
        },
      });
    }
    parts.push({ text: promptText });

    const { response } = await generateWithFallback({
      model: 'gemini-4-hydrogen',
      contents: { parts },
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            campaignTitle: { type: Type.STRING },
            listingHeadline: { type: Type.STRING },
            listingBullets: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            hooks: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '3 scroll-stopping opening hooks for A/B testing',
            },
            adCopyKm: { type: Type.STRING },
            adCopyEn: { type: Type.STRING },
            hashtags: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            ctaLine: { type: Type.STRING },
            suggestedLut: { type: Type.STRING },
            brandCastingBible: { type: Type.STRING },
            studioPrompt: {
              type: Type.STRING,
              description: 'Photorealistic commercial studio / product swap prompt for Nano Banana 2',
            },
            shots: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  actBeat: { type: Type.STRING },
                  title: { type: Type.STRING },
                  slugline: { type: Type.STRING },
                  shotSize: { type: Type.STRING },
                  lens: { type: Type.STRING },
                  cameraMove: { type: Type.STRING },
                  lighting: { type: Type.STRING },
                  dialogue: { type: Type.STRING },
                  soundCue: { type: Type.STRING },
                  durationSec: { type: Type.NUMBER },
                  imagePrompt: { type: Type.STRING },
                  videoPrompt: { type: Type.STRING },
                },
              },
            },
          },
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    res.json({ ...parsed, modelUsed: 'gemini-4-hydrogen' });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.error });
  }
});

app.post('/api/meta-ai/reels-ads', async (req, res) => {
  try {
    const {
      productName,
      offerOrPrice,
      targetAudience,
      aspectRatio,
      tone,
      sourceDescription,
      productImageBase64,
      productImageMime,
      language,
      aiEngine,
    } = req.body as {
      productName: string;
      offerOrPrice?: string;
      targetAudience?: string;
      aspectRatio?: string;
      tone?: string;
      sourceDescription?: string;
      productImageBase64?: string;
      productImageMime?: string;
      language?: 'km' | 'en';
      aiEngine?: RequestedAiEngine;
    };

    if (!productName?.trim() && !sourceDescription?.trim()) {
      return res.status(400).json({ error: 'Product name or campaign brief is required.' });
    }

    const routing = shouldUseMetaLlama(aiEngine);
    if (routing.error) {
      return res.status(400).json({ error: routing.error });
    }

    const isKm = language !== 'en';
    const systemInstruction = `You are an elite Meta AI Performance Creative Director specializing in Facebook Reels, Instagram Reels, Click-to-Messenger/Telegram Ads, and Carousel Campaigns for Cambodia & Southeast Asia.
Language: ${isKm ? 'Natural persuasive Khmer paired with crisp English ad terms where useful' : 'English with optional Khmer localization'}.
${KHMER_ORTHOGRAPHY_RULE}
${LIVE_ACTION_HUMAN_CINEMA_RULE}
Suggest a fitting LUT from: rec709, angkor_amber, noir_mono, teal_orange, kodak_2383, bleach_bypass.`;

    const promptText = `Build a complete Meta Reels & Facebook Ads Launch Kit:
- Product / Brand: ${productName || 'Featured Brand'}
- Offer / Contact: ${offerOrPrice || 'Special Offer'}
- Target Audience: ${targetAudience || 'General consumers & online buyers in Cambodia'}
- Aspect Ratio: ${aspectRatio || '9:16'}
- Tone: ${tone || 'Trustworthy, vibrant, direct-response'}
- Extra Details: ${sourceDescription || 'None'}

Deliver:
1. "campaignName": short Meta Ads Manager campaign name
2. "metaPrimaryText": ready-to-publish Facebook/IG Reels post caption with checkmarks, strong opening line, and direct Messenger/Telegram CTA
3. "reelsHook3s": exact 0-3 second on-screen hook & visual action
4. "abTestHooks": 3 distinct scroll-stop hooks for A/B split testing
5. "igCarouselSlides": 4 carousel card objects ({ headline, body })
6. "messengerAutoReply": instant Messenger/Telegram welcome & quote-intake script to convert DMs into sales
7. "audienceTargeting": { locations, ageRange, interests (array of 5 Meta Ads interest tags), placements (array of placements) }
8. "budgetStrategy": practical daily testing budget & creative rotation recommendation
9. "suggestedLut": one LUT preset ID
10. "shots": 4 live-action Reels video shots ({ actBeat, title, slugline, shotSize, lens, cameraMove, lighting, dialogue, soundCue, durationSec, imagePrompt, videoPrompt })`;

    if (routing.useMeta && !productImageBase64) {
      const metaOut = await callMetaAiLlama({
        systemInstruction: `${systemInstruction}\nReturn strict JSON matching all 10 keys requested by the user.`,
        messages: [{ role: 'user', content: promptText }],
        expectJson: true,
      });
      const parsed = JSON.parse(metaOut.text || '{}');
      return res.json({ ...parsed, modelUsed: metaOut.modelUsed });
    }

    if (!process.env.GEMINI_API_KEY) {
      return res.status(400).json({ error: 'GEMINI_API_KEY is not configured in Settings > Secrets.' });
    }

    const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
    if (productImageBase64 && productImageMime) {
      parts.push({
        inlineData: {
          mimeType: productImageMime,
          data: productImageBase64,
        },
      });
    }
    parts.push({ text: promptText });

    const { response } = await generateWithFallback({
      model: 'gemini-4-hydrogen',
      contents: { parts },
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            campaignName: { type: Type.STRING },
            metaPrimaryText: { type: Type.STRING },
            reelsHook3s: { type: Type.STRING },
            abTestHooks: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            igCarouselSlides: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  headline: { type: Type.STRING },
                  body: { type: Type.STRING },
                },
              },
            },
            messengerAutoReply: { type: Type.STRING },
            audienceTargeting: {
              type: Type.OBJECT,
              properties: {
                locations: { type: Type.STRING },
                ageRange: { type: Type.STRING },
                interests: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                placements: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
              },
            },
            budgetStrategy: { type: Type.STRING },
            suggestedLut: { type: Type.STRING },
            shots: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  actBeat: { type: Type.STRING },
                  title: { type: Type.STRING },
                  slugline: { type: Type.STRING },
                  shotSize: { type: Type.STRING },
                  lens: { type: Type.STRING },
                  cameraMove: { type: Type.STRING },
                  lighting: { type: Type.STRING },
                  dialogue: { type: Type.STRING },
                  soundCue: { type: Type.STRING },
                  durationSec: { type: Type.NUMBER },
                  imagePrompt: { type: Type.STRING },
                  videoPrompt: { type: Type.STRING },
                },
              },
            },
          },
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    res.json({ ...parsed, modelUsed: 'gemini-4-hydrogen' });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.error });
  }
});

async function startServer() {
  const PORT = 3000;
  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const enableHmr = process.env.ENABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: enableHmr ? { server: httpServer } : false,
        ws: enableHmr ? { server: httpServer } : false,
        watch: enableHmr ? {} : null,
      },
      appType: 'spa',
    });

    if (!enableHmr) {
      app.get('/@vite/client', async (_req, res, next) => {
        try {
          const transformed = await vite.transformRequest('/@vite/client');
          if (!transformed?.code) return next();
          const safeCode = transformed.code
            .replace('transport.connect(createHMRHandler(handleMessage));', '/* HMR transport disabled */')
            .replace('setupForwardConsoleHandler(transport, forwardConsole);', '')
            .replace('else throw new SendBeforeConnectError("send was called before connect");', 'else return;')
            .replace('else throw new SendBeforeConnectError("invoke was called before connect");', 'else return;');
          res.setHeader('Content-Type', 'application/javascript');
          return res.send(safeCode);
        } catch {
          return next();
        }
      });
    }

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`KinoFlow Studio server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
