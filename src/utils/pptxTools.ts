import JSZip from 'jszip';
import { BrandKit, GeneratedDeck, Slide } from '../types/deck';

const WIDE_SLIDE_EMU = 12192000;
const DEFAULT_SLIDE_HEIGHT_EMU = 6858000;

export interface SlideEditabilityMetrics {
  number: number;
  path: string;
  words: number;
  textBoxes: number;
  shapes: number;
  nativeTables: number;
  nativeCharts: number;
  images: number;
  hasMaster: boolean;
  titlePlaceholder: boolean;
  wrapNoneCount: number;
  shrinkAutofitCount: number;
  likelyFlattened: boolean;
}

export interface PptxAuditCheck {
  id: string;
  passed: boolean;
  label: string;
  detail: string;
}

export interface PptxAuditReport {
  slideCount: number;
  totalWords: number;
  totalTextBoxes: number;
  nonTextShapes: number;
  totalNativeTables: number;
  totalNativeCharts: number;
  totalImages: number;
  uniqueLayouts: number;
  uniqueMasters: number;
  likelyFlattenedSlides: number;
  titlePlaceholderSlides: number;
  wrapNonePct: number;
  shrinkAutofitBoxes: number;
  peiScore: number;
  peiBreakdown: {
    nonFlattening: number;
    modularStructure: number;
    tablesAndCharts: number;
    themeAndReflow: number;
  };
  generatorApplication: string;
  checks: PptxAuditCheck[];
  slides: SlideEditabilityMetrics[];
}

export interface ImportedPptxResult {
  deck: GeneratedDeck;
  audit: PptxAuditReport;
  flattenedSlideIndices: number[];
}

function decodeXml(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    });
}

function resolveTarget(ownerPart: string, target: string): string {
  if (!target) return '';
  if (target.startsWith('/')) return target.slice(1);
  const idx = ownerPart.lastIndexOf('/');
  const prefix = idx >= 0 ? ownerPart.slice(0, idx + 1) : '';
  const out: string[] = [];
  for (const seg of (prefix + target).split('/')) {
    if (seg === '..') out.pop();
    else if (seg !== '' && seg !== '.') out.push(seg);
  }
  return out.join('/');
}

function relsPathFor(partPath: string): string {
  const idx = partPath.lastIndexOf('/');
  const dir = idx >= 0 ? partPath.slice(0, idx + 1) : '';
  const name = idx >= 0 ? partPath.slice(idx + 1) : partPath;
  return `${dir}_rels/${name}.rels`;
}

interface OoxmlRel {
  id: string;
  type: string;
  target: string;
  external: boolean;
}

function parseRels(xml: string): OoxmlRel[] {
  const rels: OoxmlRel[] = [];
  for (const m of xml.matchAll(/<Relationship\b[^>]*>/g)) {
    const raw = m[0];
    const getAttr = (k: string) =>
      raw.match(new RegExp(`\\b${k}\\s*=\\s*"([^"]*)"`))?.[1] ?? '';
    rels.push({
      id: getAttr('Id'),
      type: getAttr('Type'),
      target: decodeXml(getAttr('Target')),
      external: /TargetMode="External"/.test(raw),
    });
  }
  return rels;
}

function extractParagraphs(xmlBlock: string): string[] {
  const paragraphs: string[] = [];
  for (const p of xmlBlock.matchAll(/<a:p\b[^>]*>([\s\S]*?)<\/a:p>/g)) {
    const parts: string[] = [];
    for (const t of p[1].matchAll(/<a:t\b[^>]*>([\s\S]*?)<\/a:t>/g)) {
      parts.push(decodeXml(t[1]));
    }
    const line = parts.join('').replace(/\s+/g, ' ').trim();
    if (line) paragraphs.push(line);
  }
  return paragraphs;
}

function extractPlainText(xmlBlock: string): string {
  return extractParagraphs(xmlBlock).join(' ');
}

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function guessMimeFromPath(filePath: string): 'image/png' | 'image/jpeg' | 'image/webp' {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  return 'image/png';
}

/**
 * Inspects any .pptx binary buffer using OOXML structural rules inspired by
 * Lugier/pptx-editability-benchmark (OOXML-PEI) & Changhooo/ppt-image-redraw-skill.
 */
