import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Lock,
  Pencil,
  RotateCcw,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { FIXED_STORYBOARD_BEATS } from '../constants/presets';
import type { BeatId, ExpressionItem, StoryboardBeat } from '../types';
import {
  countTotalSubtitleWords,
  countWords,
  findMatchedExpressions,
} from '../utils/expressionUtils';
import { HighlightedText } from './HighlightedText';

export interface BeatEditPatch {
  sceneDescription: string;
  englishLines: string;
  subtitles: string;
  koreanTranslation?: string;
}

interface StoryboardStepProps {
  beats: StoryboardBeat[];
  expressions: ExpressionItem[];
  protagonistName: string;
  errorMessage: string | null;
  onEditBeat: (beatId: BeatId, patch: BeatEditPatch) => void;
  onResetBeat: (beatId: BeatId) => void;
  onResetAllBeats: () => void;
  onBack: () => void;
  onNext: () => void;
}

function isBeatModifiedFromFixed(beat: StoryboardBeat): boolean {
  const fixed = FIXED_STORYBOARD_BEATS.find((f) => f.id === beat.id);
  if (!fixed) return false;
  return (
    beat.subtitles.trim() !== fixed.subtitles.trim() ||
    beat.sceneDescription.trim() !== fixed.sceneDescription.trim() ||
    (beat.koreanTranslation || '').trim() !== (fixed.koreanTranslation || '').trim()
  );
}

