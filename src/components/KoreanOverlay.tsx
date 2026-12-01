import type { ExpressionItem, StoryboardBeat } from '../types';
import { getBeatKoreanInterpretation } from '../utils/expressionUtils';

interface KoreanOverlayProps {
  beat: StoryboardBeat | undefined;
  expressions: ExpressionItem[];
  visible: boolean;
  hasBottomControls?: boolean;
  isTranslating?: boolean;
}

export function KoreanOverlay({
  beat,
  expressions,
  visible,
  hasBottomControls = false,
  isTranslating = false,
}: KoreanOverlayProps) {
  if (!visible || !beat) return null;

  const { matchedItems, fullTranslation } = getBeatKoreanInterpretation(
    beat,
    expressions,
  );

  if (matchedItems.length === 0 && !fullTranslation && !isTranslating) {
    return null;
  }

  return (
    <div
      className={`pointer-events-none absolute inset-x-3 flex justify-center sm:inset-x-6 ${
        hasBottomControls ? 'top-3 sm:top-4' : 'bottom-16 sm:bottom-24'
      }`}
    >
      <div className="max-w-3xl rounded-xl border border-white/20 bg-[#12171F]/88 px-4 py-2.5 text-center shadow-md backdrop-blur-sm space-y-1">
        {fullTranslation ? (
          <p className="text-sm font-bold leading-snug text-white sm:text-lg">
            {fullTranslation}
          </p>
        ) : isTranslating ? (
          <p className="text-sm font-medium text-[#E2E8F0]">
            영어 자막 전체 한국어 해석을 불러오는 중...
          </p>
        ) : null}
        {matchedItems.length > 0 && (
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-0.5 text-xs sm:text-sm">
            {matchedItems.map((item) => (
              <span key={item.id} className="text-[#FDE68A]">
                <strong className="font-semibold text-white">
                  {item.expression}
                </strong>
                {' · '}
                <span>{item.koreanMeaning || '핵심 표현'}</span>
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
