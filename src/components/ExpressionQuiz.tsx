import { Award, CheckCircle2, HelpCircle, RotateCcw, XCircle } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ExpressionItem, StoryboardBeat } from '../types';

interface QuizQuestion {
  id: string;
  expression: string;
  movie: string;
  contextLine: string;
  correctMeaning: string;
  choices: string[];
}

interface ExpressionQuizProps {
  expressions: ExpressionItem[];
  beats: StoryboardBeat[];
  onReplayVideo?: () => void;
  onClose?: () => void;
}

const REQUIRED_QUIZ_TARGETS = [
  {
    key: 'surreal',
    display: 'Surreal',
    defaultMeaning: '초현실적인, 믿기지 않는',
    defaultMovie: 'Notting Hill',
    distractors: ['지루하고 평범한', '화나고 억울한', '복잡하고 어려운'],
  },
  {
    key: 'adversity',
    display: 'adversity',
    defaultMeaning: '역경, 고난',
    defaultMovie: 'Minari',
    distractors: ['우연한 행운', '오랜 기다림', '사소한 실수'],
  },
  {
    key: 'i totally messed up',
    display: 'I totally messed up.',
    defaultMeaning: '완전히 망쳤어.',
    defaultMovie: 'Inside out 2',
    distractors: ['난 준비가 다 됐어.', '잠시 쉬어도 될까?', '그건 정말 공평하지 않아.'],
  },
];