export function StoryboardStep({
  beats,
  expressions,
  protagonistName,
  errorMessage,
  onEditBeat,
  onResetBeat,
  onResetAllBeats,
  onBack,
  onNext,
}: StoryboardStepProps) {
  const totalWords = countTotalSubtitleWords(beats);
  const wordCountInRange = totalWords >= 60 && totalWords <= 70;
  const { matchedIds, missing } = findMatchedExpressions(beats, expressions);
  const validExpressions = expressions.filter((e) => e.expression.trim().length > 0);
  const isAnyBeatEdited = beats.some(isBeatModifiedFromFixed);

  const [editingBeatId, setEditingBeatId] = useState<BeatId | null>(null);
  const [draftSubtitles, setDraftSubtitles] = useState('');
  const [draftKorean, setDraftKorean] = useState('');
  const [draftSceneDesc, setDraftSceneDesc] = useState('');

  const startEditing = (beat: StoryboardBeat) => {
    setEditingBeatId(beat.id);
    setDraftSubtitles(beat.subtitles);
    setDraftKorean(beat.koreanTranslation || '');
    setDraftSceneDesc(beat.sceneDescription);
  };

  const cancelEditing = () => {
    setEditingBeatId(null);
  };

  const saveEditing = (beat: StoryboardBeat) => {
    const cleanSub = draftSubtitles.replace(/\s+/g, ' ').trim();
    if (!cleanSub) return;

    const cleanSceneDesc = draftSceneDesc.trim() || beat.sceneDescription;
    const speaker = protagonistName.trim() || 'Jiwoo';
    const nextEnglishLines = `${speaker}: ${cleanSub}`;

    const subtitlesChanged = cleanSub !== beat.subtitles.trim();
    const koreanManuallyChanged =
      draftKorean.trim() !== (beat.koreanTranslation || '').trim();

    // If English line changed and user didn't also customize Korean translation,
    // leave koreanTranslation undefined so App.tsx auto-translates the updated line.
    const nextKorean = koreanManuallyChanged
      ? draftKorean.trim() || undefined
      : subtitlesChanged
        ? undefined
        : beat.koreanTranslation;

    onEditBeat(beat.id, {
      subtitles: cleanSub,
      englishLines: nextEnglishLines,
      sceneDescription: cleanSceneDesc,
      koreanTranslation: nextKorean,
    });
    setEditingBeatId(null);
  };

  return (
    <section className="space-y-6">
      {/* Header & Metrics */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-2 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#2F6B57]/30 bg-[#E8F1ED] px-3 py-1 text-xs font-semibold text-[#1F4E3F]">
              <Lock className="h-3.5 w-3.5" />
              <span>
                {isAnyBeatEdited
                  ? '사용자 수정 대본 적용됨 (고정 대본 복원 가능)'
                  : '고정 대본 기본 적용 · 원하면 각 장면에서 대본 수정 가능'}
              </span>
            </div>

            {isAnyBeatEdited && (
              <button
                type="button"
                onClick={() => {
                  setEditingBeatId(null);
                  onResetAllBeats();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8D2C5] bg-white px-3 py-1 text-xs font-semibold text-[#1F2933] transition-colors hover:bg-[#F1EEE7]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>기본 고정 대본으로 복원</span>
              </button>
            )}
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1F2933] sm:text-3xl">
            30-second storyboard
          </h1>
          <p className="text-base leading-relaxed text-[#52606D] sm:text-lg">
            Default lines stay fixed across new films. If you want to change any line,
            click <strong>Edit</strong> on a beat card — edited beats automatically update
            subtitles and English voice.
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
          Expression check (case-insensitive match)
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
              `Missing expression(s): ${missing.map((m) => `"${m.expression}"`).join(', ')}. `}
            {!wordCountInRange &&
              `Total subtitles are currently ${totalWords} words — edit a beat to stay near 60–70 words.`}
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
        {beats.map((beat) => {
          const beatWords = countWords(beat.subtitles);
          const isEditing = editingBeatId === beat.id;
          const isModified = isBeatModifiedFromFixed(beat);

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

                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                        isModified
                          ? 'bg-[#FEF3C7] text-[#92400E]'
                          : 'bg-[#F3F1EC] text-[#52606D]'
                      }`}
                    >
                      {isModified ? (
                        <>
                          <Pencil className="h-3 w-3" />
                          <span>Edited</span>
                        </>
                      ) : (
                        <>
                          <Lock className="h-3.5 w-3.5 text-[#2F6B57]" />
                          <span>Fixed</span>
                        </>
                      )}
                    </span>

                    {isModified && !isEditing && (
                      <button
                        type="button"
                        onClick={() => onResetBeat(beat.id)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#DDD7CB] bg-white px-2.5 py-1 text-xs font-semibold text-[#52606D] transition-colors hover:bg-[#F3F1EC] hover:text-[#1F2933]"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>복원</span>
                      </button>
                    )}

                    {!isEditing && (
                      <button
                        type="button"
                        onClick={() => startEditing(beat)}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#DDD7CB] bg-[#FAF9F6] px-3 py-1 text-xs font-semibold text-[#1F2933] transition-colors hover:bg-[#EFECE4]"
                      >
                        <Pencil className="h-3.5 w-3.5 text-[#2F6B57]" />
                        <span>대본 수정</span>
                      </button>
                    )}
                  </div>
                </div>

                {isEditing ? (
                  <div className="space-y-4">
                    <div>
                      <div className="mb-1 flex items-center justify-between">
                        <label
                          htmlFor={`edit-subtitles-${beat.id}`}
                          className="text-xs font-semibold tracking-wide text-[#52606D]"
                        >
                          English subtitles &amp; spoken voice
                        </label>
                        <span className="text-xs font-mono text-[#52606D] tabular-nums">
                          {countWords(draftSubtitles)} words
                        </span>
                      </div>
                      <textarea
                        id={`edit-subtitles-${beat.id}`}
                        rows={3}
                        value={draftSubtitles}
                        onChange={(e) => setDraftSubtitles(e.target.value)}
                        className="w-full rounded-xl border border-[#2F6B57]/50 bg-[#FAF9F6] px-3.5 py-2.5 font-serif text-base leading-relaxed text-[#1F2933] focus:border-[#2F6B57] focus:bg-white focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor={`edit-korean-${beat.id}`}
                        className="mb-1 block text-xs font-semibold tracking-wide text-[#52606D]"
                      >
                        한국어 해석 (영어 대사를 고치면 자동 번역됩니다)
                      </label>
                      <textarea
                        id={`edit-korean-${beat.id}`}
                        rows={2}
                        value={draftKorean}
                        onChange={(e) => setDraftKorean(e.target.value)}
                        placeholder="직접 입력하거나 비워두면 자동 번역됩니다"
                        className="w-full rounded-xl border border-[#D8D2C5] bg-[#FAF9F6] px-3.5 py-2 text-sm leading-relaxed text-[#1F2933] focus:border-[#2F6B57] focus:bg-white focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor={`edit-scene-${beat.id}`}
                        className="mb-1 block text-xs font-semibold tracking-wide text-[#52606D]"
                      >
                        Scene description
                      </label>
                      <textarea
                        id={`edit-scene-${beat.id}`}
                        rows={2}
                        value={draftSceneDesc}
                        onChange={(e) => setDraftSceneDesc(e.target.value)}
                        className="w-full rounded-xl border border-[#D8D2C5] bg-[#FAF9F6] px-3.5 py-2 text-sm leading-relaxed text-[#334E68] focus:border-[#2F6B57] focus:bg-white focus:outline-none"
                      />
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={cancelEditing}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#D8D2C5] bg-white px-4 py-2 text-sm font-semibold text-[#52606D] transition-colors hover:bg-[#F3F1EC]"
                      >
                        <X className="h-4 w-4" />
                        <span>취소</span>
                      </button>
                      <button
                        type="button"
                        disabled={draftSubtitles.trim().length === 0}
                        onClick={() => saveEditing(beat)}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#2F6B57] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#265847] disabled:opacity-50"
                      >
                        <Check className="h-4 w-4" />
                        <span>저장</span>
                      </button>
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

                    <div className="rounded-xl bg-[#F8F6F1] p-3.5 space-y-1.5">
                      <div className="text-xs font-semibold tracking-wide text-[#64748B]">
                        Burned-in subtitles (exact voice)
                      </div>
                      <p className="font-serif text-base font-medium leading-relaxed text-[#1F2933]">
                        “
                        <HighlightedText
                          text={beat.subtitles}
                          expressions={validExpressions}
                        />
                        ”
                      </p>
                      {beat.koreanTranslation && (
                        <p className="text-sm text-[#52606D]">
                          {beat.koreanTranslation}
                        </p>
                      )}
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
