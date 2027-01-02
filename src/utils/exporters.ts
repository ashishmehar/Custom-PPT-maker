import { jsPDF } from 'jspdf';
import PptxGenJS from 'pptxgenjs';
import { GeneratedDeck, Slide } from '../types/deck';
import { enhanceImageDataUrl } from './imageEnhance';
import {
  getResolvedMcq,
  getResolvedMcqHi,
  joinInlineBilingualOption,
  normalizeCompareText,
  normalizeFontScale,
} from './mcqHelpers';
import { ResolvedSlideTheme, resolveSlideTheme } from './themeTokens';

async function preEnhanceSlides(slides: Slide[]): Promise<Slide[]> {
  return Promise.all(
    slides.map(async (slide) => {
      let nextImage = slide.imageDataUrl;
      if (
        slide.layout === 'labeled-diagram' &&
        slide.imageDataUrl &&
        slide.diagramData?.imageFilter &&
        slide.diagramData.imageFilter !== 'original' &&
        slide.diagramData.backgroundMode !== 'vector'
      ) {
        nextImage = await enhanceImageDataUrl(slide.imageDataUrl, slide.diagramData.imageFilter);
      }
      let nextOverlays = slide.imageOverlays;
      if (slide.imageOverlays && slide.imageOverlays.length > 0) {
        nextOverlays = await Promise.all(
          slide.imageOverlays.map(async (ov) => {
            if (!ov.filter || ov.filter === 'original') return ov;
            const enhanced = await enhanceImageDataUrl(ov.dataUrl, ov.filter);
            return { ...ov, dataUrl: enhanced };
          }),
        );
      }
      if (nextImage === slide.imageDataUrl && nextOverlays === slide.imageOverlays) {
        return slide;
      }
      return { ...slide, imageDataUrl: nextImage, imageOverlays: nextOverlays };
    }),
  );
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawContainedImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  fit: 'contain' | 'cover' = 'contain',
): void {
  const natW = img.naturalWidth || w;
  const natH = img.naturalHeight || h;
  const imgAspect = natW / Math.max(1, natH);
  const boxAspect = w / Math.max(1, h);
  if (fit === 'cover') {
    let sx = 0;
    let sy = 0;
    let sw = natW;
    let sh = natH;
    if (imgAspect > boxAspect) {
      sw = natH * boxAspect;
      sx = (natW - sw) / 2;
    } else {
      sh = natW / boxAspect;
      sy = (natH - sh) / 2;
    }
    ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
  } else {
    let dw = w;
    let dh = h;
    if (imgAspect > boxAspect) {
      dh = w / imgAspect;
    } else {
      dw = h * imgAspect;
    }
    ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  }
}

function cleanHex(hex: string): string {
  return hex.replace('#', '').toUpperCase().slice(0, 6);
}

const DEVANAGARI_RE = /[\u0900-\u097F]/;

function hasDevanagari(text: string): boolean {
  return DEVANAGARI_RE.test(text);
}

function deckHasDevanagari(deck: GeneratedDeck): boolean {
  if (hasDevanagari(deck.title) || hasDevanagari(deck.subtitle || '') || hasDevanagari(deck.subject)) {
    return true;
  }
  return deck.slides.some((s) => {
    const parts: Array<string | undefined> = [
      s.title,
      s.subtitle,
      s.kicker,
      s.questionText,
      s.explanation,
      s.callout,
      s.formulaCaption,
      s.quoteText,
      s.quoteAttribution,
      s.rightHeading,
      s.rightBody,
      s.tableNote,
      s.leftPanel?.title,
      s.leftPanel?.body,
      ...(s.bullets || []),
      ...(s.options || []).map((o) => o.text),
      ...(s.steps || []).flatMap((st) => [st.stepTitle, st.content]),
      ...(s.cards || []).flatMap((c) => [c.title, c.body]),
      ...(s.tableHeaders || []),
      ...(s.tableRows || []).flat(),
      s.mindmapData?.center,
      s.mindmapData?.subtitle,
      ...(s.mindmapData?.branches || []).flatMap((b) => [b.title, b.detail, ...(b.children || [])]),
    ];
    return parts.some((p) => (p ? hasDevanagari(p) : false));
  });
}