function normalizeTarget(text: string): string {
  return text
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[.!?,"]+$/g, '')
    .trim();
}

function deterministicOrder(choices: string[], seedIndex: number): string[] {
  const arr = [...choices];
  // Rotate and swap deterministically per question index so the correct answer isn't always first
  const shift = (seedIndex * 2 + 1) % arr.length;
  return [...arr.slice(shift), ...arr.slice(0, shift)];
}

export function ExpressionQuiz({
  expressions,
  beats,
  onReplayVideo,
  onClose,
}: ExpressionQuizProps) {
  const questions = useMemo<QuizQuestion[]>(() => {
    const findContextLine = (exprText: string) => {
      const norm = normalizeTarget(exprText);
      const matchedBeat = beats.find((b) =>
        normalizeTarget(b.subtitles).includes(norm) ||
        normalizeTarget(b.englishLines).includes(norm),
      );
      return matchedBeat?.subtitles || '';
    };

    return REQUIRED_QUIZ_TARGETS.map((target, idx) => {
      const found = expressions.find((e) => {
        const norm = normalizeTarget(e.expression);
        return norm === target.key || norm.includes(target.key);
      });

      const correctMeaning =
        found?.koreanMeaning?.trim() || target.defaultMeaning;
      const expression = found?.expression?.trim() || target.display;
      const movie = found?.movie?.trim() || target.defaultMovie;

      const rawChoices = [
        correctMeaning,
        ...target.distractors.filter((d) => d !== correctMeaning),
      ].slice(0, 4);

      return {
        id: `quiz-${target.key}`,
        expression,
        movie,
        contextLine: findContextLine(expression),
        correctMeaning,
        choices: deterministicOrder(rawChoices, idx),
      };
    });
  }, [expressions, beats]);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedChoice, setSelectedChoice] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, boolean>>({});
  const [isFinished, setIsFinished] = useState(false);

  const currentQuestion = questions[currentIndex];
  const score = Object.values(answers).filter(Boolean).length;

  const handleSelectChoice = (choice: string) => {
    if (selectedChoice !== null) return;
    setSelectedChoice(choice);
    setAnswers((prev) => ({
      ...prev,
      [currentQuestion.id]: choice === currentQuestion.correctMeaning,
    }));
  };

  const handleNextQuestion = () => {
    if (currentIndex + 1 < questions.length) {
      setCurrentIndex((i) => i + 1);
      setSelectedChoice(null);
    } else {
      setIsFinished(true);
    }
  };

  const handleRetry = () => {
    setCurrentIndex(0);
    setSelectedChoice(null);
    setAnswers({});
    setIsFinished(false);
  };

  return (
    <div className="rounded-2xl border border-[#2F6B57]/30 bg-white p-5 sm:p-6 shadow-sm space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFECE4] pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E8F1ED] text-[#2F6B57]">
            <HelpCircle className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-[#1F2933] sm:text-xl">
              필수 표현 한국어 뜻 퀴즈
            </h2>
            <p className="text-sm text-[#52606D]">
              영상에 나온 핵심 표현의 알맞은 한국어 뜻을 골라보세요.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="rounded-lg bg-[#F3F1EC] px-3 py-1 text-sm font-bold text-[#1F2933] tabular-nums">
            {isFinished
              ? `점수 ${score} / ${questions.length}`
              : `문제 ${currentIndex + 1} / ${questions.length}`}
          </span>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="text-sm font-medium text-[#52606D] hover:text-[#1F2933] px-2 py-1"
            >
              닫기
            </button>
          )}
        </div>
      </div>

      {!isFinished && currentQuestion ? (
        <div className="space-y-5">
          <div className="rounded-2xl bg-[#F8F6F1] p-4 sm:p-5 space-y-2 border border-[#E6E2D8]">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold uppercase tracking-wide text-[#2F6B57]">
              <span>Expression {currentIndex + 1}</span>
              <span>출처 영화 · {currentQuestion.movie}</span>
            </div>
            <p className="text-2xl font-extrabold tracking-tight text-[#1F2933] sm:text-3xl">
              “{currentQuestion.expression}”
            </p>
            {currentQuestion.contextLine && (
              <p className="text-sm leading-relaxed text-[#52606D] sm:text-base">
                영상 대사: {currentQuestion.contextLine}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {currentQuestion.choices.map((choice, idx) => {
              const isSelected = selectedChoice === choice;
              const isCorrect = choice === currentQuestion.correctMeaning;
              const revealed = selectedChoice !== null;

              let styleClasses =
                'border-[#D8D2C5] bg-white text-[#1F2933] hover:border-[#2F6B57] hover:bg-[#F8F6F1]';
              if (revealed) {
                if (isCorrect) {
                  styleClasses =
                    'border-[#2F6B57] bg-[#E8F1ED] text-[#1F4E3F] font-bold';
                } else if (isSelected && !isCorrect) {
                  styleClasses =
                    'border-[#DC2626]/50 bg-[#FEF2F2] text-[#991B1B]';
                } else {
                  styleClasses =
                    'border-[#E6E2D8] bg-[#FAF9F6] text-[#9AA5B1]';
                }
              }

              return (
                <button
                  key={choice}
                  type="button"
                  disabled={revealed}
                  onClick={() => handleSelectChoice(choice)}
                  className={`flex min-h-[54px] items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left text-base font-semibold transition-colors ${styleClasses}`}
                >
                  <span>
                    <span className="mr-2 font-mono text-sm opacity-70">
                      {idx + 1}.
                    </span>
                    {choice}
                  </span>
                  {revealed && isCorrect && (
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-[#2F6B57]" />
                  )}
                  {revealed && isSelected && !isCorrect && (
                    <XCircle className="h-5 w-5 shrink-0 text-[#DC2626]" />
                  )}
                </button>
              );
            })}
          </div>

          {selectedChoice !== null && (
            <div className="flex flex-col gap-3 rounded-xl border border-[#E6E2D8] bg-[#FAF9F6] p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-base font-semibold">
                {selectedChoice === currentQuestion.correctMeaning ? (
                  <span className="text-[#1F4E3F]">
                    정답이에요! “{currentQuestion.expression}” = {currentQuestion.correctMeaning}
                  </span>
                ) : (
                  <span className="text-[#991B1B]">
                    아쉬워요! 정답은 “{currentQuestion.correctMeaning}”입니다.
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={handleNextQuestion}
                className="inline-flex min-h-[46px] items-center justify-center rounded-xl bg-[#2F6B57] px-5 py-2 text-base font-semibold text-white transition-colors hover:bg-[#265847] whitespace-nowrap shrink-0"
              >
                {currentIndex + 1 < questions.length ? '다음 문제' : '결과 보기'}
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          <div className="flex flex-col items-center gap-2 rounded-2xl bg-[#E8F1ED] p-6 text-center">
            <Award className="h-10 w-10 text-[#2F6B57]" />
            <h3 className="text-xl font-extrabold text-[#1F4E3F] sm:text-2xl">
              퀴즈 완료! {score} / {questions.length} 맞췄어요
            </h3>
            <p className="text-sm sm:text-base text-[#2F6B57]">
              {score === questions.length
                ? '세 가지 필수 영화 표현의 뜻을 완벽하게 기억하고 있네요!'
                : '아래 표현 정리를 확인하고 다시 한 번 복습해 보세요.'}
            </p>
          </div>

          <div className="divide-y divide-[#EFECE4] rounded-xl border border-[#E6E2D8] bg-[#FAF9F6]">
            {questions.map((q) => {
              const wasRight = answers[q.id];
              return (
                <div
                  key={q.id}
                  className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-center gap-2">
                    {wasRight ? (
                      <CheckCircle2 className="h-5 w-5 shrink-0 text-[#2F6B57]" />
                    ) : (
                      <XCircle className="h-5 w-5 shrink-0 text-[#DC2626]" />
                    )}
                    <span className="text-base font-bold text-[#1F2933]">
                      {q.expression}
                    </span>
                  </div>
                  <span className="text-sm sm:text-base font-medium text-[#52606D]">
                    {q.correctMeaning}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-end">
            {onReplayVideo && (
              <button
                type="button"
                onClick={onReplayVideo}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#D8D2C5] bg-white px-5 py-2.5 text-base font-semibold text-[#1F2933] transition-colors hover:bg-[#F1EEE7]"
              >
                <RotateCcw className="h-4 w-4" />
                <span>영상 다시 보기</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#2F6B57] px-6 py-2.5 text-base font-semibold text-white transition-colors hover:bg-[#265847]"
            >
              <RotateCcw className="h-4 w-4" />
              <span>퀴즈 다시 풀기</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
