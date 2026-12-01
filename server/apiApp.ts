import express from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

function resolveGeminiApiKey(): string | undefined {
  const candidates = [
    process.env.GEMINI_API_KEY,
    process.env.GOOGLE_GENERATIVE_AI_API_KEY,
    process.env.GOOGLE_API_KEY,
  ];
  for (const raw of candidates) {
    const trimmed = raw?.trim();
    if (trimmed) return trimmed;
  }
  return undefined;
}

function getAiClient(): GoogleGenAI {
  const apiKey = resolveGeminiApiKey();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getBetaAiClient(): GoogleGenAI {
  const apiKey = resolveGeminiApiKey();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const modelQuotaCooldownUntil = new Map<string, number>();

function getCooldownKey(model: string): string {
  const key = resolveGeminiApiKey() || '';
  const suffix = key.slice(-6);
  return `${suffix}:${model}`;
}

function isModelOnQuotaCooldown(model: string): boolean {
  const until = modelQuotaCooldownUntil.get(getCooldownKey(model));
  if (!until) return false;
  if (Date.now() >= until) {
    modelQuotaCooldownUntil.delete(getCooldownKey(model));
    return false;
  }
  return true;
}

function getErrorStatus(err: unknown): number | undefined {
  const rawStatus = (err as any)?.status ?? (err as any)?.code ?? (err as any)?.error?.code;
  const num = Number(rawStatus);
  return Number.isFinite(num) && num > 0 ? num : undefined;
}

function isQuotaError(err: unknown): boolean {
  const status = getErrorStatus(err);
  const msg = String((err as any)?.message || err || '').toLowerCase();
  return (
    status === 429 ||
    msg.includes('429') ||
    msg.includes('resource_exhausted') ||
    msg.includes('quota') ||
    msg.includes('rate-limit') ||
    msg.includes('rate limit')
  );
}

function isDailyQuotaError(err: unknown): boolean {
  if (!isQuotaError(err)) return false;
  const msg = String((err as any)?.message || err || '').toLowerCase();
  if (
    msg.includes('requestsperday') ||
    msg.includes('perday') ||
    msg.includes('free_tier_requests') ||
    msg.includes('freetier') ||
    msg.includes('current quota')
  ) {
    return true;
  }
  const retryMatch = msg.match(/retrydelay["']?\s*:\s*["']?(\d+)s/i);
  if (retryMatch && Number(retryMatch[1]) >= 60) {
    return true;
  }
  return false;
}

function isTimeoutError(err: unknown): boolean {
  const msg = String((err as any)?.message || err || '').toLowerCase();
  return msg.includes('timed out') || msg.includes('timeout');
}

function markModelQuotaCooldown(model: string, err: unknown): void {
  if (isTimeoutError(err)) {
    modelQuotaCooldownUntil.set(getCooldownKey(model), Date.now() + 5 * 60 * 1000);
    return;
  }
  if (!isDailyQuotaError(err)) return;
  const msg = String((err as any)?.message || '');
  const retryMatch = msg.match(/retryDelay["']?\s*:\s*["']?(\d+)s/i);
  const parsedSec = retryMatch ? Number(retryMatch[1]) : 900;
  const cooldownMs = Math.min(30 * 60 * 1000, Math.max(60 * 1000, parsedSec * 1000));
  modelQuotaCooldownUntil.set(getCooldownKey(model), Date.now() + cooldownMs);
}

function isTransientError(err: unknown): boolean {
  if (isDailyQuotaError(err)) return false;
  const msg = String((err as any)?.message || err || '').toLowerCase();
  const status = getErrorStatus(err);
  if (status === 503 || status === 500 || status === 502 || status === 504) {
    return true;
  }
  if (isQuotaError(err)) {
    return true;
  }
  return (
    msg.includes('503') ||
    msg.includes('unavailable') ||
    msg.includes('high demand') ||
    msg.includes('overloaded') ||
    msg.includes('timed out') ||
    msg.includes('econnreset')
  );
}

async function withRetry<T>(
  fn: () => Promise<T>,
  label: string,
  maxAttempts = 3,
): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (isDailyQuotaError(err) || isTimeoutError(err) || !isTransientError(err) || attempt === maxAttempts) {
        throw err;
      }
      const baseDelay = 700 * Math.pow(2, attempt - 1);
      const jitter = Math.floor(Math.random() * 350);
      const delayMs = Math.min(4000, baseDelay + jitter);
      console.warn(
        `[${label}] transient error on attempt ${attempt}/${maxAttempts}, retrying in ${delayMs}ms:`,
        (err as any)?.message || err,
      );
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  throw lastErr;
}

function getHttpStatusForError(err: unknown): number {
  const status = getErrorStatus(err);
  const msg = String((err as any)?.message || err || '').toLowerCase();
  if (status === 403 || msg.includes('permission_denied')) return 403;
  if (status === 400 || msg.includes('api_key_invalid')) return 400;
  if (status === 404 || msg.includes('not_found')) return 404;
  if (isQuotaError(err)) return 429;
  if (isTransientError(err)) return 503;
  return 500;
}

function formatFriendlyError(err: unknown, fallback: string): string {
  const raw = String((err as any)?.message || '');
  const lower = raw.toLowerCase();
  const status = getErrorStatus(err);

  if (status === 403 || status === 400 || lower.includes('permission_denied') || lower.includes('api_key_invalid')) {
    return 'Gemini API key error or insufficient permissions. Please verify GEMINI_API_KEY in your environment settings.';
  }
  if (isQuotaError(err)) {
    return 'Free-tier Gemini API quota exceeded for now. Using a billing-enabled API key increases your daily quota, or please wait for the quota to reset and retry.';
  }
  if (isTransientError(err)) {
    return 'Gemini server is temporarily busy (high demand). Please wait a moment and tap retry.';
  }
  return raw || fallback;
}

async function withAttemptTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`[${label}] Request timed out after ${timeoutMs}ms`)), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function generateStructuredJson(
  ai: GoogleGenAI,
  contents: string,
  config: Record<string, any>,
  preferredModels: readonly string[] = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'],
) {
  let lastErr: unknown;

  for (let i = 0; i < preferredModels.length; i++) {
    const model = preferredModels[i];
    const hasFallback = i < preferredModels.length - 1;
    if (hasFallback && isModelOnQuotaCooldown(model)) {
      continue;
    }

    try {
      const effectiveConfig =
        model === 'gemini-4-hydrogen' && !config.thinkingConfig
          ? { ...config, thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
          : config;
      const attemptTimeoutMs = hasFallback ? 8500 : 18000;

      return await withRetry(
        () =>
          withAttemptTimeout(
            ai.models.generateContent({
              model,
              contents,
              config: effectiveConfig,
            }),
            attemptTimeoutMs,
            `storyboard:${model}`,
          ),
        `storyboard:${model}`,
        hasFallback ? 1 : 2,
      );
    } catch (err) {
      lastErr = err;
      markModelQuotaCooldown(model, err);
      if (hasFallback && (isQuotaError(err) || isTransientError(err))) {
        console.warn(`Storyboard model ${model} unavailable/quota-limited, falling back to ${preferredModels[i + 1]}.`);
        continue;
      }
      throw err;
    }
  }

  throw lastErr;
}

interface ExpressionInput {
  id: string;
  expression: string;
  koreanMeaning: string;
  movie: string;
}

interface SceneInput {
  place: string;
  characters: string;
  situation: string;
  style: string;
  palette: string;
  protagonistName: string;
  outfitDescription: string;
}

interface BeatDto {
  id: 'hook' | 'problem' | 'turn' | 'close';
  label: 'Hook' | 'Problem' | 'Turn' | 'Close';
  timeRange: '0-7s' | '7-15s' | '15-23s' | '23-30s';
  startSec: number;
  endSec: number;
  durationSec: number;
  sceneDescription: string;
  englishLines: string;
  subtitles: string;
  koreanTranslation?: string;
  usedExpressions: string[];
  visualCue: {
    locationType: 'hallway' | 'interview_room' | 'campus_courtyard' | 'cafe' | 'library';
    action:
      | 'tripping'
      | 'nervous_breathing'
      | 'stumbling_then_standing'
      | 'reading_phone_smiling'
      | 'walking'
      | 'talking'
      | 'celebrating';
    mood: 'shocked' | 'nervous' | 'determined' | 'joyful' | 'calm';
    cameraMotion: 'zoom_in' | 'pan_left' | 'pan_right' | 'tilt_up' | 'steady';
    hasSecondCharacter: boolean;
  };
}

const BEAT_META: Record<
  BeatDto['id'],
  { label: BeatDto['label']; timeRange: BeatDto['timeRange']; startSec: number; endSec: number; durationSec: number }
> = {
  hook: { label: 'Hook', timeRange: '0-7s', startSec: 0, endSec: 7, durationSec: 7 },
  problem: { label: 'Problem', timeRange: '7-15s', startSec: 7, endSec: 15, durationSec: 8 },
  turn: { label: 'Turn', timeRange: '15-23s', startSec: 15, endSec: 23, durationSec: 8 },
  close: { label: 'Close', timeRange: '23-30s', startSec: 23, endSec: 30, durationSec: 7 },
};

const FIXED_SERVER_BEATS: BeatDto[] = [
  {
    id: 'hook',
    label: 'Hook',
    timeRange: '0-7s',
    startSec: 0,
    endSec: 7,
    durationSec: 7,
    sceneDescription:
      'Jiwoo trips and falls down in the university interview hallway, shocked and embarrassed as her folder slips from her hand.',
    englishLines:
      'Jiwoo: Oh no, I totally messed up. My dream of getting this job is truly gone now.',
    subtitles:
      'Oh no, I totally messed up. My dream of getting this job is truly gone now.',
    koreanTranslation:
      '아, 완전히 망쳤어. 이 일자리를 얻겠다는 내 꿈은 이제 정말 끝났구나.',
    usedExpressions: ['I totally messed up.'],
    visualCue: {
      locationType: 'hallway',
      action: 'tripping',
      mood: 'shocked',
      cameraMotion: 'zoom_in',
      hasSecondCharacter: false,
    },
  },
  {
    id: 'problem',
    label: 'Problem',
    timeRange: '7-15s',
    startSec: 7,
    endSec: 15,
    durationSec: 8,
    sceneDescription:
      'Moments earlier in the hallway right before the interview, Jiwoo waits nervously, takes a slow deep breath, and calms herself.',
    englishLines:
      'Jiwoo: I’ve got butterflies about the interview today. I need to be calm and keep breathing deep.',
    subtitles:
      'I’ve got butterflies about the interview today. I need to be calm and keep breathing deep.',
    koreanTranslation:
      '오늘 면접 때문에 속이 울렁거릴 만큼 긴장돼. 침착하게 마음을 가다듬고 깊게 숨을 계속 쉬어야겠어.',
    usedExpressions: ['I’ve got butterflies about the interview'],
    visualCue: {
      locationType: 'hallway',
      action: 'nervous_breathing',
      mood: 'nervous',
      cameraMotion: 'steady',
      hasSecondCharacter: false,
    },
  },
  {
    id: 'turn',
    label: 'Turn',
    timeRange: '15-23s',
    startSec: 15,
    endSec: 23,
    durationSec: 8,
    sceneDescription:
      'Inside the interview room, Jiwoo stumbles briefly, catches her balance, and stands tall with calm determination before the interviewer.',
    englishLines:
      'Jiwoo: Even after facing such sudden adversity, I will stand tall and perform my best today truly.',
    subtitles:
      'Even after facing such sudden adversity, I will stand tall and perform my best today truly.',
    koreanTranslation:
      '이렇게 갑작스러운 역경에 직면하더라도, 난 당당히 일어나 오늘 정말 최선을 다할 거야.',
    usedExpressions: ['adversity'],
    visualCue: {
      locationType: 'interview_room',
      action: 'stumbling_then_standing',
      mood: 'determined',
      cameraMotion: 'tilt_up',
      hasSecondCharacter: true,
    },
  },
  {
    id: 'close',
    label: 'Close',
    timeRange: '23-30s',
    startSec: 23,
    endSec: 30,
    durationSec: 7,
    sceneDescription:
      'Jiwoo reads the acceptance message on her phone screen in disbelief and bursts into a bright, joyful smile.',
    englishLines:
      'Jiwoo: This feels surreal. I can’t stop smiling because I actually got the position after all yes.',
    subtitles:
      'This feels surreal. I can’t stop smiling because I actually got the position after all yes.',
    koreanTranslation:
      '이게 꿈만 같아. 결국 진짜로 합격했다니 웃음이 멈추질 않아, 진짜 해냈어!',
    usedExpressions: ['Surreal', 'I can’t stop smiling'],
    visualCue: {
      locationType: 'interview_room',
      action: 'reading_phone_smiling',
      mood: 'joyful',
      cameraMotion: 'zoom_in',
      hasSecondCharacter: false,
    },
  },
];

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function containsExact(text: string, expression: string): boolean {
  const t = expression.trim();
  if (!t) return true;
  return text
    .replace(/[’‘]/g, "'")
    .toLowerCase()
    .includes(t.replace(/[’‘]/g, "'").toLowerCase());
}

function findMissingExpressions(beats: BeatDto[], expressions: ExpressionInput[]): string[] {
  const combined = beats.map((b) => `${b.subtitles}\n${b.englishLines}`).join('\n');
  return expressions
    .map((e) => e.expression.trim())
    .filter((expr) => expr.length > 0 && !containsExact(combined, expr));
}

function stripStageDirections(text: string): string {
  return text
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const beatSchema = {
  type: Type.OBJECT,
  properties: {
    id: { type: Type.STRING, description: 'One of: hook, problem, turn, close' },
    sceneDescription: {
      type: Type.STRING,
      description: 'Short, vivid visual scene description with character action and expression.',
    },
    englishLines: {
      type: Type.STRING,
      description: 'Natural English dialogue lines for this beat. Optional speaker prefix like "Jiwoo: ".',
    },
    subtitles: {
      type: Type.STRING,
      description:
        'Exact spoken English words matching the voice word-for-word, NO speaker labels, NO parentheses stage directions.',
    },
    koreanTranslation: {
      type: Type.STRING,
      description:
        'Natural Korean translation of the spoken English subtitles in this beat for Korean university students.',
    },
    usedExpressions: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Exact user expressions included verbatim in this beat.',
    },
    visualCue: {
      type: Type.OBJECT,
      properties: {
        locationType: {
          type: Type.STRING,
          description: 'One of: hallway, interview_room, campus_courtyard, cafe, library',
        },
        action: {
          type: Type.STRING,
          description:
            'One of: tripping, nervous_breathing, stumbling_then_standing, reading_phone_smiling, walking, talking, celebrating',
        },
        mood: {
          type: Type.STRING,
          description: 'One of: shocked, nervous, determined, joyful, calm',
        },
        cameraMotion: {
          type: Type.STRING,
          description: 'One of: zoom_in, pan_left, pan_right, tilt_up, steady',
        },
        hasSecondCharacter: {
          type: Type.BOOLEAN,
          description: 'True if an interviewer or second person appears in this beat.',
        },
      },
      required: ['locationType', 'action', 'mood', 'cameraMotion', 'hasSecondCharacter'],
    },
  },
  required: ['id', 'sceneDescription', 'englishLines', 'subtitles', 'usedExpressions', 'visualCue'],
};

function normalizeBeat(raw: any, id: BeatDto['id']): BeatDto {
  const meta = BEAT_META[id];
  const validLocations = ['hallway', 'interview_room', 'campus_courtyard', 'cafe', 'library'] as const;
  const validActions = [
    'tripping',
    'nervous_breathing',
    'stumbling_then_standing',
    'reading_phone_smiling',
    'walking',
    'talking',
    'celebrating',
  ] as const;
  const validMoods = ['shocked', 'nervous', 'determined', 'joyful', 'calm'] as const;
  const validCam = ['zoom_in', 'pan_left', 'pan_right', 'tilt_up', 'steady'] as const;

  const loc = validLocations.includes(raw?.visualCue?.locationType)
    ? raw.visualCue.locationType
    : id === 'problem'
      ? 'hallway'
      : 'interview_room';
  const act = validActions.includes(raw?.visualCue?.action)
    ? raw.visualCue.action
    : id === 'hook'
      ? 'tripping'
      : id === 'problem'
        ? 'nervous_breathing'
        : id === 'turn'
          ? 'stumbling_then_standing'
          : 'reading_phone_smiling';
  const mood = validMoods.includes(raw?.visualCue?.mood)
    ? raw.visualCue.mood
    : id === 'hook'
      ? 'shocked'
      : id === 'problem'
        ? 'nervous'
        : id === 'turn'
          ? 'determined'
          : 'joyful';
  const cam = validCam.includes(raw?.visualCue?.cameraMotion)
    ? raw.visualCue.cameraMotion
    : 'steady';

  const subtitles = stripStageDirections(String(raw?.subtitles || ''));
  const englishLines = String(raw?.englishLines || subtitles).trim();

  return {
    id,
    label: meta.label,
    timeRange: meta.timeRange,
    startSec: meta.startSec,
    endSec: meta.endSec,
    durationSec: meta.durationSec,
    sceneDescription: String(raw?.sceneDescription || '').trim(),
    englishLines,
    subtitles,
    koreanTranslation: raw?.koreanTranslation
      ? String(raw.koreanTranslation).trim()
      : undefined,
    usedExpressions: Array.isArray(raw?.usedExpressions)
      ? raw.usedExpressions.map((x: unknown) => String(x))
      : [],
    visualCue: {
      locationType: loc,
      action: act,
      mood,
      cameraMotion: cam,
      hasSecondCharacter: Boolean(raw?.visualCue?.hasSecondCharacter),
    },
  };
}

function getSavedFilmsDir(): string {
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return path.join(os.tmpdir(), 'adversity-saved-films');
  }
  return path.resolve(process.cwd(), '.saved-films');
}

export function createApiApp(mountFallbacks = false): express.Express {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  const SAVED_FILMS_DIR = getSavedFilmsDir();
  const PINNED_META_PATH = path.join(SAVED_FILMS_DIR, 'pinned-film.json');
  const PINNED_VIDEO_PATH = path.join(SAVED_FILMS_DIR, 'pinned-video.bin');

  app.get('/api/health', (_req, res) => {
    return res.json({
      ok: true,
      hasApiKey: Boolean(resolveGeminiApiKey()),
    });
  });

  app.post('/api/storyboard/generate', (_req, res) => {
    const beats = FIXED_SERVER_BEATS.map((b) => ({
      ...b,
      usedExpressions: [...b.usedExpressions],
      visualCue: { ...b.visualCue },
    }));
    return res.json({ beats, totalWords: 64, missingExpressions: [] });
  });

  app.post('/api/storyboard/regenerate-beat', (req, res) => {
    const { beatId } = req.body as { beatId: BeatDto['id'] };
    const found = FIXED_SERVER_BEATS.find((b) => b.id === beatId);
    if (!found) {
      return res.status(400).json({ error: 'Invalid beatId.' });
    }
    return res.json({
      beat: {
        ...found,
        usedExpressions: [...found.usedExpressions],
        visualCue: { ...found.visualCue },
      },
    });
  });

  app.post('/api/storyboard/translate-korean', async (req, res) => {
    try {
      const { beats } = req.body as {
        beats: { id: BeatDto['id']; subtitles: string }[];
      };

      if (!Array.isArray(beats) || beats.length === 0) {
        return res.status(400).json({ error: 'No subtitle beats provided to translate.' });
      }

      const validBeats = beats.filter((b) => b?.id && String(b?.subtitles || '').trim().length > 0);
      if (validBeats.length === 0) {
        return res.json({ translations: {} });
      }

      const ai = getAiClient();
      const linesText = validBeats
        .map((b) => `- Beat "${b.id}": "${stripStageDirections(String(b.subtitles))}"`)
        .join('\n');

      const prompt = `
Translate EVERY English subtitle line below into natural, conversational Korean for Korean university students.
Translate the ENTIRE English subtitle text of each beat completely (every clause and sentence, not just keywords).

ENGLISH SUBTITLES TO TRANSLATE:
${linesText}
`;

      const response = await generateStructuredJson(
        ai,
        prompt,
        {
          systemInstruction:
            'You are an English-to-Korean film subtitle translator. Produce natural, complete Korean translations matching every sentence of the English subtitles.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              translations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    koreanTranslation: { type: Type.STRING },
                  },
                  required: ['id', 'koreanTranslation'],
                },
              },
            },
            required: ['translations'],
          },
        },
        ['gemini-3.1-flash-lite', 'gemini-4-hydrogen'],
      );

      const parsed = JSON.parse((response.text ?? '{"translations":[]}').trim());
      const translations: Record<string, string> = {};
      for (const item of parsed.translations || []) {
        if (item?.id && item?.koreanTranslation) {
          translations[String(item.id)] = String(item.koreanTranslation).trim();
        }
      }

      return res.json({ translations });
    } catch (err: any) {
      console.error('Error in /api/storyboard/translate-korean:', err);
      return res.status(getHttpStatusForError(err)).json({
        error: formatFriendlyError(err, 'Failed to translate English subtitles to Korean.'),
      });
    }
  });

  app.post('/api/tts/beat', async (req, res) => {
    try {
      const { beatId, subtitles } = req.body as {
        beatId: string;
        englishLines?: string;
        subtitles: string;
        protagonistName?: string;
      };

      const cleanSubtitles = stripStageDirections(String(subtitles || '').trim());
      if (!cleanSubtitles) {
        return res.status(400).json({ error: 'Subtitle text is empty.' });
      }

      const ai = getBetaAiClient();

      let base64Audio: string | undefined;
      let audioMimeType = 'audio/wav';

      const extractAudioFromInteraction = (interaction: any): { data?: string; mime?: string } => {
        if (interaction?.output_audio?.data) {
          return {
            data: interaction.output_audio.data,
            mime: interaction.output_audio.mime_type || 'audio/wav',
          };
        }
        for (const step of interaction?.steps ?? []) {
          if (step?.type === 'model_output') {
            const audioContent = step.content?.find((c: any) => c.type === 'audio' && c.data);
            if (audioContent) {
              return {
                data: audioContent.data,
                mime: audioContent.mime_type || 'audio/wav',
              };
            }
          }
        }
        return {};
      };

      // Fixed narrator/protagonist persona and model order so every beat and every video shares the exact same voice
      const fixedVoiceStyle =
        'Warm, bright, natural young female narrator speaking clear everyday American English at a steady, friendly pace';

      const ttsModels = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'] as const;
      let lastTtsErr: unknown;

      for (let i = 0; i < ttsModels.length; i++) {
        const ttsModel = ttsModels[i];
        const hasFallback = i < ttsModels.length - 1;
        if (base64Audio) break;
        if (hasFallback && isModelOnQuotaCooldown(ttsModel)) continue;

        try {
          const singleInteraction = await withRetry(
            () =>
              ai.interactions.create({
                model: ttsModel,
                input: [
                  {
                    type: 'text',
                    text: cleanSubtitles,
                    annotations: [
                      {
                        type: 'speech_metadata',
                        style: fixedVoiceStyle,
                      },
                    ],
                  },
                ],
                response_format: { type: 'audio' },
                generation_config: {
                  seed: 202612,
                  speech_config: [
                    {
                      language: 'en-US',
                      voice: 'Kore',
                    },
                  ],
                },
              }),
            `tts-single:${ttsModel}:${beatId}`,
            3,
          );
          const extracted = extractAudioFromInteraction(singleInteraction);
          if (extracted.data) {
            base64Audio = extracted.data;
            if (extracted.mime) audioMimeType = extracted.mime;
            break;
          }
        } catch (err) {
          lastTtsErr = err;
          markModelQuotaCooldown(ttsModel, err);
          console.warn(`TTS model ${ttsModel} failed for ${beatId}, trying next:`, (err as any)?.message || err);
        }
      }

      if (!base64Audio && lastTtsErr) {
        throw lastTtsErr;
      }

      if (!base64Audio) {
        return res.status(500).json({ error: `TTS returned no audio for beat ${beatId}.` });
      }

      return res.json({
        beatId,
        audioDataUrl: `data:${audioMimeType};base64,${base64Audio}`,
        spokenText: cleanSubtitles,
      });
    } catch (err: any) {
      console.error('Error in /api/tts/beat:', err);
      return res.status(getHttpStatusForError(err)).json({
        error: formatFriendlyError(err, 'Failed to generate English voice audio.'),
      });
    }
  });

  app.get('/api/film/pinned', (_req, res) => {
    try {
      if (!fs.existsSync(PINNED_META_PATH)) {
        return res.json({ pinned: null });
      }
      const raw = fs.readFileSync(PINNED_META_PATH, 'utf-8');
      const pinned = JSON.parse(raw);
      if ((!Array.isArray(pinned.clips) || pinned.clips.length === 0) && Array.isArray(pinned.beats)) {
        const loadedClips: any[] = [];
        for (const beat of pinned.beats) {
          const clipPath = path.join(SAVED_FILMS_DIR, `clip-${beat.id}.json`);
          if (fs.existsSync(clipPath)) {
            loadedClips.push(JSON.parse(fs.readFileSync(clipPath, 'utf-8')));
          }
        }
        pinned.clips = loadedClips;
      }
      pinned.hasServerVideo = fs.existsSync(PINNED_VIDEO_PATH);
      return res.json({ pinned });
    } catch (err) {
      console.error('Failed to read pinned film:', err);
      return res.json({ pinned: null });
    }
  });

  app.post('/api/film/pinned', (req, res) => {
    try {
      const payload = req.body;
      if (!payload || !Array.isArray(payload.beats) || payload.beats.length === 0) {
        return res.status(400).json({ error: 'Invalid film payload.' });
      }
      fs.mkdirSync(SAVED_FILMS_DIR, { recursive: true });
      fs.writeFileSync(PINNED_META_PATH, JSON.stringify(payload), 'utf-8');
      return res.json({ ok: true });
    } catch (err) {
      console.error('Failed to save pinned film:', err);
      return res.status(500).json({ error: 'Could not save pinned film on server.' });
    }
  });

  app.post('/api/film/pinned/clip/:beatId', (req, res) => {
    try {
      const beatId = String(req.params.beatId || '').replace(/[^a-z0-9_-]/gi, '');
      const clip = req.body;
      if (!beatId || !clip || typeof clip.audioDataUrl !== 'string') {
        return res.status(400).json({ error: 'Invalid clip payload.' });
      }
      fs.mkdirSync(SAVED_FILMS_DIR, { recursive: true });
      fs.writeFileSync(
        path.join(SAVED_FILMS_DIR, `clip-${beatId}.json`),
        JSON.stringify(clip),
        'utf-8',
      );
      return res.json({ ok: true });
    } catch (err) {
      console.error('Failed to save pinned beat clip:', err);
      return res.status(500).json({ error: 'Could not save beat clip on server.' });
    }
  });

  app.post(
    '/api/film/pinned/video',
    express.raw({ type: '*/*', limit: '50mb' }),
    (req, res) => {
      try {
        if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
          return res.status(400).json({ error: 'Empty video payload.' });
        }
        fs.mkdirSync(SAVED_FILMS_DIR, { recursive: true });
        fs.writeFileSync(PINNED_VIDEO_PATH, req.body);
        return res.json({ ok: true, size: req.body.length });
      } catch (err) {
        console.error('Failed to store pinned video file:', err);
        return res.status(500).json({ error: 'Could not store video file.' });
      }
    },
  );

  app.get('/api/film/pinned/video', (_req, res) => {
    try {
      if (!fs.existsSync(PINNED_VIDEO_PATH) || !fs.existsSync(PINNED_META_PATH)) {
        return res.status(404).end();
      }
      let mime = 'video/webm';
      try {
        const meta = JSON.parse(fs.readFileSync(PINNED_META_PATH, 'utf-8'));
        if (meta?.compiledMimeType) {
          mime = String(meta.compiledMimeType);
        }
      } catch {
        // ignore
      }
      res.setHeader('Content-Type', mime);
      return res.sendFile(PINNED_VIDEO_PATH);
    } catch (err) {
      console.error('Failed to serve pinned video file:', err);
      return res.status(500).end();
    }
  });

  app.delete('/api/film/pinned', (_req, res) => {
    try {
      if (fs.existsSync(PINNED_META_PATH)) fs.unlinkSync(PINNED_META_PATH);
      if (fs.existsSync(PINNED_VIDEO_PATH)) fs.unlinkSync(PINNED_VIDEO_PATH);
      if (fs.existsSync(SAVED_FILMS_DIR)) {
        for (const file of fs.readdirSync(SAVED_FILMS_DIR)) {
          if (file.startsWith('clip-') && file.endsWith('.json')) {
            fs.unlinkSync(path.join(SAVED_FILMS_DIR, file));
          }
        }
      }
      return res.json({ ok: true });
    } catch (err) {
      console.error('Failed to delete pinned film:', err);
      return res.status(500).json({ error: 'Could not clear pinned film.' });
    }
  });

  if (mountFallbacks) {
    app.all('/api/*', (_req, res) => {
      return res.status(404).json({ error: 'API endpoint not found.' });
    });
  }

  app.use('/api', (err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('API middleware error:', err);
    const status = Number(err?.status || err?.statusCode) || 500;
    if (status === 413) {
      return res.status(413).json({ error: 'Uploaded media exceeds the server size limit.' });
    }
    if (err instanceof SyntaxError) {
      return res.status(400).json({ error: 'Invalid JSON request body.' });
    }
    return res.status(status).json({ error: err?.message || 'Internal server error.' });
  });

  return app;
}