export function latexToReadable(latex = ''): string {
  return latex
    .replace(/\\qquad/g, '     ')
    .replace(/\\quad/g, '   ')
    .replace(/\\text\{([^}]*)\}/g, '$1')
    .replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, '($1) / ($2)')
    .replace(/\\sqrt\{([^}]*)\}/g, '√($1)')
    .replace(/\\cdot/g, '·')
    .replace(/\\times/g, '×')
    .replace(/\\div/g, '÷')
    .replace(/\\pm/g, '±')
    .replace(/\\neq/g, '≠')
    .replace(/\\leq/g, '≤')
    .replace(/\\geq/g, '≥')
    .replace(/\\approx/g, '≈')
    .replace(/\\infty/g, '∞')
    .replace(/\\rightarrow/g, '→')
    .replace(/\\Rightarrow/g, '⇒')
    .replace(/\\alpha/g, 'α')
    .replace(/\\beta/g, 'β')
    .replace(/\\gamma/g, 'γ')
    .replace(/\\delta/g, 'δ')
    .replace(/\\Delta/g, 'Δ')
    .replace(/\\theta/g, 'θ')
    .replace(/\\lambda/g, 'λ')
    .replace(/\\mu/g, 'μ')
    .replace(/\\pi/g, 'π')
    .replace(/\\sigma/g, 'σ')
    .replace(/\\omega/g, 'ω')
    .replace(/\\Omega/g, 'Ω')
    .replace(/\^2/g, '²')
    .replace(/\^3/g, '³')
    .replace(/_([a-zA-Z0-9])/g, '$1')
    .replace(/\\/g, '')
    .replace(/[{}]/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function slugify(title: string): string {
  const cleaned = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'boarddeck-slides';
}

let activePptxFontScale = 1.1;
let activeCanvasFontScale = 1.1;

function pptxFontSizeForLength(
  len: number,
  base: number,
  min: number,
  thresholds: Array<[number, number]>,
): number {
  let size = base;
  for (const [maxLen, target] of thresholds) {
    if (len > maxLen) size = target;
  }
  const scaled = Math.max(min, size) * activePptxFontScale;
  return Math.round(scaled * 2) / 2;
}

function withPptxOffset(
  s: PptxGenJS.Slide,
  offsets: Slide['elementOffsets'],
  regionId: string,
  fn: () => void,
): void {
  const off = offsets?.[regionId];
  if (!off || (off.dx === 0 && off.dy === 0)) {
    fn();
    return;
  }
  const ox = (off.dx / 100) * 13.333;
  const oy = (off.dy / 100) * 7.5;
  const shiftOpts = <T extends Record<string, unknown> | undefined>(opts: T): T => {
    if (!opts) return opts;
    const copy: Record<string, unknown> = { ...opts };
    if (typeof copy.x === 'number') copy.x = copy.x + ox;
    if (typeof copy.y === 'number') copy.y = copy.y + oy;
    return copy as T;
  };
  const origAddText = s.addText.bind(s);
  const origAddShape = s.addShape.bind(s);
  const origAddTable = s.addTable.bind(s);
  const origAddImage = s.addImage.bind(s);
  const origAddChart = s.addChart.bind(s);

  const mutable = s as unknown as Record<string, (...args: unknown[]) => unknown>;
  mutable.addText = (text: unknown, opts?: unknown) =>
    origAddText(
      text as PptxGenJS.TextProps[],
      shiftOpts(opts as Record<string, unknown> | undefined) as PptxGenJS.TextPropsOptions,
    );
  mutable.addShape = (shapeName: unknown, opts?: unknown) =>
    origAddShape(
      shapeName as PptxGenJS.ShapeType,
      shiftOpts(opts as Record<string, unknown> | undefined) as PptxGenJS.ShapeProps,
    );
  mutable.addTable = (rows: unknown, opts?: unknown) =>
    origAddTable(
      rows as PptxGenJS.TableRow[],
      shiftOpts(opts as Record<string, unknown> | undefined) as PptxGenJS.TableProps,
    );
  mutable.addImage = (opts: unknown) =>
    origAddImage(shiftOpts(opts as Record<string, unknown> | undefined) as PptxGenJS.ImageProps);
  mutable.addChart = (type: unknown, data: unknown, opts?: unknown) =>
    origAddChart(
      type as PptxGenJS.CHART_NAME,
      data as PptxGenJS.OptsChartData[],
      shiftOpts(opts as Record<string, unknown> | undefined) as PptxGenJS.IChartOpts,
    );

  try {
    fn();
  } finally {
    mutable.addText = origAddText as unknown as (...args: unknown[]) => unknown;
    mutable.addShape = origAddShape as unknown as (...args: unknown[]) => unknown;
    mutable.addTable = origAddTable as unknown as (...args: unknown[]) => unknown;
    mutable.addImage = origAddImage as unknown as (...args: unknown[]) => unknown;
    mutable.addChart = origAddChart as unknown as (...args: unknown[]) => unknown;
  }
}

// ---------- Editable 16:9 PowerPoint Export (13.333 × 7.5 in) ----------

function isAnswerKeyBullet(text: string): boolean {
  return /\bQ\s*\d+\s*:\s*[A-D]\b/i.test(text);
}

/**
 * Strips answer-key recap slides or answer lines when exporting a question-only
 * deck (showAnswers = false) so students never receive leaked MCQ answers.
 */
function prepareSlidesForExport(slides: Slide[], showAnswers: boolean): Slide[] {
  if (showAnswers) return slides;
  return slides
    .map((slide) => {
      if (slide.layout !== 'summary') return slide;
      const hasAnswerKeyTitle = /answer\s*key|उत्तर\s*कुंजी/i.test(
        `${slide.title || ''} ${slide.kicker || ''}`,
      );
      const rawBullets = slide.bullets || [];
      const filteredBullets = rawBullets.filter((b) => !isAnswerKeyBullet(b));
      if (hasAnswerKeyTitle && filteredBullets.length <= 1) {
        return null;
      }
      if (filteredBullets.length !== rawBullets.length) {
        return {
          ...slide,
          title: hasAnswerKeyTitle ? 'Session Summary' : slide.title,
          bullets: filteredBullets,
        };
      }
      return slide;
    })
    .filter((s): s is Slide => s !== null);
}

async function buildPptxInstance(deck: GeneratedDeck, showAnswers = true): Promise<PptxGenJS> {
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE'; // 13.333 x 7.5 in
  pptx.author = deck.brandKit.instructorName || deck.brandKit.instituteName;
  pptx.company = deck.brandKit.instituteName;
  pptx.title = deck.title;
  pptx.subject = deck.subject;

  const { palette, instituteName, classLabel, footerText, logoDataUrl, instructorName } =
    deck.brandKit;

  const usesDevanagari = deckHasDevanagari(deck);
  const displayFont = 'Poppins';
  const bodyFont = 'Poppins';
  const mathFont = usesDevanagari ? 'Poppins' : 'Cambria Math';
  pptx.theme = {
    headFontFace: displayFont,
    bodyFontFace: bodyFont,
  };
  activePptxFontScale = normalizeFontScale(deck.brandKit.fontScale);

  const exportSlides = await preEnhanceSlides(prepareSlidesForExport(deck.slides, showAnswers));
  const border = cleanHex(palette.surfaceBorder);
  const total = exportSlides.length;
  const marginX = 0.73; // ~5.5% of 13.333 in
  const contentW = 13.333 - marginX * 2; // ~11.87 in

  const masterContentBg = cleanHex(palette.background);
  const masterBookendBg = cleanHex(palette.bookendBg || palette.background);
  const masterContentText = cleanHex(palette.text);
  const masterBookendText = cleanHex(palette.bookendText || palette.text);

  pptx.defineSlideMaster({
    title: 'BOARD_CONTENT_MASTER',
    background: { color: masterContentBg },
    objects: [
      {
        placeholder: {
          options: {
            name: 'title',
            type: 'title',
            x: marginX,
            y: 0.48,
            w: contentW - 0.75,
            h: 0.68,
            fontFace: displayFont,
            fontSize: 26,
            bold: true,
            color: masterContentText,
          },
          text: '',
        },
      },
    ],
  });

  pptx.defineSlideMaster({
    title: 'BOARD_BOOKEND_MASTER',
    background: { color: masterBookendBg },
    objects: [
      {
        placeholder: {
          options: {
            name: 'title',
            type: 'title',
            x: marginX,
            y: 2.48,
            w: 10.8,
            h: 1.9,
            fontFace: displayFont,
            fontSize: 38,
            bold: true,
            color: masterBookendText,
          },
          text: '',
        },
      },
    ],
  });

  const addStdHeader = (
    s: PptxGenJS.Slide,
    theme: ResolvedSlideTheme,
    kickerText: string,
    titleText: string,
    showRule = false,
    offsets?: Slide['elementOffsets'],
  ) => {
    const primary = cleanHex(theme.slideAccent);
    const text = cleanHex(theme.text);
    if (logoDataUrl) {
      withPptxOffset(s, offsets, 'logo', () => {
        try {
          s.addImage({
            data: logoDataUrl,
            x: 12.05,
            y: 0.42,
            w: 0.55,
            h: 0.55,
            sizing: { type: 'contain', w: 0.55, h: 0.55 },
          });
        } catch {
          // Ignore invalid logo
        }
      });
    }
    const hasKicker = Boolean(kickerText && kickerText.trim());
    if (hasKicker) {
      withPptxOffset(s, offsets, 'kicker', () => {
        s.addText(kickerText, {
          objectName: 'KickerLabel',
          x: marginX,
          y: 0.44,
          w: contentW - 0.8,
          h: 0.3,
          fontFace: bodyFont,
          fontSize: 11.5,
          bold: true,
          color: primary,
          wrap: true,
          fit: 'shrink',
        });
      });
    }
    withPptxOffset(s, offsets, 'title', () => {
      s.addText(titleText, {
        objectName: 'SlideTitle',
        placeholder: 'title',
        x: marginX,
        y: hasKicker ? 0.74 : 0.48,
        w: contentW - 0.75,
        h: 0.68,
        fontFace: displayFont,
        fontSize: pptxFontSizeForLength(titleText.length, 28, 18, [
          [45, 24],
          [75, 20],
        ]),
        bold: true,
        color: text,
        wrap: true,
        fit: 'shrink',
        valign: 'top',
      });
    });
    if (showRule) {
      withPptxOffset(s, offsets, 'accent', () => {
        s.addShape('rect', {
          objectName: 'HeaderAccentRule',
          x: marginX,
          y: hasKicker ? 1.44 : 1.18,
          w: 0.75,
          h: 0.045,
          fill: { color: primary },
          line: { type: 'none' },
        });
      });
    }
  };

  exportSlides.forEach((slide: Slide, idx: number) => {
    const theme = resolveSlideTheme(palette, slide, idx);
    activePptxFontScale = slide.slideFontScale
      ? normalizeFontScale(slide.slideFontScale)
      : normalizeFontScale(deck.brandKit.fontScale);
    const fitMode = Boolean(slide.fitToSlide);
    const offsets = slide.elementOffsets;
    const bg = cleanHex(theme.bg);
    const surface = cleanHex(theme.surface);
    const surfaceSoft = cleanHex(theme.surfaceSoft);
    const primary = cleanHex(theme.slideAccent);
    const accent = cleanHex(theme.secondaryAccent);
    const brandPrimary = cleanHex(palette.primary);
    const brandSecondary = cleanHex(palette.accent);
    const text = cleanHex(theme.text);
    const muted = cleanHex(theme.textMuted);
    const calloutBg = cleanHex(theme.calloutBg);
    const calloutText = cleanHex(theme.calloutText);
    const calloutBorder = cleanHex(theme.calloutBorder);
    const calloutBodyColor = theme.calloutIsDark ? calloutText : text;
    const hideFooterOnBookend =
      theme.motifStyle === 'tribal-geometric' &&
      (slide.layout === 'title' || slide.layout === 'closing');

    const masterName = theme.isBookend ? 'BOARD_BOOKEND_MASTER' : 'BOARD_CONTENT_MASTER';
    const s = pptx.addSlide({ masterName });
    if (bg !== (theme.isBookend ? masterBookendBg : masterContentBg)) {
      s.background = { color: bg };
    }

    if (theme.showTopRule) {
      s.addShape('rect', {
        objectName: 'TopAccentBar',
        x: 0,
        y: 0,
        w: 13.333,
        h: 0.08,
        fill: { color: primary },
        line: { type: 'none' },
      });
    }

    // Subtle geometric accent lines at bottom-right for Tribal Heritage theme
    if (theme.motifStyle === 'tribal-geometric' && theme.isBookend) {
      s.addShape('diamond', {
        x: 11.75,
        y: 5.95,
        w: 0.9,
        h: 0.9,
        fill: { type: 'none' },
        line: { color: '4A3127', width: 1.2 },
      });
      s.addShape('diamond', {
        x: 12.2,
        y: 6.4,
        w: 0.7,
        h: 0.7,
        fill: { type: 'none' },
        line: { color: '4A3127', width: 1.0 },
      });
    }

    if (slide.layout === 'title') {
      withPptxOffset(s, offsets, 'hero', () => {
      if (logoDataUrl) {
        withPptxOffset(s, offsets, 'logo', () => {
        try {
          s.addImage({
            data: logoDataUrl,
            x: marginX + 0.1,
            y: 0.9,
            w: 0.9,
            h: 0.9,
            sizing: { type: 'contain', w: 0.9, h: 0.9 },
          });
        } catch {
          // Skip invalid logo
        }
        });
      }
      const titleKicker =
        slide.kicker || [instituteName, classLabel].filter(Boolean).join('  ·  ');
      if (titleKicker) {
        withPptxOffset(s, offsets, 'kicker', () => {
        s.addText(titleKicker, {
          objectName: 'CoverKicker',
          x: logoDataUrl ? marginX + 1.15 : marginX,
          y: 2.0,
          w: 10.5,
          h: 0.4,
          fontFace: bodyFont,
          fontSize: 13,
          bold: true,
          color: primary,
          wrap: true,
          fit: 'shrink',
        });
        });
      }
      withPptxOffset(s, offsets, 'title', () => {
      s.addText(slide.title, {
        objectName: 'CoverTitle',
        placeholder: 'title',
        x: marginX,
        y: 2.48,
        w: 10.8,
        h: 1.9,
        fontFace: displayFont,
        fontSize: pptxFontSizeForLength(slide.title.length, 42, 26, [
          [40, 36],
          [70, 30],
        ]),
        bold: true,
        color: text,
        valign: 'top',
        wrap: true,
        fit: 'shrink',
      });
      });
      if (slide.subtitle) {
        withPptxOffset(s, offsets, 'subtitle', () => {
        s.addText(slide.subtitle!, {
          x: marginX,
          y: 4.35,
          w: 9.6,
          h: 0.95,
          fontFace: bodyFont,
          fontSize: 18,
          color: muted,
          wrap: true,
          fit: 'shrink',
        });
        });
      }
      withPptxOffset(s, offsets, 'accent', () => {
      s.addShape('rect', {
        x: marginX,
        y: 5.5,
        w: 1.0,
        h: 0.055,
        fill: { color: primary },
        line: { type: 'none' },
      });
      });
      const titleMeta = [deck.subject, instructorName].filter(Boolean).join('   ·   ');
      if (titleMeta) {
        withPptxOffset(s, offsets, 'meta', () => {
        s.addText(titleMeta, {
          x: marginX,
          y: 5.75,
          w: 9.5,
          h: 0.4,
          fontFace: bodyFont,
          fontSize: 12,
          color: muted,
          fit: 'shrink',
        });
        });
      }
      });
    } else if (slide.layout === 'section') {
      withPptxOffset(s, offsets, 'hero', () => {
      if (theme.isBookend) {
        withPptxOffset(s, offsets, 'accent', () => {
        s.addShape('rect', {
          x: 6.2,
          y: 2.1,
          w: 0.93,
          h: 0.055,
          fill: { color: primary },
          line: { type: 'none' },
        });
        });
      }
      withPptxOffset(s, offsets, 'kicker', () => {
      s.addText(slide.kicker || 'Section', {
        x: 1.0,
        y: 2.4,
        w: 11.33,
        h: 0.4,
        fontFace: bodyFont,
        fontSize: 13,
        bold: true,
        color: primary,
        align: 'center',
      });
      });
      withPptxOffset(s, offsets, 'title', () => {
      s.addText(slide.title, {
        x: 1.0,
        y: 2.95,
        w: 11.33,
        h: 1.4,
        fontFace: displayFont,
        fontSize: pptxFontSizeForLength(slide.title.length, 40, 26, [
          [40, 34],
          [70, 28],
        ]),
        bold: true,
        color: text,
        align: 'center',
        wrap: true,
        fit: 'shrink',
      });
      });
      if (slide.subtitle) {
        withPptxOffset(s, offsets, 'subtitle', () => {
        s.addText(slide.subtitle!, {
          x: 1.6,
          y: 4.45,
          w: 10.1,
          h: 0.85,
          fontFace: bodyFont,
          fontSize: 17,
          color: muted,
          align: 'center',
          wrap: true,
          fit: 'shrink',
        });
        });
      }
      });
    } else if (slide.layout === 'closing') {
      withPptxOffset(s, offsets, 'hero', () => {
      withPptxOffset(s, offsets, 'accent', () => {
      s.addShape('rect', {
        x: 6.2,
        y: 2.65,
        w: 0.93,
        h: 0.055,
        fill: { color: primary },
        line: { type: 'none' },
      });
      });
      withPptxOffset(s, offsets, 'title', () => {
      s.addText(slide.title, {
        x: 1.0,
        y: 3.0,
        w: 11.33,
        h: 1.2,
        fontFace: displayFont,
        fontSize: 44,
        bold: true,
        color: text,
        align: 'center',
        wrap: true,
        fit: 'shrink',
      });
      });
      if (slide.subtitle) {
        withPptxOffset(s, offsets, 'subtitle', () => {
        s.addText(slide.subtitle!, {
          x: 1.6,
          y: 4.3,
          w: 10.1,
          h: 0.8,
          fontFace: bodyFont,
          fontSize: 17,
          color: muted,
          align: 'center',
          wrap: true,
          fit: 'shrink',
        });
        });
      }
      });
    } else if (slide.layout === 'two-column') {
      withPptxOffset(s, offsets, 'header', () =>
        addStdHeader(s, theme, slide.kicker || '', slide.title, slide.showAccentRule, offsets),
      );
      const isDarkLeft = !slide.leftPanel?.variant || slide.leftPanel.variant === 'dark';
      const leftFill = isDarkLeft ? calloutBg : slide.leftPanel?.variant === 'soft' ? surfaceSoft : surface;
      const leftText = isDarkLeft ? calloutText : text;

      withPptxOffset(s, offsets, 'left', () => {
      s.addShape('roundRect', {
        x: marginX,
        y: 1.85,
        w: 4.95,
        h: 4.4,
        rectRadius: 0.14,
        fill: { color: leftFill },
        line: isDarkLeft ? (palette.isDark ? { color: calloutBorder, width: 0.75 } : { type: 'none' }) : { color: border, width: 0.75 },
      });
      if (slide.leftPanel?.eyebrow) {
        withPptxOffset(s, offsets, 'left-eyebrow', () => {
        s.addText(slide.leftPanel!.eyebrow!, {
          x: marginX + 0.38,
          y: 2.3,
          w: 4.2,
          h: 0.35,
          fontFace: bodyFont,
          fontSize: 11.5,
          bold: true,
          color: primary,
        });
        });
      }
      withPptxOffset(s, offsets, 'left-title', () => {
      s.addText(slide.leftPanel?.title || '', {
        x: marginX + 0.38,
        y: 2.75,
        w: 4.2,
        h: 1.1,
        fontFace: displayFont,
        fontSize: 23,
        bold: true,
        color: leftText,
        wrap: true,
        fit: 'shrink',
      });
      });
      if (slide.leftPanel?.body) {
        withPptxOffset(s, offsets, 'left-body', () => {
        s.addText(slide.leftPanel!.body!, {
          x: marginX + 0.38,
          y: 3.95,
          w: 4.2,
          h: 1.9,
          fontFace: bodyFont,
          fontSize: 14.5,
          color: isDarkLeft ? cleanHex(palette.bookendMuted || theme.calloutText) : muted,
          wrap: true,
          fit: 'shrink',
        });
        });
      }
      });

      const rightX = marginX + 5.45;
      const rightW = contentW - 5.45;
      let curY = 2.05;
      withPptxOffset(s, offsets, 'right', () => {
      if (slide.rightHeading) {
        withPptxOffset(s, offsets, 'right-heading', () => {
        s.addText(slide.rightHeading!, {
          x: rightX,
          y: curY,
          w: rightW,
          h: 0.48,
          fontFace: displayFont,
          fontSize: 20,
          bold: true,
          color: primary,
          fit: 'shrink',
        });
        });
        curY += 0.56;
      }
      if (slide.rightBody) {
        withPptxOffset(s, offsets, 'right-body', () => {
        s.addText(slide.rightBody!, {
          x: rightX,
          y: curY,
          w: rightW,
          h: 1.2,
          fontFace: bodyFont,
          fontSize: 15,
          color: text,
          wrap: true,
          fit: 'shrink',
        });
        });
        curY += 1.3;
      }
      if (slide.bullets && slide.bullets.length > 0) {
        const bullets = slide.bullets.slice(0, fitMode ? 12 : 5);
        const hasBulletOffset = bullets.some((_, bi) => Boolean(offsets?.[`bullet-${bi}`]));
        withPptxOffset(s, offsets, 'bullets', () => {
        if (hasBulletOffset) {
          const bH = Math.max(0.32, (6.3 - curY) / bullets.length);
          bullets.forEach((b, bi) => {
            withPptxOffset(s, offsets, `bullet-${bi}`, () => {
              s.addText(
                [{ text: latexToReadable(b), options: { bullet: true, color: text, fontSize: fitMode ? 13 : 15 } }],
                {
                  x: rightX,
                  y: curY + bi * bH,
                  w: rightW,
                  h: bH,
                  fontFace: bodyFont,
                  wrap: true,
                  fit: 'shrink',
                },
              );
            });
          });
        } else {
          s.addText(
            bullets.map((b) => ({
              text: `${latexToReadable(b)}\n`,
              options: { bullet: true, color: text, fontSize: fitMode ? 13 : 15, breakLine: true },
            })),
            {
              x: rightX,
              y: curY,
              w: rightW,
              h: 6.3 - curY,
              fontFace: bodyFont,
              lineSpacingMultiple: 1.35,
              wrap: true,
              fit: 'shrink',
            },
          );
        }
        });
      }
      });
    } else if (slide.layout === 'card-grid-3') {
      withPptxOffset(s, offsets, 'header', () =>
        addStdHeader(s, theme, slide.kicker || '', slide.title, slide.showAccentRule, offsets),
      );
      const gap = 0.3;
      const cardW = (contentW - gap * 2) / 3;
      withPptxOffset(s, offsets, 'cards', () => {
      (slide.cards || []).slice(0, 3).forEach((card, i) => {
        withPptxOffset(s, offsets, `card-${i}`, () => {
        const cx = marginX + i * (cardW + gap);
        const cardAccent = card.accent === 'secondary' ? brandSecondary : brandPrimary;
        s.addShape('roundRect', {
          x: cx,
          y: 2.15,
          w: cardW,
          h: 3.45,
          rectRadius: 0.14,
          fill: { color: surface },
          line: { color: border, width: 0.75 },
        });
        s.addText(card.marker || `0${i + 1}`, {
          x: cx + 0.3,
          y: 2.5,
          w: cardW - 0.6,
          h: 0.35,
          fontFace: bodyFont,
          fontSize: 12,
          bold: true,
          color: cardAccent,
        });
        s.addText(card.title, {
          x: cx + 0.3,
          y: 2.95,
          w: cardW - 0.6,
          h: 0.75,
          fontFace: displayFont,
          fontSize: 20,
          bold: true,
          color: text,
          wrap: true,
          fit: 'shrink',
        });
        s.addText(card.body, {
          x: cx + 0.3,
          y: 3.78,
          w: cardW - 0.6,
          h: 1.5,
          fontFace: bodyFont,
          fontSize: 14.5,
          color: muted,
          wrap: true,
          fit: 'shrink',
        });
        });
      });
      });
    } else if (slide.layout === 'card-grid-4') {
      withPptxOffset(s, offsets, 'header', () =>
        addStdHeader(s, theme, slide.kicker || '', slide.title, slide.showAccentRule, offsets),
      );
      const gapX = 0.32;
      const gapY = 0.3;
      const cardW = (contentW - gapX) / 2;
      const cardH = 1.95;
      withPptxOffset(s, offsets, 'cards', () => {
      (slide.cards || []).slice(0, 4).forEach((card, i) => {
        withPptxOffset(s, offsets, `card-${i}`, () => {
        const col = i % 2;
        const row = Math.floor(i / 2);
        const cx = marginX + col * (cardW + gapX);
        const cy = 2.0 + row * (cardH + gapY);
        const cardAccent = card.accent === 'secondary' ? brandSecondary : brandPrimary;
        s.addShape('roundRect', {
          x: cx,
          y: cy,
          w: cardW,
          h: cardH,
          rectRadius: 0.14,
          fill: { color: surface },
          line: { color: border, width: 0.75 },
        });
        s.addShape('ellipse', {
          x: cx + 0.28,
          y: cy + 0.42,
          w: 0.68,
          h: 0.68,
          fill: { color: cardAccent },
          line: { type: 'none' },
        });
        s.addText(card.marker || `0${i + 1}`, {
          x: cx + 0.28,
          y: cy + 0.42,
          w: 0.68,
          h: 0.68,
          fontFace: bodyFont,
          fontSize: 12,
          bold: true,
          color: 'F8F5EF',
          align: 'center',
          valign: 'middle',
        });
        s.addText(card.title, {
          x: cx + 1.15,
          y: cy + 0.38,
          w: cardW - 1.45,
          h: 0.48,
          fontFace: displayFont,
          fontSize: 18,
          bold: true,
          color: text,
          wrap: true,
          fit: 'shrink',
        });
        s.addText(card.body, {
          x: cx + 1.15,
          y: cy + 0.9,
          w: cardW - 1.45,
          h: 0.85,
          fontFace: bodyFont,
          fontSize: 13.5,
          color: muted,
          wrap: true,
          fit: 'shrink',
        });
        });
      });
      });
    } else if (slide.layout === 'table') {
      withPptxOffset(s, offsets, 'header', () =>
        addStdHeader(s, theme, slide.kicker || '', slide.title, slide.showAccentRule, offsets),
      );
      const hdrFill = slide.tableHeaderTone === 'primary' ? brandPrimary : brandSecondary;
      const headers = slide.tableHeaders || ['Column 1', 'Column 2', 'Column 3'];
      const rows = (slide.tableRows || []).slice(0, fitMode ? 15 : 7);

      const headerBorder: [
        PptxGenJS.BorderProps,
        PptxGenJS.BorderProps,
        PptxGenJS.BorderProps,
        PptxGenJS.BorderProps,
      ] = [
        { pt: 0, color: hdrFill },
        { pt: 0, color: hdrFill },
        { pt: 0.75, color: border },
        { pt: 0, color: hdrFill },
      ];
      const rowBorder: [
        PptxGenJS.BorderProps,
        PptxGenJS.BorderProps,
        PptxGenJS.BorderProps,
        PptxGenJS.BorderProps,
      ] = [
        { pt: 0, color: border },
        { pt: 0, color: border },
        { pt: 0.75, color: border },
        { pt: 0, color: border },
      ];

      const tableData: PptxGenJS.TableRow[] = [
        headers.map((h) => ({
          text: h,
          options: {
            bold: true,
            color: 'F8F5EF',
            fill: { color: hdrFill },
            fontFace: bodyFont,
            fontSize: 14,
            margin: [10, 14, 10, 14] as [number, number, number, number],
            valign: 'middle' as const,
            border: headerBorder,
          },
        })),
        ...rows.map((r, rIdx) =>
          r.map((cell, cIdx) => ({
            text: cell,
            options: {
              bold: cIdx === 0,
              color: cIdx === 0 ? brandPrimary : text,
              fill: { color: rIdx % 2 === 0 ? surface : surfaceSoft },
              fontFace: bodyFont,
              fontSize: fitMode && rows.length > 7 ? 11 : 13.5,
              margin: fitMode && rows.length > 7 ? ([6, 10, 6, 10] as [number, number, number, number]) : ([10, 14, 10, 14] as [number, number, number, number]),
              valign: 'middle' as const,
              border: rowBorder,
            },
          })),
        ),
      ];

      withPptxOffset(s, offsets, 'table', () => {
      s.addTable(tableData, {
        x: marginX,
        y: 1.95,
        w: contentW,
        rowH: fitMode && rows.length > 7 ? Math.max(0.28, Math.min(0.55, 4.1 / (rows.length + 1))) : 0.62,
        autoPage: false,
      });
      });

      if (slide.tableNote) {
        withPptxOffset(s, offsets, 'table-note', () => {
        s.addText(slide.tableNote!, {
          x: marginX,
          y: 5.95,
          w: contentW,
          h: 0.45,
          fontFace: bodyFont,
          fontSize: 12,
          bold: true,
          color: brandPrimary,
        });
        });
      }
    } else if (slide.layout === 'chart') {
      withPptxOffset(s, offsets, 'header', () =>
        addStdHeader(s, theme, slide.kicker || 'Data Visual', slide.title, slide.showAccentRule, offsets),
      );
      const ch = slide.chartData;
      if (ch && ch.series.length > 0) {
        withPptxOffset(s, offsets, 'chart', () => {
        const labels = ch.series.map((d) => d.label);
        const values = ch.series.map((d) => d.value);
        const pptxType: PptxGenJS.CHART_NAME =
          ch.type === 'line'
            ? pptx.ChartType.line
            : ch.type === 'area'
              ? pptx.ChartType.area
              : ch.type === 'pie'
                ? pptx.ChartType.pie
                : ch.type === 'donut'
                  ? pptx.ChartType.doughnut
                  : pptx.ChartType.bar;
        const isCircular = ch.type === 'pie' || ch.type === 'donut';
        const chartPalette = [brandPrimary, brandSecondary, 'D97706', '4F46E5', '0E7490', '9333EA'];
        s.addChart(
          pptxType,
          [{ name: slide.title, labels, values }],
          {
            x: marginX,
            y: 1.95,
            w: contentW,
            h: 4.15,
            barDir: ch.type === 'horizontal-bar' ? 'bar' : 'col',
            showLegend: isCircular,
            legendPos: 'r',
            showValue: true,
            dataLabelFormatCode: ch.unit ? `0"${ch.unit}"` : '0',
            chartColors: isCircular ? chartPalette : [brandPrimary],
            valAxisLabelColor: muted,
            catAxisLabelColor: text,
            valGridLine: { color: border, size: 0.5 },
            catGridLine: { style: 'none' },
          },
        );
        });
        if (ch.sourceNote) {
          withPptxOffset(s, offsets, 'chart-note', () => {
          s.addText(ch.sourceNote!, {
            x: marginX,
            y: 6.2,
            w: contentW,
            h: 0.35,
            fontFace: bodyFont,
            fontSize: 11,
            color: muted,
          });
          });
        }
      }
    } else if (slide.layout === 'timeline') {
      withPptxOffset(s, offsets, 'header', () =>
        addStdHeader(s, theme, slide.kicker || 'Timeline', slide.title, slide.showAccentRule, offsets),
      );
      const items = (slide.timelineItems || []).slice(0, fitMode ? 8 : 5);
      if (items.length > 0) {
        withPptxOffset(s, offsets, 'timeline', () => {
        s.addShape('rect', {
          x: marginX + 0.5,
          y: 2.55,
          w: contentW - 1.0,
          h: 0.045,
          fill: { color: border },
          line: { type: 'none' },
        });
        const gap = 0.28;
        const cardW = (contentW - gap * (items.length - 1)) / items.length;
        items.forEach((item, idx) => {
          withPptxOffset(s, offsets, `timeline-${idx}`, () => {
          const cx = marginX + idx * (cardW + gap);
          const col = idx % 2 === 0 ? brandPrimary : brandSecondary;
          s.addShape('ellipse', {
            x: cx + cardW / 2 - 0.34,
            y: 2.24,
            w: 0.68,
            h: 0.68,
            fill: { color: col },
            line: { color: bg, width: 2 },
          });
          s.addText(item.label.length <= 6 ? item.label : `0${idx + 1}`, {
            x: cx + cardW / 2 - 0.34,
            y: 2.24,
            w: 0.68,
            h: 0.68,
            fontFace: bodyFont,
            fontSize: 10.5,
            bold: true,
            color: 'FFFFFF',
            align: 'center',
            valign: 'middle',
            fit: 'shrink',
          });
          s.addShape('roundRect', {
            x: cx,
            y: 3.12,
            w: cardW,
            h: 2.65,
            rectRadius: 0.14,
            fill: { color: surface },
            line: { color: border, width: 1 },
          });
          s.addText(item.label, {
            x: cx + 0.18,
            y: 3.3,
            w: cardW - 0.36,
            h: 0.28,
            fontFace: bodyFont,
            fontSize: 10.5,
            bold: true,
            color: col,
            fit: 'shrink',
          });
          s.addText(item.title, {
            x: cx + 0.18,
            y: 3.6,
            w: cardW - 0.36,
            h: 0.6,
            fontFace: displayFont,
            fontSize: 14,
            bold: true,
            color: text,
            wrap: true,
            fit: 'shrink',
          });
          if (item.body) {
            s.addText(item.body, {
              x: cx + 0.18,
              y: 4.22,
              w: cardW - 0.36,
              h: 1.38,
              fontFace: bodyFont,
              fontSize: 11.5,
              color: muted,
              wrap: true,
              valign: 'top',
              fit: 'shrink',
            });
          }
          });
        });
        });
      }
      if (slide.callout) {
        withPptxOffset(s, offsets, 'callout', () => {
        s.addShape('roundRect', {
          x: marginX,
          y: 5.98,
          w: contentW,
          h: 0.68,
          rectRadius: 0.1,
          fill: { color: calloutBg },
          line: { color: calloutBorder, width: 1 },
        });
        s.addText(latexToReadable(slide.callout), {
          x: marginX + 0.22,
          y: 6.06,
          w: contentW - 0.44,
          h: 0.52,
          fontFace: bodyFont,
          fontSize: 12,
          color: calloutText,
          valign: 'middle',
          fit: 'shrink',
        });
        });
      }
    } else if (slide.layout === 'kpi-grid') {
      withPptxOffset(s, offsets, 'header', () =>
        addStdHeader(s, theme, slide.kicker || 'Key Figures', slide.title, slide.showAccentRule, offsets),
      );
      const stats = (slide.stats || []).slice(0, fitMode ? 6 : 4);
      if (stats.length > 0) {
        withPptxOffset(s, offsets, 'kpi', () => {
        const gap = 0.34;
        const cardW = (contentW - gap * (stats.length - 1)) / stats.length;
        stats.forEach((st, idx) => {
          withPptxOffset(s, offsets, `kpi-${idx}`, () => {
          const cx = marginX + idx * (cardW + gap);
          const col = idx % 2 === 0 ? brandPrimary : brandSecondary;
          s.addShape('roundRect', {
            x: cx,
            y: 2.08,
            w: cardW,
            h: 3.55,
            rectRadius: 0.16,
            fill: { color: surface },
            line: { color: border, width: 1 },
          });
          s.addShape('rect', {
            x: cx,
            y: 2.08,
            w: cardW,
            h: 0.08,
            fill: { color: col },
            line: { type: 'none' },
          });
          s.addText(st.value, {
            x: cx + 0.24,
            y: 2.55,
            w: cardW - 0.48,
            h: 1.0,
            fontFace: displayFont,
            fontSize: stats.length >= 4 ? 28 : 34,
            bold: true,
            color: col,
            fit: 'shrink',
          });
          s.addText(st.label, {
            x: cx + 0.24,
            y: 3.68,
            w: cardW - 0.48,
            h: 0.55,
            fontFace: displayFont,
            fontSize: 15,
            bold: true,
            color: text,
            wrap: true,
            fit: 'shrink',
          });
          if (st.detail) {
            s.addText(st.detail, {
              x: cx + 0.24,
              y: 4.26,
              w: cardW - 0.48,
              h: 1.15,
              fontFace: bodyFont,
              fontSize: 12,
              color: muted,
              wrap: true,
              fit: 'shrink',
            });
          }
          });
        });
        });
      }
      if (slide.callout) {
        withPptxOffset(s, offsets, 'callout', () => {
        s.addShape('roundRect', {
          x: marginX,
          y: 5.98,
          w: contentW,
          h: 0.68,
          rectRadius: 0.1,
          fill: { color: calloutBg },
          line: { color: calloutBorder, width: 1 },
        });
        s.addText(latexToReadable(slide.callout), {
          x: marginX + 0.22,
          y: 6.06,
          w: contentW - 0.44,
          h: 0.52,
          fontFace: bodyFont,
          fontSize: 12,
          color: calloutText,
          valign: 'middle',
          fit: 'shrink',
        });
        });
      }
    } else if (slide.layout === 'process-flow') {
      withPptxOffset(s, offsets, 'header', () =>
        addStdHeader(s, theme, slide.kicker || 'Process Flow', slide.title, slide.showAccentRule, offsets),
      );
      const steps = (slide.flowSteps || []).slice(0, fitMode ? 7 : 5);
      if (steps.length > 0) {
        withPptxOffset(s, offsets, 'flow', () => {
        const arrowW = 0.36;
        const cardW = (contentW - arrowW * (steps.length - 1)) / steps.length;
        steps.forEach((st, idx) => {
          const cx = marginX + idx * (cardW + arrowW);
          const col = idx % 2 === 0 ? brandPrimary : brandSecondary;
          withPptxOffset(s, offsets, `flow-${idx}`, () => {
          s.addShape('roundRect', {
            x: cx,
            y: 2.15,
            w: cardW,
            h: 3.4,
            rectRadius: 0.15,
            fill: { color: surface },
            line: { color: border, width: 1 },
          });
          s.addShape('roundRect', {
            x: cx + 0.2,
            y: 2.4,
            w: 0.52,
            h: 0.44,
            rectRadius: 0.08,
            fill: { color: col },
            line: { type: 'none' },
          });
          s.addText(st.badge || String(idx + 1), {
            x: cx + 0.2,
            y: 2.4,
            w: 0.52,
            h: 0.44,
            fontFace: bodyFont,
            fontSize: 11,
            bold: true,
            color: 'FFFFFF',
            align: 'center',
            valign: 'middle',
            fit: 'shrink',
          });
          s.addText(st.title, {
            x: cx + 0.2,
            y: 3.04,
            w: cardW - 0.4,
            h: 0.65,
            fontFace: displayFont,
            fontSize: 15,
            bold: true,
            color: text,
            wrap: true,
            fit: 'shrink',
          });
          if (st.detail) {
            s.addText(st.detail, {
              x: cx + 0.2,
              y: 3.74,
              w: cardW - 0.4,
              h: 1.55,
              fontFace: bodyFont,
              fontSize: 11.8,
              color: muted,
              wrap: true,
              fit: 'shrink',
            });
          }
          });
          if (idx < steps.length - 1) {
            s.addShape('line', {
              objectName: `FlowConnector_${idx + 1}`,
              x: cx + cardW + 0.03,
              y: 3.75,
              w: Math.max(0.18, arrowW - 0.06),
              h: 0,
              line: { color: primary, width: 2.2, endArrowType: 'triangle' },
            });
          }
        });
        });
      }
      if (slide.callout) {
        withPptxOffset(s, offsets, 'callout', () => {
        s.addShape('roundRect', {
          x: marginX,
          y: 5.98,
          w: contentW,
          h: 0.68,
          rectRadius: 0.1,
          fill: { color: calloutBg },
          line: { color: calloutBorder, width: 1 },
        });
        s.addText(latexToReadable(slide.callout), {
          x: marginX + 0.22,
          y: 6.06,
          w: contentW - 0.44,
          h: 0.52,
          fontFace: bodyFont,
          fontSize: 12,
          color: calloutText,
          valign: 'middle',
          fit: 'shrink',
        });
        });
      }
    } else if (slide.layout === 'labeled-diagram') {
      withPptxOffset(s, offsets, 'header', () =>
        addStdHeader(
          s,
          theme,
          slide.kicker || 'Labeled Map / Diagram',
          slide.title || 'Labeled Map / Diagram',
          slide.showAccentRule,
          offsets,
        ),
      );
      const diag = slide.diagramData || {
        backgroundMode: slide.imageDataUrl ? 'hybrid' : 'vector',
        showLabels: true,
        showPinNumbers: true,
        showLeaderLines: true,
        showLegend: false,
        pins: [],
        arrows: [],
        legend: [],
      };
      const showLabels = diag.showLabels !== false;
      const showNums = diag.showPinNumbers !== false;
      const showLeaders = diag.showLeaderLines !== false;
      const legend = diag.legend || [];
      const showLegend = diag.showLegend !== false && legend.length > 0;
      const stageX = marginX;
      const stageY = 1.62;
      const stageW = contentW;
      const stageH = showLegend ? 4.62 : 5.08;

      const toX = (pct: number) => stageX + (pct / 100) * stageW;
      const toY = (pct: number) => stageY + (pct / 100) * stageH;

      withPptxOffset(s, offsets, 'diagram', () => {
        s.addShape('roundRect', {
          x: stageX,
          y: stageY,
          w: stageW,
          h: stageH,
          rectRadius: 0.1,
          fill: { color: diag.backgroundMode === 'vector' || !slide.imageDataUrl ? cleanHex(theme.surface) : 'FFFFFF' },
          line: { color: border, width: 1 },
        });

        if (slide.imageDataUrl && diag.backgroundMode !== 'vector') {
          const padX = showLabels && diag.backgroundMode === 'hybrid' ? stageW * 0.16 : 0.08;
          const padY = 0.08;
          try {
            s.addImage({
              data: slide.imageDataUrl,
              x: stageX + padX,
              y: stageY + padY,
              w: stageW - padX * 2,
              h: stageH - padY * 2,
              sizing: { type: 'contain', w: stageW - padX * 2, h: stageH - padY * 2 },
            });
          } catch {
            // Skip broken image gracefully
          }
        }

        // Directional arrows
        (diag.arrows || []).forEach((arrow) => {
          const x1 = toX(arrow.fromX);
          const y1 = toY(arrow.fromY);
          const x2 = toX(arrow.toX);
          const y2 = toY(arrow.toY);
          const col = cleanHex(arrow.color || theme.slideAccent || 'DC2626');
          s.addShape('line', {
            x: Math.min(x1, x2),
            y: Math.min(y1, y2),
            w: Math.max(0.02, Math.abs(x2 - x1)),
            h: Math.max(0.02, Math.abs(y2 - y1)),
            flipH: x2 < x1,
            flipV: y2 < y1,
            line: {
              color: col,
              width: 2,
              dashType: arrow.dashed ? 'dash' : 'solid',
              endArrowType: 'triangle',
            },
          });
          if (arrow.label) {
            s.addText(arrow.label, {
              x: (x1 + x2) / 2 - 0.7,
              y: (y1 + y2) / 2 - 0.24,
              w: 1.4,
              h: 0.24,
              fontFace: bodyFont,
              fontSize: 8.5,
              bold: true,
              color: col,
              align: 'center',
              fill: { color: 'FFFFFF' },
            });
          }
        });

        const pins = diag.pins || [];
        // Leader lines
        if (showLabels && showLeaders) {
          pins.forEach((pin) => {
            if (pin.showLeader === false) return;
            const px = toX(pin.x);
            const py = toY(pin.y);
            const lxPct = typeof pin.labelX === 'number' ? pin.labelX : pin.x < 50 ? 13 : 87;
            const lyPct = typeof pin.labelY === 'number' ? pin.labelY : pin.y;
            const lx = toX(lxPct);
            const ly = toY(lyPct);
            const col = cleanHex(pin.color || theme.slideAccent || '2563EB');
            s.addShape('line', {
              x: Math.min(px, lx),
              y: Math.min(py, ly),
              w: Math.max(0.02, Math.abs(lx - px)),
              h: Math.max(0.02, Math.abs(ly - py)),
              flipH: lx < px,
              flipV: ly < py,
              line: { color: col, width: 1.1, dashType: 'dash' },
            });
          });
        }

        // Numbered Pins
        pins.forEach((pin) => {
          const px = toX(pin.x);
          const py = toY(pin.y);
          const r = 0.14;
          const col = cleanHex(pin.color || theme.slideAccent || 'DC2626');
          s.addShape('ellipse', {
            x: px - r,
            y: py - r,
            w: r * 2,
            h: r * 2,
            fill: { color: col },
            line: { color: 'FFFFFF', width: 1.5 },
          });
          if (showNums) {
            s.addText(String(pin.number), {
              x: px - r,
              y: py - r,
              w: r * 2,
              h: r * 2,
              fontFace: bodyFont,
              fontSize: 8,
              bold: true,
              color: 'FFFFFF',
              align: 'center',
              valign: 'middle',
              margin: 0,
            });
          }
        });

        // Editable Callout Label Boxes
        if (showLabels) {
          pins.forEach((pin) => {
            const lxPct = typeof pin.labelX === 'number' ? pin.labelX : pin.x < 50 ? 13 : 87;
            const lyPct = typeof pin.labelY === 'number' ? pin.labelY : pin.y;
            const cw = 2.05;
            const ch = pin.detail ? 0.56 : 0.36;
            const cx = Math.max(stageX + 0.08, Math.min(stageX + stageW - cw - 0.08, toX(lxPct) - cw / 2));
            const cy = Math.max(stageY + 0.08, Math.min(stageY + stageH - ch - 0.08, toY(lyPct) - ch / 2));
            const col = cleanHex(pin.color || theme.slideAccent || '2563EB');
            s.addShape('roundRect', {
              x: cx,
              y: cy,
              w: cw,
              h: ch,
              rectRadius: 0.06,
              fill: { color: 'FFFFFF' },
              line: { color: col, width: 1 },
            });
            const labelTxt = `${showNums ? `${pin.number}. ` : ''}${pin.label}${pin.detail ? `\n${pin.detail}` : ''}`;
            s.addText(labelTxt, {
              x: cx + 0.06,
              y: cy + 0.03,
              w: cw - 0.12,
              h: ch - 0.06,
              fontFace: bodyFont,
              fontSize: pin.detail ? 8.2 : 9,
              bold: !pin.detail,
              color: '0F172A',
              valign: 'middle',
              margin: 0,
              fit: 'shrink',
            });
          });
        }

        // Optional Legend Bar
        if (showLegend) {
          const legY = stageY + stageH + 0.1;
          s.addShape('roundRect', {
            x: stageX,
            y: legY,
            w: stageW,
            h: 0.36,
            rectRadius: 0.06,
            fill: { color: cleanHex(theme.surface) },
            line: { color: border, width: 0.8 },
          });
          const slotW = Math.min(2.6, (stageW - 0.7) / Math.max(1, legend.length));
          legend.slice(0, 6).forEach((item, lIdx) => {
            const lx = stageX + 0.2 + lIdx * slotW;
            s.addShape('rect', {
              x: lx,
              y: legY + 0.11,
              w: 0.14,
              h: 0.14,
              fill: { color: cleanHex(item.color) },
            });
            s.addText(item.label, {
              x: lx + 0.2,
              y: legY + 0.04,
              w: slotW - 0.28,
              h: 0.28,
              fontFace: bodyFont,
              fontSize: 8.5,
              color: cleanHex(theme.text),
              valign: 'middle',
              margin: 0,
              fit: 'shrink',
            });
          });
        }
      });
    } else if (slide.layout === 'mindmap') {
      const mm = slide.mindmapData || {
        center: slide.title || 'Core Topic',
        subtitle: slide.subtitle || '',
        style: 'radial' as const,
        branches: [],
      };
      const isTree = mm.style === 'tree';
      withPptxOffset(s, offsets, 'header', () =>
        addStdHeader(
          s,
          theme,
          slide.kicker || (isTree ? 'Concept Tree' : 'Mind Map'),
          slide.title,
          slide.showAccentRule,
          offsets,
        ),
      );
      const branches = (mm.branches || []).slice(0, fitMode ? 8 : 6);
      const areaTop = 1.72;
      const areaBottom = slide.callout ? 5.82 : 6.45;

      withPptxOffset(s, offsets, 'mindmap', () => {
      if (isTree && branches.length > 0) {
        const rootW = 4.2;
        const rootH = mm.subtitle ? 0.84 : 0.64;
        const rootX = marginX + (contentW - rootW) / 2;
        const rootY = areaTop;
        withPptxOffset(s, offsets, 'mindmap-center', () => {
        s.addShape('roundRect', {
          x: rootX,
          y: rootY,
          w: rootW,
          h: rootH,
          rectRadius: 0.12,
          fill: { color: primary },
          line: { type: 'none' },
        });
        s.addText(mm.center || slide.title, {
          x: rootX + 0.15,
          y: rootY + 0.08,
          w: rootW - 0.3,
          h: mm.subtitle ? 0.38 : rootH - 0.16,
          fontFace: displayFont,
          fontSize: 15,
          bold: true,
          color: 'FFFFFF',
          align: 'center',
          valign: 'middle',
          fit: 'shrink',
        });
        if (mm.subtitle) {
          s.addText(mm.subtitle, {
            x: rootX + 0.15,
            y: rootY + 0.44,
            w: rootW - 0.3,
            h: 0.32,
            fontFace: bodyFont,
            fontSize: 10.5,
            color: 'FFFFFF',
            align: 'center',
            fit: 'shrink',
          });
        }
        });

        const count = branches.length;
        const gap = 0.2;
        const cardW = (contentW - gap * (count - 1)) / count;
        const railY = rootY + rootH + 0.22;
        const cardY = railY + 0.22;
        const cardH = Math.max(2.2, areaBottom - cardY);

        // Vertical trunk
        s.addShape('rect', {
          x: marginX + contentW / 2 - 0.02,
          y: rootY + rootH,
          w: 0.04,
          h: 0.22,
          fill: { color: primary },
          line: { type: 'none' },
        });
        if (count > 1) {
          const firstCx = marginX + cardW / 2;
          const lastCx = marginX + (count - 1) * (cardW + gap) + cardW / 2;
          s.addShape('rect', {
            x: firstCx,
            y: railY - 0.015,
            w: lastCx - firstCx,
            h: 0.03,
            fill: { color: border },
            line: { type: 'none' },
          });
        }

        branches.forEach((br, bIdx) => {
          const cx = marginX + bIdx * (cardW + gap);
          const col =
            br.accent === 'secondary' || (br.accent !== 'primary' && bIdx % 2 === 1)
              ? brandSecondary
              : brandPrimary;
          // Drop stem
          s.addShape('rect', {
            x: cx + cardW / 2 - 0.015,
            y: railY,
            w: 0.03,
            h: 0.22,
            fill: { color: col },
            line: { type: 'none' },
          });
          withPptxOffset(s, offsets, `mindmap-branch-${bIdx}`, () => {
          s.addShape('roundRect', {
            x: cx,
            y: cardY,
            w: cardW,
            h: cardH,
            rectRadius: 0.12,
            fill: { color: surface },
            line: { color: border, width: 0.9 },
          });
          s.addShape('rect', {
            x: cx + 0.12,
            y: cardY + 0.1,
            w: cardW - 0.24,
            h: 0.06,
            fill: { color: col },
            line: { type: 'none' },
          });
          s.addText(br.title, {
            x: cx + 0.14,
            y: cardY + 0.22,
            w: cardW - 0.28,
            h: 0.48,
            fontFace: displayFont,
            fontSize: count >= 5 ? 12 : 13.5,
            bold: true,
            color: col,
            wrap: true,
            fit: 'shrink',
          });
          const bodyParts: PptxGenJS.TextProps[] = [];
          if (br.detail) {
            bodyParts.push({
              text: `${latexToReadable(br.detail)}\n`,
              options: { color: muted, fontSize: 10.5, breakLine: true },
            });
          }
          (br.children || []).slice(0, fitMode ? 8 : 5).forEach((ch) => {
            bodyParts.push({
              text: `${latexToReadable(ch)}\n`,
              options: { bullet: true, color: text, fontSize: count >= 5 ? 10.5 : 11.5, breakLine: true },
            });
          });
          if (bodyParts.length > 0) {
            s.addText(bodyParts, {
              x: cx + 0.14,
              y: cardY + 0.74,
              w: cardW - 0.28,
              h: cardH - 0.86,
              fontFace: bodyFont,
              lineSpacingMultiple: 1.25,
              valign: 'top',
              wrap: true,
              fit: 'shrink',
            });
          }
          });
        });
      } else if (branches.length > 0) {
        const leftCount = Math.ceil(branches.length / 2);
        const leftList = branches.slice(0, leftCount).map((b, i) => ({ b, idx: i }));
        const rightList = branches.slice(leftCount).map((b, i) => ({ b, idx: leftCount + i }));

        const colW = 3.95;
        const hubW = 2.9;
        const hubH = mm.subtitle ? 1.5 : 1.15;
        const hubX = marginX + (contentW - hubW) / 2;
        const midY = (areaTop + areaBottom) / 2;
        const hubY = midY - hubH / 2;

        // Horizontal distribution bus + spoke connectors behind boxes
        const leftBusX = marginX + colW + 0.28;
        const rightBusX = marginX + contentW - colW - 0.28;
        s.addShape('line', {
          x: leftBusX,
          y: midY,
          w: hubX - leftBusX,
          h: 0,
          line: { color: primary, width: 1.8 },
        });
        if (rightList.length > 0) {
          s.addShape('line', {
            x: hubX + hubW,
            y: midY,
            w: rightBusX - (hubX + hubW),
            h: 0,
            line: { color: accent, width: 1.8 },
          });
        }

        const drawColumn = (
          list: Array<{ b: (typeof branches)[number]; idx: number }>,
          x: number,
          isLeft: boolean,
        ) => {
          if (list.length === 0) return;
          const gapY = 0.2;
          const totalAvail = areaBottom - areaTop;
          const cardH = (totalAvail - gapY * (list.length - 1)) / list.length;
          if (list.length > 1) {
            const firstCy = areaTop + cardH / 2;
            const lastCy = areaTop + (list.length - 1) * (cardH + gapY) + cardH / 2;
            s.addShape('line', {
              x: isLeft ? leftBusX : rightBusX,
              y: firstCy,
              w: 0,
              h: lastCy - firstCy,
              line: { color: border, width: 1.6 },
            });
          }
          list.forEach(({ b, idx: bIdx }, i) => {
            const cy = areaTop + i * (cardH + gapY);
            const midCardY = cy + cardH / 2;
            const col =
              b.accent === 'secondary' || (b.accent !== 'primary' && bIdx % 2 === 1)
                ? brandSecondary
                : brandPrimary;

            s.addShape('line', {
              x: isLeft ? x + colW : rightBusX,
              y: midCardY,
              w: 0.28,
              h: 0,
              line: { color: col, width: 1.6 },
            });

            withPptxOffset(s, offsets, `mindmap-branch-${bIdx}`, () => {
            s.addShape('roundRect', {
              x,
              y: cy,
              w: colW,
              h: cardH,
              rectRadius: 0.12,
              fill: { color: surface },
              line: { color: border, width: 0.9 },
            });
            s.addShape('rect', {
              x,
              y: cy + 0.14,
              w: 0.06,
              h: Math.max(0.4, cardH - 0.28),
              fill: { color: col },
              line: { type: 'none' },
            });
            s.addText(b.title, {
              x: x + 0.18,
              y: cy + 0.12,
              w: colW - 0.3,
              h: 0.38,
              fontFace: displayFont,
              fontSize: 13.5,
              bold: true,
              color: col,
              fit: 'shrink',
            });
            const lines: PptxGenJS.TextProps[] = [];
            if (b.detail) {
              lines.push({
                text: `${latexToReadable(b.detail)}\n`,
                options: { color: muted, fontSize: 10.5, breakLine: true },
              });
            }
            (b.children || []).slice(0, fitMode ? 7 : 4).forEach((ch) => {
              lines.push({
                text: `${latexToReadable(ch)}\n`,
                options: { bullet: true, color: text, fontSize: 11, breakLine: true },
              });
            });
            if (lines.length > 0) {
              s.addText(lines, {
                x: x + 0.18,
                y: cy + 0.52,
                w: colW - 0.3,
                h: Math.max(0.45, cardH - 0.62),
                fontFace: bodyFont,
                lineSpacingMultiple: 1.22,
                valign: 'top',
                wrap: true,
                fit: 'shrink',
              });
            }
            });
          });
        };

        drawColumn(leftList, marginX, true);
        drawColumn(rightList, marginX + contentW - colW, false);

        withPptxOffset(s, offsets, 'mindmap-center', () => {
        s.addShape('roundRect', {
          objectName: 'MindMapHub',
          x: hubX,
          y: hubY,
          w: hubW,
          h: hubH,
          rectRadius: 0.18,
          fill: { color: primary },
          line: { type: 'none' },
        });
        s.addText(mm.center || slide.title, {
          x: hubX + 0.16,
          y: hubY + 0.14,
          w: hubW - 0.32,
          h: mm.subtitle ? 0.65 : hubH - 0.28,
          fontFace: displayFont,
          fontSize: 16,
          bold: true,
          color: 'FFFFFF',
          align: 'center',
          valign: 'middle',
          wrap: true,
          fit: 'shrink',
        });
        if (mm.subtitle) {
          s.addText(mm.subtitle, {
            x: hubX + 0.16,
            y: hubY + 0.82,
            w: hubW - 0.32,
            h: 0.52,
            fontFace: bodyFont,
            fontSize: 10.5,
            color: 'FFFFFF',
            align: 'center',
            valign: 'top',
            wrap: true,
            fit: 'shrink',
          });
        }
        });
      }
      });

      if (slide.callout) {
        withPptxOffset(s, offsets, 'callout', () => {
        s.addShape('roundRect', {
          x: marginX,
          y: 5.98,
          w: contentW,
          h: 0.68,
          rectRadius: 0.1,
          fill: { color: calloutBg },
          line: { color: calloutBorder, width: 1 },
        });
        s.addText(latexToReadable(slide.callout), {
          x: marginX + 0.22,
          y: 6.06,
          w: contentW - 0.44,
          h: 0.52,
          fontFace: bodyFont,
          fontSize: 12,
          color: calloutText,
          valign: 'middle',
          fit: 'shrink',
        });
        });
      }
    } else if (slide.layout === 'image-text') {
      withPptxOffset(s, offsets, 'header', () =>
        addStdHeader(s, theme, slide.kicker || '', slide.title, slide.showAccentRule, offsets),
      );
      const imgW = 5.6;
      const imgH = 4.05;
      withPptxOffset(s, offsets, 'image', () => {
      if (slide.imageDataUrl) {
        try {
          s.addImage({
            data: slide.imageDataUrl,
            x: marginX,
            y: 1.85,
            w: imgW,
            h: imgH,
            sizing: { type: 'cover', w: imgW, h: imgH },
          });
        } catch {
          // Fallback to placeholder shape
        }
      } else {
        s.addShape('roundRect', {
          x: marginX,
          y: 1.85,
          w: imgW,
          h: imgH,
          rectRadius: 0.14,
          fill: { color: surfaceSoft },
          line: { color: border, width: 0.75 },
        });
        s.addText(slide.imageLabel || 'Visual placeholder', {
          x: marginX,
          y: 3.55,
          w: imgW,
          h: 0.6,
          fontFace: bodyFont,
          fontSize: 14,
          color: muted,
          align: 'center',
        });
      }
      });
      if (slide.imageCaption) {
        withPptxOffset(s, offsets, 'image-caption', () => {
        s.addText(slide.imageCaption!, {
          x: marginX,
          y: 6.02,
          w: imgW,
          h: 0.35,
          fontFace: bodyFont,
          fontSize: 10.5,
          color: muted,
        });
        });
      }

      const tx = marginX + imgW + 0.55;
      const tw = contentW - imgW - 0.55;
      let curY = 2.15;
      withPptxOffset(s, offsets, 'right', () => {
      if (slide.rightHeading) {
        withPptxOffset(s, offsets, 'right-heading', () => {
        s.addText(slide.rightHeading!, {
          x: tx,
          y: curY,
          w: tw,
          h: 0.55,
          fontFace: displayFont,
          fontSize: 22,
          bold: true,
          color: text,
        });
        });
        curY += 0.65;
      }
      if (slide.rightBody) {
        withPptxOffset(s, offsets, 'right-body', () => {
        s.addText(slide.rightBody!, {
          x: tx,
          y: curY,
          w: tw,
          h: 1.5,
          fontFace: bodyFont,
          fontSize: 15,
          color: muted,
          wrap: true,
          fit: 'shrink',
        });
        });
        curY += 1.6;
      }
      if (slide.bullets && slide.bullets.length > 0) {
        const bullets = slide.bullets.slice(0, fitMode ? 12 : 4);
        const hasBulletOffset = bullets.some((_, bi) => Boolean(offsets?.[`bullet-${bi}`]));
        withPptxOffset(s, offsets, 'bullets', () => {
        if (hasBulletOffset) {
          const bH = Math.max(0.32, (6.2 - curY) / bullets.length);
          bullets.forEach((b, bi) => {
            withPptxOffset(s, offsets, `bullet-${bi}`, () => {
              s.addText(
                [{ text: b, options: { bullet: true, color: text, fontSize: fitMode ? 12.5 : 14.5 } }],
                { x: tx, y: curY + bi * bH, w: tw, h: bH, fontFace: bodyFont, wrap: true, fit: 'shrink' },
              );
            });
          });
        } else {
          s.addText(
            bullets.map((b) => ({
              text: `${b}\n`,
              options: { bullet: true, color: text, fontSize: fitMode ? 12.5 : 14.5, breakLine: true },
            })),
            {
              x: tx,
              y: curY,
              w: tw,
              h: 6.2 - curY,
              fontFace: bodyFont,
              lineSpacingMultiple: 1.35,
              wrap: true,
              fit: 'shrink',
            },
          );
        }
        });
      }
      });
    } else if (slide.layout === 'quote') {
      withPptxOffset(s, offsets, 'quote', () => {
      s.addText('“', {
        x: 1.2,
        y: 1.35,
        w: 10.93,
        h: 0.9,
        fontFace: 'Georgia',
        fontSize: 72,
        bold: true,
        color: brandPrimary,
        align: 'center',
      });
      withPptxOffset(s, offsets, 'quote-text', () => {
      s.addText(slide.quoteText || slide.title, {
        x: 1.4,
        y: 2.35,
        w: 10.53,
        h: 2.2,
        fontFace: displayFont,
        fontSize: 28,
        bold: true,
        color: text,
        align: 'center',
        valign: 'middle',
        wrap: true,
        fit: 'shrink',
      });
      });
      withPptxOffset(s, offsets, 'accent', () => {
      s.addShape('rect', {
        x: 6.2,
        y: 4.78,
        w: 0.93,
        h: 0.05,
        fill: { color: brandPrimary },
        line: { type: 'none' },
      });
      });
      if (slide.quoteAttribution) {
        withPptxOffset(s, offsets, 'quote-author', () => {
        s.addText(slide.quoteAttribution!, {
          x: 1.4,
          y: 5.05,
          w: 10.53,
          h: 0.45,
          fontFace: bodyFont,
          fontSize: 14,
          color: muted,
          align: 'center',
        });
        });
      }
      });
    } else if (slide.layout === 'comparison') {
      withPptxOffset(s, offsets, 'header', () =>
        addStdHeader(s, theme, slide.kicker || '', slide.title, slide.showAccentRule, offsets),
      );
      const gap = 0.45;
      const colW = (contentW - gap) / 2;
      [
        { side: slide.comparisonLeft, color: brandPrimary },
        { side: slide.comparisonRight, color: brandSecondary },
      ].forEach(({ side, color }, sIdx) => {
        const prefix = sIdx === 0 ? 'left' : 'right';
        withPptxOffset(s, offsets, prefix, () => {
        const cx = marginX + sIdx * (colW + gap);
        s.addShape('roundRect', {
          x: cx,
          y: 2.0,
          w: colW,
          h: 4.15,
          rectRadius: 0.14,
          fill: { color: surface },
          line: { color: border, width: 0.75 },
        });
        s.addShape('rect', {
          x: cx,
          y: 2.0,
          w: colW,
          h: 0.09,
          fill: { color },
          line: { type: 'none' },
        });
        withPptxOffset(s, offsets, `${prefix}-title`, () => {
        s.addText(side?.title || `Column ${sIdx === 0 ? 'A' : 'B'}`, {
          x: cx + 0.35,
          y: 2.32,
          w: colW - 0.7,
          h: 0.5,
          fontFace: displayFont,
          fontSize: 20,
          bold: true,
          color,
        });
        });
        const items = (side?.items || []).slice(0, fitMode ? 12 : 5);
        const hasItemOffset = items.some((_, ii) => Boolean(offsets?.[`${prefix}-item-${ii}`]));
        if (hasItemOffset) {
          const itemH = Math.max(0.32, 2.9 / Math.max(1, items.length));
          items.forEach((item, ii) => {
            withPptxOffset(s, offsets, `${prefix}-item-${ii}`, () => {
              s.addText(
                [{ text: item, options: { bullet: true, color: text, fontSize: fitMode ? 13 : 15 } }],
                { x: cx + 0.35, y: 2.95 + ii * itemH, w: colW - 0.7, h: itemH, fontFace: bodyFont, wrap: true, fit: 'shrink' },
              );
            });
          });
        } else {
          s.addText(
            items.map((item) => ({
              text: `${item}\n`,
              options: { bullet: true, color: text, fontSize: fitMode ? 13 : 15, breakLine: true },
            })),
            {
              x: cx + 0.35,
              y: 2.95,
              w: colW - 0.7,
              h: 2.9,
              fontFace: bodyFont,
              lineSpacingMultiple: 1.4,
              wrap: true,
              fit: 'shrink',
            },
          );
        }
        });
      });
    } else if (slide.layout === 'visual') {
      withPptxOffset(s, offsets, 'header', () =>
        addStdHeader(s, theme, slide.kicker || '', slide.title, slide.showAccentRule, offsets),
      );
      withPptxOffset(s, offsets, 'image', () => {
      if (slide.imageDataUrl) {
        try {
          s.addImage({
            data: slide.imageDataUrl,
            x: marginX,
            y: 1.85,
            w: contentW,
            h: 4.3,
            sizing: { type: 'contain', w: contentW, h: 4.3 },
          });
        } catch {
          // Ignore invalid image
        }
      } else {
        s.addShape('roundRect', {
          x: marginX,
          y: 1.85,
          w: contentW,
          h: 4.3,
          rectRadius: 0.14,
          fill: { color: surfaceSoft },
          line: { color: border, width: 0.75 },
        });
        s.addText(slide.imageLabel || 'Upload diagram or map', {
          x: marginX,
          y: 3.7,
          w: contentW,
          h: 0.6,
          fontFace: bodyFont,
          fontSize: 16,
          color: muted,
          align: 'center',
        });
      }
      if (slide.imageCaption) {
        s.addText(slide.imageCaption, {
          x: marginX,
          y: 6.26,
          w: contentW,
          h: 0.35,
          fontFace: bodyFont,
          fontSize: 11.5,
          color: muted,
          align: 'center',
        });
      }
      });
    } else if (slide.layout === 'mcq') {
      const kickerText = [`Q${slide.questionNumber ?? idx}`, slide.examTag, slide.difficulty]
        .filter(Boolean)
        .join('  ·  ');
      withPptxOffset(s, offsets, 'header', () =>
        addStdHeader(s, theme, kickerText, slide.title, false, offsets),
      );

      const resolvedMcq = getResolvedMcq(slide);
      const stem = latexToReadable(resolvedMcq.questionText);
      const hasAnswerStrip = showAnswers && Boolean(slide.correctAnswer || slide.explanation);
      const stemBoxH = hasAnswerStrip ? 1.8 : 2.02;
      const optStartY = 1.54 + stemBoxH + 0.18;
      const optH = hasAnswerStrip ? 1.0 : 1.16;
      const optGapY = 0.18;

      withPptxOffset(s, offsets, 'question', () => {

      s.addShape('roundRect', {
        x: marginX,
        y: 1.54,
        w: contentW,
        h: stemBoxH,
        rectRadius: 0.12,
        fill: { color: surface },
        line: { color: border, width: 0.75 },
      });
      s.addText(stem, {
        x: marginX + 0.28,
        y: 1.66,
        w: contentW - 0.56,
        h: stemBoxH - 0.24,
        fontFace: bodyFont,
        fontSize: pptxFontSizeForLength(stem.length, 18, 11.5, [
          [95, 16],
          [160, 14],
          [240, 12.5],
          [320, 11.5],
        ]),
        color: text,
        valign: 'middle',
        wrap: true,
        fit: 'shrink',
      });
      });

      const optW = (contentW - 0.32) / 2;
      const coords = [
        { x: marginX, y: optStartY },
        { x: marginX + optW + 0.32, y: optStartY },
        { x: marginX, y: optStartY + optH + optGapY },
        { x: marginX + optW + 0.32, y: optStartY + optH + optGapY },
      ];
      withPptxOffset(s, offsets, 'options', () => {
      resolvedMcq.options.forEach((opt, oIdx) => {
        withPptxOffset(s, offsets, `option-${opt.label}`, () => {
        const pos = coords[oIdx];
        const isCorrect = showAnswers && slide.correctAnswer === opt.label;
        const optText = latexToReadable(opt.text);
        const optFontSize = pptxFontSizeForLength(optText.length, 15, 10.5, [
          [35, 13.5],
          [65, 12],
          [105, 10.5],
        ]);
        s.addShape('roundRect', {
          x: pos.x,
          y: pos.y,
          w: optW,
          h: optH,
          rectRadius: 0.12,
          fill: { color: surface },
          line: { color: isCorrect ? primary : border, width: isCorrect ? 2 : 0.75 },
        });
        s.addText(
          [
            {
              text: `${opt.label}.  `,
              options: {
                bold: true,
                color: isCorrect ? primary : accent,
                fontSize: optFontSize + 0.5,
              },
            },
            {
              text: optText,
              options: { bold: isCorrect, color: text, fontSize: optFontSize },
            },
          ],
          {
            x: pos.x + 0.24,
            y: pos.y + 0.1,
            w: optW - 0.48,
            h: optH - 0.2,
            fontFace: bodyFont,
            valign: 'middle',
            wrap: true,
            fit: 'shrink',
          },
        );
        });
      });
      });

      if (hasAnswerStrip) {
        const note = slide.correctAnswer
          ? `Answer: ${slide.correctAnswer}   —   ${latexToReadable(slide.explanation || '')}`
          : latexToReadable(slide.explanation || '');
        withPptxOffset(s, offsets, 'explanation', () => {
        s.addShape('roundRect', {
          x: marginX,
          y: 5.9,
          w: contentW,
          h: 0.84,
          rectRadius: 0.12,
          fill: { color: calloutBg },
          line: { color: calloutBorder, width: 1 },
        });
        s.addText(note, {
          x: marginX + 0.24,
          y: 5.98,
          w: contentW - 0.48,
          h: 0.68,
          fontFace: bodyFont,
          fontSize: pptxFontSizeForLength(note.length, 12.5, 9.5, [
            [120, 11],
            [220, 9.5],
          ]),
          color: calloutBodyColor,
          valign: 'middle',
          wrap: true,
          fit: 'shrink',
        });
        });
      }
    } else if (slide.layout === 'mcq-bilingual') {
      const kickerText = [`Q${slide.questionNumber ?? idx}`, 'HI | EN', slide.examTag, slide.difficulty]
        .filter(Boolean)
        .join('  ·  ');
      withPptxOffset(s, offsets, 'header', () =>
        addStdHeader(s, theme, kickerText, slide.title || '', false, offsets),
      );

      const colGap = 0.56;
      const colW = (contentW - colGap) / 2;
      const leftX = marginX;
      const rightX = marginX + colW + colGap;
      const midX = marginX + colW + colGap / 2;

      // Center vertical divider
      s.addShape('line', {
        x: midX,
        y: 1.5,
        w: 0,
        h: 3.66,
        line: { color: border, width: 1 },
      });

      const renderLangColumn = (
        langPrefix: 'hi' | 'en',
        x: number,
        langLabel: string,
        labelColor: string,
        stemRaw: string,
        optsRaw: Array<{ label: 'A' | 'B' | 'C' | 'D'; text: string }>,
      ) => {
        s.addText(langLabel, {
          x,
          y: 1.44,
          w: colW,
          h: 0.24,
          fontFace: bodyFont,
          fontSize: 9.5,
          bold: true,
          color: labelColor,
        });

        const stem = latexToReadable(stemRaw);
        withPptxOffset(s, offsets, `question-${langPrefix}`, () => {
        s.addText(stem, {
          x,
          y: 1.7,
          w: colW,
          h: 1.06,
          fontFace: bodyFont,
          fontSize: pptxFontSizeForLength(stem.length, 13.5, 9.5, [
            [95, 12],
            [165, 10.5],
            [240, 9.5],
          ]),
          bold: true,
          color: text,
          valign: 'top',
          wrap: true,
          fit: 'shrink',
        });
        });

        const optStartY = 2.86;
        const optH = 0.5;
        const optGap = 0.09;
        (['A', 'B', 'C', 'D'] as const).forEach((lbl, oIdx) => {
          withPptxOffset(s, offsets, `option-${langPrefix}-${lbl}`, () => {
          const found = optsRaw.find((o) => o.label === lbl);
          const isCorrect = showAnswers && slide.correctAnswer === lbl;
          const y = optStartY + oIdx * (optH + optGap);
          const optText = latexToReadable(found?.text || '');
          const optFontSize = pptxFontSizeForLength(optText.length, 11.5, 8.8, [
            [40, 10.5],
            [72, 9.5],
            [110, 8.8],
          ]);
          s.addShape('roundRect', {
            x,
            y,
            w: colW,
            h: optH,
            rectRadius: 0.08,
            fill: { color: surface },
            line: { color: isCorrect ? primary : border, width: isCorrect ? 1.8 : 0.7 },
          });
          s.addText(
            [
              {
                text: `${lbl}.  `,
                options: {
                  bold: true,
                  color: isCorrect ? primary : accent,
                  fontSize: optFontSize + 0.5,
                },
              },
              {
                text: optText,
                options: { bold: isCorrect, color: text, fontSize: optFontSize },
              },
            ],
            {
              x: x + 0.14,
              y: y + 0.04,
              w: colW - 0.28,
              h: optH - 0.08,
              fontFace: bodyFont,
              valign: 'middle',
              wrap: true,
              fit: 'shrink',
            },
          );
          });
        });
      };

      const resolvedEnBi = getResolvedMcq(slide);
      const resolvedHiBi = getResolvedMcqHi(slide);
      const enOpts = resolvedEnBi.options;
      const hiOpts = resolvedHiBi.optionsHi.length > 0 ? resolvedHiBi.optionsHi : enOpts;
      withPptxOffset(s, offsets, 'left', () =>
        renderLangColumn(
          'hi',
          leftX,
          'हिन्दी',
          primary,
          resolvedHiBi.questionTextHi || resolvedEnBi.questionText || slide.subtitle || '',
          hiOpts,
        ),
      );
      withPptxOffset(s, offsets, 'right', () =>
        renderLangColumn(
          'en',
          rightX,
          'English',
          accent,
          resolvedEnBi.questionText || resolvedHiBi.questionTextHi || slide.subtitle || '',
          enOpts.length > 0 ? enOpts : hiOpts,
        ),
      );

      // Bottom Explanation / Live Board Work Space
      const hasAnswerStrip =
        showAnswers && Boolean(slide.correctAnswer || slide.explanation || slide.explanationHi);
      withPptxOffset(s, offsets, 'explanation', () => {
      s.addShape('roundRect', {
        x: marginX,
        y: 5.32,
        w: contentW,
        h: 1.42,
        rectRadius: 0.1,
        fill: { color: hasAnswerStrip ? calloutBg : surface },
        line: {
          color: hasAnswerStrip ? calloutBorder : border,
          width: 1,
          dashType: 'dash',
        },
      });
      if (hasAnswerStrip) {
        const expJoined = [slide.explanationHi, slide.explanation]
          .filter(Boolean)
          .map((t) => latexToReadable(t || ''))
          .join('   |   ');
        const ansLine = slide.correctAnswer
          ? `Answer: ${slide.correctAnswer}${expJoined ? `   —   ${expJoined}` : ''}`
          : expJoined;
        s.addText(ansLine, {
          x: marginX + 0.22,
          y: 5.4,
          w: contentW - 0.44,
          h: 0.56,
          fontFace: bodyFont,
          fontSize: pptxFontSizeForLength(ansLine.length, 11, 8.5, [
            [140, 9.5],
            [240, 8.5],
          ]),
          color: calloutBodyColor,
          valign: 'top',
          wrap: true,
          fit: 'shrink',
        });
      } else {
        s.addText('हल / Explanation Space', {
          x: marginX + 0.22,
          y: 5.4,
          w: 4.2,
          h: 0.26,
          fontFace: bodyFont,
          fontSize: 9.5,
          bold: true,
          color: muted,
        });
      }
      // Subtle dotted writing guide lines
      [6.16, 6.48].forEach((ly) => {
        s.addShape('line', {
          x: marginX + 0.22,
          y: ly,
          w: contentW - 0.44,
          h: 0,
          line: { color: hasAnswerStrip ? calloutBorder : border, width: 0.6, dashType: 'sysDot' },
        });
      });
      });
    } else if (slide.layout === 'mcq-bilingual-stacked') {
      const resolvedEn = getResolvedMcq(slide);
      const kickerParts = [
        `Q${slide.questionNumber ?? idx}.`,
        slide.examTag ? `[${slide.examTag}]` : '',
        slide.difficulty || '',
      ].filter(Boolean);
      const resolvedHi = getResolvedMcqHi(slide);
      const hiStem = latexToReadable(resolvedHi.questionTextHi);
      const enStem = latexToReadable(resolvedEn.questionText);
      const showBothStems =
        Boolean(hiStem) &&
        Boolean(enStem) &&
        normalizeCompareText(hiStem) !== normalizeCompareText(enStem);

      let curY = 0.72;
      const primaryStem = hiStem || enStem;
      const combinedLen = primaryStem.length + (showBothStems ? enStem.length : 0);
      const primaryH = showBothStems
        ? combinedLen > 320
          ? 1.05
          : combinedLen > 180
            ? 0.82
            : 0.6
        : 0.95;

      withPptxOffset(s, offsets, 'question', () => {
      withPptxOffset(s, offsets, 'kicker', () => {
      s.addText(kickerParts.join('  '), {
        x: marginX,
        y: 0.4,
        w: contentW - 0.8,
        h: 0.26,
        fontFace: bodyFont,
        fontSize: Math.round(10.5 * activePptxFontScale * 2) / 2,
        bold: true,
        color: primary,
      });
      });
      withPptxOffset(s, offsets, 'question-hi', () => {
      s.addText(primaryStem, {
        x: marginX,
        y: curY,
        w: contentW,
        h: primaryH,
        fontFace: bodyFont,
        fontSize: pptxFontSizeForLength(primaryStem.length, 15.5, 9.5, [
          [90, 13.5],
          [170, 11.5],
          [260, 10],
        ]),
        bold: true,
        color: text,
        valign: 'top',
        wrap: true,
        fit: 'shrink',
      });
      });
      curY += primaryH + 0.05;

      if (showBothStems) {
        const enH = combinedLen > 320 ? 0.95 : combinedLen > 180 ? 0.76 : 0.56;
        withPptxOffset(s, offsets, 'question-en', () => {
        s.addText(enStem, {
          x: marginX,
          y: curY,
          w: contentW,
          h: enH,
          fontFace: bodyFont,
          fontSize: pptxFontSizeForLength(enStem.length, 13.5, 9, [
            [90, 12],
            [170, 10.5],
            [260, 9.2],
          ]),
          bold: true,
          color: text,
          valign: 'top',
          wrap: true,
          fit: 'shrink',
        });
        });
        curY += enH + 0.06;
      }
      });

      const labels = ['A', 'B', 'C', 'D'] as const;
      const optH = combinedLen > 280 ? 0.36 : 0.42;
      const optGap = 0.05;
      withPptxOffset(s, offsets, 'options', () => {
      labels.forEach((lbl) => {
        const hiOpt = latexToReadable(resolvedHi.optionsHi.find((o) => o.label === lbl)?.text || '');
        const enOpt = latexToReadable(resolvedEn.options.find((o) => o.label === lbl)?.text || '');
        const optText = joinInlineBilingualOption(hiOpt, enOpt);
        if (!optText) return;
        const isCorrect = showAnswers && slide.correctAnswer === lbl;

        withPptxOffset(s, offsets, `option-${lbl}`, () => {
        if (isCorrect) {
          s.addShape('roundRect', {
            x: marginX,
            y: curY,
            w: contentW,
            h: optH,
            rectRadius: 0.06,
            fill: { color: calloutBg },
            line: { color: primary, width: 1.5 },
          });
        }
        const optSize = pptxFontSizeForLength(optText.length, 13, 9.5, [
          [75, 11.5],
          [125, 10.2],
        ]);
        s.addText(
          [
            {
              text: `(${lbl})  `,
              options: {
                bold: true,
                color: isCorrect ? primary : text,
                fontSize: optSize,
              },
            },
            {
              text: optText,
              options: {
                bold: isCorrect,
                color: isCorrect && theme.calloutIsDark ? calloutText : text,
                fontSize: optSize,
              },
            },
          ],
          {
            x: marginX + 0.14,
            y: curY + 0.02,
            w: contentW - 0.28,
            h: optH - 0.04,
            fontFace: bodyFont,
            valign: 'middle',
            wrap: true,
            fit: 'shrink',
          },
        );
        });
        curY += optH + optGap;
      });
      });

      // Large open solving box matching board layout
      const boxTop = Math.max(curY + 0.16, 3.82);
      const boxH = Math.max(1.5, 6.72 - boxTop);
      const hasAnswerStrip =
        showAnswers && Boolean(slide.correctAnswer || slide.explanation || slide.explanationHi);
      withPptxOffset(s, offsets, 'explanation', () => {
      s.addShape('rect', {
        x: marginX,
        y: boxTop,
        w: contentW,
        h: boxH,
        fill: { type: 'none' },
        line: {
          color: hasAnswerStrip ? primary : border,
          width: 0.9,
        },
      });
      if (hasAnswerStrip) {
        const expJoined = [slide.explanationHi, slide.explanation]
          .filter(Boolean)
          .map((t) => latexToReadable(t || ''))
          .join('   |   ');
        const ansLine = slide.correctAnswer
          ? `Answer: (${slide.correctAnswer})${expJoined ? `  —  ${expJoined}` : ''}`
          : expJoined;
        s.addText(ansLine, {
          x: marginX + 0.2,
          y: boxTop + 0.12,
          w: contentW - 0.4,
          h: 0.54,
          fontFace: bodyFont,
          fontSize: pptxFontSizeForLength(ansLine.length, 11, 8.5, [
            [130, 9.8],
            [230, 8.8],
          ]),
          color: calloutBodyColor,
          valign: 'top',
          wrap: true,
          fit: 'shrink',
        });
        s.addShape('line', {
          x: marginX + 0.2,
          y: boxTop + 0.72,
          w: contentW - 0.4,
          h: 0,
          line: { color: border, width: 0.6, dashType: 'dash' },
        });
      } else {
        s.addText('हल / Solving Space', {
          x: marginX + 0.2,
          y: boxTop + 0.12,
          w: 3.5,
          h: 0.26,
          fontFace: bodyFont,
          fontSize: 9.5,
          bold: true,
          color: muted,
        });
      }
      });
    } else if (slide.layout === 'formula') {
      withPptxOffset(s, offsets, 'header', () =>
        addStdHeader(s, theme, slide.kicker || 'Key Formula', slide.title, slide.showAccentRule, offsets),
      );
      const formulaStr = latexToReadable(slide.formula || '');
      const fBg = theme.calloutIsDark ? calloutBg : surface;
      const fBorder = theme.calloutIsDark ? calloutBorder : primary;
      const fText = theme.calloutIsDark ? calloutText : primary;
      const fCap = theme.calloutIsDark
        ? cleanHex(palette.bookendMuted || theme.calloutText)
        : muted;
      withPptxOffset(s, offsets, 'formula', () => {
      s.addShape('roundRect', {
        x: marginX,
        y: 1.65,
        w: contentW,
        h: 1.65,
        rectRadius: 0.14,
        fill: { color: fBg },
        line: { color: fBorder, width: 1.5 },
      });
      s.addText(formulaStr, {
        x: marginX + 0.3,
        y: 1.82,
        w: contentW - 0.6,
        h: 0.94,
        fontFace: mathFont,
        fontSize: pptxFontSizeForLength(formulaStr.length, 24, 15, [
          [40, 20],
          [70, 17],
        ]),
        bold: true,
        color: fText,
        align: 'center',
        valign: 'middle',
        wrap: true,
        fit: 'shrink',
      });
      if (slide.formulaCaption) {
        s.addText(slide.formulaCaption, {
          x: marginX + 0.3,
          y: 2.8,
          w: contentW - 0.6,
          h: 0.38,
          fontFace: bodyFont,
          fontSize: 11.5,
          color: fCap,
          align: 'center',
          fit: 'shrink',
        });
      }
      });
      if (slide.bullets && slide.bullets.length > 0) {
        const fBullets = slide.bullets.slice(0, fitMode ? 12 : 6);
        const hasBulletOffset = fBullets.some((_, bi) => Boolean(offsets?.[`bullet-${bi}`]));
        withPptxOffset(s, offsets, 'bullets', () => {
        if (hasBulletOffset) {
          const bH = Math.max(0.32, 2.95 / fBullets.length);
          fBullets.forEach((b, bi) => {
            withPptxOffset(s, offsets, `bullet-${bi}`, () => {
              s.addText(
                [{ text: latexToReadable(b), options: { bullet: true, color: text, fontSize: fitMode ? 13 : 15.5 } }],
                { x: marginX + 0.12, y: 3.6 + bi * bH, w: contentW - 0.24, h: bH, fontFace: bodyFont, wrap: true, fit: 'shrink' },
              );
            });
          });
        } else {
          s.addText(
            fBullets.map((b) => ({
              text: `${latexToReadable(b)}\n`,
              options: { bullet: true, color: text, fontSize: fitMode ? 13 : 15.5, breakLine: true },
            })),
            {
              x: marginX + 0.12,
              y: 3.6,
              w: contentW - 0.24,
              h: 2.95,
              fontFace: bodyFont,
              lineSpacingMultiple: 1.32,
              wrap: true,
              fit: 'shrink',
            },
          );
        }
        });
      }
    } else if (slide.layout === 'worked-example') {
      withPptxOffset(s, offsets, 'header', () =>
        addStdHeader(s, theme, slide.kicker || 'Worked Example', slide.title, slide.showAccentRule, offsets),
      );
      let yPos = 1.58;
      if (slide.subtitle) {
        withPptxOffset(s, offsets, 'subtitle', () => {
        s.addText(slide.subtitle!, {
          x: marginX,
          y: yPos,
          w: contentW,
          h: 0.5,
          fontFace: bodyFont,
          fontSize: 14,
          color: muted,
          wrap: true,
          fit: 'shrink',
        });
        });
        yPos += 0.62;
      }
      const steps = (slide.steps || []).slice(0, fitMode ? 8 : 4);
      const availH = (slide.callout ? 5.82 : 6.62) - yPos;
      const gap = 0.14;
      const stepH =
        steps.length > 0
          ? Math.min(1.16, (availH - gap * (steps.length - 1)) / steps.length)
          : 1.0;

      withPptxOffset(s, offsets, 'steps', () => {

      steps.forEach((st, stIdx) => {
        withPptxOffset(s, offsets, `step-${stIdx}`, () => {
        const stepBody = `${latexToReadable(st.content)}${st.formula ? `    |    ${latexToReadable(st.formula)}` : ''}`;
        s.addShape('roundRect', {
          x: marginX,
          y: yPos,
          w: contentW,
          h: stepH,
          rectRadius: 0.12,
          fill: { color: surface },
          line: { color: border, width: 0.75 },
        });
        s.addText(
          [
            {
              text: `Step ${stIdx + 1} · ${st.stepTitle}\n`,
              options: { bold: true, color: primary, fontSize: 12.5 },
            },
            {
              text: stepBody,
              options: { color: text, fontSize: 13.5 },
            },
          ],
          {
            x: marginX + 0.25,
            y: yPos + 0.08,
            w: contentW - 0.5,
            h: stepH - 0.16,
            fontFace: bodyFont,
            valign: 'middle',
            wrap: true,
            fit: 'shrink',
          },
        );
        });
        yPos += stepH + gap;
      });
      });
      if (slide.callout) {
        withPptxOffset(s, offsets, 'callout', () => {
        s.addShape('roundRect', {
          x: marginX,
          y: 5.96,
          w: contentW,
          h: 0.74,
          rectRadius: 0.12,
          fill: { color: calloutBg },
          line: { color: calloutBorder, width: 1 },
        });
        s.addText(latexToReadable(slide.callout), {
          x: marginX + 0.24,
          y: 6.04,
          w: contentW - 0.48,
          h: 0.58,
          fontFace: bodyFont,
          fontSize: 12.5,
          bold: true,
          color: calloutText,
          valign: 'middle',
          wrap: true,
          fit: 'shrink',
        });
        });
      }
    } else {
      // Concept / Standard Information / Summary
      withPptxOffset(s, offsets, 'header', () =>
        addStdHeader(
          s,
          theme,
          slide.kicker || (slide.layout === 'summary' ? 'Session Recap' : deck.subject),
          slide.title,
          slide.showAccentRule,
          offsets,
        ),
      );
      let yPos = slide.showAccentRule ? 1.65 : 1.54;
      if (slide.subtitle) {
        withPptxOffset(s, offsets, 'subtitle', () => {
        s.addText(slide.subtitle!, {
          x: marginX,
          y: yPos,
          w: contentW,
          h: 0.5,
          fontFace: bodyFont,
          fontSize: 14.5,
          color: muted,
          wrap: true,
          fit: 'shrink',
        });
        });
        yPos += 0.62;
      }
      if (slide.bullets && slide.bullets.length > 0) {
        const bullets = slide.bullets.slice(0, fitMode ? 16 : 8);
        const totalChars = bullets.reduce((acc, b) => acc + b.length, 0);
        const bulletFont = pptxFontSizeForLength(totalChars, fitMode ? 14 : 17, 10.5, [
          [220, 15.5],
          [380, 13.5],
          [560, 11.5],
        ]);
        const hasBulletOffset = bullets.some((_, bi) => Boolean(offsets?.[`bullet-${bi}`]));
        withPptxOffset(s, offsets, 'bullets', () => {
        if (hasBulletOffset) {
          const bH = Math.max(0.3, ((slide.callout ? 5.65 : 6.55) - yPos) / bullets.length);
          bullets.forEach((b, bi) => {
            withPptxOffset(s, offsets, `bullet-${bi}`, () => {
              s.addText(
                [{ text: latexToReadable(b), options: { bullet: true, color: text, fontSize: bulletFont } }],
                { x: marginX + 0.1, y: yPos + bi * bH, w: contentW - 0.2, h: bH, fontFace: bodyFont, wrap: true, fit: 'shrink' },
              );
            });
          });
        } else {
          s.addText(
            bullets.map((b) => ({
              text: `${latexToReadable(b)}\n`,
              options: {
                bullet: true,
                color: text,
                fontSize: bulletFont,
                breakLine: true,
              },
            })),
            {
              x: marginX + 0.1,
              y: yPos,
              w: contentW - 0.2,
              h: (slide.callout ? 5.65 : 6.55) - yPos,
              fontFace: bodyFont,
              lineSpacingMultiple: fitMode ? 1.2 : 1.35,
              valign: 'top',
              wrap: true,
              fit: 'shrink',
            },
          );
        }
        });
      }
      if (slide.callout) {
        withPptxOffset(s, offsets, 'callout', () => {
        s.addShape('roundRect', {
          x: marginX,
          y: 5.88,
          w: contentW,
          h: 0.82,
          rectRadius: 0.12,
          fill: { color: calloutBg },
          line: { color: calloutBorder, width: 1 },
        });
        s.addText(latexToReadable(slide.callout), {
          x: marginX + 0.26,
          y: 5.96,
          w: contentW - 0.52,
          h: 0.66,
          fontFace: bodyFont,
          fontSize: 13.5,
          color: calloutText,
          valign: 'middle',
          wrap: true,
          fit: 'shrink',
        });
        });
      }
    }

    // Floating draggable / resizable image overlays (any slide layout)
    if (slide.imageOverlays && slide.imageOverlays.length > 0) {
      slide.imageOverlays.forEach((ov) => {
        const ox = (ov.x / 100) * 13.333;
        const oy = (ov.y / 100) * 7.5;
        const ow = Math.max(0.2, (ov.width / 100) * 13.333);
        const oh = Math.max(0.2, (ov.height / 100) * 7.5);
        try {
          s.addImage({
            data: ov.dataUrl,
            x: ox,
            y: oy,
            w: ow,
            h: oh,
            transparency: Math.round((1 - (ov.opacity ?? 1)) * 100),
            sizing: { type: ov.fit === 'cover' ? 'cover' : 'contain', w: ow, h: oh },
          });
          if (ov.border) {
            s.addShape('rect', {
              x: ox,
              y: oy,
              w: ow,
              h: oh,
              fill: { type: 'none' },
              line: { color: '334155', width: 1 },
            });
          }
          if (ov.caption) {
            s.addText(ov.caption, {
              x: ox,
              y: oy + oh - 0.26,
              w: ow,
              h: 0.24,
              fontFace: bodyFont,
              fontSize: 8.5,
              color: '1E293B',
              align: 'center',
              valign: 'middle',
              fill: { color: 'FFFFFF', transparency: 8 },
            });
          }
        } catch {
          // Skip invalid overlay image gracefully
        }
      });
    }

    if (!hideFooterOnBookend) {
      withPptxOffset(s, offsets, 'footer', () => {
      const pptxFooter = [footerText || instituteName, classLabel].filter(Boolean).join('  ·  ');
      if (pptxFooter) {
        s.addText(pptxFooter, {
          objectName: 'SlideFooter',
          x: marginX,
          y: 6.96,
          w: 9.8,
          h: 0.34,
          fontFace: bodyFont,
          fontSize: 10,
          color: muted,
          wrap: true,
          fit: 'shrink',
        });
      }
      s.addText(`${idx + 1} / ${total}`, {
        objectName: 'SlideNumber',
        x: 11.2,
        y: 6.96,
        w: 1.4,
        h: 0.34,
        fontFace: bodyFont,
        fontSize: 10,
        color: muted,
        align: 'right',
        wrap: true,
      });
      });
    }

    if (slide.speakerNotes) {
      s.addNotes(slide.speakerNotes);
    }
  });

  return pptx;
}

export async function exportPptxArrayBuffer(
  deck: GeneratedDeck,
  showAnswers = true,
): Promise<ArrayBuffer> {
  const pptx = await buildPptxInstance(deck, showAnswers);
  const out = await pptx.write({ outputType: 'arraybuffer' });
  if (out instanceof ArrayBuffer) return out;
  if (out instanceof Uint8Array) {
    return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength) as ArrayBuffer;
  }
  if (out instanceof Blob) return out.arrayBuffer();
  throw new Error('Unexpected PPTX binary output format');
}

