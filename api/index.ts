import dotenv from 'dotenv';
import express from 'express';
import mammoth from 'mammoth';
import { PDFDocument } from 'pdf-lib';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const PDF_MIME = 'application/pdf';
const DOCX_MIME =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const ALLOWED_UPLOAD_MIMES = new Set([...ALLOWED_IMAGE_MIMES, PDF_MIME, DOCX_MIME]);
const MAX_FILES = 20;
const MAX_PDF_PAGES_TOTAL = 20;
const MAX_SINGLE_FILE_BYTES = 15 * 1024 * 1024;
const ALLOWED_DECK_TYPES = new Set(['mcq', 'notes', 'hybrid', 'revision', 'worked-examples']);
const ALLOWED_COMPILERS = new Set(['pptx', 'latex-beamer', 'python-pptx']);

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('MISSING_API_KEY');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function parseDataUrl(dataUrl: string): { mimeType: string; base64: string } | null {
  if (typeof dataUrl !== 'string') return null;
  const match = dataUrl.match(/^data:([^;]+);base64,([A-Za-z0-9+/=\s]+)$/);
  if (!match) return null;
  const mimeType = match[1].trim().toLowerCase();
  const base64 = match[2].replace(/\s+/g, '');
  if (!ALLOWED_UPLOAD_MIMES.has(mimeType)) return null;
  const approxBytes = Math.floor((base64.length * 3) / 4);
  if (approxBytes === 0 || approxBytes > MAX_SINGLE_FILE_BYTES) return null;
  return { mimeType, base64 };
}

function mapGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw === 'MISSING_API_KEY') {
    return {
      status: 500,
      message:
        'GEMINI_API_KEY is not available on the server yet. Add GEMINI_API_KEY to your deployment Environment Variables and redeploy.',
    };
  }
  if (/API_KEY_INVALID|PERMISSION_DENIED|\b403\b/i.test(raw)) {
    return {
      status: 403,
      message:
        'Your GEMINI_API_KEY was rejected or lacks permission. Please verify the key in your deployment Environment Variables.',
    };
  }
  if (/RESOURCE_EXHAUSTED|\b429\b/i.test(raw)) {
    return {
      status: 429,
      message:
        'Rate limit or quota reached for the Gemini API. Please wait a moment and try again.',
    };
  }
  if (/NOT_FOUND|\b404\b/i.test(raw)) {
    return {
      status: 502,
      message: 'The requested Gemini model endpoint was not found. Please retry shortly.',
    };
  }
  return {
    status: 500,
    message: 'Could not generate slides right now. Please check your input images and try again.',
  };
}

function parseGeminiRetryDelayMs(errMsg: string): number | null {
  const secMatch = errMsg.match(/retry(?:Delay| in)?["']?\s*[:=]\s*["']?(\d+(?:\.\d+)?)s/i);
  if (secMatch) {
    const secs = Number(secMatch[1]);
    if (Number.isFinite(secs) && secs > 0) {
      return Math.min(5_000, Math.max(800, Math.round(secs * 1000)));
    }
  }
  return null;
}

function isGeminiRateLimitOrTransient(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /RESOURCE_EXHAUSTED|\b429\b|\b503\b|UNAVAILABLE|timeout|fetch failed|ECONNRESET/i.test(
    msg,
  );
}

async function runWithRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const retryable = isGeminiRateLimitOrTransient(err);
      if (!retryable || attempt === maxRetries) {
        throw err;
      }
      const isRateLimit = /RESOURCE_EXHAUSTED|\b429\b/i.test(msg);
      const parsedDelay = parseGeminiRetryDelayMs(msg);
      const baseMs = isRateLimit
        ? [1500, 3000, 4500][Math.min(attempt, 2)]
        : [800, 1800, 3000][Math.min(attempt, 2)];
      const waitMs = parsedDelay ?? baseMs + Math.floor(Math.random() * 500);
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
  }
  throw lastError;
}

function isGeminiModelNotFound(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /NOT_FOUND|\b404\b/i.test(msg);
}

const GEMINI_MODEL_FALLBACK_ORDER = ['gemini-3.5-flash-lite', 'gemini-helium'] as const;

async function runGeminiWithModelFallback<T>(
  runner: (model: string, allowThinkingConfig: boolean) => Promise<T>,
  onFallback?: (failedModel: string, nextModel: string) => void,
): Promise<T> {
  let lastError: unknown;
  for (let i = 0; i < GEMINI_MODEL_FALLBACK_ORDER.length; i++) {
    const model = GEMINI_MODEL_FALLBACK_ORDER[i];
    const allowThinkingConfig = model === 'gemini-helium';
    try {
      return await runWithRetry(() => runner(model, allowThinkingConfig), i === 0 ? 1 : 0);
    } catch (err) {
      lastError = err;
      const canFallback = isGeminiRateLimitOrTransient(err) || isGeminiModelNotFound(err);
      if (!canFallback || i === GEMINI_MODEL_FALLBACK_ORDER.length - 1) {
        throw err;
      }
      onFallback?.(model, GEMINI_MODEL_FALLBACK_ORDER[i + 1]);
    }
  }
  throw lastError;
}

const ALL_SLIDE_LAYOUTS = [
  'title',
  'section',
  'concept',
  'two-column',
  'card-grid-3',
  'card-grid-4',
  'table',
  'chart',
  'timeline',
  'kpi-grid',
  'process-flow',
  'mindmap',
  'labeled-diagram',
  'quote',
  'comparison',
  'formula',
  'mcq',
  'mcq-bilingual',
  'mcq-bilingual-stacked',
  'worked-example',
  'summary',
  'closing',
];

const SLIDE_PROPERTIES = {
  layout: { type: 'string', enum: ALL_SLIDE_LAYOUTS },
  title: { type: 'string' },
  subtitle: { type: 'string' },
  kicker: { type: 'string' },
  bullets: { type: 'array', items: { type: 'string' } },
  formula: { type: 'string' },
  formulaCaption: { type: 'string' },
  questionNumber: { type: 'number' },
  questionText: { type: 'string' },
  options: {
    type: 'array',
    items: {
      type: 'object',
      properties: {
        label: { type: 'string', enum: ['A', 'B', 'C', 'D'] },
        text: { type: 'string' },
      },
      required: ['label', 'text'],
    },
  },
  questionTextHi: { type: 'string' },
  optionsHi: {
    type: 'array',
    items: {
      type: 'object',
      properties: {
        label: { type: 'string', enum: ['A', 'B', 'C', 'D'] },
        text: { type: 'string' },
      },
      required: ['label', 'text'],
    },
  },
  explanationHi: { type: 'string' },
  correctAnswer: { type: 'string', enum: ['A', 'B', 'C', 'D'] },
  explanation: { type: 'string' },
  difficulty: { type: 'string', enum: ['Easy', 'Moderate', 'Advanced'] },
  examTag: { type: 'string' },
  steps: {
    type: 'array',
    items: {
      type: 'object',
      properties: {
        stepTitle: { type: 'string' },
        content: { type: 'string' },
        formula: { type: 'string' },
      },
      required: ['stepTitle', 'content'],
    },
  },
  cards: {
    type: 'array',
    items: {
      type: 'object',
      properties: {
        marker: { type: 'string' },
        title: { type: 'string' },
        body: { type: 'string' },
        accent: { type: 'string', enum: ['primary', 'secondary'] },
      },
      required: ['title', 'body'],
    },
  },
  tableHeaders: { type: 'array', items: { type: 'string' } },
  tableRows: { type: 'array', items: { type: 'array', items: { type: 'string' } } },
  tableHeaderTone: { type: 'string', enum: ['primary', 'secondary'] },
  tableNote: { type: 'string' },
  chartData: {
    type: 'object',
    properties: {
      type: {
        type: 'string',
        enum: ['bar', 'horizontal-bar', 'line', 'area', 'pie', 'donut'],
      },
      unit: { type: 'string' },
      series: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            label: { type: 'string' },
            value: { type: 'number' },
          },
          required: ['label', 'value'],
        },
      },
      sourceNote: { type: 'string' },
    },
    required: ['type', 'series'],
  },
  leftPanel: {
    type: 'object',
    properties: {
      eyebrow: { type: 'string' },
      title: { type: 'string' },
      body: { type: 'string' },
      variant: { type: 'string', enum: ['dark', 'soft', 'white'] },
    },
    required: ['title', 'body'],
  },
  rightHeading: { type: 'string' },
  rightBody: { type: 'string' },
  comparisonLeft: {
    type: 'object',
    properties: {
      title: { type: 'string' },
      items: { type: 'array', items: { type: 'string' } },
    },
    required: ['title', 'items'],
  },
  comparisonRight: {
    type: 'object',
    properties: {
      title: { type: 'string' },
      items: { type: 'array', items: { type: 'string' } },
    },
    required: ['title', 'items'],
  },
  quoteText: { type: 'string' },
  quoteAttribution: { type: 'string' },
  timelineItems: {
    type: 'array',
    items: {
      type: 'object',
      properties: {
        label: { type: 'string' },
        title: { type: 'string' },
        body: { type: 'string' },
      },
      required: ['label', 'title'],
    },
  },
  stats: {
    type: 'array',
    items: {
      type: 'object',
      properties: {
        value: { type: 'string' },
        label: { type: 'string' },
        detail: { type: 'string' },
      },
      required: ['value', 'label'],
    },
  },
  flowSteps: {
    type: 'array',
    items: {
      type: 'object',
      properties: {
        badge: { type: 'string' },
        title: { type: 'string' },
        detail: { type: 'string' },
      },
      required: ['title'],
    },
  },
  mindmapData: {
    type: 'object',
    properties: {
      center: { type: 'string' },
      subtitle: { type: 'string' },
      style: { type: 'string', enum: ['radial', 'tree'] },
      branches: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            detail: { type: 'string' },
            children: { type: 'array', items: { type: 'string' } },
            accent: { type: 'string', enum: ['primary', 'secondary'] },
          },
          required: ['title'],
        },
      },
    },
    required: ['center', 'branches'],
  },
  diagramData: {
    type: 'object',
    properties: {
      diagramTitle: { type: 'string' },
      diagramType: {
        type: 'string',
        enum: ['map', 'anatomy', 'physics', 'chemistry', 'flowchart', 'custom'],
      },
      backgroundMode: { type: 'string', enum: ['image', 'vector', 'hybrid'] },
      showLabels: { type: 'boolean' },
      showPinNumbers: { type: 'boolean' },
      showLeaderLines: { type: 'boolean' },
      showLegend: { type: 'boolean' },
      imageFilter: { type: 'string', enum: ['original', 'clean', 'bw', 'high-contrast'] },
      pins: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            number: { type: 'number' },
            x: { type: 'number' },
            y: { type: 'number' },
            labelX: { type: 'number' },
            labelY: { type: 'number' },
            label: { type: 'string' },
            detail: { type: 'string' },
            color: { type: 'string' },
            showLeader: { type: 'boolean' },
            region: { type: 'string' },
          },
          required: ['x', 'y', 'label'],
        },
      },
      arrows: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            fromX: { type: 'number' },
            fromY: { type: 'number' },
            toX: { type: 'number' },
            toY: { type: 'number' },
            label: { type: 'string' },
            color: { type: 'string' },
            dashed: { type: 'boolean' },
          },
          required: ['fromX', 'fromY', 'toX', 'toY'],
        },
      },
      legend: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            label: { type: 'string' },
            color: { type: 'string' },
          },
          required: ['label', 'color'],
        },
      },
    },
    required: ['pins'],
  },
  sourceImageIndex: { type: 'number' },
  callout: { type: 'string' },
  speakerNotes: { type: 'string' },
};

const SLIDE_SCHEMA = {
  type: 'object',
  properties: {
    deckTitle: { type: 'string' },
    deckSubtitle: { type: 'string' },
    subject: { type: 'string' },
    extractedSummary: { type: 'string' },
    slides: {
      type: 'array',
      items: {
        type: 'object',
        properties: SLIDE_PROPERTIES,
        required: ['layout', 'title'],
      },
    },
  },
  required: ['deckTitle', 'deckSubtitle', 'subject', 'slides'],
};

const SINGLE_SLIDE_SCHEMA = {
  type: 'object',
  properties: SLIDE_PROPERTIES,
  required: ['layout', 'title'],
};

const EXTRACTION_INVENTORY_SCHEMA = {
  type: 'object',
  properties: {
    detectedTitle: { type: 'string' },
    detectedLanguage: { type: 'string' },
    structureType: {
      type: 'string',
      enum: [
        'labeled-diagram',
        'mindmap',
        'table',
        'flowchart',
        'comparison',
        'timeline',
        'chart',
        'formula',
        'mcq',
        'notes',
      ],
    },
    summary: { type: 'string' },
    rawSections: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          heading: { type: 'string' },
          sectionType: { type: 'string' },
          points: { type: 'array', items: { type: 'string' } },
          tableHeaders: { type: 'array', items: { type: 'string' } },
          tableRows: {
            type: 'array',
            items: { type: 'array', items: { type: 'string' } },
          },
          branches: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                detail: { type: 'string' },
                children: { type: 'array', items: { type: 'string' } },
              },
              required: ['title'],
            },
          },
          formulas: { type: 'array', items: { type: 'string' } },
        },
        required: ['heading', 'points'],
      },
    },
  },
  required: ['detectedTitle', 'structureType', 'rawSections'],
};

const MAP_LABEL_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    subtitle: { type: 'string' },
    diagramType: {
      type: 'string',
      enum: ['map', 'anatomy', 'physics', 'chemistry', 'flowchart', 'custom'],
    },
    pins: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          number: { type: 'number' },
          x: { type: 'number' },
          y: { type: 'number' },
          labelX: { type: 'number' },
          labelY: { type: 'number' },
          label: { type: 'string' },
          detail: { type: 'string' },
          region: { type: 'string' },
          color: { type: 'string' },
        },
        required: ['x', 'y', 'label'],
      },
    },
    arrows: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          fromX: { type: 'number' },
          fromY: { type: 'number' },
          toX: { type: 'number' },
          toY: { type: 'number' },
          label: { type: 'string' },
          color: { type: 'string' },
          dashed: { type: 'boolean' },
        },
        required: ['fromX', 'fromY', 'toX', 'toY'],
      },
    },
    legend: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          label: { type: 'string' },
          color: { type: 'string' },
        },
        required: ['label', 'color'],
      },
    },
    notes: { type: 'array', items: { type: 'string' } },
  },
  required: ['title', 'diagramType', 'pins'],
};

const TRANSLATE_BATCH_SCHEMA = {
  type: 'object',
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          index: { type: 'number' },
          questionTextHi: { type: 'string' },
          optionsHi: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                label: { type: 'string' },
                text: { type: 'string' },
              },
              required: ['label', 'text'],
            },
          },
          explanationHi: { type: 'string' },
          questionText: { type: 'string' },
          options: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                label: { type: 'string' },
                text: { type: 'string' },
              },
              required: ['label', 'text'],
            },
          },
          explanation: { type: 'string' },
        },
        required: ['index', 'questionTextHi', 'optionsHi', 'questionText', 'options'],
      },
    },
  },
  required: ['items'],
};

function hasDevanagari(text?: string): boolean {
  return /[\u0900-\u097F]/.test(text || '');
}

function hasLatinLetters(text?: string): boolean {
  return /[A-Za-z]{2,}/.test(text || '');
}

function normalizeCompareText(raw?: string): string {
  return (raw || '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[\s\u00A0]+/g, ' ')
    .replace(/[।.?,:;!]+$/g, '')
    .trim();
}

function dedupeSlashSegments(raw: string): string {
  const s = raw.trim();
  if (!s || !s.includes('/')) return s;
  const parts = s
    .split(/\s*\/\s*/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length <= 1) return s;
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const p of parts) {
    const k = normalizeCompareText(p);
    if (!seen.has(k)) {
      seen.add(k);
      unique.push(p);
    }
  }
  return unique.join(' / ');
}

function stripLeakedInlineOptions(rawText: string): string {
  const text = rawText.trim();
  if (!text) return '';
  const patterns = [
    /(?:\r?\n|\s)\(A\)[\s.:\-][\s\S]*?(?:\r?\n|\s)\(B\)[\s.:\-][\s\S]*$/i,
    /\r?\nA\.\s+[\s\S]*?\r?\nB\.\s+[\s\S]*$/,
    /(?:\r?\n|\s)\(a\)[\s.:\-][\s\S]*?\(b\)[\s.:\-][\s\S]*?\(c\)[\s.:\-][\s\S]*$/i,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m && typeof m.index === 'number' && m.index > 8) {
      const cleaned = text.slice(0, m.index).trim();
      if (cleaned.length > 0) return cleaned;
    }
  }
  return text;
}

