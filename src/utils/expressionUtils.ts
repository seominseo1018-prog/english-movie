import type { ExpressionItem, StoryboardBeat } from '../types';

export function countWords(text: string): number {
  const cleaned = text.trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

export function countTotalSubtitleWords(beats: StoryboardBeat[]): number {
  return beats.reduce((sum, beat) => sum + countWords(beat.subtitles), 0);
}

export function stripSpeakerLabels(lines: string): string {
  return lines
    .replace(/\([^)]*\)/g, ' ')
    .replace(/(^|\n)\s*[A-Za-z][A-Za-z0-9\s]{0,20}:\s*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export function containsExactExpression(text: string, expression: string): boolean {
  const target = expression.trim();
  if (!target) return false;
  // Case-insensitive match while also tolerating curly vs straight apostrophes
  const normText = text.replace(/[’‘]/g, "'").toLowerCase();
  const normTarget = target.replace(/[’‘]/g, "'").toLowerCase();
  return normText.includes(normTarget);
}

export function findMatchedExpressions(
  beats: StoryboardBeat[],
  expressions: ExpressionItem[],
): { matchedIds: Set<string>; missing: ExpressionItem[] } {
  const combinedSubtitles = beats.map((b) => b.subtitles).join('\n');
  const combinedLines = beats.map((b) => b.englishLines).join('\n');
  const matchedIds = new Set<string>();
  const missing: ExpressionItem[] = [];

  for (const item of expressions) {
    const trimmed = item.expression.trim();
    if (!trimmed) continue;
    const inSub = containsExactExpression(combinedSubtitles, trimmed);
    const inLines = containsExactExpression(combinedLines, trimmed);
    if (inSub || inLines) {
      matchedIds.add(item.id);
    } else {
      missing.push(item);
    }
  }

  return { matchedIds, missing };
}

export interface TextSegment {
  text: string;
  highlighted: boolean;
  expression?: ExpressionItem;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function segmentTextWithExpressions(
  text: string,
  expressions: ExpressionItem[],
): TextSegment[] {
  const active = expressions
    .filter((e) => e.expression.trim().length > 0)
    .sort((a, b) => b.expression.trim().length - a.expression.trim().length);

  if (active.length === 0 || !text) {
    return [{ text, highlighted: false }];
  }

  const normalizedSource = text.replace(/[’‘]/g, "'");
  const matches: { start: number; end: number; item: ExpressionItem }[] = [];

  for (const item of active) {
    const rawTarget = item.expression.trim();
    const normTarget = rawTarget.replace(/[’‘]/g, "'");
    if (!normTarget) continue;
    const regex = new RegExp(escapeRegExp(normTarget), 'gi');
    let found: RegExpExecArray | null;
    while ((found = regex.exec(normalizedSource)) !== null) {
      const foundIdx = found.index;
      const endIdx = foundIdx + found[0].length;
      const overlaps = matches.some(
        (m) => !(endIdx <= m.start || foundIdx >= m.end),
      );
      if (!overlaps) {
        matches.push({ start: foundIdx, end: endIdx, item });
      }
      if (found[0].length === 0) {
        regex.lastIndex += 1;
      }
    }
  }

  if (matches.length === 0) {
    return [{ text, highlighted: false }];
  }

  matches.sort((a, b) => a.start - b.start);

  const segments: TextSegment[] = [];
  let cursor = 0;
  for (const m of matches) {
    if (m.start > cursor) {
      segments.push({
        text: text.slice(cursor, m.start),
        highlighted: false,
      });
    }
    segments.push({
      text: text.slice(m.start, m.end),
      highlighted: true,
      expression: m.item,
    });
    cursor = m.end;
  }
  if (cursor < text.length) {
    segments.push({
      text: text.slice(cursor),
      highlighted: false,
    });
  }
  return segments;
}

export function validateInputExpressions(expressions: ExpressionItem[]): {
  validItems: ExpressionItem[];
  uniqueMovies: string[];
  hasEnoughExpressions: boolean;
  hasEnoughMovies: boolean;
  isValid: boolean;
} {
  const validItems = expressions.filter(
    (e) => e.expression.trim().length > 0 && e.movie.trim().length > 0,
  );
  const movieSet = new Set(
    validItems.map((e) => e.movie.trim().toLowerCase()),
  );
  const uniqueMovies = Array.from(movieSet);
  const hasEnoughExpressions = validItems.length >= 5;
  const hasEnoughMovies = uniqueMovies.length >= 2;
  return {
    validItems,
    uniqueMovies,
    hasEnoughExpressions,
    hasEnoughMovies,
    isValid: hasEnoughExpressions && hasEnoughMovies,
  };
}

function normalizeForMatch(text: string): string {
  return text
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[.!?,"]+$/g, '')
    .trim();
}

export function getBeatKoreanInterpretation(
  beat: StoryboardBeat,
  expressions: ExpressionItem[],
): { matchedItems: ExpressionItem[]; fullTranslation?: string } {
  const beatSource = `${beat.subtitles}\n${beat.englishLines}`
    .toLowerCase()
    .replace(/[’‘]/g, "'");
  const usedNormSet = new Set(
    (beat.usedExpressions || []).map((u) => normalizeForMatch(u)),
  );

  const matchedItems: ExpressionItem[] = [];
  const seenIds = new Set<string>();

  for (const item of expressions) {
    const raw = item.expression.trim();
    if (!raw) continue;
    const norm = normalizeForMatch(raw);
    if (
      (norm && beatSource.includes(norm)) ||
      usedNormSet.has(norm)
    ) {
      if (!seenIds.has(item.id)) {
        seenIds.add(item.id);
        matchedItems.push(item);
      }
    }
  }

  return {
    matchedItems,
    fullTranslation: beat.koreanTranslation?.trim() || undefined,
  };
}