export async function downloadPptx(deck: GeneratedDeck, showAnswers = true): Promise<void> {
  const pptx = await buildPptxInstance(deck, showAnswers);
  const suffix = showAnswers ? '' : '-questions';
  await pptx.writeFile({ fileName: `${slugify(deck.title)}${suffix}.pptx` });
}

// ---------- High-DPI Canvas Renderer (PDF + 4K 3840×2160 PNG) ----------

const PDF_W = 960;
const PDF_H = 540;
const DEFAULT_DISPLAY_FONT = `'Poppins', 'Noto Sans Devanagari', sans-serif`;
const DEFAULT_BODY_FONT = `'Poppins', 'Noto Sans Devanagari', sans-serif`;
const MONO_FAMILY = `'IBM Plex Mono', 'Poppins', 'Noto Sans Devanagari', monospace`;

function loadImageSafe(dataUrl?: string): Promise<HTMLImageElement | null> {
  if (!dataUrl) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    const timer = window.setTimeout(() => resolve(null), 4000);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = dataUrl;
  });
}

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawImageContain(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  boxW: number,
  boxH: number,
): void {
  if (!img.naturalWidth || !img.naturalHeight) return;
  const scale = Math.min(boxW / img.naturalWidth, boxH / img.naturalHeight);
  const w = img.naturalWidth * scale;
  const h = img.naturalHeight * scale;
  ctx.drawImage(img, x + (boxW - w) / 2, y + (boxH - h) / 2, w, h);
}