export async function analyzePptxBuffer(
  buffer: ArrayBuffer | Uint8Array,
): Promise<PptxAuditReport> {
  const zip = await JSZip.loadAsync(buffer);
  if (!zip.file('ppt/presentation.xml') || !zip.file('[Content_Types].xml')) {
    throw new Error('Selected file is not a valid .pptx OpenXML presentation.');
  }

  const readText = async (p: string) => (await zip.file(p)?.async('string')) ?? '';
  const presXml = await readText('ppt/presentation.xml');
  const presRels = parseRels(await readText('ppt/_rels/presentation.xml.rels'));
  const relById = new Map(presRels.map((r) => [r.id, r]));

  const slideOrder: string[] = [];
  const sldIdLst = presXml.match(/<p:sldIdLst\b[\s\S]*?<\/p:sldIdLst>/)?.[0] ?? '';
  for (const m of sldIdLst.matchAll(/<p:sldId\b[^>]*>/g)) {
    const rId = m[0].match(/\br:id="([^"]*)"/)?.[1];
    const rel = rId ? relById.get(rId) : undefined;
    if (rel && !rel.external) {
      const target = resolveTarget('ppt/presentation.xml', rel.target);
      if (zip.file(target) && !slideOrder.includes(target)) slideOrder.push(target);
    }
  }
  if (slideOrder.length === 0) {
    Object.keys(zip.files)
      .filter((p) => !zip.files[p].dir && /^ppt\/slides\/slide\d+\.xml$/i.test(p))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
      .forEach((p) => slideOrder.push(p));
  }

  const sldSz = presXml.match(/<p:sldSz\b[^>]*>/)?.[0] ?? '';
  const slideW = Number(sldSz.match(/\bcx="(\d+)"/)?.[1] ?? 0) || WIDE_SLIDE_EMU;
  const slideH = Number(sldSz.match(/\bcy="(\d+)"/)?.[1] ?? 0) || DEFAULT_SLIDE_HEIGHT_EMU;
  const slideArea = slideW * slideH;

  const appXml = await readText('docProps/app.xml');
  const generatorApplication = decodeXml(
    appXml.match(/<Application>([\s\S]*?)<\/Application>/)?.[1] ?? '',
  ).trim();

  const layouts = new Set<string>();
  const masters = new Set<string>();
  const layoutToMaster = new Map<string, string | null>();
  const slides: SlideEditabilityMetrics[] = [];

  let wrapNoneBoxes = 0;
  let totalTextBoxesForWrap = 0;
  let shrinkAutofitBoxes = 0;
  let titlePlaceholderSlides = 0;

  for (const slidePath of slideOrder) {
    const xml = await readText(slidePath);
    if (!xml) continue;
    const rels = parseRels(await readText(relsPathFor(slidePath)));

    let nativeCharts = 0;
    let layout: string | null = null;
    for (const r of rels) {
      if (r.external) continue;
      if (/\/chart$/i.test(r.type) || r.type.includes('/relationships/chart')) {
        nativeCharts += 1;
      } else if (!layout && (/\/slideLayout$/i.test(r.type) || r.type.includes('/relationships/slideLayout'))) {
        layout = resolveTarget(slidePath, r.target) || null;
      }
    }

    let master: string | null = null;
    if (layout) {
      layouts.add(layout);
      if (layoutToMaster.has(layout)) {
        master = layoutToMaster.get(layout) ?? null;
      } else {
        const lRels = parseRels(await readText(relsPathFor(layout)));
        const mRel = lRels.find(
          (r) => !r.external && (/\/slideMaster$/i.test(r.type) || r.type.includes('/relationships/slideMaster')),
        );
        master = mRel ? resolveTarget(layout, mRel.target) : null;
        layoutToMaster.set(layout, master);
      }
      if (master) masters.add(master);
    }

    let shapes = 0;
    let textBoxes = 0;
    let spWords = 0;
    let titlePlaceholder = false;
    let wrapNoneCount = 0;
    let shrinkAutofitCount = 0;

    for (const sp of xml.matchAll(/<p:sp\b(?![^>]*\/>)[^>]*>([\s\S]*?)<\/p:sp>/g)) {
      shapes += 1;
      const inner = sp[1];
      const txt = extractPlainText(inner);
      if (txt) {
        textBoxes += 1;
        totalTextBoxesForWrap += 1;
        spWords += countWords(txt);
        if (/<p:ph\b[^>]*\btype="(?:title|ctrTitle)"/.test(inner)) {
          titlePlaceholder = true;
        }
        const bodyPr = inner.match(/<a:bodyPr\b[^>]*>/)?.[0] ?? '';
        if (/\bwrap="none"/.test(bodyPr)) {
          wrapNoneCount += 1;
          wrapNoneBoxes += 1;
        }
        if (/<a:normAutofit\b[^>]*\bfontScale="(\d+)"/.test(inner)) {
          const pct = Number(inner.match(/<a:normAutofit\b[^>]*\bfontScale="(\d+)"/)?.[1] ?? 100000) / 1000;
          if (pct < 85) {
            shrinkAutofitCount += 1;
            shrinkAutofitBoxes += 1;
          }
        }
      }
    }

    if (titlePlaceholder) titlePlaceholderSlides += 1;
    shapes += (xml.match(/<p:cxnSp(?:\s|\/|>)/g) || []).length;
    const words = Math.max(spWords, countWords(extractPlainText(xml)));
    const nativeTables = (xml.match(/<a:tbl(?:\s|\/|>)/g) || []).length;
    const images = (xml.match(/<p:pic(?:\s|\/|>)/g) || []).length;

    let maxImageCoverage = 0;
    if (slideArea > 0) {
      for (const pic of xml.matchAll(/<p:pic\b(?![^>]*\/>)[^>]*>([\s\S]*?)<\/p:pic>/g)) {
        const ext = pic[1].match(/<a:ext\b[^>]*\bcx="(\d+)"[^>]*\bcy="(\d+)"/);
        if (ext) {
          const cov = Math.min(1, (Number(ext[1]) * Number(ext[2])) / slideArea);
          if (cov > maxImageCoverage) maxImageCoverage = cov;
        }
      }
    }

    const hasNativeData = nativeTables > 0 || nativeCharts > 0;
    const likelyFlattened =
      images >= 1 &&
      !hasNativeData &&
      (textBoxes === 0 || (maxImageCoverage >= 0.65 && words <= 4 && textBoxes <= 1));

    slides.push({
      number: slides.length + 1,
      path: slidePath,
      words,
      textBoxes,
      shapes,
      nativeTables,
      nativeCharts,
      images,
      hasMaster: Boolean(master),
      titlePlaceholder,
      wrapNoneCount,
      shrinkAutofitCount,
      likelyFlattened,
    });
  }

  const n = slides.length;
  const totalWords = slides.reduce((a, s) => a + s.words, 0);
  const totalTextBoxes = slides.reduce((a, s) => a + s.textBoxes, 0);
  const totalShapes = slides.reduce((a, s) => a + s.shapes, 0);
  const nonTextShapes = Math.max(0, totalShapes - totalTextBoxes);
  const totalNativeTables = slides.reduce((a, s) => a + s.nativeTables, 0);
  const totalNativeCharts = slides.reduce((a, s) => a + s.nativeCharts, 0);
  const totalImages = slides.reduce((a, s) => a + s.images, 0);
  const likelyFlattenedSlides = slides.filter((s) => s.likelyFlattened).length;
  const wrapNonePct =
    totalTextBoxesForWrap > 0 ? Number(((wrapNoneBoxes / totalTextBoxesForWrap) * 100).toFixed(1)) : 0;

  // OOXML-PEI weighted editability score (0-100)
  let nonFlattening = 0;
  let modularStructure = 0;
  let tablesAndCharts = 0;
  let themeAndReflow = 0;
  if (n > 0) {
    const nonFlatRatio = (n - likelyFlattenedSlides) / n;
    const populatedRatio =
      slides.filter((s) => s.textBoxes > 0 || s.nativeTables > 0 || s.nativeCharts > 0).length / n;
    nonFlattening = Math.round(nonFlatRatio * 28 + populatedRatio * 12); // /40

    const tbNorm = Math.min(1, totalTextBoxes / n / 3);
    const shapeNorm = Math.min(1, nonTextShapes / n / 2);
    modularStructure = Math.round(tbNorm * 16 + shapeNorm * 9); // /25

    const hasTbl = totalNativeTables > 0 ? 1 : 0;
    const hasChart = totalNativeCharts > 0 ? 1 : 0;
    tablesAndCharts =
      hasTbl && hasChart ? 15 : hasTbl || hasChart ? 11 : likelyFlattenedSlides === 0 ? 8 : 0; // /15

    const masterScore = masters.size > 0 && layouts.size > 0 ? 8 : layouts.size > 0 ? 5 : 0;
    const titleScore = Math.round(Math.min(1, titlePlaceholderSlides / n) * 5);
    const reflowScore = Math.round(Math.max(0, 1 - wrapNonePct / 100) * 7);
    themeAndReflow = masterScore + titleScore + reflowScore; // /20
  }

  const peiScore = Math.max(
    0,
    Math.min(100, nonFlattening + modularStructure + tablesAndCharts + themeAndReflow),
  );

  const checks: PptxAuditCheck[] = [
    {
      id: 'no-flattened',
      passed: n > 0 && likelyFlattenedSlides === 0,
      label: 'Editable slide objects (not image-flattened)',
      detail:
        likelyFlattenedSlides === 0
          ? `All ${n} slides contain native editable text, tables, or vector objects.`
          : `${likelyFlattenedSlides} of ${n} slides appear to be full-slide raster images.`,
    },
    {
      id: 'text-boxes',
      passed: totalTextBoxes > 0 && totalWords > 0,
      label: 'Real PowerPoint text boxes',
      detail: `${totalTextBoxes} text boxes with ${totalWords} words across ${n} slides.`,
    },
    {
      id: 'masters',
      passed: masters.size > 0 && layouts.size > 0,
      label: 'Linked Slide Masters & Layouts',
      detail: `${masters.size} slide master(s) and ${layouts.size} slide layout(s) connected.`,
    },
    {
      id: 'reflow',
      passed: wrapNonePct <= 10,
      label: 'Text reflow & word-wrap hygiene',
      detail:
        wrapNonePct === 0
          ? 'All text boxes allow natural word wrapping in PowerPoint.'
          : `${wrapNonePct}% of text boxes use wrap="none".`,
    },
  ];

  return {
    slideCount: n,
    totalWords,
    totalTextBoxes,
    nonTextShapes,
    totalNativeTables,
    totalNativeCharts,
    totalImages,
    uniqueLayouts: layouts.size,
    uniqueMasters: masters.size,
    likelyFlattenedSlides,
    titlePlaceholderSlides,
    wrapNonePct,
    shrinkAutofitBoxes,
    peiScore,
    peiBreakdown: {
      nonFlattening,
      modularStructure,
      tablesAndCharts,
      themeAndReflow,
    },
    generatorApplication,
    checks,
    slides,
  };
}