function sanitizeString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function normalizeSlide(
  raw: Record<string, unknown>,
  idx: number,
  opts?: { preserveMissingTranslation?: boolean },
) {
  const validLayouts = new Set([
    'title',
    'section',
    'concept',
    'two-column',
    'card-grid-3',
    'card-grid-4',
    'table',
    'chart',
    'timeline',
    'kpi-grid',
    'process-flow',
    'mindmap',
    'labeled-diagram',
    'image-text',
    'quote',
    'comparison',
    'visual',
    'closing',
    'formula',
    'mcq',
    'mcq-bilingual',
    'mcq-bilingual-stacked',
    'worked-example',
    'summary',
  ]);
  const layout = validLayouts.has(String(raw.layout)) ? String(raw.layout) : 'concept';
  const validLabels = new Set(['A', 'B', 'C', 'D']);

  const labelsArr = ['A', 'B', 'C', 'D'] as const;
  const normalizeOptionLabel = (rawLbl: unknown, idx: number): 'A' | 'B' | 'C' | 'D' => {
    const s = String(rawLbl ?? '').trim().toUpperCase().replace(/[().:\-\s]/g, '');
    if (s === 'A' || s === '1') return 'A';
    if (s === 'B' || s === '2') return 'B';
    if (s === 'C' || s === '3') return 'C';
    if (s === 'D' || s === '4') return 'D';
    return labelsArr[idx] ?? 'A';
  };
  const normalizeAnswerLabel = (rawAns: unknown): 'A' | 'B' | 'C' | 'D' | undefined => {
    const s = String(rawAns ?? '').trim().toUpperCase().replace(/OPTION|ANSWER|ANS/g, '').replace(/[().:\-\s]/g, '');
    if (s === 'A' || s === '1') return 'A';
    if (s === 'B' || s === '2') return 'B';
    if (s === 'C' || s === '3') return 'C';
    if (s === 'D' || s === '4') return 'D';
    return undefined;
  };
  const normalizeOptions = (input: unknown) => {
    if (Array.isArray(input)) {
      const parsed = input
        .slice(0, 4)
        .map((opt, oIdx) => {
          if (typeof opt === 'string') {
            const cleaned = opt.replace(/^\s*\(?[A-Da-d1-4]\)?[\s.:\-]+/, '').trim();
            return {
              label: labelsArr[oIdx] ?? 'A',
              text: dedupeSlashSegments(sanitizeString(cleaned || opt, 280)),
            };
          }
          const obj = (opt ?? {}) as Record<string, unknown>;
          const rawText = obj.text ?? obj.value ?? obj.option ?? obj.choice ?? obj.content ?? '';
          return {
            label: normalizeOptionLabel(obj.label ?? obj.key ?? obj.id, oIdx),
            text: dedupeSlashSegments(sanitizeString(rawText, 280)),
          };
        })
        .filter((o) => o.text.length > 0);
      return parsed.length > 0 ? parsed : undefined;
    }
    if (input && typeof input === 'object') {
      const parsed = Object.entries(input as Record<string, unknown>)
        .slice(0, 4)
        .map(([k, v], oIdx) => ({
          label: normalizeOptionLabel(k, oIdx),
          text: sanitizeString(v, 280),
        }))
        .filter((o) => o.text.length > 0);
      return parsed.length > 0 ? parsed : undefined;
    }
    return undefined;
  };
  const rescueEmbeddedOptions = (rawText: string) => {
    const t = rawText.trim();
    const patterns = [
      /(?:^|\s)\(?([A-Da-d])\)[\s.:\-]+([\s\S]*?)(?=(?:\s\(?[A-Da-d]\)[\s.:\-])|$)/g,
      /(?:^|[\s\n])([A-D])\.\s+([\s\S]*?)(?=(?:[\s\n][A-D]\.\s+)|$)/g,
      /(?:^|\s)\(?([1-4])\)[\s.:\-]+([\s\S]*?)(?=(?:\s\(?[1-4]\)[\s.:\-])|$)/g,
    ];
    for (const re of patterns) {
      const matches = Array.from(t.matchAll(re));
      if (matches.length >= 4) {
        const taken = matches.slice(0, 4);
        const firstIdx = taken[0].index ?? 0;
        const parsed = taken
          .map((m, i) => ({
            label: labelsArr[i],
            text: sanitizeString((m[2] || '').replace(/\s+/g, ' '), 280),
          }))
          .filter((o) => o.text.length > 0);
        if (parsed.length >= 3) {
          return { stem: t.slice(0, firstIdx).trim() || t, options: parsed };
        }
      }
    }
    return { stem: t, options: undefined };
  };

  const rawQuestionEn =
    raw.questionText ??
    raw.question ??
    raw.stem ??
    raw.question_text ??
    raw.prompt ??
    raw.body ??
    '';
  const rawQuestionHi =
    raw.questionTextHi ??
    raw.question_hi ??
    raw.questionTextHindi ??
    raw.hindiQuestion ??
    raw.questionHi ??
    '';
  const rawOptionsEn = raw.options ?? raw.choices ?? raw.optionList ?? raw.optionsEn;
  const rawOptionsHi = raw.optionsHi ?? raw.options_hi ?? raw.optionsHindi ?? raw.hindiOptions;

  let questionTextVal = sanitizeString(rawQuestionEn, 1800);
  let options = normalizeOptions(rawOptionsEn);
  if ((!options || options.length === 0) && questionTextVal) {
    const rescued = rescueEmbeddedOptions(questionTextVal);
    if (rescued.options) {
      questionTextVal = rescued.stem;
      options = rescued.options;
    }
  }
  questionTextVal = stripLeakedInlineOptions(questionTextVal);

  let questionTextHiVal = sanitizeString(rawQuestionHi, 1800);
  let optionsHi = normalizeOptions(rawOptionsHi);
  if ((!optionsHi || optionsHi.length === 0) && questionTextHiVal) {
    const rescuedHi = rescueEmbeddedOptions(questionTextHiVal);
    if (rescuedHi.options) {
      questionTextHiVal = rescuedHi.stem;
      optionsHi = rescuedHi.options;
    }
  }
  questionTextHiVal = stripLeakedInlineOptions(questionTextHiVal);

  // Only mirror missing language immediately when NOT running a bilingual translation pass
  if (!opts?.preserveMissingTranslation) {
    if (!questionTextVal && questionTextHiVal) questionTextVal = questionTextHiVal;
    if (
      !questionTextHiVal &&
      questionTextVal &&
      (layout === 'mcq-bilingual' || layout === 'mcq-bilingual-stacked')
    ) {
      questionTextHiVal = questionTextVal;
    }
    if ((!options || options.length === 0) && optionsHi && optionsHi.length > 0) {
      options = optionsHi.map((o) => ({ ...o }));
    }
    if (
      (!optionsHi || optionsHi.length === 0) &&
      options &&
      options.length > 0 &&
      (layout === 'mcq-bilingual' || layout === 'mcq-bilingual-stacked')
    ) {
      optionsHi = options.map((o) => ({ ...o }));
    }
  }

  const steps = Array.isArray(raw.steps)
    ? raw.steps.slice(0, 20).map((s) => {
        const obj = (s ?? {}) as Record<string, unknown>;
        return {
          stepTitle: sanitizeString(obj.stepTitle, 140),
          content: sanitizeString(obj.content, 520),
          formula: sanitizeString(obj.formula, 240) || undefined,
        };
      })
    : undefined;

  const bullets = Array.isArray(raw.bullets)
    ? raw.bullets
        .slice(0, 32)
        .map((b) => sanitizeString(b, 420))
        .filter(Boolean)
    : undefined;

  const cards = Array.isArray(raw.cards)
    ? raw.cards
        .slice(0, 16)
        .map((c, cIdx) => {
          const obj = (c ?? {}) as Record<string, unknown>;
          return {
            marker: sanitizeString(obj.marker, 12) || `0${cIdx + 1}`,
            title: sanitizeString(obj.title, 120) || `Point ${cIdx + 1}`,
            body: sanitizeString(obj.body, 320),
            accent: obj.accent === 'secondary' ? ('secondary' as const) : ('primary' as const),
          };
        })
        .filter((c) => c.title.length > 0)
    : undefined;

  const tableHeaders = Array.isArray(raw.tableHeaders)
    ? raw.tableHeaders.slice(0, 8).map((h) => sanitizeString(h, 90)).filter(Boolean)
    : undefined;

  const tableRows = Array.isArray(raw.tableRows)
    ? raw.tableRows
        .slice(0, 40)
        .map((r) => (Array.isArray(r) ? r.slice(0, 8).map((cell) => sanitizeString(cell, 220)) : []))
        .filter((r) => r.length > 0)
    : undefined;

  const leftPanelObj =
    raw.leftPanel && typeof raw.leftPanel === 'object'
      ? (raw.leftPanel as Record<string, unknown>)
      : null;
  const leftPanel = leftPanelObj
    ? {
        eyebrow: sanitizeString(leftPanelObj.eyebrow, 60) || undefined,
        title: sanitizeString(leftPanelObj.title, 140),
        body: sanitizeString(leftPanelObj.body, 320),
        variant:
          leftPanelObj.variant === 'soft' || leftPanelObj.variant === 'white'
            ? (leftPanelObj.variant as 'soft' | 'white')
            : ('dark' as const),
      }
    : undefined;

  const parseComparisonSide = (input: unknown) => {
    if (!input || typeof input !== 'object') return undefined;
    const obj = input as Record<string, unknown>;
    const items = Array.isArray(obj.items)
      ? obj.items.slice(0, 16).map((it) => sanitizeString(it, 260)).filter(Boolean)
      : [];
    const title = sanitizeString(obj.title, 120);
    if (!title && items.length === 0) return undefined;
    return { title: title || 'Group', items };
  };

  const validChartTypes = new Set(['bar', 'horizontal-bar', 'line', 'area', 'pie', 'donut']);
  const chartObj =
    raw.chartData && typeof raw.chartData === 'object'
      ? (raw.chartData as Record<string, unknown>)
      : null;
  const chartSeries =
    chartObj && Array.isArray(chartObj.series)
      ? chartObj.series
          .slice(0, 10)
          .map((pt) => {
            const p = (pt ?? {}) as Record<string, unknown>;
            const num = Number(p.value);
            return {
              label: sanitizeString(p.label, 48),
              value: Number.isFinite(num) ? num : 0,
            };
          })
          .filter((pt) => pt.label.length > 0)
      : [];
  const chartData =
    chartObj && chartSeries.length >= 2
      ? {
          type: validChartTypes.has(String(chartObj.type))
            ? (String(chartObj.type) as
                | 'bar'
                | 'horizontal-bar'
                | 'line'
                | 'area'
                | 'pie'
                | 'donut')
            : ('bar' as const),
          unit: sanitizeString(chartObj.unit, 24) || undefined,
          series: chartSeries,
          sourceNote: sanitizeString(chartObj.sourceNote, 200) || undefined,
        }
      : undefined;

  const timelineItems = Array.isArray(raw.timelineItems)
    ? raw.timelineItems
        .slice(0, 16)
        .map((t, tIdx) => {
          const obj = (t ?? {}) as Record<string, unknown>;
          return {
            label: sanitizeString(obj.label, 40) || `Step ${tIdx + 1}`,
            title: sanitizeString(obj.title, 110),
            body: sanitizeString(obj.body, 260) || undefined,
          };
        })
        .filter((t) => t.title.length > 0)
    : undefined;

  const stats = Array.isArray(raw.stats)
    ? raw.stats
        .slice(0, 12)
        .map((st) => {
          const obj = (st ?? {}) as Record<string, unknown>;
          return {
            value: sanitizeString(obj.value, 36),
            label: sanitizeString(obj.label, 80),
            detail: sanitizeString(obj.detail, 200) || undefined,
          };
        })
        .filter((st) => st.value.length > 0 && st.label.length > 0)
    : undefined;

  const flowSteps = Array.isArray(raw.flowSteps)
    ? raw.flowSteps
        .slice(0, 16)
        .map((fs, fIdx) => {
          const obj = (fs ?? {}) as Record<string, unknown>;
          return {
            badge: sanitizeString(obj.badge, 16) || String(fIdx + 1),
            title: sanitizeString(obj.title, 90),
            detail: sanitizeString(obj.detail, 240) || undefined,
          };
        })
        .filter((fs) => fs.title.length > 0)
    : undefined;

  const mmObj =
    raw.mindmapData && typeof raw.mindmapData === 'object'
      ? (raw.mindmapData as Record<string, unknown>)
      : null;
  const mmBranches =
    mmObj && Array.isArray(mmObj.branches)
      ? mmObj.branches
          .slice(0, 16)
          .map((br, bIdx) => {
            const obj = (br ?? {}) as Record<string, unknown>;
            const children = Array.isArray(obj.children)
              ? obj.children
                  .slice(0, 6)
                  .map((ch) => sanitizeString(ch, 130))
                  .filter(Boolean)
              : undefined;
            return {
              title: sanitizeString(obj.title, 110) || `Branch ${bIdx + 1}`,
              detail: sanitizeString(obj.detail, 180) || undefined,
              children: children && children.length > 0 ? children : undefined,
              accent:
                obj.accent === 'secondary' ? ('secondary' as const) : ('primary' as const),
            };
          })
          .filter((b) => b.title.length > 0)
      : [];
  const mindmapData =
    mmObj && (sanitizeString(mmObj.center, 120) || mmBranches.length > 0)
      ? {
          center: sanitizeString(mmObj.center, 120) || sanitizeString(raw.title, 120) || 'Core Topic',
          subtitle: sanitizeString(mmObj.subtitle, 160) || undefined,
          style: mmObj.style === 'tree' ? ('tree' as const) : ('radial' as const),
          branches: mmBranches,
        }
      : undefined;

  const diagramData = normalizeDiagramDataServer(raw.diagramData);

  return {
    id: `slide-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
    layout,
    title: sanitizeString(raw.title, 180) || `Slide ${idx + 1}`,
    subtitle: sanitizeString(raw.subtitle, 240) || undefined,
    kicker: sanitizeString(raw.kicker, 80) || undefined,
    bullets: bullets && bullets.length > 0 ? bullets : undefined,
    formula: sanitizeString(raw.formula, 300) || undefined,
    formulaCaption: sanitizeString(raw.formulaCaption, 220) || undefined,
    questionNumber: typeof raw.questionNumber === 'number' ? raw.questionNumber : undefined,
    questionText: questionTextVal || undefined,
    options: options && options.length > 0 ? options : undefined,
    questionTextHi: questionTextHiVal || undefined,
    optionsHi: optionsHi && optionsHi.length > 0 ? optionsHi : undefined,
    explanationHi: sanitizeString(raw.explanationHi, 800) || undefined,
    correctAnswer: normalizeAnswerLabel(raw.correctAnswer),
    explanation: sanitizeString(raw.explanation, 800) || undefined,
    difficulty:
      raw.difficulty === 'Easy' || raw.difficulty === 'Moderate' || raw.difficulty === 'Advanced'
        ? raw.difficulty
        : undefined,
    examTag: sanitizeString(raw.examTag, 60) || undefined,
    steps: steps && steps.length > 0 ? steps : undefined,
    callout: sanitizeString(raw.callout, 320) || undefined,
    speakerNotes: sanitizeString(raw.speakerNotes, 800) || undefined,
    cards: cards && cards.length > 0 ? cards : undefined,
    tableHeaders: tableHeaders && tableHeaders.length > 0 ? tableHeaders : undefined,
    tableRows: tableRows && tableRows.length > 0 ? tableRows : undefined,
    tableHeaderTone:
      raw.tableHeaderTone === 'primary' || raw.tableHeaderTone === 'secondary'
        ? (raw.tableHeaderTone as 'primary' | 'secondary')
        : undefined,
    tableNote: sanitizeString(raw.tableNote, 240) || undefined,
    leftPanel,
    rightHeading: sanitizeString(raw.rightHeading, 120) || undefined,
    rightBody: sanitizeString(raw.rightBody, 360) || undefined,
    comparisonLeft: parseComparisonSide(raw.comparisonLeft),
    comparisonRight: parseComparisonSide(raw.comparisonRight),
    quoteText: sanitizeString(raw.quoteText, 420) || undefined,
    quoteAttribution: sanitizeString(raw.quoteAttribution, 140) || undefined,
    quoteDark: typeof raw.quoteDark === 'boolean' ? raw.quoteDark : undefined,
    imageLabel: sanitizeString(raw.imageLabel, 100) || undefined,
    imageCaption: sanitizeString(raw.imageCaption, 200) || undefined,
    showAccentRule: typeof raw.showAccentRule === 'boolean' ? raw.showAccentRule : undefined,
    chartData,
    timelineItems: timelineItems && timelineItems.length > 0 ? timelineItems : undefined,
    stats: stats && stats.length > 0 ? stats : undefined,
    flowSteps: flowSteps && flowSteps.length > 0 ? flowSteps : undefined,
    mindmapData,
    diagramData,
    sourceImageIndex:
      typeof raw.sourceImageIndex === 'number' && Number.isFinite(raw.sourceImageIndex)
        ? Math.max(0, Math.round(raw.sourceImageIndex))
        : undefined,
    fitToSlide: typeof raw.fitToSlide === 'boolean' ? raw.fitToSlide : undefined,
    slideFontScale:
      typeof raw.slideFontScale === 'number' && Number.isFinite(raw.slideFontScale)
        ? Math.max(0.68, Math.min(1.3, raw.slideFontScale))
        : undefined,
  };
}

const DIAGRAM_PIN_PALETTE = [
  '#1D4ED8',
  '#DC2626',
  '#059669',
  '#D97706',
  '#7C3AED',
  '#0E7490',
  '#BE123C',
  '#4338CA',
];

function clampPct100(val: unknown, fallback = 50): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  // Support 0-1 normalized models just in case
  const scaled = n > 0 && n <= 1 ? n * 100 : n;
  return Math.round(Math.max(2, Math.min(98, scaled)) * 10) / 10;
}

function normalizeDiagramDataServer(raw: unknown) {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const rawPins = Array.isArray(obj.pins) ? obj.pins : [];
  const pins = rawPins
    .slice(0, 32)
    .map((pRaw, idx) => {
      const p = (pRaw ?? {}) as Record<string, unknown>;
      const label = sanitizeString(p.label, 120);
      if (!label) return null;
      const x = clampPct100(p.x, 50);
      const y = clampPct100(p.y, 50);
      const rawColor = sanitizeString(p.color, 20);
      const color = /^#[0-9A-Fa-f]{6}$/.test(rawColor)
        ? rawColor
        : DIAGRAM_PIN_PALETTE[idx % DIAGRAM_PIN_PALETTE.length];
      const hasLabelPos =
        typeof p.labelX === 'number' &&
        Number.isFinite(p.labelX) &&
        typeof p.labelY === 'number' &&
        Number.isFinite(p.labelY);
      return {
        id: sanitizeString(p.id, 40) || `pin-${idx + 1}`,
        number:
          typeof p.number === 'number' && Number.isFinite(p.number)
            ? Math.max(1, Math.round(p.number))
            : idx + 1,
        x,
        y,
        labelX: hasLabelPos ? clampPct100(p.labelX, x) : undefined,
        labelY: hasLabelPos ? clampPct100(p.labelY, y) : undefined,
        label,
        detail: sanitizeString(p.detail, 200) || undefined,
        region: sanitizeString(p.region, 80) || undefined,
        color,
        showLeader: typeof p.showLeader === 'boolean' ? p.showLeader : true,
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  if (pins.length === 0) return undefined;

  // Auto-spread callout label positions cleanly onto left/right margins when missing or colliding
  const leftPins = pins.filter((p) => p.x < 50).sort((a, b) => a.y - b.y);
  const rightPins = pins.filter((p) => p.x >= 50).sort((a, b) => a.y - b.y);

  const assignSide = (group: typeof pins, side: 'left' | 'right') => {
    const n = group.length;
    if (n === 0) return;
    const minY = 9;
    const maxY = 91;
    const step = n === 1 ? 0 : (maxY - minY) / (n - 1);
    group.forEach((p, idx) => {
      if (p.labelX == null || p.labelY == null || Math.hypot(p.labelX - p.x, p.labelY - p.y) < 3) {
        p.labelX = side === 'left' ? 14 : 86;
        p.labelY = Math.round((n === 1 ? p.y : minY + idx * step) * 10) / 10;
      }
    });
  };
  assignSide(leftPins, 'left');
  assignSide(rightPins, 'right');

  const rawArrows = Array.isArray(obj.arrows) ? obj.arrows : [];
  const arrows = rawArrows
    .slice(0, 20)
    .map((aRaw, idx) => {
      const a = (aRaw ?? {}) as Record<string, unknown>;
      const rawColor = sanitizeString(a.color, 20);
      return {
        id: sanitizeString(a.id, 40) || `arrow-${idx + 1}`,
        fromX: clampPct100(a.fromX, 20),
        fromY: clampPct100(a.fromY, 50),
        toX: clampPct100(a.toX, 80),
        toY: clampPct100(a.toY, 50),
        label: sanitizeString(a.label, 80) || undefined,
        color: /^#[0-9A-Fa-f]{6}$/.test(rawColor) ? rawColor : '#1D4ED8',
        dashed: Boolean(a.dashed),
      };
    });

  const rawLegend = Array.isArray(obj.legend) ? obj.legend : [];
  const legend = rawLegend
    .slice(0, 8)
    .map((lRaw, idx) => {
      const l = (lRaw ?? {}) as Record<string, unknown>;
      const label = sanitizeString(l.label, 60);
      if (!label) return null;
      const rawColor = sanitizeString(l.color, 20);
      return {
        label,
        color: /^#[0-9A-Fa-f]{6}$/.test(rawColor)
          ? rawColor
          : DIAGRAM_PIN_PALETTE[idx % DIAGRAM_PIN_PALETTE.length],
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  const validDiagramTypes = new Set(['map', 'anatomy', 'physics', 'chemistry', 'flowchart', 'custom']);
  const validBgModes = new Set(['image', 'vector', 'hybrid']);
  const validFilters = new Set(['original', 'clean', 'bw', 'high-contrast']);

  return {
    diagramTitle: sanitizeString(obj.diagramTitle, 140) || undefined,
    diagramType: validDiagramTypes.has(String(obj.diagramType))
      ? (String(obj.diagramType) as 'map' | 'anatomy' | 'physics' | 'chemistry' | 'flowchart' | 'custom')
      : ('map' as const),
    backgroundMode: validBgModes.has(String(obj.backgroundMode))
      ? (String(obj.backgroundMode) as 'image' | 'vector' | 'hybrid')
      : ('hybrid' as const),
    showLabels: obj.showLabels !== false,
    showPinNumbers: obj.showPinNumbers !== false,
    showLeaderLines: obj.showLeaderLines !== false,
    showLegend: typeof obj.showLegend === 'boolean' ? obj.showLegend : legend.length > 0,
    imageFilter: validFilters.has(String(obj.imageFilter))
      ? (String(obj.imageFilter) as 'original' | 'clean' | 'bw' | 'high-contrast')
      : ('clean' as const),
    pins,
    arrows: arrows.length > 0 ? arrows : undefined,
    legend: legend.length > 0 ? legend : undefined,
  };
}

function contTitleServer(baseTitle: string, partIndex: number): string {
  const clean = baseTitle.replace(/\s*\(Cont\.(?:\s*\d+)?\)\s*$/i, '').trim() || baseTitle;
  return partIndex <= 1 ? `${clean} (Cont.)` : `${clean} (Cont. ${partIndex})`;
}

function expandBulletEntriesServer(rawBullets: string[]): string[] {
  const out: string[] = [];
  for (const entry of rawBullets) {
    const trimmed = (entry || '').trim();
    if (!trimmed) continue;
    if (trimmed.includes('\n') && trimmed.length > 90) {
      const subLines = trimmed
        .split(/\n+/)
        .map((line) => line.replace(/^\s*(?:[-•*]|\d+[.)])\s+/, '').trim())
        .filter(Boolean);
      if (subLines.length > 1) {
        out.push(...subLines);
        continue;
      }
    }
    out.push(trimmed);
  }
  return out;
}

function chunkByWeightServer<T>(
  items: T[],
  getWeight: (item: T) => { slots: number; chars: number },
  firstPage: { maxSlots: number; maxChars: number },
  nextPage: { maxSlots: number; maxChars: number },
): T[][] {
  if (items.length === 0) return [];
  const chunks: T[][] = [];
  let current: T[] = [];
  let curSlots = 0;
  let curChars = 0;
  for (const item of items) {
    const { slots, chars } = getWeight(item);
    const limits = chunks.length === 0 ? firstPage : nextPage;
    const wouldExceed =
      current.length > 0 &&
      (curSlots + slots > limits.maxSlots || curChars + chars > limits.maxChars);
    if (wouldExceed) {
      chunks.push(current);
      current = [item];
      curSlots = slots;
      curChars = chars;
    } else {
      current.push(item);
      curSlots += slots;
      curChars += chars;
    }
  }
  if (current.length > 0) chunks.push(current);
  return chunks;
}

function chunkFixedServer<T>(items: T[], perSlide: number): T[][] {
  if (items.length === 0) return [];
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += perSlide) {
    out.push(items.slice(i, i + perSlide));
  }
  return out;
}

function bulletWeightServer(b: string): { slots: number; chars: number } {
  const len = b.length;
  const slots = 1 + Math.floor(Math.max(0, len - 105) / 105) * 0.75;
  return { slots, chars: len };
}

function paginateSingleSlideServer(
  slide: ReturnType<typeof normalizeSlide>,
): Array<ReturnType<typeof normalizeSlide>> {
  const layout = slide.layout;

  if (layout === 'concept' || layout === 'summary') {
    const bullets = expandBulletEntriesServer(slide.bullets || []);
    const hasSub = Boolean(slide.subtitle?.trim());
    const hasCallout = Boolean(slide.callout?.trim());
    const chunks = chunkByWeightServer(
      bullets,
      bulletWeightServer,
      { maxSlots: hasSub ? 4.5 : 5.2, maxChars: hasCallout ? 410 : 460 },
      { maxSlots: 5.5, maxChars: 500 },
    );
    if (chunks.length <= 1) {
      return bullets.length !== (slide.bullets || []).length ? [{ ...slide, bullets }] : [slide];
    }
    return chunks.map((chunk, idx) => ({
      ...slide,
      id: idx === 0 ? slide.id : `${slide.id}-p${idx + 1}`,
      title: idx === 0 ? slide.title : contTitleServer(slide.title, idx),
      subtitle: idx === 0 ? slide.subtitle : undefined,
      bullets: chunk,
      callout: idx === chunks.length - 1 ? slide.callout : undefined,
      speakerNotes: idx === 0 ? slide.speakerNotes : undefined,
    }));
  }

  if (layout === 'formula') {
    const bullets = expandBulletEntriesServer(slide.bullets || []);
    const chunks = chunkByWeightServer(
      bullets,
      bulletWeightServer,
      { maxSlots: 3, maxChars: 240 },
      { maxSlots: 5.2, maxChars: 480 },
    );
    if (chunks.length <= 1) return [slide];
    return chunks.map((chunk, idx) =>
      idx === 0
        ? { ...slide, bullets: chunk, callout: undefined }
        : normalizeSlide(
            {
              layout: 'concept',
              kicker: slide.kicker || 'Formula Notes',
              title: contTitleServer(`${slide.title} — Notes`, idx),
              bullets: chunk,
              callout: idx === chunks.length - 1 ? slide.callout : undefined,
            },
            idx,
          ),
    );
  }

  if (layout === 'two-column') {
    const bullets = expandBulletEntriesServer(slide.bullets || []);
    const hasRightBody = Boolean(slide.rightBody?.trim());
    const chunks = chunkByWeightServer(
      bullets,
      bulletWeightServer,
      { maxSlots: hasRightBody ? 3.5 : 4.5, maxChars: hasRightBody ? 240 : 310 },
      { maxSlots: 5.2, maxChars: 480 },
    );
    if (chunks.length <= 1) return [slide];
    return chunks.map((chunk, idx) =>
      idx === 0
        ? { ...slide, bullets: chunk, callout: undefined }
        : normalizeSlide(
            {
              layout: 'concept',
              kicker: slide.kicker,
              title: contTitleServer(slide.title, idx),
              bullets: chunk,
              callout: idx === chunks.length - 1 ? slide.callout : undefined,
            },
            idx,
          ),
    );
  }

  if (layout === 'worked-example') {
    const steps = slide.steps || [];
    const chunks = chunkByWeightServer(
      steps,
      (st) => {
        const total = (st.stepTitle?.length || 0) + (st.content?.length || 0);
        const slots = 1 + (total > 130 ? 0.5 : 0) + (st.formula ? 0.2 : 0);
        return { slots, chars: total };
      },
      { maxSlots: slide.callout ? 3.2 : 3.6, maxChars: 380 },
      { maxSlots: 3.6, maxChars: 420 },
    );
    if (chunks.length <= 1) return [slide];
    return chunks.map((chunk, idx) => ({
      ...slide,
      id: idx === 0 ? slide.id : `${slide.id}-p${idx + 1}`,
      title: idx === 0 ? slide.title : contTitleServer(slide.title, idx),
      subtitle: idx === 0 ? slide.subtitle : undefined,
      steps: chunk,
      callout: idx === chunks.length - 1 ? slide.callout : undefined,
      speakerNotes: idx === 0 ? slide.speakerNotes : undefined,
    }));
  }

  if (layout === 'table') {
    const rows = slide.tableRows || [];
    const chunks = chunkByWeightServer(
      rows,
      (row) => {
        const rowLen = row.reduce((sum, cell) => sum + (cell?.length || 0), 0);
        const slots = 1 + (rowLen > 105 ? 0.5 : 0) + (rowLen > 195 ? 0.5 : 0);
        return { slots, chars: rowLen };
      },
      { maxSlots: 6, maxChars: 620 },
      { maxSlots: 6.2, maxChars: 650 },
    );
    if (chunks.length <= 1) return [slide];
    return chunks.map((chunk, idx) => ({
      ...slide,
      id: idx === 0 ? slide.id : `${slide.id}-p${idx + 1}`,
      title: idx === 0 ? slide.title : contTitleServer(slide.title, idx),
      tableRows: chunk,
      tableNote: idx === chunks.length - 1 ? slide.tableNote : undefined,
      callout: idx === chunks.length - 1 ? slide.callout : undefined,
      speakerNotes: idx === 0 ? slide.speakerNotes : undefined,
    }));
  }

  if (layout === 'comparison') {
    const leftItems = slide.comparisonLeft?.items || [];
    const rightItems = slide.comparisonRight?.items || [];
    const maxLen = Math.max(leftItems.length, rightItems.length);
    const paired = Array.from({ length: maxLen }, (_, i) => ({
      left: leftItems[i],
      right: rightItems[i],
    }));
    const chunks = chunkByWeightServer(
      paired,
      (p) => {
        const longest = Math.max(p.left?.length || 0, p.right?.length || 0);
        return { slots: 1 + (longest > 95 ? 0.5 : 0), chars: longest };
      },
      { maxSlots: 4.5, maxChars: 340 },
      { maxSlots: 4.5, maxChars: 340 },
    );
    if (chunks.length <= 1) return [slide];
    return chunks.map((chunk, idx) => ({
      ...slide,
      id: idx === 0 ? slide.id : `${slide.id}-p${idx + 1}`,
      title: idx === 0 ? slide.title : contTitleServer(slide.title, idx),
      comparisonLeft: slide.comparisonLeft
        ? {
            title: slide.comparisonLeft.title,
            items: chunk.map((c) => c.left).filter((x): x is string => Boolean(x)),
          }
        : undefined,
      comparisonRight: slide.comparisonRight
        ? {
            title: slide.comparisonRight.title,
            items: chunk.map((c) => c.right).filter((x): x is string => Boolean(x)),
          }
        : undefined,
      callout: idx === chunks.length - 1 ? slide.callout : undefined,
      speakerNotes: idx === 0 ? slide.speakerNotes : undefined,
    }));
  }

  if (layout === 'timeline' && (slide.timelineItems?.length || 0) > 5) {
    const chunks = chunkFixedServer(slide.timelineItems || [], 5);
    return chunks.map((chunk, idx) => ({
      ...slide,
      id: idx === 0 ? slide.id : `${slide.id}-p${idx + 1}`,
      title: idx === 0 ? slide.title : contTitleServer(slide.title, idx),
      timelineItems: chunk,
      callout: idx === chunks.length - 1 ? slide.callout : undefined,
    }));
  }

  if (layout === 'process-flow' && (slide.flowSteps?.length || 0) > 5) {
    const chunks = chunkFixedServer(slide.flowSteps || [], 5);
    return chunks.map((chunk, idx) => ({
      ...slide,
      id: idx === 0 ? slide.id : `${slide.id}-p${idx + 1}`,
      title: idx === 0 ? slide.title : contTitleServer(slide.title, idx),
      flowSteps: chunk,
      callout: idx === chunks.length - 1 ? slide.callout : undefined,
    }));
  }

  if (layout === 'kpi-grid' && (slide.stats?.length || 0) > 4) {
    const chunks = chunkFixedServer(slide.stats || [], 4);
    return chunks.map((chunk, idx) => ({
      ...slide,
      id: idx === 0 ? slide.id : `${slide.id}-p${idx + 1}`,
      title: idx === 0 ? slide.title : contTitleServer(slide.title, idx),
      stats: chunk,
      callout: idx === chunks.length - 1 ? slide.callout : undefined,
    }));
  }

  if ((layout === 'card-grid-3' || layout === 'card-grid-4') && slide.cards) {
    const perSlide = layout === 'card-grid-3' ? 3 : 4;
    if (slide.cards.length > perSlide) {
      const chunks = chunkFixedServer(slide.cards, perSlide);
      return chunks.map((chunk, idx) => ({
        ...slide,
        id: idx === 0 ? slide.id : `${slide.id}-p${idx + 1}`,
        title: idx === 0 ? slide.title : contTitleServer(slide.title, idx),
        cards: chunk,
        callout: idx === chunks.length - 1 ? slide.callout : undefined,
      }));
    }
  }

  if (layout === 'mindmap' && slide.mindmapData && slide.mindmapData.branches.length > 6) {
    const chunks = chunkFixedServer(slide.mindmapData.branches, 6);
    return chunks.map((chunk, idx) => ({
      ...slide,
      id: idx === 0 ? slide.id : `${slide.id}-p${idx + 1}`,
      title: idx === 0 ? slide.title : contTitleServer(slide.title, idx),
      mindmapData: {
        ...slide.mindmapData!,
        branches: chunk,
      },
      callout: idx === chunks.length - 1 ? slide.callout : undefined,
    }));
  }

  return [slide];
}

function paginateOverflowSlidesServer(
  slides: Array<ReturnType<typeof normalizeSlide>>,
): Array<ReturnType<typeof normalizeSlide>> {
  const out: Array<ReturnType<typeof normalizeSlide>> = [];
  for (const s of slides) {
    out.push(...paginateSingleSlideServer(s));
  }
  return out;
}

function applyFitModeIfDense(
  slides: Array<ReturnType<typeof normalizeSlide>>,
): Array<ReturnType<typeof normalizeSlide>> {
  return slides.map((s) => {
    const bullets = s.bullets || [];
    const totalBulletChars = bullets.reduce((acc, b) => acc + (b?.length || 0), 0);
    const tableRowCount = (s.tableRows || []).length;
    const flowCount = (s.flowSteps || []).length;
    const branchCount = (s.mindmapData?.branches || []).length;
    const totalChildCount = (s.mindmapData?.branches || []).reduce(
      (acc, b) => acc + (b.children?.length || 0),
      0,
    );
    const cardCount = (s.cards || []).length;
    const timelineCount = (s.timelineItems || []).length;
    const compCount = Math.max(
      s.comparisonLeft?.items.length || 0,
      s.comparisonRight?.items.length || 0,
    );
    const stepCount = (s.steps || []).length;

    const isExtreme =
      bullets.length >= 8 ||
      totalBulletChars > 600 ||
      tableRowCount >= 10 ||
      branchCount >= 7 ||
      totalChildCount >= 16 ||
      flowCount >= 6 ||
      cardCount >= 6 ||
      timelineCount >= 7 ||
      compCount >= 7 ||
      stepCount >= 5;

    const isDense =
      isExtreme ||
      bullets.length > 5 ||
      totalBulletChars > 360 ||
      tableRowCount > 6 ||
      branchCount > 4 ||
      totalChildCount > 9 ||
      flowCount > 4 ||
      cardCount > 4 ||
      timelineCount > 5 ||
      compCount > 4 ||
      stepCount > 3;

    if (!isDense) {
      return { ...s, fitToSlide: true };
    }
    return {
      ...s,
      fitToSlide: true,
      slideFontScale: s.slideFontScale ?? (isExtreme ? 0.78 : 0.85),
    };
  });
}

function formatExtractedInventory(inv: Record<string, unknown>): string {
  const lines: string[] = [];
  const title = sanitizeString(inv.detectedTitle, 180);
  const struct = sanitizeString(inv.structureType, 40);
  const lang = sanitizeString(inv.detectedLanguage, 40);
  const summary = sanitizeString(inv.summary, 400);
  if (title) lines.push(`Title: ${title}`);
  if (struct || lang) {
    lines.push(`Detected Structure: ${struct || 'notes'}${lang ? ` · Language: ${lang}` : ''}`);
  }
  if (summary) lines.push(`Overview: ${summary}`);

  const sections = Array.isArray(inv.rawSections) ? inv.rawSections : [];
  for (const secRaw of sections) {
    if (!secRaw || typeof secRaw !== 'object') continue;
    const sec = secRaw as Record<string, unknown>;
    const heading = sanitizeString(sec.heading, 140);
    if (heading) lines.push(`\n## ${heading}`);
    const pts = Array.isArray(sec.points) ? sec.points : [];
    for (const p of pts) {
      const txt = sanitizeString(p, 400);
      if (txt) lines.push(`- ${txt}`);
    }
    const headers = Array.isArray(sec.tableHeaders)
      ? sec.tableHeaders.map((h) => sanitizeString(h, 80)).filter(Boolean)
      : [];
    const rows = Array.isArray(sec.tableRows) ? sec.tableRows : [];
    if (headers.length > 0) {
      lines.push(`| ${headers.join(' | ')} |`);
    }
    for (const r of rows) {
      if (Array.isArray(r)) {
        lines.push(`| ${r.map((c) => sanitizeString(c, 120)).join(' | ')} |`);
      }
    }
    const branches = Array.isArray(sec.branches) ? sec.branches : [];
    for (const bRaw of branches) {
      if (!bRaw || typeof bRaw !== 'object') continue;
      const b = bRaw as Record<string, unknown>;
      const bTitle = sanitizeString(b.title, 120);
      const bDetail = sanitizeString(b.detail, 180);
      const bChildren = Array.isArray(b.children)
        ? b.children.map((c) => sanitizeString(c, 100)).filter(Boolean)
        : [];
      if (bTitle) {
        lines.push(`• ${bTitle}${bDetail ? `: ${bDetail}` : ''}${bChildren.length > 0 ? ` [${bChildren.join('; ')}]` : ''}`);
      }
    }
    const formulas = Array.isArray(sec.formulas)
      ? sec.formulas.map((f) => sanitizeString(f, 200)).filter(Boolean)
      : [];
    for (const f of formulas) lines.push(`Formula: ${f}`);
  }
  return lines.join('\n').trim();
}