function drawImageCoverRounded(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.save();
  drawRoundRect(ctx, x, y, w, h, r);
  ctx.clip();
  const imgRatio = img.naturalWidth / img.naturalHeight;
  const boxRatio = w / h;
  let drawW = w;
  let drawH = h;
  let dx = x;
  let dy = y;
  if (imgRatio > boxRatio) {
    drawW = h * imgRatio;
    dx = x - (drawW - w) / 2;
  } else {
    drawH = w / imgRatio;
    dy = y - (drawH - h) / 2;
  }
  ctx.drawImage(img, dx, dy, drawW, drawH);
  ctx.restore();
}

function drawTribalMotifCanvas(
  ctx: CanvasRenderingContext2D,
  color: string,
  alpha: number,
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.1;
  ctx.translate(PDF_W - 180, PDF_H - 180);

  ctx.beginPath();
  ctx.moveTo(90, 180);
  ctx.lineTo(180, 90);
  ctx.lineTo(180, 180);
  ctx.closePath();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(118, 180);
  ctx.lineTo(180, 118);
  ctx.moveTo(62, 180);
  ctx.lineTo(180, 62);
  ctx.stroke();

  const drawDiamond = (cx: number, cy: number, s: number, dot: boolean) => {
    ctx.beginPath();
    ctx.moveTo(cx, cy - s);
    ctx.lineTo(cx + s, cy);
    ctx.lineTo(cx, cy + s);
    ctx.lineTo(cx - s, cy);
    ctx.closePath();
    ctx.stroke();
    if (dot) {
      ctx.beginPath();
      ctx.arc(cx, cy, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  };
  drawDiamond(150, 135, 14, true);
  drawDiamond(122, 163, 14, true);
  drawDiamond(162, 92, 11, false);
  ctx.restore();
}

function splitWordToFit(ctx: CanvasRenderingContext2D, word: string, maxWidth: number): string[] {
  const chunks: string[] = [];
  let current = '';
  for (const ch of Array.from(word)) {
    const test = current + ch;
    if (current && ctx.measureText(test).width > maxWidth) {
      chunks.push(current);
      current = ch;
    } else {
      current = test;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

function wrapLines(ctx: CanvasRenderingContext2D, rawText: string, maxWidth: number): string[] {
  const text = rawText.replace(/\r/g, '');
  if (!text.trim()) return [];
  const paragraphs = text.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      lines.push('');
      continue;
    }
    const words = trimmed.split(/\s+/);
    let currentLine = '';

    for (const word of words) {
      const candidate = currentLine ? `${currentLine} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        currentLine = candidate;
      } else {
        if (currentLine) {
          lines.push(currentLine);
          currentLine = '';
        }
        if (ctx.measureText(word).width > maxWidth) {
          const splitParts = splitWordToFit(ctx, word, maxWidth);
          for (let i = 0; i < splitParts.length - 1; i += 1) {
            lines.push(splitParts[i]);
          }
          currentLine = splitParts[splitParts.length - 1] || '';
        } else {
          currentLine = word;
        }
      }
    }
    if (currentLine) lines.push(currentLine);
  }

  return lines;
}

interface FittedBlock {
  fontSize: number;
  lineHeight: number;
  lines: string[];
  totalHeight: number;
}

function fitTextBlock(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxHeight: number,
  opts: {
    weight?: string;
    family?: string;
    italic?: boolean;
    maxFontSize: number;
    minFontSize: number;
    lineHeightRatio?: number;
    maxLines?: number;
  },
): FittedBlock {
  const weight = opts.weight ?? '400';
  const family = opts.family ?? DEFAULT_BODY_FONT;
  const stylePrefix = opts.italic ? 'italic ' : '';
  const ratio = opts.lineHeightRatio ?? 1.32;

  const scaledMax = opts.maxFontSize * activeCanvasFontScale;
  const scaledMin = Math.min(scaledMax, opts.minFontSize * Math.min(1.08, activeCanvasFontScale));
  let chosenSize = scaledMin;
  let chosenLines: string[] = [];

  for (let size = scaledMax; size >= scaledMin; size -= 0.75) {
    ctx.font = `${stylePrefix}${weight} ${size}px ${family}`;
    const wrapped = wrapLines(ctx, text, maxWidth);
    const lineHeight = size * ratio;
    const fitsHeight = wrapped.length * lineHeight <= maxHeight;
    const fitsLines = opts.maxLines ? wrapped.length <= opts.maxLines : true;
    chosenSize = size;
    chosenLines = wrapped;
    if (fitsHeight && fitsLines) break;
  }

  const lineHeight = chosenSize * ratio;
  const maxAllowedByHeight = Math.max(1, Math.floor(maxHeight / lineHeight));
  const cap = opts.maxLines ? Math.min(opts.maxLines, maxAllowedByHeight) : maxAllowedByHeight;

  if (chosenLines.length > cap) {
    ctx.font = `${stylePrefix}${weight} ${chosenSize}px ${family}`;
    const trimmed = chosenLines.slice(0, cap);
    let last = trimmed[cap - 1];
    while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) {
      last = last.slice(0, -1);
    }
    trimmed[cap - 1] = `${last.trimEnd()}…`;
    chosenLines = trimmed;
  }

  return {
    fontSize: chosenSize,
    lineHeight,
    lines: chosenLines,
    totalHeight: chosenLines.length * lineHeight,
  };
}

function drawFittedLines(
  ctx: CanvasRenderingContext2D,
  block: FittedBlock,
  x: number,
  y: number,
  color: string,
  opts: {
    weight?: string;
    family?: string;
    italic?: boolean;
    align?: CanvasTextAlign;
  } = {},
): void {
  const stylePrefix = opts.italic ? 'italic ' : '';
  ctx.font = `${stylePrefix}${opts.weight ?? '400'} ${block.fontSize}px ${opts.family ?? DEFAULT_BODY_FONT}`;
  ctx.fillStyle = color;
  ctx.textBaseline = 'top';
  ctx.textAlign = opts.align ?? 'left';

  block.lines.forEach((line, i) => {
    ctx.fillText(line, x, y + i * block.lineHeight);
  });
}

function drawCanvasHeader(
  ctx: CanvasRenderingContext2D,
  theme: ResolvedSlideTheme,
  kickerText: string,
  titleText: string,
  logoImg: HTMLImageElement | null,
  showRule = false,
  offsets?: Slide['elementOffsets'],
): number {
  const headerMaxW = logoImg ? 790 : 856;
  if (logoImg) {
    withCanvasOffset(ctx, offsets, 'logo', () => {
      drawImageContain(ctx, logoImg, 868, 28, 40, 40);
    });
  }
  const hasKicker = Boolean(kickerText && kickerText.trim());
  if (hasKicker) {
    withCanvasOffset(ctx, offsets, 'kicker', () => {
      const kickerBlock = fitTextBlock(ctx, kickerText, headerMaxW, 20, {
        weight: '600',
        family: theme.bodyFont,
        maxFontSize: 10.5,
        minFontSize: 8.5,
        maxLines: 1,
      });
      drawFittedLines(ctx, kickerBlock, 52, 30, theme.slideAccent, {
        weight: '600',
        family: theme.bodyFont,
      });
    });
  }

  const titleTopY = hasKicker ? 50 : 32;
  const titleBlock = fitTextBlock(ctx, titleText, headerMaxW, 50, {
    weight: '700',
    family: theme.displayFont,
    maxFontSize: 23,
    minFontSize: 14,
    lineHeightRatio: 1.18,
    maxLines: 2,
  });
  withCanvasOffset(ctx, offsets, 'title', () => {
    drawFittedLines(ctx, titleBlock, 52, titleTopY, theme.text, {
      weight: '700',
      family: theme.displayFont,
    });
  });

  let bottomY = titleTopY + titleBlock.totalHeight;
  if (showRule) {
    withCanvasOffset(ctx, offsets, 'accent', () => {
      ctx.fillStyle = theme.slideAccent;
      drawRoundRect(ctx, 52, bottomY + 6, 42, 3, 1.5);
      ctx.fill();
    });
    bottomY += 16;
  }
  return Math.max(hasKicker ? 106 : 90, bottomY + 14);
}

function withCanvasOffset(
  ctx: CanvasRenderingContext2D,
  offsets: Slide['elementOffsets'],
  regionId: string,
  fn: () => void,
): void {
  const off = offsets?.[regionId];
  if (!off || (off.dx === 0 && off.dy === 0)) {
    fn();
    return;
  }
  ctx.save();
  ctx.translate((off.dx / 100) * PDF_W, (off.dy / 100) * PDF_H);
  try {
    fn();
  } finally {
    ctx.restore();
  }
}

function renderSlideToCanvas(
  ctx: CanvasRenderingContext2D,
  slide: Slide,
  idx: number,
  total: number,
  deck: GeneratedDeck,
  logoImg: HTMLImageElement | null,
  slideImg: HTMLImageElement | null,
  showAnswers: boolean,
  scale: number,
  overlayImgs: Array<HTMLImageElement | null> = [],
): void {
  const { palette, instituteName, classLabel, footerText, instructorName } = deck.brandKit;
  const theme = resolveSlideTheme(palette, slide, idx);
  activeCanvasFontScale = slide.slideFontScale
    ? normalizeFontScale(slide.slideFontScale)
    : normalizeFontScale(deck.brandKit.fontScale);
  const fitMode = Boolean(slide.fitToSlide);
  const offsets = slide.elementOffsets;
  const displayFam = theme.displayFont || DEFAULT_DISPLAY_FONT;
  const bodyFam = theme.bodyFont || DEFAULT_BODY_FONT;
  const hideFooterOnBookend =
    theme.motifStyle === 'tribal-geometric' &&
    (slide.layout === 'title' || slide.layout === 'closing');

  ctx.save();
  ctx.setTransform(scale, 0, 0, scale, 0, 0);

  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, PDF_W, PDF_H);

  if (theme.showTopRule) {
    ctx.fillStyle = theme.slideAccent;
    ctx.fillRect(0, 0, PDF_W, 5);
  }

  if (theme.motifStyle === 'tribal-geometric') {
    drawTribalMotifCanvas(ctx, theme.isBookend ? theme.text : theme.slideAccent, theme.isBookend ? 0.1 : 0.065);
  }

  if (slide.layout === 'title') {
    withCanvasOffset(ctx, offsets, 'hero', () => {
    let textX = 56;
    if (logoImg) {
      withCanvasOffset(ctx, offsets, 'logo', () => {
        drawImageContain(ctx, logoImg, 56, 62, 60, 60);
      });
      textX = 132;
    }
    const instLine = slide.kicker || [instituteName, classLabel].filter(Boolean).join('  ·  ');
    if (instLine) {
      withCanvasOffset(ctx, offsets, 'kicker', () => {
        const instBlock = fitTextBlock(ctx, instLine, PDF_W - textX - 64, 28, {
          weight: '600',
          family: bodyFam,
          maxFontSize: 12,
          minFontSize: 9,
          maxLines: 1,
        });
        drawFittedLines(ctx, instBlock, textX, logoImg ? 82 : 148, theme.slideAccent, {
          weight: '600',
          family: bodyFam,
        });
      });
    }

    const titleBlock = fitTextBlock(ctx, slide.title, 780, 175, {
      weight: '700',
      family: displayFam,
      maxFontSize: 38,
      minFontSize: 22,
      lineHeightRatio: 1.18,
      maxLines: 3,
    });
    withCanvasOffset(ctx, offsets, 'title', () => {
      drawFittedLines(ctx, titleBlock, 56, 180, theme.text, {
        weight: '700',
        family: displayFam,
      });
    });

    if (slide.subtitle) {
      const subY = 180 + titleBlock.totalHeight + 18;
      withCanvasOffset(ctx, offsets, 'subtitle', () => {
        const subBlock = fitTextBlock(ctx, slide.subtitle!, 720, Math.max(48, 390 - subY), {
          weight: '400',
          family: bodyFam,
          maxFontSize: 16.5,
          minFontSize: 12,
          lineHeightRatio: 1.38,
          maxLines: 3,
        });
        drawFittedLines(ctx, subBlock, 56, subY, theme.textMuted, { family: bodyFam });
      });
    }

    withCanvasOffset(ctx, offsets, 'accent', () => {
      ctx.fillStyle = theme.slideAccent;
      drawRoundRect(ctx, 56, 408, 64, 4, 2);
      ctx.fill();
    });

    const metaLine = [deck.subject, instructorName].filter(Boolean).join('  ·  ');
    if (metaLine) {
      withCanvasOffset(ctx, offsets, 'meta', () => {
        const metaBlock = fitTextBlock(
          ctx,
          metaLine,
          780,
          28,
          { weight: '400', family: bodyFam, maxFontSize: 12, minFontSize: 9.5, maxLines: 1 },
        );
        drawFittedLines(ctx, metaBlock, 56, 428, theme.textMuted, { family: bodyFam });
      });
    }
    });
  } else if (slide.layout === 'section') {
    withCanvasOffset(ctx, offsets, 'hero', () => {
    if (theme.isBookend) {
      withCanvasOffset(ctx, offsets, 'accent', () => {
        ctx.fillStyle = theme.slideAccent;
        drawRoundRect(ctx, PDF_W / 2 - 28, 162, 56, 4, 2);
        ctx.fill();
      });
    }
    withCanvasOffset(ctx, offsets, 'kicker', () => {
      const kickerBlock = fitTextBlock(ctx, slide.kicker || 'Section', 760, 28, {
        weight: '600',
        family: bodyFam,
        maxFontSize: 13,
        minFontSize: 10,
        maxLines: 1,
      });
      drawFittedLines(ctx, kickerBlock, PDF_W / 2, 188, theme.slideAccent, {
        weight: '600',
        family: bodyFam,
        align: 'center',
      });
    });

    const titleBlock = fitTextBlock(ctx, slide.title, 780, 120, {
      weight: '700',
      family: displayFam,
      maxFontSize: 36,
      minFontSize: 22,
      lineHeightRatio: 1.2,
      maxLines: 3,
    });
    withCanvasOffset(ctx, offsets, 'title', () => {
      drawFittedLines(ctx, titleBlock, PDF_W / 2, 226, theme.text, {
        weight: '700',
        family: displayFam,
        align: 'center',
      });
    });

    if (slide.subtitle) {
      withCanvasOffset(ctx, offsets, 'subtitle', () => {
        const subBlock = fitTextBlock(ctx, slide.subtitle!, 680, 72, {
          weight: '400',
          family: bodyFam,
          maxFontSize: 15.5,
          minFontSize: 11.5,
          lineHeightRatio: 1.35,
          maxLines: 3,
        });
        drawFittedLines(ctx, subBlock, PDF_W / 2, 226 + titleBlock.totalHeight + 18, theme.textMuted, {
          family: bodyFam,
          align: 'center',
        });
      });
    }
    });
  } else if (slide.layout === 'closing') {
    withCanvasOffset(ctx, offsets, 'hero', () => {
    withCanvasOffset(ctx, offsets, 'accent', () => {
      ctx.fillStyle = theme.slideAccent;
      drawRoundRect(ctx, PDF_W / 2 - 28, 198, 56, 4, 2);
      ctx.fill();
    });
    const titleBlock = fitTextBlock(ctx, slide.title, 760, 110, {
      weight: '700',
      family: displayFam,
      maxFontSize: 40,
      minFontSize: 24,
      maxLines: 2,
    });
    withCanvasOffset(ctx, offsets, 'title', () => {
      drawFittedLines(ctx, titleBlock, PDF_W / 2, 228, theme.text, {
        weight: '700',
        family: displayFam,
        align: 'center',
      });
    });
    if (slide.subtitle) {
      withCanvasOffset(ctx, offsets, 'subtitle', () => {
        const subBlock = fitTextBlock(ctx, slide.subtitle!, 680, 64, {
          weight: '400',
          family: bodyFam,
          maxFontSize: 16,
          minFontSize: 12,
          maxLines: 2,
        });
        drawFittedLines(ctx, subBlock, PDF_W / 2, 228 + titleBlock.totalHeight + 18, theme.textMuted, {
          family: bodyFam,
          align: 'center',
        });
      });
    }
    });
  } else if (slide.layout === 'two-column') {
    let contentTopY = 98;
    withCanvasOffset(ctx, offsets, 'header', () => {
      contentTopY = drawCanvasHeader(ctx, theme, slide.kicker || '', slide.title, logoImg, slide.showAccentRule, offsets);
    });
    const panelH = 468 - contentTopY;
    const isDarkLeft = !slide.leftPanel?.variant || slide.leftPanel.variant === 'dark';
    withCanvasOffset(ctx, offsets, 'left', () => {
    drawRoundRect(ctx, 52, contentTopY + 8, 356, panelH - 16, 12);
    ctx.fillStyle = isDarkLeft
      ? theme.calloutBg
      : slide.leftPanel?.variant === 'soft'
        ? theme.surfaceSoft
        : theme.surface;
    ctx.fill();
    if (!isDarkLeft) {
      ctx.lineWidth = 0.75;
      ctx.strokeStyle = theme.surfaceBorder;
      ctx.stroke();
    } else if (palette.isDark) {
      ctx.lineWidth = 0.75;
      ctx.strokeStyle = theme.calloutBorder;
      ctx.stroke();
    }
    const leftText = isDarkLeft ? theme.calloutText : theme.text;
    let ly = contentTopY + 62;
    if (slide.leftPanel?.eyebrow) {
      const eb = fitTextBlock(ctx, slide.leftPanel.eyebrow, 300, 22, {
        weight: '600',
        family: bodyFam,
        maxFontSize: 11,
        minFontSize: 9,
        maxLines: 1,
      });
      withCanvasOffset(ctx, offsets, 'left-eyebrow', () => {
        drawFittedLines(ctx, eb, 80, ly, theme.slideAccent, { weight: '600', family: bodyFam });
      });
      ly += eb.totalHeight + 10;
    }
    const lt = fitTextBlock(ctx, slide.leftPanel?.title || '', 300, 88, {
      weight: '700',
      family: displayFam,
      maxFontSize: 22,
      minFontSize: 15,
      lineHeightRatio: 1.22,
      maxLines: 3,
    });
    withCanvasOffset(ctx, offsets, 'left-title', () => {
      drawFittedLines(ctx, lt, 80, ly, leftText, { weight: '700', family: displayFam });
    });
    ly += lt.totalHeight + 14;
    if (slide.leftPanel?.body) {
      withCanvasOffset(ctx, offsets, 'left-body', () => {
        const lb = fitTextBlock(ctx, slide.leftPanel!.body, 300, 140, {
          weight: '400',
          family: bodyFam,
          maxFontSize: 13.5,
          minFontSize: 10,
          lineHeightRatio: 1.36,
        });
        drawFittedLines(ctx, lb, 80, ly, isDarkLeft ? palette.bookendMuted || theme.calloutText : theme.textMuted, {
          family: bodyFam,
        });
      });
    }
    });

    withCanvasOffset(ctx, offsets, 'right', () => {
    let ry = contentTopY + 26;
    if (slide.rightHeading) {
      const rh = fitTextBlock(ctx, slide.rightHeading, 468, 36, {
        weight: '700',
        family: displayFam,
        maxFontSize: 19,
        minFontSize: 13,
        maxLines: 1,
      });
      withCanvasOffset(ctx, offsets, 'right-heading', () => {
        drawFittedLines(ctx, rh, 440, ry, theme.slideAccent, { weight: '700', family: displayFam });
      });
      ry += rh.totalHeight + 12;
    }
    if (slide.rightBody) {
      const rb = fitTextBlock(ctx, slide.rightBody, 468, 96, {
        weight: '400',
        family: bodyFam,
        maxFontSize: 13.5,
        minFontSize: 10.5,
        lineHeightRatio: 1.36,
      });
      withCanvasOffset(ctx, offsets, 'right-body', () => {
        drawFittedLines(ctx, rb, 440, ry, theme.text, { family: bodyFam });
      });
      ry += rb.totalHeight + 18;
    }
    withCanvasOffset(ctx, offsets, 'bullets', () => {
      for (const [bi, b] of (slide.bullets || []).slice(0, fitMode ? 12 : 5).entries()) {
        if (ry > 466) break;
        const bb = fitTextBlock(ctx, latexToReadable(b), 446, fitMode ? 32 : 48, {
          weight: '400',
          family: bodyFam,
          maxFontSize: fitMode ? 11.5 : 13.5,
          minFontSize: 9,
          lineHeightRatio: 1.28,
          maxLines: 2,
        });
        const curRy = ry;
        withCanvasOffset(ctx, offsets, `bullet-${bi}`, () => {
          ctx.fillStyle = theme.slideAccent;
          ctx.beginPath();
          ctx.arc(447, curRy + 8, 2.8, 0, Math.PI * 2);
          ctx.fill();
          drawFittedLines(ctx, bb, 459, curRy, theme.text, { family: bodyFam });
        });
        ry += Math.max(fitMode ? 22 : 28, bb.totalHeight + (fitMode ? 6 : 10));
      }
    });
    });
  } else if (slide.layout === 'card-grid-3') {
    let contentTopY = 98;
    withCanvasOffset(ctx, offsets, 'header', () => {
      contentTopY = drawCanvasHeader(ctx, theme, slide.kicker || '', slide.title, logoImg, slide.showAccentRule, offsets);
    });
    const gap = 22;
    const cardW = (856 - gap * 2) / 3;
    const cardH = 248;
    const cy = Math.max(contentTopY + 24, 178);
    withCanvasOffset(ctx, offsets, 'cards', () => {
    (slide.cards || []).slice(0, 3).forEach((card, i) => {
      withCanvasOffset(ctx, offsets, `card-${i}`, () => {
      const cx = 52 + i * (cardW + gap);
      const cardAccent = card.accent === 'secondary' ? palette.accent : palette.primary;
      drawRoundRect(ctx, cx, cy, cardW, cardH, 12);
      ctx.fillStyle = theme.surface;
      ctx.fill();
      ctx.lineWidth = 0.75;
      ctx.strokeStyle = theme.surfaceBorder;
      ctx.stroke();

      const mb = fitTextBlock(ctx, card.marker || `0${i + 1}`, cardW - 44, 22, {
        weight: '600',
        family: MONO_FAMILY,
        maxFontSize: 11.5,
        minFontSize: 9,
        maxLines: 1,
      });
      drawFittedLines(ctx, mb, cx + 22, cy + 26, cardAccent, { weight: '600', family: MONO_FAMILY });

      const tb = fitTextBlock(ctx, card.title, cardW - 44, 58, {
        weight: '700',
        family: displayFam,
        maxFontSize: 18,
        minFontSize: 13,
        lineHeightRatio: 1.24,
        maxLines: 2,
      });
      drawFittedLines(ctx, tb, cx + 22, cy + 60, theme.text, { weight: '700', family: displayFam });

      const bb = fitTextBlock(ctx, card.body, cardW - 44, 112, {
        weight: '400',
        family: bodyFam,
        maxFontSize: 13,
        minFontSize: 10,
        lineHeightRatio: 1.38,
      });
      drawFittedLines(ctx, bb, cx + 22, cy + 66 + tb.totalHeight, theme.textMuted, { family: bodyFam });
      });
    });
    });
  } else if (slide.layout === 'card-grid-4') {
    let contentTopY = 98;
    withCanvasOffset(ctx, offsets, 'header', () => {
      contentTopY = drawCanvasHeader(ctx, theme, slide.kicker || '', slide.title, logoImg, slide.showAccentRule, offsets);
    });
    const gapX = 22;
    const gapY = 20;
    const cardW = (856 - gapX) / 2;
    const cardH = 140;
    const startY = Math.max(contentTopY + 18, 162);
    withCanvasOffset(ctx, offsets, 'cards', () => {
    (slide.cards || []).slice(0, 4).forEach((card, i) => {
      withCanvasOffset(ctx, offsets, `card-${i}`, () => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const cx = 52 + col * (cardW + gapX);
      const cy = startY + row * (cardH + gapY);
      const cardAccent = card.accent === 'secondary' ? palette.accent : palette.primary;
      drawRoundRect(ctx, cx, cy, cardW, cardH, 12);
      ctx.fillStyle = theme.surface;
      ctx.fill();
      ctx.lineWidth = 0.75;
      ctx.strokeStyle = theme.surfaceBorder;
      ctx.stroke();

      ctx.fillStyle = cardAccent;
      ctx.beginPath();
      ctx.arc(cx + 42, cy + 50, 22, 0, Math.PI * 2);
      ctx.fill();

      ctx.font = `600 11px ${MONO_FAMILY}`;
      ctx.fillStyle = '#F8F5EF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(card.marker || `0${i + 1}`, cx + 42, cy + 50);

      const tb = fitTextBlock(ctx, card.title, cardW - 96, 36, {
        weight: '700',
        family: displayFam,
        maxFontSize: 17,
        minFontSize: 12.5,
        maxLines: 1,
      });
      drawFittedLines(ctx, tb, cx + 80, cy + 28, theme.text, { weight: '700', family: displayFam });

      const bb = fitTextBlock(ctx, card.body, cardW - 96, 66, {
        weight: '400',
        family: bodyFam,
        maxFontSize: 12.5,
        minFontSize: 9.5,
        lineHeightRatio: 1.35,
      });
      drawFittedLines(ctx, bb, cx + 80, cy + 62, theme.textMuted, { family: bodyFam });
      });
    });
    });
  } else if (slide.layout === 'table') {
    let contentTopY = 98;
    withCanvasOffset(ctx, offsets, 'header', () => {
      contentTopY = drawCanvasHeader(ctx, theme, slide.kicker || '', slide.title, logoImg, slide.showAccentRule, offsets);
    });
    const headers = slide.tableHeaders || ['Column 1', 'Column 2', 'Column 3'];
    const rows = (slide.tableRows || []).slice(0, fitMode ? 15 : 7);
    const tableY = contentTopY + 18;
    const tableW = 856;
    const colW = tableW / Math.max(1, headers.length);
    const hdrH = fitMode && rows.length > 7 ? 34 : 44;
    const rowH = Math.min(48, Math.max(20, (440 - tableY - hdrH) / Math.max(1, rows.length)));
    const hdrColor = slide.tableHeaderTone === 'primary' ? palette.primary : palette.accent;

    withCanvasOffset(ctx, offsets, 'table', () => {
    ctx.save();
    drawRoundRect(ctx, 52, tableY, tableW, hdrH + rowH * rows.length, 10);
    ctx.clip();

    ctx.fillStyle = hdrColor;
    ctx.fillRect(52, tableY, tableW, hdrH);
    headers.forEach((h, hIdx) => {
      const hb = fitTextBlock(ctx, h, colW - 32, 26, {
        weight: '600',
        family: bodyFam,
        maxFontSize: 12.5,
        minFontSize: 9.5,
        maxLines: 1,
      });
      drawFittedLines(ctx, hb, 52 + hIdx * colW + 18, tableY + (hdrH - hb.totalHeight) / 2, '#F8F5EF', {
        weight: '600',
        family: bodyFam,
      });
    });

    rows.forEach((row, rIdx) => {
      const ry = tableY + hdrH + rIdx * rowH;
      ctx.fillStyle = rIdx % 2 === 0 ? theme.surface : theme.surfaceSoft;
      ctx.fillRect(52, ry, tableW, rowH);
      ctx.strokeStyle = theme.surfaceBorder;
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.moveTo(52, ry);
      ctx.lineTo(52 + tableW, ry);
      ctx.stroke();

      row.forEach((cell, cIdx) => {
        const cb = fitTextBlock(ctx, cell, colW - 32, rowH - 12, {
          weight: cIdx === 0 ? '600' : '400',
          family: bodyFam,
          maxFontSize: 12.5,
          minFontSize: 9.5,
          maxLines: 2,
        });
        drawFittedLines(
          ctx,
          cb,
          52 + cIdx * colW + 18,
          ry + (rowH - cb.totalHeight) / 2,
          cIdx === 0 ? palette.primary : theme.text,
          { weight: cIdx === 0 ? '600' : '400', family: bodyFam },
        );
      });
    });
    ctx.restore();

    drawRoundRect(ctx, 52, tableY, tableW, hdrH + rowH * rows.length, 10);
    ctx.lineWidth = 0.75;
    ctx.strokeStyle = theme.surfaceBorder;
    ctx.stroke();
    });

    if (slide.tableNote) {
      withCanvasOffset(ctx, offsets, 'table-note', () => {
        const nb = fitTextBlock(ctx, slide.tableNote!, tableW, 28, {
          weight: '600',
          family: bodyFam,
          maxFontSize: 11.5,
          minFontSize: 9,
          maxLines: 1,
        });
        drawFittedLines(ctx, nb, 52, tableY + hdrH + rowH * rows.length + 14, palette.primary, {
          weight: '600',
          family: bodyFam,
        });
      });
    }
  } else if (slide.layout === 'chart') {
    let contentTopY = 98;
    withCanvasOffset(ctx, offsets, 'header', () => {
      contentTopY = drawCanvasHeader(ctx, theme, slide.kicker || 'Data Visual', slide.title, logoImg, slide.showAccentRule, offsets);
    });
    const ch = slide.chartData;
    const boxX = 52;
    const boxY = contentTopY + 14;
    const boxW = 856;
    const boxH = 310;
    withCanvasOffset(ctx, offsets, 'chart', () => {
    drawRoundRect(ctx, boxX, boxY, boxW, boxH, 12);
    ctx.fillStyle = theme.surface;
    ctx.fill();
    ctx.lineWidth = 0.75;
    ctx.strokeStyle = theme.surfaceBorder;
    ctx.stroke();

    if (ch && ch.series.length > 0) {
      const series = ch.series.slice(0, 8);
      const maxVal = Math.max(1, ...series.map((d) => Math.max(0, d.value)));
      const unit = ch.unit || '';
      const colors = [palette.primary, palette.accent, '#D97706', '#4F46E5', '#0E7490', '#9333EA'];

      if (ch.type === 'pie' || ch.type === 'donut') {
        const isDonut = ch.type === 'donut';
        const rawTotal = series.reduce((sum, d) => sum + Math.max(0, d.value), 0);
        const total = Math.max(1, rawTotal);
        let angle = -Math.PI / 2;
        const cx = boxX + 240;
        const cy = boxY + boxH / 2;
        const r = 104;
        series.forEach((d, idx) => {
          const frac = Math.max(0, d.value) / total;
          const end = angle + frac * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.arc(cx, cy, r, angle, end);
          ctx.closePath();
          ctx.fillStyle = colors[idx % colors.length];
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = theme.surface;
          ctx.stroke();

          // Legend row
          const ly = boxY + 46 + idx * 32;
          ctx.fillStyle = colors[idx % colors.length];
          ctx.fillRect(boxX + 420, ly, 12, 12);
          ctx.font = `500 12.5px ${bodyFam}`;
          ctx.fillStyle = theme.text;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(`${d.label}  —  ${d.value}${unit} (${Math.round(frac * 100)}%)`, boxX + 442, ly + 6);
          angle = end;
        });
        if (isDonut) {
          ctx.beginPath();
          ctx.arc(cx, cy, 56, 0, Math.PI * 2);
          ctx.fillStyle = theme.surface;
          ctx.fill();
          ctx.font = `700 20px ${bodyFam}`;
          ctx.fillStyle = theme.text;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(
            `${Number.isInteger(rawTotal) ? rawTotal : rawTotal.toFixed(1)}${unit}`,
            cx,
            cy - 6,
          );
          ctx.font = `600 9.5px ${bodyFam}`;
          ctx.fillStyle = theme.textMuted;
          ctx.fillText('TOTAL', cx, cy + 14);
        }
      } else if (ch.type === 'horizontal-bar') {
        const rowStep = Math.min(38, (boxH - 44) / series.length);
        series.forEach((d, idx) => {
          const ry = boxY + 26 + idx * rowStep;
          const frac = Math.max(0.02, Math.max(0, d.value) / maxVal);
          ctx.font = `500 12.5px ${bodyFam}`;
          ctx.fillStyle = theme.text;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(d.label.slice(0, 26), boxX + 28, ry + 10);
          drawRoundRect(ctx, boxX + 250, ry + 2, 480, 16, 8);
          ctx.fillStyle = theme.surfaceBorder;
          ctx.fill();
          drawRoundRect(ctx, boxX + 250, ry + 2, Math.max(12, 480 * frac), 16, 8);
          ctx.fillStyle = idx % 2 === 0 ? palette.primary : palette.accent;
          ctx.fill();
          ctx.font = `600 12.5px ${bodyFam}`;
          ctx.fillStyle = theme.text;
          ctx.textAlign = 'right';
          ctx.fillText(`${d.value}${unit}`, boxX + boxW - 28, ry + 10);
        });
      } else if (ch.type === 'line' || ch.type === 'area') {
        const isArea = ch.type === 'area';
        const padL = boxX + 58;
        const padR = 36;
        const padT = boxY + 34;
        const plotW = boxW - 58 - padR;
        const plotH = boxH - 80;
        ctx.strokeStyle = theme.surfaceBorder;
        ctx.lineWidth = 1;
        [0, 0.5, 1].forEach((t) => {
          const gy = padT + plotH * (1 - t);
          ctx.beginPath();
          ctx.moveTo(padL, gy);
          ctx.lineTo(padL + plotW, gy);
          ctx.stroke();
        });
        if (isArea && series.length > 0) {
          ctx.beginPath();
          series.forEach((d, idx) => {
            const x = padL + (series.length > 1 ? (idx / (series.length - 1)) * plotW : plotW / 2);
            const y = padT + plotH - (Math.max(0, d.value) / maxVal) * plotH;
            if (idx === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          });
          ctx.lineTo(padL + plotW, padT + plotH);
          ctx.lineTo(padL, padT + plotH);
          ctx.closePath();
          ctx.fillStyle = `${palette.primary}33`;
          ctx.fill();
        }
        ctx.beginPath();
        series.forEach((d, idx) => {
          const x = padL + (series.length > 1 ? (idx / (series.length - 1)) * plotW : plotW / 2);
          const y = padT + plotH - (Math.max(0, d.value) / maxVal) * plotH;
          if (idx === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.strokeStyle = palette.primary;
        ctx.lineWidth = 3;
        ctx.stroke();
        series.forEach((d, idx) => {
          const x = padL + (series.length > 1 ? (idx / (series.length - 1)) * plotW : plotW / 2);
          const y = padT + plotH - (Math.max(0, d.value) / maxVal) * plotH;
          ctx.beginPath();
          ctx.arc(x, y, 5, 0, Math.PI * 2);
          ctx.fillStyle = palette.accent;
          ctx.fill();
          ctx.font = `600 11.5px ${bodyFam}`;
          ctx.fillStyle = theme.text;
          ctx.textAlign = 'center';
          ctx.fillText(`${d.value}${unit}`, x, y - 12);
          ctx.font = `500 11px ${bodyFam}`;
          ctx.fillStyle = theme.textMuted;
          ctx.fillText(d.label.slice(0, 14), x, padT + plotH + 20);
        });
      } else {
        const slotW = (boxW - 80) / series.length;
        const barW = Math.min(72, slotW * 0.6);
        const baseLineY = boxY + boxH - 42;
        const maxBarH = boxH - 96;
        ctx.strokeStyle = theme.surfaceBorder;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(boxX + 32, baseLineY);
        ctx.lineTo(boxX + boxW - 32, baseLineY);
        ctx.stroke();
        series.forEach((d, idx) => {
          const bx = boxX + 40 + idx * slotW + (slotW - barW) / 2;
          const bh = Math.max(8, (Math.max(0, d.value) / maxVal) * maxBarH);
          drawRoundRect(ctx, bx, baseLineY - bh, barW, bh, 6);
          ctx.fillStyle = idx % 2 === 0 ? palette.primary : palette.accent;
          ctx.fill();
          ctx.font = `600 12px ${bodyFam}`;
          ctx.fillStyle = theme.text;
          ctx.textAlign = 'center';
          ctx.fillText(`${d.value}${unit}`, bx + barW / 2, baseLineY - bh - 10);
          ctx.font = `500 11px ${bodyFam}`;
          ctx.fillStyle = theme.textMuted;
          ctx.fillText(d.label.slice(0, 14), bx + barW / 2, baseLineY + 18);
        });
      }

      if (ch.sourceNote) {
        withCanvasOffset(ctx, offsets, 'chart-note', () => {
          ctx.font = `400 10.5px ${bodyFam}`;
          ctx.fillStyle = theme.textMuted;
          ctx.textAlign = 'left';
          ctx.fillText(ch.sourceNote!, boxX, boxY + boxH + 18);
        });
      }
    }
    });
  } else if (slide.layout === 'timeline') {
    let contentTopY = 98;
    withCanvasOffset(ctx, offsets, 'header', () => {
      contentTopY = drawCanvasHeader(ctx, theme, slide.kicker || 'Timeline', slide.title, logoImg, slide.showAccentRule, offsets);
    });
    const items = (slide.timelineItems || []).slice(0, fitMode ? 8 : 5);
    if (items.length > 0) {
      withCanvasOffset(ctx, offsets, 'timeline', () => {
      const gap = 18;
      const totalW = 856;
      const cardW = (totalW - gap * (items.length - 1)) / items.length;
      const trackY = contentTopY + 52;
      ctx.strokeStyle = theme.surfaceBorder;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(52 + cardW / 2, trackY);
      ctx.lineTo(52 + totalW - cardW / 2, trackY);
      ctx.stroke();

      items.forEach((item, idx) => {
        withCanvasOffset(ctx, offsets, `timeline-${idx}`, () => {
        const cx = 52 + idx * (cardW + gap);
        const col = idx % 2 === 0 ? palette.primary : palette.accent;
        ctx.beginPath();
        ctx.arc(cx + cardW / 2, trackY, 22, 0, Math.PI * 2);
        ctx.fillStyle = col;
        ctx.fill();
        ctx.font = `700 10px ${bodyFam}`;
        ctx.fillStyle = '#FFFFFF';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(item.label.length <= 6 ? item.label : `0${idx + 1}`, cx + cardW / 2, trackY);

        drawRoundRect(ctx, cx, trackY + 34, cardW, 200, 10);
        ctx.fillStyle = theme.surface;
        ctx.fill();
        ctx.strokeStyle = theme.surfaceBorder;
        ctx.lineWidth = 0.75;
        ctx.stroke();

        ctx.font = `700 10px ${bodyFam}`;
        ctx.fillStyle = col;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(item.label.slice(0, 20), cx + 14, trackY + 48);

        const tb = fitTextBlock(ctx, item.title, cardW - 28, 44, {
          weight: '700',
          family: displayFam,
          maxFontSize: 13.5,
          minFontSize: 10,
          maxLines: 2,
        });
        drawFittedLines(ctx, tb, cx + 14, trackY + 66, theme.text, { weight: '700', family: displayFam });
        if (item.body) {
          const bb = fitTextBlock(ctx, item.body, cardW - 28, 105, {
            weight: '400',
            family: bodyFam,
            maxFontSize: 11,
            minFontSize: 8.5,
            maxLines: 5,
          });
          drawFittedLines(ctx, bb, cx + 14, trackY + 112, theme.textMuted, { family: bodyFam });
        }
        });
      });
      });
    }
  } else if (slide.layout === 'kpi-grid') {
    let contentTopY = 98;
    withCanvasOffset(ctx, offsets, 'header', () => {
      contentTopY = drawCanvasHeader(ctx, theme, slide.kicker || 'Key Figures', slide.title, logoImg, slide.showAccentRule, offsets);
    });
    const stats = (slide.stats || []).slice(0, fitMode ? 6 : 4);
    if (stats.length > 0) {
      withCanvasOffset(ctx, offsets, 'kpi', () => {
      const gap = 22;
      const totalW = 856;
      const cardW = (totalW - gap * (stats.length - 1)) / stats.length;
      const cardY = contentTopY + 34;
      const cardH = 250;
      stats.forEach((st, idx) => {
        withCanvasOffset(ctx, offsets, `kpi-${idx}`, () => {
        const cx = 52 + idx * (cardW + gap);
        const col = idx % 2 === 0 ? palette.primary : palette.accent;
        drawRoundRect(ctx, cx, cardY, cardW, cardH, 12);
        ctx.fillStyle = theme.surface;
        ctx.fill();
        ctx.strokeStyle = theme.surfaceBorder;
        ctx.lineWidth = 0.75;
        ctx.stroke();
        ctx.fillStyle = col;
        ctx.fillRect(cx, cardY, cardW, 5);

        ctx.font = `700 ${stats.length >= 4 ? 26 : 32}px ${displayFam}`;
        ctx.fillStyle = col;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(st.value.slice(0, 14), cx + 18, cardY + 38);

        const lb = fitTextBlock(ctx, st.label, cardW - 36, 48, {
          weight: '700',
          family: displayFam,
          maxFontSize: 14.5,
          minFontSize: 11,
          maxLines: 2,
        });
        drawFittedLines(ctx, lb, cx + 18, cardY + 110, theme.text, { weight: '700', family: displayFam });
        if (st.detail) {
          const db = fitTextBlock(ctx, st.detail, cardW - 36, 80, {
            weight: '400',
            family: bodyFam,
            maxFontSize: 11.5,
            minFontSize: 9,
            maxLines: 4,
          });
          drawFittedLines(ctx, db, cx + 18, cardY + 158, theme.textMuted, { family: bodyFam });
        }
        });
      });
      });
    }
  } else if (slide.layout === 'process-flow') {
    let contentTopY = 98;
    withCanvasOffset(ctx, offsets, 'header', () => {
      contentTopY = drawCanvasHeader(ctx, theme, slide.kicker || 'Process Flow', slide.title, logoImg, slide.showAccentRule, offsets);
    });
    const steps = (slide.flowSteps || []).slice(0, fitMode ? 7 : 5);
    if (steps.length > 0) {
      withCanvasOffset(ctx, offsets, 'flow', () => {
      const arrowW = 24;
      const totalW = 856;
      const cardW = (totalW - arrowW * (steps.length - 1)) / steps.length;
      const cardY = contentTopY + 36;
      const cardH = 240;
      steps.forEach((st, idx) => {
        const cx = 52 + idx * (cardW + arrowW);
        const col = idx % 2 === 0 ? palette.primary : palette.accent;
        withCanvasOffset(ctx, offsets, `flow-${idx}`, () => {
        drawRoundRect(ctx, cx, cardY, cardW, cardH, 12);
        ctx.fillStyle = theme.surface;
        ctx.fill();
        ctx.strokeStyle = theme.surfaceBorder;
        ctx.lineWidth = 0.75;
        ctx.stroke();

        drawRoundRect(ctx, cx + 14, cardY + 18, 34, 28, 6);
        ctx.fillStyle = col;
        ctx.fill();
        ctx.font = `700 11px ${bodyFam}`;
        ctx.fillStyle = '#FFFFFF';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText((st.badge || String(idx + 1)).slice(0, 4), cx + 31, cardY + 32);

        const tb = fitTextBlock(ctx, st.title, cardW - 28, 48, {
          weight: '700',
          family: displayFam,
          maxFontSize: 13.5,
          minFontSize: 10.5,
          maxLines: 2,
        });
        drawFittedLines(ctx, tb, cx + 14, cardY + 62, theme.text, { weight: '700', family: displayFam });
        if (st.detail) {
          const db = fitTextBlock(ctx, st.detail, cardW - 28, 110, {
            weight: '400',
            family: bodyFam,
            maxFontSize: 11,
            minFontSize: 8.5,
            maxLines: 5,
          });
          drawFittedLines(ctx, db, cx + 14, cardY + 112, theme.textMuted, { family: bodyFam });
        }
        });

        if (idx < steps.length - 1) {
          ctx.font = `700 18px ${bodyFam}`;
          ctx.fillStyle = palette.primary;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('→', cx + cardW + arrowW / 2, cardY + cardH / 2);
        }
      });
      });
    }
  } else if (slide.layout === 'labeled-diagram') {
    let contentTopY = 98;
    withCanvasOffset(ctx, offsets, 'header', () => {
      contentTopY = drawCanvasHeader(
        ctx,
        theme,
        slide.kicker || 'Labeled Map / Diagram',
        slide.title || 'Labeled Map / Diagram',
        logoImg,
        slide.showAccentRule,
        offsets,
      );
    });
    const diag = slide.diagramData || {
      backgroundMode: slideImg ? 'hybrid' : 'vector',
      showLabels: true,
      showPinNumbers: true,
      showLeaderLines: true,
      showLegend: false,
      pins: [],
      arrows: [],
      legend: [],
    };
    const showLabels = diag.showLabels !== false;
    const showNums = diag.showPinNumbers !== false;
    const showLeaders = diag.showLeaderLines !== false;
    const legend = diag.legend || [];
    const showLegend = diag.showLegend !== false && legend.length > 0;
    const stageX = 52;
    const stageY = Math.max(96, contentTopY + 8);
    const stageW = PDF_W - 104;
    const stageH = (showLegend ? 446 : 478) - stageY;

    const toX = (pct: number) => stageX + (pct / 100) * stageW;
    const toY = (pct: number) => stageY + (pct / 100) * stageH;

    withCanvasOffset(ctx, offsets, 'diagram', () => {
      ctx.save();
      drawRoundedRectPath(ctx, stageX, stageY, stageW, stageH, 10);
      ctx.fillStyle = diag.backgroundMode === 'vector' || !slideImg ? theme.surface : '#FFFFFF';
      ctx.fill();
      ctx.strokeStyle = theme.surfaceBorder;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.clip();

      if (slideImg && diag.backgroundMode !== 'vector') {
        const padX = showLabels && diag.backgroundMode === 'hybrid' ? stageW * 0.15 : 8;
        drawContainedImage(ctx, slideImg, stageX + padX, stageY + 6, stageW - padX * 2, stageH - 12, 'contain');
      }

      // Arrows with arrowheads
      (diag.arrows || []).forEach((arrow) => {
        const x1 = toX(arrow.fromX);
        const y1 = toY(arrow.fromY);
        const x2 = toX(arrow.toX);
        const y2 = toY(arrow.toY);
        const col = arrow.color || theme.slideAccent || '#DC2626';
        ctx.save();
        ctx.strokeStyle = col;
        ctx.lineWidth = 2.2;
        if (arrow.dashed) ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.setLineDash([]);
        const ang = Math.atan2(y2 - y1, x2 - x1);
        const headLen = 9;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(x2, y2);
        ctx.lineTo(x2 - headLen * Math.cos(ang - Math.PI / 6), y2 - headLen * Math.sin(ang - Math.PI / 6));
        ctx.lineTo(x2 - headLen * Math.cos(ang + Math.PI / 6), y2 - headLen * Math.sin(ang + Math.PI / 6));
        ctx.closePath();
        ctx.fill();
        if (arrow.label) {
          ctx.font = `600 9.5px ${bodyFam}`;
          const tw = ctx.measureText(arrow.label).width;
          const mx = (x1 + x2) / 2;
          const my = (y1 + y2) / 2 - 9;
          ctx.fillStyle = 'rgba(255,255,255,0.9)';
          ctx.fillRect(mx - tw / 2 - 3, my - 7, tw + 6, 13);
          ctx.fillStyle = col;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(arrow.label, mx, my);
        }
        ctx.restore();
      });

      const pins = diag.pins || [];
      // Leader lines
      if (showLabels && showLeaders) {
        pins.forEach((pin) => {
          if (pin.showLeader === false) return;
          const px = toX(pin.x);
          const py = toY(pin.y);
          const lxPct = typeof pin.labelX === 'number' ? pin.labelX : pin.x < 50 ? 13 : 87;
          const lyPct = typeof pin.labelY === 'number' ? pin.labelY : pin.y;
          const lx = toX(lxPct);
          const ly = toY(lyPct);
          ctx.save();
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(lx, ly);
          ctx.stroke();
          ctx.strokeStyle = pin.color || theme.slideAccent || '#2563EB';
          ctx.lineWidth = 1.4;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(lx, ly);
          ctx.stroke();
          ctx.restore();
        });
      }

      // Pins
      pins.forEach((pin) => {
        const px = toX(pin.x);
        const py = toY(pin.y);
        ctx.save();
        ctx.fillStyle = pin.color || theme.slideAccent || '#DC2626';
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(px, py, 9.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        if (showNums) {
          ctx.fillStyle = '#FFFFFF';
          ctx.font = `700 9.5px ${bodyFam}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(pin.number), px, py + 0.5);
        }
        ctx.restore();
      });

      // Callout boxes
      if (showLabels) {
        pins.forEach((pin) => {
          const lxPct = typeof pin.labelX === 'number' ? pin.labelX : pin.x < 50 ? 13 : 87;
          const lyPct = typeof pin.labelY === 'number' ? pin.labelY : pin.y;
          const col = pin.color || theme.slideAccent || '#2563EB';
          const cw = 136;
          const ch = pin.detail ? 38 : 26;
          const cx = Math.max(stageX + 6, Math.min(stageX + stageW - cw - 6, toX(lxPct) - cw / 2));
          const cy = Math.max(stageY + 6, Math.min(stageY + stageH - ch - 6, toY(lyPct) - ch / 2));
          ctx.save();
          drawRoundedRectPath(ctx, cx, cy, cw, ch, 5);
          ctx.fillStyle = 'rgba(255,255,255,0.96)';
          ctx.fill();
          ctx.strokeStyle = col;
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.fillStyle = '#0F172A';
          ctx.font = `600 9.8px ${bodyFam}`;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          const mainText = `${showNums ? `${pin.number}. ` : ''}${pin.label}`;
          ctx.fillText(mainText, cx + 6, pin.detail ? cy + 12 : cy + ch / 2, cw - 12);
          if (pin.detail) {
            ctx.fillStyle = '#475569';
            ctx.font = `400 8px ${bodyFam}`;
            ctx.fillText(pin.detail, cx + 6, cy + 27, cw - 12);
          }
          ctx.restore();
        });
      }
      ctx.restore();

      // Legend bar
      if (showLegend) {
        const legY = stageY + stageH + 8;
        drawRoundedRectPath(ctx, stageX, legY, stageW, 24, 5);
        ctx.fillStyle = theme.surface;
        ctx.fill();
        ctx.strokeStyle = theme.surfaceBorder;
        ctx.lineWidth = 0.8;
        ctx.stroke();
        let lx = stageX + 12;
        ctx.font = `500 9.5px ${bodyFam}`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        legend.slice(0, 7).forEach((item) => {
          ctx.fillStyle = item.color;
          ctx.fillRect(lx, legY + 7, 10, 10);
          ctx.fillStyle = theme.text;
          ctx.fillText(item.label, lx + 15, legY + 12);
          lx += Math.min(180, ctx.measureText(item.label).width + 32);
        });
      }
    });
  } else if (slide.layout === 'mindmap') {
    const mm = slide.mindmapData || {
      center: slide.title || 'Core Topic',
      subtitle: slide.subtitle || '',
      style: 'radial' as const,
      branches: [],
    };
    const isTree = mm.style === 'tree';
    let contentTopY = 98;
    withCanvasOffset(ctx, offsets, 'header', () => {
      contentTopY = drawCanvasHeader(
        ctx,
        theme,
        slide.kicker || (isTree ? 'Concept Tree' : 'Mind Map'),
        slide.title,
        logoImg,
        slide.showAccentRule,
        offsets,
      );
    });
    const branches = (mm.branches || []).slice(0, fitMode ? 8 : 6);
    const areaTop = contentTopY + 10;
    const areaBottom = slide.callout ? 416 : 478;

    withCanvasOffset(ctx, offsets, 'mindmap', () => {

    if (isTree && branches.length > 0) {
      const rootW = 310;
      const rootH = mm.subtitle ? 58 : 44;
      const rootX = (PDF_W - rootW) / 2;
      const rootY = areaTop;
      withCanvasOffset(ctx, offsets, 'mindmap-center', () => {
        drawRoundRect(ctx, rootX, rootY, rootW, rootH, 10);
        ctx.fillStyle = theme.slideAccent;
        ctx.fill();

        const ctb = fitTextBlock(ctx, mm.center || slide.title, rootW - 28, 32, {
          weight: '700',
          family: displayFam,
          maxFontSize: 14.5,
          minFontSize: 10.5,
          maxLines: 1,
        });
        drawFittedLines(
          ctx,
          ctb,
          PDF_W / 2,
          mm.subtitle ? rootY + 9 : rootY + (rootH - ctb.totalHeight) / 2,
          '#FFFFFF',
          { weight: '700', family: displayFam, align: 'center' },
        );
        if (mm.subtitle) {
          const csb = fitTextBlock(ctx, mm.subtitle, rootW - 28, 20, {
            weight: '400',
            family: bodyFam,
            maxFontSize: 10,
            minFontSize: 8,
            maxLines: 1,
          });
          drawFittedLines(ctx, csb, PDF_W / 2, rootY + 34, '#FFFFFF', {
            family: bodyFam,
            align: 'center',
          });
        }
      });

      const count = branches.length;
      const gap = 14;
      const totalW = 856;
      const cardW = (totalW - gap * (count - 1)) / count;
      const railY = rootY + rootH + 18;
      const cardY = railY + 18;
      const cardH = Math.max(150, areaBottom - cardY);

      ctx.strokeStyle = theme.slideAccent;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(PDF_W / 2, rootY + rootH);
      ctx.lineTo(PDF_W / 2, railY);
      ctx.stroke();

      if (count > 1) {
        const firstCx = 52 + cardW / 2;
        const lastCx = 52 + (count - 1) * (cardW + gap) + cardW / 2;
        ctx.strokeStyle = theme.surfaceBorder;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(firstCx, railY);
        ctx.lineTo(lastCx, railY);
        ctx.stroke();
      }

      branches.forEach((br, bIdx) => {
        const cx = 52 + bIdx * (cardW + gap);
        const midX = cx + cardW / 2;
        const col =
          br.accent === 'secondary' || (br.accent !== 'primary' && bIdx % 2 === 1)
            ? palette.accent
            : palette.primary;

        ctx.strokeStyle = col;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(midX, railY);
        ctx.lineTo(midX, cardY);
        ctx.stroke();

        withCanvasOffset(ctx, offsets, `mindmap-branch-${bIdx}`, () => {
        drawRoundRect(ctx, cx, cardY, cardW, cardH, 10);
        ctx.fillStyle = theme.surface;
        ctx.fill();
        ctx.strokeStyle = theme.surfaceBorder;
        ctx.lineWidth = 0.8;
        ctx.stroke();

        ctx.fillStyle = col;
        drawRoundRect(ctx, cx + 10, cardY + 8, cardW - 20, 4, 2);
        ctx.fill();

        const tb = fitTextBlock(ctx, br.title, cardW - 24, 38, {
          weight: '700',
          family: displayFam,
          maxFontSize: count >= 5 ? 11.5 : 13,
          minFontSize: 9.5,
          maxLines: 2,
        });
        drawFittedLines(ctx, tb, cx + 12, cardY + 19, col, { weight: '700', family: displayFam });

        let cy = cardY + 23 + tb.totalHeight;
        if (br.detail) {
          const db = fitTextBlock(ctx, br.detail, cardW - 24, 34, {
            weight: '400',
            family: bodyFam,
            maxFontSize: 10.2,
            minFontSize: 8.5,
            maxLines: 2,
          });
          drawFittedLines(ctx, db, cx + 12, cy, theme.textMuted, { family: bodyFam });
          cy += db.totalHeight + 6;
        }
        for (const ch of (br.children || []).slice(0, fitMode ? 8 : 5)) {
          if (cy > cardY + cardH - 16) break;
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(cx + 15, cy + 6, 2.2, 0, Math.PI * 2);
          ctx.fill();
          const cb = fitTextBlock(ctx, latexToReadable(ch), cardW - 34, 32, {
            weight: '400',
            family: bodyFam,
            maxFontSize: count >= 5 ? 10 : 11,
            minFontSize: 8.5,
            maxLines: 2,
          });
          drawFittedLines(ctx, cb, cx + 23, cy, theme.text, { family: bodyFam });
          cy += Math.max(18, cb.totalHeight + 5);
        }
        });
      });
    } else if (branches.length > 0) {
      const leftCount = Math.ceil(branches.length / 2);
      const leftList = branches.slice(0, leftCount).map((b, i) => ({ b, idx: i }));
      const rightList = branches.slice(leftCount).map((b, i) => ({ b, idx: leftCount + i }));

      const colW = 285;
      const hubW = 210;
      const hubH = mm.subtitle ? 108 : 82;
      const hubX = (PDF_W - hubW) / 2;
      const midY = (areaTop + areaBottom) / 2;
      const hubY = midY - hubH / 2;

      const drawSide = (list: Array<{ b: (typeof branches)[number]; idx: number }>, x: number, isLeft: boolean) => {
        if (list.length === 0) return;
        const gapY = 14;
        const totalAvail = areaBottom - areaTop;
        const cardH = (totalAvail - gapY * (list.length - 1)) / list.length;

        list.forEach(({ b, idx: bIdx }, i) => {
          const cy = areaTop + i * (cardH + gapY);
          const midCardY = cy + cardH / 2;
          const col =
            b.accent === 'secondary' || (b.accent !== 'primary' && bIdx % 2 === 1)
              ? palette.accent
              : palette.primary;

          // Curved Bézier spoke
          ctx.save();
          ctx.strokeStyle = col;
          ctx.lineWidth = 2.2;
          ctx.globalAlpha = 0.72;
          ctx.beginPath();
          if (isLeft) {
            ctx.moveTo(hubX, midY);
            ctx.bezierCurveTo(hubX - 28, midY, x + colW + 28, midCardY, x + colW, midCardY);
          } else {
            ctx.moveTo(hubX + hubW, midY);
            ctx.bezierCurveTo(hubX + hubW + 28, midY, x - 28, midCardY, x, midCardY);
          }
          ctx.stroke();
          ctx.restore();

          withCanvasOffset(ctx, offsets, `mindmap-branch-${bIdx}`, () => {
          drawRoundRect(ctx, x, cy, colW, cardH, 10);
          ctx.fillStyle = theme.surface;
          ctx.fill();
          ctx.strokeStyle = theme.surfaceBorder;
          ctx.lineWidth = 0.8;
          ctx.stroke();

          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(x + 14, cy + 19, 4, 0, Math.PI * 2);
          ctx.fill();

          const tb = fitTextBlock(ctx, b.title, colW - 38, 28, {
            weight: '700',
            family: displayFam,
            maxFontSize: branches.length > 4 ? 12 : 13,
            minFontSize: 9.5,
            maxLines: 1,
          });
          drawFittedLines(ctx, tb, x + 24, cy + 12, col, { weight: '700', family: displayFam });

          let py = cy + 15 + tb.totalHeight;
          if (b.detail) {
            const db = fitTextBlock(ctx, b.detail, colW - 34, 28, {
              weight: '400',
              family: bodyFam,
              maxFontSize: 10.2,
              minFontSize: 8.5,
              maxLines: 2,
            });
            drawFittedLines(ctx, db, x + 24, py, theme.textMuted, { family: bodyFam });
            py += db.totalHeight + 4;
          }
          for (const ch of (b.children || []).slice(0, fitMode ? 7 : 4)) {
            if (py > cy + cardH - 14) break;
            const cb = fitTextBlock(ctx, `• ${latexToReadable(ch)}`, colW - 34, 26, {
              weight: '400',
              family: bodyFam,
              maxFontSize: branches.length > 4 ? 10 : 11,
              minFontSize: 8.5,
              maxLines: 1,
            });
            drawFittedLines(ctx, cb, x + 24, py, theme.text, { family: bodyFam });
            py += Math.max(15, cb.totalHeight + 3);
          }
          });
        });
      };

      drawSide(leftList, 52, true);
      drawSide(rightList, PDF_W - 52 - colW, false);

      withCanvasOffset(ctx, offsets, 'mindmap-center', () => {
        drawRoundRect(ctx, hubX, hubY, hubW, hubH, 14);
        ctx.fillStyle = theme.slideAccent;
        ctx.fill();

        const ctb = fitTextBlock(ctx, mm.center || slide.title, hubW - 26, 56, {
          weight: '700',
          family: displayFam,
          maxFontSize: 15,
          minFontSize: 11,
          maxLines: 3,
        });
        drawFittedLines(
          ctx,
          ctb,
          PDF_W / 2,
          mm.subtitle ? hubY + 18 : hubY + (hubH - ctb.totalHeight) / 2,
          '#FFFFFF',
          { weight: '700', family: displayFam, align: 'center' },
        );
        if (mm.subtitle) {
          const csb = fitTextBlock(ctx, mm.subtitle, hubW - 26, 36, {
            weight: '400',
            family: bodyFam,
            maxFontSize: 10.5,
            minFontSize: 8.5,
            maxLines: 2,
          });
          drawFittedLines(ctx, csb, PDF_W / 2, hubY + 24 + ctb.totalHeight, '#FFFFFF', {
            family: bodyFam,
            align: 'center',
          });
        }
      });
    }
    });

    if (slide.callout) {
      withCanvasOffset(ctx, offsets, 'callout', () => {
      drawRoundRect(ctx, 52, 428, 856, 52, 10);
      ctx.fillStyle = theme.calloutBg;
      ctx.fill();
      if (palette.isDark) {
        ctx.lineWidth = 1;
        ctx.strokeStyle = theme.calloutBorder;
        ctx.stroke();
      }
      const cb = fitTextBlock(ctx, latexToReadable(slide.callout), 818, 38, {
        weight: '500',
        family: bodyFam,
        maxFontSize: 11.5,
        minFontSize: 9,
        maxLines: 2,
      });
      drawFittedLines(ctx, cb, 72, 428 + (52 - cb.totalHeight) / 2, theme.calloutText, {
        weight: '500',
        family: bodyFam,
      });
      });
    }
  } else if (slide.layout === 'image-text') {
    let contentTopY = 98;
    withCanvasOffset(ctx, offsets, 'header', () => {
      contentTopY = drawCanvasHeader(ctx, theme, slide.kicker || '', slide.title, logoImg, slide.showAccentRule, offsets);
    });
    const imgX = 52;
    const imgY = contentTopY + 14;
    const imgW = 412;
    const imgH = 290;

    withCanvasOffset(ctx, offsets, 'image', () => {
      if (slideImg) {
        drawImageCoverRounded(ctx, slideImg, imgX, imgY, imgW, imgH, 12);
      } else {
        drawRoundRect(ctx, imgX, imgY, imgW, imgH, 12);
        ctx.fillStyle = theme.surfaceSoft;
        ctx.fill();
        ctx.lineWidth = 0.75;
        ctx.strokeStyle = theme.surfaceBorder;
        ctx.stroke();
        ctx.font = `500 13px ${bodyFam}`;
        ctx.fillStyle = theme.textMuted;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(slide.imageLabel || 'Visual placeholder', imgX + imgW / 2, imgY + imgH / 2);
      }
    });
    if (slide.imageCaption) {
      withCanvasOffset(ctx, offsets, 'image-caption', () => {
        const cb = fitTextBlock(ctx, slide.imageCaption!, imgW, 24, {
          weight: '400',
          family: bodyFam,
          maxFontSize: 10.5,
          minFontSize: 8.5,
          maxLines: 1,
        });
        drawFittedLines(ctx, cb, imgX, imgY + imgH + 10, theme.textMuted, { family: bodyFam });
      });
    }

    withCanvasOffset(ctx, offsets, 'right', () => {
    let ry = imgY + 18;
    if (slide.rightHeading) {
      const rh = fitTextBlock(ctx, slide.rightHeading, 412, 42, {
        weight: '700',
        family: displayFam,
        maxFontSize: 20,
        minFontSize: 14,
        maxLines: 1,
      });
      withCanvasOffset(ctx, offsets, 'right-heading', () => {
        drawFittedLines(ctx, rh, 496, ry, theme.text, { weight: '700', family: displayFam });
      });
      ry += rh.totalHeight + 12;
    }
    if (slide.rightBody) {
      const rb = fitTextBlock(ctx, slide.rightBody, 412, 110, {
        weight: '400',
        family: bodyFam,
        maxFontSize: 13,
        minFontSize: 10,
        lineHeightRatio: 1.38,
      });
      withCanvasOffset(ctx, offsets, 'right-body', () => {
        drawFittedLines(ctx, rb, 496, ry, theme.textMuted, { family: bodyFam });
      });
      ry += rb.totalHeight + 18;
    }
    withCanvasOffset(ctx, offsets, 'bullets', () => {
      for (const [bi, b] of (slide.bullets || []).slice(0, fitMode ? 12 : 4).entries()) {
        if (ry > 470) break;
        const bb = fitTextBlock(ctx, b, 392, fitMode ? 30 : 44, {
          weight: '400',
          family: bodyFam,
          maxFontSize: fitMode ? 11.5 : 13,
          minFontSize: 9,
          maxLines: 2,
        });
        const curRy = ry;
        withCanvasOffset(ctx, offsets, `bullet-${bi}`, () => {
          ctx.fillStyle = palette.accent;
          ctx.beginPath();
          ctx.arc(502, curRy + 8, 2.8, 0, Math.PI * 2);
          ctx.fill();
          drawFittedLines(ctx, bb, 514, curRy, theme.text, { family: bodyFam });
        });
        ry += Math.max(fitMode ? 20 : 26, bb.totalHeight + (fitMode ? 5 : 9));
      }
    });
    });
  } else if (slide.layout === 'quote') {
    withCanvasOffset(ctx, offsets, 'quote', () => {
    const qb = fitTextBlock(ctx, slide.quoteText || slide.title, 760, 175, {
      weight: '700',
      family: displayFam,
      maxFontSize: 27,
      minFontSize: 17,
      lineHeightRatio: 1.36,
    });
    withCanvasOffset(ctx, offsets, 'quote-text', () => {
      ctx.font = `700 66px Georgia, serif`;
      ctx.fillStyle = palette.primary;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('“', PDF_W / 2, 112);

      drawFittedLines(ctx, qb, PDF_W / 2, 186, theme.text, {
        weight: '700',
        family: displayFam,
        align: 'center',
      });
    });

    const ruleY = 186 + qb.totalHeight + 24;
    withCanvasOffset(ctx, offsets, 'accent', () => {
      ctx.fillStyle = palette.primary;
      drawRoundRect(ctx, PDF_W / 2 - 26, ruleY, 52, 3.5, 2);
      ctx.fill();
    });

    if (slide.quoteAttribution) {
      withCanvasOffset(ctx, offsets, 'quote-author', () => {
        const ab = fitTextBlock(ctx, slide.quoteAttribution!, 640, 32, {
          weight: '500',
          family: bodyFam,
          maxFontSize: 13,
          minFontSize: 10,
          maxLines: 1,
        });
        drawFittedLines(ctx, ab, PDF_W / 2, ruleY + 18, theme.textMuted, {
          weight: '500',
          family: bodyFam,
          align: 'center',
        });
      });
    }
    });
  } else if (slide.layout === 'comparison') {
    let contentTopY = 98;
    withCanvasOffset(ctx, offsets, 'header', () => {
      contentTopY = drawCanvasHeader(ctx, theme, slide.kicker || '', slide.title, logoImg, slide.showAccentRule, offsets);
    });
    const gap = 28;
    const colW = (856 - gap) / 2;
    const cardH = Math.min(310, 466 - contentTopY - 14);
    const cy = contentTopY + 16;

    [
      { side: slide.comparisonLeft, color: palette.primary },
      { side: slide.comparisonRight, color: palette.accent },
    ].forEach(({ side, color }, sIdx) => {
      const prefix = sIdx === 0 ? 'left' : 'right';
      withCanvasOffset(ctx, offsets, prefix, () => {
      const cx = 52 + sIdx * (colW + gap);
      drawRoundRect(ctx, cx, cy, colW, cardH, 12);
      ctx.fillStyle = theme.surface;
      ctx.fill();
      ctx.lineWidth = 0.75;
      ctx.strokeStyle = theme.surfaceBorder;
      ctx.stroke();

      ctx.fillStyle = color;
      ctx.fillRect(cx + 12, cy, colW - 24, 4);

      withCanvasOffset(ctx, offsets, `${prefix}-title`, () => {
        const tb = fitTextBlock(ctx, side?.title || `Column ${sIdx === 0 ? 'A' : 'B'}`, colW - 56, 36, {
          weight: '700',
          family: displayFam,
          maxFontSize: 19,
          minFontSize: 13.5,
          maxLines: 1,
        });
        drawFittedLines(ctx, tb, cx + 28, cy + 28, color, { weight: '700', family: displayFam });
      });

      let iy = cy + 76;
      for (const [iIdx, item] of (side?.items || []).slice(0, fitMode ? 12 : 5).entries()) {
        if (iy > cy + cardH - 16) break;
        const ib = fitTextBlock(ctx, item, colW - 76, fitMode ? 32 : 48, {
          weight: '400',
          family: bodyFam,
          maxFontSize: fitMode ? 11.5 : 13.5,
          minFontSize: 9,
          lineHeightRatio: 1.28,
          maxLines: 2,
        });
        const curIy = iy;
        withCanvasOffset(ctx, offsets, `${prefix}-item-${iIdx}`, () => {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(cx + 34, curIy + 8, 2.8, 0, Math.PI * 2);
          ctx.fill();
          drawFittedLines(ctx, ib, cx + 46, curIy, theme.text, { family: bodyFam });
        });
        iy += Math.max(fitMode ? 22 : 32, ib.totalHeight + (fitMode ? 6 : 12));
      }
      });
    });
  } else if (slide.layout === 'visual') {
    let contentTopY = 98;
    withCanvasOffset(ctx, offsets, 'header', () => {
      contentTopY = drawCanvasHeader(ctx, theme, slide.kicker || '', slide.title, logoImg, slide.showAccentRule, offsets);
    });
    const boxY = contentTopY + 12;
    const boxH = 442 - boxY;
    withCanvasOffset(ctx, offsets, 'image', () => {
    if (slideImg) {
      drawImageContain(ctx, slideImg, 52, boxY, 856, boxH);
    } else {
      drawRoundRect(ctx, 52, boxY, 856, boxH, 12);
      ctx.fillStyle = theme.surfaceSoft;
      ctx.fill();
      ctx.lineWidth = 0.75;
      ctx.strokeStyle = theme.surfaceBorder;
      ctx.stroke();
      ctx.font = `500 15px ${bodyFam}`;
      ctx.fillStyle = theme.textMuted;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(slide.imageLabel || 'Upload diagram or map', PDF_W / 2, boxY + boxH / 2);
    }
    });
    if (slide.imageCaption) {
      withCanvasOffset(ctx, offsets, 'image-caption', () => {
        const cb = fitTextBlock(ctx, slide.imageCaption!, 820, 26, {
          weight: '400',
          family: bodyFam,
          maxFontSize: 11.5,
          minFontSize: 9,
          maxLines: 1,
        });
        drawFittedLines(ctx, cb, PDF_W / 2, boxY + boxH + 12, theme.textMuted, {
          family: bodyFam,
          align: 'center',
        });
      });
    }
  } else if (slide.layout === 'mcq') {
    const kickerText = [`Q${slide.questionNumber ?? idx}`, slide.examTag, slide.difficulty]
      .filter(Boolean)
      .join('  ·  ');
    let contentTopY = 98;
    withCanvasOffset(ctx, offsets, 'header', () => {
      contentTopY = drawCanvasHeader(ctx, theme, kickerText, slide.title, logoImg, false, offsets);
    });
    const hasAnswerStrip = showAnswers && Boolean(slide.correctAnswer || slide.explanation);
    const bottomLimit = hasAnswerStrip ? 416 : 480;
    const availH = bottomLimit - contentTopY;

    const resolvedMcq = getResolvedMcq(slide);
    const stemText = latexToReadable(resolvedMcq.questionText);
    const stemH = Math.min(Math.max(108, availH * 0.42), 146);
    const optGapY = 14;
    const optGapX = 16;
    const optTopY = contentTopY + stemH + 14;
    const optH = Math.max(66, (bottomLimit - optTopY - optGapY) / 2);
    const optW = (856 - optGapX) / 2;

    withCanvasOffset(ctx, offsets, 'question', () => {
    drawRoundRect(ctx, 52, contentTopY, 856, stemH, 10);
    ctx.fillStyle = theme.surface;
    ctx.fill();
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = theme.surfaceBorder;
    ctx.stroke();

    const stemBlock = fitTextBlock(ctx, stemText, 816, stemH - 22, {
      weight: '500',
      family: bodyFam,
      maxFontSize: 15.5,
      minFontSize: 10.5,
      lineHeightRatio: 1.38,
    });
    drawFittedLines(ctx, stemBlock, 72, contentTopY + (stemH - stemBlock.totalHeight) / 2, theme.text, {
      weight: '500',
      family: bodyFam,
    });
    });

    const coords = [
      { x: 52, y: optTopY },
      { x: 52 + optW + optGapX, y: optTopY },
      { x: 52, y: optTopY + optH + optGapY },
      { x: 52 + optW + optGapX, y: optTopY + optH + optGapY },
    ];
    withCanvasOffset(ctx, offsets, 'options', () => {
    resolvedMcq.options.forEach((opt, oIdx) => {
      withCanvasOffset(ctx, offsets, `option-${opt.label}`, () => {
      const pos = coords[oIdx];
      const isCorrect = showAnswers && slide.correctAnswer === opt.label;
      drawRoundRect(ctx, pos.x, pos.y, optW, optH, 10);
      ctx.fillStyle = theme.surface;
      ctx.fill();
      ctx.lineWidth = isCorrect ? 2 : 0.8;
      ctx.strokeStyle = isCorrect ? theme.slideAccent : theme.surfaceBorder;
      ctx.stroke();

      ctx.font = `700 13.5px ${MONO_FAMILY}`;
      ctx.fillStyle = isCorrect ? theme.slideAccent : theme.secondaryAccent;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillText(`${opt.label}.`, pos.x + 16, pos.y + optH / 2);

      const optTextBlock = fitTextBlock(ctx, latexToReadable(opt.text), optW - 58, optH - 14, {
        weight: isCorrect ? '600' : '400',
        family: bodyFam,
        maxFontSize: 13.5,
        minFontSize: 9.5,
        lineHeightRatio: 1.3,
      });
      drawFittedLines(ctx, optTextBlock, pos.x + 42, pos.y + (optH - optTextBlock.totalHeight) / 2, theme.text, {
        weight: isCorrect ? '600' : '400',
        family: bodyFam,
      });
      });
    });
    });

    if (hasAnswerStrip) {
      withCanvasOffset(ctx, offsets, 'explanation', () => {
      const stripY = 428;
      const stripH = 56;
      drawRoundRect(ctx, 52, stripY, 856, stripH, 10);
      ctx.fillStyle = theme.calloutBg;
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = theme.calloutBorder;
      ctx.stroke();

      const ansText = slide.correctAnswer
        ? `Answer: ${slide.correctAnswer}  —  ${latexToReadable(slide.explanation || '')}`
        : latexToReadable(slide.explanation || '');
      const ansBlock = fitTextBlock(ctx, ansText, 820, stripH - 14, {
        weight: '500',
        family: bodyFam,
        maxFontSize: 11.5,
        minFontSize: 8.5,
        lineHeightRatio: 1.3,
      });
      drawFittedLines(
        ctx,
        ansBlock,
        70,
        stripY + (stripH - ansBlock.totalHeight) / 2,
        theme.calloutIsDark ? theme.calloutText : theme.text,
        { weight: '500', family: bodyFam },
      );
      });
    }
  } else if (slide.layout === 'mcq-bilingual') {
    const kickerText = [`Q${slide.questionNumber ?? idx}`, 'HI | EN', slide.examTag, slide.difficulty]
      .filter(Boolean)
      .join('  ·  ');
    let contentTopY = 98;
    withCanvasOffset(ctx, offsets, 'header', () => {
      contentTopY = drawCanvasHeader(ctx, theme, kickerText, slide.title || '', logoImg, false, offsets);
    });

    const colGap = 36;
    const colW = (856 - colGap) / 2;
    const leftX = 52;
    const rightX = 52 + colW + colGap;
    const midX = 52 + colW + colGap / 2;

    // Subtle vertical split rule
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(midX, contentTopY + 2);
    ctx.lineTo(midX, 372);
    ctx.lineWidth = 0.9;
    ctx.strokeStyle = theme.surfaceBorder;
    ctx.stroke();
    ctx.restore();

    const drawLangColumn = (
      prefix: 'hi' | 'en',
      x: number,
      langLabel: string,
      labelColor: string,
      stemRaw: string,
      optsRaw: Array<{ label: 'A' | 'B' | 'C' | 'D'; text: string }>,
    ) => {
      ctx.font = `700 9.5px ${bodyFam}`;
      ctx.fillStyle = labelColor;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(langLabel, x, contentTopY);

      withCanvasOffset(ctx, offsets, `question-${prefix}`, () => {
        const stemBlock = fitTextBlock(ctx, latexToReadable(stemRaw), colW - 4, 72, {
          weight: '600',
          family: bodyFam,
          maxFontSize: 12.2,
          minFontSize: 8.6,
          lineHeightRatio: 1.32,
        });
        drawFittedLines(ctx, stemBlock, x, contentTopY + 15, theme.text, {
          weight: '600',
          family: bodyFam,
        });
      });

      const optTopY = Math.max(contentTopY + 96, 198);
      const optGapY = 8;
      const optH = Math.max(33, (370 - optTopY - optGapY * 3) / 4);
      (['A', 'B', 'C', 'D'] as const).forEach((lbl, oIdx) => {
        withCanvasOffset(ctx, offsets, `option-${prefix}-${lbl}`, () => {
        const found = optsRaw.find((o) => o.label === lbl);
        const isCorrect = showAnswers && slide.correctAnswer === lbl;
        const y = optTopY + oIdx * (optH + optGapY);

        drawRoundRect(ctx, x, y, colW, optH, 7);
        ctx.fillStyle = theme.surface;
        ctx.fill();
        ctx.lineWidth = isCorrect ? 1.8 : 0.75;
        ctx.strokeStyle = isCorrect ? theme.slideAccent : theme.surfaceBorder;
        ctx.stroke();

        ctx.font = `700 10.5px ${MONO_FAMILY}`;
        ctx.fillStyle = isCorrect ? theme.slideAccent : theme.secondaryAccent;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${lbl}.`, x + 11, y + optH / 2);

        const optBlock = fitTextBlock(ctx, latexToReadable(found?.text || ''), colW - 38, optH - 8, {
          weight: isCorrect ? '600' : '400',
          family: bodyFam,
          maxFontSize: 10.5,
          minFontSize: 7.5,
          lineHeightRatio: 1.24,
        });
        drawFittedLines(ctx, optBlock, x + 28, y + (optH - optBlock.totalHeight) / 2, theme.text, {
          weight: isCorrect ? '600' : '400',
          family: bodyFam,
        });
        });
      });
    };

    const resolvedEnBi = getResolvedMcq(slide);
    const resolvedHiBi = getResolvedMcqHi(slide);
    const enOpts = resolvedEnBi.options;
    const hiOpts = resolvedHiBi.optionsHi.length > 0 ? resolvedHiBi.optionsHi : enOpts;
    withCanvasOffset(ctx, offsets, 'left', () =>
      drawLangColumn(
        'hi',
        leftX,
        'हिन्दी',
        theme.slideAccent,
        resolvedHiBi.questionTextHi || resolvedEnBi.questionText || slide.subtitle || '',
        hiOpts,
      ),
    );
    withCanvasOffset(ctx, offsets, 'right', () =>
      drawLangColumn(
        'en',
        rightX,
        'English',
        theme.secondaryAccent,
        resolvedEnBi.questionText || resolvedHiBi.questionTextHi || slide.subtitle || '',
        enOpts.length > 0 ? enOpts : hiOpts,
      ),
    );

    // Bottom Explanation / Live Board Work Space
    const hasAnswerStrip =
      showAnswers && Boolean(slide.correctAnswer || slide.explanation || slide.explanationHi);
    const boxY = 384;
    const boxH = 100;
    withCanvasOffset(ctx, offsets, 'explanation', () => {
    ctx.save();
    drawRoundRect(ctx, 52, boxY, 856, boxH, 9);
    ctx.fillStyle = hasAnswerStrip ? theme.calloutBg : theme.surface;
    ctx.fill();
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 1;
    ctx.strokeStyle = hasAnswerStrip ? theme.calloutBorder : theme.surfaceBorder;
    ctx.stroke();
    ctx.restore();

    if (hasAnswerStrip) {
      const expJoined = [slide.explanationHi, slide.explanation]
        .filter(Boolean)
        .map((t) => latexToReadable(t || ''))
        .join('   |   ');
      const ansText = slide.correctAnswer
        ? `Answer: ${slide.correctAnswer}${expJoined ? `  —  ${expJoined}` : ''}`
        : expJoined;
      const ansBlock = fitTextBlock(ctx, ansText, 824, 42, {
        weight: '500',
        family: bodyFam,
        maxFontSize: 10.5,
        minFontSize: 7.5,
        lineHeightRatio: 1.28,
      });
      drawFittedLines(
        ctx,
        ansBlock,
        68,
        boxY + 10,
        theme.calloutIsDark ? theme.calloutText : theme.text,
        { weight: '500', family: bodyFam },
      );
    } else {
      ctx.font = `600 9.5px ${bodyFam}`;
      ctx.fillStyle = theme.textMuted;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText('हल / Explanation Space', 68, boxY + 10);
    }

    // Subtle dotted writing guide lines
    ctx.save();
    ctx.setLineDash([2, 3]);
    ctx.lineWidth = 0.7;
    ctx.strokeStyle = hasAnswerStrip ? theme.calloutBorder : theme.surfaceBorder;
    [boxY + 58, boxY + 79].forEach((ly) => {
      ctx.beginPath();
      ctx.moveTo(68, ly);
      ctx.lineTo(892, ly);
      ctx.stroke();
    });
    ctx.restore();
    });
  } else if (slide.layout === 'mcq-bilingual-stacked') {
    const resolvedEn = getResolvedMcq(slide);
    const kickerParts = [
      `Q${slide.questionNumber ?? idx}.`,
      slide.examTag ? `[${slide.examTag}]` : '',
      slide.difficulty || '',
    ].filter(Boolean);
    const resolvedHi = getResolvedMcqHi(slide);
    const hiStem = latexToReadable(resolvedHi.questionTextHi);
    const enStem = latexToReadable(resolvedEn.questionText);
    const showBothStems =
      Boolean(hiStem) &&
      Boolean(enStem) &&
      normalizeCompareText(hiStem) !== normalizeCompareText(enStem);

    let curY = 56;
    const primaryStem = hiStem || enStem;
    const combinedLen = primaryStem.length + (showBothStems ? enStem.length : 0);

    withCanvasOffset(ctx, offsets, 'question', () => {
    withCanvasOffset(ctx, offsets, 'kicker', () => {
      ctx.font = `700 ${Math.round(10.5 * activeCanvasFontScale * 10) / 10}px ${bodyFam}`;
      ctx.fillStyle = theme.slideAccent;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(kickerParts.join('  '), 52, 34);
    });
    const hiBlock = fitTextBlock(
      ctx,
      primaryStem,
      856,
      showBothStems ? (combinedLen > 280 ? 96 : 64) : 92,
      {
        weight: '700',
        family: displayFam,
        maxFontSize: combinedLen > 280 ? 12.5 : combinedLen > 160 ? 14.5 : 16.5,
        minFontSize: 8.5,
        lineHeightRatio: 1.28,
        maxLines: 7,
      },
    );
    withCanvasOffset(ctx, offsets, 'question-hi', () => {
      drawFittedLines(ctx, hiBlock, 52, curY, theme.text, {
        weight: '700',
        family: displayFam,
      });
    });
    curY += hiBlock.totalHeight + 6;

    if (showBothStems) {
      const enBlock = fitTextBlock(ctx, enStem, 856, combinedLen > 280 ? 90 : 60, {
        weight: '600',
        family: bodyFam,
        maxFontSize: combinedLen > 280 ? 11 : combinedLen > 160 ? 12.5 : 14.5,
        minFontSize: 8,
        lineHeightRatio: 1.26,
        maxLines: 7,
      });
      withCanvasOffset(ctx, offsets, 'question-en', () => {
        drawFittedLines(ctx, enBlock, 52, curY, theme.text, {
          weight: '600',
          family: bodyFam,
        });
      });
      curY += enBlock.totalHeight + 10;
    } else {
      curY += 8;
    }
    });

    const labels = ['A', 'B', 'C', 'D'] as const;
    const optH = combinedLen > 280 ? 24 : 29;
    const optGap = combinedLen > 280 ? 4 : 5;
    withCanvasOffset(ctx, offsets, 'options', () => {
    labels.forEach((lbl) => {
      const hiOpt = latexToReadable(resolvedHi.optionsHi.find((o) => o.label === lbl)?.text || '');
      const enOpt = latexToReadable(resolvedEn.options.find((o) => o.label === lbl)?.text || '');
      const optText = joinInlineBilingualOption(hiOpt, enOpt);
      if (!optText) return;
      const isCorrect = showAnswers && slide.correctAnswer === lbl;
      const optY = curY;

      withCanvasOffset(ctx, offsets, `option-${lbl}`, () => {
      if (isCorrect) {
        drawRoundRect(ctx, 52, optY, 856, optH, 6);
        ctx.fillStyle = theme.calloutBg;
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = theme.slideAccent;
        ctx.stroke();
      }

      ctx.font = `700 ${Math.round(13 * activeCanvasFontScale * 10) / 10}px ${bodyFam}`;
      ctx.fillStyle = isCorrect ? theme.slideAccent : theme.text;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`(${lbl})`, 62, optY + optH / 2);

      const optBlock = fitTextBlock(ctx, optText, 800, optH - 4, {
        weight: isCorrect ? '600' : '400',
        family: bodyFam,
        maxFontSize: 13,
        minFontSize: 9.5,
        lineHeightRatio: 1.2,
        maxLines: 1,
      });
      drawFittedLines(
        ctx,
        optBlock,
        96,
        optY + (optH - optBlock.totalHeight) / 2,
        isCorrect && theme.calloutIsDark ? theme.calloutText : theme.text,
        { weight: isCorrect ? '600' : '400', family: bodyFam },
      );
      });
      curY += optH + optGap;
    });
    });

    // Large open solving box matching board layout
    const boxY = Math.max(curY + 12, 274);
    const boxH = Math.max(120, 486 - boxY);
    const hasAnswerStrip =
      showAnswers && Boolean(slide.correctAnswer || slide.explanation || slide.explanationHi);

    withCanvasOffset(ctx, offsets, 'explanation', () => {
    ctx.save();
    ctx.lineWidth = 1;
    ctx.strokeStyle = hasAnswerStrip ? theme.slideAccent : theme.surfaceBorder;
    ctx.strokeRect(52, boxY, 856, boxH);
    ctx.restore();

    if (hasAnswerStrip) {
      const expJoined = [slide.explanationHi, slide.explanation]
        .filter(Boolean)
        .map((t) => latexToReadable(t || ''))
        .join('   |   ');
      const ansText = slide.correctAnswer
        ? `Answer: (${slide.correctAnswer})${expJoined ? `  —  ${expJoined}` : ''}`
        : expJoined;
      const ansBlock = fitTextBlock(ctx, ansText, 824, 44, {
        weight: '500',
        family: bodyFam,
        maxFontSize: 11.5,
        minFontSize: 8.5,
        lineHeightRatio: 1.28,
        maxLines: 2,
      });
      drawFittedLines(
        ctx,
        ansBlock,
        68,
        boxY + 10,
        theme.calloutIsDark ? theme.calloutText : theme.text,
        { weight: '500', family: bodyFam },
      );
      const divY = boxY + 18 + ansBlock.totalHeight;
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 0.8;
      ctx.strokeStyle = theme.surfaceBorder;
      ctx.beginPath();
      ctx.moveTo(68, divY);
      ctx.lineTo(892, divY);
      ctx.stroke();
      ctx.restore();
    } else {
      ctx.font = `500 9.5px ${bodyFam}`;
      ctx.fillStyle = theme.textMuted;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText('हल / Solving Space', 68, boxY + 10);
    }
    });
  } else if (slide.layout === 'formula') {
    let contentTopY = 98;
    withCanvasOffset(ctx, offsets, 'header', () => {
      contentTopY = drawCanvasHeader(ctx, theme, slide.kicker || 'Key Formula', slide.title, logoImg, slide.showAccentRule, offsets);
    });
    const boxY = contentTopY + 6;
    const boxH = 122;
    withCanvasOffset(ctx, offsets, 'formula', () => {
    drawRoundRect(ctx, 52, boxY, 856, boxH, 12);
    ctx.fillStyle = theme.calloutIsDark ? theme.calloutBg : theme.surface;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = theme.calloutIsDark ? theme.calloutBorder : theme.slideAccent;
    ctx.stroke();

    const formulaStr = latexToReadable(slide.formula || '');
    const hasCap = Boolean(slide.formulaCaption);
    const formulaBlock = fitTextBlock(ctx, formulaStr, 804, hasCap ? 64 : 96, {
      weight: '700',
      family: MONO_FAMILY,
      maxFontSize: 21,
      minFontSize: 12,
      maxLines: 2,
    });
    drawFittedLines(
      ctx,
      formulaBlock,
      PDF_W / 2,
      boxY + (hasCap ? 18 + (64 - formulaBlock.totalHeight) / 2 : (boxH - formulaBlock.totalHeight) / 2),
      theme.calloutIsDark ? theme.calloutText : theme.slideAccent,
      { weight: '700', family: MONO_FAMILY, align: 'center' },
    );

    if (slide.formulaCaption) {
      const capBlock = fitTextBlock(ctx, slide.formulaCaption, 800, 28, {
        weight: '400',
        family: bodyFam,
        maxFontSize: 11,
        minFontSize: 9,
        maxLines: 1,
      });
      drawFittedLines(
        ctx,
        capBlock,
        PDF_W / 2,
        boxY + 86,
        theme.calloutIsDark ? palette.bookendMuted || theme.calloutText : theme.textMuted,
        { family: bodyFam, align: 'center' },
      );
    }
    });

    withCanvasOffset(ctx, offsets, 'bullets', () => {
    let curY = boxY + boxH + 26;
    const bullets = (slide.bullets || []).slice(0, fitMode ? 12 : 6);
    const perBulletH = bullets.length > 0 ? Math.min(54, (480 - curY) / bullets.length) : 40;
    for (const [bi, b] of bullets.entries()) {
      if (curY > 475) break;
      const bBlock = fitTextBlock(ctx, latexToReadable(b), 824, Math.max(18, perBulletH - 6), {
        weight: '400',
        family: bodyFam,
        maxFontSize: fitMode ? 12 : 13.5,
        minFontSize: 9,
        maxLines: 2,
      });
      const bulletY = curY;
      withCanvasOffset(ctx, offsets, `bullet-${bi}`, () => {
        ctx.fillStyle = theme.slideAccent;
        ctx.beginPath();
        ctx.arc(62, bulletY + 8, 3, 0, Math.PI * 2);
        ctx.fill();
        drawFittedLines(ctx, bBlock, 74, bulletY, theme.text, { family: bodyFam });
      });
      curY += Math.max(perBulletH, bBlock.totalHeight + (fitMode ? 6 : 10));
    }
    });
  } else if (slide.layout === 'worked-example') {
    let contentTopY = 98;
    withCanvasOffset(ctx, offsets, 'header', () => {
      contentTopY = drawCanvasHeader(ctx, theme, slide.kicker || 'Worked Example', slide.title, logoImg, slide.showAccentRule, offsets);
    });
    let curY = contentTopY;
    if (slide.subtitle) {
      const subBlock = fitTextBlock(ctx, slide.subtitle, 856, 36, {
        weight: '400',
        family: bodyFam,
        maxFontSize: 12.5,
        minFontSize: 9.5,
        maxLines: 2,
      });
      withCanvasOffset(ctx, offsets, 'subtitle', () => {
        drawFittedLines(ctx, subBlock, 52, curY, theme.textMuted, { family: bodyFam });
      });
      curY += subBlock.totalHeight + 12;
    }
    const bottomLimit = slide.callout ? 422 : 480;
    const steps = (slide.steps || []).slice(0, fitMode ? 8 : 4);
    const gap = 12;
    const cardH =
      steps.length > 0
        ? Math.min(84, (bottomLimit - curY - gap * (steps.length - 1)) / steps.length)
        : 70;
    withCanvasOffset(ctx, offsets, 'steps', () => {
    steps.forEach((st, stIdx) => {
      const stepY = curY;
      withCanvasOffset(ctx, offsets, `step-${stIdx}`, () => {
      drawRoundRect(ctx, 52, stepY, 856, cardH, 10);
      ctx.fillStyle = theme.surface;
      ctx.fill();
      ctx.lineWidth = 0.8;
      ctx.strokeStyle = theme.surfaceBorder;
      ctx.stroke();

      const hb = fitTextBlock(ctx, `Step ${stIdx + 1} · ${st.stepTitle}`, 816, 18, {
        weight: '700',
        family: bodyFam,
        maxFontSize: 11.5,
        minFontSize: 9,
        maxLines: 1,
      });
      drawFittedLines(ctx, hb, 72, stepY + 10, theme.slideAccent, { weight: '700', family: bodyFam });

      const bodyText = `${latexToReadable(st.content)}${st.formula ? `   |   ${latexToReadable(st.formula)}` : ''}`;
      const bb = fitTextBlock(ctx, bodyText, 816, Math.max(20, cardH - 34), {
        weight: '400',
        family: bodyFam,
        maxFontSize: 11.5,
        minFontSize: 9,
        maxLines: 2,
      });
      drawFittedLines(ctx, bb, 72, stepY + 29, theme.text, { family: bodyFam });
      });
      curY += cardH + gap;
    });
    });
    if (slide.callout) {
      withCanvasOffset(ctx, offsets, 'callout', () => {
      drawRoundRect(ctx, 52, 430, 856, 52, 10);
      ctx.fillStyle = theme.calloutBg;
      ctx.fill();
      if (palette.isDark) {
        ctx.lineWidth = 1;
        ctx.strokeStyle = theme.calloutBorder;
        ctx.stroke();
      }
      const cb = fitTextBlock(ctx, latexToReadable(slide.callout), 818, 38, {
        weight: '600',
        family: bodyFam,
        maxFontSize: 11.5,
        minFontSize: 9,
        maxLines: 2,
      });
      drawFittedLines(ctx, cb, 72, 430 + (52 - cb.totalHeight) / 2, theme.calloutText, {
        weight: '600',
        family: bodyFam,
      });
      });
    }
  } else {
    // Concept / Standard Information / Summary
    let contentTopY = 98;
    withCanvasOffset(ctx, offsets, 'header', () => {
      contentTopY = drawCanvasHeader(
        ctx,
        theme,
        slide.kicker || (slide.layout === 'summary' ? 'Session Recap' : deck.subject),
        slide.title,
        logoImg,
        slide.showAccentRule,
        offsets,
      );
    });
    let curY = contentTopY + 4;
    if (slide.subtitle) {
      const subBlock = fitTextBlock(ctx, slide.subtitle, 856, 40, {
        weight: '400',
        family: bodyFam,
        maxFontSize: 13.5,
        minFontSize: 10,
        maxLines: 2,
      });
      withCanvasOffset(ctx, offsets, 'subtitle', () => {
        drawFittedLines(ctx, subBlock, 52, curY, theme.textMuted, { family: bodyFam });
      });
      curY += subBlock.totalHeight + 16;
    }
    const bottomLimit = slide.callout ? 414 : 478;
    const bullets = (slide.bullets || []).slice(0, fitMode ? 16 : 8);
    const perBulletH = bullets.length > 0 ? Math.min(56, (bottomLimit - curY) / bullets.length) : 40;
    withCanvasOffset(ctx, offsets, 'bullets', () => {
    for (const [bi, b] of bullets.entries()) {
      if (curY > bottomLimit - 8) break;
      const bb = fitTextBlock(ctx, latexToReadable(b), 824, Math.max(16, perBulletH - 4), {
        weight: '400',
        family: bodyFam,
        maxFontSize: fitMode ? 12 : 14.5,
        minFontSize: 8.8,
        lineHeightRatio: fitMode ? 1.24 : 1.34,
        maxLines: fitMode ? 2 : 3,
      });
      const bulletY = curY;
      withCanvasOffset(ctx, offsets, `bullet-${bi}`, () => {
        ctx.fillStyle = theme.slideAccent;
        ctx.beginPath();
        ctx.arc(62, bulletY + 9, 3.2, 0, Math.PI * 2);
        ctx.fill();
        drawFittedLines(ctx, bb, 75, bulletY, theme.text, { family: bodyFam });
      });
      curY += Math.max(perBulletH, bb.totalHeight + (fitMode ? 5 : 10));
    }
    });
    if (slide.callout) {
      withCanvasOffset(ctx, offsets, 'callout', () => {
      drawRoundRect(ctx, 52, 424, 856, 56, 10);
      ctx.fillStyle = theme.calloutBg;
      ctx.fill();
      if (palette.isDark) {
        ctx.lineWidth = 1;
        ctx.strokeStyle = theme.calloutBorder;
        ctx.stroke();
      }
      const cb = fitTextBlock(ctx, latexToReadable(slide.callout), 818, 42, {
        weight: '500',
        family: bodyFam,
        maxFontSize: 12,
        minFontSize: 9,
        maxLines: 2,
      });
      drawFittedLines(ctx, cb, 72, 424 + (56 - cb.totalHeight) / 2, theme.calloutText, {
        weight: '500',
        family: bodyFam,
      });
      });
    }
  }

  // Render floating image overlays on top of ANY slide layout
  if (slide.imageOverlays && slide.imageOverlays.length > 0) {
    slide.imageOverlays.forEach((ov, oIdx) => {
      const img = overlayImgs[oIdx];
      if (!img) return;
      const ox = (ov.x / 100) * PDF_W;
      const oy = (ov.y / 100) * PDF_H;
      const ow = (ov.width / 100) * PDF_W;
      const oh = (ov.height / 100) * PDF_H;
      const r = ov.borderRadius ?? 6;
      ctx.save();
      ctx.globalAlpha = ov.opacity ?? 1;
      if (ov.shadow) {
        ctx.shadowColor = 'rgba(15,23,42,0.28)';
        ctx.shadowBlur = 14;
        ctx.shadowOffsetY = 5;
      }
      drawRoundedRectPath(ctx, ox, oy, ow, oh, r);
      ctx.fillStyle = 'rgba(255,255,255,0.001)';
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.save();
      drawRoundedRectPath(ctx, ox, oy, ow, oh, r);
      ctx.clip();
      drawContainedImage(ctx, img, ox, oy, ow, oh, ov.fit === 'cover' ? 'cover' : 'contain');
      if (ov.caption) {
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.fillRect(ox, oy + oh - 18, ow, 18);
        ctx.fillStyle = '#1E293B';
        ctx.font = `500 9.5px ${bodyFam}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(ov.caption, ox + ow / 2, oy + oh - 9, ow - 10);
      }
      ctx.restore();
      if (ov.border) {
        drawRoundedRectPath(ctx, ox, oy, ow, oh, r);
        ctx.strokeStyle = 'rgba(15,23,42,0.28)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      ctx.restore();
    });
  }

  if (!hideFooterOnBookend) {
    withCanvasOffset(ctx, offsets, 'footer', () => {
      ctx.strokeStyle = theme.isBookend ? '#4A3127' : theme.surfaceBorder;
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.moveTo(0, 496);
      ctx.lineTo(PDF_W, 496);
      ctx.stroke();

      ctx.font = `400 10px ${bodyFam}`;
      ctx.fillStyle = theme.textMuted;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      const canvasFooter = [footerText || instituteName, classLabel].filter(Boolean).join('  ·  ');
      if (canvasFooter) {
        ctx.fillText(canvasFooter, 52, 518, 760);
      }

      ctx.font = `500 10px ${MONO_FAMILY}`;
      ctx.textAlign = 'right';
      ctx.fillText(`${idx + 1} / ${total}`, PDF_W - 52, 518);
    });
  }

  ctx.restore();
}

async function waitForExportFonts(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  try {
    await Promise.race([
      Promise.all([
        document.fonts.ready,
        document.fonts.load('400 16px "Poppins"'),
        document.fonts.load('500 16px "Poppins"'),
        document.fonts.load('600 16px "Poppins"'),
        document.fonts.load('700 24px "Poppins"'),
        document.fonts.load('800 24px "Poppins"'),
        document.fonts.load('400 16px "Noto Sans Devanagari"'),
        document.fonts.load('600 16px "Noto Sans Devanagari"'),
      ]),
      new Promise((resolve) => window.setTimeout(resolve, 3500)),
    ]);
  } catch {
    // Proceed with available fonts
  }
}

export const PDF_EXPORT_DPI = 320;
// Logical 16:9 slide (960 × 540 pt) rendered at 4267 × 2400 px (browser-safe 320 DPI for 13.33 × 7.5 in)
export const PDF_EXPORT_SCALE = PDF_EXPORT_DPI / 72;
export const PDF_PAGE_WIDTH_CM = 140;
export const PDF_PAGE_HEIGHT_CM = 78;

function setJsPdfFillHex(doc: jsPDF, hex: string, fallback = 'FFFFFF'): void {
  const cleaned = cleanHex(hex || '');
  const safe = /^[0-9A-F]{6}$/.test(cleaned) ? cleaned : fallback;
  doc.setFillColor(
    parseInt(safe.slice(0, 2), 16),
    parseInt(safe.slice(2, 4), 16),
    parseInt(safe.slice(4, 6), 16),
  );
}

export async function downloadPdf(deck: GeneratedDeck, showAnswers = true): Promise<void> {
  await waitForExportFonts();

  const scale = PDF_EXPORT_SCALE;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(PDF_W * scale); // 4267 px (crisp browser-safe raster)
  canvas.height = Math.round(PDF_H * scale); // 2400 px (crisp browser-safe raster)
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize PDF canvas renderer.');
  }

  const exportSlides = await preEnhanceSlides(prepareSlidesForExport(deck.slides, showAnswers));
  const logoImg = await loadImageSafe(deck.brandKit.logoDataUrl);
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'cm',
    format: [PDF_PAGE_WIDTH_CM, PDF_PAGE_HEIGHT_CM],
    compress: true,
  });

  // Fit 16:9 slide cleanly inside 140 × 78 cm with zero distortion
  const slideAspect = PDF_W / PDF_H;
  const pageAspect = PDF_PAGE_WIDTH_CM / PDF_PAGE_HEIGHT_CM;
  const fitW = pageAspect >= slideAspect ? slideAspect * PDF_PAGE_HEIGHT_CM : PDF_PAGE_WIDTH_CM;
  const fitH = pageAspect >= slideAspect ? PDF_PAGE_HEIGHT_CM : PDF_PAGE_WIDTH_CM / slideAspect;
  const offsetX = (PDF_PAGE_WIDTH_CM - fitW) / 2;
  const offsetY = (PDF_PAGE_HEIGHT_CM - fitH) / 2;

  const total = exportSlides.length;
  for (let idx = 0; idx < total; idx += 1) {
    if (idx > 0) doc.addPage([PDF_PAGE_WIDTH_CM, PDF_PAGE_HEIGHT_CM], 'landscape');
    const slide = exportSlides[idx];
    const theme = resolveSlideTheme(deck.brandKit.palette, slide, idx);

    // Fill the entire 140 × 78 cm page with the slide background so the tiny margin blends seamlessly
    setJsPdfFillHex(doc, theme.bg);
    doc.rect(0, 0, PDF_PAGE_WIDTH_CM, PDF_PAGE_HEIGHT_CM, 'F');
    if (theme.showTopRule) {
      setJsPdfFillHex(doc, theme.slideAccent);
      doc.rect(0, 0, PDF_PAGE_WIDTH_CM, (5 / PDF_H) * fitH, 'F');
    }

    const slideImg = await loadImageSafe(slide.imageDataUrl);
    const overlayImgs =
      slide.imageOverlays && slide.imageOverlays.length > 0
        ? await Promise.all(slide.imageOverlays.map((ov) => loadImageSafe(ov.dataUrl)))
        : [];
    renderSlideToCanvas(ctx, slide, idx, total, deck, logoImg, slideImg, showAnswers, scale, overlayImgs);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.94);
    doc.addImage(dataUrl, 'JPEG', offsetX, offsetY, fitW, fitH, undefined, 'FAST');
  }

  const suffix = showAnswers ? '-140x78cm' : '-questions-140x78cm';
  doc.save(`${slugify(deck.title)}${suffix}.pdf`);
}

