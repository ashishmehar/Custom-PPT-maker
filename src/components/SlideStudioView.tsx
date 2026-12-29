import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  Maximize2,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { GeneratedDeck, McqOption, Slide, SlideLayout } from '../types/deck';
import SlideCanvas from './SlideCanvas';
import ResponsiveSlideFrame from './ResponsiveSlideFrame';
import {
  DEFAULT_FONT_SCALE,
  MAX_FONT_SCALE,
  MIN_FONT_SCALE,
  normalizeFontScale,
} from '../utils/mcqHelpers';

interface SlideStudioViewProps {
  deck: GeneratedDeck;
  onUpdateDeck: (deck: GeneratedDeck) => void;
  onOpenExport: () => void;
  onActiveSlideChange?: (index: number) => void;
}

const LAYOUT_OPTIONS: Array<{ value: SlideLayout; label: string }> = [
  { value: 'title', label: 'A · Cover / Title' },
  { value: 'section', label: 'B · Section Divider' },
  { value: 'concept', label: 'C · Standard Information' },
  { value: 'two-column', label: 'D · Two-Column Split' },
  { value: 'card-grid-3', label: 'E · Three-Card Grid' },
  { value: 'card-grid-4', label: 'F · Four-Card Grid' },
  { value: 'table', label: 'G · Table / Data' },
  { value: 'chart', label: 'Chart / Graph' },
  { value: 'timeline', label: 'Timeline / Milestones' },
  { value: 'kpi-grid', label: 'KPI / Key Stats' },
  { value: 'process-flow', label: 'Process Flow / Diagram' },
  { value: 'image-text', label: 'H · Image + Text' },
  { value: 'quote', label: 'I · Quote / Takeaway' },
  { value: 'comparison', label: 'J · Comparison' },
  { value: 'visual', label: 'K · Full-Slide Visual' },
  { value: 'closing', label: 'L · Closing / Thank You' },
  { value: 'formula', label: 'Formula Highlight' },
  { value: 'mcq', label: 'MCQ Question' },
  { value: 'mcq-bilingual', label: 'Bilingual MCQ (HI | EN side-by-side)' },
  { value: 'mcq-bilingual-stacked', label: 'Bilingual MCQ (HI → EN + solving space)' },
  { value: 'worked-example', label: 'Worked Example' },
  { value: 'summary', label: 'Summary & Recap' },
];

