import { McqOption, Slide } from '../types/deck';

const LABELS = ['A', 'B', 'C', 'D'] as const;

export const DEFAULT_FONT_SCALE = 1.1;
export const MIN_FONT_SCALE = 0.85;
export const MAX_FONT_SCALE = 1.3;

export function normalizeFontScale(value?: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_FONT_SCALE;
  return Math.round(Math.min(MAX_FONT_SCALE, Math.max(MIN_FONT_SCALE, value)) * 100) / 100;
}

export function hasDevanagari(text?: string): boolean {
  return /[\u0900-\u097F]/.test(text || '');
}

export function hasLatinLetters(text?: string): boolean {
  return /[A-Za-z]{2,}/.test(text || '');
}

export function isMcqSlide(slide?: Slide | null): boolean {
  if (!slide) return false;
  return (
    slide.layout === 'mcq' ||
    slide.layout === 'mcq-bilingual' ||
    slide.layout === 'mcq-bilingual-stacked'
  );
}

/**
 * Normalizes a string for bilingual duplicate checks (NFC + lowercase + collapsed whitespace).
 */
export function normalizeCompareText(raw?: string): string {
  return (raw || '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[\s\u00A0]+/g, ' ')
    .replace(/[।.?,:;!]+$/g, '')
    .trim();
}

/**
 * Removes duplicated slash-separated segments inside a single option string,
 * e.g. "मुरिया / मुरिया / मुटिया" -> "मुरिया / मुटिया".
 */
export function dedupeSlashSegments(raw?: string): string {
  const s = (raw || '').trim();
  if (!s || !s.includes('/')) return s;
  const parts = s
    .split(/\s*\/\s*/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length <= 1) return s;
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const part of parts) {
    const key = normalizeCompareText(part);
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(part);
    }
  }
  return unique.join(' / ');
}

/**
 * Removes leaked trailing inline options from a question stem even if only
 * 2-3 options leaked before truncation, e.g.:
 * "किस जनजाति में...? \n (A) हल्बा \n (B) भतरा \n (C) उरांव..." -> "किस जनजाति में...?"
 */
export function stripLeakedInlineOptions(rawText?: string): string {
  const text = (rawText || '').trim();
  if (!text) return '';

  const patterns = [
    // Line starting with (A) followed later by (B)
    /(?:\r?\n|\s)\(A\)[\s.:\-][\s\S]*?(?:\r?\n|\s)\(B\)[\s.:\-][\s\S]*$/i,
    // Line starting with A. followed later by B.
    /\r?\nA\.\s+[\s\S]*?\r?\nB\.\s+[\s\S]*$/,
    // (a) ... (b) ... (c) ...
    /(?:\r?\n|\s)\(a\)[\s.:\-][\s\S]*?\(b\)[\s.:\-][\s\S]*?\(c\)[\s.:\-][\s\S]*$/i,
  ];

  for (const re of patterns) {
    const match = text.match(re);
    if (match && typeof match.index === 'number' && match.index > 8) {
      const cleaned = text.slice(0, match.index).trim();
      if (cleaned.length > 0) return cleaned;
    }
  }
  return text;
}

/**
 * Rescues options embedded inline in question text, e.g.
 * "Which tribe...? (A) Gond (B) Oraon (C) Halba (D) Korwa"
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
 * from already-saved decks when slide.options is unexpectedly empty,
 * and stripping leaked (A)/(B)/(C) option remnants from the stem.
 */
export function getResolvedMcq(slide: Slide): {
  questionText: string;
  options: McqOption[];
} {
  const existing = (slide.options || [])
    .filter((o) => (o?.text || '').trim().length > 0)
    .map((o) => ({ ...o, text: dedupeSlashSegments(o.text) }));
  if (existing.length > 0) {
    const rawStem = (slide.questionText || slide.subtitle || '').trim();
    return {
      questionText: stripLeakedInlineOptions(rawStem),
      options: existing.slice(0, 4),
    };
  }
  const rescued = extractEmbeddedOptions(slide.questionText || slide.subtitle || '');
  if (rescued.options.length > 0) {
    return {
      questionText: stripLeakedInlineOptions(rescued.stem),
      options: rescued.options.map((o) => ({ ...o, text: dedupeSlashSegments(o.text) })),
    };
  }
  return {
    questionText: stripLeakedInlineOptions(slide.questionText || slide.subtitle || ''),
    options: [],
  };
}