/**
 * Exports a single slide at exact 4K 3840 × 2160 px PNG resolution per blueprint spec.
 */
export async function downloadSlide4kPng(
  deck: GeneratedDeck,
  slideIndex = 0,
  showAnswers = true,
): Promise<void> {
  await waitForExportFonts();
  const safeIdx = Math.max(0, Math.min(slideIndex, deck.slides.length - 1));
  const slide = deck.slides[safeIdx];
  const scale = 4; // 960×4 = 3840, 540×4 = 2160 (exact 4K 16:9)

  const canvas = document.createElement('canvas');
  canvas.width = PDF_W * scale;
  canvas.height = PDF_H * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not initialize 4K canvas renderer.');

  const [enhancedSlide] = await preEnhanceSlides([slide]);
  const logoImg = await loadImageSafe(deck.brandKit.logoDataUrl);
  const slideImg = await loadImageSafe(enhancedSlide.imageDataUrl);
  const overlayImgs =
    enhancedSlide.imageOverlays && enhancedSlide.imageOverlays.length > 0
      ? await Promise.all(enhancedSlide.imageOverlays.map((ov) => loadImageSafe(ov.dataUrl)))
      : [];
  renderSlideToCanvas(
    ctx,
    enhancedSlide,
    safeIdx,
    deck.slides.length,
    deck,
    logoImg,
    slideImg,
    showAnswers,
    scale,
    overlayImgs,
  );

  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slugify(deck.title)}-slide-${safeIdx + 1}-4k.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 'image/png');
}