export default function SlideStudioView({
  deck,
  onUpdateDeck,
  onOpenExport,
  onActiveSlideChange,
}: SlideStudioViewProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [showAnswers, setShowAnswers] = useState(true);
  const [isPresenting, setIsPresenting] = useState(false);
  const [refineInput, setRefineInput] = useState('');
  const [isRefining, setIsRefining] = useState(false);
  const [refineError, setRefineError] = useState<string | null>(null);
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [slideQuery, setSlideQuery] = useState('');
  const [mobileTab, setMobileTab] = useState<'stage' | 'slides' | 'edit'>('stage');

  const safeIndex = Math.min(selectedIndex, Math.max(0, deck.slides.length - 1));
  const currentSlide = deck.slides[safeIndex];

  useEffect(() => {
    onActiveSlideChange?.(safeIndex);
  }, [safeIndex, onActiveSlideChange]);

  const indexedSlides = useMemo(() => {
    const q = slideQuery.trim().toLowerCase();
    const all = deck.slides.map((slide, idx) => ({ slide, idx }));
    if (!q) return all;
    return all.filter(({ slide, idx }) => {
      const qLabel = slide.questionNumber ? `q${slide.questionNumber}` : '';
      const haystack = [
        String(idx + 1),
        qLabel,
        slide.title,
        slide.questionText || '',
        slide.kicker || '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [deck.slides, slideQuery]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditing =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (isPresenting) {
        if (e.key === 'ArrowRight' || e.key === ' ') {
          e.preventDefault();
          setSelectedIndex((prev) => Math.min(deck.slides.length - 1, prev + 1));
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          setSelectedIndex((prev) => Math.max(0, prev - 1));
        } else if (e.key === 'Escape') {
          setIsPresenting(false);
        } else if (e.key.toLowerCase() === 'a') {
          setShowAnswers((prev) => !prev);
        }
        return;
      }

      if (isEditing || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setSelectedIndex((prev) => Math.min(deck.slides.length - 1, prev + 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setSelectedIndex((prev) => Math.max(0, prev - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isPresenting, deck.slides.length]);

  const updateSlide = (idx: number, patch: Partial<Slide>) => {
    const nextSlides = deck.slides.map((s, i) => (i === idx ? { ...s, ...patch } : s));
    onUpdateDeck({
      ...deck,
      slides: nextSlides,
      updatedAt: new Date().toISOString(),
    });
  };

  const createDefaultSlide = (layout: SlideLayout): Slide => {
    const id = `slide-${Date.now()}`;
    if (layout === 'mcq') {
      return {
        id,
        layout: 'mcq',
        kicker: 'Practice Question',
        questionNumber: deck.slides.filter((s) => s.layout === 'mcq').length + 1,
        difficulty: 'Moderate',
        examTag: 'Class Practice',
        title: 'New MCQ Question',
        questionText: 'Write your question statement here.',
        options: [
          { label: 'A', text: 'Option A' },
          { label: 'B', text: 'Option B' },
          { label: 'C', text: 'Option C' },
          { label: 'D', text: 'Option D' },
        ],
        correctAnswer: 'A',
        explanation: 'Add a concise solution or hint here.',
      };
    }
    if (layout === 'mcq-bilingual' || layout === 'mcq-bilingual-stacked') {
      const isStacked = layout === 'mcq-bilingual-stacked';
      return {
        id,
        layout,
        kicker: isStacked ? 'Bilingual Question (EN / HI)' : 'Bilingual Practice Question',
        questionNumber:
          deck.slides.filter(
            (s) =>
              s.layout === 'mcq' ||
              s.layout === 'mcq-bilingual' ||
              s.layout === 'mcq-bilingual-stacked',
          ).length + 1,
        difficulty: 'Moderate',
        examTag: 'Class Practice',
        title: 'Bilingual Question',
        questionTextHi: 'यहाँ अपना प्रश्न हिन्दी में लिखें।',
        optionsHi: [
          { label: 'A', text: 'विकल्प A' },
          { label: 'B', text: 'विकल्प B' },
          { label: 'C', text: 'विकल्प C' },
          { label: 'D', text: 'विकल्प D' },
        ],
        explanationHi: 'संक्षिप्त व्याख्या यहाँ लिखें।',
        questionText: 'Write your question statement in English here.',
        options: [
          { label: 'A', text: 'Option A' },
          { label: 'B', text: 'Option B' },
          { label: 'C', text: 'Option C' },
          { label: 'D', text: 'Option D' },
        ],
        correctAnswer: 'A',
        explanation: 'Add a concise explanation here.',
      };
    }
    if (layout === 'formula') {
      return {
        id,
        layout: 'formula',
        kicker: 'Key Formula',
        title: 'New Formula Slide',
        formula: 'E = mc^2',
        formulaCaption: 'Explain each variable and unit clearly.',
        bullets: ['Define primary variables.', 'State validity conditions.'],
      };
    }
    if (layout === 'worked-example') {
      return {
        id,
        layout: 'worked-example',
        kicker: 'Worked Example',
        title: 'New Solved Problem',
        subtitle: 'Enter the problem statement here.',
        steps: [
          { stepTitle: 'Given data', content: 'List known parameters.' },
          { stepTitle: 'Solve', content: 'Substitute into the governing equation.' },
        ],
        callout: 'Final answer goes here.',
      };
    }
    if (layout === 'two-column') {
      return {
        id,
        layout,
        kicker: 'Key Concept',
        title: 'Two-Column Overview',
        subtitle: 'Add a short subtitle or leave blank.',
        leftPanel: {
          eyebrow: 'Highlight',
          title: 'Main Idea',
          body: 'Short supporting summary for this section.',
          variant: 'dark',
        },
        rightHeading: 'Key Details',
        rightBody: 'Supporting explanation or important notes.',
        bullets: ['First key point', 'Second key point'],
      };
    }
    if (layout === 'card-grid-3') {
      return {
        id,
        layout,
        kicker: 'Overview',
        title: 'Three Key Points',
        cards: [
          { marker: '01', title: 'Card One', body: 'Concise supporting detail.', accent: 'primary' },
          { marker: '02', title: 'Card Two', body: 'Concise supporting detail.', accent: 'secondary' },
          { marker: '03', title: 'Card Three', body: 'Concise supporting detail.', accent: 'primary' },
        ],
      };
    }
    if (layout === 'card-grid-4') {
      return {
        id,
        layout,
        kicker: 'Overview',
        title: 'Four Key Concepts',
        cards: [
          { marker: '01', title: 'Point One', body: 'Concise detail.', accent: 'primary' },
          { marker: '02', title: 'Point Two', body: 'Concise detail.', accent: 'secondary' },
          { marker: '03', title: 'Point Three', body: 'Concise detail.', accent: 'primary' },
          { marker: '04', title: 'Point Four', body: 'Concise detail.', accent: 'secondary' },
        ],
      };
    }
    if (layout === 'table') {
      return {
        id,
        layout,
        kicker: 'Data Table',
        title: 'Structured Comparison',
        tableHeaderTone: 'secondary',
        tableHeaders: ['Column 1', 'Column 2', 'Column 3'],
        tableRows: [
          ['Row 1', 'Value', 'Note'],
          ['Row 2', 'Value', 'Note'],
          ['Row 3', 'Value', 'Note'],
        ],
        tableNote: '',
      };
    }
    if (layout === 'chart') {
      return {
        id,
        layout,
        kicker: 'Data Visual',
        title: 'Key Metrics Comparison',
        chartData: {
          type: 'bar',
          unit: '%',
          series: [
            { label: 'Category A', value: 42 },
            { label: 'Category B', value: 68 },
            { label: 'Category C', value: 55 },
            { label: 'Category D', value: 81 },
          ],
          sourceNote: 'Replace values with your real dataset.',
        },
      };
    }
    if (layout === 'timeline') {
      return {
        id,
        layout,
        kicker: 'Timeline',
        title: 'Key Milestones & Sequence',
        timelineItems: [
          { label: 'Phase 1', title: 'Origin', body: 'Initial background and starting point.' },
          { label: 'Phase 2', title: 'Expansion', body: 'Major turning point or development.' },
          { label: 'Phase 3', title: 'Breakthrough', body: 'Core discovery or reform.' },
          { label: 'Phase 4', title: 'Outcome', body: 'Long-term impact and exam takeaway.' },
        ],
      };
    }
    if (layout === 'kpi-grid') {
      return {
        id,
        layout,
        kicker: 'Key Figures',
        title: 'Important Constants & Metrics',
        stats: [
          { value: '9.8 m/s²', label: 'Gravity (g)', detail: 'Acceleration near Earth surface' },
          { value: '3×10⁸', label: 'Speed of Light', detail: 'Meters per second in vacuum' },
          { value: '6.02×10²³', label: 'Avogadro No.', detail: 'Particles per single mole' },
        ],
      };
    }
    if (layout === 'process-flow') {
      return {
        id,
        layout,
        kicker: 'Process Flow',
        title: 'Step-by-Step Mechanism',
        flowSteps: [
          { badge: '1', title: 'Input', detail: 'Identify given data and conditions.' },
          { badge: '2', title: 'Transform', detail: 'Apply the governing law or formula.' },
          { badge: '3', title: 'Verify', detail: 'Check units, signs, and constraints.' },
          { badge: '4', title: 'Output', detail: 'State the final conclusion clearly.' },
        ],
      };
    }
    if (layout === 'image-text') {
      return {
        id,
        layout,
        kicker: 'Visual Concept',
        title: 'Diagram & Key Notes',
        imageLabel: 'Visual placeholder',
        imageCaption: '',
        rightHeading: 'Key Points',
        bullets: ['Key point 1', 'Key point 2', 'Key point 3'],
      };
    }
    if (layout === 'quote') {
      return {
        id,
        layout,
        kicker: 'Key Takeaway',
        title: 'Key Quote',
        quoteText: 'Write a memorable takeaway or definition here.',
        quoteAttribution: 'Source or Reference',
        quoteDark: true,
      };
    }
    if (layout === 'comparison') {
      return {
        id,
        layout,
        kicker: 'Comparison',
        title: 'Side-by-Side Comparison',
        comparisonLeft: { title: 'Option A', items: ['Point 1', 'Point 2'] },
        comparisonRight: { title: 'Option B', items: ['Point 1', 'Point 2'] },
      };
    }
    if (layout === 'visual') {
      return {
        id,
        layout,
        kicker: 'Visual Diagram',
        title: 'Full-Slide Diagram',
        imageLabel: 'Upload diagram or map',
        imageCaption: '',
      };
    }
    if (layout === 'closing') {
      return {
        id,
        layout,
        kicker: '',
        title: 'Thank You',
        subtitle: 'Questions & Discussion',
        showAccentRule: true,
      };
    }
    return {
      id,
      layout,
      kicker: layout === 'title' ? deck.brandKit.instituteName : layout === 'section' ? 'Section' : deck.brandKit.subject,
      title: layout === 'section' ? 'New Section' : layout === 'summary' ? 'Key Takeaways' : 'New Slide Title',
      subtitle: layout === 'title' || layout === 'section' ? 'Supporting subtitle or description' : '',
      showAccentRule: layout === 'title' || layout === 'section',
      bullets:
        layout === 'concept' || layout === 'summary'
          ? ['Key point 1', 'Key point 2', 'Key point 3']
          : undefined,
    };
  };

  const switchSlideLayout = (idx: number, newLayout: SlideLayout) => {
    const src = deck.slides[idx];
    if (!src || src.layout === newLayout) return;
    const template = createDefaultSlide(newLayout);
    const patch: Partial<Slide> = { layout: newLayout };

    if (newLayout === 'two-column' && !src.leftPanel) {
      patch.leftPanel = template.leftPanel;
      if (!src.rightHeading) patch.rightHeading = template.rightHeading;
      if (!src.rightBody) patch.rightBody = template.rightBody;
      if (!src.bullets?.length) patch.bullets = template.bullets;
    } else if ((newLayout === 'card-grid-3' || newLayout === 'card-grid-4') && (!src.cards || src.cards.length === 0)) {
      patch.cards = template.cards;
    } else if (newLayout === 'card-grid-4' && src.cards && src.cards.length < 4) {
      patch.cards = [...src.cards, ...(template.cards || []).slice(src.cards.length, 4)];
    } else if (newLayout === 'table' && (!src.tableHeaders?.length || !src.tableRows?.length)) {
      if (!src.tableHeaders?.length) patch.tableHeaders = template.tableHeaders;
      if (!src.tableRows?.length) patch.tableRows = template.tableRows;
      if (!src.tableHeaderTone) patch.tableHeaderTone = template.tableHeaderTone;
    } else if (newLayout === 'chart' && !src.chartData?.series?.length) {
      patch.chartData = template.chartData;
    } else if (newLayout === 'timeline' && !src.timelineItems?.length) {
      patch.timelineItems = template.timelineItems;
    } else if (newLayout === 'kpi-grid' && !src.stats?.length) {
      patch.stats = template.stats;
    } else if (newLayout === 'process-flow' && !src.flowSteps?.length) {
      patch.flowSteps = template.flowSteps;
    } else if (newLayout === 'comparison' && (!src.comparisonLeft || !src.comparisonRight)) {
      if (!src.comparisonLeft) patch.comparisonLeft = template.comparisonLeft;
      if (!src.comparisonRight) patch.comparisonRight = template.comparisonRight;
    } else if (newLayout === 'quote' && !src.quoteText) {
      patch.quoteText = src.subtitle || template.quoteText;
      if (!src.quoteAttribution) patch.quoteAttribution = template.quoteAttribution;
    } else if (newLayout === 'formula' && !src.formula) {
      patch.formula = template.formula;
      if (!src.formulaCaption) patch.formulaCaption = template.formulaCaption;
      if (!src.bullets?.length) patch.bullets = template.bullets;
    } else if (newLayout === 'worked-example' && !src.steps?.length) {
      patch.steps = template.steps;
    } else if ((newLayout === 'concept' || newLayout === 'summary') && !src.bullets?.length) {
      patch.bullets = template.bullets;
    } else if ((newLayout === 'image-text' || newLayout === 'visual') && !src.imageLabel) {
      patch.imageLabel = template.imageLabel;
    } else if (
      (newLayout === 'mcq' ||
        newLayout === 'mcq-bilingual' ||
        newLayout === 'mcq-bilingual-stacked') &&
      !src.options?.length
    ) {
      patch.options = template.options;
      if (!src.questionText) patch.questionText = template.questionText;
      if (!src.correctAnswer) patch.correctAnswer = template.correctAnswer;
      if (newLayout !== 'mcq' && !src.optionsHi?.length) {
        patch.optionsHi = template.optionsHi;
        if (!src.questionTextHi) patch.questionTextHi = template.questionTextHi;
      }
    }

    updateSlide(idx, patch);
  };

  const addSlide = (layout: SlideLayout) => {
    const newSlide = createDefaultSlide(layout);
    const insertAt = safeIndex + 1;
    const nextSlides = [
      ...deck.slides.slice(0, insertAt),
      newSlide,
      ...deck.slides.slice(insertAt),
    ];
    onUpdateDeck({
      ...deck,
      slides: nextSlides,
      updatedAt: new Date().toISOString(),
    });
    setSelectedIndex(insertAt);
    setShowAddMenu(false);
  };

  const duplicateSlide = (idx: number) => {
    const src = deck.slides[idx];
    const clone: Slide = {
      ...src,
      id: `slide-${Date.now()}-dup`,
      options: src.options ? src.options.map((o) => ({ ...o })) : undefined,
      optionsHi: src.optionsHi ? src.optionsHi.map((o) => ({ ...o })) : undefined,
      bullets: src.bullets ? [...src.bullets] : undefined,
      steps: src.steps ? src.steps.map((st) => ({ ...st })) : undefined,
      cards: src.cards ? src.cards.map((c) => ({ ...c })) : undefined,
      tableHeaders: src.tableHeaders ? [...src.tableHeaders] : undefined,
      tableRows: src.tableRows ? src.tableRows.map((r) => [...r]) : undefined,
      chartData: src.chartData
        ? { ...src.chartData, series: src.chartData.series.map((pt) => ({ ...pt })) }
        : undefined,
      timelineItems: src.timelineItems ? src.timelineItems.map((t) => ({ ...t })) : undefined,
      stats: src.stats ? src.stats.map((st) => ({ ...st })) : undefined,
      flowSteps: src.flowSteps ? src.flowSteps.map((fs) => ({ ...fs })) : undefined,
      leftPanel: src.leftPanel ? { ...src.leftPanel } : undefined,
      comparisonLeft: src.comparisonLeft
        ? { ...src.comparisonLeft, items: [...src.comparisonLeft.items] }
        : undefined,
      comparisonRight: src.comparisonRight
        ? { ...src.comparisonRight, items: [...src.comparisonRight.items] }
        : undefined,
    };
    const nextSlides = [
      ...deck.slides.slice(0, idx + 1),
      clone,
      ...deck.slides.slice(idx + 1),
    ];
    onUpdateDeck({ ...deck, slides: nextSlides, updatedAt: new Date().toISOString() });
    setSelectedIndex(idx + 1);
  };

  const moveSlide = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= deck.slides.length) return;
    const nextSlides = [...deck.slides];
    const [moved] = nextSlides.splice(idx, 1);
    nextSlides.splice(target, 0, moved);
    onUpdateDeck({ ...deck, slides: nextSlides, updatedAt: new Date().toISOString() });
    setSelectedIndex(target);
  };

  const deleteSlide = (idx: number) => {
    if (deck.slides.length <= 1) return;
    const nextSlides = deck.slides.filter((_, i) => i !== idx);
    onUpdateDeck({ ...deck, slides: nextSlides, updatedAt: new Date().toISOString() });
    setSelectedIndex(Math.max(0, Math.min(idx, nextSlides.length - 1)));
  };

  const handleRefineSlide = async () => {
    if (!currentSlide || !refineInput.trim() || isRefining) return;
    setIsRefining(true);
    setRefineError(null);
    try {
      const resp = await fetch('/api/refine-slide', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slide: currentSlide,
          instruction: refineInput.trim(),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Could not update slide.');
      }
      updateSlide(safeIndex, data.slide);
      setRefineInput('');
    } catch (err) {
      setRefineError(err instanceof Error ? err.message : 'Failed to refine slide.');
    } finally {
      setIsRefining(false);
    }
  };

  const updateMcqOption = (label: McqOption['label'], text: string) => {
    const baseOptions: McqOption[] =
      currentSlide.options && currentSlide.options.length > 0
        ? currentSlide.options
        : [
            { label: 'A', text: '' },
            { label: 'B', text: '' },
            { label: 'C', text: '' },
            { label: 'D', text: '' },
          ];
    const updated = baseOptions.map((o) => (o.label === label ? { ...o, text } : o));
    updateSlide(safeIndex, { options: updated });
  };

  const updateMcqOptionHi = (label: McqOption['label'], text: string) => {
    const baseOptions: McqOption[] =
      currentSlide.optionsHi && currentSlide.optionsHi.length > 0
        ? currentSlide.optionsHi
        : [
            { label: 'A', text: '' },
            { label: 'B', text: '' },
            { label: 'C', text: '' },
            { label: 'D', text: '' },
          ];
    const updated = baseOptions.map((o) => (o.label === label ? { ...o, text } : o));
    updateSlide(safeIndex, { optionsHi: updated });
  };

  const handleSlideImageUpload = (file: File | undefined) => {
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) return;
    const reader = new FileReader();
    reader.onload = () => {
      updateSlide(safeIndex, { imageDataUrl: String(reader.result) });
    };
    reader.readAsDataURL(file);
  };

  if (!currentSlide) return null;

  return (
    <>
      <div className="min-h-[calc(100vh-98px)] lg:h-[calc(100vh-61px)] lg:min-h-[640px] flex flex-col bg-[#F6F7F9]">
        {/* Studio Toolbar */}
        <div className="shrink-0 px-3 sm:px-5 py-2.5 bg-white border-b border-[#E2E5EB] flex flex-wrap items-center justify-between gap-2.5 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1 sm:flex-initial">
            <input
              type="text"
              value={deck.title}
              onChange={(e) =>
                onUpdateDeck({ ...deck, title: e.target.value, updatedAt: new Date().toISOString() })
              }
              aria-label="Deck title"
              className="font-display text-sm md:text-base font-semibold text-[#111827] bg-transparent border border-transparent hover:border-[#E2E5EB] focus:border-[#1E40AF] focus:outline-none rounded px-1.5 sm:px-2 py-1 truncate w-full sm:w-auto sm:max-w-[260px] lg:max-w-[320px]"
            />
            <span className="hidden xl:inline text-xs text-[#64748B] whitespace-nowrap tabular-nums">
              {deck.slides.length} slides · {deck.brandKit.palette.name}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0 w-full sm:w-auto justify-between sm:justify-end">
            {/* Global text size control — visible on mobile, tablet & desktop */}
            <div
              className="flex items-center rounded-lg border border-[#E2E5EB] bg-white overflow-hidden"
              title="Change text size on all slides at once"
            >
              <button
                type="button"
                aria-label="Decrease global text size"
                onClick={() => {
                  const cur = normalizeFontScale(deck.brandKit.fontScale);
                  const next = Math.max(MIN_FONT_SCALE, Math.round((cur - 0.05) * 100) / 100);
                  onUpdateDeck({
                    ...deck,
                    brandKit: { ...deck.brandKit, fontScale: next },
                    updatedAt: new Date().toISOString(),
                  });
                }}
                className="px-2 py-1.5 text-xs font-semibold text-[#334155] hover:bg-[#F8FAFC] border-r border-[#ECEFF4]"
              >
                A−
              </button>
              <button
                type="button"
                title="Reset to default classroom size (110%)"
                onClick={() =>
                  onUpdateDeck({
                    ...deck,
                    brandKit: { ...deck.brandKit, fontScale: DEFAULT_FONT_SCALE },
                    updatedAt: new Date().toISOString(),
                  })
                }
                className="px-1.5 sm:px-2 py-1.5 text-[11px] font-medium text-[#111827] tabular-nums hover:bg-[#F8FAFC] min-w-[40px] sm:min-w-[44px]"
              >
                {Math.round(normalizeFontScale(deck.brandKit.fontScale) * 100)}%
              </button>
              <button
                type="button"
                aria-label="Increase global text size"
                onClick={() => {
                  const cur = normalizeFontScale(deck.brandKit.fontScale);
                  const next = Math.min(MAX_FONT_SCALE, Math.round((cur + 0.05) * 100) / 100);
                  onUpdateDeck({
                    ...deck,
                    brandKit: { ...deck.brandKit, fontScale: next },
                    updatedAt: new Date().toISOString(),
                  });
                }}
                className="px-2 py-1.5 text-xs font-semibold text-[#334155] hover:bg-[#F8FAFC] border-l border-[#ECEFF4]"
              >
                A+
              </button>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => setShowAnswers((v) => !v)}
                className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E2E5EB] bg-white text-[#334155] hover:bg-[#F8FAFC] whitespace-nowrap shrink-0"
              >
                {showAnswers ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                <span className="hidden sm:inline">
                  {showAnswers ? 'Answers visible' : 'Answers hidden'}
                </span>
                <span className="sm:hidden">{showAnswers ? 'Ans ON' : 'Ans OFF'}</span>
              </button>

              <button
                type="button"
                onClick={() => setIsPresenting(true)}
                className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E2E5EB] bg-white text-[#111827] hover:bg-[#F8FAFC] whitespace-nowrap shrink-0"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                <span>Present</span>
              </button>

              <button
                type="button"
                onClick={onOpenExport}
                className="hidden md:inline-flex items-center px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#1E40AF] text-white hover:bg-[#1E3A8A] whitespace-nowrap shrink-0"
              >
                Download PPTX / PDF
              </button>
            </div>
          </div>
        </div>

        {/* Mobile & Tablet Workspace Switcher (<lg) */}
        <div
          role="tablist"
          aria-label="Slide Studio panels"
          className="lg:hidden grid grid-cols-3 bg-white border-b border-[#E2E5EB] px-3 py-2 gap-1.5 shrink-0"
        >
          {(
            [
              { id: 'stage', label: 'Preview' },
              { id: 'slides', label: `Slides (${deck.slides.length})` },
              { id: 'edit', label: `Edit #${safeIndex + 1}` },
            ] as const
          ).map((t) => {
            const active = mobileTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setMobileTab(t.id)}
                className={`py-2 px-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap truncate ${
                  active
                    ? 'bg-[#1E40AF] text-white shadow-xs'
                    : 'bg-[#F1F5F9] text-[#525B6C] hover:text-[#111827]'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {/* 3-Pane Studio Workspace (tabbed on mobile/tablet, 3-column on lg+) */}
        <div className="flex-1 lg:min-h-0 grid grid-cols-1 lg:grid-cols-12">
          {/* Left Rail: Slide Thumbnails */}
          <aside
            className={`${
              mobileTab === 'slides' ? 'flex' : 'hidden'
            } lg:flex lg:col-span-2 lg:border-r border-[#E2E5EB] bg-white flex-col lg:min-h-0`}
          >
            <div className="p-3 border-b border-[#ECEFF4] flex items-center justify-between gap-2 relative">
              <span className="text-xs font-semibold text-[#334155] tabular-nums">
                Slides ({deck.slides.length})
              </span>
              <button
                type="button"
                onClick={() => setShowAddMenu((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#1E40AF] hover:underline whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>

              {showAddMenu && (
                <div className="absolute right-3 top-10 z-20 w-56 max-h-72 overflow-y-auto bg-white border border-[#E2E5EB] rounded-lg shadow-lg py-1">
                  {LAYOUT_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => addSlide(opt.value)}
                      className="w-full text-left px-3 py-1.5 text-xs text-[#334155] hover:bg-[#F1F5F9]"
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {deck.slides.length >= 12 && (
              <div className="px-3 py-2 border-b border-[#ECEFF4]">
                <div className="relative">
                  <Search className="h-3.5 w-3.5 text-[#94A3B8] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={slideQuery}
                    onChange={(e) => setSlideQuery(e.target.value)}
                    placeholder="Find slide or Q#..."
                    aria-label="Search slides"
                    className="w-full rounded-md border border-[#E2E5EB] bg-[#F8FAFC] pl-7 pr-6 py-1 text-[11px] text-[#111827] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1E40AF] focus:bg-white"
                  />
                  {slideQuery && (
                    <button
                      type="button"
                      onClick={() => setSlideQuery('')}
                      aria-label="Clear search"
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#334155]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="flex-1 min-h-0 lg:overflow-y-auto p-3 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 auto-rows-max lg:flex lg:flex-col gap-2.5">
              {indexedSlides.length === 0 ? (
                <p className="col-span-full text-[11px] text-[#64748B] text-center py-6">
                  No slides match &ldquo;{slideQuery}&rdquo;.
                </p>
              ) : (
                indexedSlides.map(({ slide, idx }) => {
                  const active = idx === safeIndex;
                  return (
                    <button
                      key={slide.id}
                      type="button"
                      onClick={() => {
                        setSelectedIndex(idx);
                        setMobileTab('stage');
                      }}
                      className={`w-full shrink-0 text-left rounded-lg border overflow-hidden bg-white transition-all ${
                        active
                          ? 'border-[#1E40AF] ring-2 ring-[#1E40AF]/20 shadow-xs'
                          : 'border-[#E2E5EB] hover:border-[#CBD5E1]'
                      }`}
                    >
                      <div className="relative w-full aspect-[16/9] shrink-0 overflow-hidden bg-[#F8FAFC]">
                        <div className="absolute inset-0">
                          <SlideCanvas
                            slide={slide}
                            slideNumber={idx + 1}
                            totalSlides={deck.slides.length}
                            brandKit={deck.brandKit}
                            showAnswer={showAnswers}
                            compact
                          />
                        </div>
                      </div>
                      <div className="px-2 py-1.5 bg-white border-t border-[#ECEFF4] flex items-center justify-between gap-1 text-[10px] text-[#525B6C]">
                        <span className="truncate font-medium">
                          <span className="font-mono tabular-nums mr-1 text-[#94A3B8]">{idx + 1}.</span>
                          {slide.title}
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {/* Center Stage: Live 16:9 Digital Board Preview */}
          <main
            className={`${
              mobileTab === 'stage' ? 'flex' : 'hidden'
            } lg:flex lg:col-span-7 flex-col items-center justify-start lg:justify-center p-3 sm:p-5 md:p-8 lg:overflow-y-auto lg:min-h-0`}
          >
            <div className="w-full max-w-[920px]">
              <div className="rounded-xl overflow-hidden shadow-lg border border-black/10 bg-white">
                <ResponsiveSlideFrame
                  slide={currentSlide}
                  slideNumber={safeIndex + 1}
                  totalSlides={deck.slides.length}
                  brandKit={deck.brandKit}
                  showAnswer={showAnswers}
                />
              </div>

              {/* Stage Navigation & Slide Controls */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedIndex((i) => Math.max(0, i - 1))}
                    disabled={safeIndex === 0}
                    className="p-2 rounded-lg border border-[#E2E5EB] bg-white text-[#334155] hover:bg-[#F8FAFC] disabled:opacity-40"
                    aria-label="Previous slide"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <span className="px-2.5 text-xs font-mono tabular-nums text-[#334155]">
                    {safeIndex + 1} / {deck.slides.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedIndex((i) => Math.min(deck.slides.length - 1, i + 1))}
                    disabled={safeIndex === deck.slides.length - 1}
                    className="p-2 rounded-lg border border-[#E2E5EB] bg-white text-[#334155] hover:bg-[#F8FAFC] disabled:opacity-40"
                    aria-label="Next slide"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => moveSlide(safeIndex, -1)}
                    disabled={safeIndex === 0}
                    className="p-2 rounded-lg border border-[#E2E5EB] bg-white text-[#334155] hover:bg-[#F8FAFC] disabled:opacity-40"
                    title="Move slide earlier"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveSlide(safeIndex, 1)}
                    disabled={safeIndex === deck.slides.length - 1}
                    className="p-2 rounded-lg border border-[#E2E5EB] bg-white text-[#334155] hover:bg-[#F8FAFC] disabled:opacity-40"
                    title="Move slide later"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => duplicateSlide(safeIndex)}
                    className="p-2 rounded-lg border border-[#E2E5EB] bg-white text-[#334155] hover:bg-[#F8FAFC]"
                    title="Duplicate slide"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteSlide(safeIndex)}
                    disabled={deck.slides.length <= 1}
                    className="p-2 rounded-lg border border-[#E2E5EB] bg-white text-[#64748B] hover:text-[#DC2626] disabled:opacity-40"
                    title="Delete slide"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              {/* Compact Horizontal Slide Strip for Mobile & Tablet */}
              <div className="mt-4 lg:hidden flex gap-2 overflow-x-auto pb-2 snap-x">
                {deck.slides.map((s, idx) => {
                  const active = idx === safeIndex;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSelectedIndex(idx)}
                      className={`snap-start shrink-0 w-28 sm:w-32 rounded-lg border overflow-hidden text-left bg-white transition-all ${
                        active
                          ? 'border-[#1E40AF] ring-2 ring-[#1E40AF]/25'
                          : 'border-[#E2E5EB]'
                      }`}
                    >
                      <div className="relative w-full aspect-[16/9] shrink-0 overflow-hidden bg-[#F8FAFC]">
                        <div className="absolute inset-0">
                          <SlideCanvas
                            slide={s}
                            slideNumber={idx + 1}
                            totalSlides={deck.slides.length}
                            brandKit={deck.brandKit}
                            showAnswer={showAnswers}
                            compact
                          />
                        </div>
                      </div>
                      <div className="px-1.5 py-1 border-t border-[#ECEFF4] text-[10px] truncate text-[#525B6C]">
                        <span className="font-mono mr-1 text-[#94A3B8]">{idx + 1}.</span>
                        {s.title}
                      </div>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={onOpenExport}
                className="mt-3 w-full md:hidden inline-flex items-center justify-center px-4 py-2.5 text-xs font-semibold rounded-xl bg-[#1E40AF] text-white hover:bg-[#1E3A8A]"
              >
                Download PPTX / PDF (140×78 cm)
              </button>
            </div>
          </main>

          {/* Right Inspector: Content Editor & Slide Rewrite */}
          <aside
            className={`${
              mobileTab === 'edit' ? 'flex' : 'hidden'
            } lg:flex lg:col-span-3 lg:border-l border-[#E2E5EB] bg-white flex-col lg:min-h-0`}
          >
            <div className="p-4 border-b border-[#ECEFF4]">
              <h2 className="font-display text-sm font-semibold text-[#111827]">
                Edit slide {safeIndex + 1}
              </h2>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
              <div>
                <label className="block font-medium text-[#525B6C] mb-1">Layout</label>
                <select
                  value={currentSlide.layout}
                  onChange={(e) => switchSlideLayout(safeIndex, e.target.value as SlideLayout)}
                  className="w-full rounded-lg border border-[#D4DAE3] bg-white px-3 py-2 text-xs text-[#111827] focus:outline-none focus:border-[#1E40AF]"
                >
                  {LAYOUT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-medium text-[#525B6C] mb-1">Kicker / label</label>
                <input
                  type="text"
                  value={currentSlide.kicker || ''}
                  onChange={(e) => updateSlide(safeIndex, { kicker: e.target.value })}
                  placeholder="Optional section label"
                  className="w-full rounded-lg border border-[#D4DAE3] px-3 py-2 text-xs text-[#111827] focus:outline-none focus:border-[#1E40AF]"
                />
              </div>

              <div>
                <label className="block font-medium text-[#525B6C] mb-1">Title</label>
                <input
                  type="text"
                  value={currentSlide.title}
                  onChange={(e) => updateSlide(safeIndex, { title: e.target.value })}
                  className="w-full rounded-lg border border-[#D4DAE3] px-3 py-2 text-xs text-[#111827] focus:outline-none focus:border-[#1E40AF]"
                />
              </div>

              {currentSlide.layout === 'mcq' ? (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-medium text-[#525B6C] mb-1">Question #</label>
                      <input
                        type="number"
                        min={1}
                        value={currentSlide.questionNumber ?? safeIndex}
                        onChange={(e) =>
                          updateSlide(safeIndex, { questionNumber: Number(e.target.value) })
                        }
                        className="w-full rounded-lg border border-[#D4DAE3] px-3 py-2 text-xs tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-[#525B6C] mb-1">Correct answer</label>
                      <select
                        value={currentSlide.correctAnswer || 'A'}
                        onChange={(e) =>
                          updateSlide(safeIndex, {
                            correctAnswer: e.target.value as 'A' | 'B' | 'C' | 'D',
                          })
                        }
                        className="w-full rounded-lg border border-[#D4DAE3] px-3 py-2 text-xs"
                      >
                        {(['A', 'B', 'C', 'D'] as const).map((lbl) => (
                          <option key={lbl} value={lbl}>
                            Option {lbl}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block font-medium text-[#525B6C] mb-1">Question stem</label>
                    <textarea
                      rows={3}
                      value={currentSlide.questionText || ''}
                      onChange={(e) => updateSlide(safeIndex, { questionText: e.target.value })}
                      className="w-full rounded-lg border border-[#D4DAE3] px-3 py-2 text-xs text-[#111827] focus:outline-none focus:border-[#1E40AF]"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="block font-medium text-[#525B6C]">Options</label>
                    {(['A', 'B', 'C', 'D'] as const).map((lbl) => {
                      const val =
                        currentSlide.options?.find((o) => o.label === lbl)?.text ?? '';
                      return (
                        <div key={lbl} className="flex items-center gap-2">
                          <span className="font-mono font-semibold text-[#525B6C] w-4">
                            {lbl}.
                          </span>
                          <input
                            type="text"
                            value={val}
                            onChange={(e) => updateMcqOption(lbl, e.target.value)}
                            className="flex-1 rounded-lg border border-[#D4DAE3] px-2.5 py-1.5 text-xs text-[#111827] focus:outline-none focus:border-[#1E40AF]"
                          />
                        </div>
                      );
                    })}
                  </div>

                  <div>
                    <label className="block font-medium text-[#525B6C] mb-1">Explanation</label>
                    <textarea
                      rows={3}
                      value={currentSlide.explanation || ''}
                      onChange={(e) => updateSlide(safeIndex, { explanation: e.target.value })}
                      className="w-full rounded-lg border border-[#D4DAE3] px-3 py-2 text-xs text-[#111827] focus:outline-none focus:border-[#1E40AF]"
                    />
                  </div>
                </>
              ) : currentSlide.layout === 'mcq-bilingual' ||
                currentSlide.layout === 'mcq-bilingual-stacked' ? (
                <>
                  <div className="flex rounded-lg border border-[#CBD5E1] bg-[#F1F5F9] p-0.5 text-[11px] font-medium">
                    <button
                      type="button"
                      onClick={() => updateSlide(safeIndex, { layout: 'mcq-bilingual' })}
                      className={`flex-1 py-1 rounded-md transition-colors ${
                        currentSlide.layout === 'mcq-bilingual'
                          ? 'bg-white text-[#1E40AF] shadow-sm'
                          : 'text-[#525B6C] hover:text-[#111827]'
                      }`}
                    >
                      Side by side (HI | EN)
                    </button>
                    <button
                      type="button"
                      onClick={() => updateSlide(safeIndex, { layout: 'mcq-bilingual-stacked' })}
                      className={`flex-1 py-1 rounded-md transition-colors ${
                        currentSlide.layout === 'mcq-bilingual-stacked'
                          ? 'bg-white text-[#1E40AF] shadow-sm'
                          : 'text-[#525B6C] hover:text-[#111827]'
                      }`}
                    >
                      HI → EN + space
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-medium text-[#525B6C] mb-1">Question #</label>
                      <input
                        type="number"
                        min={1}
                        value={currentSlide.questionNumber ?? safeIndex}
                        onChange={(e) =>
                          updateSlide(safeIndex, { questionNumber: Number(e.target.value) })
                        }
                        className="w-full rounded-lg border border-[#D4DAE3] px-3 py-2 text-xs tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-[#525B6C] mb-1">Correct answer</label>
                      <select
                        value={currentSlide.correctAnswer || 'A'}
                        onChange={(e) =>
                          updateSlide(safeIndex, {
                            correctAnswer: e.target.value as 'A' | 'B' | 'C' | 'D',
                          })
                        }
                        className="w-full rounded-lg border border-[#D4DAE3] px-3 py-2 text-xs"
                      >
                        {(['A', 'B', 'C', 'D'] as const).map((lbl) => (
                          <option key={lbl} value={lbl}>
                            Option {lbl}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="p-2.5 rounded-lg border border-[#E2E5EB] bg-[#F8FAFC] space-y-2">
                    <div className="text-[11px] font-semibold text-[#1E40AF]">
                      {currentSlide.layout === 'mcq-bilingual-stacked'
                        ? 'हिन्दी (Shown first on top)'
                        : 'हिन्दी (Left column)'}
                    </div>
                    <textarea
                      rows={2}
                      placeholder="प्रश्न हिन्दी में…"
                      value={currentSlide.questionTextHi || ''}
                      onChange={(e) => updateSlide(safeIndex, { questionTextHi: e.target.value })}
                      className="w-full rounded-md border border-[#D4DAE3] bg-white px-2.5 py-1.5 text-xs text-[#111827] focus:outline-none focus:border-[#1E40AF]"
                    />
                    {(['A', 'B', 'C', 'D'] as const).map((lbl) => {
                      const val =
                        currentSlide.optionsHi?.find((o) => o.label === lbl)?.text ?? '';
                      return (
                        <div key={`hi-${lbl}`} className="flex items-center gap-2">
                          <span className="font-mono font-semibold text-[#525B6C] w-4">
                            {lbl}.
                          </span>
                          <input
                            type="text"
                            placeholder={`विकल्प ${lbl}`}
                            value={val}
                            onChange={(e) => updateMcqOptionHi(lbl, e.target.value)}
                            className="flex-1 rounded-md border border-[#D4DAE3] bg-white px-2 py-1 text-xs text-[#111827] focus:outline-none focus:border-[#1E40AF]"
                          />
                        </div>
                      );
                    })}
                    <input
                      type="text"
                      placeholder="व्याख्या (हिन्दी, optional)"
                      value={currentSlide.explanationHi || ''}
                      onChange={(e) => updateSlide(safeIndex, { explanationHi: e.target.value })}
                      className="w-full rounded-md border border-[#D4DAE3] bg-white px-2 py-1 text-xs text-[#111827] focus:outline-none focus:border-[#1E40AF]"
                    />
                  </div>

                  <div className="p-2.5 rounded-lg border border-[#E2E5EB] bg-white space-y-2">
                    <div className="text-[11px] font-semibold text-[#334155]">
                      {currentSlide.layout === 'mcq-bilingual-stacked'
                        ? 'English (Shown below Hindi)'
                        : 'English (Right column)'}
                    </div>
                    <textarea
                      rows={2}
                      placeholder="Question in English…"
                      value={currentSlide.questionText || ''}
                      onChange={(e) => updateSlide(safeIndex, { questionText: e.target.value })}
                      className="w-full rounded-md border border-[#D4DAE3] px-2.5 py-1.5 text-xs text-[#111827] focus:outline-none focus:border-[#1E40AF]"
                    />
                    {(['A', 'B', 'C', 'D'] as const).map((lbl) => {
                      const val =
                        currentSlide.options?.find((o) => o.label === lbl)?.text ?? '';
                      return (
                        <div key={`en-${lbl}`} className="flex items-center gap-2">
                          <span className="font-mono font-semibold text-[#525B6C] w-4">
                            {lbl}.
                          </span>
                          <input
                            type="text"
                            placeholder={`Option ${lbl}`}
                            value={val}
                            onChange={(e) => updateMcqOption(lbl, e.target.value)}
                            className="flex-1 rounded-md border border-[#D4DAE3] px-2 py-1 text-xs text-[#111827] focus:outline-none focus:border-[#1E40AF]"
                          />
                        </div>
                      );
                    })}
                    <input
                      type="text"
                      placeholder="Explanation (English, optional)"
                      value={currentSlide.explanation || ''}
                      onChange={(e) => updateSlide(safeIndex, { explanation: e.target.value })}
                      className="w-full rounded-md border border-[#D4DAE3] px-2 py-1 text-xs text-[#111827] focus:outline-none focus:border-[#1E40AF]"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block font-medium text-[#525B6C] mb-1">Subtitle</label>
                    <textarea
                      rows={2}
                      value={currentSlide.subtitle || ''}
                      onChange={(e) => updateSlide(safeIndex, { subtitle: e.target.value })}
                      className="w-full rounded-lg border border-[#D4DAE3] px-3 py-2 text-xs text-[#111827] focus:outline-none focus:border-[#1E40AF]"
                    />
                  </div>

                  {currentSlide.layout === 'formula' && (
                    <>
                      <div>
                        <label className="block font-medium text-[#525B6C] mb-1">
                          LaTeX formula
                        </label>
                        <textarea
                          rows={2}
                          value={currentSlide.formula || ''}
                          onChange={(e) => updateSlide(safeIndex, { formula: e.target.value })}
                          className="w-full rounded-lg border border-[#D4DAE3] px-3 py-2 text-xs font-mono text-[#111827] focus:outline-none focus:border-[#1E40AF]"
                        />
                      </div>
                      <div>
                        <label className="block font-medium text-[#525B6C] mb-1">
                          Formula caption
                        </label>
                        <input
                          type="text"
                          value={currentSlide.formulaCaption || ''}
                          onChange={(e) =>
                            updateSlide(safeIndex, { formulaCaption: e.target.value })
                          }
                          className="w-full rounded-lg border border-[#D4DAE3] px-3 py-2 text-xs text-[#111827] focus:outline-none focus:border-[#1E40AF]"
                        />
                      </div>
                    </>
                  )}

                  {(currentSlide.layout === 'concept' ||
                    currentSlide.layout === 'formula' ||
                    currentSlide.layout === 'summary') && (
                    <div>
                      <label className="block font-medium text-[#525B6C] mb-1">
                        Bullet points (one per line)
                      </label>
                      <textarea
                        rows={5}
                        value={(currentSlide.bullets || []).join('\n')}
                        onChange={(e) =>
                          updateSlide(safeIndex, {
                            bullets: e.target.value
                              .split('\n')
                              .filter((line) => line.length > 0),
                          })
                        }
                        className="w-full rounded-lg border border-[#D4DAE3] px-3 py-2 text-xs text-[#111827] focus:outline-none focus:border-[#1E40AF]"
                      />
                    </div>
                  )}

                  {currentSlide.layout === 'worked-example' && (
                    <div className="space-y-2.5">
                      <label className="block font-medium text-[#525B6C]">Solution steps</label>
                      {(currentSlide.steps || []).map((st, sIdx) => (
                        <div
                          key={sIdx}
                          className="p-2.5 rounded-lg border border-[#E2E5EB] bg-[#F8FAFC] space-y-1.5"
                        >
                          <input
                            type="text"
                            value={st.stepTitle}
                            onChange={(e) => {
                              const nextSteps = (currentSlide.steps || []).map((item, i) =>
                                i === sIdx ? { ...item, stepTitle: e.target.value } : item,
                              );
                              updateSlide(safeIndex, { steps: nextSteps });
                            }}
                            placeholder={`Step ${sIdx + 1} title`}
                            className="w-full rounded border border-[#D4DAE3] bg-white px-2 py-1 text-xs font-medium"
                          />
                          <textarea
                            rows={2}
                            value={st.content}
                            onChange={(e) => {
                              const nextSteps = (currentSlide.steps || []).map((item, i) =>
                                i === sIdx ? { ...item, content: e.target.value } : item,
                              );
                              updateSlide(safeIndex, { steps: nextSteps });
                            }}
                            className="w-full rounded border border-[#D4DAE3] bg-white px-2 py-1 text-xs"
                          />
                          <input
                            type="text"
                            value={st.formula || ''}
                            onChange={(e) => {
                              const nextSteps = (currentSlide.steps || []).map((item, i) =>
                                i === sIdx ? { ...item, formula: e.target.value } : item,
                              );
                              updateSlide(safeIndex, { steps: nextSteps });
                            }}
                            placeholder="Optional LaTeX formula"
                            className="w-full rounded border border-[#D4DAE3] bg-white px-2 py-1 text-[11px] font-mono"
                          />
                        </div>
                      ))}
                    </div>
                  )}

                  {(currentSlide.layout === 'card-grid-3' ||
                    currentSlide.layout === 'card-grid-4') && (
                    <div className="space-y-2.5">
                      <label className="block font-medium text-[#525B6C]">Cards</label>
                      {(currentSlide.cards || []).map((card, cIdx) => (
                        <div
                          key={cIdx}
                          className="p-2.5 rounded-lg border border-[#E2E5EB] bg-[#F8FAFC] space-y-1.5"
                        >
                          <div className="grid grid-cols-3 gap-1.5">
                            <input
                              type="text"
                              value={card.marker || ''}
                              onChange={(e) => {
                                const nextCards = (currentSlide.cards || []).map((c, i) =>
                                  i === cIdx ? { ...c, marker: e.target.value } : c,
                                );
                                updateSlide(safeIndex, { cards: nextCards });
                              }}
                              placeholder="01"
                              className="rounded border border-[#D4DAE3] bg-white px-2 py-1 text-[11px] font-mono"
                            />
                            <select
                              value={card.accent || 'primary'}
                              onChange={(e) => {
                                const nextCards = (currentSlide.cards || []).map((c, i) =>
                                  i === cIdx
                                    ? { ...c, accent: e.target.value as 'primary' | 'secondary' }
                                    : c,
                                );
                                updateSlide(safeIndex, { cards: nextCards });
                              }}
                              className="col-span-2 rounded border border-[#D4DAE3] bg-white px-2 py-1 text-[11px]"
                            >
                              <option value="primary">Primary accent</option>
                              <option value="secondary">Secondary accent</option>
                            </select>
                          </div>
                          <input
                            type="text"
                            value={card.title}
                            onChange={(e) => {
                              const nextCards = (currentSlide.cards || []).map((c, i) =>
                                i === cIdx ? { ...c, title: e.target.value } : c,
                              );
                              updateSlide(safeIndex, { cards: nextCards });
                            }}
                            placeholder="Card title"
                            className="w-full rounded border border-[#D4DAE3] bg-white px-2 py-1 text-xs font-medium"
                          />
                          <textarea
                            rows={2}
                            value={card.body}
                            onChange={(e) => {
                              const nextCards = (currentSlide.cards || []).map((c, i) =>
                                i === cIdx ? { ...c, body: e.target.value } : c,
                              );
                              updateSlide(safeIndex, { cards: nextCards });
                            }}
                            placeholder="Card body"
                            className="w-full rounded border border-[#D4DAE3] bg-white px-2 py-1 text-xs"
                          />
                        </div>
                      ))}
                    </div>
                  )}

                  {currentSlide.layout === 'two-column' && (
                    <div className="space-y-2.5">
                      <div className="p-2.5 rounded-lg border border-[#E2E5EB] bg-[#F8FAFC] space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-[#525B6C]">Left feature panel</span>
                          <select
                            value={currentSlide.leftPanel?.variant || 'dark'}
                            onChange={(e) =>
                              updateSlide(safeIndex, {
                                leftPanel: {
                                  eyebrow: currentSlide.leftPanel?.eyebrow || '',
                                  title: currentSlide.leftPanel?.title || '',
                                  body: currentSlide.leftPanel?.body || '',
                                  variant: e.target.value as 'dark' | 'soft' | 'white',
                                },
                              })
                            }
                            className="rounded border border-[#D4DAE3] bg-white px-2 py-0.5 text-[11px]"
                          >
                            <option value="dark">Dark</option>
                            <option value="soft">Soft gray</option>
                            <option value="white">White</option>
                          </select>
                        </div>
                        <input
                          type="text"
                          value={currentSlide.leftPanel?.eyebrow || ''}
                          onChange={(e) =>
                            updateSlide(safeIndex, {
                              leftPanel: {
                                title: currentSlide.leftPanel?.title || '',
                                body: currentSlide.leftPanel?.body || '',
                                variant: currentSlide.leftPanel?.variant || 'dark',
                                eyebrow: e.target.value,
                              },
                            })
                          }
                          placeholder="Panel eyebrow"
                          className="w-full rounded border border-[#D4DAE3] bg-white px-2 py-1 text-xs"
                        />
                        <input
                          type="text"
                          value={currentSlide.leftPanel?.title || ''}
                          onChange={(e) =>
                            updateSlide(safeIndex, {
                              leftPanel: {
                                eyebrow: currentSlide.leftPanel?.eyebrow || '',
                                body: currentSlide.leftPanel?.body || '',
                                variant: currentSlide.leftPanel?.variant || 'dark',
                                title: e.target.value,
                              },
                            })
                          }
                          placeholder="Panel title"
                          className="w-full rounded border border-[#D4DAE3] bg-white px-2 py-1 text-xs font-medium"
                        />
                        <textarea
                          rows={4}
                          value={currentSlide.leftPanel?.body || ''}
                          onChange={(e) =>
                            updateSlide(safeIndex, {
                              leftPanel: {
                                eyebrow: currentSlide.leftPanel?.eyebrow || '',
                                title: currentSlide.leftPanel?.title || '',
                                variant: currentSlide.leftPanel?.variant || 'dark',
                                body: e.target.value,
                              },
                            })
                          }
                          placeholder="Panel description"
                          className="w-full rounded border border-[#D4DAE3] bg-white px-2 py-1.5 text-xs leading-relaxed"
                        />
                      </div>

                      <div>
                        <label className="block font-medium text-[#525B6C] mb-1">
                          Right heading
                        </label>
                        <input
                          type="text"
                          value={currentSlide.rightHeading || ''}
                          onChange={(e) =>
                            updateSlide(safeIndex, { rightHeading: e.target.value })
                          }
                          className="w-full rounded-lg border border-[#D4DAE3] px-3 py-1.5 text-xs"
                        />
                      </div>

                      <div>
                        <label className="block font-medium text-[#525B6C] mb-1">
                          Right body
                        </label>
                        <textarea
                          rows={3}
                          value={currentSlide.rightBody || ''}
                          onChange={(e) => updateSlide(safeIndex, { rightBody: e.target.value })}
                          className="w-full rounded-lg border border-[#D4DAE3] px-3 py-1.5 text-xs leading-relaxed"
                        />
                      </div>

                      <div>
                        <label className="block font-medium text-[#525B6C] mb-1">
                          Right bullets (one per line)
                        </label>
                        <textarea
                          rows={3}
                          value={(currentSlide.bullets || []).join('\n')}
                          onChange={(e) =>
                            updateSlide(safeIndex, {
                              bullets: e.target.value.split('\n').filter((line) => line.length > 0),
                            })
                          }
                          className="w-full rounded-lg border border-[#D4DAE3] px-3 py-1.5 text-xs"
                        />
                      </div>
                    </div>
                  )}

                  {currentSlide.layout === 'table' && (
                    <div className="space-y-2.5">
                      <div>
                        <label className="block font-medium text-[#525B6C] mb-1">
                          Header colour
                        </label>
                        <select
                          value={currentSlide.tableHeaderTone || 'secondary'}
                          onChange={(e) =>
                            updateSlide(safeIndex, {
                              tableHeaderTone: e.target.value as 'primary' | 'secondary',
                            })
                          }
                          className="w-full rounded-lg border border-[#D4DAE3] bg-white px-3 py-1.5 text-xs"
                        >
                          <option value="secondary">Secondary color</option>
                          <option value="primary">Primary color</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-medium text-[#525B6C] mb-1">
                          Headers (comma-separated)
                        </label>
                        <input
                          type="text"
                          value={(currentSlide.tableHeaders || []).join(', ')}
                          onChange={(e) =>
                            updateSlide(safeIndex, {
                              tableHeaders: e.target.value.split(',').map((s) => s.trim()),
                            })
                          }
                          className="w-full rounded-lg border border-[#D4DAE3] px-3 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block font-medium text-[#525B6C] mb-1">
                          Rows (one per line, | separated)
                        </label>
                        <textarea
                          rows={4}
                          value={(currentSlide.tableRows || []).map((r) => r.join(' | ')).join('\n')}
                          onChange={(e) =>
                            updateSlide(safeIndex, {
                              tableRows: e.target.value
                                .split('\n')
                                .filter((line) => line.trim().length > 0)
                                .map((line) => line.split('|').map((cell) => cell.trim())),
                            })
                          }
                          className="w-full rounded-lg border border-[#D4DAE3] px-3 py-1.5 text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="block font-medium text-[#525B6C] mb-1">
                          Table footnote
                        </label>
                        <input
                          type="text"
                          value={currentSlide.tableNote || ''}
                          onChange={(e) => updateSlide(safeIndex, { tableNote: e.target.value })}
                          className="w-full rounded-lg border border-[#D4DAE3] px-3 py-1.5 text-xs"
                        />
                      </div>
                    </div>
                  )}

                  {currentSlide.layout === 'chart' && (
                    <div className="space-y-2.5">
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block font-medium text-[#525B6C] mb-1">
                            Chart type
                          </label>
                          <select
                            value={currentSlide.chartData?.type || 'bar'}
                            onChange={(e) =>
                              updateSlide(safeIndex, {
                                chartData: {
                                  type: e.target.value as
                                    | 'bar'
                                    | 'horizontal-bar'
                                    | 'line'
                                    | 'area'
                                    | 'pie'
                                    | 'donut',
                                  unit: currentSlide.chartData?.unit,
                                  series: currentSlide.chartData?.series || [
                                    { label: 'A', value: 40 },
                                    { label: 'B', value: 65 },
                                  ],
                                  sourceNote: currentSlide.chartData?.sourceNote,
                                },
                              })
                            }
                            className="w-full rounded-lg border border-[#D4DAE3] bg-white px-2.5 py-1.5 text-xs"
                          >
                            <option value="bar">Bar chart</option>
                            <option value="horizontal-bar">Horizontal bar</option>
                            <option value="line">Line graph</option>
                            <option value="area">Area graph</option>
                            <option value="pie">Pie chart</option>
                            <option value="donut">Donut chart</option>
                          </select>
                        </div>
                        <div>
                          <label className="block font-medium text-[#525B6C] mb-1">
                            Value unit
                          </label>
                          <input
                            type="text"
                            value={currentSlide.chartData?.unit || ''}
                            onChange={(e) =>
                              updateSlide(safeIndex, {
                                chartData: {
                                  type: currentSlide.chartData?.type || 'bar',
                                  unit: e.target.value,
                                  series: currentSlide.chartData?.series || [],
                                  sourceNote: currentSlide.chartData?.sourceNote,
                                },
                              })
                            }
                            placeholder="% or km"
                            className="w-full rounded-lg border border-[#D4DAE3] px-2.5 py-1.5 text-xs"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block font-medium text-[#525B6C] mb-1">
                          Data points (Label | Value, one per line)
                        </label>
                        <textarea
                          rows={5}
                          value={(currentSlide.chartData?.series || [])
                            .map((pt) => `${pt.label} | ${pt.value}`)
                            .join('\n')}
                          onChange={(e) => {
                            const parsed = e.target.value
                              .split('\n')
                              .map((line) => line.trim())
                              .filter(Boolean)
                              .map((line) => {
                                const [lbl, valRaw] = line.split('|');
                                const num = Number((valRaw ?? '0').trim());
                                return {
                                  label: (lbl ?? '').trim() || 'Item',
                                  value: Number.isFinite(num) ? num : 0,
                                };
                              });
                            updateSlide(safeIndex, {
                              chartData: {
                                type: currentSlide.chartData?.type || 'bar',
                                unit: currentSlide.chartData?.unit,
                                series: parsed,
                                sourceNote: currentSlide.chartData?.sourceNote,
                              },
                            });
                          }}
                          className="w-full rounded-lg border border-[#D4DAE3] px-3 py-1.5 text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="block font-medium text-[#525B6C] mb-1">
                          Chart source note
                        </label>
                        <input
                          type="text"
                          value={currentSlide.chartData?.sourceNote || ''}
                          onChange={(e) =>
                            updateSlide(safeIndex, {
                              chartData: {
                                type: currentSlide.chartData?.type || 'bar',
                                unit: currentSlide.chartData?.unit,
                                series: currentSlide.chartData?.series || [],
                                sourceNote: e.target.value,
                              },
                            })
                          }
                          className="w-full rounded-lg border border-[#D4DAE3] px-3 py-1.5 text-xs"
                        />
                      </div>
                    </div>
                  )}

                  {(currentSlide.layout === 'image-text' || currentSlide.layout === 'visual') && (
                    <div className="space-y-2.5">
                      <div>
                        <label className="block font-medium text-[#525B6C] mb-1">
                          Slide image
                        </label>
                        <div className="flex items-center gap-2">
                          <label className="inline-flex items-center px-3 py-1.5 rounded-lg border border-[#D4DAE3] bg-white hover:bg-[#F8FAFC] text-xs font-medium text-[#111827] cursor-pointer">
                            {currentSlide.imageDataUrl ? 'Replace image' : 'Upload image'}
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              onChange={(e) => {
                                handleSlideImageUpload(e.target.files?.[0]);
                                e.target.value = '';
                              }}
                              className="hidden"
                            />
                          </label>
                          {currentSlide.imageDataUrl && (
                            <button
                              type="button"
                              onClick={() => updateSlide(safeIndex, { imageDataUrl: undefined })}
                              className="text-[11px] text-[#64748B] hover:text-[#DC2626]"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      </div>
                      <div>
                        <label className="block font-medium text-[#525B6C] mb-1">
                          Placeholder label
                        </label>
                        <input
                          type="text"
                          value={currentSlide.imageLabel || ''}
                          onChange={(e) => updateSlide(safeIndex, { imageLabel: e.target.value })}
                          className="w-full rounded-lg border border-[#D4DAE3] px-3 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block font-medium text-[#525B6C] mb-1">
                          Image caption
                        </label>
                        <input
                          type="text"
                          value={currentSlide.imageCaption || ''}
                          onChange={(e) => updateSlide(safeIndex, { imageCaption: e.target.value })}
                          className="w-full rounded-lg border border-[#D4DAE3] px-3 py-1.5 text-xs"
                        />
                      </div>
                      {currentSlide.layout === 'image-text' && (
                        <>
                          <div>
                            <label className="block font-medium text-[#525B6C] mb-1">
                              Text heading
                            </label>
                            <input
                              type="text"
                              value={currentSlide.rightHeading || ''}
                              onChange={(e) =>
                                updateSlide(safeIndex, { rightHeading: e.target.value })
                              }
                              className="w-full rounded-lg border border-[#D4DAE3] px-3 py-1.5 text-xs"
                            />
                          </div>
                          <div>
                            <label className="block font-medium text-[#525B6C] mb-1">
                              Bullet points (one per line)
                            </label>
                            <textarea
                              rows={3}
                              value={(currentSlide.bullets || []).join('\n')}
                              onChange={(e) =>
                                updateSlide(safeIndex, {
                                  bullets: e.target.value
                                    .split('\n')
                                    .filter((line) => line.length > 0),
                                })
                              }
                              className="w-full rounded-lg border border-[#D4DAE3] px-3 py-1.5 text-xs"
                            />
                          </div>
                        </>
                      )}
                    </div>
                  )}

                  {currentSlide.layout === 'quote' && (
                    <div className="space-y-2.5">
                      <div>
                        <label className="block font-medium text-[#525B6C] mb-1">
                          Quote / takeaway text
                        </label>
                        <textarea
                          rows={3}
                          value={currentSlide.quoteText || ''}
                          onChange={(e) => updateSlide(safeIndex, { quoteText: e.target.value })}
                          className="w-full rounded-lg border border-[#D4DAE3] px-3 py-2 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block font-medium text-[#525B6C] mb-1">
                          Attribution / source
                        </label>
                        <input
                          type="text"
                          value={currentSlide.quoteAttribution || ''}
                          onChange={(e) =>
                            updateSlide(safeIndex, { quoteAttribution: e.target.value })
                          }
                          className="w-full rounded-lg border border-[#D4DAE3] px-3 py-1.5 text-xs"
                        />
                      </div>
                      <label className="flex items-center gap-2 text-xs text-[#334155] cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={Boolean(currentSlide.quoteDark)}
                          onChange={(e) => updateSlide(safeIndex, { quoteDark: e.target.checked })}
                          className="rounded border-[#CBD5E1] text-[#1E40AF]"
                        />
                        Use dark background
                      </label>
                    </div>
                  )}

                  {currentSlide.layout === 'comparison' && (
                    <div className="space-y-2.5">
                      <div className="p-2.5 rounded-lg border border-[#E2E5EB] bg-[#F8FAFC] space-y-1.5">
                        <input
                          type="text"
                          value={currentSlide.comparisonLeft?.title || ''}
                          onChange={(e) =>
                            updateSlide(safeIndex, {
                              comparisonLeft: {
                                title: e.target.value,
                                items: currentSlide.comparisonLeft?.items || [],
                              },
                            })
                          }
                          placeholder="Left title"
                          className="w-full rounded border border-[#D4DAE3] bg-white px-2 py-1 text-xs font-medium"
                        />
                        <textarea
                          rows={3}
                          value={(currentSlide.comparisonLeft?.items || []).join('\n')}
                          onChange={(e) =>
                            updateSlide(safeIndex, {
                              comparisonLeft: {
                                title: currentSlide.comparisonLeft?.title || '',
                                items: e.target.value.split('\n').filter((l) => l.length > 0),
                              },
                            })
                          }
                          placeholder="Left items (one per line)"
                          className="w-full rounded border border-[#D4DAE3] bg-white px-2 py-1 text-xs"
                        />
                      </div>
                      <div className="p-2.5 rounded-lg border border-[#E2E5EB] bg-[#F8FAFC] space-y-1.5">
                        <input
                          type="text"
                          value={currentSlide.comparisonRight?.title || ''}
                          onChange={(e) =>
                            updateSlide(safeIndex, {
                              comparisonRight: {
                                title: e.target.value,
                                items: currentSlide.comparisonRight?.items || [],
                              },
                            })
                          }
                          placeholder="Right title"
                          className="w-full rounded border border-[#D4DAE3] bg-white px-2 py-1 text-xs font-medium"
                        />
                        <textarea
                          rows={3}
                          value={(currentSlide.comparisonRight?.items || []).join('\n')}
                          onChange={(e) =>
                            updateSlide(safeIndex, {
                              comparisonRight: {
                                title: currentSlide.comparisonRight?.title || '',
                                items: e.target.value.split('\n').filter((l) => l.length > 0),
                              },
                            })
                          }
                          placeholder="Right items (one per line)"
                          className="w-full rounded border border-[#D4DAE3] bg-white px-2 py-1 text-xs"
                        />
                      </div>
                    </div>
                  )}

                  {currentSlide.layout === 'timeline' && (
                    <div>
                      <label className="block font-medium text-[#525B6C] mb-1">
                        Timeline events (Label | Title | Detail, one per line)
                      </label>
                      <textarea
                        rows={5}
                        value={(currentSlide.timelineItems || [])
                          .map((t) => `${t.label} | ${t.title} | ${t.body || ''}`)
                          .join('\n')}
                        onChange={(e) => {
                          const parsed = e.target.value
                            .split('\n')
                            .map((line) => line.trim())
                            .filter(Boolean)
                            .map((line, i) => {
                              const [label, title, ...rest] = line.split('|');
                              return {
                                label: (label || `Step ${i + 1}`).trim(),
                                title: (title || '').trim() || `Milestone ${i + 1}`,
                                body: rest.join('|').trim() || undefined,
                              };
                            });
                          updateSlide(safeIndex, { timelineItems: parsed });
                        }}
                        className="w-full rounded-lg border border-[#D4DAE3] px-3 py-1.5 text-xs font-mono"
                      />
                    </div>
                  )}

                  {currentSlide.layout === 'kpi-grid' && (
                    <div>
                      <label className="block font-medium text-[#525B6C] mb-1">
                        KPI stats (Value | Label | Detail, one per line)
                      </label>
                      <textarea
                        rows={4}
                        value={(currentSlide.stats || [])
                          .map((st) => `${st.value} | ${st.label} | ${st.detail || ''}`)
                          .join('\n')}
                        onChange={(e) => {
                          const parsed = e.target.value
                            .split('\n')
                            .map((line) => line.trim())
                            .filter(Boolean)
                            .map((line) => {
                              const [value, label, ...rest] = line.split('|');
                              return {
                                value: (value || '0').trim(),
                                label: (label || 'Metric').trim(),
                                detail: rest.join('|').trim() || undefined,
                              };
                            });
                          updateSlide(safeIndex, { stats: parsed });
                        }}
                        className="w-full rounded-lg border border-[#D4DAE3] px-3 py-1.5 text-xs font-mono"
                      />
                    </div>
                  )}

                  {currentSlide.layout === 'process-flow' && (
                    <div>
                      <label className="block font-medium text-[#525B6C] mb-1">
                        Flow steps (Badge | Title | Detail, one per line)
                      </label>
                      <textarea
                        rows={5}
                        value={(currentSlide.flowSteps || [])
                          .map((fs, i) => `${fs.badge || i + 1} | ${fs.title} | ${fs.detail || ''}`)
                          .join('\n')}
                        onChange={(e) => {
                          const parsed = e.target.value
                            .split('\n')
                            .map((line) => line.trim())
                            .filter(Boolean)
                            .map((line, i) => {
                              const [badge, title, ...rest] = line.split('|');
                              return {
                                badge: (badge || String(i + 1)).trim(),
                                title: (title || `Step ${i + 1}`).trim(),
                                detail: rest.join('|').trim() || undefined,
                              };
                            });
                          updateSlide(safeIndex, { flowSteps: parsed });
                        }}
                        className="w-full rounded-lg border border-[#D4DAE3] px-3 py-1.5 text-xs font-mono"
                      />
                    </div>
                  )}

                  <label className="flex items-center gap-2 text-xs text-[#334155] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={Boolean(currentSlide.showAccentRule)}
                      onChange={(e) =>
                        updateSlide(safeIndex, { showAccentRule: e.target.checked })
                      }
                      className="rounded border-[#CBD5E1] text-[#1E40AF]"
                    />
                    Show short accent rule
                  </label>

                  <div>
                    <label className="block font-medium text-[#525B6C] mb-1">
                      Highlight / callout note
                    </label>
                    <textarea
                      rows={2}
                      value={currentSlide.callout || ''}
                      onChange={(e) => updateSlide(safeIndex, { callout: e.target.value })}
                      className="w-full rounded-lg border border-[#D4DAE3] px-3 py-2 text-xs text-[#111827] focus:outline-none focus:border-[#1E40AF]"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block font-medium text-[#525B6C] mb-1">
                  Teacher speaker notes
                </label>
                <textarea
                  rows={2}
                  value={currentSlide.speakerNotes || ''}
                  onChange={(e) => updateSlide(safeIndex, { speakerNotes: e.target.value })}
                  className="w-full rounded-lg border border-[#D4DAE3] px-3 py-2 text-xs text-[#111827] focus:outline-none focus:border-[#1E40AF]"
                />
              </div>

              {/* Quick Rewrite Bar */}
              <div className="pt-4 border-t border-[#ECEFF4]">
                <label className="block font-semibold text-[#111827] mb-1.5">
                  Rewrite this slide
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={refineInput}
                    onChange={(e) => setRefineInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleRefineSlide();
                    }}
                    placeholder="e.g. Simplify wording or add hint"
                    className="flex-1 min-w-0 rounded-lg border border-[#D4DAE3] px-2.5 py-2 text-xs focus:outline-none focus:border-[#1E40AF]"
                  />
                  <button
                    type="button"
                    onClick={handleRefineSlide}
                    disabled={isRefining || !refineInput.trim()}
                    className="px-3 py-2 rounded-lg bg-[#111827] text-white text-xs font-medium hover:bg-[#1F2937] disabled:opacity-45 shrink-0"
                  >
                    {isRefining ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Apply'}
                  </button>
                </div>
                {refineError && <p className="mt-1.5 text-[11px] text-[#DC2626]">{refineError}</p>}
              </div>
            </div>
          </aside>
        </div>
      </div>

      {/* Fullscreen Digital Board Presentation Mode */}
      {isPresenting && (
        <div className="fixed inset-0 z-50 bg-[#0A0D12] flex flex-col items-center justify-center p-3 sm:p-6 md:p-8 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="w-full max-w-[1280px] flex-1 flex items-center justify-center min-h-0">
            <div className="w-full rounded-lg overflow-hidden shadow-2xl">
              <ResponsiveSlideFrame
                slide={currentSlide}
                slideNumber={safeIndex + 1}
                totalSlides={deck.slides.length}
                brandKit={deck.brandKit}
                showAnswer={showAnswers}
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-2 sm:gap-3 text-white/90 text-xs">
            <button
              type="button"
              onClick={() => setSelectedIndex((i) => Math.max(0, i - 1))}
              disabled={safeIndex === 0}
              className="px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-35"
            >
              Prev
            </button>
            <span className="font-mono tabular-nums px-1">
              {safeIndex + 1} / {deck.slides.length}
            </span>
            <button
              type="button"
              onClick={() => setSelectedIndex((i) => Math.min(deck.slides.length - 1, i + 1))}
              disabled={safeIndex === deck.slides.length - 1}
              className="px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-35"
            >
              Next
            </button>
            <button
              type="button"
              onClick={() => setShowAnswers((v) => !v)}
              className="px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20"
            >
              {showAnswers ? 'Hide answer' : 'Reveal answer'}
            </button>
            <button
              type="button"
              onClick={() => setIsPresenting(false)}
              className="px-3.5 py-2 rounded-lg bg-white/15 hover:bg-white/25 inline-flex items-center gap-1"
            >
              <X className="h-3.5 w-3.5" />
              Exit
            </button>
          </div>
        </div>
      )}
    </>
  );
}
