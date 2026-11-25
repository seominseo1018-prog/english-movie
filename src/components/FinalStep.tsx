import {
  ArrowLeft,
  Download,
  FileText,
  Film,
  Loader2,
  RotateCcw,
} from 'lucide-react';
import type { PalettePreset } from '../constants/presets';
import type {
  BeatAudioClip,
  ExpressionItem,
  SceneConfig,
  StoryboardBeat,
} from '../types';
import { buildSrtContent } from '../utils/videoCompiler';
import { FilmPlayer } from './FilmPlayer';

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
  onChangeCreditName: (name: string) => void;
  onCompileVideo: () => void;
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
  onChangeCreditName,
  onCompileVideo,
  onBack,
  onStartNewFilm,
}: FinalStepProps) {
  const validExpressions = expressions.filter((e) => e.expression.trim().length > 0);
  const fileExt = compiledMimeType.includes('mp4') ? 'mp4' : 'webm';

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

  return (
    <section className="space-y-8">
      <div className="space-y-2 max-w-2xl">
        <h1 className="text-2xl font-bold tracking-tight text-[#1F2933] sm:text-3xl">
          Your 30-second film is ready
        </h1>
        <p className="text-base leading-relaxed text-[#52606D] sm:text-lg">
          Watch your completed short film with English voice and burned-in subtitles,
          then download it to review anytime.
        </p>
      </div>

      {/* Main Video Showcase */}
      {compiledVideoUrl ? (
        <div className="overflow-hidden rounded-2xl border border-[#E2DDD2] bg-[#1E242B] shadow-sm">
          <video
            src={compiledVideoUrl}
            controls
            playsInline
            className="block w-full aspect-video"
          />
        </div>
      ) : (
        <FilmPlayer
          beats={beats}
          scene={scene}
          palette={palette}
          clips={clips}
          creditName={creditName}
        />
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

      {/* Download & Credit Bar */}
      <div className="rounded-2xl border border-[#E6E2D8] bg-white p-5 sm:p-6 space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <button
              type="button"
              disabled={isCompilingVideo}
              onClick={handleDownloadVideo}
              className="inline-flex min-h-[54px] items-center justify-center gap-2 rounded-xl bg-[#2F6B57] px-7 py-3 text-base font-semibold text-white transition-colors hover:bg-[#265847] disabled:opacity-50 whitespace-nowrap"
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