type ExtractionUnit =
  | { kind: 'image'; label: string; mimeType: string; base64: string }
  | { kind: 'pdf'; label: string; base64: string }
  | { kind: 'text'; label: string; text: string };

function isMcqLayout(layout: string): boolean {
  return layout === 'mcq' || layout === 'mcq-bilingual' || layout === 'mcq-bilingual-stacked';
}

function isMcqSlideIncomplete(slide: ReturnType<typeof normalizeSlide>): boolean {
  if (!isMcqLayout(slide.layout)) return false;
  const hasStem = Boolean((slide.questionText || '').trim() || (slide.questionTextHi || '').trim());
  const enCount = (slide.options || []).filter((o) => (o?.text || '').trim().length > 0).length;
  const hiCount = (slide.optionsHi || []).filter((o) => (o?.text || '').trim().length > 0).length;
  return !hasStem || Math.max(enCount, hiCount) < 2;
}

function slideNeedsBilingualTranslation(slide: ReturnType<typeof normalizeSlide>): boolean {
  if (!isMcqLayout(slide.layout)) return false;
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

function finalizeMcqMirror(
  slide: ReturnType<typeof normalizeSlide>,
): ReturnType<typeof normalizeSlide> {
  if (!isMcqLayout(slide.layout)) return slide;
  let { questionText, questionTextHi, options, optionsHi } = slide;
  if (!questionText && questionTextHi) questionText = questionTextHi;
  if (
    !questionTextHi &&
    questionText &&
    (slide.layout === 'mcq-bilingual' || slide.layout === 'mcq-bilingual-stacked')
  ) {
    questionTextHi = questionText;
  }
  if ((!options || options.length === 0) && optionsHi && optionsHi.length > 0) {
    options = optionsHi.map((o) => ({ ...o }));
  }
  if (
    (!optionsHi || optionsHi.length === 0) &&
    options &&
    options.length > 0 &&
    (slide.layout === 'mcq-bilingual' || slide.layout === 'mcq-bilingual-stacked')
  ) {
    optionsHi = options.map((o) => ({ ...o }));
  }
  return { ...slide, questionText, questionTextHi, options, optionsHi };
}

async function ensureBilingualMcqSlides(
  ai: GoogleGenAI,
  slides: Array<ReturnType<typeof normalizeSlide>>,
  bilingualLayoutName: 'mcq-bilingual' | 'mcq-bilingual-stacked',
): Promise<{ slides: Array<ReturnType<typeof normalizeSlide>>; translatedCount: number }> {
  const result = slides.map((s) =>
    s.layout === 'mcq' ? { ...s, layout: bilingualLayoutName } : { ...s },
  );

  const pendingIndices: number[] = [];
  for (let i = 0; i < result.length; i++) {
    if (slideNeedsBilingualTranslation(result[i])) {
      pendingIndices.push(i);
    }
  }

  let translatedCount = 0;
  const labelsArr = ['A', 'B', 'C', 'D'] as const;
  const BATCH_SIZE = 8;

  for (let b = 0; b < pendingIndices.length; b += BATCH_SIZE) {
    const chunk = pendingIndices.slice(b, b + BATCH_SIZE);
    const payload = chunk.map((idx) => {
      const s = result[idx];
      return {
        index: idx,
        questionTextHi: s.questionTextHi || '',
        optionsHi: s.optionsHi || [],
        explanationHi: s.explanationHi || '',
        questionText: s.questionText || '',
        options: s.options || [],
        explanation: s.explanation || '',
      };
    });

    try {
      const res = await runGeminiWithModelFallback((model, allowThinkingConfig) =>
        ai.interactions.create({
          model,
          system_instruction: `You are an expert bilingual Indian exam translator (Hindi ↔ English) for CGPSC, CGVYAPAM, SSC, UPSC, JEE, and State PCS questions.
STRICT RULES:
1. For EVERY item in the input array, output BOTH:
   - Accurate Hindi in pure Unicode Devanagari ("questionTextHi", "optionsHi" with A/B/C/D, "explanationHi").
   - Accurate natural English ("questionText", "options" with A/B/C/D, "explanation").
2. If an item only has Hindi (or English contains copied Hindi), TRANSLATE the entire question stem (including every numbered statement 1., 2., 3., 4., Assertion [A], Reason [R], List-I, List-II using \\n line breaks), ALL 4 options A–D, and the explanation into accurate, crisp English! NEVER leave Devanagari Hindi inside the English fields.
3. If an item only has English (or Hindi contains copied English), TRANSLATE the entire stem, all 4 options A–D, and explanation into crisp Unicode Devanagari Hindi.
4. Keep numbers, years, constitutional article numbers (e.g., 342), acronyms (CGPSC, SC/ST), and proper nouns accurate (transliterate Indian tribe/place names cleanly into English, e.g., "गोंड" -> "Gond", "हल्बा" -> "Halba", "उरांव" -> "Oraon", "भतरा" -> "Bhatra", "बिरहोर" -> "Birhor", "मुरिया" -> "Muria", "घोटुल" -> "Ghotul").
5. Do NOT include "(A) ... (B) ..." options inside questionText or questionTextHi — put options strictly in the options/optionsHi arrays.
6. Preserve the exact "index" integer for each item.`,
          input: `Translate and complete BOTH Hindi and English for every MCQ below:\n${JSON.stringify(payload)}`,
          ...(allowThinkingConfig ? { generation_config: { thinking_level: 'low' as const } } : {}),
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: TRANSLATE_BATCH_SCHEMA,
          },
          store: false,
        }),
      );

      const parsed = safeParseJsonObject(res.output_text || '');
      const items = Array.isArray(parsed?.items) ? parsed.items : [];
      for (const rawItem of items) {
        const it = (rawItem ?? {}) as Record<string, unknown>;
        const targetIdx = Number(it.index);
        if (!Number.isInteger(targetIdx) || !result[targetIdx]) continue;
        const cleanOpts = (arr: unknown) => {
          if (!Array.isArray(arr)) return undefined;
          const out = arr
            .slice(0, 4)
            .map((o, oIdx) => {
              const obj = (o ?? {}) as Record<string, unknown>;
              const rawLbl = String(obj.label ?? '').trim().toUpperCase().replace(/[().:\-\s]/g, '');
              const lbl =
                rawLbl === 'A' || rawLbl === 'B' || rawLbl === 'C' || rawLbl === 'D'
                  ? (rawLbl as 'A' | 'B' | 'C' | 'D')
                  : labelsArr[oIdx] ?? 'A';
              return {
                label: lbl,
                text: dedupeSlashSegments(sanitizeString(obj.text, 280)),
              };
            })
            .filter((o) => o.text.length > 0);
          return out.length > 0 ? out : undefined;
        };

        const prev = result[targetIdx];
        const newHiStem = stripLeakedInlineOptions(sanitizeString(it.questionTextHi, 1800));
        const newEnStem = stripLeakedInlineOptions(sanitizeString(it.questionText, 1800));
        const newHiOpts = cleanOpts(it.optionsHi);
        const newEnOpts = cleanOpts(it.options);
        const newHiExp = sanitizeString(it.explanationHi, 800);
        const newEnExp = sanitizeString(it.explanation, 800);

        const nextHiStem = newHiStem || prev.questionTextHi;
        const nextEnStem = newEnStem || prev.questionText;
        if (
          nextHiStem !== prev.questionTextHi ||
          nextEnStem !== prev.questionText ||
          Boolean(newHiOpts) ||
          Boolean(newEnOpts)
        ) {
          translatedCount += 1;
        }

        result[targetIdx] = {
          ...prev,
          layout: bilingualLayoutName,
          questionTextHi: nextHiStem,
          questionText: nextEnStem,
          optionsHi: newHiOpts || prev.optionsHi,
          options: newEnOpts || prev.options,
          explanationHi: newHiExp || prev.explanationHi,
          explanation: newEnExp || prev.explanation,
        };
      }
    } catch (err) {
      console.error('Bilingual translation batch failed:', err instanceof Error ? err.message : String(err));
    }
  }

  return { slides: result.map(finalizeMcqMirror), translatedCount };
}

