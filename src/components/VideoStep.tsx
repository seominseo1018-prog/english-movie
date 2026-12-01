import {
  ArrowLeft,
  ArrowRight,
  Film,
  Loader2,
  Pin,
  RefreshCw,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { STYLE_OPTIONS, type PalettePreset } from '../constants/presets';
import type {
  BeatAudioClip,
  BeatId,
  ExpressionItem,
  SceneConfig,
  StoryboardBeat,
} from '../types';
import { ExpressionQuiz } from './ExpressionQuiz';
import { FilmPlayer } from './FilmPlayer';

interface VideoStepProps {
  beats: StoryboardBeat[];
  expressions: ExpressionItem[];
  scene: SceneConfig;
  palette: PalettePreset;
  clips: BeatAudioClip[];
  creditName: string;
  isGeneratingAudio: boolean;
  audioProgressLabel: string;
  isCompilingVideo: boolean;
  compileProgressSec: number;
  isSavingPin: boolean;
  isTranslatingKorean?: boolean;
  isBgmEnabled?: boolean;
  hasEditedScript?: boolean;
  errorMessage: string | null;
  onToggleBgm?: (enabled: boolean) => void;
  onRequestKoreanTranslation?: () => void;
  onRegenerateVoices: () => void;
  onCompileAndFinish: () => void;
  onPinAndFinish: () => void;
  onGoFinalDirectly: () => void;
  onBack: () => void;
}

export function VideoStep({
  beats,
  expressions,
  scene,
  palette,
  clips,
  creditName,
  isGeneratingAudio,
  audioProgressLabel,
  isCompilingVideo,
  compileProgressSec,
  isSavingPin,
  isTranslatingKorean = false,
  isBgmEnabled = true,
  hasEditedScript = false,
  errorMessage,
  onToggleBgm,
  onRequestKoreanTranslation,
  onRegenerateVoices,
  onCompileAndFinish,
  onPinAndFinish,
  onGoFinalDirectly,
  onBack,
}: VideoStepProps) {
  const readyBeats = new Set<BeatId>(clips.map((c) => c.beatId));
  const [showQuiz, setShowQuiz] = useState(false);
  const quizRef = useRef<HTMLDivElement | null>(null);
  const activeStyleOption =
    STYLE_OPTIONS.find((s) => s.id === scene.style) || STYLE_OPTIONS[0];

  const openQuiz = () => {
    setShowQuiz(true);
    setTimeout(() => {
      quizRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 80);
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2 max-w-2xl">
          <h1 className="text-2xl font-bold tracking-tight text-[#1F2933] sm:text-3xl">
            Preview your 30-second animated film
          </h1>
          <p className="text-base leading-relaxed text-[#52606D] sm:text-lg">
            Each beat clip uses your chosen style, locked outfit &amp; colors, natural
            English voice, and burned-in bottom subtitles.
          </p>
          <p className="text-sm font-semibold text-[#1F4E3F]">
            Style: {activeStyleOption.title} · Colors: {palette.name} · Place: {scene.place}
          </p>
        </div>

        <button
          type="button"
          disabled={isGeneratingAudio || isCompilingVideo}
          onClick={onRegenerateVoices}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#DDD7CB] bg-white px-4 py-2 text-sm font-semibold text-[#1F2933] transition-colors hover:bg-[#F1EEE7] disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`h-4 w-4 ${isGeneratingAudio ? 'animate-spin' : ''}`} />
          <span>{hasEditedScript ? 'Update Edited Voice' : 'Reload Fixed Voice'}</span>
        </button>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-2xl border border-[#DC2626]/30 bg-[#FEF2F2] p-4 text-base text-[#991B1B]"
        >
          {errorMessage}
        </div>
      )}

      {/* Voice Generation Progress */}
      {isGeneratingAudio ? (
        <div className="rounded-2xl border border-[#E6E2D8] bg-white p-8 text-center space-y-4">
          <Loader2 className="mx-auto h-10 w-10 animate-spin text-[#2F6B57]" />
          <div className="space-y-1">
            <h2 className="text-xl font-bold text-[#1F2933]">
              Recording natural English voiceover...
            </h2>
            <p className="text-base text-[#52606D]">{audioProgressLabel}</p>
          </div>
          <div className="mx-auto grid max-w-lg grid-cols-4 gap-2 pt-2">
            {beats.map((b) => {
              const done = readyBeats.has(b.id);
              return (
                <div
                  key={b.id}
                  className={`rounded-xl px-2.5 py-2 text-xs font-semibold tabular-nums ${
                    done
                      ? 'bg-[#E8F1ED] text-[#1F4E3F]'
                      : 'bg-[#F3F1EC] text-[#64748B]'
                  }`}
                >
                  {b.timeRange}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <FilmPlayer
            beats={beats}
            expressions={expressions}
            scene={scene}
            palette={palette}
            clips={clips}
            creditName={creditName}
            isTranslatingKorean={isTranslatingKorean}
            isBgmEnabled={isBgmEnabled}
            onToggleBgm={onToggleBgm}
            onRequestKoreanTranslation={onRequestKoreanTranslation}
            onVideoEnded={openQuiz}
            onOpenQuiz={() => (showQuiz ? setShowQuiz(false) : openQuiz())}
          />

          {showQuiz && (
            <div ref={quizRef}>
              <ExpressionQuiz
                expressions={expressions}
                beats={beats}
                onClose={() => setShowQuiz(false)}
              />
            </div>
          )}
        </div>
      )}

      {/* Compilation Progress Banner */}
      {isCompilingVideo && (
        <div className="rounded-2xl border border-[#2F6B57]/30 bg-[#E8F1ED] p-5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 font-semibold text-[#1F4E3F]">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>Exporting unified 30-second video with burned-in subtitles...</span>
            </div>
            <span className="font-mono text-sm font-semibold text-[#1F4E3F] tabular-nums">
              {compileProgressSec.toFixed(1)}s / 30.0s
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/80">
            <div
              className="h-full bg-[#2F6B57] transition-all duration-150"
              style={{ width: `${Math.min(100, (compileProgressSec / 30) * 100)}%` }}
            />
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="button"
          disabled={isCompilingVideo}
          onClick={onBack}
          className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl border border-[#D8D2C5] bg-white px-5 py-3 text-base font-semibold text-[#1F2933] transition-colors hover:bg-[#F1EEE7] disabled:opacity-50 whitespace-nowrap"
        >
          <ArrowLeft className="h-5 w-5" />
          <span>Back to Storyboard</span>
        </button>

        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <button
            type="button"
            disabled={isGeneratingAudio || isCompilingVideo || isSavingPin || clips.length === 0}
            onClick={onPinAndFinish}
            className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl border border-[#2F6B57]/40 bg-[#E8F1ED] px-5 py-3 text-base font-semibold text-[#1F4E3F] transition-colors hover:bg-[#DCEAE3] disabled:opacity-50 whitespace-nowrap"
          >
            {isSavingPin ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <Pin className="h-5 w-5" />
            )}
            <span>Save &amp; Pin Film</span>
          </button>

          <button
            type="button"
            disabled={isGeneratingAudio || isCompilingVideo || clips.length === 0}
            onClick={onGoFinalDirectly}
            className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl border border-[#D8D2C5] bg-white px-5 py-3 text-base font-semibold text-[#1F2933] transition-colors hover:bg-[#F1EEE7] disabled:opacity-50 whitespace-nowrap"
          >
            <span>Go to Final Screen</span>
            <ArrowRight className="h-5 w-5" />
          </button>

          <button
            type="button"
            disabled={isGeneratingAudio || isCompilingVideo || clips.length === 0}
            onClick={onCompileAndFinish}
            className="inline-flex min-h-[54px] items-center justify-center gap-2 rounded-xl bg-[#2F6B57] px-7 py-3 text-base font-semibold text-white transition-colors hover:bg-[#265847] disabled:cursor-not-allowed disabled:bg-[#CBD2D9] disabled:text-[#616E7C] whitespace-nowrap"
          >
            <Film className="h-5 w-5" />
            <span>
              {isCompilingVideo ? 'Rendering 30s Video...' : 'Render & Save 30s Video'}
            </span>
          </button>
        </div>
      </div>
    </section>
  );
}
