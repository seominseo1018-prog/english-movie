import { AlertTriangle, ArrowRight, Pin, Plus, RotateCcw, Trash2 } from 'lucide-react';
import type { ExpressionItem } from '../types';
import { validateInputExpressions } from '../utils/expressionUtils';

interface ExpressionsStepProps {
  expressions: ExpressionItem[];
  hasPinnedFilm: boolean;
  onOpenPinnedFilm: () => void;
  onChange: (next: ExpressionItem[]) => void;
  onLoadSample: () => void;
  onNext: () => void;
}

export function ExpressionsStep({
  expressions,
  hasPinnedFilm,
  onOpenPinnedFilm,
  onChange,
  onLoadSample,
  onNext,
}: ExpressionsStepProps) {
  const { validItems, uniqueMovies, hasEnoughExpressions, hasEnoughMovies, isValid } =
    validateInputExpressions(expressions);

  const handleUpdate = (
    id: string,
    field: keyof Omit<ExpressionItem, 'id'>,
    value: string,
  ) => {
    onChange(
      expressions.map((item) => (item.id === id ? { ...item, [field]: value } : item)),
    );
  };

  const handleAdd = () => {
    onChange([
      ...expressions,
      {
        id: `exp-${Date.now()}`,
        expression: '',
        koreanMeaning: '',
        movie: '',
      },
    ]);
  };

  const handleRemove = (id: string) => {
    if (expressions.length <= 1) return;
    onChange(expressions.filter((item) => item.id !== id));
  };

  return (
    <section className="space-y-6">
      {/* Intro & Summary */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2 max-w-2xl">
          <h1 className="text-2xl font-bold tracking-tight text-[#1F2933] sm:text-3xl">
            Collect your movie English expressions
          </h1>
          <p className="text-base leading-relaxed text-[#52606D] sm:text-lg">
            Add at least 5 expressions from 2 or more movies. We will weave every phrase
            exactly as you typed it into a 30-second animated short film.
          </p>
        </div>

        <div className="flex items-center gap-4 text-sm text-[#52606D] shrink-0">
          <span className="tabular-nums font-medium text-[#1F2933]">
            {validItems.length} / 5+ expressions
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums font-medium text-[#1F2933]">
            {uniqueMovies.length} / 2+ movies
          </span>
          <button
            type="button"
            onClick={onLoadSample}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#DDD7CB] bg-white px-3.5 py-2 text-sm font-medium text-[#1F2933] transition-colors hover:bg-[#F1EEE7] whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Load Sample</span>
          </button>
        </div>
      </div>

      {/* Pinned Film Quick Resume */}
      {hasPinnedFilm && (
        <div className="flex flex-col gap-3 rounded-2xl border border-[#2F6B57]/30 bg-[#E8F1ED] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5 text-sm sm:text-base font-medium text-[#1F4E3F]">
            <Pin className="h-4 w-4 shrink-0" />
            <span>Your pinned 30-second film is saved and locked.</span>
          </div>
          <button
            type="button"
            onClick={onOpenPinnedFilm}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#2F6B57] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#265847] whitespace-nowrap shrink-0"
          >
            <span>Open Pinned Film</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Validation Warning Banner */}
      {!isValid && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-[#D97706]/40 bg-[#FEF7EC] p-4 text-[#7C2D12]"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#B45309]" />
          <div className="space-y-1 text-base">
            <p className="font-semibold">Almost ready to continue</p>
            <ul className="list-disc pl-5 text-sm sm:text-base space-y-0.5">
              {!hasEnoughExpressions && (
                <li>
                  Please enter at least <strong>5 expressions</strong> with their source
                  movie ({5 - validItems.length} more needed).
                </li>
              )}
              {!hasEnoughMovies && (
                <li>
                  Please include expressions from at least{' '}
                  <strong>2 different movies</strong> (currently {uniqueMovies.length}{' '}
                  movie).
                </li>
              )}
            </ul>
          </div>
        </div>
      )}

      {/* Expression Cards */}
      <div className="space-y-4">
        {expressions.map((item, idx) => (
          <div
            key={item.id}
            className="rounded-2xl border border-[#E6E2D8] bg-white p-4 sm:p-5 transition-colors focus-within:border-[#2F6B57]"
          >
            <div className="mb-3 flex items-center justify-between gap-3">
              <span className="text-sm font-semibold text-[#52606D] tabular-nums">
                Expression {idx + 1}
              </span>
              {expressions.length > 1 && (
                <button
                  type="button"
                  onClick={() => handleRemove(item.id)}
                  aria-label={`Remove expression ${idx + 1}`}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#64748B] transition-colors hover:bg-[#FEE2E2]/60 hover:text-[#B91C1C]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="lg:col-span-5">
                <label
                  htmlFor={`expr-${item.id}`}
                  className="mb-1.5 block text-sm font-semibold text-[#1F2933]"
                >
                  English expression
                </label>
                <input
                  id={`expr-${item.id}`}
                  type="text"
                  value={item.expression}
                  onChange={(e) => handleUpdate(item.id, 'expression', e.target.value)}
                  placeholder="e.g., I totally messed up."
                  className="w-full min-h-[48px] rounded-xl border border-[#D8D2C5] bg-[#FAF9F6] px-4 py-2.5 text-base font-medium text-[#1F2933] placeholder:text-[#9AA5B1] focus:border-[#2F6B57] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="lg:col-span-4">
                <label
                  htmlFor={`kr-${item.id}`}
                  className="mb-1.5 block text-sm font-semibold text-[#1F2933]"
                >
                  Korean meaning
                </label>
                <input
                  id={`kr-${item.id}`}
                  type="text"
                  value={item.koreanMeaning}
                  onChange={(e) =>
                    handleUpdate(item.id, 'koreanMeaning', e.target.value)
                  }
                  placeholder="e.g., 완전히 망쳤어."
                  className="w-full min-h-[48px] rounded-xl border border-[#D8D2C5] bg-[#FAF9F6] px-4 py-2.5 text-base text-[#1F2933] placeholder:text-[#9AA5B1] focus:border-[#2F6B57] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="lg:col-span-3">
                <label
                  htmlFor={`movie-${item.id}`}
                  className="mb-1.5 block text-sm font-semibold text-[#1F2933]"
                >
                  Source movie
                </label>
                <input
                  id={`movie-${item.id}`}
                  type="text"
                  value={item.movie}
                  onChange={(e) => handleUpdate(item.id, 'movie', e.target.value)}
                  placeholder="e.g., Inside out 2"
                  className="w-full min-h-[48px] rounded-xl border border-[#D8D2C5] bg-[#FAF9F6] px-4 py-2.5 text-base text-[#1F2933] placeholder:text-[#9AA5B1] focus:border-[#2F6B57] focus:bg-white focus:outline-none"
                />
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Bottom Action Bar */}
      <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="button"
          onClick={handleAdd}
          className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl border border-[#D8D2C5] bg-white px-5 py-3 text-base font-semibold text-[#1F2933] transition-colors hover:bg-[#F1EEE7] whitespace-nowrap"
        >
          <Plus className="h-5 w-5" />
          <span>Add Expression</span>
        </button>

        <button
          type="button"
          disabled={!isValid}
          onClick={onNext}
          className="inline-flex min-h-[54px] items-center justify-center gap-2 rounded-xl bg-[#2F6B57] px-7 py-3 text-base font-semibold text-white transition-colors hover:bg-[#265847] disabled:cursor-not-allowed disabled:bg-[#CBD2D9] disabled:text-[#616E7C] whitespace-nowrap"
        >
          <span>Next: Set Scene &amp; Style</span>
          <ArrowRight className="h-5 w-5" />
        </button>
      </div>
    </section>
  );
}