async function repairIncompleteMcqSlide(
  ai: GoogleGenAI,
  incomplete: ReturnType<typeof normalizeSlide>,
  units: ExtractionUnit[],
  bilingualMcq: boolean,
  bilingualLayoutName: 'mcq-bilingual' | 'mcq-bilingual-stacked',
  includeAnswers: boolean,
): Promise<ReturnType<typeof normalizeSlide>> {
  const repairInput: Array<
    | { type: 'image'; mime_type: string; data: string }
    | { type: 'document'; mime_type: string; data: string }
    | { type: 'text'; text: string }
  > = [];
  for (const u of units.slice(0, 2)) {
    if (u.kind === 'image') {
      repairInput.push({ type: 'image', mime_type: u.mimeType, data: u.base64 });
    } else if (u.kind === 'pdf') {
      repairInput.push({ type: 'document', mime_type: PDF_MIME, data: u.base64 });
    } else {
      repairInput.push({ type: 'text', text: u.text.slice(0, 4000) });
    }
  }
  repairInput.push({
    type: 'text',
    text: `REPAIR TASK: A previous extraction left this MCQ slide BLANK or missing options:
Title: ${incomplete.title}
Question Number: ${incomplete.questionNumber ?? 'unknown'}
Partial EN: ${incomplete.questionText || '(missing)'}
Partial HI: ${incomplete.questionTextHi || '(missing)'}

Re-read the attached page and output the COMPLETE JSON for this exact question.
- For "Match the Following" (List-I / List-II): write the stem PLUS List-I and List-II lines using "\\n" inside "questionText" (English) and "questionTextHi" (Hindi).
- Put ALL 4 choices A, B, C, D in "options"${bilingualMcq ? ' AND "optionsHi"' : ''}.
- ${includeAnswers ? 'Include correctAnswer (A/B/C/D) and a concise explanation.' : 'Include a brief hint in explanation.'}
- Return layout "${bilingualMcq ? bilingualLayoutName : 'mcq'}". Do NOT leave questionText or options empty.`,
  });

  try {
    const res = await runGeminiWithModelFallback((model, allowThinkingConfig) =>
      ai.interactions.create({
        model,
        system_instruction:
          'You recover missing question text and options A-D for a single MCQ slide quickly. Always populate questionText, options (all 4 A-D), and for bilingual mode questionTextHi + optionsHi in crisp Unicode Devanagari.',
        input: repairInput,
        ...(allowThinkingConfig ? { generation_config: { thinking_level: 'low' as const } } : {}),
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: SINGLE_SLIDE_SCHEMA,
        },
        store: false,
      }),
    );
    const parsed = safeParseJsonObject(res.output_text || '');
    if (!parsed) return incomplete;
    const repaired = normalizeSlide(
      {
        ...parsed,
        layout: bilingualMcq ? bilingualLayoutName : parsed.layout || incomplete.layout,
        questionNumber: parsed.questionNumber ?? incomplete.questionNumber,
      },
      0,
    );
    return !isMcqSlideIncomplete(repaired) ? { ...repaired, id: incomplete.id } : incomplete;
  } catch {
    return incomplete;
  }
}

function safeParseJsonObject(rawText: string): Record<string, unknown> | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed) as Record<string, unknown>;
  } catch {
    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      try {
        return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1)) as Record<string, unknown>;
      } catch {
        return null;
      }
    }
    return null;
  }
}

function splitTextIntoChunks(text: string, maxChars = 4200): string[] {
  const cleaned = text.replace(/\r\n/g, '\n').trim();
  if (cleaned.length <= maxChars) return [cleaned];
  const paragraphs = cleaned.split(/\n{2,}/);
  const chunks: string[] = [];
  let current = '';
  for (const para of paragraphs) {
    if ((current + '\n\n' + para).length > maxChars && current.trim()) {
      chunks.push(current.trim());
      current = para;
    } else {
      current = current ? `${current}\n\n${para}` : para;
    }
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks;
}

function normalizeForDedupe(s = ''): string {
  return s
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]+/gu, '')
    .slice(0, 60);
}

function dedupeAndSortSlides(
  slides: Array<ReturnType<typeof normalizeSlide>>,
  deckType: string,
): { slides: Array<ReturnType<typeof normalizeSlide>>; removed: number } {
  const seenMcqNumbers = new Set<number>();
  const seenMcqTexts = new Set<string>();
  const seenNonMcq = new Set<string>();
  const unique: Array<ReturnType<typeof normalizeSlide>> = [];
  let removed = 0;

  for (const s of slides) {
    if (s.layout === 'mcq' || s.layout === 'mcq-bilingual' || s.layout === 'mcq-bilingual-stacked') {
      const textKey = normalizeForDedupe(s.questionText || s.questionTextHi || s.title);
      const qNum = typeof s.questionNumber === 'number' && s.questionNumber > 0 ? s.questionNumber : null;

      if (textKey.length >= 12 && seenMcqTexts.has(textKey)) {
        removed += 1;
        continue;
      }
      if (qNum !== null && seenMcqNumbers.has(qNum) && textKey.length > 0) {
        // Keep only if text looks meaningfully different (different paper section)
        if (seenMcqTexts.has(textKey)) {
          removed += 1;
          continue;
        }
      }
      if (qNum !== null) seenMcqNumbers.add(qNum);
      if (textKey.length >= 12) seenMcqTexts.add(textKey);
      unique.push(s);
    } else {
      const key = `${s.layout}:${normalizeForDedupe(s.title)}`;
      if (key.length > 10 && seenNonMcq.has(key)) {
        removed += 1;
        continue;
      }
      seenNonMcq.add(key);
      unique.push(s);
    }
  }

  // If mostly MCQs with printed question numbers, sort them cleanly in ascending order
  if (deckType === 'mcq') {
    const isMcqSlide = (s: { layout: string }) =>
      s.layout === 'mcq' || s.layout === 'mcq-bilingual' || s.layout === 'mcq-bilingual-stacked';
    const mcqSlides = unique.filter(isMcqSlide);
    const withNum = mcqSlides.filter((s) => typeof s.questionNumber === 'number');
    if (withNum.length >= Math.max(2, mcqSlides.length * 0.6)) {
      const nonMcq = unique.filter((s) => !isMcqSlide(s));
      mcqSlides.sort((a, b) => (a.questionNumber ?? 9999) - (b.questionNumber ?? 9999));
      return { slides: [...mcqSlides, ...nonMcq], removed };
    }
  }

  return { slides: unique, removed };
}

async function buildExtractionUnits(
  rawFiles: unknown[],
): Promise<{ units: ExtractionUnit[]; error?: string }> {
  const units: ExtractionUnit[] = [];
  let totalPdfPages = 0;

  for (let i = 0; i < Math.min(rawFiles.length, MAX_FILES); i++) {
    const item = rawFiles[i];
    const dataUrl =
      typeof item === 'string'
        ? item
        : typeof item === 'object' && item !== null && 'dataUrl' in item
          ? String((item as { dataUrl: unknown }).dataUrl)
          : '';
    const rawName =
      typeof item === 'object' && item !== null && 'name' in item
        ? sanitizeString((item as { name: unknown }).name, 80)
        : `File ${i + 1}`;

    const parsed = parseDataUrl(dataUrl);
    if (!parsed) {
      return {
        units: [],
        error: `Could not read "${rawName}". Please upload PNG, JPG, WEBP, PDF, or DOCX files under 15 MB each.`,
      };
    }

    if (ALLOWED_IMAGE_MIMES.has(parsed.mimeType)) {
      units.push({
        kind: 'image',
        label: rawName || `Image ${i + 1}`,
        mimeType: parsed.mimeType,
        base64: parsed.base64,
      });
    } else if (parsed.mimeType === PDF_MIME) {
      try {
        const buffer = Buffer.from(parsed.base64, 'base64');
        const srcDoc = await PDFDocument.load(buffer, { ignoreEncryption: true });
        const pageCount = srcDoc.getPageCount();
        if (pageCount === 0) {
          return { units: [], error: `The PDF "${rawName}" has no pages.` };
        }
        const remainingBudget = MAX_PDF_PAGES_TOTAL - totalPdfPages;
        const pagesToRead = Math.min(pageCount, Math.max(0, remainingBudget));
        for (let p = 0; p < pagesToRead; p++) {
          const singleDoc = await PDFDocument.create();
          const [copied] = await singleDoc.copyPages(srcDoc, [p]);
          singleDoc.addPage(copied);
          const bytes = await singleDoc.save();
          units.push({
            kind: 'pdf',
            label: `${rawName} · p.${p + 1}/${pageCount}`,
            base64: Buffer.from(bytes).toString('base64'),
          });
          totalPdfPages += 1;
        }
      } catch {
        // If pdf-lib fails to split a quirky PDF, pass it whole as a single PDF unit
        units.push({
          kind: 'pdf',
          label: rawName,
          base64: parsed.base64,
        });
      }
    } else if (parsed.mimeType === DOCX_MIME) {
      try {
        const buffer = Buffer.from(parsed.base64, 'base64');
        const result = await mammoth.extractRawText({ buffer });
        const extracted = result.value?.trim() || '';
        if (!extracted) {
          return {
            units: [],
            error: `No readable text was found inside "${rawName}".`,
          };
        }
        const chunks = splitTextIntoChunks(extracted, 4200);
        chunks.forEach((chunk, cIdx) => {
          units.push({
            kind: 'text',
            label: chunks.length > 1 ? `${rawName} · part ${cIdx + 1}/${chunks.length}` : rawName,
            text: chunk,
          });
        });
      } catch {
        return {
          units: [],
          error: `Could not extract content from "${rawName}". Please make sure it is a valid .docx file.`,
        };
      }
    }
  }

  return { units };
}

const RICH_VISUAL_ELEMENTS_GUIDE = `RICH VISUAL DESIGN & IMAGE REPLICATION (choose the BEST layout automatically — NEVER flatten image tables or mind maps into plain bullets, and NEVER skip points from long notes):
- "table" (tableHeaders, tableRows, tableHeaderTone, tableNote): ALWAYS use "table" to replicate ANY table, grid, schedule, matrix, weightage chart, differences chart, or structured tabular notes shown in an uploaded image/PDF — preserve EVERY column header in tableHeaders and EVERY visible row cell-for-cell in tableRows (even 8–20+ rows; overflow rows shift cleanly to continuation table slides automatically).
- "mindmap" (mindmapData: { center, subtitle, style: "radial"|"tree", branches: [{ title, detail, children, accent }] }): ALWAYS use "mindmap" whenever an uploaded image/PDF shows a mind map, concept map, spider diagram, classification tree, hierarchy, or radial notes diagram — OR whenever structuring a central concept into visual branches + sub-points helps a teacher explain cleanly on the board. Use style "tree" for top-down branching hierarchies/classifications, and "radial" for central hub-and-spokes diagrams.
- "labeled-diagram" (diagramData: { diagramType: "map"|"anatomy"|"physics"|"chemistry"|"flowchart"|"custom", backgroundMode: "hybrid", imageFilter: "clean", pins: [{ number, x, y, labelX, labelY, label, detail, region, color }], arrows: [{ fromX, fromY, toX, toY, label, color, dashed }], legend: [{ label, color }] }, sourceImageIndex: 0): ALWAYS use "labeled-diagram" for ANY handwritten map, geographical/political/river map, labeled biology/anatomy diagram, physics optics/circuit/force diagram, or chemistry apparatus drawing WITH labels or arrows! Put EVERY handwritten label as a pin with exact (x, y) anchor coordinates (0–100% of the image width/height) and clean spread-out (labelX, labelY) callout positions. Set sourceImageIndex to the 0-based index of the uploaded image so the clean scanned map stays faithfully behind the crisp editable labels!
- "chart" (chartData: { type: "bar"|"horizontal-bar"|"line"|"area"|"pie"|"donut", unit, series: [{label, value}], sourceNote }): quantitative trends, percentages, distributions, comparisons, growth over years, topic weightage, composition/shares, or numerical graphs in the source.
- "comparison" (comparisonLeft: {title, items}, comparisonRight: {title, items}): side-by-side "X vs Y" (e.g., Mitosis vs Meiosis, AC vs DC, Pros vs Cons, Old vs New).
- "timeline" (timelineItems: [{label, title, body}]): historical events, stages, evolution, milestones, eras, or chronological sequences.
- "kpi-grid" (stats: [{value, label, detail}]): 2–4 standout constants, dates, percentages, articles, ratios, or headline exam numbers.
- "process-flow" (flowSteps: [{badge, title, detail}]): step-by-step mechanisms, cycles, reactions, workflows, bill-to-law, algorithms, or solving frameworks.
- "card-grid-3" / "card-grid-4" (cards: [{marker, title, body, accent}]): 3 or 4 pillars, laws, types, properties, classifications, or key pillars.
- "two-column" (leftPanel: {eyebrow, title, body, variant}, rightHeading, rightBody, bullets): featured definition/concept box alongside detailed notes or examples.
- "quote" (quoteText, quoteAttribution): famous laws, definitions, constitutional principles, or memorable one-line takeaways.
- "formula" (formula, formulaCaption, bullets): core equations in LaTeX (without outer $).
- "worked-example" (steps: [{stepTitle, content, formula}], callout): numerical problems and derivations.
- OVERFLOW CONTINUATION RULE: If a topic/section in notes has many points (e.g., 7–15 points), include ALL of them cleanly in bullets (max 4–5 concise points per slide OR include them all cleanly so continuation "(Cont.)" slides carry overflow automatically without dropping ANY point).`;

