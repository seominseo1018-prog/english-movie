import {
  HelpCircle,
  Languages,
  Music,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { PalettePreset } from '../constants/presets';
import type {
  BeatAudioClip,
  BeatId,
  ExpressionItem,
  SceneConfig,
  StoryboardBeat,
} from '../types';
import { renderBackgroundMusicBuffer } from '../utils/bgmGenerator';
import {
  getBeatVoiceStartOffset,
  loadCoverImage,
  renderFilmFrame,
} from '../utils/filmRenderer';
import { decodeBeatAudioBuffers } from '../utils/videoCompiler';
import { KoreanOverlay } from './KoreanOverlay';

interface FilmPlayerProps {
  beats: StoryboardBeat[];
  expressions?: ExpressionItem[];
  scene: SceneConfig;
  palette: PalettePreset;
  clips: BeatAudioClip[];
  creditName: string;
  initialTimeSec?: number;
  isTranslatingKorean?: boolean;
  isBgmEnabled?: boolean;
  onToggleBgm?: (enabled: boolean) => void;
  onRequestKoreanTranslation?: () => void;
  onVideoEnded?: () => void;
  onOpenQuiz?: () => void;
}

export function FilmPlayer({
  beats,
  expressions = [],
  scene,
  palette,
  clips,
  creditName,
  initialTimeSec = 0,
  isTranslatingKorean = false,
  isBgmEnabled: controlledBgmEnabled,
  onToggleBgm,
  onRequestKoreanTranslation,
  onVideoEnded,
  onOpenQuiz,
}: FilmPlayerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const buffersRef = useRef<Partial<Record<BeatId, AudioBuffer>>>({});
  const bgmBufferRef = useRef<AudioBuffer | null>(null);
  const durationsRef = useRef<Partial<Record<BeatId, number>>>({});
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const gainNodeRef = useRef<GainNode | null>(null);
  const bgmGainRef = useRef<GainNode | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [localBgmEnabled, setLocalBgmEnabled] = useState(true);
  const [showKoreanMeaning, setShowKoreanMeaning] = useState(false);
  const [currentTime, setCurrentTime] = useState(initialTimeSec);
  const [audioReady, setAudioReady] = useState(false);

  const isBgmEnabled =
    controlledBgmEnabled !== undefined ? controlledBgmEnabled : localBgmEnabled;

  const currentTimeRef = useRef(initialTimeSec);
  const isPlayingRef = useRef(false);
  const rafRef = useRef<number>(0);
  const playStartPerfRef = useRef<number>(0);
  const playOffsetRef = useRef<number>(0);

  // Decode beat audio clips & synthesize gentle BGM whenever clips or beats change
  useEffect(() => {
    let cancelled = false;
    async function loadAudio() {
      try {
        const ctx = audioCtxRef.current || new AudioContext();
        audioCtxRef.current = ctx;
        if (!gainNodeRef.current) {
          const g = ctx.createGain();
          g.connect(ctx.destination);
          gainNodeRef.current = g;
        }
        if (!bgmGainRef.current) {
          const bg = ctx.createGain();
          bg.connect(gainNodeRef.current);
          bgmGainRef.current = bg;
        }

        const durs: Partial<Record<BeatId, number>> = {};
        if (clips.length > 0) {
          const decoded = await decodeBeatAudioBuffers(ctx, clips);
          if (cancelled) return;
          buffersRef.current = decoded;
          for (const b of beats) {
            const buf = decoded[b.id];
            if (buf) {
              const offset = getBeatVoiceStartOffset(b.id);
              durs[b.id] = Math.min(buf.duration, b.durationSec - offset - 0.15);
            }
          }
          durationsRef.current = durs;
        }

        const bgmBuf = await renderBackgroundMusicBuffer({
          sampleRate: ctx.sampleRate,
          beats,
          beatAudioDurations: durs,
        });
        if (cancelled) return;
        bgmBufferRef.current = bgmBuf;
        setAudioReady(true);
      } catch (err) {
        console.error('Failed to prepare film audio tracks:', err);
      }
    }
    loadAudio();
    return () => {
      cancelled = true;
    };
  }, [clips, beats]);

  useEffect(() => {
    if (gainNodeRef.current) {
      gainNodeRef.current.gain.value = isMuted ? 0 : 1;
    }
  }, [isMuted]);

  useEffect(() => {
    if (bgmGainRef.current) {
      bgmGainRef.current.gain.value = isBgmEnabled ? 1 : 0;
    }
  }, [isBgmEnabled]);

  const stopAllAudio = useCallback(() => {
    for (const s of activeSourcesRef.current) {
      try {
        s.stop();
      } catch {
        // ignore
      }
    }
    activeSourcesRef.current = [];
  }, []);

  const drawAt = useCallback(
    (timeSec: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      renderFilmFrame({
        ctx,
        width: canvas.width,
        height: canvas.height,
        timeSec,
        beats,
        scene,
        palette,
        beatAudioDurations: durationsRef.current,
        creditName,
      });
    },
    [beats, scene, palette, creditName],
  );

  // Redraw current frame whenever props or cover image finish loading
  useEffect(() => {
    drawAt(currentTimeRef.current);
    let cancelled = false;
    loadCoverImage().then((img) => {
      if (!cancelled && img) {
        drawAt(currentTimeRef.current);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [drawAt, audioReady]);

  const scheduleAudioFrom = useCallback(
    async (fromSec: number) => {
      stopAllAudio();
      const ctx = audioCtxRef.current;
      const gain = gainNodeRef.current;
      const bgmGain = bgmGainRef.current;
      if (!ctx || !gain) return;
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      const now = ctx.currentTime + 0.04;

      if (bgmBufferRef.current && bgmGain && fromSec < bgmBufferRef.current.duration) {
        const bgmSrc = ctx.createBufferSource();
        bgmSrc.buffer = bgmBufferRef.current;
        bgmSrc.connect(bgmGain);
        bgmSrc.start(now, Math.max(0, fromSec));
        activeSourcesRef.current.push(bgmSrc);
      }

      for (const beat of beats) {
        const buf = buffersRef.current[beat.id];
        if (!buf) continue;
        const voiceOffset = getBeatVoiceStartOffset(beat.id);
        const voiceStart = beat.startSec + voiceOffset;
        const maxWindow = beat.durationSec - voiceOffset - 0.15;
        const rate = buf.duration > maxWindow && maxWindow > 1 ? Math.min(1.35, buf.duration / maxWindow) : 1;
        const voiceEnd = voiceStart + buf.duration / rate;

        if (fromSec >= voiceEnd) continue;

        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.playbackRate.value = rate;
        src.connect(gain);

        if (fromSec <= voiceStart) {
          src.start(now + (voiceStart - fromSec));
        } else {
          const offsetInClip = (fromSec - voiceStart) * rate;
          src.start(now, Math.max(0, offsetInClip));
        }
        activeSourcesRef.current.push(src);
      }
    },
    [beats, stopAllAudio],
  );

  const pause = useCallback(() => {
    isPlayingRef.current = false;
    setIsPlaying(false);
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    stopAllAudio();
  }, [stopAllAudio]);

  const playFrom = useCallback(
    async (startSec: number) => {
      const clamped = startSec >= 29.8 ? 0 : Math.max(0, startSec);
      currentTimeRef.current = clamped;
      setCurrentTime(clamped);
      playOffsetRef.current = clamped;
      playStartPerfRef.current = performance.now();
      isPlayingRef.current = true;
      setIsPlaying(true);

      await scheduleAudioFrom(clamped);

      const tick = () => {
        if (!isPlayingRef.current) return;
        const elapsed = (performance.now() - playStartPerfRef.current) / 1000;
        const t = Math.min(30, playOffsetRef.current + elapsed);
        currentTimeRef.current = t;
        setCurrentTime(t);
        drawAt(t);

        if (t >= 30) {
          pause();
          onVideoEnded?.();
          return;
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    },
    [drawAt, pause, scheduleAudioFrom, onVideoEnded],
  );

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      stopAllAudio();
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        audioCtxRef.current.close().catch(() => undefined);
      }
    };
  }, [stopAllAudio]);

  const activeBeat =
    beats.find((b) => currentTime >= b.startSec && currentTime < b.endSec) ||
    beats[beats.length - 1];

  return (
    <div className="space-y-4">
      <div className="relative w-full overflow-hidden rounded-2xl border border-[#E2DDD2] bg-[#1E242B] shadow-sm">
        <canvas
          ref={canvasRef}
          width={1280}
          height={720}
          className="block w-full aspect-video"
        />
        <KoreanOverlay
          beat={activeBeat}
          expressions={expressions}
          visible={showKoreanMeaning && currentTime >= 1.1}
          isTranslating={isTranslatingKorean}
        />
      </div>

      {/* Controls Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#E6E2D8] bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => (isPlaying ? pause() : playFrom(currentTime))}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#2F6B57] px-5 py-2.5 text-base font-semibold text-white transition-colors hover:bg-[#265847] active:scale-[0.98] whitespace-nowrap shrink-0"
            >
              {isPlaying ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
              <span>{isPlaying ? 'Pause' : currentTime >= 29.8 ? 'Replay 30s' : 'Play 30s Film'}</span>
            </button>

            <button
              type="button"
              onClick={() => playFrom(0)}
              aria-label="Restart from 0 seconds"
              className="inline-flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl border border-[#DDD7CB] bg-[#F8F6F1] text-[#1F2933] transition-colors hover:bg-[#EFECE4]"
            >
              <RotateCcw className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={() => setIsMuted((m) => !m)}
              aria-label={isMuted ? 'Unmute voice' : 'Mute voice'}
              className="inline-flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl border border-[#DDD7CB] bg-[#F8F6F1] text-[#1F2933] transition-colors hover:bg-[#EFECE4]"
            >
              {isMuted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
            </button>

            <button
              type="button"
              aria-pressed={isBgmEnabled}
              onClick={() => {
                const next = !isBgmEnabled;
                if (controlledBgmEnabled === undefined) {
                  setLocalBgmEnabled(next);
                }
                onToggleBgm?.(next);
              }}
              className={`inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border px-4 py-2 text-sm sm:text-base font-semibold transition-colors whitespace-nowrap shrink-0 ${
                isBgmEnabled
                  ? 'border-[#2F6B57] bg-[#E8F1ED] text-[#1F4E3F]'
                  : 'border-[#DDD7CB] bg-[#F8F6F1] text-[#1F2933] hover:bg-[#EFECE4]'
              }`}
            >
              <Music className="h-4 w-4" />
              <span>{isBgmEnabled ? '배경음악 ON' : '배경음악 OFF'}</span>
            </button>

            <button
              type="button"
              aria-pressed={showKoreanMeaning}
              onClick={() => {
                const next = !showKoreanMeaning;
                setShowKoreanMeaning(next);
                if (next) {
                  onRequestKoreanTranslation?.();
                }
              }}
              className={`inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border px-4 py-2 text-sm sm:text-base font-semibold transition-colors whitespace-nowrap shrink-0 ${
                showKoreanMeaning
                  ? 'border-[#2F6B57] bg-[#E8F1ED] text-[#1F4E3F]'
                  : 'border-[#DDD7CB] bg-[#F8F6F1] text-[#1F2933] hover:bg-[#EFECE4]'
              }`}
            >
              <Languages className="h-4 w-4" />
              <span>{showKoreanMeaning ? '한국어 해석 ON' : '한국어 해석 OFF'}</span>
            </button>

            {onOpenQuiz && (
              <button
                type="button"
                onClick={onOpenQuiz}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#DDD7CB] bg-[#F8F6F1] px-4 py-2 text-sm sm:text-base font-semibold text-[#1F2933] transition-colors hover:bg-[#EFECE4] whitespace-nowrap shrink-0"
              >
                <HelpCircle className="h-4 w-4" />
                <span>표현 퀴즈</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 text-sm text-[#52606D] tabular-nums">
            <span className="font-semibold text-[#1F2933]">
              {activeBeat.timeRange} · {activeBeat.label}
            </span>
            <span aria-hidden="true">/</span>
            <span className="font-mono">
              {currentTime.toFixed(1)}s / 30.0s
            </span>
          </div>
        </div>

        {/* Scrubber */}
        <input
          type="range"
          min={0}
          max={30}
          step={0.1}
          value={currentTime}
          aria-label="Timeline position"
          onChange={(e) => {
            const next = Number(e.target.value);
            if (isPlaying) {
              playFrom(next);
            } else {
              currentTimeRef.current = next;
              setCurrentTime(next);
              drawAt(next);
            }
          }}
          className="h-2.5 w-full cursor-pointer accent-[#2F6B57]"
        />

        {/* Beat Clip Jump Tabs */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {beats.map((b) => {
            const isCurrent = activeBeat.id === b.id;
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => playFrom(b.startSec)}
                className={`min-h-[44px] rounded-xl px-3 py-2 text-left text-sm transition-colors whitespace-nowrap shrink-0 ${
                  isCurrent
                    ? 'bg-[#E8F1ED] text-[#1F4E3F] font-semibold border border-[#2F6B57]/30'
                    : 'bg-[#F8F6F1] text-[#52606D] hover:bg-[#EFECE4] border border-transparent'
                }`}
              >
                <div className="font-mono text-xs tabular-nums">{b.timeRange}</div>
                <div className="truncate">{b.label} Clip</div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
