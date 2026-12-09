import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import fs from 'fs';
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

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, hasKey: Boolean(process.env.GEMINI_API_KEY) });
});

app.post('/api/director/chat', async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(400).json({ error: 'GEMINI_API_KEY is not configured in Settings > Secrets.' });
    }
    const { messages, projectContext, language } = req.body as {
      messages: Array<{ role: 'user' | 'assistant'; text: string }>;
      projectContext?: string;
      language?: 'km' | 'en';
    };

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: 'Messages array is required.' });
    }

    const systemInstruction = `You are an elite Film Director, Cinematographer (DP), and Post-Production Supervisor inside KinoFlow Studio.
Respond concisely, practically, and creatively in ${language === 'en' ? 'English' : 'Khmer (with clear cinema technical terms in English where helpful, e.g., Anamorphic 35mm, Dolly In, Key Light, Color Grade)'}.
Help the filmmaker with:
- Story pacing, dramatic tension, and shot composition
- Camera blocking, focal lengths, lighting ratios, and color grading notes
- Writing compelling scene dialogue, voiceovers, and Flow / Veo / Nano Banana 2 visual prompts
- Editing rhythm and sound design cues

Active project context:
${projectContext || 'No active project metadata supplied.'}`;

    const historyText = messages
      .map((m) => `${m.role === 'user' ? 'Filmmaker' : 'Director Agent'}: ${m.text}`)
      .join('\n\n');

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: historyText,
      config: {
        systemInstruction,
      },
    });

    res.json({
      reply: response.text ?? '',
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

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Analyze this film edit cut and recommend tight, cinematic pacing & color polish.
Language for explanation: ${language === 'en' ? 'English' : 'Khmer'}.
Aspect ratio: ${aspectRatio}
Clips:
${clips.map((c, i) => `${i + 1}. id="${c.id}" | ${c.title} | ${c.durationSec}s | ${c.shotSize} | ${c.cameraMove}`).join('\n')}`,
      config: {
        systemInstruction:
          'You are an Academy Award-caliber Film Editor & Colorist. Return concise pacing feedback, a recommended LUT preset, and adjusted shot durations (between 2.5 and 10 seconds) to sharpen dramatic rhythm.',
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

app.post('/api/screenplay/breakdown', async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(400).json({ error: 'GEMINI_API_KEY is not configured in Settings > Secrets.' });
    }

    const { premise, genre, shotCount, language } = req.body as {
      premise: string;
      genre: string;
      shotCount: number;
      language?: 'km' | 'en';
    };

    if (!premise || !premise.trim()) {
      return res.status(400).json({ error: 'Please provide a story premise or script excerpt.' });
    }

    const count = Math.min(Math.max(Number(shotCount) || 5, 3), 8);

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Create a high-end film production breakdown for this premise in the "${genre}" genre with exactly ${count} shots.
Premise / Script Input:
${premise.trim()}

Language preference for titles, sluglines, action, and dialogue: ${language === 'en' ? 'English' : 'Khmer (with English cinema camera/lighting terms)'}.
Keep visualPrompt in vivid, photographic English suitable for image/video generation models (describing subject, lighting, lens, camera angle, and mood).`,
      config: {
        systemInstruction:
          'You are an Academy-level Film Director and 1st Assistant Director creating a structured production shot list and screenplay breakdown.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            projectTitle: { type: Type.STRING, description: 'Cinematic film title' },
            logline: { type: Type.STRING, description: 'One-sentence dramatic logline' },
            suggestedLut: {
              type: Type.STRING,
              description: 'One of: rec709, angkor_amber, noir_mono, teal_orange, kodak_2383, bleach_bypass',
            },
            shots: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING, description: 'Short shot title' },
                  slugline: { type: Type.STRING, description: 'Scene heading e.g. EXT. ANCIENT SANCTUARY - DAWN' },
                  shotSize: { type: Type.STRING, description: 'e.g. EWS, WS, MS, MCU, CU, ECU' },
                  lens: { type: Type.STRING, description: 'e.g. 24mm f/2.0, 35mm Anamorphic, 50mm Prime, 85mm' },
                  cameraMove: {
                    type: Type.STRING,
                    description: 'One of: dolly_in, dolly_out, pan_left, pan_right, handheld, static',
                  },
                  lighting: { type: Type.STRING, description: 'Key/rim lighting and atmosphere note' },
                  durationSec: { type: Type.NUMBER, description: 'Recommended shot duration between 3 and 10 seconds' },
                  dialogue: { type: Type.STRING, description: 'Voiceover or character dialogue line for this shot' },
                  visualPrompt: { type: Type.STRING, description: 'Detailed cinema prompt in English for Flow / Nano Banana 2 / Veo' },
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
    const { rawPrompt, shotSize, lens, cameraMove, lighting } = req.body as {
      rawPrompt: string;
      shotSize?: string;
      lens?: string;
      cameraMove?: string;
      lighting?: string;
    };

    if (!rawPrompt?.trim()) {
      return res.status(400).json({ error: 'Prompt text is required.' });
    }

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Upgrade this film shot idea into a single crisp, production-grade cinematography prompt in English for Google Flow (Veo / Nano Banana 2). Include framing, lens character, lighting quality, texture, and motion.
Base idea: ${rawPrompt}
Shot size: ${shotSize || 'Medium Shot'}
Lens: ${lens || '35mm Anamorphic'}
Camera movement: ${cameraMove || 'Slow Dolly In'}
Lighting: ${lighting || 'Natural chiaroscuro'}
Return ONLY the refined prompt string with no quotes or preamble.`,
    });

    res.json({ enhancedPrompt: (response.text ?? rawPrompt).trim() });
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
      speakerA,
      speakerB,
      voiceA,
      voiceB,
      lineA,
      lineB,
    } = req.body as {
      mode: 'single' | 'dialogue';
      text?: string;
      style?: string;
      voiceName?: string;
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

    const response = await ttsAi.models.generateContent({
      model: 'gemini-3.8-flash-lite-tts',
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
            text: 'Transcribe this film audio accurately as concise subtitle dialogue lines.',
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

async function startServer() {
  const PORT = 3000;

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`KinoFlow Studio server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
