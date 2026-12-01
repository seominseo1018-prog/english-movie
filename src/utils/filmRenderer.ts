import { COVER_IMAGE_URL, type PalettePreset } from '../constants/presets';
import type {
  BeatId,
  FilmStyleId,
  SceneConfig,
  StoryboardBeat,
  VisualAction,
  VisualLocation,
  VisualMood,
} from '../types';

let cachedCoverImg: HTMLImageElement | null = null;
let coverLoadPromise: Promise<HTMLImageElement | null> | null = null;

export function loadCoverImage(): Promise<HTMLImageElement | null> {
  if (cachedCoverImg && cachedCoverImg.complete && cachedCoverImg.naturalWidth > 0) {
    return Promise.resolve(cachedCoverImg);
  }
  if (coverLoadPromise) return coverLoadPromise;
  if (typeof Image === 'undefined') return Promise.resolve(null);

  coverLoadPromise = new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      cachedCoverImg = img;
      resolve(img);
    };
    img.onerror = () => {
      resolve(null);
    };
    img.src = COVER_IMAGE_URL;
  });
  return coverLoadPromise;
}

export function getBeatVoiceStartOffset(beatId: BeatId): number {
  return beatId === 'hook' ? 1.15 : 0.25;
}

export interface RenderFrameOptions {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  timeSec: number;
  beats: StoryboardBeat[];
  scene: SceneConfig;
  palette: PalettePreset;
  beatAudioDurations?: Partial<Record<BeatId, number>>;
  creditName?: string;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function easeInOut(t: number): number {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
}

function wrapIntoMaxTwoLines(words: string[], maxCharsPerLine = 42): string[] {
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (candidate.length <= maxCharsPerLine) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);

  if (lines.length <= 2) return lines;
  // Balanced split across 2 lines if slightly long
  const full = words.join(' ');
  const mid = Math.floor(full.length / 2);
  let splitIdx = full.lastIndexOf(' ', mid + 4);
  if (splitIdx === -1) splitIdx = full.indexOf(' ', mid);
  if (splitIdx === -1) return [full];
  return [full.slice(0, splitIdx).trim(), full.slice(splitIdx + 1).trim()];
}

