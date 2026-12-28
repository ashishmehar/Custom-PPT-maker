import { McqOption, Slide } from '../types/deck';

const LABELS = ['A', 'B', 'C', 'D'] as const;

export const DEFAULT_FONT_SCALE = 1.1;
export const MIN_FONT_SCALE = 0.85;
export const MAX_FONT_SCALE = 1.3;

export function normalizeFontScale(value?: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_FONT_SCALE;
  return Math.round(Math.min(MAX_FONT_SCALE, Math.max(MIN_FONT_SCALE, value)) * 100) / 100;
}

/**
 * Rescues options embedded inline in question text, e.g.
 * "Which tribe...? (A) Gond (B) Oraon (C) Halla (D) Korwa"
 */
export function extractEmbeddedOptions(rawText?: string): {
  stem: string;
  options: McqOption[];
} {
  const text = (rawText || '').trim();
  if (!text) return { stem: '', options: [] };

  const patterns = [
    // (A) ... (B) ... (C) ... (D) ...
    /(?:^|\s)\(?([A-Da-d])\)[\s.:\-]+([\s\S]*?)(?=(?:\s\(?[A-Da-d]\)[\s.:\-])|$)/g,
    // A. ... B. ... C. ... D. ...
    /(?:^|[\s\n])([A-D])\.\s+([\s\S]*?)(?=(?:[\s\n][A-D]\.\s+)|$)/g,
    // (1) ... (2) ... (3) ... (4) ...
    /(?:^|\s)\(?([1-4])\)[\s.:\-]+([\s\S]*?)(?=(?:\s\(?[1-4]\)[\s.:\-])|$)/g,
  ];

  for (const re of patterns) {
    const matches = Array.from(text.matchAll(re));
    if (matches.length >= 4) {
      const taken = matches.slice(0, 4);
      const firstIndex = taken[0].index ?? 0;
      const mapped = taken
        .map((m, i) => ({
          label: LABELS[i],
          text: (m[2] || '').trim().replace(/\s+/g, ' '),
        }))
        .filter((o) => o.text.length > 0);
      if (mapped.length >= 3) {
        const stem = text.slice(0, firstIndex).trim();
        return { stem: stem || text, options: mapped };
      }
    }
  }

  return { stem: text, options: [] };
}

/**
 * Returns normalized MCQ stem + options A-D, rescuing inline options
 * from already-saved decks when slide.options is unexpectedly empty.
 */
export function getResolvedMcq(slide: Slide): {
  questionText: string;
  options: McqOption[];
} {
  const existing = (slide.options || []).filter((o) => (o?.text || '').trim().length > 0);
  if (existing.length > 0) {
    return {
      questionText: (slide.questionText || slide.subtitle || '').trim(),
      options: existing.slice(0, 4),
    };
  }
  const rescued = extractEmbeddedOptions(slide.questionText || slide.subtitle || '');
  if (rescued.options.length > 0) {
    return {
      questionText: rescued.stem,
      options: rescued.options,
    };
  }
  return {
    questionText: (slide.questionText || slide.subtitle || '').trim(),
    options: [],
  };
}

/**
 * Joins Hindi & English inline for a single option row, deduplicating when identical.
 */
export function joinInlineBilingualOption(hiRaw?: string, enRaw?: string): string {
  const hi = (hiRaw || '').trim();
  const en = (enRaw || '').trim();
  if (hi && en && hi.toLowerCase() !== en.toLowerCase()) {
    return `${hi} / ${en}`;
  }
  return hi || en;
}
