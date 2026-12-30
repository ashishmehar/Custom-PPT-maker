import { Slide } from '../types/deck';

function contTitle(baseTitle: string, partIndex: number): string {
  const clean = baseTitle.replace(/\s*\(Cont\.(?:\s*\d+)?\)\s*$/i, '').trim() || baseTitle;
  return partIndex <= 1 ? `${clean} (Cont.)` : `${clean} (Cont. ${partIndex})`;
}

function expandBulletEntries(rawBullets: string[]): string[] {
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

function chunkByWeight<T>(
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

function chunkFixed<T>(items: T[], perSlide: number): T[][] {
  if (items.length === 0) return [];
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += perSlide) {
    out.push(items.slice(i, i + perSlide));
  }
  return out;
}

function bulletWeight(b: string): { slots: number; chars: number } {
  const len = b.length;
  const slots = 1 + Math.floor(Math.max(0, len - 105) / 105) * 0.75;
  return { slots, chars: len };
}

export function paginateSingleSlide(slide: Slide): Slide[] {
  const layout = slide.layout;

  if (layout === 'concept' || layout === 'summary') {
    const bullets = expandBulletEntries(slide.bullets || []);
    const hasSub = Boolean(slide.subtitle?.trim());
    const hasCallout = Boolean(slide.callout?.trim());
    const chunks = chunkByWeight(
      bullets,
      bulletWeight,
      { maxSlots: hasSub ? 4.5 : 5.2, maxChars: hasCallout ? 410 : 460 },
      { maxSlots: 5.5, maxChars: 500 },
    );
    if (chunks.length <= 1) {
      return bullets.length !== (slide.bullets || []).length ? [{ ...slide, bullets }] : [slide];
    }
    return chunks.map((chunk, idx) => ({
      ...slide,
      id: idx === 0 ? slide.id : `${slide.id}-p${idx + 1}`,
      title: idx === 0 ? slide.title : contTitle(slide.title, idx),
      subtitle: idx === 0 ? slide.subtitle : undefined,
      bullets: chunk,
      callout: idx === chunks.length - 1 ? slide.callout : undefined,
      speakerNotes: idx === 0 ? slide.speakerNotes : undefined,
    }));
  }

  if (layout === 'formula') {
    const bullets = expandBulletEntries(slide.bullets || []);
    const chunks = chunkByWeight(
      bullets,
      bulletWeight,
      { maxSlots: 3, maxChars: 240 },
      { maxSlots: 5.2, maxChars: 480 },
    );
    if (chunks.length <= 1) return [slide];
    return chunks.map((chunk, idx) =>
      idx === 0
        ? { ...slide, bullets: chunk, callout: undefined }
        : {
            id: `${slide.id}-p${idx + 1}`,
            layout: 'concept',
            kicker: slide.kicker || 'Formula Notes',
            title: contTitle(`${slide.title} — Notes`, idx),
            bullets: chunk,
            callout: idx === chunks.length - 1 ? slide.callout : undefined,
          },
    );
  }

  if (layout === 'two-column') {
    const bullets = expandBulletEntries(slide.bullets || []);
    const hasRightBody = Boolean(slide.rightBody?.trim());
    const chunks = chunkByWeight(
      bullets,
      bulletWeight,
      { maxSlots: hasRightBody ? 3.5 : 4.5, maxChars: hasRightBody ? 240 : 310 },
      { maxSlots: 5.2, maxChars: 480 },
    );
    if (chunks.length <= 1) return [slide];
    return chunks.map((chunk, idx) =>
      idx === 0
        ? { ...slide, bullets: chunk, callout: undefined }
        : {
            id: `${slide.id}-p${idx + 1}`,
            layout: 'concept',
            kicker: slide.kicker,
            title: contTitle(slide.title, idx),
            bullets: chunk,
            callout: idx === chunks.length - 1 ? slide.callout : undefined,
          },
    );
  }

  if (layout === 'image-text') {
    const bullets = expandBulletEntries(slide.bullets || []);
    const chunks = chunkByWeight(
      bullets,
      bulletWeight,
      { maxSlots: 3.5, maxChars: 240 },
      { maxSlots: 5.2, maxChars: 480 },
    );
    if (chunks.length <= 1) return [slide];
    return chunks.map((chunk, idx) =>
      idx === 0
        ? { ...slide, bullets: chunk, callout: undefined }
        : {
            id: `${slide.id}-p${idx + 1}`,
            layout: 'concept',
            kicker: slide.kicker,
            title: contTitle(slide.title, idx),
            bullets: chunk,
            callout: idx === chunks.length - 1 ? slide.callout : undefined,
          },
    );
  }

  if (layout === 'worked-example') {
    const steps = slide.steps || [];
    const chunks = chunkByWeight(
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
      title: idx === 0 ? slide.title : contTitle(slide.title, idx),
      subtitle: idx === 0 ? slide.subtitle : undefined,
      steps: chunk,
      callout: idx === chunks.length - 1 ? slide.callout : undefined,
      speakerNotes: idx === 0 ? slide.speakerNotes : undefined,
    }));
  }

  if (layout === 'table') {
    const rows = slide.tableRows || [];
    const chunks = chunkByWeight(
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
      title: idx === 0 ? slide.title : contTitle(slide.title, idx),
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
    const chunks = chunkByWeight(
      paired,
      (p) => {
        const lLen = p.left?.length || 0;
        const rLen = p.right?.length || 0;
        const longest = Math.max(lLen, rLen);
        return {
          slots: 1 + (longest > 95 ? 0.5 : 0),
          chars: longest,
        };
      },
      { maxSlots: 4.5, maxChars: 340 },
      { maxSlots: 4.5, maxChars: 340 },
    );
    if (chunks.length <= 1) return [slide];
    return chunks.map((chunk, idx) => ({
      ...slide,
      id: idx === 0 ? slide.id : `${slide.id}-p${idx + 1}`,
      title: idx === 0 ? slide.title : contTitle(slide.title, idx),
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
    const chunks = chunkFixed(slide.timelineItems || [], 5);
    return chunks.map((chunk, idx) => ({
      ...slide,
      id: idx === 0 ? slide.id : `${slide.id}-p${idx + 1}`,
      title: idx === 0 ? slide.title : contTitle(slide.title, idx),
      timelineItems: chunk,
      callout: idx === chunks.length - 1 ? slide.callout : undefined,
    }));
  }

  if (layout === 'process-flow' && (slide.flowSteps?.length || 0) > 5) {
    const chunks = chunkFixed(slide.flowSteps || [], 5);
    return chunks.map((chunk, idx) => ({
      ...slide,
      id: idx === 0 ? slide.id : `${slide.id}-p${idx + 1}`,
      title: idx === 0 ? slide.title : contTitle(slide.title, idx),
      flowSteps: chunk,
      callout: idx === chunks.length - 1 ? slide.callout : undefined,
    }));
  }

  if (layout === 'kpi-grid' && (slide.stats?.length || 0) > 4) {
    const chunks = chunkFixed(slide.stats || [], 4);
    return chunks.map((chunk, idx) => ({
      ...slide,
      id: idx === 0 ? slide.id : `${slide.id}-p${idx + 1}`,
      title: idx === 0 ? slide.title : contTitle(slide.title, idx),
      stats: chunk,
      callout: idx === chunks.length - 1 ? slide.callout : undefined,
    }));
  }

  if ((layout === 'card-grid-3' || layout === 'card-grid-4') && slide.cards) {
    const perSlide = layout === 'card-grid-3' ? 3 : 4;
    if (slide.cards.length > perSlide) {
      const chunks = chunkFixed(slide.cards, perSlide);
      return chunks.map((chunk, idx) => ({
        ...slide,
        id: idx === 0 ? slide.id : `${slide.id}-p${idx + 1}`,
        title: idx === 0 ? slide.title : contTitle(slide.title, idx),
        cards: chunk,
        callout: idx === chunks.length - 1 ? slide.callout : undefined,
      }));
    }
  }

  if (layout === 'mindmap' && slide.mindmapData && slide.mindmapData.branches.length > 6) {
    const chunks = chunkFixed(slide.mindmapData.branches, 6);
    return chunks.map((chunk, idx) => ({
      ...slide,
      id: idx === 0 ? slide.id : `${slide.id}-p${idx + 1}`,
      title: idx === 0 ? slide.title : contTitle(slide.title, idx),
      mindmapData: {
        ...slide.mindmapData!,
        branches: chunk,
      },
      callout: idx === chunks.length - 1 ? slide.callout : undefined,
    }));
  }

  return [slide];
}

export function paginateOverflowSlides(slides: Slide[]): Slide[] {
  const out: Slide[] = [];
  for (const slide of slides) {
    out.push(...paginateSingleSlide(slide));
  }
  return out;
}

export function slideHasOverflow(slide: Slide): boolean {
  return paginateSingleSlide(slide).length > 1;
}
