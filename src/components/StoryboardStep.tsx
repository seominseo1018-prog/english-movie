import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { useState } from 'react';
import type { BeatId, ExpressionItem, StoryboardBeat } from '../types';
import {
  countTotalSubtitleWords,
  countWords,
  findMatchedExpressions,
} from '../utils/expressionUtils';
import { HighlightedText } from './HighlightedText';

interface StoryboardStepProps {
  beats: StoryboardBeat[];
  expressions: ExpressionItem[];
  regeneratingBeatId: BeatId | null;
  errorMessage: string | null;
  onUpdateBeat: (beatId: BeatId, patch: Partial<StoryboardBeat>) => void;
  onSwapBeats: (indexA: number, indexB: number) => void;
  onRegenerateBeat: (beatId: BeatId) => void;
  onBack: () => void;
  onNext: () => void;
}

export function StoryboardStep({
  beats,
  expressions,
  regeneratingBeatId,
  errorMessage,
  onUpdateBeat,
  onSwapBeats,
  onRegenerateBeat,
  onBack,
  onNext,
}: StoryboardStepProps) {
  const [editingBeatId, setEditingBeatId] = useState<BeatId | null>(null);

  const totalWords = countTotalSubtitleWords(beats);
  const wordCountInRange = totalWords >= 60 && totalWords <= 70;
  const { matchedIds, missing } = findMatchedExpressions(beats, expressions);
  const validExpressions = expressions.filter((e) => e.expression.trim().length > 0);

  return (
    <section className="space-y-6">
      {/* Header & Metrics */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-2 max-w-2xl">
          <h1 className="text-2xl font-bold tracking-tight text-[#1F2933] sm:text-3xl">
            30-second storyboard
          </h1>
          <p className="text-base leading-relaxed text-[#52606D] sm:text-lg">
            Review the 4 beats below. Every expression you added is highlighted. You can
            edit any text directly or regenerate a single beat.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm sm:text-base text-[#52606D]">
          <span
            className={`font-semibold tabular-nums ${
              wordCountInRange ? 'text-[#1F4E3F]' : 'text-[#B45309]'
            }`}
          >
            {totalWords} words (target 60–70)
          </span>
          <span aria-hidden="true">·</span>
          <span
            className={`font-semibold tabular-nums ${
              missing.length === 0 ? 'text-[#1F4E3F]' : 'text-[#B45309]'
            }`}
          >
            {matchedIds.size} / {validExpressions.length} expressions matched
          </span>
        </div>
      </div>

      {/* Expression Coverage Line */}
      <div className="rounded-2xl border border-[#E6E2D8] bg-white p-4 sm:p-5 space-y-2">
        <div className="text-sm font-semibold text-[#52606D]">
          Expression check (verbatim match)
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-base">
          {validExpressions.map((expr) => {
            const matched = matchedIds.has(expr.id);
            return (
              <div key={expr.id} className="inline-flex items-center gap-1.5">
                {matched ? (
                  <CheckCircle2 className="h-4 w-4 text-[#2F6B57] shrink-0" />
                ) : (
                  <AlertTriangle className="h-4 w-4 text-[#B45309] shrink-0" />
                )}
                <span
                  className={
                    matched
                      ? 'font-medium text-[#1F2933]'
                      : 'font-semibold text-[#B45309] underline decoration-dashed'
                  }
                >
                  {expr.expression}
                </span>
              </div>
            );
          })}
        </div>
        {(!wordCountInRange || missing.length > 0) && (
          <p className="pt-1 text-sm text-[#92400E]">
            {missing.length > 0 &&
              `Missing exact expression(s): ${missing.map((m) => `"${m.expression}"`).join(', ')}. `}
            {!wordCountInRange &&
              `Total subtitles are currently ${totalWords} words — edit or regenerate a beat to stay near 60–70 words.`}
          </p>
        )}
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-2xl border border-[#DC2626]/30 bg-[#FEF2F2] p-4 text-base text-[#991B1B]"
        >
          {errorMessage}
        </div>
      )}

      {/* 4 Beat Cards */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {beats.map((beat, idx) => {
          const isEditing = editingBeatId === beat.id;
          const isRegenerating = regeneratingBeatId === beat.id;
          const beatWords = countWords(beat.subtitles);

          return (
            <article
              key={beat.id}
              className="flex flex-col justify-between rounded-2xl border border-[#E6E2D8] bg-white p-5 sm:p-6 space-y-5"
            >
              <div className="space-y-4">
                {/* Card Header */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFECE4] pb-3">
                  <div>
                    <div className="text-sm font-mono text-[#52606D] tabular-nums">
                      {beat.timeRange} · {beatWords} words
                    </div>
                    <h2 className="text-xl font-bold text-[#1F2933]">{beat.label}</h2>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => onSwapBeats(idx, idx - 1)}
                      aria-label={`Move ${beat.label} earlier`}
                      title="Move to earlier slot"
                      className="inline-flex min-h-[44px] min-w-[40px] items-center justify-center rounded-xl border border-[#DDD7CB] bg-[#FAF9F6] text-[#1F2933] transition-colors hover:bg-[#EFECE4] disabled:opacity-35"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === beats.length - 1}
                      onClick={() => onSwapBeats(idx, idx + 1)}
                      aria-label={`Move ${beat.label} later`}
                      title="Move to later slot"
                      className="inline-flex min-h-[44px] min-w-[40px] items-center justify-center rounded-xl border border-[#DDD7CB] bg-[#FAF9F6] text-[#1F2933] transition-colors hover:bg-[#EFECE4] disabled:opacity-35"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setEditingBeatId(isEditing ? null : beat.id)
                      }
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#DDD7CB] bg-[#FAF9F6] px-3.5 py-2 text-sm font-semibold text-[#1F2933] transition-colors hover:bg-[#EFECE4] whitespace-nowrap"
                    >
                      <Edit3 className="h-4 w-4" />
                      <span>{isEditing ? 'Done' : 'Edit'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={regeneratingBeatId !== null}
                      onClick={() => onRegenerateBeat(beat.id)}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#DDD7CB] bg-white px-3.5 py-2 text-sm font-semibold text-[#2F6B57] transition-colors hover:bg-[#E8F1ED] disabled:opacity-50 whitespace-nowrap"
                    >
                      {isRegenerating ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <RefreshCw className="h-4 w-4" />
                      )}
                      <span>{isRegenerating ? 'Rewriting...' : 'Regenerate'}</span>
                    </button>
                  </div>
                </div>

                {isEditing ? (
                  <div className="space-y-4">
                    <div>
                      <label className="mb-1.5 block text-sm font-semibold text-[#1F2933]">
                        Scene description
                      </label>
                      <textarea
                        rows={2}
                        value={beat.sceneDescription}
                        onChange={(e) =>
                          onUpdateBeat(beat.id, { sceneDescription: e.target.value })
                        }
                        className="w-full rounded-xl border border-[#D8D2C5] bg-[#FAF9F6] px-3.5 py-2.5 text-base text-[#1F2933] focus:border-[#2F6B57] focus:bg-white focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-sm font-semibold text-[#1F2933]">
                        English lines
                      </label>
                      <textarea
                        rows={2}
                        value={beat.englishLines}
                        onChange={(e) =>
                          onUpdateBeat(beat.id, { englishLines: e.target.value })
                        }
                        className="w-full rounded-xl border border-[#D8D2C5] bg-[#FAF9F6] px-3.5 py-2.5 text-base text-[#1F2933] focus:border-[#2F6B57] focus:bg-white focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-sm font-semibold text-[#1F2933]">
                        Spoken subtitles (exact voice words)
                      </label>
                      <textarea
                        rows={2}
                        value={beat.subtitles}
                        onChange={(e) =>
                          onUpdateBeat(beat.id, { subtitles: e.target.value })
                        }
                        className="w-full rounded-xl border border-[#D8D2C5] bg-[#FAF9F6] px-3.5 py-2.5 text-base text-[#1F2933] focus:border-[#2F6B57] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div>
                      <div className="text-xs font-semibold tracking-wide text-[#64748B]">
                        Scene description
                      </div>
                      <p className="mt-1 text-base leading-relaxed text-[#334E68]">
                        {beat.sceneDescription}
                      </p>
                    </div>

                    <div>
                      <div className="text-xs font-semibold tracking-wide text-[#64748B]">
                        English lines
                      </div>
                      <p className="mt-1 whitespace-pre-line text-base font-medium leading-relaxed text-[#1F2933]">
                        <HighlightedText
                          text={beat.englishLines}
                          expressions={validExpressions}
                        />
                      </p>
                    </div>

                    <div className="rounded-xl bg-[#F8F6F1] p-3.5">
                      <div className="text-xs font-semibold tracking-wide text-[#64748B]">
                        Burned-in subtitles
                      </div>
                      <p className="mt-1 font-serif text-base font-medium leading-relaxed text-[#1F2933]">
                        “
                        <HighlightedText
                          text={beat.subtitles}
                          expressions={validExpressions}
                        />
                        ”
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {/* Bottom Actions */}
      <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl border border-[#D8D2C5] bg-white px-5 py-3 text-base font-semibold text-[#1F2933] transition-colors hover:bg-[#F1EEE7] whitespace-nowrap"
        >
          <ArrowLeft className="h-5 w-5" />
          <span>Back to Scene &amp; Style</span>
        </button>

        <button
          type="button"
          onClick={onNext}
          className="inline-flex min-h-[54px] items-center justify-center gap-2 rounded-xl bg-[#2F6B57] px-7 py-3 text-base font-semibold text-white transition-colors hover:bg-[#265847] whitespace-nowrap"
        >
          <span>Create 30s Video &amp; Voice</span>
          <ArrowRight className="h-5 w-5" />
        </button>
      </div>
    </section>
  );
}
