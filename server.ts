import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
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
  const apiKey = process.env.GEMINI_API_KEY;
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
  const key = process.env.GEMINI_API_KEY || '';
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

function markModelQuotaCooldown(model: string, err: unknown): void {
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
      if (isDailyQuotaError(err) || !isTransientError(err) || attempt === maxAttempts) {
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
    return 'Gemini API key error or insufficient permissions. Please verify your API key in Settings > Secrets.';
  }
  if (isQuotaError(err)) {
    return 'Free-tier Gemini API quota exceeded for now. Using a billing-enabled API key in Settings > Secrets increases your quota, or please wait for the quota to reset and retry.';
  }
  if (isTransientError(err)) {
    return 'Gemini server is temporarily busy (high demand). Please wait a moment and tap retry.';
  }
  return raw || fallback;
}

async function generateStructuredJson(
  ai: GoogleGenAI,
  contents: string,
  config: Record<string, any>,
) {
  const textModels = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'] as const;
  let lastErr: unknown;

  for (let i = 0; i < textModels.length; i++) {
    const model = textModels[i];
    const hasFallback = i < textModels.length - 1;
    if (hasFallback && isModelOnQuotaCooldown(model)) {
      continue;
    }

    try {
      return await withRetry(
        () =>
          ai.models.generateContent({
            model,
            contents,
            config,
          }),
        `storyboard:${model}`,
        isModelOnQuotaCooldown(model) ? 1 : 3,
      );
    } catch (err) {
      lastErr = err;
      markModelQuotaCooldown(model, err);
      if (hasFallback && (isQuotaError(err) || isTransientError(err))) {
        console.warn(`Storyboard model ${model} unavailable/quota-limited, falling back to ${textModels[i + 1]}.`);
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

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function containsExact(text: string, expression: string): boolean {
  const t = expression.trim();
  if (!t) return true;
  if (text.includes(t)) return true;
  return text.replace(/[’‘]/g, "'").includes(t.replace(/[’‘]/g, "'"));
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

const app = express();
app.use(express.json({ limit: '5mb' }));

app.post('/api/storyboard/generate', async (req, res) => {
  try {
    const { expressions, scene } = req.body as {
      expressions: ExpressionInput[];
      scene: SceneInput;
    };

    if (!Array.isArray(expressions) || expressions.length < 5) {
      return res.status(400).json({ error: 'Please provide at least 5 English expressions.' });
    }

    const ai = getAiClient();

    const beatAssignments = [
      expressions[0] ? `Beat 1 ("hook", 0-7s): MUST use "${expressions[0].expression.trim()}"` : '',
      expressions[1] ? `Beat 2 ("problem", 7-15s): MUST use "${expressions[1].expression.trim()}"` : '',
      expressions[2] ? `Beat 3 ("turn", 15-23s): MUST use "${expressions[2].expression.trim()}"` : '',
      expressions.length >= 4
        ? `Beat 4 ("close", 23-30s): MUST use ${expressions
            .slice(3)
            .map((e) => `"${e.expression.trim()}"`)
            .join(', ')}`
        : '',
    ]
      .filter(Boolean)
      .join('\n   ');

    const expressionListText = expressions
      .map(
        (e, i) =>
          `${i + 1}. Exact expression: "${e.expression.trim()}" | Korean meaning: "${e.koreanMeaning.trim()}" | Movie inspiration: "${e.movie.trim()}"`,
      )
      .join('\n');

    const buildPrompt = (extraFixNote = '') => `
Write a cohesive, warm, family-friendly 30-second animated short-film storyboard for Korean university students learning everyday English.

SCENE SETTINGS:
- Place: ${scene.place}
- Characters: ${scene.characters} (Main character: ${scene.protagonistName}, wearing ${scene.outfitDescription})
- Situation: ${scene.situation}
- Visual Style: ${scene.style}

REQUIRED EXPRESSIONS IN EXACT BEAT ORDER (MUST USE EVERY SINGLE ONE EXACTLY AS TYPED):
${expressionListText}

BEAT-BY-BEAT EXPRESSION ASSIGNMENT (DO NOT REORDER):
   ${beatAssignments}

STRICT RULES:
1. Split the 30-second story into exactly 4 beats in this EXACT order:
   - id: "hook" (0-7s Hook) -> Dramatic cold-open hook (e.g., tripping/falling down or key shock moment) using Expression #1. Do NOT move the Hook after Problem even if it happens chronologically later (flash-forward Hook is intentional!).
   - id: "problem" (7-15s Problem) -> Nervous tension right before/leading into the challenge using Expression #2.
   - id: "turn" (15-23s Turn) -> Turning point: facing the awkward stumble/obstacle and standing back up with confidence using Expression #3.
   - id: "close" (23-30s Close) -> Happy resolution / acceptance / joyful smile using Expression #4+.
2. Every required expression listed above MUST appear VERBATIM (exact spelling, capitalization, and punctuation) inside both "englishLines" and "subtitles" in its assigned beat. Do NOT alter, paraphrase, or split any expression.
3. Keep the TOTAL word count of "subtitles" across all 4 beats strictly between 60 and 70 words (target 63 to 67 words total, roughly 15 to 17 words per beat).
4. "subtitles" must contain ONLY the clean spoken English words that the voice actor speaks word-for-word. Do NOT put speaker names ("Jiwoo:", "Interviewer:") or parenthetical actions ("(cry)", "(stand up)") inside "subtitles".
5. "englishLines" should have the exact same spoken words (optionally with speaker prefixes like "${scene.protagonistName}: " if two people talk).
6. Maintain complete continuity of characters, outfits (${scene.outfitDescription}), and setting across all 4 beats.
7. Family-friendly only. NO real people, NO celebrities, NO copyrighted movie character names, NO brand logos.
${extraFixNote}
`;

    const response = await generateStructuredJson(ai, buildPrompt(), {
      systemInstruction:
        'You are a friendly short-film screenwriter helping Korean university students practice natural everyday English. Always satisfy exact verbatim expression inclusion and the strict 60-70 total subtitle word budget.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          beats: {
            type: Type.ARRAY,
            items: beatSchema,
          },
        },
        required: ['beats'],
      },
    });

    const parsed = JSON.parse((response.text ?? '{"beats":[]}').trim());
    const beatOrder: BeatDto['id'][] = ['hook', 'problem', 'turn', 'close'];
    let beats: BeatDto[] = beatOrder.map((id, idx) => {
      const found =
        (parsed.beats || []).find((b: any) => b?.id === id) || parsed.beats?.[idx] || {};
      return normalizeBeat(found, id);
    });

    let totalWords = beats.reduce((sum, b) => sum + countWords(b.subtitles), 0);
    let missing = findMissingExpressions(beats, expressions);

    // Automatic single repair pass if word count is outside 60-70 or any expression is missing
    if (missing.length > 0 || totalWords < 60 || totalWords > 70) {
      const repairNote = `
CORRECTION NEEDED ON PREVIOUS DRAFT:
- Current draft total subtitle words: ${totalWords} (MUST be strictly between 60 and 70 words!).
- Missing verbatim expressions: ${missing.length > 0 ? missing.map((m) => `"${m}"`).join(', ') : 'None'}.
Please rewrite the 4 beats cleanly so ALL expressions appear verbatim AND total "subtitles" words equal 63-67 words.`;

      try {
        const repairResp = await generateStructuredJson(ai, buildPrompt(repairNote), {
          systemInstruction:
            'Strictly enforce 60-70 total words across the 4 subtitles fields and exact verbatim inclusion of every expression.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              beats: {
                type: Type.ARRAY,
                items: beatSchema,
              },
            },
            required: ['beats'],
          },
        });
        const repairedParsed = JSON.parse((repairResp.text ?? '{"beats":[]}').trim());
        beats = beatOrder.map((id, idx) => {
          const found =
            (repairedParsed.beats || []).find((b: any) => b?.id === id) ||
            repairedParsed.beats?.[idx] ||
            {};
          return normalizeBeat(found, id);
        });
        totalWords = beats.reduce((sum, b) => sum + countWords(b.subtitles), 0);
        missing = findMissingExpressions(beats, expressions);
      } catch (repairErr) {
        console.warn('Repair pass skipped due to model limit/error; returning initial Gemini storyboard:', (repairErr as any)?.message || repairErr);
      }
    }

    return res.json({ beats, totalWords, missingExpressions: missing });
  } catch (err: any) {
    console.error('Error in /api/storyboard/generate:', err);
    return res.status(getHttpStatusForError(err)).json({
      error: formatFriendlyError(err, 'Failed to generate storyboard.'),
    });
  }
});

