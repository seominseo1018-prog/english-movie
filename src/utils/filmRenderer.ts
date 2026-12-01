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

// Cached offscreen procedural texture canvases for fast 30fps playback & compilation
let cachedWatercolorTex: HTMLCanvasElement | null = null;
let cachedClayTex: HTMLCanvasElement | null = null;
let cachedFilmGrainTex: HTMLCanvasElement | null = null;

function createSeededRandom(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function getWatercolorPaperCanvas(): HTMLCanvasElement | null {
  if (cachedWatercolorTex) return cachedWatercolorTex;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  if (!g) return null;

  const rand = createSeededRandom(104729);
  g.clearRect(0, 0, 256, 256);

  // Subtle cold-press cotton paper fibers & blotches
  for (let i = 0; i < 1400; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 0.6 + rand() * 1.8;
    const warm = rand() > 0.5;
    g.fillStyle = warm
      ? `rgba(145, 120, 92, ${0.03 + rand() * 0.05})`
      : `rgba(255, 252, 245, ${0.08 + rand() * 0.1})`;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  for (let i = 0; i < 45; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const rad = 18 + rand() * 34;
    const grad = g.createRadialGradient(x, y, 2, x, y, rad);
    grad.addColorStop(0, 'rgba(130, 108, 82, 0.05)');
    grad.addColorStop(1, 'rgba(130, 108, 82, 0)');
    g.fillStyle = grad;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  cachedWatercolorTex = c;
  return c;
}

function getClayTextureCanvas(): HTMLCanvasElement | null {
  if (cachedClayTex) return cachedClayTex;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  if (!g) return null;

  const rand = createSeededRandom(82917);
  // Subtle matte clay thumbprint ridges & speckles
  for (let i = 0; i < 900; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    g.fillStyle =
      rand() > 0.5
        ? `rgba(90, 68, 52, ${0.025 + rand() * 0.035})`
        : `rgba(255, 248, 236, ${0.03 + rand() * 0.04})`;
    g.fillRect(x, y, 1.5, 1.5);
  }
  g.strokeStyle = 'rgba(110, 86, 66, 0.04)';
  g.lineWidth = 1.2;
  for (let i = 0; i < 24; i++) {
    const cx = rand() * 256;
    const cy = rand() * 256;
    const r = 10 + rand() * 22;
    g.beginPath();
    g.arc(cx, cy, r, rand() * Math.PI, rand() * Math.PI + 1.4);
    g.stroke();
  }
  cachedClayTex = c;
  return c;
}

function getFilmGrainCanvas(): HTMLCanvasElement | null {
  if (cachedFilmGrainTex) return cachedFilmGrainTex;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  if (!g) return null;

  const rand = createSeededRandom(31991);
  for (let i = 0; i < 2200; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const lum = rand() > 0.5 ? 255 : 12;
    g.fillStyle = `rgba(${lum}, ${lum}, ${lum}, ${0.03 + rand() * 0.05})`;
    g.fillRect(x, y, 1.5, 1.5);
  }
  cachedFilmGrainTex = c;
  return c;
}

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

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return { r: 120, g: 120, b: 120 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function shadeHex(hex: string, amount: number): string {
  const { r, g, b } = hexToRgb(hex);
  const adjust = (v: number) =>
    clamp(Math.round(amount >= 0 ? v + (255 - v) * amount : v * (1 + amount)), 0, 255);
  return `rgb(${adjust(r)}, ${adjust(g)}, ${adjust(b)})`;
}

function rgbaHex(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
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

/**
 * Helper to create a style-appropriate fill for surfaces/garments.
 * - clay: 3D sculpted highlight-to-shadow gradient
 * - watercolor: soft translucent wash gradient
 * - live-action: directional cinematic lighting gradient
 * - 2d-animation: crisp cel fill
 */
function makeStyledFill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  baseHex: string,
  style: FilmStyleId,
): string | CanvasGradient {
  if (style === 'clay') {
    const grad = ctx.createLinearGradient(x, y, x + w, y + h);
    grad.addColorStop(0, shadeHex(baseHex, 0.24));
    grad.addColorStop(0.55, baseHex);
    grad.addColorStop(1, shadeHex(baseHex, -0.28));
    return grad;
  }
  if (style === 'watercolor') {
    const grad = ctx.createLinearGradient(x, y, x + w * 0.7, y + h);
    grad.addColorStop(0, rgbaHex(shadeHex(baseHex, 0.28), 0.78));
    grad.addColorStop(0.65, rgbaHex(baseHex, 0.86));
    grad.addColorStop(1, rgbaHex(shadeHex(baseHex, -0.18), 0.92));
    return grad;
  }
  if (style === 'live-action') {
    const grad = ctx.createLinearGradient(x, y, x + w, y + h * 0.8);
    grad.addColorStop(0, shadeHex(baseHex, 0.08));
    grad.addColorStop(0.5, shadeHex(baseHex, -0.14));
    grad.addColorStop(1, shadeHex(baseHex, -0.38));
    return grad;
  }
  return baseHex;
}

function strokeStyledShape(
  ctx: CanvasRenderingContext2D,
  style: FilmStyleId,
  outlineColor: string,
  lineWidth: number,
) {
  if (style === 'clay') {
    // Soft sculpted crease without cartoon ink line
    ctx.strokeStyle = 'rgba(42, 30, 22, 0.14)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    return;
  }
  if (style === 'live-action') {
    // Photographic edge separation — very subtle shadow only
    ctx.strokeStyle = 'rgba(12, 16, 22, 0.18)';
    ctx.lineWidth = 1;
    ctx.stroke();
    return;
  }
  ctx.strokeStyle = outlineColor;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
}

function resolveEffectiveLocation(
  beatLocation: VisualLocation,
  scenePlace: string,
): VisualLocation {
  const lower = scenePlace.toLowerCase();
  if (lower.includes('courtyard') || lower.includes('bench') || lower.includes('park')) {
    return 'campus_courtyard';
  }
  if (lower.includes('cafe') || lower.includes('coffee')) {
    return 'cafe';
  }
  if (lower.includes('library') || lower.includes('reading room')) {
    return 'library';
  }
  return beatLocation;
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
  // Base wall gradient tuned distinctly per style
  if (style === 'watercolor') {
    ctx.fillStyle = '#FAF6EC';
    ctx.fillRect(0, 0, w, h);
    const washGrad = ctx.createLinearGradient(0, 0, w * 0.4, h * 0.74);
    washGrad.addColorStop(0, rgbaHex(palette.wallTop, 0.65));
    washGrad.addColorStop(1, rgbaHex(palette.wallBottom, 0.75));
    ctx.fillStyle = washGrad;
    ctx.fillRect(0, 0, w, h);

    // Rich wet-on-wet watercolor blooms
    ctx.save();
    for (const [bx, by, br, col, a] of [
      [w * 0.22, h * 0.26, 360, palette.sky, 0.34],
      [w * 0.76, h * 0.32, 350, palette.wallBottom, 0.32],
      [w * 0.52, h * 0.16, 260, palette.accent, 0.12],
      [w * 0.36, h * 0.62, 300, palette.floor, 0.25],
    ] as [number, number, number, string, number][]) {
      ctx.globalAlpha = a;
      const bloom = ctx.createRadialGradient(bx, by, 12, bx, by, br);
      bloom.addColorStop(0, col);
      bloom.addColorStop(0.65, col);
      bloom.addColorStop(1, 'transparent');
      ctx.fillStyle = bloom;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.restore();
  } else if (style === 'clay') {
    // Warm miniature studio backdrop with soft plaster shading
    const clayWall = ctx.createRadialGradient(w * 0.35, h * 0.25, 80, w * 0.5, h * 0.45, w * 0.75);
    clayWall.addColorStop(0, shadeHex(palette.wallTop, 0.18));
    clayWall.addColorStop(0.6, palette.wallBottom);
    clayWall.addColorStop(1, shadeHex(palette.wallBottom, -0.26));
    ctx.fillStyle = clayWall;
    ctx.fillRect(0, 0, w, h);
  } else if (style === 'live-action') {
    // Moody 35mm cinematic lighting with deeper shadows
    const cineWall = ctx.createLinearGradient(0, 0, w, h * 0.75);
    cineWall.addColorStop(0, shadeHex(palette.wallTop, -0.22));
    cineWall.addColorStop(0.55, shadeHex(palette.wallBottom, -0.34));
    cineWall.addColorStop(1, shadeHex(palette.wallBottom, -0.52));
    ctx.fillStyle = cineWall;
    ctx.fillRect(0, 0, w, h);
  } else {
    // Crisp 2D Animation cel wall
    const wallGrad = ctx.createLinearGradient(0, 0, 0, h * 0.72);
    wallGrad.addColorStop(0, palette.wallTop);
    wallGrad.addColorStop(1, palette.wallBottom);
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, 0, w, h);
  }

  const outlineColor =
    style === 'watercolor'
      ? 'rgba(78, 60, 48, 0.72)'
      : style === 'clay'
        ? 'rgba(55, 42, 34, 0.16)'
        : style === 'live-action'
          ? 'rgba(18, 22, 28, 0.2)'
          : '#222831';
  const strokeW = style === '2d-animation' ? 3.5 : style === 'watercolor' ? 1.8 : 1.2;

  if (location === 'campus_courtyard') {
    ctx.fillStyle =
      style === 'live-action'
        ? shadeHex(palette.sky, -0.22)
        : style === 'watercolor'
          ? rgbaHex(palette.sky, 0.72)
          : palette.sky;
    ctx.fillRect(0, 0, w, h * 0.62);

    ctx.save();
    ctx.fillStyle =
      style === 'live-action' ? 'rgba(255, 226, 165, 0.75)' : 'rgba(255, 244, 210, 0.85)';
    ctx.beginPath();
    ctx.arc(w * 0.82, h * 0.18, style === 'clay' ? 62 : 56, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = makeStyledFill(ctx, w * 0.1, h * 0.32, w * 0.45, h * 0.3, palette.wallBottom, style);
    ctx.fillRect(w * 0.1, h * 0.32, w * 0.45, h * 0.3);

    ctx.fillStyle = style === 'live-action' ? shadeHex(palette.accent, -0.28) : palette.accent;
    ctx.globalAlpha = style === 'watercolor' ? 0.55 : 0.85;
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

    ctx.fillStyle = makeStyledFill(ctx, 0, h * 0.62, w, h * 0.38, palette.floor, style);
    ctx.fillRect(0, h * 0.62, w, h * 0.38);

    ctx.fillStyle = makeStyledFill(ctx, w * 0.62, h * 0.56, 220, 22, palette.wood, style);
    drawRoundedRect(ctx, w * 0.62, h * 0.56, 220, 22, style === 'clay' ? 11 : 6);
    ctx.fill();
    ctx.fillRect(w * 0.65, h * 0.58, 18, 65);
    ctx.fillRect(w * 0.78, h * 0.58, 18, 65);
  } else {
    const floorY = h * 0.68;
    ctx.fillStyle = makeStyledFill(ctx, 0, floorY, w, h - floorY, palette.floor, style);
    ctx.fillRect(0, floorY, w, h - floorY);

    // Floorboards (glossy warm depth for live-action, soft seams for clay, ink lines for 2D/watercolor)
    ctx.save();
    ctx.strokeStyle =
      style === 'live-action'
        ? 'rgba(42, 24, 12, 0.34)'
        : style === 'watercolor'
          ? 'rgba(92, 62, 34, 0.2)'
          : 'rgba(92, 62, 34, 0.18)';
    ctx.lineWidth = style === '2d-animation' ? 2.5 : 1.8;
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
    ctx.fillStyle = style === 'live-action' ? shadeHex(palette.wood, -0.35) : palette.wood;
    ctx.globalAlpha = style === 'live-action' ? 0.48 : style === 'watercolor' ? 0.18 : 0.24;
    ctx.fillRect(0, floorY - 78, w, 78);
    ctx.globalAlpha = 1;
    ctx.fillStyle = makeStyledFill(ctx, 0, floorY - 10, w, 10, palette.wood, style);
    ctx.fillRect(0, floorY - 10, w, 10);

    // Sunlit Window on left
    ctx.save();
    const winX = 72;
    const winY = 70;
    const winW = 240;
    const winH = 310;
    ctx.fillStyle =
      style === 'live-action'
        ? '#F6EFE0'
        : style === 'watercolor'
          ? rgbaHex(palette.sky, 0.72)
          : palette.sky;
    drawRoundedRect(ctx, winX, winY, winW, winH, style === 'clay' ? 14 : 8);
    ctx.fill();

    // Window bloom in live-action
    if (style === 'live-action') {
      const winGlow = ctx.createRadialGradient(
        winX + winW * 0.5,
        winY + winH * 0.45,
        20,
        winX + winW * 0.5,
        winY + winH * 0.45,
        260,
      );
      winGlow.addColorStop(0, 'rgba(255, 245, 215, 0.48)');
      winGlow.addColorStop(1, 'rgba(255, 245, 215, 0)');
      ctx.fillStyle = winGlow;
      ctx.fillRect(0, 0, winX + winW + 220, winY + winH + 140);
    }

    ctx.strokeStyle = style === 'live-action' ? shadeHex(palette.wood, -0.3) : palette.wood;
    ctx.lineWidth = style === 'clay' ? 15 : 12;
    ctx.stroke();
    ctx.lineWidth = style === 'clay' ? 8 : 6;
    ctx.beginPath();
    ctx.moveTo(winX + winW / 2, winY);
    ctx.lineTo(winX + winW / 2, winY + winH);
    ctx.moveTo(winX, winY + winH * 0.5);
    ctx.lineTo(winX + winW, winY + winH * 0.5);
    ctx.stroke();

    // Sunlight beam across floor
    const beamGrad = ctx.createLinearGradient(winX, winY, winX + 540, h);
    beamGrad.addColorStop(
      0,
      style === 'live-action'
        ? 'rgba(255, 238, 196, 0.44)'
        : style === '2d-animation'
          ? 'rgba(255, 249, 224, 0.36)'
          : 'rgba(255, 249, 224, 0.24)',
    );
    beamGrad.addColorStop(1, 'rgba(255, 249, 224, 0.0)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(winX + winW, winY);
    ctx.lineTo(winX + winW + 410, h);
    ctx.lineTo(winX + 80, h);
    ctx.lineTo(winX, winY + winH);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    if (location === 'hallway') {
      for (const doorX of [w * 0.62, w * 0.8]) {
        if (style === 'clay') {
          ctx.fillStyle = 'rgba(38, 28, 20, 0.16)';
          drawRoundedRect(ctx, doorX + 6, 114, 155, floorY - 114, 10);
          ctx.fill();
        }
        ctx.fillStyle = makeStyledFill(ctx, doorX, 110, 155, floorY - 110, palette.wood, style);
        drawRoundedRect(ctx, doorX, 110, 155, floorY - 110, style === 'clay' ? 10 : 6);
        ctx.fill();
        strokeStyledShape(ctx, style, outlineColor, strokeW);

        ctx.fillStyle =
          style === 'live-action' ? 'rgba(255, 244, 220, 0.55)' : 'rgba(255, 252, 242, 0.75)';
        drawRoundedRect(ctx, doorX + 30, 145, 95, 120, style === 'clay' ? 8 : 4);
        ctx.fill();

        ctx.fillStyle = '#D9B36C';
        ctx.beginPath();
        ctx.arc(doorX + 24, 305, style === 'clay' ? 9 : 8, 0, Math.PI * 2);
        ctx.fill();
      }
      // Hallway notice board
      ctx.fillStyle = makeStyledFill(ctx, 370, 130, 210, 140, '#C9A87C', style);
      drawRoundedRect(ctx, 370, 130, 210, 140, style === 'clay' ? 10 : 6);
      ctx.fill();
      ctx.strokeStyle = style === 'live-action' ? shadeHex(palette.wood, -0.3) : palette.wood;
      ctx.lineWidth = style === 'clay' ? 10 : 8;
      ctx.stroke();
      ctx.fillStyle = '#FFFDF8';
      ctx.fillRect(395, 155, 65, 85);
      ctx.fillStyle = '#E8EFEA';
      ctx.fillRect(480, 165, 72, 70);
    } else if (location === 'interview_room') {
      ctx.fillStyle = style === 'live-action' ? '#EDE9DF' : '#FFFDF9';
      drawRoundedRect(ctx, w * 0.36, 95, 330, 170, style === 'clay' ? 12 : 8);
      ctx.fill();
      ctx.strokeStyle = style === 'live-action' ? shadeHex(palette.wood, -0.3) : palette.wood;
      ctx.lineWidth = style === 'clay' ? 8 : 6;
      ctx.stroke();
      // Potted plant
      ctx.fillStyle = makeStyledFill(ctx, w * 0.85, floorY - 78, 56, 78, '#B87A56', style);
      ctx.fillRect(w * 0.85, floorY - 78, 56, 78);
      ctx.fillStyle = style === 'live-action' ? shadeHex(palette.accent, -0.22) : palette.accent;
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
      for (const lx of [w * 0.42, w * 0.68]) {
        ctx.strokeStyle = '#3B332D';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(lx, 0);
        ctx.lineTo(lx, 120);
        ctx.stroke();
        ctx.fillStyle = makeStyledFill(ctx, lx - 34, 100, 68, 35, '#D99B66', style);
        ctx.beginPath();
        ctx.arc(lx, 135, 34, Math.PI, 0);
        ctx.fill();
        if (style === 'live-action') {
          const lampGlow = ctx.createRadialGradient(lx, 145, 6, lx, 145, 130);
          lampGlow.addColorStop(0, 'rgba(255, 224, 160, 0.35)');
          lampGlow.addColorStop(1, 'rgba(255, 224, 160, 0)');
          ctx.fillStyle = lampGlow;
          ctx.fillRect(lx - 130, 120, 260, 220);
        }
      }
    } else if (location === 'library') {
      ctx.fillStyle = makeStyledFill(ctx, w * 0.58, 85, 390, floorY - 85, palette.wood, style);
      drawRoundedRect(ctx, w * 0.58, 85, 390, floorY - 85, 6);
      ctx.fill();
      const bookColors = [palette.accent, palette.jacket, '#C58B65', '#E2CFAF'];
      for (let row = 0; row < 3; row++) {
        const sy = 120 + row * 115;
        ctx.fillStyle = '#5B3E25';
        ctx.fillRect(w * 0.6, sy + 75, 350, 10);
        for (let b = 0; b < 11; b++) {
          const bc = bookColors[(b + row) % bookColors.length];
          ctx.fillStyle = style === 'live-action' ? shadeHex(bc, -0.2) : bc;
          ctx.fillRect(w * 0.61 + b * 30, sy + 12 + ((b * 7) % 14), 22, 63 - ((b * 7) % 14));
        }
      }
    }
  }

  // Live-action cinematic bokeh & floating sunlit dust motes
  if (style === 'live-action') {
    ctx.save();
    for (let i = 0; i < 12; i++) {
      const bx = ((i * 173 + Math.sin(t * 0.5 + i) * 22) % (w - 80)) + 40;
      const by = ((i * 89 + 45) % (h * 0.58));
      const rad = 24 + (i % 4) * 14;
      const bokeh = ctx.createRadialGradient(bx, by, 2, bx, by, rad);
      bokeh.addColorStop(0, 'rgba(255, 240, 198, 0.3)');
      bokeh.addColorStop(0.75, 'rgba(255, 240, 198, 0.14)');
      bokeh.addColorStop(1, 'rgba(255, 240, 198, 0)');
      ctx.fillStyle = bokeh;
      ctx.beginPath();
      ctx.arc(bx, by, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Watercolor subtle sketch contour lines along architecture
  if (style === 'watercolor') {
    ctx.save();
    ctx.strokeStyle = 'rgba(84, 66, 52, 0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.68 - 10);
    ctx.lineTo(w, h * 0.68 - 12);
    ctx.stroke();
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
  // Clay figures are slightly chubbier / toy-like proportions
  const styleScaleX = style === 'clay' ? scale * 1.07 : scale;
  const styleScaleY = style === 'clay' ? scale * 0.96 : scale;
  ctx.scale(styleScaleX, styleScaleY);

  const outlineColor =
    style === 'watercolor'
      ? '#4A3B31'
      : style === 'clay'
        ? 'rgba(40,30,24,0.14)'
        : style === 'live-action'
          ? 'rgba(18,22,28,0.18)'
          : '#1E242C';
  const lineWidth = style === '2d-animation' ? 3.8 : style === 'watercolor' ? 1.9 : 1.1;

  const jacketColor = isInterviewer ? '#465261' : palette.jacket;
  const shirtColor = isInterviewer ? '#ECEAE4' : palette.sweater;
  const trouserColor = isInterviewer ? '#2A3038' : palette.trousers;
  const hairColor = isInterviewer ? '#353136' : palette.hair;

  const breathY =
    (action === 'nervous_breathing'
      ? Math.sin(t * 2.4) * 5
      : Math.sin(t * 2.0) * 2) *
    (1 - fallAmount * 0.7);

  // Ground shadow (deeper & softer in clay and live-action)
  ctx.save();
  ctx.fillStyle =
    style === 'clay'
      ? 'rgba(32, 24, 18, 0.28)'
      : style === 'live-action'
        ? 'rgba(12, 16, 22, 0.32)'
        : 'rgba(30, 35, 42, 0.18)';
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

  // Legs / trousers
  ctx.save();
  ctx.fillStyle = makeStyledFill(ctx, -38, 48, 76, 108, trouserColor, style);
  if (fallAmount > 0.05) {
    ctx.save();
    ctx.translate(-12 * fallAmount, 46);
    ctx.rotate(fallAmount * 0.45);
    drawRoundedRect(ctx, -32, 0, 26, 56, style === 'clay' ? 13 : 10);
    ctx.fill();
    strokeStyledShape(ctx, style, outlineColor, lineWidth);
    drawRoundedRect(ctx, 4, 0, 26, 56, style === 'clay' ? 13 : 10);
    ctx.fill();
    strokeStyledShape(ctx, style, outlineColor, lineWidth);
    ctx.restore();

    ctx.save();
    ctx.translate(-34 * fallAmount, 96 - fallAmount * 6);
    ctx.rotate(fallAmount * 1.42);
    drawRoundedRect(ctx, -26, 0, 24, 58, style === 'clay' ? 12 : 9);
    ctx.fill();
    strokeStyledShape(ctx, style, outlineColor, lineWidth);
    drawRoundedRect(ctx, 2, 0, 24, 58, style === 'clay' ? 12 : 9);
    ctx.fill();
    strokeStyledShape(ctx, style, outlineColor, lineWidth);
    ctx.fillStyle = makeStyledFill(ctx, -30, 50, 60, 15, '#4A3931', style);
    drawRoundedRect(ctx, -30, 50, 30, 15, 7);
    ctx.fill();
    drawRoundedRect(ctx, 0, 50, 30, 15, 7);
    ctx.fill();
    ctx.restore();
  } else {
    drawRoundedRect(ctx, -34, 48, 28, 102, style === 'clay' ? 14 : 10);
    ctx.fill();
    strokeStyledShape(ctx, style, outlineColor, lineWidth);
    drawRoundedRect(ctx, 6, 48, 28, 102, style === 'clay' ? 14 : 10);
    ctx.fill();
    strokeStyledShape(ctx, style, outlineColor, lineWidth);

    ctx.fillStyle = makeStyledFill(ctx, -38, 140, 76, 16, '#4A3931', style);
    drawRoundedRect(ctx, -38, 140, 34, 16, 8);
    ctx.fill();
    drawRoundedRect(ctx, 4, 140, 34, 16, 8);
    ctx.fill();
  }
  ctx.restore();

  // Torso + Head group
  ctx.save();
  ctx.translate(0, 44);
  ctx.rotate(tiltRad);
  ctx.translate(0, -44 + breathY);

  // Inner sweater
  ctx.fillStyle = makeStyledFill(ctx, -40, -58, 80, 114, shirtColor, style);
  drawRoundedRect(ctx, -40, -58, 80, 114, style === 'clay' ? 28 : 22);
  ctx.fill();
  strokeStyledShape(ctx, style, outlineColor, lineWidth);

  // Knit ribbing lines for clay / 2D / watercolor sweater
  if (!isInterviewer) {
    ctx.save();
    ctx.strokeStyle =
      style === 'clay'
        ? 'rgba(130, 115, 96, 0.28)'
        : style === 'watercolor'
          ? 'rgba(120, 105, 90, 0.25)'
          : 'rgba(120, 110, 95, 0.22)';
    ctx.lineWidth = style === 'clay' ? 2.4 : 1.4;
    for (const rx of [-12, 0, 12]) {
      ctx.beginPath();
      ctx.moveTo(rx, -44);
      ctx.lineTo(rx, 46);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Jacket sides
  ctx.fillStyle = makeStyledFill(ctx, -48, -58, 96, 116, jacketColor, style);
  drawRoundedRect(ctx, -48, -58, 34, 116, style === 'clay' ? 17 : 14);
  ctx.fill();
  strokeStyledShape(ctx, style, outlineColor, lineWidth);
  drawRoundedRect(ctx, 14, -58, 34, 116, style === 'clay' ? 17 : 14);
  ctx.fill();
  strokeStyledShape(ctx, style, outlineColor, lineWidth);

  // 2D Animation crisp cel shadow band on right side of jacket
  if (style === '2d-animation') {
    ctx.fillStyle = 'rgba(18, 26, 38, 0.16)';
    drawRoundedRect(ctx, 32, -52, 14, 106, 8);
    ctx.fill();
  }

  // Clay 3D specular highlight + sculpted jacket buttons
  if (style === 'clay') {
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath();
    ctx.ellipse(-33, -24, 8, 28, 0.08, 0, Math.PI * 2);
    ctx.fill();
    if (!isInterviewer) {
      ctx.fillStyle = '#D9B36C';
      ctx.beginPath();
      ctx.arc(24, -10, 3.8, 0, Math.PI * 2);
      ctx.arc(24, 12, 3.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Arms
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

  ctx.save();
  ctx.translate(-44, -44);
  ctx.rotate(leftArmAngle);
  ctx.fillStyle = makeStyledFill(ctx, -12, 0, 24, 78, jacketColor, style);
  drawRoundedRect(ctx, -12, 0, 24, 78, 12);
  ctx.fill();
  strokeStyledShape(ctx, style, outlineColor, lineWidth);
  ctx.fillStyle = makeStyledFill(ctx, -12, 70, 24, 24, palette.skin, style);
  ctx.beginPath();
  ctx.arc(0, 82, style === 'clay' ? 13 : 12, 0, Math.PI * 2);
  ctx.fill();
  strokeStyledShape(ctx, style, outlineColor, lineWidth);
  ctx.restore();

  ctx.save();
  ctx.translate(44, -44);
  ctx.rotate(rightArmAngle);
  ctx.fillStyle = makeStyledFill(ctx, -12, 0, 24, 78, jacketColor, style);
  drawRoundedRect(ctx, -12, 0, 24, 78, 12);
  ctx.fill();
  strokeStyledShape(ctx, style, outlineColor, lineWidth);
  ctx.fillStyle = makeStyledFill(ctx, -12, 70, 24, 24, palette.skin, style);
  ctx.beginPath();
  ctx.arc(0, 82, style === 'clay' ? 13 : 12, 0, Math.PI * 2);
  ctx.fill();
  strokeStyledShape(ctx, style, outlineColor, lineWidth);
  ctx.restore();

  // Phone prop
  if (action === 'reading_phone_smiling' && !isInterviewer) {
    ctx.save();
    ctx.translate(0, -14);
    ctx.fillStyle = '#2B313B';
    drawRoundedRect(ctx, -20, -28, 40, 62, 7);
    ctx.fill();
    ctx.fillStyle = '#E8F7EE';
    drawRoundedRect(ctx, -16, -23, 32, 52, 4);
    ctx.fill();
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
  ctx.fillStyle = makeStyledFill(ctx, -13, -76, 26, 22, palette.skin, style);
  ctx.fillRect(-13, -76, 26, 22);

  // Head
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
  ctx.fillStyle = makeStyledFill(ctx, -52, -50, 104, 110, hairColor, style);
  ctx.beginPath();
  if (!isInterviewer) {
    if (style === 'clay') {
      // Sculpted top-bun hair silhouette like the Clay reference image
      ctx.ellipse(0, 4, 50, 48, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, -48, 20, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.ellipse(0, 8, 52, 54, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(38, 28, 16, 30, -0.25, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.ellipse(0, -6, 48, 46, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Face with volumetric shading for clay/live-action
  if (style === 'clay') {
    const faceGrad = ctx.createRadialGradient(-14, -14, 6, 0, 0, 50);
    faceGrad.addColorStop(0, shadeHex(palette.skin, 0.22));
    faceGrad.addColorStop(0.65, palette.skin);
    faceGrad.addColorStop(1, shadeHex(palette.skin, -0.22));
    ctx.fillStyle = faceGrad;
  } else if (style === 'live-action') {
    const faceGrad = ctx.createLinearGradient(-44, -44, 44, 44);
    faceGrad.addColorStop(0, shadeHex(palette.skin, 0.1));
    faceGrad.addColorStop(0.55, shadeHex(palette.skin, -0.1));
    faceGrad.addColorStop(1, shadeHex(palette.skin, -0.32));
    ctx.fillStyle = faceGrad;
  } else if (style === 'watercolor') {
    const faceGrad = ctx.createRadialGradient(-8, -8, 6, 0, 0, 46);
    faceGrad.addColorStop(0, rgbaHex(shadeHex(palette.skin, 0.25), 0.92));
    faceGrad.addColorStop(1, rgbaHex(palette.skin, 0.96));
    ctx.fillStyle = faceGrad;
  } else {
    ctx.fillStyle = palette.skin;
  }

  ctx.beginPath();
  ctx.ellipse(0, 0, style === 'clay' ? 46 : 44, style === 'clay' ? 44 : 46, 0, 0, Math.PI * 2);
  ctx.fill();
  strokeStyledShape(ctx, style, outlineColor, lineWidth);

  // Soft blush (brighter rosy clay cheeks in clay style)
  ctx.fillStyle =
    mood === 'shocked'
      ? 'rgba(225, 110, 100, 0.42)'
      : style === 'clay'
        ? 'rgba(232, 125, 115, 0.36)'
        : 'rgba(232, 138, 128, 0.25)';
  ctx.beginPath();
  ctx.ellipse(-22, 10, style === 'clay' ? 11 : 9, style === 'clay' ? 6.5 : 5, 0, 0, Math.PI * 2);
  ctx.ellipse(22, 10, style === 'clay' ? 11 : 9, style === 'clay' ? 6.5 : 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Bangs / hair top
  ctx.fillStyle = makeStyledFill(ctx, -45, -55, 90, 45, hairColor, style);
  ctx.beginPath();
  ctx.arc(0, -10, 45, Math.PI * 1.02, Math.PI * 1.98);
  ctx.quadraticCurveTo(22, -16, 0, -18);
  ctx.quadraticCurveTo(-22, -14, -44, -8);
  ctx.fill();

  // 2D Animation anime hair highlight arc
  if (style === '2d-animation') {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, -14, 34, Math.PI * 1.25, Math.PI * 1.72);
    ctx.stroke();
  }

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
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#1E2229';
    ctx.beginPath();
    ctx.arc(-16, 2, 7, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(16, 2, 7, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
  } else {
    const eyeR = style === 'clay' ? 4.2 : mood === 'shocked' ? 6.5 : 5;
    ctx.beginPath();
    ctx.arc(-16, -2, eyeR, 0, Math.PI * 2);
    ctx.arc(16, -2, eyeR, 0, Math.PI * 2);
    ctx.fill();
    // Eye sparkle (less cartoonish in clay)
    if (style !== 'clay') {
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(-14, -4, 2, 0, Math.PI * 2);
      ctx.arc(18, -4, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Eyebrows
  ctx.strokeStyle = hairColor;
  ctx.lineWidth = style === 'clay' ? 3.5 : 3;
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

  // Mouth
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

function getStyleBadgeLabel(style: FilmStyleId): string {
  switch (style) {
    case 'clay':
      return 'CLAY STOP-MOTION';
    case 'watercolor':
      return 'WATERCOLOR WASH';
    case 'live-action':
      return '35MM LIVE-ACTION';
    default:
      return '2D ANIMATION';
  }
}

function drawStylePostProcess(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  style: FilmStyleId,
  animTime: number,
) {
  if (style === 'watercolor') {
    // 1. Cold-press cotton paper grain across whole canvas
    const paper = getWatercolorPaperCanvas();
    if (paper) {
      const pattern = ctx.createPattern(paper, 'repeat');
      if (pattern) {
        ctx.save();
        ctx.globalAlpha = 0.85;
        ctx.fillStyle = pattern;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      }
    }

    // 2. Soft creamy watercolor wash edge + deckled paper frame
    ctx.save();
    const vig = ctx.createRadialGradient(
      width / 2,
      height / 2,
      width * 0.3,
      width / 2,
      height / 2,
      width * 0.68,
    );
    vig.addColorStop(0, 'rgba(252, 248, 238, 0)');
    vig.addColorStop(0.75, 'rgba(250, 245, 234, 0.35)');
    vig.addColorStop(1, 'rgba(250, 246, 236, 0.88)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = 'rgba(250, 246, 236, 0.92)';
    ctx.lineWidth = 22;
    ctx.strokeRect(11, 11, width - 22, height - 22);
    ctx.restore();
  } else if (style === 'clay') {
    // 1. Matte sculpted clay texture overlay
    const clayTex = getClayTextureCanvas();
    if (clayTex) {
      const pattern = ctx.createPattern(clayTex, 'repeat');
      if (pattern) {
        ctx.save();
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = pattern;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      }
    }

    // 2. Miniature tabletop studio spotlight falloff
    ctx.save();
    const spot = ctx.createRadialGradient(
      width * 0.48,
      height * 0.44,
      width * 0.22,
      width * 0.5,
      height * 0.5,
      width * 0.72,
    );
    spot.addColorStop(0, 'rgba(255, 248, 232, 0.06)');
    spot.addColorStop(0.65, 'rgba(32, 24, 18, 0)');
    spot.addColorStop(1, 'rgba(28, 20, 14, 0.42)');
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  } else if (style === 'live-action') {
    // 1. Warm-cool 35mm cinematic color grade + lens vignette
    ctx.save();
    const grade = ctx.createLinearGradient(0, 0, width, height);
    grade.addColorStop(0, 'rgba(255, 214, 158, 0.09)');
    grade.addColorStop(1, 'rgba(20, 38, 52, 0.16)');
    ctx.fillStyle = grade;
    ctx.fillRect(0, 0, width, height);

    const vig = ctx.createRadialGradient(
      width / 2,
      height / 2,
      width * 0.32,
      width / 2,
      height / 2,
      width * 0.7,
    );
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, 'rgba(10, 14, 18, 0.46)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();

    // 2. Animated 35mm film grain
    const grain = getFilmGrainCanvas();
    if (grain) {
      const pattern = ctx.createPattern(grain, 'repeat');
      if (pattern) {
        const frameSeed = Math.floor(animTime * 24);
        ctx.save();
        ctx.translate((frameSeed * 37) % 128, (frameSeed * 71) % 128);
        ctx.fillStyle = pattern;
        ctx.fillRect(-128, -128, width + 256, height + 256);
        ctx.restore();
      }
    }

    // 3. Cinema letterbox top bar (and slim bottom cinema edge keeping subtitles readable)
    ctx.save();
    ctx.fillStyle = '#0D1014';
    ctx.fillRect(0, 0, width, 34);
    ctx.fillRect(0, height - 22, width, 22);
    ctx.restore();
  }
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

  // Subtle camera motion transform (clay has tiny tactile camera jitter)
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
  if (scene.style === 'clay') {
    const stepFrame = Math.floor(clampedTime * 12);
    panX += Math.sin(stepFrame * 2.3) * 1.4;
    panY += Math.cos(stepFrame * 3.1) * 1.1;
  }

  ctx.save();
  ctx.translate(width / 2 + panX, height / 2 + panY);
  ctx.scale(zoom, zoom);
  ctx.translate(-width / 2, -height / 2);

  // 1. Background & location (respecting Place choice as well as beat cues)
  const effectiveLocation = resolveEffectiveLocation(
    activeBeat.visualCue.locationType,
    scene.place || '',
  );
  drawEnvironment(
    ctx,
    width,
    height,
    effectiveLocation,
    palette,
    scene.style,
    animTime,
  );

  if (
    effectiveLocation === 'interview_room' &&
    activeBeat.visualCue.hasSecondCharacter
  ) {
    ctx.fillStyle = makeStyledFill(ctx, width * 0.56, height * 0.58, 360, 26, palette.wood, scene.style);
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
      const walkT = progress / 0.14;
      charX = (activeBeat.visualCue.hasSecondCharacter ? width * 0.28 : width * 0.4) + walkT * 42;
      charY = height * 0.54 - Math.abs(Math.sin(walkT * Math.PI * 2)) * 6;
      fallAmount = 0;
      tiltRad = 0.05;
    } else {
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
      const fallT = easeInOut(clamp(progress / 0.24, 0, 1));
      fallAmount = fallT * 0.9;
      charX = (activeBeat.visualCue.hasSecondCharacter ? width * 0.34 : width * 0.46) + fallT * 26;
      charY = height * 0.54 + fallT * 78;
      tiltRad = fallT * 0.78;
      drawImpactPuffAndPapers(charX, height * 0.71, progress, 0.22);
    } else if (progress < 0.6) {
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

  // 4. Style paper / clay / 35mm film post-processing overlay
  drawStylePostProcess(ctx, width, height, scene.style, animTime);

  // Subtle style stamp in top-right corner so chosen visual style is immediately legible
  ctx.save();
  ctx.font = '700 14px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillStyle =
    scene.style === 'watercolor'
      ? 'rgba(72, 58, 48, 0.65)'
      : 'rgba(255, 255, 255, 0.72)';
  ctx.fillText(
    getStyleBadgeLabel(scene.style),
    width - 28,
    scene.style === 'live-action' ? 44 : 22,
  );
  ctx.restore();

  // 5. Burned-in English Subtitles (White bold text, bottom of screen, max two lines)
  if (subtitleLines.length > 0) {
    ctx.save();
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
    const baseBottomY = scene.style === 'live-action' ? height - 54 : height - 46;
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

  // 6. Opening Adversity Title Cover Image (0.0s to 1.35s with style-matched finish)
  if (clampedTime < 1.35) {
    if (!cachedCoverImg) {
      void loadCoverImage();
    }
    const coverAlpha =
      clampedTime <= 0.7 ? 1 : 1 - easeInOut((clampedTime - 0.7) / 0.65);
    if (coverAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = coverAlpha;
      if (cachedCoverImg && cachedCoverImg.complete && cachedCoverImg.naturalWidth > 0) {
        const imgW = cachedCoverImg.naturalWidth;
        const imgH = cachedCoverImg.naturalHeight;
        const zoomFactor = 1 + clamp(clampedTime / 1.35, 0, 1) * 0.035;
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

      // Style-specific tint on the cover card so even t=0 reflects chosen look
      if (scene.style === 'watercolor') {
        ctx.fillStyle = 'rgba(250, 244, 232, 0.24)';
        ctx.fillRect(0, 0, width, height);
      } else if (scene.style === 'clay') {
        ctx.fillStyle = 'rgba(245, 224, 196, 0.16)';
        ctx.fillRect(0, 0, width, height);
      } else if (scene.style === 'live-action') {
        ctx.fillStyle = 'rgba(18, 28, 38, 0.22)';
        ctx.fillRect(0, 0, width, height);
      }

      // Apply the selected style's finish & corner label to the cover card too
      drawStylePostProcess(ctx, width, height, scene.style, animTime);
      ctx.font = '700 15px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillStyle =
        scene.style === 'watercolor'
          ? 'rgba(72, 58, 48, 0.78)'
          : 'rgba(255, 255, 255, 0.85)';
      ctx.fillText(
        getStyleBadgeLabel(scene.style),
        width - 28,
        scene.style === 'live-action' ? 44 : 22,
      );
      ctx.restore();
    }
  }

  // 7. Subtle closing credit watermark on final 1.2s if silence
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