function getDeckTypeGuide(deckType: string): string {
  const guides: Record<string, string> = {
    mcq: 'Create an MCQ Practice Deck. Turn EVERY extracted question into its own dedicated "mcq" slide with exact options A, B, C, D, original questionNumber, difficulty, examTag, correctAnswer (use printed answer if visible, or solve accurately if not), and a concise, helpful explanation. If the source contains reference tables, mind maps, charts, or formula sheets, replicate them faithfully as "table", "mindmap", "chart", or "formula" slides.',
    notes:
      `Create a rich, visually varied Lecture Notes Deck. Replicate any image table faithfully as "table" and any mind map / concept tree faithfully as "mindmap". Vary layouts naturally across "mindmap", "table", "chart", "comparison", "timeline", "kpi-grid", "process-flow", "card-grid-3", "card-grid-4", "two-column", "quote", and "formula" slides without dropping any points.\n${RICH_VISUAL_ELEMENTS_GUIDE}`,
    hybrid:
      `Create a Concept + Quiz Hybrid Deck. Teach core concepts using rich visual slides ("mindmap", "table", "chart", "comparison", "timeline", "kpi-grid", "process-flow", "card-grid-3"/"card-grid-4", "two-column", "formula") AND turn every extracted MCQ question into its own dedicated "mcq" slide with exact options A-D, correctAnswer, and explanation.\n${RICH_VISUAL_ELEMENTS_GUIDE}`,
    revision:
      `Create a Rapid Revision Deck. Pack high-yield takeaways across visual "mindmap" concept trees, "kpi-grid" stats, "table" cheat sheets, "comparison" contrasts, "process-flow" diagrams, "chart" weightage/trends, "timeline" sequences, "formula" highlights, and exam traps in "callout" boxes, plus any extracted MCQs.\n${RICH_VISUAL_ELEMENTS_GUIDE}`,
    'worked-examples':
      `Create a Worked Examples / Problem Set Deck. Break problems into "worked-example" slides with numbered "steps" and final answer in "callout", use "process-flow" for solving strategy, "mindmap" for formula/method trees, "table"/"chart" for input data or results, "formula" for governing equations, and "mcq" slides for practice questions.\n${RICH_VISUAL_ELEMENTS_GUIDE}`,
  };
  return guides[deckType] || guides.hybrid;
}