function escapeXml(str = ''): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Exports a crisp 1920 × 1080 vector SVG slide preserving editable <text> nodes.
 */
export function generateSlideSvg(
  deck: GeneratedDeck,
  slideIndex = 0,
): string {
  const safeIdx = Math.max(0, Math.min(slideIndex, deck.slides.length - 1));
  const slide = deck.slides[safeIdx];
  const { palette, instituteName, classLabel, footerText } = deck.brandKit;
  const theme = resolveSlideTheme(palette, slide, safeIdx);
  const displayFam = escapeXml(theme.displayFont);
  const bodyFam = escapeXml(theme.bodyFont);
  const motif =
    theme.motifStyle === 'tribal-geometric'
      ? `<g transform="translate(1560 720)" opacity="${theme.isBookend ? '0.1' : '0.07'}" fill="none" stroke="${theme.isBookend ? theme.text : theme.slideAccent}" stroke-width="2">
          <path d="M180 360L360 180V360H180Z"/>
          <path d="M236 360L360 236M124 360L360 124"/>
          <path d="M270 270L300 240L330 270L300 300Z"/>
          <path d="M214 326L244 296L274 326L244 356Z"/>
        </g>`
      : '';

  let body = '';
  if (slide.layout === 'title' || slide.layout === 'section' || slide.layout === 'closing') {
    const centered = slide.layout !== 'title';
    const x = centered ? 960 : 112;
    const anchor = centered ? 'middle' : 'start';
    body = `
      ${slide.kicker ? `<text x="${x}" y="${centered ? 420 : 380}" text-anchor="${anchor}" font-family="${bodyFam}" font-size="24" font-weight="600" fill="${theme.slideAccent}">${escapeXml(slide.kicker)}</text>` : ''}
      <text x="${x}" y="${centered ? 510 : 480}" text-anchor="${anchor}" font-family="${displayFam}" font-size="80" font-weight="700" fill="${theme.text}">${escapeXml(slide.title)}</text>
      ${slide.subtitle ? `<text x="${x}" y="${centered ? 590 : 570}" text-anchor="${anchor}" font-family="${bodyFam}" font-size="32" fill="${theme.textMuted}">${escapeXml(slide.subtitle)}</text>` : ''}
      <rect x="${centered ? 904 : 112}" y="${centered ? 340 : 650}" width="112" height="7" rx="3.5" fill="${theme.slideAccent}"/>
    `;
  } else if (slide.layout === 'chart' && slide.chartData) {
    const ch = slide.chartData;
    const series = ch.series.slice(0, 8);
    const maxVal = Math.max(1, ...series.map((d) => Math.max(0, d.value)));
    const slotW = 1520 / Math.max(1, series.length);
    const barW = Math.min(130, slotW * 0.56);
    const unit = ch.unit || '';
    const bars = series
      .map((d, idx) => {
        const x = 200 + idx * slotW + (slotW - barW) / 2;
        const h = Math.max(12, (Math.max(0, d.value) / maxVal) * 460);
        const y = 780 - h;
        const fill = idx % 2 === 0 ? palette.primary : palette.accent;
        return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="10" fill="${fill}"/>
          <text x="${(x + barW / 2).toFixed(1)}" y="${(y - 16).toFixed(1)}" text-anchor="middle" font-family="${bodyFam}" font-size="24" font-weight="700" fill="${theme.text}">${escapeXml(`${d.value}${unit}`)}</text>
          <text x="${(x + barW / 2).toFixed(1)}" y="828" text-anchor="middle" font-family="${bodyFam}" font-size="22" fill="${theme.textMuted}">${escapeXml(d.label)}</text>`;
      })
      .join('\n');
    body = `
      ${slide.kicker ? `<text x="104" y="88" font-family="${bodyFam}" font-size="22" font-weight="600" fill="${theme.slideAccent}">${escapeXml(slide.kicker)}</text>` : ''}
      <text x="104" y="148" font-family="${displayFam}" font-size="48" font-weight="700" fill="${theme.text}">${escapeXml(slide.title)}</text>
      <rect x="104" y="220" width="1712" height="660" rx="24" fill="${theme.surface}" stroke="${theme.surfaceBorder}" stroke-width="1.5"/>
      <line x1="168" y1="780" x2="1752" y2="780" stroke="${theme.surfaceBorder}" stroke-width="2"/>
      ${bars}
      ${ch.sourceNote ? `<text x="104" y="924" font-family="${bodyFam}" font-size="20" fill="${theme.textMuted}">${escapeXml(ch.sourceNote)}</text>` : ''}
      <line x1="0" y1="992" x2="1920" y2="992" stroke="${theme.surfaceBorder}" stroke-width="1.5"/>
      <text x="104" y="1038" font-family="${bodyFam}" font-size="20" fill="${theme.textMuted}">${escapeXml([footerText || instituteName, classLabel].filter(Boolean).join('  ·  '))}</text>
      <text x="1816" y="1038" text-anchor="end" font-family="${bodyFam}" font-size="20" fill="${theme.textMuted}">${safeIdx + 1} / ${deck.slides.length}</text>
    `;
  } else if (slide.layout === 'labeled-diagram') {
    const diag = slide.diagramData || { pins: [], arrows: [], legend: [] };
    const sx = 104;
    const sy = 192;
    const sw = 1712;
    const sh = 760;
    const toX = (p: number) => sx + (p / 100) * sw;
    const toY = (p: number) => sy + (p / 100) * sh;
    const showLabels = diag.showLabels !== false;
    const showNums = diag.showPinNumbers !== false;
    const pinsSvg = (diag.pins || [])
      .map((pin) => {
        const px = toX(pin.x);
        const py = toY(pin.y);
        const lx = toX(typeof pin.labelX === 'number' ? pin.labelX : pin.x < 50 ? 13 : 87);
        const ly = toY(typeof pin.labelY === 'number' ? pin.labelY : pin.y);
        const col = pin.color || theme.slideAccent || '#2563EB';
        return `
          ${showLabels && diag.showLeaderLines !== false ? `<line x1="${px}" y1="${py}" x2="${lx}" y2="${ly}" stroke="${col}" stroke-width="2.5" stroke-dasharray="8 6"/>` : ''}
          <circle cx="${px}" cy="${py}" r="18" fill="${col}" stroke="#FFFFFF" stroke-width="3.5"/>
          ${showNums ? `<text x="${px}" y="${py + 7}" text-anchor="middle" font-family="${bodyFam}" font-size="18" font-weight="700" fill="#FFFFFF">${pin.number}</text>` : ''}
          ${showLabels ? `<rect x="${lx - 135}" y="${ly - 28}" width="270" height="56" rx="10" fill="#FFFFFF" stroke="${col}" stroke-width="2"/><text x="${lx}" y="${ly + 8}" text-anchor="middle" font-family="${bodyFam}" font-size="20" font-weight="600" fill="#0F172A">${escapeXml(`${showNums ? `${pin.number}. ` : ''}${pin.label}`)}</text>` : ''}
        `;
      })
      .join('\n');
    body = `
      ${slide.kicker ? `<text x="104" y="88" font-family="${bodyFam}" font-size="22" font-weight="600" fill="${theme.slideAccent}">${escapeXml(slide.kicker)}</text>` : ''}
      <text x="104" y="148" font-family="${displayFam}" font-size="48" font-weight="700" fill="${theme.text}">${escapeXml(slide.title)}</text>
      <rect x="${sx}" y="${sy}" width="${sw}" height="${sh}" rx="18" fill="#FFFFFF" stroke="${theme.surfaceBorder}" stroke-width="2"/>
      ${slide.imageDataUrl && diag.backgroundMode !== 'vector' ? `<image href="${slide.imageDataUrl}" x="${sx + 240}" y="${sy + 14}" width="${sw - 480}" height="${sh - 28}" preserveAspectRatio="xMidYMid meet"/>` : ''}
      ${pinsSvg}
      <line x1="0" y1="992" x2="1920" y2="992" stroke="${theme.surfaceBorder}" stroke-width="1.5"/>
      <text x="104" y="1038" font-family="${bodyFam}" font-size="20" fill="${theme.textMuted}">${escapeXml([footerText || instituteName, classLabel].filter(Boolean).join('  ·  '))}</text>
      <text x="1816" y="1038" text-anchor="end" font-family="${bodyFam}" font-size="20" fill="${theme.textMuted}">${safeIdx + 1} / ${deck.slides.length}</text>
    `;
  } else if (slide.layout === 'mindmap' && slide.mindmapData) {
    const mm = slide.mindmapData;
    const branches = (mm.branches || []).slice(0, 6);
    const isTree = mm.style === 'tree';
    let nodesSvg = '';
    if (isTree && branches.length > 0) {
      const cardW = (1712 - 28 * (branches.length - 1)) / branches.length;
      const centers = branches.map((_, i) => 104 + i * (cardW + 28) + cardW / 2);
      nodesSvg = `
        <rect x="660" y="210" width="600" height="106" rx="18" fill="${theme.slideAccent}"/>
        <text x="960" y="${mm.subtitle ? '258' : '274'}" text-anchor="middle" font-family="${displayFam}" font-size="30" font-weight="700" fill="#FFFFFF">${escapeXml(mm.center || slide.title)}</text>
        ${mm.subtitle ? `<text x="960" y="294" text-anchor="middle" font-family="${bodyFam}" font-size="20" fill="#FFFFFF" opacity="0.9">${escapeXml(mm.subtitle)}</text>` : ''}
        <line x1="960" y1="316" x2="960" y2="364" stroke="${theme.slideAccent}" stroke-width="4"/>
        ${branches.length > 1 ? `<line x1="${centers[0]}" y1="364" x2="${centers[centers.length - 1]}" y2="364" stroke="${theme.surfaceBorder}" stroke-width="4"/>` : ''}
        ${branches
          .map((br, bIdx) => {
            const cx = 104 + bIdx * (cardW + 28);
            const col = br.accent === 'secondary' || (br.accent !== 'primary' && bIdx % 2 === 1) ? theme.secondaryAccent : theme.slideAccent;
            const childLines = (br.children || [])
              .slice(0, 4)
              .map((ch, cIdx) => `<text x="${cx + 22}" y="${516 + cIdx * 42}" font-family="${bodyFam}" font-size="21" fill="${theme.text}">• ${escapeXml(ch)}</text>`)
              .join('\n');
            return `<line x1="${centers[bIdx]}" y1="364" x2="${centers[bIdx]}" y2="410" stroke="${col}" stroke-width="4"/>
              <rect x="${cx}" y="410" width="${cardW}" height="520" rx="18" fill="${theme.surface}" stroke="${theme.surfaceBorder}" stroke-width="1.5"/>
              <rect x="${cx + 16}" y="424" width="${cardW - 32}" height="7" rx="3.5" fill="${col}"/>
              <text x="${cx + 22}" y="468" font-family="${displayFam}" font-size="25" font-weight="700" fill="${col}">${escapeXml(br.title)}</text>
              ${childLines}`;
          })
          .join('\n')}
      `;
    } else if (branches.length > 0) {
      const leftCount = Math.ceil(branches.length / 2);
      const leftList = branches.slice(0, leftCount).map((b, i) => ({ b, idx: i }));
      const rightList = branches.slice(leftCount).map((b, i) => ({ b, idx: leftCount + i }));
      const drawSideSvg = (list: Array<{ b: (typeof branches)[number]; idx: number }>, x: number, isLeft: boolean) => {
        if (list.length === 0) return '';
        const cardH = (710 - 24 * (list.length - 1)) / list.length;
        return list
          .map(({ b, idx: bIdx }, i) => {
            const cy = 225 + i * (cardH + 24);
            const midCardY = cy + cardH / 2;
            const col = b.accent === 'secondary' || (b.accent !== 'primary' && bIdx % 2 === 1) ? theme.secondaryAccent : theme.slideAccent;
            const path = isLeft
              ? `M 760 580 C 700 580, 680 ${midCardY}, 624 ${midCardY}`
              : `M 1160 580 C 1220 580, 1240 ${midCardY}, 1296 ${midCardY}`;
            const childText = (b.children || [])
              .slice(0, 3)
              .map((ch, cIdx) => `<text x="${x + 34}" y="${cy + 90 + cIdx * 36}" font-family="${bodyFam}" font-size="21" fill="${theme.text}">• ${escapeXml(ch)}</text>`)
              .join('\n');
            return `<path d="${path}" fill="none" stroke="${col}" stroke-width="4" stroke-opacity="0.7"/>
              <rect x="${x}" y="${cy}" width="520" height="${cardH}" rx="18" fill="${theme.surface}" stroke="${theme.surfaceBorder}" stroke-width="1.5"/>
              <circle cx="${x + 24}" cy="${cy + 40}" r="6" fill="${col}"/>
              <text x="${x + 42}" y="${cy + 48}" font-family="${displayFam}" font-size="25" font-weight="700" fill="${col}">${escapeXml(b.title)}</text>
              ${childText}`;
          })
          .join('\n');
      };
      nodesSvg = `
        ${drawSideSvg(leftList, 104, true)}
        ${drawSideSvg(rightList, 1296, false)}
        <rect x="760" y="485" width="400" height="190" rx="26" fill="${theme.slideAccent}"/>
        <text x="960" y="${mm.subtitle ? '568' : '590'}" text-anchor="middle" font-family="${displayFam}" font-size="30" font-weight="700" fill="#FFFFFF">${escapeXml(mm.center || slide.title)}</text>
        ${mm.subtitle ? `<text x="960" y="616" text-anchor="middle" font-family="${bodyFam}" font-size="20" fill="#FFFFFF" opacity="0.9">${escapeXml(mm.subtitle)}</text>` : ''}
      `;
    }
    body = `
      ${slide.kicker ? `<text x="104" y="88" font-family="${bodyFam}" font-size="22" font-weight="600" fill="${theme.slideAccent}">${escapeXml(slide.kicker)}</text>` : ''}
      <text x="104" y="148" font-family="${displayFam}" font-size="48" font-weight="700" fill="${theme.text}">${escapeXml(slide.title)}</text>
      ${nodesSvg}
      <line x1="0" y1="992" x2="1920" y2="992" stroke="${theme.surfaceBorder}" stroke-width="1.5"/>
      <text x="104" y="1038" font-family="${bodyFam}" font-size="20" fill="${theme.textMuted}">${escapeXml([footerText || instituteName, classLabel].filter(Boolean).join('  ·  '))}</text>
      <text x="1816" y="1038" text-anchor="end" font-family="${bodyFam}" font-size="20" fill="${theme.textMuted}">${safeIdx + 1} / ${deck.slides.length}</text>
    `;
  } else {
    body = `
      ${slide.kicker ? `<text x="104" y="88" font-family="${bodyFam}" font-size="22" font-weight="600" fill="${theme.slideAccent}">${escapeXml(slide.kicker)}</text>` : ''}
      <text x="104" y="148" font-family="${displayFam}" font-size="48" font-weight="700" fill="${theme.text}">${escapeXml(slide.title)}</text>
      ${slide.showAccentRule ? `<rect x="104" y="172" width="84" height="5" rx="2.5" fill="${theme.slideAccent}"/>` : ''}
      ${(slide.bullets || []).slice(0, 6).map((b, i) => `<circle cx="118" cy="${262 + i * 74}" r="6" fill="${theme.slideAccent}"/><text x="142" y="${272 + i * 74}" font-family="${bodyFam}" font-size="30" fill="${theme.text}">${escapeXml(b)}</text>`).join('\n')}
      ${slide.quoteText ? `<text x="960" y="520" text-anchor="middle" font-family="${displayFam}" font-size="48" font-weight="700" fill="${theme.text}">${escapeXml(slide.quoteText)}</text>` : ''}
      ${slide.callout ? `<rect x="104" y="846" width="1712" height="112" rx="18" fill="${theme.calloutBg}"${palette.isDark ? ` stroke="${theme.calloutBorder}" stroke-width="2"` : ''}/><text x="144" y="914" font-family="${bodyFam}" font-size="26" font-weight="500" fill="${theme.calloutText}">${escapeXml(slide.callout)}</text>` : ''}
      <line x1="0" y1="992" x2="1920" y2="992" stroke="${theme.surfaceBorder}" stroke-width="1.5"/>
      <text x="104" y="1038" font-family="${bodyFam}" font-size="20" fill="${theme.textMuted}">${escapeXml([footerText || instituteName, classLabel].filter(Boolean).join('  ·  '))}</text>
      <text x="1816" y="1038" text-anchor="end" font-family="${bodyFam}" font-size="20" fill="${theme.textMuted}">${safeIdx + 1} / ${deck.slides.length}</text>
    `;
  }

  const overlaySvg = (slide.imageOverlays || [])
    .map((ov) => {
      const ox = (ov.x / 100) * 1920;
      const oy = (ov.y / 100) * 1080;
      const ow = (ov.width / 100) * 1920;
      const oh = (ov.height / 100) * 1080;
      const par = ov.fit === 'cover' ? 'xMidYMid slice' : 'xMidYMid meet';
      return `<image href="${ov.dataUrl}" x="${ox}" y="${oy}" width="${ow}" height="${oh}" opacity="${ov.opacity ?? 1}" preserveAspectRatio="${par}"/>`;
    })
    .join('\n  ');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080">
  <rect width="1920" height="1080" fill="${theme.bg}"/>
  ${theme.showTopRule ? `<rect width="1920" height="10" fill="${theme.slideAccent}"/>` : ''}
  ${motif}
  ${body}
  ${overlaySvg}
</svg>`;
}

export function downloadSlideSvg(deck: GeneratedDeck, slideIndex = 0): void {
  const safeIdx = Math.max(0, Math.min(slideIndex, deck.slides.length - 1));
  const svg = generateSlideSvg(deck, safeIdx);
  downloadTextFile(`${slugify(deck.title)}-slide-${safeIdx + 1}.svg`, svg, 'image/svg+xml');
}

export function downloadTextFile(filename: string, content: string, mimeType = 'text/plain') {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
