import {
  ArrowLeft,
  Check,
  Download,
  FileText,
  Film,
  HelpCircle,
  Languages,
  Loader2,
  Music,
  Pin,
  PinOff,
  RotateCcw,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { COVER_IMAGE_URL, type PalettePreset } from '../constants/presets';
import type {
  BeatAudioClip,
  ExpressionItem,
  SceneConfig,
  StoryboardBeat,
} from '../types';
import { buildSrtContent } from '../utils/videoCompiler';
import { ExpressionQuiz } from './ExpressionQuiz';
import { FilmPlayer } from './FilmPlayer';
import { KoreanOverlay } from './KoreanOverlay';

interface FinalStepProps {
  beats: StoryboardBeat[];
  expressions: ExpressionItem[];
  scene: SceneConfig;
  palette: PalettePreset;
  clips: BeatAudioClip[];
  compiledVideoUrl: string | null;
  compiledMimeType: string;
  isCompilingVideo: boolean;
  compileProgressSec: number;
  creditName: string;
  isCurrentFilmPinned: boolean;
  isSavingPin: boolean;
  isTranslatingKorean?: boolean;
  isBgmEnabled?: boolean;
  compiledHasBgm?: boolean;
  pinnedAt: string | null;
  onToggleBgm?: (enabled: boolean) => void;
  onRequestKoreanTranslation?: () => void;
  onChangeCreditName: (name: string) => void;
  onCompileVideo: () => void;
  onPinFilm: () => void;
  onUnpinFilm: () => void;
  onBack: () => void;
  onStartNewFilm: () => void;
}

export function FinalStep({
  beats,
  expressions,
  scene,
  palette,
  clips,
  compiledVideoUrl,
  compiledMimeType,
  isCompilingVideo,
  compileProgressSec,
  creditName,
  isCurrentFilmPinned,
  isSavingPin,
  isTranslatingKorean = false,
  isBgmEnabled = true,
  compiledHasBgm = true,
  pinnedAt,
  onToggleBgm,
  onRequestKoreanTranslation,
  onChangeCreditName,
  onCompileVideo,
  onPinFilm,
  onUnpinFilm,
  onBack,
  onStartNewFilm,
}: FinalStepProps) {
  const validExpressions = expressions.filter((e) => e.expression.trim().length > 0);
  const fileExt = compiledMimeType.includes('mp4') ? 'mp4' : 'webm';

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const quizRef = useRef<HTMLDivElement | null>(null);
  const [videoTimeSec, setVideoTimeSec] = useState(0);
  const [showKoreanMeaning, setShowKoreanMeaning] = useState(false);
  const [showQuiz, setShowQuiz] = useState(false);

  const activeVideoBeat =
    beats.find((b) => videoTimeSec >= b.startSec && videoTimeSec < b.endSec) ||
    beats[beats.length - 1];

  const openQuiz = () => {
    setShowQuiz(true);
    setTimeout(() => {
      quizRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 80);
  };

  const handleReplayCompiledVideo = () => {
    setShowQuiz(false);
    if (videoRef.current) {
      videoRef.current.currentTime = 0;
      videoRef.current.play().catch(() => undefined);
    }
  };

  const handleDownloadVideo = () => {
    if (!compiledVideoUrl) {
      onCompileVideo();
      return;
    }
    const a = document.createElement('a');
    a.href = compiledVideoUrl;
    a.download = `adversity-short-film.${fileExt}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleDownloadSrt = () => {
    const srt = buildSrtContent(beats);
    const blob = new Blob([srt], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'adversity-subtitles.srt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const formattedPinnedDate = pinnedAt
    ? new Date(pinnedAt).toLocaleString([], {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  return (
    <section className="space-y-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2 max-w-2xl">
          <h1 className="text-2xl font-bold tracking-tight text-[#1F2933] sm:text-3xl">
            {isCurrentFilmPinned
              ? 'Your pinned 30-second film'
              : 'Your 30-second film is ready'}
          </h1>
          <p className="text-base leading-relaxed text-[#52606D] sm:text-lg">
            {isCurrentFilmPinned
              ? 'This film is saved and pinned so it stays fixed whenever you open [adversity].'
              : 'Watch your completed short film with English voice and burned-in subtitles, pin it to keep it fixed, or download it.'}
          </p>
        </div>

        {isCurrentFilmPinned && (
          <div className="inline-flex items-center gap-2 rounded-xl border border-[#2F6B57]/30 bg-[#E8F1ED] px-4 py-2.5 text-sm font-semibold text-[#1F4E3F] self-start sm:self-auto">
            <Pin className="h-4 w-4 shrink-0" />
            <span>
              Pinned{formattedPinnedDate ? ` · ${formattedPinnedDate}` : ''}
            </span>
          </div>
        )}
      </div>

      {/* Main Video Showcase */}
      {compiledVideoUrl ? (
        <div className="space-y-3">
          <div className="relative overflow-hidden rounded-2xl border border-[#E2DDD2] bg-[#1E242B] shadow-sm">
            <video
              ref={videoRef}
              src={compiledVideoUrl}
              poster={COVER_IMAGE_URL}
              controls
              playsInline
              onTimeUpdate={(e) => setVideoTimeSec(e.currentTarget.currentTime)}
              onEnded={openQuiz}
              className="block w-full aspect-video"
            />
            <KoreanOverlay
              beat={activeVideoBeat}
              expressions={expressions}
              visible={showKoreanMeaning && videoTimeSec >= 1.1}
              hasBottomControls
              isTranslating={isTranslatingKorean}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E6E2D8] bg-white px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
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
                className={`inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border px-4 py-2 text-sm sm:text-base font-semibold transition-colors whitespace-nowrap ${
                  showKoreanMeaning
                    ? 'border-[#2F6B57] bg-[#E8F1ED] text-[#1F4E3F]'
                    : 'border-[#DDD7CB] bg-[#F8F6F1] text-[#1F2933] hover:bg-[#EFECE4]'
                }`}
              >
                <Languages className="h-4 w-4" />
                <span>{showKoreanMeaning ? '한국어 해석 ON' : '한국어 해석 OFF'}</span>
              </button>

              <button
                type="button"
                onClick={() => (showQuiz ? setShowQuiz(false) : openQuiz())}
                className={`inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border px-4 py-2 text-sm sm:text-base font-semibold transition-colors whitespace-nowrap ${
                  showQuiz
                    ? 'border-[#2F6B57] bg-[#E8F1ED] text-[#1F4E3F]'
                    : 'border-[#DDD7CB] bg-[#F8F6F1] text-[#1F2933] hover:bg-[#EFECE4]'
                }`}
              >
                <HelpCircle className="h-4 w-4" />
                <span>필수 표현 퀴즈 (3문제)</span>
              </button>

              {!compiledHasBgm && isBgmEnabled && (
                <button
                  type="button"
                  disabled={isCompilingVideo || clips.length === 0}
                  onClick={onCompileVideo}
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-[#2F6B57]/40 bg-[#E8F1ED] px-4 py-2 text-sm sm:text-base font-semibold text-[#1F4E3F] transition-colors hover:bg-[#DCEAE3] disabled:opacity-50 whitespace-nowrap"
                >
                  <Music className="h-4 w-4" />
                  <span>{isCompilingVideo ? '배경음악 입히는 중...' : '배경음악 넣어 영상 다시 저장'}</span>
                </button>
              )}
            </div>

            {activeVideoBeat && (
              <div className="text-sm text-[#52606D] tabular-nums">
                <span className="font-semibold text-[#1F2933]">
                  {activeVideoBeat.timeRange} · {activeVideoBeat.label}
                </span>
              </div>
            )}
          </div>
        </div>
      ) : (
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
      )}

      {/* End-of-Video Quiz */}
      {showQuiz && (
        <div ref={quizRef}>
          <ExpressionQuiz
            expressions={expressions}
            beats={beats}
            onReplayVideo={compiledVideoUrl ? handleReplayCompiledVideo : undefined}
            onClose={() => setShowQuiz(false)}
          />
        </div>
      )}

      {/* Render Progress when compiling on Final Screen */}
      {isCompilingVideo && (
        <div className="rounded-2xl border border-[#2F6B57]/30 bg-[#E8F1ED] p-5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 font-semibold text-[#1F4E3F]">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>Preparing downloadable video file...</span>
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

      {/* Download, Pin & Credit Bar */}
      <div className="rounded-2xl border border-[#E6E2D8] bg-white p-5 sm:p-6 space-y-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            {isCurrentFilmPinned ? (
              <div className="inline-flex min-h-[54px] items-center justify-between gap-3 rounded-xl border border-[#2F6B57]/30 bg-[#E8F1ED] px-5 py-2.5 text-base font-semibold text-[#1F4E3F]">
                <span className="inline-flex items-center gap-2">
                  <Check className="h-5 w-5 shrink-0" />
                  <span>Saved &amp; Pinned</span>
                </span>
                <button
                  type="button"
                  disabled={isSavingPin}
                  onClick={onUnpinFilm}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#2F6B57]/30 bg-white px-3 py-1.5 text-sm font-semibold text-[#1F2933] transition-colors hover:bg-[#F8F6F1] disabled:opacity-50"
                >
                  <PinOff className="h-4 w-4" />
                  <span>Unpin</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={isSavingPin || isCompilingVideo || clips.length === 0}
                onClick={onPinFilm}
                className="inline-flex min-h-[54px] items-center justify-center gap-2 rounded-xl bg-[#2F6B57] px-6 py-3 text-base font-semibold text-white transition-colors hover:bg-[#265847] disabled:opacity-50 whitespace-nowrap"
              >
                {isSavingPin ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <Pin className="h-5 w-5" />
                )}
                <span>{isSavingPin ? 'Saving & Pinning...' : 'Save & Pin This Film'}</span>
              </button>
            )}

            <button
              type="button"
              disabled={isCompilingVideo}
              onClick={handleDownloadVideo}
              className={`inline-flex min-h-[54px] items-center justify-center gap-2 rounded-xl px-6 py-3 text-base font-semibold transition-colors disabled:opacity-50 whitespace-nowrap ${
                isCurrentFilmPinned
                  ? 'bg-[#2F6B57] text-white hover:bg-[#265847]'
                  : 'border border-[#D8D2C5] bg-[#FAF9F6] text-[#1F2933] hover:bg-[#EFECE4]'
              }`}
            >
              {compiledVideoUrl ? (
                <>
                  <Download className="h-5 w-5" />
                  <span>Download 30s Video</span>
                </>
              ) : (
                <>
                  <Film className="h-5 w-5" />
                  <span>
                    {isCompilingVideo
                      ? 'Rendering Video File...'
                      : 'Render & Download 30s Video'}
                  </span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleDownloadSrt}
              className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl border border-[#D8D2C5] bg-[#FAF9F6] px-5 py-3 text-base font-semibold text-[#1F2933] transition-colors hover:bg-[#EFECE4] whitespace-nowrap"
            >
              <FileText className="h-5 w-5" />
              <span>Download Subtitles (.srt)</span>
            </button>
          </div>
        </div>

        {/* Required Film Credit */}
        <div className="flex flex-col gap-3 border-t border-[#EFECE4] pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-base font-semibold text-[#1F2933]">
            Made with Google AI Studio · Script by [{creditName || 'Minseo Seo'}]
          </p>

          <div className="flex items-center gap-2">
            <label
              htmlFor="credit-author"
              className="text-sm text-[#52606D] whitespace-nowrap"
            >
              Script author:
            </label>
            <input
              id="credit-author"
              type="text"
              value={creditName}
              onChange={(e) => onChangeCreditName(e.target.value)}
              className="min-h-[40px] w-40 rounded-lg border border-[#D8D2C5] bg-[#FAF9F6] px-3 py-1 text-sm font-medium text-[#1F2933] focus:border-[#2F6B57] focus:bg-white focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Expression Study Recap */}
      <div className="rounded-2xl border border-[#E6E2D8] bg-white p-5 sm:p-6 space-y-4">
        <h2 className="text-lg font-bold text-[#1F2933]">
          Movie expressions featured in this film
        </h2>
        <div className="divide-y divide-[#EFECE4]">
          {validExpressions.map((item) => (
            <div
              key={item.id}
              className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <span className="text-base font-semibold text-[#1F2933]">
                {item.expression}
              </span>
              <div className="flex items-center gap-2 text-sm sm:text-base text-[#52606D]">
                <span>{item.koreanMeaning}</span>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-[#2F6B57]">{item.movie}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Navigation */}
      <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl border border-[#D8D2C5] bg-white px-5 py-3 text-base font-semibold text-[#1F2933] transition-colors hover:bg-[#F1EEE7] whitespace-nowrap"
        >
          <ArrowLeft className="h-5 w-5" />
          <span>Back to Video Editor</span>
        </button>

        <button
          type="button"
          onClick={onStartNewFilm}
          className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl border border-[#D8D2C5] bg-white px-5 py-3 text-base font-semibold text-[#1F2933] transition-colors hover:bg-[#F1EEE7] whitespace-nowrap"
        >
          <RotateCcw className="h-5 w-5" />
          <span>Create Another Film</span>
        </button>
      </div>
    </section>
  );
}