app.post('/api/storyboard/regenerate-beat', async (req, res) => {
  try {
    const { beatId, expressions, scene, allBeats } = req.body as {
      beatId: BeatDto['id'];
      expressions: ExpressionInput[];
      scene: SceneInput;
      allBeats: BeatDto[];
    };

    if (!beatId || !BEAT_META[beatId]) {
      return res.status(400).json({ error: 'Invalid beatId.' });
    }

    const ai = getAiClient();
    const otherBeats = allBeats.filter((b) => b.id !== beatId);
    const otherWords = otherBeats.reduce((sum, b) => sum + countWords(b.subtitles), 0);
    const targetBeatWords = Math.max(10, Math.min(22, 65 - otherWords));
    const minBeatWords = Math.max(8, 60 - otherWords);
    const maxBeatWords = Math.max(minBeatWords + 2, 70 - otherWords);

    const otherCombined = otherBeats.map((b) => b.subtitles).join('\n');
    const mustIncludeExpressions = expressions
      .map((e) => e.expression.trim())
      .filter((expr) => expr.length > 0 && !containsExact(otherCombined, expr));

    const meta = BEAT_META[beatId];
    const contextText = allBeats
      .map(
        (b) =>
          `[${b.timeRange} ${b.label}] Scene: ${b.sceneDescription} | Subtitles: "${b.subtitles}"`,
      )
      .join('\n');

    const prompt = `
Regenerate ONLY the "${meta.label}" (${meta.timeRange}) beat for this 30-second animated short film.

SCENE SETTINGS:
- Place: ${scene.place}
- Characters: ${scene.characters} (Main character: ${scene.protagonistName}, wearing ${scene.outfitDescription})
- Situation: ${scene.situation}
- Visual Style: ${scene.style}

FULL STORYBOARD CONTEXT:
${contextText}

REQUIREMENTS FOR THIS BEAT ("${beatId}"):
1. Must fit seamlessly between the surrounding beats with consistent characters, outfits, and tone.
2. MUST include these exact expressions verbatim (exact spelling and punctuation) inside both "englishLines" and "subtitles":
   ${mustIncludeExpressions.length > 0 ? mustIncludeExpressions.map((e) => `"${e}"`).join(', ') : '(Ensure it naturally bridges the story; no missing expressions required)'}
3. "subtitles" MUST be between ${minBeatWords} and ${maxBeatWords} words (aim for ~${targetBeatWords} words) so the entire 4-beat film stays within 60-70 words.
4. "subtitles" must contain ONLY clean spoken English words (no speaker prefixes, no stage directions in parentheses).
5. Family-friendly, no real people, celebrities, movie characters, or brand logos.
`;

    const response = await generateStructuredJson(ai, prompt, {
      systemInstruction:
        'You are rewriting one beat of a 30-second English-learning animated short film. Keep exact verbatim expressions and strict word count.',
      responseMimeType: 'application/json',
      responseSchema: beatSchema,
    });

    const raw = JSON.parse((response.text ?? '{}').trim());
    const updatedBeat = normalizeBeat(raw, beatId);

    return res.json({ beat: updatedBeat });
  } catch (err: any) {
    console.error('Error in /api/storyboard/regenerate-beat:', err);
    return res.status(getHttpStatusForError(err)).json({
      error: formatFriendlyError(err, 'Failed to regenerate beat.'),
    });
  }
});