/**
 * Imports any existing .pptx file into live editable Board Deck slides.
 * Flattened/image-only slides are marked in `flattenedSlideIndices` with their extracted
 * `imageDataUrl` so teachers can convert them to editable shapes/tables/mindmaps in 1 click.
 */
export async function importPptxFile(
  file: File,
  brandKit: BrandKit,
): Promise<ImportedPptxResult> {
  const buf = await file.arrayBuffer();
  const audit = await analyzePptxBuffer(buf);
  const zip = await JSZip.loadAsync(buf);

  const readText = async (p: string) => (await zip.file(p)?.async('string')) ?? '';
  const presXml = await readText('ppt/presentation.xml');
  const presRels = parseRels(await readText('ppt/_rels/presentation.xml.rels'));
  const relById = new Map(presRels.map((r) => [r.id, r]));

  const slideOrder: string[] = [];
  const sldIdLst = presXml.match(/<p:sldIdLst\b[\s\S]*?<\/p:sldIdLst>/)?.[0] ?? '';
  for (const m of sldIdLst.matchAll(/<p:sldId\b[^>]*>/g)) {
    const rId = m[0].match(/\br:id="([^"]*)"/)?.[1];
    const rel = rId ? relById.get(rId) : undefined;
    if (rel && !rel.external) {
      const target = resolveTarget('ppt/presentation.xml', rel.target);
      if (zip.file(target) && !slideOrder.includes(target)) slideOrder.push(target);
    }
  }
  if (slideOrder.length === 0) {
    Object.keys(zip.files)
      .filter((p) => !zip.files[p].dir && /^ppt\/slides\/slide\d+\.xml$/i.test(p))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
      .forEach((p) => slideOrder.push(p));
  }

  const sldSz = presXml.match(/<p:sldSz\b[^>]*>/)?.[0] ?? '';
  const slideW = Number(sldSz.match(/\bcx="(\d+)"/)?.[1] ?? 0) || WIDE_SLIDE_EMU;
  const slideH = Number(sldSz.match(/\bcy="(\d+)"/)?.[1] ?? 0) || DEFAULT_SLIDE_HEIGHT_EMU;
  const slideArea = slideW * slideH;

  const baseTitle = file.name.replace(/\.pptx$/i, '').replace(/[_-]+/g, ' ').trim() || 'Imported Deck';
  const slides: Slide[] = [];
  const flattenedSlideIndices: number[] = [];

  for (let sIdx = 0; sIdx < slideOrder.length; sIdx++) {
    const slidePath = slideOrder[sIdx];
    const xml = await readText(slidePath);
    const rels = parseRels(await readText(relsPathFor(slidePath)));
    const rMap = new Map(rels.map((r) => [r.id, r]));

    // Extract speaker notes if linked
    let speakerNotes: string | undefined;
    const notesRel = rels.find((r) => !r.external && r.type.includes('/notesSlide'));
    if (notesRel) {
      const notesPath = resolveTarget(slidePath, notesRel.target);
      const notesXml = await readText(notesPath);
      const noteParagraphs = extractParagraphs(notesXml).filter((ln) => !/^\d+$/.test(ln));
      if (noteParagraphs.length > 0) speakerNotes = noteParagraphs.join('\n');
    }

    // Extract first significant image if present
    let primaryImageDataUrl: string | undefined;
    let primaryImageCoverage = 0;
    for (const pic of xml.matchAll(/<p:pic\b(?![^>]*\/>)[^>]*>([\s\S]*?)<\/p:pic>/g)) {
      const rId = pic[1].match(/\br:embed="([^"]*)"/)?.[1];
      const ext = pic[1].match(/<a:ext\b[^>]*\bcx="(\d+)"[^>]*\bcy="(\d+)"/);
      const cov =
        ext && slideArea > 0 ? Math.min(1, (Number(ext[1]) * Number(ext[2])) / slideArea) : 0.35;
      if (rId && rMap.has(rId)) {
        const mediaPath = resolveTarget(slidePath, rMap.get(rId)!.target);
        const mediaFile = zip.file(mediaPath);
        if (mediaFile && cov > primaryImageCoverage) {
          const b64 = await mediaFile.async('base64');
          const mime = guessMimeFromPath(mediaPath);
          primaryImageDataUrl = `data:${mime};base64,${b64}`;
          primaryImageCoverage = cov;
        }
      }
    }

    // Extract native table if present
    const tblMatch = xml.match(/<a:tbl\b[^>]*>([\s\S]*?)<\/a:tbl>/);
    let tableHeaders: string[] | undefined;
    let tableRows: string[][] | undefined;
    if (tblMatch) {
      const rows: string[][] = [];
      for (const tr of tblMatch[1].matchAll(/<a:tr\b[^>]*>([\s\S]*?)<\/a:tr>/g)) {
        const cells: string[] = [];
        for (const tc of tr[1].matchAll(/<a:tc\b[^>]*>([\s\S]*?)<\/a:tc>/g)) {
          cells.push(extractPlainText(tc[1]) || '—');
        }
        if (cells.length > 0) rows.push(cells);
      }
      if (rows.length >= 2) {
        tableHeaders = rows[0];
        tableRows = rows.slice(1);
      } else if (rows.length === 1) {
        tableHeaders = rows[0];
        tableRows = [];
      }
    }

    // Extract shapes' text in vertical reading order
    const shapeEntries: Array<{ y: number; h: number; isTitlePh: boolean; lines: string[] }> = [];
    for (const sp of xml.matchAll(/<p:sp\b(?![^>]*\/>)[^>]*>([\s\S]*?)<\/p:sp>/g)) {
      const inner = sp[1];
      const lines = extractParagraphs(inner);
      if (lines.length === 0) continue;
      // Skip tiny slide-number footer text
      if (lines.length === 1 && /^\d+\s*(?:\/\s*\d+)?$/.test(lines[0])) continue;
      const y = Number(inner.match(/<a:off\b[^>]*\by="(\d+)"/)?.[1] ?? 0);
      const h = Number(inner.match(/<a:ext\b[^>]*\bcy="(\d+)"/)?.[1] ?? 0);
      const isTitlePh = /<p:ph\b[^>]*\btype="(?:title|ctrTitle)"/.test(inner);
      shapeEntries.push({ y, h, isTitlePh, lines });
    }
    shapeEntries.sort((a, b) => a.y - b.y);

    const auditSlide = audit.slides[sIdx];
    const isFlattened = Boolean(auditSlide?.likelyFlattened && primaryImageDataUrl);

    if (isFlattened && primaryImageDataUrl) {
      flattenedSlideIndices.push(slides.length);
      slides.push({
        id: `slide-imp-${Date.now()}-${sIdx}`,
        layout: 'visual',
        kicker: 'Imported Image Slide',
        title: shapeEntries[0]?.lines[0] || `Slide ${sIdx + 1}`,
        imageDataUrl: primaryImageDataUrl,
        imageCaption: 'Image-based slide — click "Rebuild Image as Editable Slide" to convert into native shapes & text.',
        speakerNotes,
      });
      continue;
    }

    const titleEntry = shapeEntries.find((e) => e.isTitlePh) || shapeEntries[0];
    const title = titleEntry?.lines[0] || `Slide ${sIdx + 1}`;
    const bodyLines: string[] = [];
    shapeEntries.forEach((entry) => {
      if (entry === titleEntry) {
        if (entry.lines.length > 1) bodyLines.push(...entry.lines.slice(1));
      } else {
        bodyLines.push(...entry.lines);
      }
    });

    if (tableHeaders && tableRows) {
      slides.push({
        id: `slide-imp-${Date.now()}-${sIdx}`,
        layout: 'table',
        kicker: 'Imported Table',
        title,
        tableHeaders,
        tableRows,
        speakerNotes,
      });
      continue;
    }

    if (primaryImageDataUrl && primaryImageCoverage > 0.12 && bodyLines.length > 0) {
      slides.push({
        id: `slide-imp-${Date.now()}-${sIdx}`,
        layout: 'image-text',
        title,
        imageDataUrl: primaryImageDataUrl,
        rightHeading: bodyLines[0],
        bullets: bodyLines.slice(1, 7),
        speakerNotes,
      });
      continue;
    }

    if (sIdx === 0 && bodyLines.length <= 2) {
      slides.push({
        id: `slide-imp-${Date.now()}-${sIdx}`,
        layout: 'title',
        kicker: brandKit.instituteName || 'Presentation',
        title,
        subtitle: bodyLines.join(' · ') || undefined,
        speakerNotes,
      });
      continue;
    }

    slides.push({
      id: `slide-imp-${Date.now()}-${sIdx}`,
      layout: 'concept',
      title,
      subtitle: bodyLines.length > 1 ? bodyLines[0] : undefined,
      bullets: bodyLines.length > 1 ? bodyLines.slice(1) : bodyLines,
      speakerNotes,
    });
  }

  const deck: GeneratedDeck = {
    id: `deck-pptx-${Date.now()}`,
    title: baseTitle,
    subtitle: `${slides.length} slides imported from .pptx · Editability ${audit.peiScore}/100`,
    subject: brandKit.subject || 'Imported Presentation',
    classLabel: brandKit.classLabel,
    deckType: 'notes',
    compilerTarget: 'pptx',
    brandKit,
    sourcePrompt: `Imported from ${file.name}`,
    extractedSummary:
      flattenedSlideIndices.length > 0
        ? `Imported ${slides.length} slides (OOXML Editability ${audit.peiScore}/100). ${flattenedSlideIndices.length} image slide(s) can be rebuilt into native elements in Slide Studio.`
        : `Imported ${slides.length} native editable slides (OOXML Editability ${audit.peiScore}/100).`,
    slides:
      slides.length > 0
        ? slides
        : [
            {
              id: `slide-imp-empty-${Date.now()}`,
              layout: 'title',
              title: baseTitle,
              subtitle: 'Imported presentation',
            },
          ],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  return { deck, audit, flattenedSlideIndices };
}