const app = express();
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });
  app.use(express.json({ limit: '45mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/providers', (_req, res) => {
    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    res.json({
      geminiConfigured: Boolean(geminiKey && geminiKey !== 'MY_GEMINI_API_KEY'),
    });
  });

  app.post('/api/generate-deck', async (req, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const prompt = sanitizeString(body.prompt, 2500);
      const rawDeckType = sanitizeString(body.deckType, 40);
      const deckType = ALLOWED_DECK_TYPES.has(rawDeckType) ? rawDeckType : 'hybrid';
      const rawCompiler = sanitizeString(body.compilerTarget, 40);
      const compilerTarget = ALLOWED_COMPILERS.has(rawCompiler) ? rawCompiler : 'pptx';
      const classLabel = sanitizeString(body.classLabel, 120);
      const instituteName = sanitizeString(body.instituteName, 120) || 'Kalpvriksha Tutorials';
      const subjectHint = sanitizeString(body.subject, 120);
      const includeAnswers = body.includeAnswers !== false;
      const includeSummary = body.includeSummary !== false;
      const overflowMode: 'shift' | 'fit' = body.overflowMode === 'fit' ? 'fit' : 'shift';
      const isAuto = body.slideCountHint === 'auto' || body.slideCountHint == null;
      const fixedTarget =
        !isAuto && typeof body.slideCountHint === 'number'
          ? Math.max(3, Math.min(80, Math.round(body.slideCountHint)))
          : null;

      const rawFiles = Array.isArray(body.images) ? body.images : [];
      const { units, error: unitErr } = await buildExtractionUnits(rawFiles);
      if (unitErr) {
        res.status(400).json({ error: unitErr });
        return;
      }
      if (units.length === 0 && prompt.length < 10) {
        res.status(400).json({
          error: 'Please upload at least one image, PDF, or DOCX file, or describe the topic in the prompt.',
        });
        return;
      }

      const ai = getGeminiClient();
      const inputContent: Array<
        | { type: 'image'; mime_type: string; data: string }
        | { type: 'document'; mime_type: string; data: string }
        | { type: 'text'; text: string }
      > = [];
      for (const u of units) {
        if (u.kind === 'image') {
          inputContent.push({ type: 'image', mime_type: u.mimeType, data: u.base64 });
        } else if (u.kind === 'pdf') {
          inputContent.push({ type: 'document', mime_type: PDF_MIME, data: u.base64 });
        } else {
          inputContent.push({ type: 'text', text: `[Source: ${u.label}]\n${u.text}` });
        }
      }
      inputContent.push({
        type: 'text',
        text: `Institute: ${instituteName}\n${
          classLabel ? `Class: ${classLabel}\n` : ''
        }${
          subjectHint ? `Subject: ${subjectHint}\n` : ''
        }Format: ${deckType}\nCompiler: ${compilerTarget}\nRequest: ${
          prompt || 'Extract ALL questions, notes, and formulas into clean digital-board slides.'
        }`,
      });

      const interaction = await runGeminiWithModelFallback((model, allowThinkingConfig) =>
        ai.interactions.create({
          model,
          system_instruction: `You are an expert educational content extractor and slide designer working in two strict stages:
Stage A (Content Extraction): Extract 100% of every readable point, heading, cell, branch, formula, and question faithfully from every uploaded image/PDF/DOCX. If rotated 90° or 270°, read upright.
Stage B (PPT Structure Design): Map all extracted content into matched PowerPoint layouts covering every single point.
1. Preserve the EXACT original language (keep Hindi/Devanagari as clean Unicode Devanagari, English as English) unless the teacher explicitly asks to translate.
2. Put math formulas in valid LaTeX in the "formula" field (without outer $ delimiters). Never wrap text in markdown asterisks or #.
3. ${fixedTarget ? `Target roughly ${fixedTarget} slides.` : 'AUTO MODE: Create as many slides as needed so EVERY SINGLE question and concept is included without skipping anything.'}
4. Every "mcq" slide MUST include non-empty questionText, all 4 options A-D, questionNumber, ${includeAnswers ? 'correctAnswer, and explanation' : 'and a brief hint in explanation'}. For "Match the Following" (List-I / List-II) questions, include BOTH List-I and List-II lines separated by \\n inside questionText, and put the 4 matching code combinations inside options A-D. Never leave an MCQ slide blank or place answers only on a summary slide.
5. Replicate any visible TABLE cell-for-cell using "layout": "table" (all headers & rows) and any MIND MAP / concept tree / spider diagram using "layout": "mindmap" with complete "mindmapData". ${
            overflowMode === 'fit'
              ? 'OVERFLOW RULE (ADJUST & FIT ON SAME SLIDE): Keep all related points consolidated on the same slide without dropping any item so nothing overflows needlessly.'
              : 'OVERFLOW RULE (SHIFT TO NEXT SLIDE): For long notes (>5 bullets or >6 table rows), include ALL points so continuation slides preserve everything cleanly.'
          }
6. ${includeSummary ? 'Include a concise final "summary" slide.' : ''}
7. Deck format rule: ${getDeckTypeGuide(deckType)}`,
          input: inputContent,
          ...(allowThinkingConfig ? { generation_config: { thinking_level: 'low' as const } } : {}),
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: SLIDE_SCHEMA,
          },
          store: false,
        }),
      );

      const parsedJson = safeParseJsonObject(interaction.output_text || '');
      const rawSlides = parsedJson && Array.isArray(parsedJson.slides) ? parsedJson.slides : [];
      if (!parsedJson || rawSlides.length === 0) {
        res.status(502).json({ error: 'No slides could be extracted from the provided input.' });
        return;
      }

      const rawNormalized = rawSlides.map((s, idx) =>
        normalizeSlide((s ?? {}) as Record<string, unknown>, idx),
      );
      const slides =
        overflowMode === 'fit'
          ? applyFitModeIfDense(rawNormalized)
          : paginateOverflowSlidesServer(rawNormalized);
      res.json({
        deckTitle: sanitizeString(parsedJson.deckTitle, 180) || 'Untitled Lecture Deck',
        deckSubtitle:
          sanitizeString(parsedJson.deckSubtitle, 240) ||
          [classLabel, instituteName].filter(Boolean).join(' · '),
        subject: sanitizeString(parsedJson.subject, 100) || subjectHint || 'General Studies',
        extractedSummary: sanitizeString(parsedJson.extractedSummary, 500) || undefined,
        slides,
      });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/generate-deck-stream', async (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    let clientClosed = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        clientClosed = true;
      }
    });

    const keepAlive = setInterval(() => {
      if (clientClosed || res.writableEnded) {
        clearInterval(keepAlive);
        return;
      }
      res.write(': keepalive\n\n');
    }, 5000);

    const cleanup = () => {
      clearInterval(keepAlive);
    };

    const sendEvent = (event: string, data: Record<string, unknown>) => {
      if (clientClosed || res.writableEnded) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const prompt = sanitizeString(body.prompt, 2500);
      const rawDeckType = sanitizeString(body.deckType, 40);
      const deckType = ALLOWED_DECK_TYPES.has(rawDeckType) ? rawDeckType : 'hybrid';
      const rawCompiler = sanitizeString(body.compilerTarget, 40);
      const compilerTarget = ALLOWED_COMPILERS.has(rawCompiler) ? rawCompiler : 'pptx';
      const classLabel = sanitizeString(body.classLabel, 120);
      const instituteName = sanitizeString(body.instituteName, 120) || 'Kalpvriksha Tutorials';
      const subjectHint = sanitizeString(body.subject, 120);
      const includeAnswers = body.includeAnswers !== false;
      const includeSummary = body.includeSummary !== false;
      const overflowMode: 'shift' | 'fit' = body.overflowMode === 'fit' ? 'fit' : 'shift';
      const bilingualMcq = body.bilingualMcq === true;
      const bilingualMcqLayout: 'split' | 'stacked' =
        body.bilingualMcqLayout === 'stacked' ? 'stacked' : 'split';
      const bilingualLayoutName =
        bilingualMcqLayout === 'stacked' ? 'mcq-bilingual-stacked' : 'mcq-bilingual';
      const isAuto = body.slideCountHint === 'auto' || body.slideCountHint == null;
      const fixedTarget =
        !isAuto && typeof body.slideCountHint === 'number'
          ? Math.max(3, Math.min(80, Math.round(body.slideCountHint)))
          : null;

      sendEvent('status', {
        phase: 'prepare',
        percent: 6,
        headline: 'Validating uploaded files and parsing pages',
        stepId: 'prepare',
        stepStatus: 'active',
        stepLabel: 'Preparing uploaded files',
      });

      const rawFiles = Array.isArray(body.images) ? body.images : [];
      const { units, error: unitErr } = await buildExtractionUnits(rawFiles);
      if (unitErr) {
        sendEvent('error', { message: unitErr });
        cleanup();
        res.end();
        return;
      }

      if (units.length === 0 && prompt.length < 10) {
        sendEvent('error', {
          message:
            'Please upload at least one image, PDF, or DOCX file, or describe the topic in the prompt.',
        });
        cleanup();
        res.end();
        return;
      }

      const ai = getGeminiClient();
      const usePerPageBatching = (isAuto && units.length >= 2) || units.length >= 3;

      sendEvent('status', {
        phase: 'analyze',
        percent: 14,
        headline:
          units.length > 0
            ? `Prepared ${units.length} page${units.length === 1 ? '' : 's'} for complete extraction`
            : 'Analyzing prompt and planning deck',
        stepId: 'prepare',
        stepStatus: 'done',
        stepLabel:
          units.length > 0
            ? `Prepared ${units.length} page${units.length === 1 ? '' : 's'} / chunk${units.length === 1 ? '' : 's'}`
            : 'Prepared deck prompt',
        nextStepId: 'analyze',
        nextStepLabel: usePerPageBatching
          ? `Extracting all items across ${units.length} pages`
          : 'Reading notes, formulas, and MCQs',
      });

      // -------- PATH A: Multi-page exhaustive extraction (never misses questions!) --------
      if (usePerPageBatching) {
        const allSlides: Array<ReturnType<typeof normalizeSlide>> = [];
        const allTitles: string[] = [];
        let deckTitle = '';
        let deckSubtitle = '';
        let detectedSubject = subjectHint;
        let combinedThoughts = '';
        const thinkingStartAt = Date.now();

        for (let uIdx = 0; uIdx < units.length; uIdx++) {
          if (clientClosed) break;
          const unit = units[uIdx];
          const basePct = 14 + Math.round((uIdx / units.length) * 76);

          sendEvent('status', {
            phase: uIdx === 0 ? 'thinking' : 'generating',
            percent: basePct,
            headline: `Scanning ${uIdx + 1} of ${units.length}: ${unit.label}`,
            stepId: uIdx === 0 ? 'analyze' : undefined,
            stepStatus: uIdx === 0 ? 'done' : undefined,
            nextStepId: 'generating',
            nextStepLabel: `Extracting page ${uIdx + 1} of ${units.length} (${allSlides.length} slides found)`,
          });

          const pageInstruction = `You are performing COMPLETE, ZERO-SKIP extraction of ONE page/section from a teacher's exam paper, PDF, DOCX, or handwritten notes.
CRITICAL RULES:
1. EXTRACT EVERY SINGLE VISIBLE QUESTION, MCQ (with exact options A, B, C, D and printed questionNumber), definition, formula, and concept on this page. DO NOT skip, truncate, summarize, or drop ANY question — even if there are 15 or 20 questions on this single page!
2. If the image or scan is rotated sideways (90° or 270°) or upside down, mentally rotate it and read EVERY column cleanly in upright orientation.
3. ${
            bilingualMcq
              ? 'MANDATORY BILINGUAL TRANSLATION: Because Bilingual MCQ mode is ON, you MUST populate BOTH pure Unicode Devanagari Hindi (questionTextHi, optionsHi A-D, explanationHi) AND accurate natural English (questionText, options A-D, explanation) for EVERY MCQ. If the page is only in Hindi, TRANSLATE every stem, numbered statement, Assertion/Reason, List-I/List-II, option A-D, and explanation into crisp English — NEVER copy Hindi into the English fields. If the page is only in English, translate accurately into Hindi.'
              : 'Preserve the EXACT original language of the source text (e.g., Hindi/Devanagari stays pure crisp Unicode Devanagari, English stays English) unless the teacher\'s request explicitly asks to translate.'
          }
4. Put math expressions in valid LaTeX syntax inside the "formula" field (without outer $ delimiters). Never wrap normal text in markdown ** or #.
5. Do NOT emit a generic "title" slide or "summary" slide for this page — return ONLY the extracted content / MCQ slides from this page (except include deckTitle, deckSubtitle, and subject metadata).
6. For every MCQ slide: ${
            bilingualMcq
              ? `use "layout": "${bilingualLayoutName}" with BOTH accurate Hindi (Unicode Devanagari in questionTextHi, optionsHi A-D, explanationHi) AND accurate English (questionText, options A-D, explanation). NEVER copy Hindi into English fields or vice-versa.`
              : 'use "layout": "mcq" with exact options A/B/C/D.'
          } NEVER include "(A) ... (B) ... (C) ... (D) ..." options inside questionText or questionTextHi — put options strictly in the options / optionsHi arrays as [{"label":"A","text":"..."},{"label":"B","text":"..."},{"label":"C","text":"..."},{"label":"D","text":"..."}]. For "Match the Following" (List-I / List-II) or multi-statement (1., 2., 3., 4.) questions, write each line separated by \\n inside questionText / questionTextHi. NEVER put MCQ answers only in a summary slide. Preserve exact printed questionNumber and ${
            includeAnswers
              ? 'use the printed answer key (उत्तर) if shown or solve accurately for correctAnswer, with concise explanation'
              : 'include a short hint in explanation'
          }.
7. If the page contains any TABLE (grid, syllabus table, comparison table, formula matrix, data rows) replicate it cell-for-cell using "layout": "table" with all headers & rows intact. If the page contains any MIND MAP, concept tree, spider diagram, or branching classification hierarchy, replicate it using "layout": "mindmap" with "mindmapData" ({ center, style: "radial" | "tree", branches: [{ title, detail, children }] }). Never compress a long note section by dropping points — emit all points across crisp continuation slides.
8. Deck format style: ${getDeckTypeGuide(deckType)}`;

          const unitInput: Array<
            | { type: 'image'; mime_type: string; data: string }
            | { type: 'document'; mime_type: string; data: string }
            | { type: 'text'; text: string }
          > = [];

          if (unit.kind === 'image') {
            unitInput.push({ type: 'image', mime_type: unit.mimeType, data: unit.base64 });
          } else if (unit.kind === 'pdf') {
            unitInput.push({ type: 'document', mime_type: PDF_MIME, data: unit.base64 });
          } else {
            unitInput.push({ type: 'text', text: unit.text });
          }

          unitInput.push({
            type: 'text',
            text: `Page ${uIdx + 1} of ${units.length} (${unit.label}).\nTeacher request: ${
              prompt || 'Extract every single question and note from this page completely.'
            }\nExtract ALL visible items without skipping any.`,
          });

          if (uIdx > 0) {
            // Brief pacing gap reduces back-to-back RPM 429 bursts on multi-page decks
            await new Promise((resolve) => setTimeout(resolve, 1500));
            if (clientClosed) break;
          }

          let parsed: Record<string, unknown> | null = null;
          let pageSkippedReason: string | null = null;
          try {
            const interaction = await runGeminiWithModelFallback(
              (model, allowThinkingConfig) =>
                ai.interactions.create({
                  model,
                  system_instruction: pageInstruction,
                  input: unitInput,
                  ...(allowThinkingConfig
                    ? { generation_config: { thinking_level: 'low' } }
                    : {}),
                  response_format: {
                    type: 'text',
                    mime_type: 'application/json',
                    schema: SLIDE_SCHEMA,
                  },
                  store: false,
                }),
              (failedModel, nextModel) => {
                if (clientClosed) return;
                sendEvent('thought', {
                  delta: `Page ${uIdx + 1}/${units.length}: ${failedModel} rate-limited — switching to ${nextModel}…\n`,
                  thinkingMs: Date.now() - thinkingStartAt,
                });
              },
            );

            if (clientClosed) break;
            parsed = safeParseJsonObject(interaction.output_text || '');
          } catch (pageErr) {
            const errMsg = pageErr instanceof Error ? pageErr.message : String(pageErr);
            const isAuthError =
              errMsg === 'MISSING_API_KEY' ||
              /API_KEY_INVALID|PERMISSION_DENIED|\b403\b/i.test(errMsg);
            if (isAuthError || allSlides.length === 0) {
              throw pageErr;
            }
            pageSkippedReason = isGeminiRateLimitOrTransient(pageErr)
              ? 'rate limit reached after retries'
              : 'temporary error';
          }

          if (clientClosed) break;

          if (pageSkippedReason) {
            const msg = `Page ${uIdx + 1}/${units.length} (${unit.label}): skipped (${pageSkippedReason}) — keeping ${allSlides.length} already-extracted slide${allSlides.length === 1 ? '' : 's'}.\n`;
            combinedThoughts += msg;
            sendEvent('thought', {
              delta: msg,
              thinkingMs: Date.now() - thinkingStartAt,
            });
          } else if (parsed) {
            if (!deckTitle && typeof parsed.deckTitle === 'string' && parsed.deckTitle.trim()) {
              deckTitle = sanitizeString(parsed.deckTitle, 180);
            }
            if (!deckSubtitle && typeof parsed.deckSubtitle === 'string' && parsed.deckSubtitle.trim()) {
              deckSubtitle = sanitizeString(parsed.deckSubtitle, 240);
            }
            if (!detectedSubject && typeof parsed.subject === 'string' && parsed.subject.trim()) {
              detectedSubject = sanitizeString(parsed.subject, 100);
            }
            const rawSlides = Array.isArray(parsed.slides) ? parsed.slides : [];
            let pageSlides = rawSlides
              .map((s, idx) =>
                normalizeSlide((s ?? {}) as Record<string, unknown>, allSlides.length + idx, {
                  preserveMissingTranslation: bilingualMcq,
                }),
              )
              .filter((s) => s.layout !== 'title' && s.layout !== 'summary');

            for (let psIdx = 0; psIdx < pageSlides.length; psIdx++) {
              let ps = pageSlides[psIdx];
              if (bilingualMcq && ps.layout === 'mcq') {
                ps = { ...ps, layout: bilingualLayoutName };
              }
              if (isMcqSlideIncomplete(ps)) {
                ps = await repairIncompleteMcqSlide(
                  ai,
                  ps,
                  [unit],
                  bilingualMcq,
                  bilingualLayoutName,
                  includeAnswers,
                );
              }
              pageSlides[psIdx] = ps;
            }
            if (bilingualMcq && pageSlides.length > 0) {
              const translated = await ensureBilingualMcqSlides(ai, pageSlides, bilingualLayoutName);
              pageSlides = translated.slides;
            }

            for (const ps of pageSlides) {
              allSlides.push(ps);
              allTitles.push(
                ps.layout === 'mcq' && ps.questionNumber
                  ? `Q${ps.questionNumber}. ${ps.title}`
                  : ps.title,
              );
            }

            const msg = `Page ${uIdx + 1}/${units.length} (${unit.label}): extracted ${pageSlides.length} slide${pageSlides.length === 1 ? '' : 's'} (total: ${allSlides.length}).\n`;
            combinedThoughts += msg;
            sendEvent('thought', {
              delta: msg,
              thinkingMs: Date.now() - thinkingStartAt,
            });
          } else {
            const msg = `Page ${uIdx + 1}/${units.length} (${unit.label}): no structured items found.\n`;
            combinedThoughts += msg;
            sendEvent('thought', {
              delta: msg,
              thinkingMs: Date.now() - thinkingStartAt,
            });
          }

          const donePct = 14 + Math.round(((uIdx + 1) / units.length) * 78);
          sendEvent('progress', {
            phase: 'generating',
            percent: Math.min(93, donePct),
            slidesDetected: allSlides.length,
            targetSlides: 'auto',
            outputItems: allTitles.slice(-18),
            headline: `Extracted ${allSlides.length} slides from ${uIdx + 1}/${units.length} pages`,
          });
        }

        if (clientClosed) {
          cleanup();
          res.end();
          return;
        }

        sendEvent('status', {
          phase: 'finalize',
          percent: 96,
          headline: 'Removing duplicates and assembling final deck',
          stepId: 'generating',
          stepStatus: 'done',
          nextStepId: 'finalize',
          nextStepLabel: 'Finalizing slides',
        });

        const { slides: dedupedRaw, removed } = dedupeAndSortSlides(allSlides, deckType);
        const dedupedSlides =
          overflowMode === 'fit'
            ? applyFitModeIfDense(dedupedRaw)
            : paginateOverflowSlidesServer(dedupedRaw);
        if (dedupedSlides.length === 0) {
          sendEvent('error', {
            message: 'No readable questions or notes could be extracted. Please try clearer files.',
          });
          cleanup();
          res.end();
          return;
        }

        const finalTitle = deckTitle || `${detectedSubject || 'Lecture'} Practice Deck`;
        const finalSubtitle =
          deckSubtitle || [classLabel, instituteName].filter(Boolean).join(' · ');

        const finalSlides: Array<ReturnType<typeof normalizeSlide>> = [
          normalizeSlide(
            {
              layout: 'title',
              kicker: `${detectedSubject || 'Course'} · ${dedupedSlides.length} Slides`,
              title: finalTitle,
              subtitle: finalSubtitle,
              speakerNotes: `Auto-extracted from ${units.length} source page(s).${
                removed > 0 ? ` Removed ${removed} overlapping duplicate item(s).` : ''
              }`,
            },
            0,
          ),
          ...dedupedSlides,
        ];

        if (includeSummary) {
          const mcqList = dedupedSlides.filter(
            (s) =>
              (s.layout === 'mcq' ||
                s.layout === 'mcq-bilingual' ||
                s.layout === 'mcq-bilingual-stacked') &&
              s.correctAnswer,
          );
          const summaryBullets =
            mcqList.length > 0
              ? [
                  `Total items extracted: ${dedupedSlides.length}${
                    removed > 0 ? ` (${removed} overlapping duplicates removed)` : ''
                  }.`,
                  ...Array.from({ length: Math.ceil(Math.min(mcqList.length, 40) / 8) }, (_, row) => {
                    const slice = mcqList.slice(row * 8, row * 8 + 8);
                    return slice
                      .map((m, idx) => `Q${m.questionNumber ?? row * 8 + idx + 1}: ${m.correctAnswer}`)
                      .join('  ·  ');
                  }),
                ]
              : [
                  `Extracted ${dedupedSlides.length} structured slides from ${units.length} source page(s).`,
                  'Review key concepts and formulas before presenting on the digital board.',
                ];

          finalSlides.push(
            normalizeSlide(
              {
                layout: 'summary',
                kicker: 'Session Recap',
                title: mcqList.length > 0 ? 'Answer Key & Summary' : 'Key Takeaways',
                subtitle: `${finalTitle} · ${mcqList.length > 0 ? `${mcqList.length} MCQs` : `${dedupedSlides.length} slides`}`,
                bullets: summaryBullets.slice(0, 6),
              },
              finalSlides.length,
            ),
          );
        }

        // If user picked a fixed slide count, keep title + first N-1 items neatly
        const outputSlides =
          fixedTarget && finalSlides.length > fixedTarget
            ? finalSlides.slice(0, fixedTarget)
            : finalSlides;

        sendEvent('complete', {
          deckTitle: finalTitle,
          deckSubtitle: finalSubtitle,
          subject: detectedSubject || subjectHint || 'General Studies',
          extractedSummary: `Extracted ${dedupedSlides.length} unique slides across ${units.length} page(s)${
            removed > 0 ? ` (${removed} duplicates merged)` : ''
          }.`,
          slides: outputSlides,
          thinkingSummary: combinedThoughts.trim() || undefined,
        });
        cleanup();
        res.end();
        return;
      }

      // -------- PATH B: Single-page / Prompt-only streaming extraction --------
      const slideInstruction = fixedTarget
        ? `Target roughly ${fixedTarget} slides unless uploaded questions require extra slides.`
        : 'AUTO MODE: Create as many slides as needed so EVERY SINGLE readable question, MCQ, formula, and note is captured on its own crisp slide. Do NOT skip or summarize any question.';

      const systemInstruction = `You are an expert educational content designer preparing crisp, classroom-ready 16:9 digital-board presentation slides for teachers and coaching institutes.
Rules:
1. Extract ALL readable text, definitions, derivations, numerical values, equations, and MCQ questions/options faithfully from the uploaded file/image. If rotated 90° or 270°, read it upright.
2. ${
        bilingualMcq
          ? 'MANDATORY BILINGUAL TRANSLATION: Because Bilingual MCQ mode is ON, you MUST populate BOTH pure Unicode Devanagari Hindi (questionTextHi, optionsHi A-D, explanationHi) AND accurate natural English (questionText, options A-D, explanation) for EVERY MCQ. If the source is only in Hindi, TRANSLATE every stem, numbered statement, Assertion/Reason, List-I/List-II, option A-D, and explanation into crisp English — NEVER copy Hindi into English fields. If the source is only in English, translate accurately into Hindi.'
          : 'Preserve the EXACT original language of the source (keep Hindi/Devanagari as pure crisp Unicode Devanagari, English as English) unless the teacher explicitly asks to translate.'
      }
3. Express mathematical formulas in valid LaTeX syntax inside the "formula" field (without outer $$ or $ delimiters).
4. NEVER wrap bullets in markdown asterisks (**bold**) or hash symbols (#). Output plain clean text.
5. ${slideInstruction}
6. Every MCQ slide MUST use ${
        bilingualMcq
          ? `"layout": "${bilingualLayoutName}" with BOTH Hindi (questionTextHi, optionsHi A-D, explanationHi in crisp Unicode Devanagari) AND English (questionText, options A-D, explanation). NEVER copy Hindi into English fields.`
          : '"layout": "mcq" with options A, B, C, D and questionText'
      }. NEVER include "(A) ... (B) ... (C) ... (D) ..." options inside questionText or questionTextHi — put options strictly in options / optionsHi arrays. For "Match the Following" (List-I / List-II) or multi-statement questions, include every line separated by \\n inside questionText and questionTextHi. Keep explanations concise (1-2 short sentences) so the JSON always completes cleanly. NEVER leave an MCQ blank or put its answer only on the summary slide. Include questionNumber and ${
        includeAnswers ? 'correctAnswer and a clear explanation' : 'a brief hint in explanation'
      }.
7. If the source shows any TABLE, replicate ALL its columns and rows cell-for-cell using "layout": "table". If the source shows any MIND MAP, spider diagram, concept tree, or hierarchy branches, build a "layout": "mindmap" slide with complete "mindmapData". If the source is a HANDWRITTEN MAP, geographic outline, or spatial LABELED DIAGRAM (rivers, passes, plateaus, borders, anatomy, circuit/apparatus labels), use "layout": "labeled-diagram", set "sourceImageIndex" to the 0-based image index, and extract EVERY handwritten pin/label verbatim (keeping Hindi/Devanagari or English) with accurate pinX/pinY and non-overlapping labelX/labelY (0–100%). For long notes (>5 bullets or >6 table rows), include ALL points so continuation slides preserve everything cleanly without losing any point.
8. ${includeSummary ? 'Include a concise final "summary" slide.' : 'No final summary slide is strictly required.'}
9. Deck type requirement: ${getDeckTypeGuide(deckType)}`;

      const inputContent: Array<
        | { type: 'image'; mime_type: string; data: string }
        | { type: 'document'; mime_type: string; data: string }
        | { type: 'text'; text: string }
      > = [];

      for (const u of units) {
        if (u.kind === 'image') {
          inputContent.push({ type: 'image', mime_type: u.mimeType, data: u.base64 });
        } else if (u.kind === 'pdf') {
          inputContent.push({ type: 'document', mime_type: PDF_MIME, data: u.base64 });
        } else {
          inputContent.push({ type: 'text', text: `[Source: ${u.label}]\n${u.text}` });
        }
      }

      inputContent.push({
        type: 'text',
        text: `Institute: ${instituteName}
${classLabel ? `Class / Batch: ${classLabel}\n` : ''}${subjectHint ? `Subject: ${subjectHint}\n` : ''}Deck Format: ${deckType}
Compiler Target: ${compilerTarget}
Teacher's Request: ${prompt || 'Extract ALL questions and notes into a crisp digital-board deck without skipping anything.'}`,
      });

      const stream = await runGeminiWithModelFallback(
        (model, allowThinkingConfig) =>
          ai.interactions.create({
            model,
            system_instruction: systemInstruction,
            input: inputContent,
            ...(allowThinkingConfig ? { generation_config: { thinking_level: 'low' } } : {}),
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: SLIDE_SCHEMA,
            },
            stream: true,
            store: false,
          }),
        (failedModel, nextModel) => {
          if (clientClosed) return;
          sendEvent('thought', {
            delta: `${failedModel} rate-limited — continuing with ${nextModel}…\n`,
            thinkingMs: 0,
          });
        },
      );

      let jsonBuffer = '';
      let thoughtBuffer = '';
      let enteredThinking = false;
      let enteredGenerating = false;
      let lastSlideCount = 0;
      let lastSeenTitleCount = 0;
      const detectedTitles: string[] = [];

      const startThinkingAt = Date.now();
      let thinkingEndAt = 0;

      for await (const event of stream) {
        if (clientClosed) break;

        const ev = event as {
          event_type?: string;
          step?: { type?: string };
          delta?: { type?: string; text?: string; summary?: string };
          interaction?: { output_text?: string };
        };

        if (
          ev.event_type === 'interaction.completed' &&
          typeof ev.interaction?.output_text === 'string' &&
          ev.interaction.output_text.trim().length > jsonBuffer.trim().length
        ) {
          jsonBuffer = ev.interaction.output_text;
        }

        if (ev.event_type === 'step.start') {
          if (ev.step?.type === 'thought' && !enteredThinking) {
            enteredThinking = true;
            sendEvent('status', {
              phase: 'thinking',
              percent: 30,
              headline: 'Thinking through slide layout and key takeaways',
              stepId: 'analyze',
              stepStatus: 'done',
              nextStepId: 'thinking',
              nextStepLabel: 'Thinking',
            });
          } else if (ev.step?.type === 'model_output' && !enteredGenerating) {
            enteredGenerating = true;
            if (!thinkingEndAt && enteredThinking) thinkingEndAt = Date.now();
            sendEvent('status', {
              phase: 'generating',
              percent: 45,
              headline: 'Generating structured slides',
              stepId: enteredThinking ? 'thinking' : 'analyze',
              stepStatus: 'done',
              thinkingMs: enteredThinking ? thinkingEndAt - startThinkingAt : 0,
              nextStepId: 'generating',
              nextStepLabel: fixedTarget ? `Drafting ~${fixedTarget} slides` : 'Drafting slides',
            });
          }
        } else if (ev.event_type === 'step.delta' && ev.delta) {
          const deltaType = ev.delta.type;
          if (deltaType === 'thought_summary' || deltaType === 'thought') {
            const chunk =
              typeof ev.delta.text === 'string'
                ? ev.delta.text
                : typeof ev.delta.summary === 'string'
                  ? ev.delta.summary
                  : '';
            if (chunk) {
              if (!enteredThinking) {
                enteredThinking = true;
                sendEvent('status', {
                  phase: 'thinking',
                  percent: 34,
                  headline: 'Thinking through slide layout and key takeaways',
                  stepId: 'analyze',
                  stepStatus: 'done',
                  nextStepId: 'thinking',
                  nextStepLabel: 'Thinking',
                });
              }
              thoughtBuffer += chunk;
              sendEvent('thought', {
                delta: chunk,
                thinkingMs: Date.now() - startThinkingAt,
              });
            }
          } else if (deltaType === 'text' && typeof ev.delta.text === 'string') {
            if (!enteredGenerating) {
              enteredGenerating = true;
              if (!thinkingEndAt && enteredThinking) thinkingEndAt = Date.now();
              sendEvent('status', {
                phase: 'generating',
                percent: 45,
                headline: 'Generating structured slides',
                stepId: enteredThinking ? 'thinking' : 'analyze',
                stepStatus: 'done',
                thinkingMs: enteredThinking ? thinkingEndAt - startThinkingAt : 0,
                nextStepId: 'generating',
                nextStepLabel: 'Drafting slides',
              });
            }
            jsonBuffer += ev.delta.text;

            const layoutMatches = jsonBuffer.match(
              /"layout"\s*:\s*"(?:title|section|concept|two-column|card-grid-3|card-grid-4|table|chart|timeline|kpi-grid|process-flow|mindmap|labeled-diagram|comparison|quote|closing|formula|mcq-bilingual-stacked|mcq-bilingual|mcq|worked-example|summary)"/g,
            );
            const slidesDetected = layoutMatches ? layoutMatches.length : 0;

            const titleMatches = Array.from(
              jsonBuffer.matchAll(
                /"layout"\s*:\s*"(?:title|section|concept|formula|labeled-diagram|mcq-bilingual-stacked|mcq-bilingual|mcq|worked-example|summary)"[^{}]{0,260}?"title"\s*:\s*"([^"\\]{2,80})"/g,
              ),
            );
            if (titleMatches.length > lastSeenTitleCount) {
              for (let i = lastSeenTitleCount; i < titleMatches.length; i++) {
                detectedTitles.push(titleMatches[i][1]);
              }
              lastSeenTitleCount = titleMatches.length;
            }

            if (slidesDetected > lastSlideCount) {
              lastSlideCount = slidesDetected;
              const denom = fixedTarget || Math.max(8, slidesDetected + 2);
              const ratio = Math.min(1, slidesDetected / denom);
              const percent = Math.min(93, Math.round(45 + ratio * 48));
              sendEvent('progress', {
                phase: 'generating',
                percent,
                slidesDetected,
                targetSlides: fixedTarget ?? 'auto',
                charsReceived: jsonBuffer.length,
                latestTitle: detectedTitles[detectedTitles.length - 1] || undefined,
                outputItems: detectedTitles.slice(-18),
                headline: fixedTarget
                  ? `Drafting slide ${slidesDetected} of ~${fixedTarget}`
                  : `Drafted ${slidesDetected} slide${slidesDetected === 1 ? '' : 's'}`,
              });
            }
          }
        }
      }

      if (clientClosed) {
        cleanup();
        res.end();
        return;
      }

      sendEvent('status', {
        phase: 'finalize',
        percent: 96,
        headline: 'Finalizing slide deck and math formatting',
        stepId: 'generating',
        stepStatus: 'done',
        nextStepId: 'finalize',
        nextStepLabel: 'Finalizing slides',
      });

      let parsedJson = safeParseJsonObject(jsonBuffer);
      let rawSlides = parsedJson && Array.isArray(parsedJson.slides) ? parsedJson.slides : [];

      // If streamed JSON truncated mid-object (common on fast streams), retry once non-streaming
      if ((!parsedJson || rawSlides.length === 0) && !clientClosed) {
        sendEvent('status', {
          phase: 'finalize',
          percent: 96,
          headline: 'Re-reading full JSON output to complete every slide',
        });
        try {
          const fallbackRes = await runGeminiWithModelFallback((model, allowThinkingConfig) =>
            ai.interactions.create({
              model,
              system_instruction: systemInstruction,
              input: inputContent,
              ...(allowThinkingConfig ? { generation_config: { thinking_level: 'low' as const } } : {}),
              response_format: {
                type: 'text',
                mime_type: 'application/json',
                schema: SLIDE_SCHEMA,
              },
              stream: false,
              store: false,
            }),
          );
          const fallbackParsed = safeParseJsonObject(fallbackRes.output_text || '');
          if (fallbackParsed && Array.isArray(fallbackParsed.slides) && fallbackParsed.slides.length > 0) {
            parsedJson = fallbackParsed;
            rawSlides = fallbackParsed.slides;
          }
        } catch (recoverErr) {
          console.error(
            'Non-stream recovery error:',
            recoverErr instanceof Error ? recoverErr.message : String(recoverErr),
          );
        }
      }

      if (!parsedJson || rawSlides.length === 0) {
        sendEvent('error', {
          message: 'No slides could be extracted from the provided input. Please try again.',
        });
        cleanup();
        res.end();
        return;
      }

      let slides = rawSlides.map((s, idx) => {
        const normalized = normalizeSlide((s ?? {}) as Record<string, unknown>, idx, {
          preserveMissingTranslation: bilingualMcq,
        });
        return bilingualMcq && normalized.layout === 'mcq'
          ? { ...normalized, layout: bilingualLayoutName }
          : normalized;
      });

      // Automatically repair any incomplete MCQ slide
      for (let i = 0; i < slides.length; i++) {
        if (isMcqSlideIncomplete(slides[i]) && !clientClosed) {
          sendEvent('status', {
            phase: 'finalize',
            percent: 96,
            headline: `Recovering complete text and options for Q${slides[i].questionNumber ?? i + 1}`,
          });
          slides[i] = await repairIncompleteMcqSlide(
            ai,
            slides[i],
            units,
            bilingualMcq,
            bilingualLayoutName,
            includeAnswers,
          );
        }
      }

      if (bilingualMcq && !clientClosed) {
        sendEvent('status', {
          phase: 'finalize',
          percent: 98,
          headline: 'Translating & verifying Hindi ↔ English MCQs…',
        });
        const translated = await ensureBilingualMcqSlides(ai, slides, bilingualLayoutName);
        slides = translated.slides;
      }

      slides =
        overflowMode === 'fit'
          ? applyFitModeIfDense(slides)
          : paginateOverflowSlidesServer(slides);

      sendEvent('complete', {
        deckTitle: sanitizeString(parsedJson.deckTitle, 180) || 'Untitled Lecture Deck',
        deckSubtitle:
          sanitizeString(parsedJson.deckSubtitle, 240) ||
          [classLabel, instituteName].filter(Boolean).join(' · '),
        subject: sanitizeString(parsedJson.subject, 100) || subjectHint || 'General Studies',
        extractedSummary: sanitizeString(parsedJson.extractedSummary, 500) || undefined,
        slides,
        thinkingSummary: thoughtBuffer.trim() || undefined,
      });
      cleanup();
      res.end();
    } catch (err) {
      const mapped = mapGeminiError(err);
      console.error('Stream generation error:', err instanceof Error ? err.message : String(err));
      sendEvent('error', { message: mapped.message });
      cleanup();
      res.end();
    }
  });

  // Single-page extraction endpoint for reliable multi-page uploads (one request per page)
  app.post('/api/extract-page', async (req, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const imageItem = body.image;
      if (!imageItem) {
        res.status(400).json({ error: 'Missing page file payload.' });
        return;
      }

      const prompt = sanitizeString(body.prompt, 4000);
      const deckType = sanitizeString(body.deckType, 40) || 'lecture';
      const includeAnswers = body.includeAnswers !== false;
      const bilingualMcq = body.bilingualMcq === true;
      const bilingualMcqLayout =
        sanitizeString(body.bilingualMcqLayout, 20) === 'stacked' ? 'stacked' : 'split';
      const bilingualLayoutName: 'mcq-bilingual' | 'mcq-bilingual-stacked' =
        bilingualMcqLayout === 'stacked' ? 'mcq-bilingual-stacked' : 'mcq-bilingual';
      const pageIndex = Math.max(0, Number(body.pageIndex) || 0);
      const totalPages = Math.max(1, Number(body.totalPages) || 1);
      const subjectHint = sanitizeString(body.subject, 100);

      const { units, error: unitError } = await buildExtractionUnits([imageItem]);
      if (unitError || units.length === 0) {
        res.status(400).json({ error: unitError || 'Could not read the uploaded page.' });
        return;
      }

      const ai = getGeminiClient();
      const pageInstruction = `You are performing COMPLETE, ZERO-SKIP extraction of ONE page/section from a teacher's exam paper, PDF, DOCX, or handwritten notes.
CRITICAL RULES:
1. EXTRACT EVERY SINGLE VISIBLE QUESTION, MCQ (with exact options A, B, C, D and printed questionNumber), definition, formula, and concept on this page. DO NOT skip, truncate, summarize, or drop ANY question — even if there are 15 or 20 questions on this single page!
2. If the image or scan is rotated sideways (90° or 270°) or upside down, mentally rotate it and read EVERY column cleanly in upright orientation.
3. ${
        bilingualMcq
          ? 'MANDATORY BILINGUAL TRANSLATION: Because Bilingual MCQ mode is ON, you MUST populate BOTH pure Unicode Devanagari Hindi (questionTextHi, optionsHi A-D, explanationHi) AND accurate natural English (questionText, options A-D, explanation) for EVERY MCQ. If this page is only in Hindi, TRANSLATE every stem, numbered statement, Assertion/Reason, List-I/List-II, option A-D, and explanation into crisp English — NEVER copy Hindi into the English fields. If this page is only in English, translate accurately into Hindi.'
          : 'Preserve the EXACT original language of the source text (e.g., Hindi/Devanagari stays pure crisp Unicode Devanagari, English stays English) unless the teacher\'s request explicitly asks to translate.'
      }
4. Put math expressions in valid LaTeX syntax inside the "formula" field (without outer $ delimiters). Never wrap normal text in markdown ** or #.
5. Do NOT emit a generic "title" slide or "summary" slide for this page — return ONLY the extracted content / MCQ slides from this page (except include deckTitle, deckSubtitle, and subject metadata).
6. For every MCQ slide: ${
        bilingualMcq
          ? `use "layout": "${bilingualLayoutName}" with BOTH accurate Hindi (Unicode Devanagari in questionTextHi, optionsHi A-D, explanationHi) AND accurate English (questionText, options A-D, explanation). NEVER copy Hindi into English fields.`
          : 'use "layout": "mcq" with exact options A/B/C/D.'
      } NEVER include "(A) ... (B) ... (C) ... (D) ..." options inside questionText or questionTextHi — put options strictly in the options / optionsHi arrays as [{"label":"A","text":"..."},{"label":"B","text":"..."},{"label":"C","text":"..."},{"label":"D","text":"..."}]. For "Match the Following" (List-I / List-II) or multi-statement (1., 2., 3., 4.) questions, write each line separated by \\n inside questionText / questionTextHi. NEVER put MCQ answers only in a summary slide. Preserve exact printed questionNumber and ${
        includeAnswers
          ? 'use the printed answer key (उत्तर) if shown or solve accurately for correctAnswer, with concise explanation'
          : 'include a short hint in explanation'
      }.
7. Replicate any image TABLE cell-for-cell using "layout": "table" (all headers & rows), any MIND MAP / concept tree using "layout": "mindmap" with complete "mindmapData", and any HANDWRITTEN MAP / geographic outline / spatial LABELED DIAGRAM using "layout": "labeled-diagram" with "sourceImageIndex": 0 and complete "diagramData" (all handwritten labels verbatim with accurate 0–100% pinX/pinY and offset labelX/labelY). Never skip points in long notes — preserve every bullet/row cleanly.
8. Deck format & rich visual elements style: ${getDeckTypeGuide(deckType)}`;

      const extractedSlides: Array<ReturnType<typeof normalizeSlide>> = [];
      let deckTitle = '';
      let deckSubtitle = '';
      let detectedSubject = subjectHint;

      for (let uIdx = 0; uIdx < units.length; uIdx++) {
        const unit = units[uIdx];
        const unitInput: Array<
          | { type: 'image'; mime_type: string; data: string }
          | { type: 'document'; mime_type: string; data: string }
          | { type: 'text'; text: string }
        > = [];

        if (unit.kind === 'image') {
          unitInput.push({ type: 'image', mime_type: unit.mimeType, data: unit.base64 });
        } else if (unit.kind === 'pdf') {
          unitInput.push({ type: 'document', mime_type: PDF_MIME, data: unit.base64 });
        } else {
          unitInput.push({ type: 'text', text: unit.text });
        }

        unitInput.push({
          type: 'text',
          text: `Page ${pageIndex + 1} of ${totalPages} (${unit.label}).\nTeacher request: ${
            prompt || 'Extract every single question and note from this page completely.'
          }\nExtract ALL visible items without skipping any.`,
        });

        const interaction = await runGeminiWithModelFallback((model, allowThinkingConfig) =>
          ai.interactions.create({
            model,
            system_instruction: pageInstruction,
            input: unitInput,
            ...(allowThinkingConfig ? { generation_config: { thinking_level: 'low' as const } } : {}),
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: SLIDE_SCHEMA,
            },
            store: false,
          }),
        );

        const parsed = safeParseJsonObject(interaction.output_text || '');
        if (!parsed) continue;

        if (!deckTitle && typeof parsed.deckTitle === 'string' && parsed.deckTitle.trim()) {
          deckTitle = sanitizeString(parsed.deckTitle, 180);
        }
        if (!deckSubtitle && typeof parsed.deckSubtitle === 'string' && parsed.deckSubtitle.trim()) {
          deckSubtitle = sanitizeString(parsed.deckSubtitle, 240);
        }
        if (!detectedSubject && typeof parsed.subject === 'string' && parsed.subject.trim()) {
          detectedSubject = sanitizeString(parsed.subject, 100);
        }

        const rawSlides = Array.isArray(parsed.slides) ? parsed.slides : [];
        let pageSlides = rawSlides
          .map((s, idx) =>
            normalizeSlide((s ?? {}) as Record<string, unknown>, extractedSlides.length + idx, {
              preserveMissingTranslation: bilingualMcq,
            }),
          )
          .filter((s) => s.layout !== 'title' && s.layout !== 'summary');

        for (let psIdx = 0; psIdx < pageSlides.length; psIdx++) {
          let ps = pageSlides[psIdx];
          if (bilingualMcq && ps.layout === 'mcq') {
            ps = { ...ps, layout: bilingualLayoutName };
          }
          if (isMcqSlideIncomplete(ps)) {
            ps = await repairIncompleteMcqSlide(
              ai,
              ps,
              [unit],
              bilingualMcq,
              bilingualLayoutName,
              includeAnswers,
            );
          }
          pageSlides[psIdx] = ps;
        }
        if (bilingualMcq && pageSlides.length > 0) {
          const translated = await ensureBilingualMcqSlides(ai, pageSlides, bilingualLayoutName);
          pageSlides = translated.slides;
        }

        extractedSlides.push(...pageSlides);
      }

      const paginatedSlides = paginateOverflowSlidesServer(extractedSlides);
      res.json({
        deckTitle,
        deckSubtitle,
        subject: detectedSubject,
        slides: paginatedSlides,
        unitsProcessed: units.length,
      });
    } catch (err) {
      const mapped = mapGeminiError(err);
      console.error('Page extraction error:', err instanceof Error ? err.message : String(err));
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/refine-slide', async (req, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const instruction = sanitizeString(body.instruction, 600);
      const slide = body.slide;
      if (!instruction || !slide || typeof slide !== 'object') {
        res.status(400).json({ error: 'Please provide both a slide and an editing instruction.' });
        return;
      }

      const ai = getGeminiClient();
      const interaction = await runGeminiWithModelFallback((model, allowThinkingConfig) =>
        ai.interactions.create({
          model,
          system_instruction:
            'You are refining a single 16:9 digital-board presentation slide for a teacher. Apply the requested instruction cleanly while keeping text concise, classroom-readable, and free of markdown asterisks or hashes. Put LaTeX formulas inside the formula field without outer $ delimiters. You may convert the slide to ANY rich layout ("table", "mindmap" with mindmapData: { center, subtitle, style: "radial"|"tree", branches: [{ title, detail, children }] }, "chart" with bar/horizontal-bar/line/area/pie/donut, "timeline", "kpi-grid", "process-flow", "comparison", "card-grid-3", "card-grid-4", "two-column", "quote", "formula", "worked-example", "concept", "mcq", etc.) whenever the user asks for a mind map, concept tree, table, chart, graph, timeline, flowchart, stats, comparison, or better visual layout; otherwise preserve the current layout.',
          input: `Current slide JSON:\n${JSON.stringify(slide).slice(0, 4000)}\n\nInstruction: ${instruction}`,
          ...(allowThinkingConfig ? { generation_config: { thinking_level: 'low' as const } } : {}),
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: SINGLE_SLIDE_SCHEMA,
          },
          store: false,
        }),
      );

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'No updated slide content returned.' });
        return;
      }
      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      const normalized = normalizeSlide(parsed, 0);
      const existingId =
        typeof (slide as Record<string, unknown>).id === 'string'
          ? String((slide as Record<string, unknown>).id)
          : normalized.id;

      res.json({ slide: { ...normalized, id: existingId } });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // One-click Hindi <-> English bilingual translation & cleanup for existing MCQ slides
  app.post('/api/translate-bilingual', async (req, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const inputSlides = Array.isArray(body.slides) ? body.slides : [];
      if (inputSlides.length === 0) {
        res.status(400).json({ error: 'Please provide at least one slide to translate.' });
        return;
      }
      const layoutName: 'mcq-bilingual' | 'mcq-bilingual-stacked' =
        body.bilingualMcqLayout === 'split' ? 'mcq-bilingual' : 'mcq-bilingual-stacked';

      const originalIds = inputSlides.map((s, idx) => {
        const obj = (s ?? {}) as Record<string, unknown>;
        return typeof obj.id === 'string' && obj.id ? obj.id : `slide-${idx}`;
      });
      const normalized = inputSlides.map((s, idx) =>
        normalizeSlide((s ?? {}) as Record<string, unknown>, idx, {
          preserveMissingTranslation: true,
        }),
      );

      const ai = getGeminiClient();
      const { slides: translated, translatedCount } = await ensureBilingualMcqSlides(
        ai,
        normalized,
        layoutName,
      );
      const withIds = translated.map((s, idx) => ({ ...s, id: originalIds[idx] }));

      res.json({ slides: withIds, translatedCount });
    } catch (err) {
      const mapped = mapGeminiError(err);
      console.error('Bilingual translate error:', err instanceof Error ? err.message : String(err));
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // Contextual slide generator: Two-Way workflow (1: Exhaustive Content Extraction -> 2: PPT Structure Design) + shift vs fit overflow handling
  app.post('/api/generate-slides-append', async (req, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const rawTopicPrompt = sanitizeString(body.topicPrompt, 2000);
      const rawFiles = Array.isArray(body.images) ? body.images.slice(0, 8) : [];
      const { units, error: unitErr } =
        rawFiles.length > 0 ? await buildExtractionUnits(rawFiles) : { units: [], error: undefined };

      if (unitErr) {
        res.status(400).json({ error: unitErr });
        return;
      }
      if (!rawTopicPrompt && units.length === 0) {
        res.status(400).json({ error: 'Upload an image or describe what slides you want to add.' });
        return;
      }

      const replicationFocus = sanitizeString(body.replicationFocus, 40) || 'auto';
      const overflowMode: 'shift' | 'fit' = body.overflowMode === 'fit' ? 'fit' : 'shift';
      const twoWayExtraction = body.twoWayExtraction !== false;
      const topicPrompt =
        rawTopicPrompt ||
        'Extract ALL visible content from the uploaded image(s) and design matching editable 16:9 PowerPoint slides that cover 100% of every table, mind map, concept branch, diagram, chart, formula, label, and bullet point.';

      const deckTitle = sanitizeString(body.deckTitle, 180) || 'Lecture Deck';
      const subject = sanitizeString(body.subject, 120) || 'General Studies';
      const deckType = ALLOWED_DECK_TYPES.has(String(body.deckType))
        ? String(body.deckType)
        : 'hybrid';
      const isAutoCount =
        body.count === 'auto' || (body.count == null && units.length > 0);
      const requestedCount = isAutoCount
        ? null
        : Math.max(1, Math.min(12, Math.round(Number(body.count) || 3)));
      const includeAnswers = body.includeAnswers !== false;
      const bilingualMcq = body.bilingualMcq === true;
      const bilingualLayoutName: 'mcq-bilingual' | 'mcq-bilingual-stacked' =
        body.bilingualMcqLayout === 'stacked' ? 'mcq-bilingual-stacked' : 'mcq-bilingual';
      const startQuestionNumber = Math.max(1, Math.round(Number(body.startQuestionNumber) || 1));
      const existingTitles = Array.isArray(body.existingTitles)
        ? body.existingTitles.slice(-15).map((t) => sanitizeString(t, 100)).filter(Boolean)
        : [];

      const focusInstructionMap: Record<string, string> = {
        auto: 'Automatically choose the exact native slide layout that best replicates each visual in the uploaded image(s): "labeled-diagram" for ANY handwritten map, geography/river/district map, labeled anatomy/biology/physics/chemistry drawing or sketch with arrows & labels; "table" for any table/grid/matrix; "mindmap" for any mind map/spider diagram/concept tree; "process-flow" for flowcharts/cycles/mechanisms; "chart" for graphs/quantitative charts; "comparison" for X-vs-Y tables/columns; "timeline" for date/stage progressions; "kpi-grid"/"card-grid-3"/"card-grid-4" for metric/box grids; "formula"/"worked-example" for equations & derivations; and "mcq" for questions.',
        'labeled-diagram':
          'PRIORITY REPLICATION MODE (HANDWRITTEN MAP / LABELED DIAGRAM): Replicate the uploaded image as a crisp "labeled-diagram" slide preserving the source map image (sourceImageIndex: 0, backgroundMode: "hybrid", imageFilter: "clean"). Extract EVERY SINGLE handwritten label verbatim into diagramData.pins with EXACT normalized (x, y) anchor coordinates (0–100% of image width/height pointing directly to the labeled feature/organ/district/river/part), plus well-spaced non-overlapping (labelX, labelY) callout positions, arrows (fromX, fromY, toX, toY), and legend!',
        table: 'PRIORITY REPLICATION MODE: Replicate the uploaded image content primarily as exact, cell-for-cell "table" layout slide(s) preserving EVERY column header in tableHeaders and EVERY row in tableRows verbatim without summarizing or dropping rows.',
        mindmap: 'PRIORITY REPLICATION MODE: Replicate the uploaded image content primarily as structured "mindmap" layout slide(s) with complete mindmapData ({ center, subtitle, style: "radial" | "tree", branches: [{ title, detail, children, accent }] }). Use "tree" for top-down hierarchies and "radial" for central hub-and-spoke maps.',
        'process-flow': 'PRIORITY REPLICATION MODE: Replicate the uploaded image diagram/steps primarily as structured "process-flow" slide(s) preserving every step/node in flowSteps ([{ badge, title, detail }]).',
        chart: 'PRIORITY REPLICATION MODE: Replicate the uploaded graph/chart/numeric breakdown primarily as "chart" slide(s) with exact series labels, values, and unit in chartData.',
        comparison: 'PRIORITY REPLICATION MODE: Replicate the uploaded image contrasts/columns primarily as "comparison" (comparisonLeft / comparisonRight) or "two-column" slide(s).',
        mcq: `PRIORITY REPLICATION MODE: Extract every question in the uploaded image(s) into "${bilingualMcq ? bilingualLayoutName : 'mcq'}" slides with all 4 options A-D and answer/explanation.`,
      };
      const replicationDirective = focusInstructionMap[replicationFocus] || focusInstructionMap.auto;

      const ai = getGeminiClient();

      const mediaContent: Array<
        | { type: 'image'; mime_type: string; data: string }
        | { type: 'document'; mime_type: string; data: string }
        | { type: 'text'; text: string }
      > = [];

      for (const u of units) {
        if (u.kind === 'image') {
          mediaContent.push({ type: 'image', mime_type: u.mimeType, data: u.base64 });
        } else if (u.kind === 'pdf') {
          mediaContent.push({ type: 'document', mime_type: PDF_MIME, data: u.base64 });
        } else {
          mediaContent.push({ type: 'text', text: `[Source: ${u.label}]\n${u.text}` });
        }
      }

      // Dedicated precision path when user explicitly selects Handwritten Map / Labeled Diagram
      const extractSingleMapSlide = async (
        unitIndex: number,
        imageUnit: Extract<ExtractionUnit, { kind: 'image' }>,
      ) => {
        const mapInteraction = await runGeminiWithModelFallback((model, allowThinkingConfig) =>
          ai.interactions.create({
            model,
            system_instruction: `You are an expert cartographer and scientific diagram annotator.
Read the uploaded handwritten map, geography map, anatomy sketch, physics circuit, chemistry apparatus, or labeled drawing carefully (rotate mentally if sideways 90°/270°).
Extract 100% of EVERY SINGLE handwritten label, arrow, region, river, peak, city, organ, or component label VERBATIM in its EXACT original language (pure Unicode Devanagari Hindi if Hindi, English if English).
COORDINATE SYSTEM:
- (0, 0) is the TOP-LEFT corner of the image.
- (100, 100) is the BOTTOM-RIGHT corner of the image.
- Put (x, y) DIRECTLY ON the feature/dot/tip/arrow-end where that label points (NOT on top of the handwritten word itself if an arrow points from the word to a region!).
- Put (labelX, labelY) slightly spaced cleanly toward the nearest left or right margin (x ~ 10-20 for left-side features, x ~ 80-90 for right-side features) vertically sorted so callout boxes NEVER overlap!
- Assign distinct crisp hex colors per category/region (and populate "legend" if regions/symbols are grouped).
- Include directional arrows (fromX, fromY, toX, toY) for rivers, currents, forces, flows, or routes shown on the map.
- Do NOT skip any faint, small, or angled handwritten label.`,
            input: [
              { type: 'image', mime_type: imageUnit.mimeType, data: imageUnit.base64 },
              {
                type: 'text',
                text: `Extract EVERY label with exact (x, y) pin anchor coordinates (0–100%), clean (labelX, labelY) callout positions, arrows, and legend.\nTeacher note: ${topicPrompt}`,
              },
            ],
            ...(allowThinkingConfig ? { generation_config: { thinking_level: 'low' as const } } : {}),
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: MAP_LABEL_SCHEMA,
            },
            store: false,
          }),
        );
        const mapParsed = safeParseJsonObject(mapInteraction.output_text || '');
        if (!mapParsed) return null;
        const normalizedDiagram = normalizeDiagramDataServer({
          ...mapParsed,
          backgroundMode: 'hybrid',
          imageFilter: 'clean',
        });
        if (!normalizedDiagram) return null;
        const notes = Array.isArray(mapParsed.notes)
          ? mapParsed.notes.map((n) => sanitizeString(n, 200)).filter(Boolean)
          : [];
        const slide = normalizeSlide(
          {
            layout: 'labeled-diagram',
            kicker:
              normalizedDiagram.diagramType === 'map'
                ? 'Labeled Map'
                : 'Labeled Diagram',
            title: sanitizeString(mapParsed.title, 160) || 'Labeled Map & Key',
            subtitle: sanitizeString(mapParsed.subtitle, 220) || undefined,
            diagramData: normalizedDiagram,
            sourceImageIndex: unitIndex,
            callout: notes.length > 0 ? notes.slice(0, 2).join(' · ') : undefined,
            speakerNotes: notes.join('\n') || undefined,
          },
          unitIndex,
        );
        const readable = [
          `Title: ${slide.title}`,
          `Detected Structure: labeled-diagram (${normalizedDiagram.diagramType})`,
          `Extracted Labels (${normalizedDiagram.pins.length}):`,
          ...normalizedDiagram.pins.map(
            (p) =>
              `#${p.number} ${p.label} @ (${p.x}%, ${p.y}%)${p.detail ? ` — ${p.detail}` : ''}`,
          ),
        ].join('\n');
        return { slide, readable };
      };

      if (replicationFocus === 'labeled-diagram' && units.some((u) => u.kind === 'image')) {
        const stampedBase = Date.now();
        const mapSlides = [];
        const extractedParts: string[] = [];
        for (let i = 0; i < units.length; i++) {
          const u = units[i];
          if (u.kind !== 'image') continue;
          const result = await extractSingleMapSlide(i, u);
          if (result) {
            mapSlides.push({
              ...result.slide,
              id: `slide-${stampedBase}-map-${i}`,
            });
            extractedParts.push(result.readable);
          }
        }
        if (mapSlides.length > 0) {
          res.json({
            slides: mapSlides,
            extractedContent: extractedParts.join('\n\n'),
            twoWayUsed: true,
          });
          return;
        }
      }

      // WAY 1: Exhaustive Content Extraction from Image / Document
      let extractedInventoryJson: Record<string, unknown> | null = null;
      let extractedContentText = '';

      if (units.length > 0 && twoWayExtraction) {
        try {
          const extractInteraction = await runGeminiWithModelFallback((model, allowThinkingConfig) =>
            ai.interactions.create({
              model,
              system_instruction: `You are Stage 1 of a Two-Way Presentation Engine: EXHAUSTIVE CONTENT EXTRACTION FROM IMAGE.
Your ONLY job in Stage 1 is to read the uploaded image(s)/document(s) line-by-line and extract 100% of ALL visible content without summarizing, dropping, or paraphrasing away details.
RULES:
1. If an image is rotated 90° or 270°, read it cleanly upright.
2. Preserve exact source language (keep Hindi Devanagari in clean Unicode Devanagari; keep English in English).
3. If there is a HANDWRITTEN MAP, GEOGRAPHY MAP, ANATOMY/BIOLOGY SKETCH, CIRCUIT, OR LABELED DIAGRAM with arrows/labels, set structureType to "labeled-diagram" and list EVERY label verbatim.
4. If there is a TABLE, extract EVERY column header into tableHeaders and EVERY SINGLE row verbatim into tableRows.
5. If there is a MIND MAP / CONCEPT TREE / DIAGRAM, extract the central topic, every main branch title, branch details, and EVERY child sub-node verbatim into branches.
6. If there are NOTES, LISTS, FLOWCHARTS, LABELS, FORMULAS, or MCQs, extract EVERY single bullet, step, equation, label, and option verbatim into rawSections[].points / formulas.
7. Cover 100% of the content presented in the image — nothing may be omitted.`,
              input: [
                ...mediaContent,
                {
                  type: 'text',
                  text: `Extract a complete, zero-skip inventory of EVERY text item, heading, bullet, table cell, mind-map node, map/diagram label, formula, and question in the uploaded source.\nTeacher focus hint: ${replicationFocus}\nTeacher prompt: ${topicPrompt}`,
                },
              ],
              ...(allowThinkingConfig ? { generation_config: { thinking_level: 'low' as const } } : {}),
              response_format: {
                type: 'text',
                mime_type: 'application/json',
                schema: EXTRACTION_INVENTORY_SCHEMA,
              },
              store: false,
            }),
          );

          const parsedInv = safeParseJsonObject(extractInteraction.output_text || '');
          if (parsedInv && Array.isArray(parsedInv.rawSections)) {
            extractedInventoryJson = parsedInv;
            extractedContentText = formatExtractedInventory(parsedInv);
          }
        } catch (stage1Err) {
          console.warn(
            'Stage 1 extraction fallback to direct pass:',
            stage1Err instanceof Error ? stage1Err.message : String(stage1Err),
          );
        }
      }

      // Auto-route to precision map/diagram pin extraction when Stage 1 detects a labeled map/diagram!
      if (
        extractedInventoryJson?.structureType === 'labeled-diagram' &&
        units.length === 1 &&
        units[0].kind === 'image'
      ) {
        try {
          const mapResult = await extractSingleMapSlide(0, units[0]);
          if (mapResult) {
            res.json({
              slides: [{ ...mapResult.slide, id: `slide-${Date.now()}-map-0` }],
              extractedContent: mapResult.readable,
              twoWayUsed: true,
            });
            return;
          }
        } catch (mapErr) {
          console.warn(
            'Precision map label extraction fallback to Stage 2:',
            mapErr instanceof Error ? mapErr.message : String(mapErr),
          );
        }
      }

      // WAY 2: PPT Structure Design covering 100% of extracted inventory + overflow preference
      const overflowDirective =
        overflowMode === 'fit'
          ? 'OVERFLOW MODE = ADJUST & FIT ON SAME SLIDE: Keep all extracted points consolidated cleanly inside the target slide count without splitting into continuation slides. Do NOT omit or drop any item from the extracted inventory — organize tightly across rich cards, structured table rows, two-column/mindmap/flow slots so 100% of extracted points appear on the slide.'
          : 'OVERFLOW MODE = SHIFT TO NEXT SLIDE: Cover 100% of the extracted inventory cleanly with comfortable reading room. Whenever content exceeds 1 slide capacity (>5 bullets, >6 table rows, >4 mind-map branches, or >4 flow steps), automatically split and shift remaining items cleanly into continuation slide(s) labeled "(Cont.)" so NOTHING is ever truncated or cramped.';

      const systemInstruction = `You are Stage 2 of a Two-Way Presentation Engine: PPT STRUCTURE DESIGN.
Deck: "${deckTitle}" (Subject: ${subject}).
${
  overflowMode === 'fit' && requestedCount
    ? `Target ${requestedCount} slide(s) and keep ALL extracted points neatly structured within them.`
    : requestedCount
      ? `Start with roughly ${requestedCount} slide(s)${units.length > 0 ? ', and add continuation slides whenever needed so 100% of extracted items fit cleanly' : ''}.`
      : 'Create as many crisp 16:9 slide(s) as needed so 100% of every table, map, mind map, diagram, formula, and point from the extracted inventory is faithfully designed.'
}
CRITICAL RULES:
1. Do NOT generate a duplicate cover "title" slide unless explicitly requested. Output ready-to-insert content/visual/MCQ slides.
2. ${units.length > 0 ? `${replicationDirective}\n` : ''}${overflowDirective}\n${RICH_VISUAL_ELEMENTS_GUIDE}
3. ZERO CONTENT LOSS: Every single heading, point, row, branch, child node, formula, and label in the Stage 1 Extracted Inventory MUST appear in the generated slides.
4. Preserve the EXACT original language of the uploaded image/text (Hindi Devanagari stays clean Unicode Devanagari, English stays English) unless translation is requested or Bilingual MCQ mode is ON.
5. For MCQ slides: ${
        bilingualMcq
          ? `use "layout": "${bilingualLayoutName}" with BOTH pure Unicode Devanagari Hindi (questionTextHi, optionsHi A-D, explanationHi) AND natural English (questionText, options A-D, explanation). Start questionNumber at ${startQuestionNumber} and increment sequentially.`
          : `use "layout": "mcq" with options A-D, start questionNumber at ${startQuestionNumber}, and ${
              includeAnswers ? 'include correctAnswer and concise explanation' : 'include a brief hint'
            }.`
      }
6. Use clean plain text without markdown ** or # markers; put LaTeX math in "formula" without outer $.
7. Deck style context: ${getDeckTypeGuide(deckType)}`;

      const stage2Input = [
        ...mediaContent,
        ...(extractedInventoryJson
          ? [
              {
                type: 'text' as const,
                text: `STAGE 1 EXTRACTED CONTENT INVENTORY (100% MUST BE COVERED IN YOUR PPT SLIDES):\n${JSON.stringify(extractedInventoryJson)}`,
              },
            ]
          : []),
        {
          type: 'text' as const,
          text: `Existing slide titles in this deck (avoid duplicating): ${existingTitles.join(' | ') || '(none)'}\nOverflow preference: ${overflowMode === 'fit' ? 'Adjust & fit cleanly on the same slide without dropping points' : 'Shift overflow cleanly onto next slide(s)'}\nTeacher request${requestedCount ? ` (${requestedCount} slides target)` : ' (auto-match uploaded visuals)'}:\n${topicPrompt}`,
        },
      ];

      const interaction = await runGeminiWithModelFallback((model, allowThinkingConfig) =>
        ai.interactions.create({
          model,
          system_instruction: systemInstruction,
          input: stage2Input,
          ...(allowThinkingConfig ? { generation_config: { thinking_level: 'low' as const } } : {}),
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: SLIDE_SCHEMA,
          },
          store: false,
        }),
      );

      const parsed = safeParseJsonObject(interaction.output_text || '');
      const rawSlides = parsed && Array.isArray(parsed.slides) ? parsed.slides : [];
      if (rawSlides.length === 0) {
        res.status(502).json({ error: 'Could not generate slides from the input. Try adding a brief instruction.' });
        return;
      }

      const maxBeforePagination =
        units.length > 0 || isAutoCount ? 25 : requestedCount ?? 10;
      const stampedBase = Date.now();
      let slides = rawSlides
        .slice(0, maxBeforePagination)
        .map((s, idx) => {
          const normalized = normalizeSlide((s ?? {}) as Record<string, unknown>, idx, {
            preserveMissingTranslation: bilingualMcq,
          });
          return {
            ...normalized,
            id: `slide-${stampedBase}-ai-${idx}`,
            layout:
              bilingualMcq && normalized.layout === 'mcq'
                ? bilingualLayoutName
                : normalized.layout,
          };
        });

      if (bilingualMcq && slides.length > 0) {
        const translated = await ensureBilingualMcqSlides(ai, slides, bilingualLayoutName);
        slides = translated.slides;
      }

      slides =
        overflowMode === 'fit'
          ? applyFitModeIfDense(slides)
          : paginateOverflowSlidesServer(slides);

      res.json({
        slides,
        extractedContent: extractedContentText || sanitizeString(parsed?.extractedSummary, 1000) || undefined,
        twoWayUsed: Boolean(extractedInventoryJson),
      });
    } catch (err) {
      const mapped = mapGeminiError(err);
      console.error('Append slides error:', err instanceof Error ? err.message : String(err));
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // Dedicated 1-click handwritten map / labeled diagram pin extractor for any inserted slide image
  app.post('/api/extract-map-labels', async (req, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const dataUrl = sanitizeString(body.imageDataUrl, 12_000_000);
      const hint = sanitizeString(body.hint, 500);
      if (!dataUrl || !dataUrl.startsWith('data:image/')) {
        res.status(400).json({ error: 'Provide a valid image to extract map/diagram labels.' });
        return;
      }
      const match = dataUrl.match(/^data:(image\/(?:png|jpeg|webp));base64,(.+)$/i);
      if (!match) {
        res.status(400).json({ error: 'Supported formats: PNG, JPEG, or WebP.' });
        return;
      }
      const mimeType = match[1].toLowerCase();
      const base64 = match[2];

      const ai = getGeminiClient();
      const interaction = await runGeminiWithModelFallback((model, allowThinkingConfig) =>
        ai.interactions.create({
          model,
          system_instruction: `You are an expert cartographer and scientific diagram annotator.
Read the uploaded handwritten map, geography map, biology/anatomy diagram, physics sketch, or chemistry drawing carefully (rotate mentally if sideways).
Extract 100% of EVERY SINGLE handwritten or printed label verbatim in its exact original language (keep Unicode Devanagari Hindi as Hindi, English as English).
COORDINATE SYSTEM:
- (0, 0) = top-left of image, (100, 100) = bottom-right of image.
- (x, y) MUST sit DIRECTLY ON the geographic feature, river, peak, city, dot, organ, or component indicated (follow arrows to their tips!).
- (labelX, labelY) should fan cleanly toward left/right edges so callout boxes never overlap.
- Include directional arrows (fromX, fromY, toX, toY) for rivers, currents, forces, flows, or routes shown.
- Group colors cleanly and provide a concise legend when applicable.`,
          input: [
            { type: 'image', mime_type: mimeType, data: base64 },
            {
              type: 'text',
              text: `Extract every visible label, pin anchor coordinate, callout position, directional arrow, and legend.${hint ? `\nTeacher context: ${hint}` : ''}`,
            },
          ],
          ...(allowThinkingConfig ? { generation_config: { thinking_level: 'low' as const } } : {}),
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: MAP_LABEL_SCHEMA,
          },
          store: false,
        }),
      );

      const parsed = safeParseJsonObject(interaction.output_text || '');
      if (!parsed) {
        res.status(502).json({ error: 'Could not detect labels on this image.' });
        return;
      }
      const diagramData = normalizeDiagramDataServer({
        ...parsed,
        backgroundMode: 'hybrid',
        imageFilter: 'clean',
      });
      if (!diagramData) {
        res.status(502).json({ error: 'No labels detected. Try a clearer photo or add pins manually.' });
        return;
      }
      res.json({
        title: sanitizeString(parsed.title, 160) || 'Labeled Map',
        subtitle: sanitizeString(parsed.subtitle, 220) || undefined,
        diagramData,
        notes: Array.isArray(parsed.notes)
          ? parsed.notes.map((n) => sanitizeString(n, 200)).filter(Boolean)
          : [],
      });
    } catch (err) {
      const mapped = mapGeminiError(err);
      console.error('Map label extract error:', err instanceof Error ? err.message : String(err));
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

export default app;
