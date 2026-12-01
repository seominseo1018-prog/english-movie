import type { PalettePreset } from '../constants/presets';
import type { BeatAudioClip, BeatId, SceneConfig, StoryboardBeat } from '../types';
import { renderBackgroundMusicBuffer } from './bgmGenerator';
import { getBeatVoiceStartOffset, loadCoverImage, renderFilmFrame } from './filmRenderer';

function dataUrlToArrayBuffer(dataUrl: string): ArrayBuffer | null {
  const match = dataUrl.match(/^data:[^;]+;base64,(.+)$/);
  if (!match) return null;
  const binary = atob(match[1]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export async function decodeBeatAudioBuffers(
  audioCtx: AudioContext,
  clips: BeatAudioClip[],
): Promise<Partial<Record<BeatId, AudioBuffer>>> {
  const buffers: Partial<Record<BeatId, AudioBuffer>> = {};
  await Promise.all(
    clips.map(async (clip) => {
      let arrayBuf = dataUrlToArrayBuffer(clip.audioDataUrl);
      if (!arrayBuf) {
        const resp = await fetch(clip.audioDataUrl);
        arrayBuf = await resp.arrayBuffer();
      }
      const decoded = await audioCtx.decodeAudioData(arrayBuf.slice(0));
      buffers[clip.beatId] = decoded;
    }),
  );
  return buffers;
}

export function getBestRecorderMimeType(): string {
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
    'video/mp4',
  ];
  for (const mime of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

export interface CompileVideoOptions {
  beats: StoryboardBeat[];
  scene: SceneConfig;
  palette: PalettePreset;
  clips: BeatAudioClip[];
  creditName: string;
  includeBgm?: boolean;
  onProgress: (currentSec: number) => void;
  abortSignal?: AbortSignal;
}

export async function compile30SecondVideo({
  beats,
  scene,
  palette,
  clips,
  creditName,
  includeBgm = true,
  onProgress,
  abortSignal,
}: CompileVideoOptions): Promise<{ blob: Blob; url: string; mimeType: string }> {
  const width = 1280;
  const height = 720;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is not supported in this browser.');
  }

  const audioCtx = new AudioContext();
  if (audioCtx.state === 'suspended') {
    await audioCtx.resume();
  }

  await loadCoverImage();
  const decodedBuffers = await decodeBeatAudioBuffers(audioCtx, clips);
  const beatAudioDurations: Partial<Record<BeatId, number>> = {};
  for (const beat of beats) {
    const buf = decodedBuffers[beat.id];
    if (buf) {
      const offset = getBeatVoiceStartOffset(beat.id);
      beatAudioDurations[beat.id] = Math.min(buf.duration, beat.durationSec - offset - 0.15);
    }
  }

  const dest = audioCtx.createMediaStreamDestination();
  const canvasStream = canvas.captureStream(30);
  const combinedStream = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...dest.stream.getAudioTracks(),
  ]);

  const mimeType = getBestRecorderMimeType();
  const recorder = mimeType
    ? new MediaRecorder(combinedStream, { mimeType, videoBitsPerSecond: 3_500_000 })
    : new MediaRecorder(combinedStream);

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) {
      chunks.push(e.data);
    }
  };

  // Continuous silent carrier so MediaRecorder keeps an unbroken 30s audio clock from t=0
  const baseAudioTime = audioCtx.currentTime + 0.08;
  const silentBuffer = audioCtx.createBuffer(1, audioCtx.sampleRate * 31, audioCtx.sampleRate);
  const silentSource = audioCtx.createBufferSource();
  silentSource.buffer = silentBuffer;
  silentSource.connect(dest);
  silentSource.start(baseAudioTime);

  // Schedule gentle unobtrusive background music onto the recording bus
  const scheduledSources: AudioBufferSourceNode[] = [silentSource];

  if (includeBgm) {
    try {
      const bgmBuffer = await renderBackgroundMusicBuffer({
        sampleRate: audioCtx.sampleRate,
        beats,
        beatAudioDurations,
      });
      const bgmSource = audioCtx.createBufferSource();
      bgmSource.buffer = bgmBuffer;
      const bgmGain = audioCtx.createGain();
      bgmGain.gain.value = 1;
      bgmSource.connect(bgmGain);
      bgmGain.connect(dest);
      bgmSource.start(baseAudioTime);
      scheduledSources.push(bgmSource);
    } catch (bgmErr) {
      console.warn('Could not synthesize BGM for video export:', bgmErr);
    }
  }

  for (const beat of beats) {
    const buf = decodedBuffers[beat.id];
    if (!buf) continue;
    const src = audioCtx.createBufferSource();
    src.buffer = buf;
    const offset = getBeatVoiceStartOffset(beat.id);
    const maxPlayWindow = beat.durationSec - offset - 0.15;
    if (buf.duration > maxPlayWindow && maxPlayWindow > 1) {
      src.playbackRate.value = Math.min(1.35, buf.duration / maxPlayWindow);
    }
    src.connect(dest);
    src.start(baseAudioTime + beat.startSec + offset);
    scheduledSources.push(src);
  }

  return await new Promise((resolve, reject) => {
    let rafId = 0;
    const startPerf = performance.now();
    let stopped = false;

    const cleanup = () => {
      if (rafId) cancelAnimationFrame(rafId);
      for (const s of scheduledSources) {
        try {
          s.stop();
        } catch {
          // ignore
        }
      }
      audioCtx.close().catch(() => undefined);
    };

    if (abortSignal) {
      abortSignal.addEventListener('abort', () => {
        stopped = true;
        if (recorder.state !== 'inactive') recorder.stop();
        cleanup();
        reject(new Error('Video export cancelled.'));
      });
    }

    recorder.onstop = () => {
      cleanup();
      if (stopped) return;
      const finalMime = recorder.mimeType || mimeType || 'video/webm';
      const blob = new Blob(chunks, { type: finalMime });
      const url = URL.createObjectURL(blob);
      resolve({ blob, url, mimeType: finalMime });
    };

    recorder.onerror = (ev) => {
      stopped = true;
      cleanup();
      reject(new Error(`Recording error: ${String(ev)}`));
    };

    recorder.start(250);

    const tick = () => {
      if (stopped) return;
      const elapsedSec = (performance.now() - startPerf) / 1000;
      const t = Math.min(30, elapsedSec);

      renderFilmFrame({
        ctx,
        width,
        height,
        timeSec: t,
        beats,
        scene,
        palette,
        beatAudioDurations,
        creditName,
      });

      onProgress(t);

      if (elapsedSec >= 30.05) {
        recorder.stop();
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
  });
}

export function buildSrtContent(beats: StoryboardBeat[]): string {
  const fmt = (sec: number) => {
    const whole = Math.floor(sec);
    const ms = Math.round((sec - whole) * 1000);
    const mm = String(Math.floor(whole / 60)).padStart(2, '0');
    const ss = String(whole % 60).padStart(2, '0');
    const mmm = String(ms).padStart(3, '0');
    return `00:${mm}:${ss},${mmm}`;
  };
  return beats
    .map((b, idx) => {
      const offset = getBeatVoiceStartOffset(b.id);
      return `${idx + 1}\n${fmt(b.startSec + offset)} --> ${fmt(b.endSec - 0.15)}\n${b.subtitles.trim()}\n`;
    })
    .join('\n');
}