/**
 * Returns cleaned Hindi stem + options with leaked inline options stripped.
 */
export function getResolvedMcqHi(slide: Slide): {
  questionTextHi: string;
  optionsHi: McqOption[];
} {
  const existing = (slide.optionsHi || [])
    .filter((o) => (o?.text || '').trim().length > 0)
    .map((o) => ({ ...o, text: dedupeSlashSegments(o.text) }));
  if (existing.length > 0) {
    return {
      questionTextHi: stripLeakedInlineOptions(slide.questionTextHi || ''),
      optionsHi: existing.slice(0, 4),
    };
  }
  const rescued = extractEmbeddedOptions(slide.questionTextHi || '');
  if (rescued.options.length > 0) {
    return {
      questionTextHi: stripLeakedInlineOptions(rescued.stem),
      optionsHi: rescued.options.map((o) => ({ ...o, text: dedupeSlashSegments(o.text) })),
    };
  }
  return {
    questionTextHi: stripLeakedInlineOptions(slide.questionTextHi || ''),
    optionsHi: [],
  };
}

/**
 * Returns true if a bilingual MCQ slide is missing genuine English OR genuine Hindi text.
 */
export function needsBilingualTranslation(slide: Slide): boolean {
  if (!isMcqSlide(slide)) return false;
  const hiStem = stripLeakedInlineOptions(slide.questionTextHi || '');
  const enStem = stripLeakedInlineOptions(slide.questionText || '');
  const hiOpts = (slide.optionsHi || []).filter((o) => (o?.text || '').trim());
  const enOpts = (slide.options || []).filter((o) => (o?.text || '').trim());

  const stemNeedsEn =
    !enStem ||
    (hasDevanagari(hiStem) && normalizeCompareText(enStem) === normalizeCompareText(hiStem)) ||
    (hasDevanagari(enStem) && !/[A-Za-z]{4,}/.test(enStem));

  const stemNeedsHi =
    !hiStem ||
    (hasLatinLetters(enStem) && normalizeCompareText(hiStem) === normalizeCompareText(enStem)) ||
    (!hasDevanagari(hiStem) && hasLatinLetters(enStem));

  const optsNeedEn = hiOpts.some((ho) => {
    if (!hasDevanagari(ho.text)) return false;
    const matchEn = enOpts.find((eo) => eo.label === ho.label);
    return (
      !matchEn ||
      normalizeCompareText(matchEn.text) === normalizeCompareText(ho.text) ||
      hasDevanagari(matchEn.text)
    );
  });

  const optsNeedHi = enOpts.some((eo) => {
    if (!hasLatinLetters(eo.text)) return false;
    const matchHi = hiOpts.find((ho) => ho.label === eo.label);
    return (
      !matchHi ||
      normalizeCompareText(matchHi.text) === normalizeCompareText(eo.text) ||
      !hasDevanagari(matchHi.text)
    );
  });

  return stemNeedsEn || stemNeedsHi || optsNeedEn || optsNeedHi;
}

/**
 * Joins Hindi & English inline for a single option row, deduplicating identical
 * tokens and repeated slash-separated variants.
 */
export function joinInlineBilingualOption(hiRaw?: string, enRaw?: string): string {
  const hi = dedupeSlashSegments(hiRaw);
  const en = dedupeSlashSegments(enRaw);
  if (!hi) return en;
  if (!en) return hi;

  const hiNorm = normalizeCompareText(hi);
  const enNorm = normalizeCompareText(en);
  if (hiNorm === enNorm) return hi;

  // Avoid repeating if one already contains the other (e.g. "मुरिया / मुटिया" vs "मुरिया")
  const hiParts = hi.split(/\s*\/\s*/).map((p) => normalizeCompareText(p));
  const enParts = en.split(/\s*\/\s*/).map((p) => normalizeCompareText(p));
  const allEnInHi = enParts.every((p) => hiParts.includes(p));
  if (allEnInHi) return hi;
  const allHiInEn = hiParts.every((p) => enParts.includes(p));
  if (allHiInEn) return en;

  return `${hi} / ${en}`;
}
