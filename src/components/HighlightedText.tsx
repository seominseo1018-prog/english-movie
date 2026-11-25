import type { ExpressionItem } from '../types';
import { segmentTextWithExpressions } from '../utils/expressionUtils';

interface HighlightedTextProps {
  text: string;
  expressions: ExpressionItem[];
  className?: string;
}

export function HighlightedText({ text, expressions, className = '' }: HighlightedTextProps) {
  const segments = segmentTextWithExpressions(text, expressions);

  return (
    <span className={className}>
      {segments.map((seg, idx) =>
        seg.highlighted ? (
          <mark
            key={idx}
            title={
              seg.expression
                ? `${seg.expression.koreanMeaning} (${seg.expression.movie})`
                : undefined
            }
            className="bg-[#FEF3C7] text-[#78350F] font-semibold px-1.5 py-0.5 rounded-md underline decoration-[#D97706]/60 decoration-2 underline-offset-2"
          >
            {seg.text}
          </mark>
        ) : (
          <span key={idx}>{seg.text}</span>
        ),
      )}
    </span>
  );
}