app.post('/api/tts/beat', async (req, res) => {
  try {
    const { beatId, englishLines, subtitles, protagonistName } = req.body as {
      beatId: string;
      englishLines: string;
      subtitles: string;
      protagonistName?: string;
    };

    const cleanSubtitles = stripStageDirections(String(subtitles || '').trim());
    if (!cleanSubtitles) {
      return res.status(400).json({ error: 'Subtitle text is empty.' });
    }

    const ai = getBetaAiClient();

    // Check if englishLines has 2 distinct speakers on separate lines
    const speakerLines = String(englishLines || '')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const parsedTurns: { speaker: string; text: string }[] = [];
    for (const line of speakerLines) {
      const m = line.match(/^([A-Za-z][A-Za-z0-9\s]{0,18}):\s*(.+)$/);
      if (m) {
        const spoken = stripStageDirections(m[2]);
        if (spoken) {
          parsedTurns.push({ speaker: m[1].trim(), text: spoken });
        }
      }
    }
    const distinctSpeakers = Array.from(new Set(parsedTurns.map((t) => t.speaker)));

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

    const isInterviewerSpeaker = (name: string) => {
      const lower = name.toLowerCase();
      return (
        lower.includes('interviewer') ||
        lower.includes('host') ||
        lower.includes('teacher') ||
        lower.includes('professor') ||
        lower.includes('manager') ||
        lower.includes('면접관')
      );
    };

    const isProtagonistSpeaker = (name: string) => {
      const lower = name.toLowerCase();
      const protLower = (protagonistName || '').trim().toLowerCase();
      if (protLower && lower === protLower) return true;
      return lower === 'she' || lower === 'he' || lower === 'me' || lower === 'i' || !isInterviewerSpeaker(name);
    };

    const jiwooVoiceStyle =
      'Consistent warm, bright, natural young Korean female university student voice speaking clear everyday English at a steady, friendly pace';

    if (distinctSpeakers.length === 2 && parsedTurns.length >= 2 && !isModelOnQuotaCooldown('gemini-3.8-flash-tts')) {
      try {
        const protSpeaker =
          distinctSpeakers.find((s) => isProtagonistSpeaker(s)) || distinctSpeakers[0];
        const otherSpeaker =
          distinctSpeakers.find((s) => s !== protSpeaker) || distinctSpeakers[1];

        const multiInteraction = await withRetry(
          () =>
            ai.interactions.create({
              model: 'gemini-3.8-flash-tts',
              input: parsedTurns.map((t) => ({
                type: 'text' as const,
                text: `${t.speaker}: ${t.text}`,
                annotations: [
                  {
                    type: 'speech_metadata' as const,
                    speaker: t.speaker,
                    style:
                      t.speaker === otherSpeaker
                        ? 'Warm, calm, encouraging interviewer voice'
                        : jiwooVoiceStyle,
                  },
                ],
              })),
              response_format: { type: 'audio' },
              generation_config: {
                speech_config: {
                  speakers: [
                    { speaker: protSpeaker, voice: 'Kore' },
                    { speaker: otherSpeaker, voice: 'Charon' },
                  ],
                },
              },
            }),
          `tts-multi:${beatId}`,
          3,
        );
        const extracted = extractAudioFromInteraction(multiInteraction);
        if (extracted.data) {
          base64Audio = extracted.data;
          if (extracted.mime) audioMimeType = extracted.mime;
        }
      } catch (multiErr) {
        markModelQuotaCooldown('gemini-3.8-flash-tts', multiErr);
        console.warn('Multi-speaker TTS fallback to single-speaker:', (multiErr as any)?.message || multiErr);
      }
    }

    if (!base64Audio) {
      // Use gemini-3.8-flash-tts first so Jiwoo's single-speaker beats share the exact same voice model & timbre as dual-speaker beats
      const ttsModels = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'] as const;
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
                        style: jiwooVoiceStyle,
                      },
                    ],
                  },
                ],
                response_format: { type: 'audio' },
                generation_config: {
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

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[adversity] server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