export function getSubtitleChunkForBeat(
  subtitles: string,
  beatElapsedSec: number,
  beatDurationSec: number,
  audioDurationSec?: number,
  voiceStartOffset = 0.25,
): { lines: string[]; isSpeaking: boolean } {
  const words = subtitles.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return { lines: [], isSpeaking: false };

  const effectiveAudioDur = clamp(
    audioDurationSec ?? beatDurationSec - voiceStartOffset - 0.25,
    1.5,
    beatDurationSec - voiceStartOffset - 0.1,
  );
  const voiceElapsed = beatElapsedSec - voiceStartOffset;

  if (voiceElapsed < -0.1 || voiceElapsed > effectiveAudioDur + 0.3) {
    return { lines: [], isSpeaking: false };
  }

  // Split into 2-line chunks so every single word is shown clearly in max 2 lines
  const chunks: string[][] = [];
  const maxWordsPerChunk = 11;
  if (words.length <= maxWordsPerChunk) {
    chunks.push(words);
  } else {
    const numChunks = Math.ceil(words.length / maxWordsPerChunk);
    const chunkSize = Math.ceil(words.length / numChunks);
    for (let i = 0; i < words.length; i += chunkSize) {
      chunks.push(words.slice(i, i + chunkSize));
    }
  }

  const totalChars = chunks.reduce((s, c) => s + c.join(' ').length, 0) || 1;
  const progress = clamp(voiceElapsed / effectiveAudioDur, 0, 0.999);
  let acc = 0;
  let activeChunk = chunks[0];
  for (const chunk of chunks) {
    const weight = chunk.join(' ').length / totalChars;
    if (progress <= acc + weight || chunk === chunks[chunks.length - 1]) {
      activeChunk = chunk;
      break;
    }
    acc += weight;
  }

  return {
    lines: wrapIntoMaxTwoLines(activeChunk, 42),
    isSpeaking: voiceElapsed >= 0 && voiceElapsed <= effectiveAudioDur,
  };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawEnvironment(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  location: VisualLocation,
  palette: PalettePreset,
  style: FilmStyleId,
  t: number,
) {
  // Base wall gradient
  const wallGrad = ctx.createLinearGradient(0, 0, 0, h * 0.72);
  wallGrad.addColorStop(0, palette.wallTop);
  wallGrad.addColorStop(1, palette.wallBottom);
  ctx.fillStyle = wallGrad;
  ctx.fillRect(0, 0, w, h);

  // Watercolor background blooms
  if (style === 'watercolor') {
    ctx.save();
    ctx.globalAlpha = 0.25;
    const bloom1 = ctx.createRadialGradient(w * 0.25, h * 0.28, 20, w * 0.25, h * 0.28, 340);
    bloom1.addColorStop(0, palette.sky);
    bloom1.addColorStop(1, 'transparent');
    ctx.fillStyle = bloom1;
    ctx.fillRect(0, 0, w, h);

    const bloom2 = ctx.createRadialGradient(w * 0.78, h * 0.35, 20, w * 0.78, h * 0.35, 320);
    bloom2.addColorStop(0, palette.wallBottom);
    bloom2.addColorStop(1, 'transparent');
    ctx.fillStyle = bloom2;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  const outlineColor =
    style === 'watercolor'
      ? 'rgba(72, 60, 52, 0.65)'
      : style === 'clay'
        ? 'rgba(55, 45, 38, 0.25)'
        : style === 'live-action'
          ? 'rgba(30, 35, 42, 0.2)'
          : '#2A3038';
  const strokeW = style === '2d-animation' ? 3.5 : style === 'watercolor' ? 2 : 1.5;

  if (location === 'campus_courtyard') {
    // Sky & distant campus building
    ctx.fillStyle = palette.sky;
    ctx.fillRect(0, 0, w, h * 0.62);
    // Soft sun
    ctx.save();
    ctx.fillStyle = 'rgba(255, 244, 210, 0.85)';
    ctx.beginPath();
    ctx.arc(w * 0.82, h * 0.18, 56, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Soft distant building silhouette
    ctx.fillStyle = palette.wallBottom;
    ctx.fillRect(w * 0.1, h * 0.32, w * 0.45, h * 0.3);
    // Foliage clusters
    ctx.fillStyle = palette.accent;
    ctx.globalAlpha = 0.8;
    for (const [cx, cy, r] of [
      [w * 0.12, h * 0.46, 85],
      [w * 0.2, h * 0.42, 95],
      [w * 0.86, h * 0.45, 110],
      [w * 0.94, h * 0.5, 90],
    ]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Walkway floor
    ctx.fillStyle = palette.floor;
    ctx.fillRect(0, h * 0.62, w, h * 0.38);
    // Bench
    ctx.fillStyle = palette.wood;
    drawRoundedRect(ctx, w * 0.62, h * 0.56, 220, 22, 6);
    ctx.fill();
    ctx.fillRect(w * 0.65, h * 0.58, 18, 65);
    ctx.fillRect(w * 0.78, h * 0.58, 18, 65);
  } else {
    // Floor
    const floorY = h * 0.68;
    ctx.fillStyle = palette.floor;
    ctx.fillRect(0, floorY, w, h - floorY);

    // Subtle wooden floorboards
    ctx.save();
    ctx.strokeStyle = 'rgba(92, 62, 34, 0.16)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 9; i++) {
      const xTop = (w / 8) * i;
      const xBot = xTop + (xTop - w / 2) * 0.55;
      ctx.beginPath();
      ctx.moveTo(xTop, floorY);
      ctx.lineTo(xBot, h);
      ctx.stroke();
    }
    ctx.restore();

    // Wainscoting / baseboard
    ctx.fillStyle = palette.wood;
    ctx.globalAlpha = 0.24;
    ctx.fillRect(0, floorY - 70, w, 70);
    ctx.globalAlpha = 1;
    ctx.fillStyle = palette.wood;
    ctx.fillRect(0, floorY - 8, w, 8);

    // Sunlit Window on left
    ctx.save();
    const winX = 72;
    const winY = 70;
    const winW = 240;
    const winH = 310;
    ctx.fillStyle = palette.sky;
    drawRoundedRect(ctx, winX, winY, winW, winH, 8);
    ctx.fill();
    ctx.strokeStyle = palette.wood;
    ctx.lineWidth = 12;
    ctx.stroke();
    // Window crossbars
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(winX + winW / 2, winY);
    ctx.lineTo(winX + winW / 2, winY + winH);
    ctx.moveTo(winX, winY + winH * 0.5);
    ctx.lineTo(winX + winW, winY + winH * 0.5);
    ctx.stroke();

    // Sunlight beam across floor
    const beamGrad = ctx.createLinearGradient(winX, winY, winX + 520, h);
    beamGrad.addColorStop(0, 'rgba(255, 249, 224, 0.34)');
    beamGrad.addColorStop(1, 'rgba(255, 249, 224, 0.0)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(winX + winW, winY);
    ctx.lineTo(winX + winW + 390, h);
    ctx.lineTo(winX + 80, h);
    ctx.lineTo(winX, winY + winH);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    if (location === 'hallway') {
      // Wooden interview doors along hallway
      for (const doorX of [w * 0.62, w * 0.8]) {
        ctx.fillStyle = palette.wood;
        drawRoundedRect(ctx, doorX, 110, 155, floorY - 110, 6);
        ctx.fill();
        ctx.strokeStyle = outlineColor;
        ctx.lineWidth = strokeW;
        ctx.stroke();
        // Door frosted glass window
        ctx.fillStyle = 'rgba(255, 252, 242, 0.72)';
        drawRoundedRect(ctx, doorX + 30, 145, 95, 120, 4);
        ctx.fill();
        // Brass handle
        ctx.fillStyle = '#D9B36C';
        ctx.beginPath();
        ctx.arc(doorX + 24, 305, 8, 0, Math.PI * 2);
        ctx.fill();
      }
      // Hallway notice board
      ctx.fillStyle = '#C9A87C';
      drawRoundedRect(ctx, 370, 130, 210, 140, 6);
      ctx.fill();
      ctx.strokeStyle = palette.wood;
      ctx.lineWidth = 8;
      ctx.stroke();
      // Papers pinned
      ctx.fillStyle = '#FFFDF8';
      ctx.fillRect(395, 155, 65, 85);
      ctx.fillStyle = '#E8EFEA';
      ctx.fillRect(480, 165, 72, 70);
    } else if (location === 'interview_room') {
      // Clean whiteboard / framed art on wall
      ctx.fillStyle = '#FFFDF9';
      drawRoundedRect(ctx, w * 0.36, 95, 330, 170, 8);
      ctx.fill();
      ctx.strokeStyle = palette.wood;
      ctx.lineWidth = 6;
      ctx.stroke();
      // Potted plant
      ctx.fillStyle = '#B87A56';
      ctx.fillRect(w * 0.85, floorY - 78, 56, 78);
      ctx.fillStyle = palette.accent;
      for (const ang of [-0.5, -0.15, 0.2, 0.55]) {
        ctx.save();
        ctx.translate(w * 0.85 + 28, floorY - 78);
        ctx.rotate(ang + Math.sin(t * 1.5) * 0.03);
        ctx.beginPath();
        ctx.ellipse(0, -45, 14, 42, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    } else if (location === 'cafe') {
      // Warm pendant lamps
      for (const lx of [w * 0.42, w * 0.68]) {
        ctx.strokeStyle = '#3B332D';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(lx, 0);
        ctx.lineTo(lx, 120);
        ctx.stroke();
        ctx.fillStyle = '#D99B66';
        ctx.beginPath();
        ctx.arc(lx, 135, 34, Math.PI, 0);
        ctx.fill();
      }
    } else if (location === 'library') {
      // Bookshelves
      ctx.fillStyle = palette.wood;
      drawRoundedRect(ctx, w * 0.58, 85, 390, floorY - 85, 6);
      ctx.fill();
      const bookColors = [palette.accent, palette.jacket, '#C58B65', '#E2CFAF'];
      for (let row = 0; row < 3; row++) {
        const sy = 120 + row * 115;
        ctx.fillStyle = '#5B3E25';
        ctx.fillRect(w * 0.6, sy + 75, 350, 10);
        for (let b = 0; b < 11; b++) {
          ctx.fillStyle = bookColors[(b + row) % bookColors.length];
          ctx.fillRect(w * 0.61 + b * 30, sy + 12 + ((b * 7) % 14), 22, 63 - ((b * 7) % 14));
        }
      }
    }
  }

  // Live-action bokeh lights
  if (style === 'live-action') {
    ctx.save();
    for (let i = 0; i < 8; i++) {
      const bx = ((i * 193 + Math.sin(t * 0.6 + i) * 18) % (w - 100)) + 50;
      const by = ((i * 97 + 60) % (h * 0.55));
      ctx.fillStyle = 'rgba(255, 246, 218, 0.22)';
      ctx.beginPath();
      ctx.arc(bx, by, 26 + (i % 3) * 14, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawPerson(
  ctx: CanvasRenderingContext2D,
  opts: {
    x: number;
    y: number;
    scale: number;
    tiltRad?: number;
    fallAmount?: number;
    mood: VisualMood;
    action: VisualAction;
    progress: number;
    isSpeaking: boolean;
    t: number;
    palette: PalettePreset;
    style: FilmStyleId;
    isInterviewer?: boolean;
  },
) {
  const {
    x,
    y,
    scale,
    tiltRad = 0,
    fallAmount = 0,
    mood,
    action,
    progress,
    isSpeaking,
    t,
    palette,
    style,
    isInterviewer = false,
  } = opts;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  const outlineColor =
    style === 'watercolor'
      ? '#4A3F38'
      : style === 'clay'
        ? 'rgba(40,32,28,0.18)'
        : style === 'live-action'
          ? 'rgba(25,28,32,0.25)'
          : '#232830';
  const lineWidth = style === '2d-animation' ? 3.5 : style === 'watercolor' ? 2.2 : 1.5;

  const jacketColor = isInterviewer ? '#465261' : palette.jacket;
  const shirtColor = isInterviewer ? '#ECEAE4' : palette.sweater;
  const trouserColor = isInterviewer ? '#2A3038' : palette.trousers;
  const hairColor = isInterviewer ? '#353136' : palette.hair;

  // Breathing bob (diminished when fallen)
  const breathY =
    (action === 'nervous_breathing'
      ? Math.sin(t * 2.4) * 5
      : Math.sin(t * 2.0) * 2) *
    (1 - fallAmount * 0.7);

  // Ground shadow
  ctx.save();
  ctx.fillStyle = 'rgba(30, 35, 42, 0.18)';
  ctx.beginPath();
  ctx.ellipse(
    -fallAmount * 14,
    155 - fallAmount * 42,
    68 + fallAmount * 52,
    15 + fallAmount * 4,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();
  ctx.restore();

  // Legs / trousers (bend cleanly backward onto floor when fallen)
  ctx.save();
  ctx.fillStyle = trouserColor;
  ctx.strokeStyle = outlineColor;
  ctx.lineWidth = lineWidth;
  if (fallAmount > 0.05) {
    // Upper thighs going down to knees on the floor
    ctx.save();
    ctx.translate(-12 * fallAmount, 46);
    ctx.rotate(fallAmount * 0.45);
    drawRoundedRect(ctx, -32, 0, 26, 56, 10);
    ctx.fill();
    ctx.stroke();
    drawRoundedRect(ctx, 4, 0, 26, 56, 10);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Lower shins trailing behind along the floor
    ctx.save();
    ctx.translate(-34 * fallAmount, 96 - fallAmount * 6);
    ctx.rotate(fallAmount * 1.42);
    drawRoundedRect(ctx, -26, 0, 24, 58, 9);
    ctx.fill();
    ctx.stroke();
    drawRoundedRect(ctx, 2, 0, 24, 58, 9);
    ctx.fill();
    ctx.stroke();
    // Shoes resting behind
    ctx.fillStyle = '#4A3931';
    drawRoundedRect(ctx, -30, 50, 30, 15, 7);
    ctx.fill();
    drawRoundedRect(ctx, 0, 50, 30, 15, 7);
    ctx.fill();
    ctx.restore();
  } else {
    drawRoundedRect(ctx, -34, 48, 28, 102, 10);
    ctx.fill();
    ctx.stroke();
    drawRoundedRect(ctx, 6, 48, 28, 102, 10);
    ctx.fill();
    ctx.stroke();

    // Shoes
    ctx.fillStyle = '#4A3931';
    drawRoundedRect(ctx, -38, 140, 34, 16, 8);
    ctx.fill();
    drawRoundedRect(ctx, 4, 140, 34, 16, 8);
    ctx.fill();
  }
  ctx.restore();

  // Torso + Head group rotates forward from the hips when tripping/falling
  ctx.save();
  ctx.translate(0, 44);
  ctx.rotate(tiltRad);
  ctx.translate(0, -44 + breathY);

  // Inner sweater
  ctx.fillStyle = shirtColor;
  drawRoundedRect(ctx, -40, -58, 80, 114, 22);
  ctx.fill();
  ctx.stroke();

  // Jacket sides (open front showing consistent sweater + jacket combo)
  ctx.fillStyle = jacketColor;
  drawRoundedRect(ctx, -48, -58, 34, 116, 14);
  ctx.fill();
  ctx.stroke();
  drawRoundedRect(ctx, 14, -58, 34, 116, 14);
  ctx.fill();
  ctx.stroke();

  // Clay highlight sheen
  if (style === 'clay') {
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath();
    ctx.ellipse(-28, -22, 9, 32, 0.1, 0, Math.PI * 2);
    ctx.fill();
  }

  // Arms based on action (reach out to brace on the floor when falling)
  const leftArmAngle =
    fallAmount > 0.2
      ? -0.25 - fallAmount * 0.35
      : action === 'nervous_breathing'
        ? -0.45 + Math.sin(t * 2.4) * 0.05
        : action === 'reading_phone_smiling'
          ? -0.65
          : action === 'stumbling_then_standing' && progress > 0.58
            ? -0.5 + Math.sin(t * 4) * 0.12
            : 0.12;
  const rightArmAngle =
    fallAmount > 0.2
      ? -0.35 - fallAmount * 0.45
      : action === 'nervous_breathing'
        ? 0.45 - Math.sin(t * 2.4) * 0.05
        : action === 'reading_phone_smiling'
          ? 0.65
          : -0.12;

  // Left Arm
  ctx.save();
  ctx.translate(-44, -44);
  ctx.rotate(leftArmAngle);
  ctx.fillStyle = jacketColor;
  drawRoundedRect(ctx, -12, 0, 24, 78, 12);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = palette.skin;
  ctx.beginPath();
  ctx.arc(0, 82, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Right Arm
  ctx.save();
  ctx.translate(44, -44);
  ctx.rotate(rightArmAngle);
  ctx.fillStyle = jacketColor;
  drawRoundedRect(ctx, -12, 0, 24, 78, 12);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = palette.skin;
  ctx.beginPath();
  ctx.arc(0, 82, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Phone prop when reading acceptance message
  if (action === 'reading_phone_smiling' && !isInterviewer) {
    ctx.save();
    ctx.translate(0, -14);
    ctx.fillStyle = '#2B313B';
    drawRoundedRect(ctx, -20, -28, 40, 62, 7);
    ctx.fill();
    ctx.fillStyle = '#E8F7EE';
    drawRoundedRect(ctx, -16, -23, 32, 52, 4);
    ctx.fill();
    // Green checkmark glow
    ctx.fillStyle = '#2F855A';
    ctx.beginPath();
    ctx.arc(0, 2, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-4, 2);
    ctx.lineTo(-1, 6);
    ctx.lineTo(5, -2);
    ctx.stroke();
    ctx.restore();
  }

  // Neck
  ctx.fillStyle = palette.skin;
  ctx.fillRect(-13, -76, 26, 22);

  // Head (lifts forward to face viewer in shock when fallen)
  ctx.save();
  const headTilt =
    fallAmount > 0.1
      ? -tiltRad * 0.55
      : mood === 'nervous'
        ? Math.sin(t * 1.8) * 0.04
        : mood === 'joyful'
          ? Math.sin(t * 3.5) * 0.05
          : 0;
  ctx.translate(0, -112);
  ctx.rotate(headTilt);

  // Hair back
  ctx.fillStyle = hairColor;
  ctx.beginPath();
  if (!isInterviewer) {
    // Soft ponytail / shoulder-length hair
    ctx.ellipse(0, 8, 52, 54, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(38, 28, 16, 30, -0.25, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.ellipse(0, -6, 48, 46, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Face
  ctx.fillStyle = palette.skin;
  ctx.beginPath();
  ctx.ellipse(0, 0, 44, 46, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = outlineColor;
  ctx.lineWidth = lineWidth;
  ctx.stroke();

  // Soft blush
  ctx.fillStyle = mood === 'shocked' ? 'rgba(225, 110, 100, 0.36)' : 'rgba(232, 138, 128, 0.25)';
  ctx.beginPath();
  ctx.ellipse(-22, 10, 9, 5, 0, 0, Math.PI * 2);
  ctx.ellipse(22, 10, 9, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Bangs / hair top
  ctx.fillStyle = hairColor;
  ctx.beginPath();
  ctx.arc(0, -10, 45, Math.PI * 1.02, Math.PI * 1.98);
  ctx.quadraticCurveTo(22, -16, 0, -18);
  ctx.quadraticCurveTo(-22, -14, -44, -8);
  ctx.fill();

  // Eyes
  const blink = Math.sin(t * 1.9) > 0.97;
  ctx.fillStyle = '#1E2229';
  if (blink) {
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#1E2229';
    ctx.beginPath();
    ctx.moveTo(-22, -2);
    ctx.lineTo(-10, -2);
    ctx.moveTo(10, -2);
    ctx.lineTo(22, -2);
    ctx.stroke();
  } else if (mood === 'joyful') {
    // Happy curved eyes
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#1E2229';
    ctx.beginPath();
    ctx.arc(-16, 2, 7, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(16, 2, 7, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
  } else {
    const eyeR = mood === 'shocked' ? 6.5 : 5;
    ctx.beginPath();
    ctx.arc(-16, -2, eyeR, 0, Math.PI * 2);
    ctx.arc(16, -2, eyeR, 0, Math.PI * 2);
    ctx.fill();
    // Eye sparkle
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(-14, -4, 2, 0, Math.PI * 2);
    ctx.arc(18, -4, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Eyebrows
  ctx.strokeStyle = hairColor;
  ctx.lineWidth = 3;
  ctx.beginPath();
  if (mood === 'nervous' || mood === 'shocked') {
    ctx.moveTo(-24, -14);
    ctx.lineTo(-10, -18);
    ctx.moveTo(10, -18);
    ctx.lineTo(24, -14);
  } else if (mood === 'determined') {
    ctx.moveTo(-24, -17);
    ctx.lineTo(-10, -13);
    ctx.moveTo(10, -13);
    ctx.lineTo(24, -17);
  } else {
    ctx.moveTo(-23, -15);
    ctx.lineTo(-10, -16);
    ctx.moveTo(10, -16);
    ctx.lineTo(23, -15);
  }
  ctx.stroke();

  // Mouth (animated when speaking)
  const mouthOpen = isSpeaking ? 3.5 + Math.abs(Math.sin(t * 14)) * 5 : 0;
  ctx.strokeStyle = '#6B3B35';
  ctx.fillStyle = '#9C4E46';
  ctx.lineWidth = 3;
  ctx.beginPath();
  if (mood === 'shocked') {
    ctx.ellipse(0, 20, 7, 8 + mouthOpen * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (mood === 'joyful') {
    ctx.arc(0, 14, 13, 0.15, Math.PI - 0.15);
    ctx.stroke();
    if (isSpeaking) {
      ctx.beginPath();
      ctx.ellipse(0, 20, 8, mouthOpen * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (isSpeaking) {
    ctx.ellipse(0, 19, 8, Math.max(3, mouthOpen), 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (mood === 'nervous') {
    ctx.moveTo(-9, 20);
    ctx.quadraticCurveTo(0, 17, 9, 20);
    ctx.stroke();
  } else {
    ctx.arc(0, 15, 9, 0.2, Math.PI - 0.2);
    ctx.stroke();
  }

  ctx.restore(); // end head
  ctx.restore(); // end torso
  ctx.restore(); // end person
}

export function renderFilmFrame({
  ctx,
  width,
  height,
  timeSec,
  beats,
  scene,
  palette,
  beatAudioDurations,
  creditName = 'Minseo Seo',
}: RenderFrameOptions) {
  const clampedTime = clamp(timeSec, 0, 30);
  const activeBeat =
    beats.find((b) => clampedTime >= b.startSec && clampedTime < b.endSec) ||
    beats[beats.length - 1];

  const beatElapsed = clamp(clampedTime - activeBeat.startSec, 0, activeBeat.durationSec);
  const progress = clamp(beatElapsed / activeBeat.durationSec, 0, 1);

  // Clay style uses authentic 12fps stepped stop-motion cadence
  const animTime =
    scene.style === 'clay' ? Math.floor(clampedTime * 12) / 12 : clampedTime;

  ctx.save();
  ctx.clearRect(0, 0, width, height);

  // Subtle camera motion transform
  const cam = activeBeat.visualCue.cameraMotion;
  let zoom = 1;
  let panX = 0;
  let panY = 0;
  if (cam === 'zoom_in') {
    zoom = 1 + easeInOut(progress) * 0.06;
  } else if (cam === 'pan_left') {
    panX = (0.5 - easeInOut(progress)) * 28;
  } else if (cam === 'pan_right') {
    panX = (easeInOut(progress) - 0.5) * 28;
  } else if (cam === 'tilt_up') {
    panY = (0.5 - easeInOut(progress)) * 18;
  }

  ctx.save();
  ctx.translate(width / 2 + panX, height / 2 + panY);
  ctx.scale(zoom, zoom);
  ctx.translate(-width / 2, -height / 2);

  // 1. Background & location
  drawEnvironment(
    ctx,
    width,
    height,
    activeBeat.visualCue.locationType,
    palette,
    scene.style,
    animTime,
  );

  // Interview desk if in interview_room & second character
  if (
    activeBeat.visualCue.locationType === 'interview_room' &&
    activeBeat.visualCue.hasSecondCharacter
  ) {
    ctx.fillStyle = palette.wood;
    drawRoundedRect(ctx, width * 0.56, height * 0.58, 360, 26, 8);
    ctx.fill();
    ctx.fillRect(width * 0.59, height * 0.61, 18, 120);
    ctx.fillRect(width * 0.81, height * 0.61, 18, 120);
  }

  // Subtitle + speaking state
  const voiceStartOffset = getBeatVoiceStartOffset(activeBeat.id);
  const { lines: subtitleLines, isSpeaking } = getSubtitleChunkForBeat(
    activeBeat.subtitles,
    beatElapsed,
    activeBeat.durationSec,
    beatAudioDurations?.[activeBeat.id],
    voiceStartOffset,
  );

  // 2. Second Character (Interviewer) when present
  if (activeBeat.visualCue.hasSecondCharacter) {
    drawPerson(ctx, {
      x: width * 0.72,
      y: height * 0.53,
      scale: 1.05,
      mood: activeBeat.visualCue.mood === 'shocked' ? 'shocked' : 'calm',
      action: 'talking',
      progress,
      isSpeaking: false,
      t: animTime + 1.2,
      palette,
      style: scene.style,
      isInterviewer: true,
    });
  }

  // 3. Protagonist position & dynamic pose
  const action = activeBeat.visualCue.action;
  let charX = activeBeat.visualCue.hasSecondCharacter ? width * 0.36 : width * 0.5;
  let charY = height * 0.54;
  let tiltRad = 0;
  let fallAmount = 0;

  const drawImpactPuffAndPapers = (
    cx: number,
    floorYPos: number,
    fallProgress: number,
    impactMoment: number,
  ) => {
    // Slipping motion lines near foot right before landing
    if (fallProgress > 0.05 && fallProgress < impactMoment + 0.12) {
      ctx.save();
      ctx.strokeStyle = 'rgba(180, 90, 50, 0.75)';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      for (const [dx, dy, len] of [
        [-75, -18, 28],
        [-88, -4, 34],
        [-70, 10, 22],
      ]) {
        ctx.beginPath();
        ctx.moveTo(cx + dx, floorYPos + dy);
        ctx.lineTo(cx + dx - len, floorYPos + dy - 6);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Floor impact dust puffs when hitting the floor
    if (fallProgress >= impactMoment && fallProgress < impactMoment + 0.35) {
      const puffT = (fallProgress - impactMoment) / 0.35;
      ctx.save();
      ctx.globalAlpha = (1 - puffT) * 0.72;
      ctx.fillStyle = '#EFE9DD';
      for (const dir of [-1, 1]) {
        const px = cx + dir * (46 + puffT * 58);
        const py = floorYPos - puffT * 18;
        ctx.beginPath();
        ctx.arc(px, py, 16 + puffT * 14, 0, Math.PI * 2);
        ctx.arc(px + dir * 18, py + 6, 11 + puffT * 10, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Flying & scattered sheets of paper hitting the floor
    ctx.save();
    for (let i = 0; i < 5; i++) {
      const scatterT = easeInOut(clamp((fallProgress - 0.1) / 0.4, 0, 1));
      const baseAngle = -0.35 + i * 0.28;
      const px = cx - 95 + i * 54 + scatterT * ((i - 2) * 32);
      const arcLift = Math.sin(scatterT * Math.PI) * -90;
      const py =
        height * 0.44 +
        scatterT * (height * 0.27 + (i % 2) * 14) +
        arcLift;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(baseAngle + scatterT * (i % 2 === 0 ? 0.5 : -0.45));
      ctx.fillStyle = '#FFFDF8';
      ctx.fillRect(-18, -24, 36, 48);
      ctx.strokeStyle = 'rgba(40,45,55,0.22)';
      ctx.lineWidth = 1.8;
      ctx.strokeRect(-18, -24, 36, 48);
      // Printed text lines on paper
      ctx.strokeStyle = 'rgba(100,115,130,0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-10, -10);
      ctx.lineTo(10, -10);
      ctx.moveTo(-10, 0);
      ctx.lineTo(8, 0);
      ctx.moveTo(-10, 10);
      ctx.lineTo(10, 10);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  };

  if (action === 'tripping') {
    if (progress < 0.14) {
      // Walking in right before tripping
      const walkT = progress / 0.14;
      charX = (activeBeat.visualCue.hasSecondCharacter ? width * 0.28 : width * 0.4) + walkT * 42;
      charY = height * 0.54 - Math.abs(Math.sin(walkT * Math.PI * 2)) * 6;
      fallAmount = 0;
      tiltRad = 0.05;
    } else {
      // Tripping forward & landing down on hands & knees on the floor!
      const fallT = easeInOut(clamp((progress - 0.14) / 0.28, 0, 1));
      fallAmount = fallT;
      charX =
        (activeBeat.visualCue.hasSecondCharacter ? width * 0.32 : width * 0.45) +
        fallT * 52;
      charY = height * 0.54 + fallT * 92;
      tiltRad = fallT * 0.92;
      drawImpactPuffAndPapers(charX, height * 0.72, progress, 0.36);
    }
  } else if (action === 'stumbling_then_standing') {
    if (progress < 0.32) {
      // Stumbles forward onto the floor while introducing herself
      const fallT = easeInOut(clamp(progress / 0.24, 0, 1));
      fallAmount = fallT * 0.9;
      charX = (activeBeat.visualCue.hasSecondCharacter ? width * 0.34 : width * 0.46) + fallT * 26;
      charY = height * 0.54 + fallT * 78;
      tiltRad = fallT * 0.78;
      drawImpactPuffAndPapers(charX, height * 0.71, progress, 0.22);
    } else if (progress < 0.6) {
      // Stands back up steadily with determination
      const riseT = easeInOut((progress - 0.32) / 0.28);
      fallAmount = (1 - riseT) * 0.9;
      charX = (activeBeat.visualCue.hasSecondCharacter ? width * 0.34 : width * 0.46) + (1 - riseT) * 26;
      charY = height * 0.54 + (1 - riseT) * 78;
      tiltRad = (1 - riseT) * 0.78;
    } else {
      fallAmount = 0;
      charY = height * 0.54;
      tiltRad = 0;
    }
  } else if (action === 'walking') {
    charX = width * 0.35 + easeInOut(progress) * (width * 0.25);
    charY = height * 0.54 + Math.abs(Math.sin(animTime * 6)) * -6;
  } else if (action === 'reading_phone_smiling') {
    // Warm sunlit celebration rays when smiling
    if (progress > 0.35) {
      ctx.save();
      ctx.globalAlpha = clamp((progress - 0.35) * 0.9, 0, 0.35);
      const glow = ctx.createRadialGradient(charX, charY - 60, 20, charX, charY - 60, 260);
      glow.addColorStop(0, '#FFF5C8');
      glow.addColorStop(1, 'transparent');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }
  }

  const effectiveMood: VisualMood =
    action === 'stumbling_then_standing' && progress < 0.35
      ? 'shocked'
      : action === 'stumbling_then_standing' && progress >= 0.35 && progress < 0.65
        ? 'determined'
        : action === 'reading_phone_smiling' && progress < 0.3
          ? 'shocked'
          : activeBeat.visualCue.mood;

  drawPerson(ctx, {
    x: charX,
    y: charY,
    scale: 1.12,
    tiltRad,
    fallAmount,
    mood: effectiveMood,
    action,
    progress,
    isSpeaking,
    t: animTime,
    palette,
    style: scene.style,
    isInterviewer: false,
  });

  // Nervous sweat drop / calming breath ring in Problem beat
  if (action === 'nervous_breathing') {
    ctx.save();
    const pulse = (Math.sin(animTime * 2.4) + 1) / 2;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(charX, charY - 30, 58 + pulse * 18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore(); // end camera transform

  // 4. Style paper / film finish overlay
  if (scene.style === 'watercolor') {
    ctx.save();
    const vig = ctx.createRadialGradient(
      width / 2,
      height / 2,
      width * 0.34,
      width / 2,
      height / 2,
      width * 0.72,
    );
    vig.addColorStop(0, 'rgba(252, 248, 240, 0)');
    vig.addColorStop(1, 'rgba(248, 243, 232, 0.55)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  } else if (scene.style === 'live-action') {
    ctx.save();
    const vig = ctx.createRadialGradient(
      width / 2,
      height / 2,
      width * 0.36,
      width / 2,
      height / 2,
      width * 0.72,
    );
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, 'rgba(18, 22, 26, 0.28)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // 5. Burned-in English Subtitles (White bold text, bottom of screen, max two lines)
  if (subtitleLines.length > 0) {
    ctx.save();
    // Bottom scrim for 4.5:1+ contrast across all scene brightness
    const scrimGrad = ctx.createLinearGradient(0, height - 190, 0, height);
    scrimGrad.addColorStop(0, 'rgba(12, 16, 22, 0)');
    scrimGrad.addColorStop(0.55, 'rgba(12, 16, 22, 0.52)');
    scrimGrad.addColorStop(1, 'rgba(12, 16, 22, 0.78)');
    ctx.fillStyle = scrimGrad;
    ctx.fillRect(0, height - 190, width, 190);

    ctx.font = '700 34px "Plus Jakarta Sans", -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;

    const lineHeight = 44;
    const baseBottomY = height - 46;
    const visibleLines = subtitleLines.slice(0, 2);

    visibleLines.forEach((line, idx) => {
      const yPos =
        visibleLines.length === 1
          ? baseBottomY - 14
          : baseBottomY - (1 - idx) * lineHeight;

      ctx.strokeStyle = 'rgba(12, 15, 20, 0.92)';
      ctx.lineWidth = 7;
      ctx.strokeText(line, width / 2, yPos, width - 120);

      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(line, width / 2, yPos, width - 120);
    });
    ctx.restore();
  }

  // 6. Opening Adversity Title Cover Image (0.0s to 1.8s with smooth fade-out)
  if (clampedTime < 1.8) {
    if (!cachedCoverImg) {
      void loadCoverImage();
    }
    const coverAlpha = clampedTime <= 1.15 ? 1 : 1 - easeInOut((clampedTime - 1.15) / 0.65);
    if (coverAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = coverAlpha;
      if (cachedCoverImg && cachedCoverImg.complete && cachedCoverImg.naturalWidth > 0) {
        const imgW = cachedCoverImg.naturalWidth;
        const imgH = cachedCoverImg.naturalHeight;
        const zoomFactor = 1 + clamp(clampedTime / 1.8, 0, 1) * 0.035;
        const baseScale = Math.max(width / imgW, height / imgH) * zoomFactor;
        const drawW = imgW * baseScale;
        const drawH = imgH * baseScale;
        const drawX = (width - drawW) / 2;
        const drawY = (height - drawH) / 2;
        ctx.drawImage(cachedCoverImg, drawX, drawY, drawW, drawH);
      } else {
        ctx.fillStyle = palette.wallTop;
        ctx.fillRect(0, 0, width, height);
        ctx.fillStyle = '#1F2933';
        ctx.font = '800 72px "Lora", Georgia, serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('ADVERSITY', width / 2, height * 0.46);
      }
      ctx.restore();
    }
  }

  // 7. Subtle opening/closing credit watermark on final 1.2s if silence
  if (clampedTime >= 28.8 && subtitleLines.length === 0) {
    ctx.save();
    ctx.fillStyle = 'rgba(15, 20, 26, 0.65)';
    ctx.fillRect(0, height - 86, width, 86);
    ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(
      `Made with Google AI Studio · Script by ${creditName}`,
      width / 2,
      height - 42,
    );
    ctx.restore();
  }

  ctx.restore();
}
