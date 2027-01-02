import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  FileText,
  Grid3x3,
  ImagePlus,
  KeyRound,
  Languages,
  Layers,
  ListOrdered,
  Loader2,
  MapPin,
  Maximize2,
  Move,
  Palette,
  Plus,
  Redo2,
  RotateCcw,
  Search,
  Sparkles,
  StickyNote,
  Trash2,
  Type,
  Undo2,
  Upload,
  Wand2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  ChangeEvent,
  ClipboardEvent,
  DragEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { PRESET_THEMES } from '../data/presets';
import {
  DiagramPin,
  GeneratedDeck,
  ImageFilterMode,
  LabeledDiagramData,
  McqOption,
  Slide,
  SlideImageOverlay,
  SlideLayout,
  ThemePalette,
  UploadedNoteImage,
} from '../types/deck';
import { getImageAspectRatio, optimizeOverlayImageFile } from '../utils/imageEnhance';
import { autoSpreadDiagramPins } from './LabeledDiagramStage';
import PresentAnnotator from './PresentAnnotator';
import SlideCanvas from './SlideCanvas';
import ResponsiveSlideFrame from './ResponsiveSlideFrame';
import {
  DEFAULT_FONT_SCALE,
  MAX_FONT_SCALE,
  MIN_FONT_SCALE,
  isMcqSlide,
  needsBilingualTranslation,
  normalizeFontScale,
} from '../utils/mcqHelpers';
import { convertPdfToImages } from '../utils/pdfToImages';
import {
  paginateOverflowSlides,
  paginateSingleSlide,
  slideHasOverflow,
} from '../utils/slidePagination';
import { extractPaletteFromImage } from '../utils/imagePalette';

async function optimizeStudioImage(file: File): Promise<{
  dataUrl: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  sizeBytes: number;
}> {
  const rawUrl: string = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.readAsDataURL(file);
  });
  if (file.size <= 450 * 1024) {
    return {
      dataUrl: rawUrl,
      mimeType: (file.type || 'image/png') as 'image/jpeg' | 'image/png' | 'image/webp',
      sizeBytes: file.size,
    };
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 2000;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const targetW = Math.max(1, Math.round(img.width * scale));
      const targetH = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({
          dataUrl: rawUrl,
          mimeType: (file.type || 'image/png') as 'image/jpeg' | 'image/png' | 'image/webp',
          sizeBytes: file.size,
        });
        return;
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.drawImage(img, 0, 0, targetW, targetH);
      const jpegUrl = canvas.toDataURL('image/jpeg', 0.88);
      resolve({
        dataUrl: jpegUrl,
        mimeType: 'image/jpeg',
        sizeBytes: Math.round(((jpegUrl.length - 23) * 3) / 4),
      });
    };
    img.onerror = () =>
      resolve({
        dataUrl: rawUrl,
        mimeType: (file.type || 'image/png') as 'image/jpeg' | 'image/png' | 'image/webp',
        sizeBytes: file.size,
      });
    img.src = rawUrl;
  });
}

interface SlideStudioViewProps {
  deck: GeneratedDeck;
  onUpdateDeck: (deck: GeneratedDeck) => void;
  onOpenExport: () => void;
  onActiveSlideChange?: (index: number) => void;
  onPaletteSelect?: (palette: ThemePalette) => void;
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
  { value: 'mindmap', label: 'M · Mind Map / Concept Tree' },
  { value: 'labeled-diagram', label: 'N · Labeled Map / Diagram' },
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
  onPaletteSelect,
}: SlideStudioViewProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [showAnswers, setShowAnswers] = useState(true);
  const [isPresenting, setIsPresenting] = useState(false);
  const [refineInput, setRefineInput] = useState('');
  const [isRefining, setIsRefining] = useState(false);
  const [refineError, setRefineError] = useState<string | null>(null);
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [showRibbonAddMenu, setShowRibbonAddMenu] = useState(false);
  const [showTranslateMenu, setShowTranslateMenu] = useState(false);
  const [showThemeMenu, setShowThemeMenu] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [translateNotice, setTranslateNotice] = useState<{
    tone: 'ok' | 'error';
    text: string;
  } | null>(null);
  const [slideQuery, setSlideQuery] = useState('');
  const [mobileTab, setMobileTab] = useState<'stage' | 'slides' | 'edit'>('stage');
  const [canvasZoom, setCanvasZoom] = useState<number>(100);
  const [showNotesDrawer, setShowNotesDrawer] = useState(false);
  const [interactionMode, setInteractionMode] = useState<'edit' | 'move'>('edit');
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
  const [selectedOverlayId, setSelectedOverlayId] = useState<string | null>(null);
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);
  const [addPinMode, setAddPinMode] = useState(false);
  const [showGrid, setShowGrid] = useState(false);
  const [isAutoLabelingMap, setIsAutoLabelingMap] = useState(false);
  const [presentLabelsVisible, setPresentLabelsVisible] = useState(true);
  const insertOverlayInputRef = useRef<HTMLInputElement>(null);
  const stageWrapRef = useRef<HTMLDivElement>(null);
  const [canvasRegionList, setCanvasRegionList] = useState<Array<{ id: string; label: string }>>([]);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [showAiAppendModal, setShowAiAppendModal] = useState(false);
  const [aiAppendPrompt, setAiAppendPrompt] = useState('');
  const [aiAppendImages, setAiAppendImages] = useState<UploadedNoteImage[]>([]);
  const [aiAppendReplicationFocus, setAiAppendReplicationFocus] = useState<
    'auto' | 'labeled-diagram' | 'table' | 'mindmap' | 'process-flow' | 'chart' | 'comparison' | 'mcq'
  >('auto');
  const [aiAppendOverflowMode, setAiAppendOverflowMode] = useState<'shift' | 'fit'>('shift');
  const [aiAppendCount, setAiAppendCount] = useState<number | 'auto'>(3);
  const [aiAppendBilingual, setAiAppendBilingual] = useState(false);
  const [isAiAppending, setIsAiAppending] = useState(false);
  const [isConvertingAiPdf, setIsConvertingAiPdf] = useState(false);
  const [isAiAppendDragging, setIsAiAppendDragging] = useState(false);
  const [aiAppendError, setAiAppendError] = useState<string | null>(null);
  const aiAppendFileRef = useRef<HTMLInputElement>(null);
  const [rebuildFocus, setRebuildFocus] = useState<
    'auto' | 'labeled-diagram' | 'table' | 'mindmap' | 'process-flow' | 'chart' | 'comparison' | 'mcq'
  >('auto');
  const [rebuildOverflowMode, setRebuildOverflowMode] = useState<'shift' | 'fit'>('shift');
  const [isRebuildingImage, setIsRebuildingImage] = useState(false);
  const [isExtractingPalette, setIsExtractingPalette] = useState(false);
  const [lastExtractedContent, setLastExtractedContent] = useState<string | null>(null);
  const [showExtractedContent, setShowExtractedContent] = useState(false);

  // Undo / Redo history stack (up to 40 deck snapshots)
  const [historyPast, setHistoryPast] = useState<GeneratedDeck[]>([]);
  const [historyFuture, setHistoryFuture] = useState<GeneratedDeck[]>([]);
  const lastDeckIdRef = useRef<string>(deck.id);
  const lastBurstRef = useRef<{ key: string; at: number }>({ key: '', at: 0 });

  useEffect(() => {
    if (lastDeckIdRef.current !== deck.id) {
      lastDeckIdRef.current = deck.id;
      setHistoryPast([]);
      setHistoryFuture([]);
      setTranslateNotice(null);
      lastBurstRef.current = { key: '', at: 0 };
    }
  }, [deck.id]);

  const commitDeckUpdate = useCallback(
    (nextDeck: GeneratedDeck, burstKey?: string) => {
      const now = Date.now();
      const isSameBurst =
        Boolean(burstKey) &&
        lastBurstRef.current.key === burstKey &&
        now - lastBurstRef.current.at < 900;

      if (!isSameBurst) {
        setHistoryPast((prev) => [...prev.slice(-39), deck]);
        setHistoryFuture([]);
      }
      lastBurstRef.current = { key: burstKey || '', at: now };
      onUpdateDeck(nextDeck);
    },
    [deck, onUpdateDeck],
  );

  const handleUndo = useCallback(() => {
    setHistoryPast((prev) => {
      if (prev.length === 0) return prev;
      const previous = prev[prev.length - 1];
      setHistoryFuture((f) => [deck, ...f.slice(0, 39)]);
      onUpdateDeck(previous);
      return prev.slice(0, -1);
    });
  }, [deck, onUpdateDeck]);

  const handleRedo = useCallback(() => {
    setHistoryFuture((prev) => {
      if (prev.length === 0) return prev;
      const next = prev[0];
      setHistoryPast((p) => [...p.slice(-39), deck]);
      onUpdateDeck(next);
      return prev.slice(1);
    });
  }, [deck, onUpdateDeck]);

  const safeIndex = Math.min(selectedIndex, Math.max(0, deck.slides.length - 1));
  const currentSlide = deck.slides[safeIndex];

  const missingBilingualCount = useMemo(
    () => deck.slides.filter((s) => needsBilingualTranslation(s)).length,
    [deck.slides],
  );

  const currentLayoutLabel = useMemo(
    () => LAYOUT_OPTIONS.find((o) => o.value === currentSlide?.layout)?.label || currentSlide?.layout || '',
    [currentSlide?.layout],
  );

  useEffect(() => {
    onActiveSlideChange?.(safeIndex);
    setSelectedElementId(null);
    setSelectedOverlayId(null);
    setSelectedPinId(null);
    setAddPinMode(false);
    setPresentLabelsVisible(true);
  }, [safeIndex, onActiveSlideChange]);

  useEffect(() => {
    const root = stageWrapRef.current;
    if (!root || (interactionMode !== 'move' && !(currentSlide?.elementOffsets && Object.keys(currentSlide.elementOffsets).length > 0))) {
      setCanvasRegionList([]);
      return;
    }
    const raf = window.requestAnimationFrame(() => {
      const nodes = root.querySelectorAll('[data-region-id]');
      const items: Array<{ id: string; label: string }> = [];
      const seen = new Set<string>();
      nodes.forEach((el) => {
        const id = el.getAttribute('data-region-id');
        if (!id || seen.has(id)) return;
        seen.add(id);
        items.push({ id, label: el.getAttribute('data-region-label') || id });
      });
      setCanvasRegionList(items);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [interactionMode, safeIndex, currentSlide]);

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
        slide.questionTextHi || '',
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

      if (!isEditing && (e.ctrlKey || e.metaKey)) {
        const key = e.key.toLowerCase();
        if (key === 'z' && !e.shiftKey) {
          e.preventDefault();
          handleUndo();
          return;
        }
        if ((key === 'z' && e.shiftKey) || key === 'y') {
          e.preventDefault();
          handleRedo();
          return;
        }
        if (key === 'd') {
          e.preventDefault();
          setSelectedIndex((cur) => {
            const idx = Math.min(cur, Math.max(0, deck.slides.length - 1));
            const src = deck.slides[idx];
            if (!src) return cur;
            const clone: Slide = {
              ...src,
              id: `slide-${Date.now()}-dup`,
              mindmapData: src.mindmapData
                ? {
                    ...src.mindmapData,
                    branches: src.mindmapData.branches.map((b) => ({
                      ...b,
                      children: b.children ? [...b.children] : undefined,
                    })),
                  }
                : undefined,
            };
            const nextSlides = [
              ...deck.slides.slice(0, idx + 1),
              clone,
              ...deck.slides.slice(idx + 1),
            ];
            commitDeckUpdate({ ...deck, slides: nextSlides, updatedAt: new Date().toISOString() });
            return idx + 1;
          });
          return;
        }
      }

      if (isEditing || e.metaKey || e.ctrlKey || e.altKey) return;
      if (interactionMode === 'move' && selectedElementId && currentSlide) {
        const step = e.shiftKey ? 2 : 0.5;
        const clampOffset = (v: number) => Math.round(Math.max(-55, Math.min(55, v)) * 10) / 10;
        if (e.key === 'Escape') {
          e.preventDefault();
          setSelectedElementId(null);
          return;
        }
        if (
          e.key === 'ArrowLeft' ||
          e.key === 'ArrowRight' ||
          e.key === 'ArrowUp' ||
          e.key === 'ArrowDown'
        ) {
          e.preventDefault();
          const cur = currentSlide.elementOffsets?.[selectedElementId] ?? { dx: 0, dy: 0 };
          const ddx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
          const ddy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
          const nextOffsets = {
            ...(currentSlide.elementOffsets || {}),
            [selectedElementId]: {
              dx: clampOffset(cur.dx + ddx),
              dy: clampOffset(cur.dy + ddy),
            },
          };
          const nextSlides = deck.slides.map((s, i) =>
            i === safeIndex ? { ...s, elementOffsets: nextOffsets } : s,
          );
          commitDeckUpdate(
            { ...deck, slides: nextSlides, updatedAt: new Date().toISOString() },
            `move-${safeIndex}-${selectedElementId}`,
          );
          return;
        }
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setSelectedIndex((prev) => Math.min(deck.slides.length - 1, prev + 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setSelectedIndex((prev) => Math.max(0, prev - 1));
      } else if (e.key === 'Home') {
        e.preventDefault();
        setSelectedIndex(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        setSelectedIndex(Math.max(0, deck.slides.length - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    isPresenting,
    deck,
    handleUndo,
    handleRedo,
    commitDeckUpdate,
    interactionMode,
    selectedElementId,
    currentSlide,
    safeIndex,
  ]);

  const updateSlide = (idx: number, patch: Partial<Slide>) => {
    const nextSlides = deck.slides.map((s, i) => (i === idx ? { ...s, ...patch } : s));
    const burstKey = patch.layout
      ? undefined
      : `slide-${idx}-${Object.keys(patch).sort().join(',')}`;
    commitDeckUpdate(
      {
        ...deck,
        slides: nextSlides,
        updatedAt: new Date().toISOString(),
      },
      burstKey,
    );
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
    if (layout === 'mindmap') {
      return {
        id,
        layout,
        kicker: 'Mind Map',
        title: 'Concept Map Overview',
        mindmapData: {
          center: 'Core Topic',
          subtitle: 'Key branches & hierarchy',
          style: 'radial',
          branches: [
            { title: 'Branch 1', detail: 'Definition & scope', children: ['Key fact A', 'Key fact B'], accent: 'primary' },
            { title: 'Branch 2', detail: 'Core mechanism', children: ['Step or rule 1', 'Step or rule 2'], accent: 'secondary' },
            { title: 'Branch 3', detail: 'Applications', children: ['Use case 1', 'Use case 2'], accent: 'primary' },
            { title: 'Branch 4', detail: 'Exceptions & tips', children: ['Important caveat'], accent: 'secondary' },
          ],
        },
      };
    }
    if (layout === 'labeled-diagram') {
      return {
        id,
        layout,
        kicker: 'Labeled Map / Diagram',
        title: 'Handwritten Map & Labels',
        subtitle: 'Upload map image or click pins to annotate',
        diagramData: {
          diagramType: 'map',
          backgroundMode: 'hybrid',
          showLabels: true,
          showPinNumbers: true,
          showLeaderLines: true,
          showLegend: false,
          imageFilter: 'clean',
          pins: [],
          arrows: [],
          legend: [],
        },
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
    } else if (newLayout === 'mindmap' && !src.mindmapData?.branches?.length) {
      patch.mindmapData = {
        center: src.title || template.mindmapData!.center,
        subtitle: src.subtitle || template.mindmapData!.subtitle,
        style: 'radial',
        branches:
          src.bullets && src.bullets.length > 0
            ? src.bullets.slice(0, 6).map((b, bIdx) => ({
                title: `Point ${bIdx + 1}`,
                detail: b,
                accent: bIdx % 2 === 0 ? 'primary' : 'secondary',
              }))
            : template.mindmapData!.branches,
      };
    } else if (newLayout === 'labeled-diagram' && !src.diagramData) {
      patch.diagramData = {
        ...template.diagramData!,
        backgroundMode: src.imageDataUrl ? 'hybrid' : 'vector',
      };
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
    commitDeckUpdate({
      ...deck,
      slides: nextSlides,
      updatedAt: new Date().toISOString(),
    });
    setSelectedIndex(insertAt);
    setShowAddMenu(false);
    setShowRibbonAddMenu(false);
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
      mindmapData: src.mindmapData
        ? {
            ...src.mindmapData,
            branches: src.mindmapData.branches.map((b) => ({
              ...b,
              children: b.children ? [...b.children] : undefined,
            })),
          }
        : undefined,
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
    commitDeckUpdate({ ...deck, slides: nextSlides, updatedAt: new Date().toISOString() });
    setSelectedIndex(idx + 1);
  };

  const reorderSlide = (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0 || fromIdx >= deck.slides.length || toIdx >= deck.slides.length) {
      return;
    }
    const nextSlides = [...deck.slides];
    const [moved] = nextSlides.splice(fromIdx, 1);
    nextSlides.splice(toIdx, 0, moved);
    commitDeckUpdate({ ...deck, slides: nextSlides, updatedAt: new Date().toISOString() });
    setSelectedIndex(toIdx);
  };

  const moveSlide = (idx: number, dir: -1 | 1) => {
    reorderSlide(idx, idx + dir);
  };

  const deleteSlide = (idx: number) => {
    if (deck.slides.length <= 1) return;
    const nextSlides = deck.slides.filter((_, i) => i !== idx);
    commitDeckUpdate({ ...deck, slides: nextSlides, updatedAt: new Date().toISOString() });
    setSelectedIndex(Math.max(0, Math.min(idx, nextSlides.length - 1)));
  };

  const handleSplitOverflowSlide = (idx: number) => {
    const src = deck.slides[idx];
    if (!src) return;
    const cleanSrc: Slide = { ...src, fitToSlide: false, slideFontScale: undefined };
    const parts = paginateSingleSlide(cleanSrc);
    if (parts.length <= 1) return;
    const nextSlides = [
      ...deck.slides.slice(0, idx),
      ...parts,
      ...deck.slides.slice(idx + 1),
    ];
    commitDeckUpdate({
      ...deck,
      slides: nextSlides,
      updatedAt: new Date().toISOString(),
    });
    setTranslateNotice({
      tone: 'ok',
      text: `Shifted overflowing points across ${parts.length} clean slides.`,
    });
  };

  const handleToggleFitOnSameSlide = (idx: number) => {
    const src = deck.slides[idx];
    if (!src) return;
    if (src.fitToSlide) {
      updateSlide(idx, { fitToSlide: false, slideFontScale: undefined });
      setTranslateNotice({
        tone: 'ok',
        text: `Restored standard spacing on slide #${idx + 1}.`,
      });
    } else {
      updateSlide(idx, {
        fitToSlide: true,
        slideFontScale: src.slideFontScale ?? 0.85,
      });
      setTranslateNotice({
        tone: 'ok',
        text: `Adjusted & fit all content cleanly onto slide #${idx + 1}.`,
      });
    }
  };

  const adjustCurrentSlideFontScale = (delta: number) => {
    if (!currentSlide) return;
    const cur = currentSlide.slideFontScale ?? 1;
    const next = Math.max(0.7, Math.min(1.25, Math.round((cur + delta) * 100) / 100));
    updateSlide(safeIndex, { slideFontScale: next === 1 ? undefined : next });
  };

  const nudgeSelectedElement = (ddx: number, ddy: number) => {
    if (!currentSlide || !selectedElementId) return;
    const clampOffset = (v: number) => Math.round(Math.max(-55, Math.min(55, v)) * 10) / 10;
    const cur = currentSlide.elementOffsets?.[selectedElementId] ?? { dx: 0, dy: 0 };
    updateSlide(safeIndex, {
      elementOffsets: {
        ...(currentSlide.elementOffsets || {}),
        [selectedElementId]: {
          dx: clampOffset(cur.dx + ddx),
          dy: clampOffset(cur.dy + ddy),
        },
      },
    });
  };

  const resetElementOffset = (elementId: string) => {
    if (!currentSlide?.elementOffsets) return;
    const next = { ...currentSlide.elementOffsets };
    delete next[elementId];
    updateSlide(safeIndex, {
      elementOffsets: Object.keys(next).length > 0 ? next : undefined,
    });
  };

  const resetAllElementOffsets = () => {
    if (!currentSlide) return;
    updateSlide(safeIndex, { elementOffsets: undefined });
    setSelectedElementId(null);
  };

  const handleTranslateBilingual = async (scope: 'current' | 'all') => {
    if (isTranslating) return;
    setShowTranslateMenu(false);
    const targetSlides = scope === 'current' ? [currentSlide] : deck.slides;
    const hasMcq = targetSlides.some((s) => isMcqSlide(s));
    if (!hasMcq) {
      setTranslateNotice({ tone: 'error', text: 'Select an MCQ slide to translate.' });
      return;
    }
    setIsTranslating(true);
    setTranslateNotice(null);
    try {
      const bilingualLayout =
        currentSlide?.layout === 'mcq-bilingual'
          ? 'mcq-bilingual'
          : 'mcq-bilingual-stacked';
      const resp = await fetch('/api/translate-bilingual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slides: targetSlides,
          bilingualMcqLayout: bilingualLayout,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Could not translate slides.');
      }
      const updatedMap = new Map<string, Slide>();
      for (const s of (data.slides || []) as Slide[]) {
        if (s?.id) updatedMap.set(s.id, s);
      }
      const nextSlides = deck.slides.map((s) => updatedMap.get(s.id) || s);
      commitDeckUpdate({
        ...deck,
        slides: nextSlides,
        updatedAt: new Date().toISOString(),
      });
      setTranslateNotice({
        tone: 'ok',
        text:
          data.translatedCount > 0
            ? `Translated ${data.translatedCount} slide${data.translatedCount === 1 ? '' : 's'} to HI ↔ EN.`
            : 'All targeted MCQ slides already have Hindi & English.',
      });
    } catch (err) {
      setTranslateNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Translation failed.',
      });
    } finally {
      setIsTranslating(false);
    }
  };

  const handleRenumberMcqs = () => {
    setShowTranslateMenu(false);
    let qCounter = 0;
    const nextSlides = deck.slides.map((s) => {
      if (!isMcqSlide(s)) return s;
      qCounter += 1;
      return { ...s, questionNumber: qCounter };
    });
    if (qCounter === 0) {
      setTranslateNotice({ tone: 'error', text: 'No MCQ slides found to renumber.' });
      return;
    }
    commitDeckUpdate({
      ...deck,
      slides: nextSlides,
      updatedAt: new Date().toISOString(),
    });
    setTranslateNotice({
      tone: 'ok',
      text: `Renumbered ${qCounter} MCQ slide${qCounter === 1 ? '' : 's'} sequentially (Q1–Q${qCounter}).`,
    });
  };

  const handleSyncAnswerKey = () => {
    setShowTranslateMenu(false);
    const mcqs = deck.slides.filter((s) => isMcqSlide(s) && s.correctAnswer);
    if (mcqs.length === 0) {
      setTranslateNotice({
        tone: 'error',
        text: 'Add at least one MCQ with a correct answer before syncing the answer key.',
      });
      return;
    }
    const rows = Array.from({ length: Math.ceil(Math.min(mcqs.length, 48) / 8) }, (_, row) => {
      const slice = mcqs.slice(row * 8, row * 8 + 8);
      return slice
        .map((m, idx) => `Q${m.questionNumber ?? row * 8 + idx + 1}: ${m.correctAnswer}`)
        .join('  ·  ');
    });
    const summarySlideData: Slide = {
      id: `slide-${Date.now()}-summary`,
      layout: 'summary',
      kicker: 'Session Recap',
      title: 'Answer Key & Summary',
      subtitle: `${deck.title} · ${mcqs.length} MCQs`,
      bullets: [`Total answered MCQs: ${mcqs.length}.`, ...rows].slice(0, 7),
    };

    const existingIdx = deck.slides.findIndex((s) => s.layout === 'summary');
    let nextSlides: Slide[];
    let jumpIdx: number;
    if (existingIdx >= 0) {
      nextSlides = deck.slides.map((s, i) =>
        i === existingIdx ? { ...summarySlideData, id: s.id } : s,
      );
      jumpIdx = existingIdx;
    } else {
      const closingIdx = deck.slides.findIndex((s) => s.layout === 'closing');
      if (closingIdx >= 0) {
        nextSlides = [
          ...deck.slides.slice(0, closingIdx),
          summarySlideData,
          ...deck.slides.slice(closingIdx),
        ];
        jumpIdx = closingIdx;
      } else {
        nextSlides = [...deck.slides, summarySlideData];
        jumpIdx = nextSlides.length - 1;
      }
    }

    commitDeckUpdate({
      ...deck,
      slides: nextSlides,
      updatedAt: new Date().toISOString(),
    });
    setSelectedIndex(jumpIdx);
    setTranslateNotice({
      tone: 'ok',
      text: `Synced Answer Key slide with ${mcqs.length} MCQ answers.`,
    });
  };

  const ingestAiAppendFiles = async (fileList: FileList | File[] | null) => {
    if (!fileList) return;
    const files = Array.from(fileList);
    if (files.length === 0) return;
    setAiAppendError(null);
    const maxStudioFiles = 6;
    const remaining = maxStudioFiles - aiAppendImages.length;
    if (remaining <= 0) {
      setAiAppendError(`You can attach up to ${maxStudioFiles} images or pages at once.`);
      return;
    }

    const acceptedImage = new Set(['image/jpeg', 'image/png', 'image/webp']);
    const next: UploadedNoteImage[] = [];
    for (const file of files.slice(0, remaining)) {
      if (file.size > 15 * 1024 * 1024) {
        setAiAppendError(`"${file.name}" exceeds the 15 MB limit.`);
        continue;
      }
      const lower = file.name.toLowerCase();
      if (acceptedImage.has(file.type)) {
        try {
          const opt = await optimizeStudioImage(file);
          next.push({
            id: `ai-img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: file.name || 'Pasted image',
            kind: 'image',
            mimeType: opt.mimeType,
            dataUrl: opt.dataUrl,
            sizeBytes: opt.sizeBytes,
          });
        } catch {
          setAiAppendError(`Could not read image "${file.name}".`);
        }
      } else if (file.type === 'application/pdf' || lower.endsWith('.pdf')) {
        setIsConvertingAiPdf(true);
        try {
          const roomLeft = Math.max(1, maxStudioFiles - aiAppendImages.length - next.length);
          const { pages } = await convertPdfToImages(file, Math.min(6, roomLeft));
          pages.forEach((pg) => {
            next.push({
              id: `ai-pdf-${Date.now()}-${pg.pageNumber}-${Math.random().toString(36).slice(2, 6)}`,
              name: `${file.name} (p.${pg.pageNumber})`,
              kind: 'image',
              mimeType: pg.mimeType,
              dataUrl: pg.dataUrl,
              sizeBytes: pg.sizeBytes,
              fromPdf: file.name,
              pageNumber: pg.pageNumber,
            });
          });
        } catch {
          setAiAppendError(`Could not extract pages from "${file.name}". Try uploading PNG/JPG screenshots.`);
        } finally {
          setIsConvertingAiPdf(false);
        }
      } else {
        setAiAppendError('Supported formats: PNG, JPEG, WEBP, or PDF.');
      }
    }

    if (next.length > 0) {
      setAiAppendImages((prev) => [...prev, ...next].slice(0, maxStudioFiles));
      if (aiAppendImages.length === 0 && aiAppendCount === 3) {
        setAiAppendCount('auto');
      }
    }
  };

  const handleAiAppendFileInput = async (e: ChangeEvent<HTMLInputElement>) => {
    await ingestAiAppendFiles(e.target.files);
    if (aiAppendFileRef.current) aiAppendFileRef.current.value = '';
  };

  const handleAiAppendPaste = async (e: ClipboardEvent<HTMLDivElement>) => {
    const items = Array.from(e.clipboardData?.items || []);
    const pastedImages: File[] = [];
    for (const item of items) {
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const f = item.getAsFile();
        if (f) pastedImages.push(f);
      }
    }
    if (pastedImages.length > 0) {
      e.preventDefault();
      await ingestAiAppendFiles(pastedImages);
    }
  };

  const handleAiAppendDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsAiAppendDragging(false);
    await ingestAiAppendFiles(e.dataTransfer.files);
  };

  const handleGenerateAppendSlides = async () => {
    if ((!aiAppendPrompt.trim() && aiAppendImages.length === 0) || isAiAppending || isConvertingAiPdf) {
      return;
    }
    setIsAiAppending(true);
    setAiAppendError(null);
    try {
      const mcqCount = deck.slides.filter((s) => isMcqSlide(s)).length;
      const resp = await fetch('/api/generate-slides-append', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topicPrompt: aiAppendPrompt.trim(),
          images: aiAppendImages.map((img) => ({ name: img.name, dataUrl: img.dataUrl })),
          replicationFocus: aiAppendReplicationFocus,
          overflowMode: aiAppendOverflowMode,
          twoWayExtraction: true,
          deckTitle: deck.title,
          subject: deck.subject,
          deckType: deck.deckType,
          count: aiAppendCount,
          bilingualMcq: aiAppendBilingual,
          bilingualMcqLayout:
            currentSlide?.layout === 'mcq-bilingual' ? 'split' : 'stacked',
          includeAnswers: showAnswers,
          startQuestionNumber: mcqCount + 1,
          existingTitles: deck.slides.map((s) => s.title).slice(0, 15),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Could not generate slides.');
      }
      const rawGenerated: Array<Slide & { sourceImageIndex?: number }> = Array.isArray(data.slides)
        ? data.slides
        : [];
      if (rawGenerated.length === 0) {
        throw new Error('No slides returned. Try a clearer prompt or higher-resolution image.');
      }
      // Attach exact uploaded source image onto labeled-diagram slides via sourceImageIndex
      const hydratedGenerated: Slide[] = await Promise.all(
        rawGenerated.map(async (s) => {
          const { sourceImageIndex, ...rest } = s;
          if (rest.layout === 'labeled-diagram') {
            const idx =
              typeof sourceImageIndex === 'number' &&
              sourceImageIndex >= 0 &&
              sourceImageIndex < aiAppendImages.length
                ? sourceImageIndex
                : aiAppendImages.length === 1
                  ? 0
                  : -1;
            const matchedImg = idx >= 0 ? aiAppendImages[idx] : undefined;
            if (matchedImg?.dataUrl && !rest.imageDataUrl) {
              const aspectRatio = await getImageAspectRatio(matchedImg.dataUrl);
              return {
                ...rest,
                imageDataUrl: matchedImg.dataUrl,
                imageLabel: matchedImg.name || rest.title,
                diagramData: {
                  diagramType: 'map',
                  backgroundMode: 'hybrid',
                  showLabels: true,
                  showPinNumbers: true,
                  showLeaderLines: true,
                  imageFilter: 'clean',
                  pins: [],
                  ...(rest.diagramData || {}),
                  aspectRatio,
                },
              } as Slide;
            }
          }
          return rest as Slide;
        }),
      );
      const generated =
        aiAppendOverflowMode === 'shift'
          ? paginateOverflowSlides(hydratedGenerated)
          : hydratedGenerated;
      if (typeof data.extractedContent === 'string' && data.extractedContent.trim()) {
        setLastExtractedContent(data.extractedContent.trim());
        setShowExtractedContent(false);
      }
      const insertAt = safeIndex + 1;
      const nextSlides = [
        ...deck.slides.slice(0, insertAt),
        ...generated,
        ...deck.slides.slice(insertAt),
      ];
      commitDeckUpdate({
        ...deck,
        slides: nextSlides,
        updatedAt: new Date().toISOString(),
      });
      setSelectedIndex(insertAt);
      setAiAppendPrompt('');
      setAiAppendImages([]);
      setAiAppendReplicationFocus('auto');
      setAiAppendCount(3);
      setShowAiAppendModal(false);
      setTranslateNotice({
        tone: 'ok',
        text: `${data.twoWayUsed ? 'Two-Way AI extracted & designed' : 'Generated & inserted'} ${generated.length} slide${generated.length === 1 ? '' : 's'} after slide #${safeIndex + 1}.`,
      });
    } catch (err) {
      setAiAppendError(err instanceof Error ? err.message : 'Failed to generate slides.');
    } finally {
      setIsAiAppending(false);
    }
  };

  const handleRebuildSlideImage = async (mode: 'replace' | 'insert') => {
    if (!currentSlide?.imageDataUrl || isRebuildingImage) return;
    setIsRebuildingImage(true);
    setTranslateNotice(null);
    try {
      const mcqCount = deck.slides.filter((s) => isMcqSlide(s)).length;
      const resp = await fetch('/api/generate-slides-append', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topicPrompt:
            currentSlide.imageCaption ||
            currentSlide.title ||
            'Replicate the exact structure of this slide image into native editable PowerPoint elements (table, mind map, process flow, chart, comparison, or MCQ).',
          images: [{ name: `slide-${safeIndex + 1}.png`, dataUrl: currentSlide.imageDataUrl }],
          replicationFocus: rebuildFocus,
          overflowMode: rebuildOverflowMode,
          twoWayExtraction: true,
          deckTitle: deck.title,
          subject: deck.subject,
          deckType: deck.deckType,
          count: rebuildOverflowMode === 'fit' ? 1 : 'auto',
          bilingualMcq: false,
          bilingualMcqLayout: 'stacked',
          includeAnswers: showAnswers,
          startQuestionNumber: mcqCount + 1,
          existingTitles: deck.slides.map((s) => s.title).slice(0, 15),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Could not rebuild slide image.');
      }
      const rawGenerated: Array<Slide & { sourceImageIndex?: number }> = Array.isArray(data.slides)
        ? data.slides
        : [];
      if (rawGenerated.length === 0) {
        throw new Error('Could not extract editable structure from this image.');
      }
      const rebuildAspect = await getImageAspectRatio(currentSlide.imageDataUrl);
      const hydratedGenerated: Slide[] = rawGenerated.map((s) => {
        const { sourceImageIndex: _unused, ...rest } = s;
        if (rest.layout === 'labeled-diagram' && !rest.imageDataUrl) {
          return {
            ...rest,
            imageDataUrl: currentSlide.imageDataUrl,
            diagramData: {
              diagramType: 'map',
              backgroundMode: 'hybrid',
              showLabels: true,
              showPinNumbers: true,
              showLeaderLines: true,
              imageFilter: 'clean',
              pins: [],
              ...(rest.diagramData || {}),
              aspectRatio: rebuildAspect,
            },
          } as Slide;
        }
        return rest as Slide;
      });
      const generated =
        rebuildOverflowMode === 'shift'
          ? paginateOverflowSlides(hydratedGenerated)
          : hydratedGenerated;
      if (typeof data.extractedContent === 'string' && data.extractedContent.trim()) {
        setLastExtractedContent(data.extractedContent.trim());
        setShowExtractedContent(false);
      }
      if (mode === 'replace') {
        const nextSlides = [
          ...deck.slides.slice(0, safeIndex),
          ...generated,
          ...deck.slides.slice(safeIndex + 1),
        ];
        commitDeckUpdate({
          ...deck,
          slides: nextSlides,
          updatedAt: new Date().toISOString(),
        });
        setSelectedIndex(safeIndex);
        setTranslateNotice({
          tone: 'ok',
          text: `Rebuilt slide #${safeIndex + 1} into ${generated.length} editable slide${generated.length === 1 ? '' : 's'} covering all extracted content.`,
        });
      } else {
        const insertAt = safeIndex + 1;
        const nextSlides = [
          ...deck.slides.slice(0, insertAt),
          ...generated,
          ...deck.slides.slice(insertAt),
        ];
        commitDeckUpdate({
          ...deck,
          slides: nextSlides,
          updatedAt: new Date().toISOString(),
        });
        setSelectedIndex(insertAt);
        setTranslateNotice({
          tone: 'ok',
          text: `Inserted ${generated.length} editable slide${generated.length === 1 ? '' : 's'} after slide #${safeIndex + 1}.`,
        });
      }
    } catch (err) {
      setTranslateNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Failed to rebuild slide image.',
      });
    } finally {
      setIsRebuildingImage(false);
    }
  };

  const handleApplyPaletteFromImage = async (dataUrl: string) => {
    if (!dataUrl || isExtractingPalette) return;
    setIsExtractingPalette(true);
    try {
      const sampled = await extractPaletteFromImage(dataUrl);
      commitDeckUpdate({
        ...deck,
        brandKit: {
          ...deck.brandKit,
          palette: sampled,
        },
        updatedAt: new Date().toISOString(),
      });
      setTranslateNotice({
        tone: 'ok',
        text: 'Matched deck background & accent colors from image.',
      });
    } catch {
      setTranslateNotice({
        tone: 'error',
        text: 'Could not sample colors from this image.',
      });
    } finally {
      setIsExtractingPalette(false);
    }
  };

  const handleRefineSlide = async (overrideInstruction?: string) => {
    const instructionText = (overrideInstruction ?? refineInput).trim();
    if (!currentSlide || !instructionText || isRefining) return;
    setIsRefining(true);
    setRefineError(null);
    try {
      const resp = await fetch('/api/refine-slide', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slide: currentSlide,
          instruction: instructionText,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Could not update slide.');
      }
      updateSlide(safeIndex, data.slide);
      if (!overrideInstruction) setRefineInput('');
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
    reader.onload = async () => {
      const dataUrl = String(reader.result);
      if (currentSlide?.layout === 'labeled-diagram') {
        const aspectRatio = await getImageAspectRatio(dataUrl);
        updateSlide(safeIndex, {
          imageDataUrl: dataUrl,
          diagramData: {
            diagramType: 'map',
            backgroundMode: 'hybrid',
            showLabels: true,
            showPinNumbers: true,
            showLeaderLines: true,
            imageFilter: 'clean',
            pins: [],
            ...(currentSlide.diagramData || {}),
            aspectRatio,
          },
        });
      } else {
        updateSlide(safeIndex, { imageDataUrl: dataUrl });
      }
    };
    reader.readAsDataURL(file);
  };

  // Insert one or more floating draggable/resizable image overlays onto ANY slide
  const insertOverlayFiles = async (fileList: FileList | File[] | null | undefined) => {
    if (!fileList || !currentSlide) return;
    const files = Array.from(fileList).filter((f) =>
      ['image/png', 'image/jpeg', 'image/webp'].includes(f.type),
    );
    if (files.length === 0) return;

    const existing = currentSlide.imageOverlays || [];
    const created: SlideImageOverlay[] = [];
    for (let i = 0; i < files.length; i++) {
      const opt = await optimizeOverlayImageFile(files[i]);
      const aspectSlide = 16 / 9;
      let width = opt.naturalAspect >= 1.2 ? 44 : 30;
      let height = (width * aspectSlide) / Math.max(0.25, opt.naturalAspect);
      if (height > 62) {
        height = 62;
        width = (height * opt.naturalAspect) / aspectSlide;
      }
      const offset = (existing.length + i) * 2.5;
      created.push({
        id: `img-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        dataUrl: opt.dataUrl,
        name: opt.name,
        x: Math.min(92 - width, Math.max(4, Math.round((50 - width / 2 + offset) * 10) / 10)),
        y: Math.min(90 - height, Math.max(8, Math.round((52 - height / 2 + offset) * 10) / 10)),
        width: Math.round(width * 10) / 10,
        height: Math.round(height * 10) / 10,
        naturalAspect: opt.naturalAspect,
        opacity: 1,
        fit: 'contain',
        borderRadius: 6,
        shadow: true,
        border: false,
        filter: 'original',
      });
    }
    if (created.length > 0) {
      updateSlide(safeIndex, { imageOverlays: [...existing, ...created] });
      setSelectedOverlayId(created[created.length - 1].id);
      setTranslateNotice({
        tone: 'ok',
        text: `Inserted ${created.length} image${created.length === 1 ? '' : 's'}. Drag to move, pull corners to resize, or click Auto-Label for maps.`,
      });
    }
  };

  // Dedicated AI map label extraction (preserves original map image + overlays editable pins/labels)
  const handleAutoLabelMapImage = async (targetDataUrl: string, hintText?: string) => {
    if (!targetDataUrl || isAutoLabelingMap) return;
    setIsAutoLabelingMap(true);
    setTranslateNotice(null);
    try {
      const resp = await fetch('/api/extract-map-labels', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl: targetDataUrl,
          hint: hintText || currentSlide?.title || '',
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Could not detect labels on this map.');
      }
      const aspectRatio = await getImageAspectRatio(targetDataUrl);
      const nextDiagram: LabeledDiagramData = {
        diagramType: 'map',
        backgroundMode: 'hybrid',
        showLabels: true,
        showPinNumbers: true,
        showLeaderLines: true,
        imageFilter: 'clean',
        ...(data.diagramData || {}),
        pins: Array.isArray(data.diagramData?.pins) ? data.diagramData.pins : [],
        aspectRatio,
      };
      updateSlide(safeIndex, {
        layout: 'labeled-diagram',
        title: currentSlide?.title && currentSlide.title !== 'Handwritten Map & Labels'
          ? currentSlide.title
          : data.title || 'Labeled Map / Diagram',
        subtitle: data.subtitle || currentSlide?.subtitle || '',
        imageDataUrl: targetDataUrl,
        diagramData: nextDiagram,
        speakerNotes: data.notes || currentSlide?.speakerNotes,
      });
      setSelectedOverlayId(null);
      setTranslateNotice({
        tone: 'ok',
        text: `Detected ${nextDiagram.pins.length} editable map label${nextDiagram.pins.length === 1 ? '' : 's'}. Drag pins or callouts to fine-tune.`,
      });
    } catch (err) {
      setTranslateNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Auto-labeling failed. Try a clearer photo.',
      });
    } finally {
      setIsAutoLabelingMap(false);
    }
  };

  // 1-click conversion from any inserted floating image overlay into a Labeled Map slide
  const handleConvertOverlayToMap = async (ov: SlideImageOverlay) => {
    if (!currentSlide) return;
    const aspectRatio = ov.naturalAspect || (await getImageAspectRatio(ov.dataUrl));
    const remaining = (currentSlide.imageOverlays || []).filter((o) => o.id !== ov.id);
    const mapSlide: Slide = {
      id: `slide-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      layout: 'labeled-diagram',
      kicker: 'Labeled Map / Diagram',
      title: ov.caption || ov.name?.replace(/\.[^.]+$/, '') || 'Labeled Map / Diagram',
      subtitle: 'Auto-detecting labels…',
      imageDataUrl: ov.dataUrl,
      diagramData: {
        diagramType: 'map',
        backgroundMode: 'hybrid',
        showLabels: true,
        showPinNumbers: true,
        showLeaderLines: true,
        imageFilter: ov.filter && ov.filter !== 'original' ? ov.filter : 'clean',
        aspectRatio,
        pins: [],
        arrows: [],
        legend: [],
      },
    };
    const insertAt = safeIndex + 1;
    const nextSlides = [
      ...deck.slides.slice(0, safeIndex),
      { ...currentSlide, imageOverlays: remaining },
      mapSlide,
      ...deck.slides.slice(insertAt),
    ];
    commitDeckUpdate({ ...deck, slides: nextSlides, updatedAt: new Date().toISOString() });
    setSelectedIndex(insertAt);
    setSelectedOverlayId(null);

    // Trigger AI label extraction right away on the newly created slide
    setIsAutoLabelingMap(true);
    try {
      const resp = await fetch('/api/extract-map-labels', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl: ov.dataUrl,
          hint: ov.caption || ov.name || currentSlide.title || '',
        }),
      });
      const data = await resp.json();
      if (resp.ok && data.diagramData) {
        const latestSlides = nextSlides.map((s) =>
          s.id === mapSlide.id
            ? {
                ...s,
                title: data.title || s.title,
                subtitle: data.subtitle || '',
                diagramData: {
                  ...s.diagramData!,
                  ...data.diagramData,
                  aspectRatio,
                },
                speakerNotes: data.notes || s.speakerNotes,
              }
            : s,
        );
        commitDeckUpdate({ ...deck, slides: latestSlides, updatedAt: new Date().toISOString() });
        setTranslateNotice({
          tone: 'ok',
          text: `Converted image to Labeled Map with ${data.diagramData.pins?.length || 0} editable labels.`,
        });
      }
    } catch {
      setTranslateNotice({
        tone: 'error',
        text: 'Created Labeled Map slide — click Auto-Label Map in the inspector to retry AI detection.',
      });
    } finally {
      setIsAutoLabelingMap(false);
    }
  };

  if (!currentSlide) return null;

  const selectedOverlay = (currentSlide.imageOverlays || []).find(
    (o) => o.id === selectedOverlayId,
  );

  return (
    <>
      <div
        onPaste={(e: ClipboardEvent<HTMLDivElement>) => {
          const target = e.target as HTMLElement | null;
          if (
            target &&
            (target.tagName === 'INPUT' ||
              target.tagName === 'TEXTAREA' ||
              target.isContentEditable)
          ) {
            return;
          }
          const items = e.clipboardData?.items;
          if (!items) return;
          const imgFiles: File[] = [];
          for (let i = 0; i < items.length; i++) {
            const f = items[i].getAsFile();
            if (f && f.type.startsWith('image/')) imgFiles.push(f);
          }
          if (imgFiles.length > 0) {
            e.preventDefault();
            void insertOverlayFiles(imgFiles);
          }
        }}
        className="min-h-[calc(100vh-98px)] lg:h-[calc(100vh-61px)] lg:min-h-[640px] flex flex-col bg-[#F6F7F9]"
      >
        {/* Hidden file input for Insert Image onto ANY slide */}
        <input
          ref={insertOverlayInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          multiple
          className="hidden"
          onChange={(e: ChangeEvent<HTMLInputElement>) => {
            void insertOverlayFiles(e.target.files);
            e.target.value = '';
          }}
        />
        {/* PowerPoint-style Studio Ribbon */}
        <div className="shrink-0 px-3 sm:px-5 py-2.5 bg-white border-b border-[#E2E5EB] flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1 sm:flex-initial">
            {/* Undo / Redo */}
            <div className="hidden sm:flex items-center rounded-lg border border-[#E2E5EB] bg-white overflow-hidden shrink-0">
              <button
                type="button"
                onClick={handleUndo}
                disabled={historyPast.length === 0}
                title="Undo (Ctrl+Z)"
                aria-label="Undo"
                className="p-1.5 text-[#334155] hover:bg-[#F8FAFC] disabled:opacity-35 border-r border-[#ECEFF4]"
              >
                <Undo2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={historyFuture.length === 0}
                title="Redo (Ctrl+Y)"
                aria-label="Redo"
                className="p-1.5 text-[#334155] hover:bg-[#F8FAFC] disabled:opacity-35"
              >
                <Redo2 className="h-3.5 w-3.5" />
              </button>
            </div>

            <input
              type="text"
              value={deck.title}
              onChange={(e) =>
                commitDeckUpdate({ ...deck, title: e.target.value, updatedAt: new Date().toISOString() })
              }
              aria-label="Deck title"
              className="font-display text-sm md:text-base font-semibold text-[#111827] bg-transparent border border-transparent hover:border-[#E2E5EB] focus:border-[#1E40AF] focus:outline-none rounded px-1.5 sm:px-2 py-1 truncate w-full sm:w-auto sm:max-w-[220px] lg:max-w-[270px]"
            />
            <div className="relative hidden md:block shrink-0">
              <button
                type="button"
                onClick={() => {
                  setShowThemeMenu((v) => !v);
                  setShowRibbonAddMenu(false);
                  setShowTranslateMenu(false);
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[#E2E5EB] bg-[#F8FAFC] hover:bg-white text-xs text-[#334155] font-medium whitespace-nowrap transition-colors"
                title="Switch deck theme (includes Tribal Heritage Light & Dark)"
              >
                <span
                  className="h-2.5 w-2.5 rounded-full border border-black/15 shrink-0"
                  style={{ backgroundColor: deck.brandKit.palette.background }}
                />
                <span className="max-w-[175px] truncate">{deck.brandKit.palette.name}</span>
                <ChevronDown className="h-3 w-3 text-[#64748B]" />
              </button>
              {showThemeMenu && (
                <div className="absolute left-0 top-9 z-40 w-72 bg-white border border-[#E2E5EB] rounded-xl shadow-lg py-1.5">
                  <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                    Deck Theme
                  </div>
                  {PRESET_THEMES.map((theme) => {
                    const isActive = deck.brandKit.palette.id === theme.id;
                    return (
                      <button
                        key={theme.id}
                        type="button"
                        onClick={() => {
                          commitDeckUpdate({
                            ...deck,
                            brandKit: { ...deck.brandKit, palette: theme },
                            updatedAt: new Date().toISOString(),
                          });
                          onPaletteSelect?.(theme);
                          setShowThemeMenu(false);
                        }}
                        className={`w-full text-left px-3 py-2 flex items-center gap-2.5 text-xs transition-colors ${
                          isActive ? 'bg-[#EFF6FF] text-[#1E40AF] font-semibold' : 'text-[#334155] hover:bg-[#F8FAFC]'
                        }`}
                      >
                        <div className="h-5 w-8 rounded border border-black/15 shrink-0 overflow-hidden grid grid-cols-2">
                          <span style={{ backgroundColor: theme.bookendBg || theme.background }} />
                          <span style={{ backgroundColor: theme.background }} className="flex items-center justify-center">
                            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: theme.primary }} />
                          </span>
                        </div>
                        <span className="flex-1 truncate">{theme.name}</span>
                        {theme.isDark && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#1E293B] text-white shrink-0">
                            Dark
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0 w-full sm:w-auto justify-between sm:justify-end">
            {/* Edit Text vs Move Elements Mode Toggle (PowerPoint-style) */}
            <div
              role="group"
              aria-label="Canvas interaction mode"
              className="flex items-center rounded-lg border border-[#E2E5EB] bg-[#F8FAFC] p-0.5 shrink-0"
            >
              <button
                type="button"
                onClick={() => {
                  setInteractionMode('edit');
                  setSelectedElementId(null);
                }}
                className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  interactionMode === 'edit'
                    ? 'bg-white text-[#1E40AF] shadow-xs'
                    : 'text-[#525B6C] hover:text-[#111827]'
                }`}
                title="Click any text on the slide to edit directly"
              >
                <Type className="h-3.5 w-3.5" />
                <span>Edit Text</span>
              </button>
              <button
                type="button"
                onClick={() => setInteractionMode('move')}
                className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  interactionMode === 'move'
                    ? 'bg-[#2563EB] text-white shadow-xs'
                    : 'text-[#525B6C] hover:text-[#111827]'
                }`}
                title="Drag boxes, tables, diagrams, options, or headings anywhere on the slide"
              >
                <Move className="h-3.5 w-3.5" />
                <span>Move Elements</span>
              </button>
            </div>

            {/* Ribbon Insert Image button (adds floating image onto ANY slide) */}
            <button
              type="button"
              onClick={() => insertOverlayInputRef.current?.click()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-[#E2E5EB] bg-white text-[#111827] hover:bg-[#F8FAFC] hover:border-[#2563EB]/40 whitespace-nowrap shrink-0"
              title="Insert image, map, or diagram onto this slide (also supports Ctrl+V paste or drag & drop)"
            >
              <ImagePlus className="h-3.5 w-3.5 text-[#059669]" />
              <span className="hidden sm:inline">Insert Image</span>
            </button>

            {/* Ribbon AI Generate Slides button */}
            <button
              type="button"
              onClick={() => {
                setAiAppendBilingual(
                  deck.slides.some(
                    (s) => s.layout === 'mcq-bilingual' || s.layout === 'mcq-bilingual-stacked',
                  ),
                );
                setShowAiAppendModal(true);
                setShowRibbonAddMenu(false);
                setShowTranslateMenu(false);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-[#1E40AF]/30 bg-[#EEF2FF] text-[#1E40AF] hover:bg-[#E0E7FF] whitespace-nowrap shrink-0"
              title="Generate & insert new AI slides into this deck"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">AI Slides</span>
            </button>

            {/* Ribbon New Slide dropdown */}
            <div className="relative hidden md:block">
              <button
                type="button"
                onClick={() => {
                  setShowRibbonAddMenu((v) => !v);
                  setShowTranslateMenu(false);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#E2E5EB] bg-white text-[#111827] hover:bg-[#F8FAFC] whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5 text-[#1E40AF]" />
                <span>New slide</span>
                <ChevronDown className="h-3 w-3 text-[#64748B]" />
              </button>
              {showRibbonAddMenu && (
                <div className="absolute left-0 top-9 z-30 w-60 max-h-72 overflow-y-auto bg-white border border-[#E2E5EB] rounded-lg shadow-lg py-1">
                  {LAYOUT_OPTIONS.map((opt) => (
                    <button
                      key={`rib-${opt.value}`}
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

            {/* One-click Bilingual HI <-> EN Auto-Translate & MCQ Deck Tools */}
            <div className="relative">
              <button
                type="button"
                disabled={isTranslating}
                onClick={() => {
                  setShowTranslateMenu((v) => !v);
                  setShowRibbonAddMenu(false);
                }}
                title="Bilingual HI ↔ EN translation & MCQ deck tools"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap shrink-0 disabled:opacity-60 ${
                  missingBilingualCount > 0
                    ? 'border-[#1E40AF]/40 bg-[#EEF2FF] text-[#1E40AF] hover:bg-[#E0E7FF]'
                    : 'border-[#E2E5EB] bg-white text-[#334155] hover:bg-[#F8FAFC]'
                }`}
              >
                {isTranslating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Languages className="h-3.5 w-3.5" />
                )}
                <span className="hidden sm:inline">HI ↔ EN</span>
                {missingBilingualCount > 0 && !isTranslating && (
                  <span className="rounded-full bg-[#1E40AF] text-white text-[10px] font-bold px-1.5 py-0 leading-4 tabular-nums">
                    {missingBilingualCount}
                  </span>
                )}
              </button>
              {showTranslateMenu && (
                <div className="absolute right-0 top-9 z-30 w-60 bg-white border border-[#E2E5EB] rounded-lg shadow-lg py-1">
                  <button
                    type="button"
                    onClick={() => handleTranslateBilingual('current')}
                    className="w-full text-left px-3 py-2 text-xs text-[#111827] hover:bg-[#F1F5F9]"
                  >
                    <div className="font-semibold">Translate this slide</div>
                    <div className="text-[10px] text-[#64748B]">Fill missing HI or EN on slide #{safeIndex + 1}</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTranslateBilingual('all')}
                    className="w-full text-left px-3 py-2 text-xs text-[#111827] hover:bg-[#F1F5F9] border-t border-[#ECEFF4]"
                  >
                    <div className="font-semibold">
                      Translate all MCQs{missingBilingualCount > 0 ? ` (${missingBilingualCount})` : ''}
                    </div>
                    <div className="text-[10px] text-[#64748B]">Repair entire deck into real HI ↔ EN</div>
                  </button>
                  <button
                    type="button"
                    onClick={handleRenumberMcqs}
                    className="w-full text-left px-3 py-2 text-xs text-[#111827] hover:bg-[#F1F5F9] border-t border-[#ECEFF4] flex items-start gap-2"
                  >
                    <ListOrdered className="h-3.5 w-3.5 text-[#1E40AF] mt-0.5 shrink-0" />
                    <div>
                      <div className="font-semibold">Renumber Q# (1–N)</div>
                      <div className="text-[10px] text-[#64748B]">Fix question sequence after reordering</div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={handleSyncAnswerKey}
                    className="w-full text-left px-3 py-2 text-xs text-[#111827] hover:bg-[#F1F5F9] border-t border-[#ECEFF4] flex items-start gap-2"
                  >
                    <KeyRound className="h-3.5 w-3.5 text-[#1E40AF] mt-0.5 shrink-0" />
                    <div>
                      <div className="font-semibold">Sync Answer Key Slide</div>
                      <div className="text-[10px] text-[#64748B]">Update summary key from current MCQs</div>
                    </div>
                  </button>
                </div>
              )}
            </div>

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
                  commitDeckUpdate({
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
                  commitDeckUpdate({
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
                  commitDeckUpdate({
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

        {translateNotice && (
          <div
            className={`shrink-0 px-4 py-1.5 text-xs flex items-center justify-between border-b ${
              translateNotice.tone === 'ok'
                ? 'bg-[#EEF2FF] text-[#1E3A8A] border-[#C7D2FE]'
                : 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]'
            }`}
          >
            <span>{translateNotice.text}</span>
            <button
              type="button"
              onClick={() => setTranslateNotice(null)}
              aria-label="Dismiss notice"
              className="opacity-70 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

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
                  const isDragTarget = dragOverIndex === idx && dragIndex !== null && dragIndex !== idx;
                  const isDragging = dragIndex === idx;
                  const needsBi = needsBilingualTranslation(slide);
                  return (
                    <button
                      key={slide.id}
                      type="button"
                      draggable={!slideQuery.trim()}
                      onDragStart={(e) => {
                        setDragIndex(idx);
                        e.dataTransfer.effectAllowed = 'move';
                        try {
                          e.dataTransfer.setData('text/plain', String(idx));
                        } catch {
                          // ignore
                        }
                      }}
                      onDragOver={(e) => {
                        if (dragIndex === null) return;
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                        if (dragOverIndex !== idx) setDragOverIndex(idx);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (dragIndex !== null && dragIndex !== idx) {
                          reorderSlide(dragIndex, idx);
                        }
                        setDragIndex(null);
                        setDragOverIndex(null);
                      }}
                      onDragEnd={() => {
                        setDragIndex(null);
                        setDragOverIndex(null);
                      }}
                      onClick={() => {
                        setSelectedIndex(idx);
                        setMobileTab('stage');
                      }}
                      className={`relative w-full shrink-0 text-left rounded-lg border overflow-hidden bg-white transition-all ${
                        isDragging ? 'opacity-45' : ''
                      } ${
                        isDragTarget
                          ? 'border-t-2 border-t-[#1E40AF] ring-2 ring-[#1E40AF]/25'
                          : active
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
                        {needsBi && (
                          <span
                            title="Missing Hindi or English translation"
                            className="absolute top-1 right-1 h-2 w-2 rounded-full bg-[#D97706] ring-1 ring-white"
                          />
                        )}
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

          {/* Center Stage: Live 16:9 Editable PowerPoint Canvas */}
          <main
            className={`${
              mobileTab === 'stage' ? 'flex' : 'hidden'
            } lg:flex lg:col-span-7 flex-col lg:min-h-0`}
          >
            <div className="flex-1 flex flex-col items-center justify-start lg:justify-center p-3 sm:p-5 md:p-7 overflow-auto min-h-0">
              <div
                className="w-full transition-all duration-150"
                style={{ maxWidth: `${Math.round((920 * canvasZoom) / 100)}px` }}
              >
                <div
                  ref={stageWrapRef}
                  onDragOver={(e) => {
                    if (e.dataTransfer?.types?.includes('Files')) {
                      e.preventDefault();
                    }
                  }}
                  onDrop={(e) => {
                    if (e.dataTransfer?.files?.length) {
                      e.preventDefault();
                      void insertOverlayFiles(e.dataTransfer.files);
                    }
                  }}
                  className="rounded-xl overflow-hidden shadow-lg border border-black/10 bg-white"
                >
                  <ResponsiveSlideFrame
                    slide={currentSlide}
                    slideNumber={safeIndex + 1}
                    totalSlides={deck.slides.length}
                    brandKit={deck.brandKit}
                    showAnswer={showAnswers}
                    editable={!isPresenting}
                    interactionMode={isPresenting ? 'edit' : interactionMode}
                    selectedElementId={selectedElementId}
                    onSelectElement={setSelectedElementId}
                    onSwitchToEdit={() => {
                      setInteractionMode('edit');
                      setSelectedElementId(null);
                    }}
                    selectedOverlayId={selectedOverlayId}
                    onSelectOverlay={setSelectedOverlayId}
                    onConvertOverlayToMap={handleConvertOverlayToMap}
                    selectedPinId={selectedPinId}
                    onSelectPin={setSelectedPinId}
                    addPinMode={addPinMode}
                    showGrid={showGrid && !isPresenting}
                    onUpdateSlide={(patch) => updateSlide(safeIndex, patch)}
                  />
                </div>

                {/* Stage Navigation & Quick Actions */}
                <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2.5">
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
                    <span className="hidden sm:inline ml-2 text-[11px] text-[#64748B]">
                      {interactionMode === 'move'
                        ? 'Click element to move · Alt+Click for outer group · Double-click to edit · Arrows nudge'
                        : 'Click any text on the slide to edit directly'}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowGrid((g) => !g)}
                      className={`p-2 rounded-lg border transition-colors ${
                        showGrid
                          ? 'border-[#2563EB] bg-[#EFF6FF] text-[#1D4ED8]'
                          : 'border-[#E2E5EB] bg-white text-[#334155] hover:bg-[#F8FAFC]'
                      }`}
                      title="Toggle alignment grid overlay"
                      aria-label="Toggle alignment grid"
                    >
                      <Grid3x3 className="h-3.5 w-3.5" />
                    </button>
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
            </div>

            {/* Collapsible Speaker Notes Drawer (PowerPoint-style) */}
            {showNotesDrawer && (
              <div className="shrink-0 bg-white border-t border-[#E2E5EB] px-4 py-2.5">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-semibold text-[#525B6C]">
                    Speaker Notes — Slide {safeIndex + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowNotesDrawer(false)}
                    className="text-[11px] text-[#64748B] hover:text-[#111827]"
                  >
                    Hide
                  </button>
                </div>
                <textarea
                  rows={2}
                  value={currentSlide.speakerNotes || ''}
                  onChange={(e) => updateSlide(safeIndex, { speakerNotes: e.target.value })}
                  placeholder="Click to add speaker notes…"
                  className="w-full rounded-md border border-[#E2E5EB] bg-[#F8FAFC] focus:bg-white px-2.5 py-1.5 text-xs text-[#111827] focus:outline-none focus:border-[#1E40AF] resize-none"
                />
              </div>
            )}

            {/* PowerPoint Bottom Status Bar */}
            <div className="hidden lg:flex shrink-0 items-center justify-between px-4 py-1.5 bg-white border-t border-[#E2E5EB] text-[11px] text-[#525B6C]">
              <div className="flex items-center gap-3 min-w-0">
                <span className="font-medium tabular-nums whitespace-nowrap">
                  Slide {safeIndex + 1} of {deck.slides.length}
                </span>
                <span className="text-[#CBD5E1]">|</span>
                <span className="truncate">{currentLayoutLabel}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowNotesDrawer((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded transition-colors ${
                    showNotesDrawer
                      ? 'bg-[#EEF2FF] text-[#1E40AF] font-semibold'
                      : 'hover:bg-[#F1F5F9] text-[#525B6C]'
                  }`}
                >
                  <StickyNote className="h-3 w-3" />
                  Notes
                </button>
                <span className="text-[#CBD5E1]">|</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setCanvasZoom((z) => Math.max(55, z - 10))}
                    aria-label="Zoom out"
                    className="p-0.5 rounded hover:bg-[#F1F5F9]"
                  >
                    <ZoomOut className="h-3.5 w-3.5" />
                  </button>
                  <input
                    type="range"
                    min={55}
                    max={150}
                    step={5}
                    value={canvasZoom}
                    onChange={(e) => setCanvasZoom(Number(e.target.value))}
                    aria-label="Canvas zoom"
                    className="w-20 accent-[#1E40AF]"
                  />
                  <button
                    type="button"
                    onClick={() => setCanvasZoom((z) => Math.min(150, z + 10))}
                    aria-label="Zoom in"
                    className="p-0.5 rounded hover:bg-[#F1F5F9]"
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setCanvasZoom(100)}
                    title="Fit slide to view"
                    className="px-1.5 py-0.5 rounded hover:bg-[#F1F5F9] font-mono tabular-nums min-w-[38px] text-center"
                  >
                    {canvasZoom}%
                  </button>
                </div>
              </div>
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

              {/* Selected Floating Image Overlay Inspector */}
              {selectedOverlay && (
                <div className="p-2.5 rounded-lg border border-[#059669]/30 bg-[#ECFDF5] space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#065F46]">
                      <Layers className="h-3.5 w-3.5 shrink-0" />
                      Selected Image Overlay
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        updateSlide(safeIndex, {
                          imageOverlays: (currentSlide.imageOverlays || []).filter(
                            (o) => o.id !== selectedOverlay.id,
                          ),
                        });
                        setSelectedOverlayId(null);
                      }}
                      className="text-[10px] font-medium text-[#DC2626] hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <label className="text-[10px] text-[#334155] font-medium">
                      Scan filter
                      <select
                        value={selectedOverlay.filter || 'original'}
                        onChange={(e) => {
                          const next = (currentSlide.imageOverlays || []).map((o) =>
                            o.id === selectedOverlay.id
                              ? { ...o, filter: e.target.value as ImageFilterMode }
                              : o,
                          );
                          updateSlide(safeIndex, { imageOverlays: next });
                        }}
                        className="mt-0.5 w-full rounded border border-[#CBD5E1] bg-white px-1.5 py-1 text-[11px]"
                      >
                        <option value="original">Original</option>
                        <option value="clean">Clean Scan</option>
                        <option value="bw">B&amp;W Ink</option>
                        <option value="high-contrast">High Contrast</option>
                      </select>
                    </label>
                    <label className="text-[10px] text-[#334155] font-medium">
                      Fit mode
                      <select
                        value={selectedOverlay.fit || 'contain'}
                        onChange={(e) => {
                          const next = (currentSlide.imageOverlays || []).map((o) =>
                            o.id === selectedOverlay.id
                              ? { ...o, fit: e.target.value as 'contain' | 'cover' }
                              : o,
                          );
                          updateSlide(safeIndex, { imageOverlays: next });
                        }}
                        className="mt-0.5 w-full rounded border border-[#CBD5E1] bg-white px-1.5 py-1 text-[11px]"
                      >
                        <option value="contain">Contain</option>
                        <option value="cover">Cover Crop</option>
                      </select>
                    </label>
                  </div>
                  <label className="block text-[10px] text-[#334155] font-medium">
                    Opacity ({Math.round((selectedOverlay.opacity ?? 1) * 100)}%)
                    <input
                      type="range"
                      min={15}
                      max={100}
                      value={Math.round((selectedOverlay.opacity ?? 1) * 100)}
                      onChange={(e) => {
                        const val = Number(e.target.value) / 100;
                        const next = (currentSlide.imageOverlays || []).map((o) =>
                          o.id === selectedOverlay.id ? { ...o, opacity: val } : o,
                        );
                        updateSlide(safeIndex, { imageOverlays: next });
                      }}
                      className="w-full accent-[#059669]"
                    />
                  </label>
                  <div className="flex items-center gap-3 text-[11px] text-[#334155]">
                    <label className="inline-flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(selectedOverlay.shadow)}
                        onChange={(e) => {
                          const next = (currentSlide.imageOverlays || []).map((o) =>
                            o.id === selectedOverlay.id ? { ...o, shadow: e.target.checked } : o,
                          );
                          updateSlide(safeIndex, { imageOverlays: next });
                        }}
                      />
                      Shadow
                    </label>
                    <label className="inline-flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(selectedOverlay.border)}
                        onChange={(e) => {
                          const next = (currentSlide.imageOverlays || []).map((o) =>
                            o.id === selectedOverlay.id ? { ...o, border: e.target.checked } : o,
                          );
                          updateSlide(safeIndex, { imageOverlays: next });
                        }}
                      />
                      Border
                    </label>
                  </div>
                  <input
                    type="text"
                    value={selectedOverlay.caption || ''}
                    placeholder="Optional caption"
                    onChange={(e) => {
                      const next = (currentSlide.imageOverlays || []).map((o) =>
                        o.id === selectedOverlay.id ? { ...o, caption: e.target.value } : o,
                      );
                      updateSlide(safeIndex, { imageOverlays: next });
                    }}
                    className="w-full rounded border border-[#CBD5E1] bg-white px-2 py-1 text-[11px]"
                  />
                  <button
                    type="button"
                    disabled={isAutoLabelingMap}
                    onClick={() => void handleConvertOverlayToMap(selectedOverlay)}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#1E40AF] text-white text-[11px] font-semibold hover:bg-[#1E3A8A] disabled:opacity-50"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    {isAutoLabelingMap ? 'Detecting map labels…' : 'Convert to Labeled Map (AI)'}
                  </button>
                </div>
              )}

              {(interactionMode === 'move' ||
                (currentSlide.elementOffsets && Object.keys(currentSlide.elementOffsets).length > 0)) && (
                <div className="p-2.5 rounded-lg border border-[#2563EB]/30 bg-[#EFF6FF] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#1D4ED8]">
                      <Move className="h-3.5 w-3.5 shrink-0" />
                      Element Position
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setInteractionMode((m) => (m === 'move' ? 'edit' : 'move'))
                        }
                        className="px-2 py-0.5 rounded bg-white border border-[#BFDBFE] text-[10px] font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE]"
                      >
                        {interactionMode === 'move' ? 'Done moving' : 'Enable drag'}
                      </button>
                      {currentSlide.elementOffsets &&
                        Object.keys(currentSlide.elementOffsets).length > 0 && (
                          <button
                            type="button"
                            onClick={resetAllElementOffsets}
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-white border border-[#CBD5E1] text-[10px] font-medium text-[#475569] hover:text-[#DC2626]"
                            title="Reset all moved elements on this slide"
                          >
                            <RotateCcw className="h-2.5 w-2.5" />
                            Reset all
                          </button>
                        )}
                    </div>
                  </div>
                  {selectedElementId ? (
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <div className="min-w-0">
                        <div className="text-[11px] font-semibold text-[#111827] truncate">
                          Selected:{' '}
                          <span className="text-[#1D4ED8]">
                            {canvasRegionList.find((r) => r.id === selectedElementId)?.label || selectedElementId}
                          </span>
                        </div>
                        <div className="text-[10px] font-mono tabular-nums text-[#475569]">
                          x {(currentSlide.elementOffsets?.[selectedElementId]?.dx ?? 0) >= 0 ? '+' : ''}
                          {(currentSlide.elementOffsets?.[selectedElementId]?.dx ?? 0).toFixed(1)}% · y{' '}
                          {(currentSlide.elementOffsets?.[selectedElementId]?.dy ?? 0) >= 0 ? '+' : ''}
                          {(currentSlide.elementOffsets?.[selectedElementId]?.dy ?? 0).toFixed(1)}%
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => nudgeSelectedElement(-1, 0)}
                          aria-label="Nudge left"
                          className="p-1 rounded bg-white border border-[#CBD5E1] text-[#334155] hover:bg-[#F8FAFC]"
                        >
                          <ArrowLeft className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => nudgeSelectedElement(0, -1)}
                          aria-label="Nudge up"
                          className="p-1 rounded bg-white border border-[#CBD5E1] text-[#334155] hover:bg-[#F8FAFC]"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => nudgeSelectedElement(0, 1)}
                          aria-label="Nudge down"
                          className="p-1 rounded bg-white border border-[#CBD5E1] text-[#334155] hover:bg-[#F8FAFC]"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => nudgeSelectedElement(1, 0)}
                          aria-label="Nudge right"
                          className="p-1 rounded bg-white border border-[#CBD5E1] text-[#334155] hover:bg-[#F8FAFC]"
                        >
                          <ArrowRight className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => resetElementOffset(selectedElementId)}
                          title="Reset selected element"
                          className="px-1.5 py-1 rounded bg-white border border-[#CBD5E1] text-[10px] font-medium text-[#475569] hover:text-[#DC2626]"
                        >
                          Reset
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-[10px] text-[#3B82F6] leading-snug">
                      Click or drag any individual element on the slide (or pick a layer below). Hold Alt+Click for outer groups.
                    </p>
                  )}

                  {canvasRegionList.length > 0 && (
                    <div className="pt-1 border-t border-[#BFDBFE]/60">
                      <div className="text-[10px] font-semibold text-[#1E40AF] mb-1.5">
                        Slide Elements ({canvasRegionList.length})
                      </div>
                      <div className="flex flex-wrap gap-1 max-h-28 overflow-y-auto pr-0.5">
                        {canvasRegionList.map((reg) => {
                          const isSel = selectedElementId === reg.id;
                          const off = currentSlide.elementOffsets?.[reg.id];
                          const isMoved = Boolean(
                            off && (Math.abs(off.dx) > 0.05 || Math.abs(off.dy) > 0.05),
                          );
                          return (
                            <button
                              key={reg.id}
                              type="button"
                              onClick={() => {
                                if (interactionMode !== 'move') setInteractionMode('move');
                                setSelectedElementId(reg.id);
                              }}
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium border transition-colors ${
                                isSel
                                  ? 'bg-[#2563EB] text-white border-[#1D4ED8]'
                                  : isMoved
                                    ? 'bg-white text-[#1D4ED8] border-[#60A5FA]'
                                    : 'bg-white/85 text-[#334155] border-[#CBD5E1] hover:border-[#2563EB]'
                              }`}
                            >
                              {isMoved && (
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${
                                    isSel ? 'bg-white' : 'bg-[#2563EB]'
                                  }`}
                                />
                              )}
                              <span>{reg.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Per-slide Text Size & Overflow Action (Shift to next slide vs Fit on same slide) */}
              <div className="p-2.5 rounded-lg border border-[#E2E5EB] bg-[#F8FAFC] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-[#334155]">This slide text &amp; fit</span>
                  <div className="flex items-center rounded-md border border-[#D4DAE3] bg-white overflow-hidden">
                    <button
                      type="button"
                      onClick={() => adjustCurrentSlideFontScale(-0.05)}
                      className="px-1.5 py-0.5 text-[11px] font-semibold text-[#334155] hover:bg-[#F1F5F9] border-r border-[#ECEFF4]"
                      title="Smaller text on this slide only"
                    >
                      A−
                    </button>
                    <button
                      type="button"
                      onClick={() => updateSlide(safeIndex, { slideFontScale: undefined })}
                      className="px-1.5 py-0.5 text-[10px] font-mono tabular-nums text-[#111827] hover:bg-[#F1F5F9] min-w-[38px]"
                      title="Reset slide text scale to 100%"
                    >
                      {Math.round((currentSlide.slideFontScale ?? 1) * 100)}%
                    </button>
                    <button
                      type="button"
                      onClick={() => adjustCurrentSlideFontScale(0.05)}
                      className="px-1.5 py-0.5 text-[11px] font-semibold text-[#334155] hover:bg-[#F1F5F9] border-l border-[#ECEFF4]"
                      title="Larger text on this slide only"
                    >
                      A+
                    </button>
                  </div>
                </div>
                {(slideHasOverflow(currentSlide) || currentSlide.fitToSlide) && (
                  <div className="space-y-1.5 pt-1 border-t border-[#E2E5EB]">
                    <div className="text-[11px] text-[#92400E] leading-snug">
                      {currentSlide.fitToSlide
                        ? 'Adjusted to fit all points on this single slide.'
                        : 'Content exceeds standard 1-page capacity:'}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleSplitOverflowSlide(safeIndex)}
                        disabled={!slideHasOverflow({ ...currentSlide, fitToSlide: false })}
                        className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-md bg-[#B45309] text-white text-[11px] font-semibold hover:bg-[#92400E] disabled:opacity-45 whitespace-nowrap"
                      >
                        Shift to next
                        <ChevronRight className="h-3 w-3 shrink-0" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleFitOnSameSlide(safeIndex)}
                        className={`inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-md text-[11px] font-semibold border whitespace-nowrap ${
                          currentSlide.fitToSlide
                            ? 'bg-[#1E40AF] text-white border-[#1E40AF]'
                            : 'bg-white text-[#1E40AF] border-[#1E40AF]/40 hover:bg-[#EEF2FF]'
                        }`}
                      >
                        {currentSlide.fitToSlide ? 'Fitted on page ✓' : 'Fit on same slide'}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {lastExtractedContent && (
                <div className="rounded-lg border border-[#CBD5E1] bg-white overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowExtractedContent((v) => !v)}
                    className="w-full px-2.5 py-2 flex items-center justify-between text-left bg-[#F8FAFC] hover:bg-[#F1F5F9]"
                  >
                    <span className="text-[11px] font-semibold text-[#334155]">
                      Two-Way Extracted Content
                    </span>
                    <span className="text-[10px] font-semibold text-[#1E40AF]">
                      {showExtractedContent ? 'Hide' : 'Inspect'}
                    </span>
                  </button>
                  {showExtractedContent && (
                    <pre className="p-2.5 max-h-44 overflow-y-auto text-[10px] leading-relaxed text-[#334155] whitespace-pre-wrap font-sans border-t border-[#ECEFF4]">
                      {lastExtractedContent}
                    </pre>
                  )}
                </div>
              )}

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

                  <button
                    type="button"
                    disabled={isTranslating}
                    onClick={() => handleTranslateBilingual('current')}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#1E40AF]/30 bg-[#EEF2FF] text-[#1E40AF] text-[11px] font-semibold hover:bg-[#E0E7FF] disabled:opacity-60"
                  >
                    {isTranslating ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Languages className="h-3.5 w-3.5" />
                    )}
                    Auto-translate HI ↔ EN on this slide
                  </button>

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
                      {currentSlide.imageDataUrl && (
                        <div className="rounded-lg border border-[#1E40AF]/25 bg-[#F5F8FF] p-2.5 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#1E40AF]">
                              <Wand2 className="h-3.5 w-3.5 shrink-0" />
                              Rebuild image as editable slide
                            </span>
                          </div>
                          <select
                            value={rebuildFocus}
                            onChange={(e) =>
                              setRebuildFocus(e.target.value as typeof rebuildFocus)
                            }
                            aria-label="Target editable structure"
                            className="w-full rounded-md border border-[#CBD5E1] bg-white px-2 py-1 text-[11px] font-medium text-[#111827]"
                          >
                            <option value="auto">Auto-detect (Map / Table / Mind Map / Flow / Chart)</option>
                            <option value="labeled-diagram">Replicate as Labeled Map / Diagram (keeps map + labels)</option>
                            <option value="table">Rebuild as Editable Table</option>
                            <option value="mindmap">Rebuild as Mind Map Tree</option>
                            <option value="process-flow">Rebuild as Process Flow</option>
                            <option value="chart">Rebuild as Chart / Graph</option>
                            <option value="comparison">Rebuild as Two-Column Comparison</option>
                            <option value="mcq">Extract as Practice MCQs</option>
                          </select>
                          <div className="space-y-1">
                            <span className="block text-[10px] font-medium text-[#475569]">
                              If content exceeds 1 slide:
                            </span>
                            <div className="grid grid-cols-2 rounded-md border border-[#CBD5E1] bg-white p-0.5 gap-0.5">
                              <button
                                type="button"
                                onClick={() => setRebuildOverflowMode('shift')}
                                className={`py-1 rounded text-[10px] font-semibold transition-colors ${
                                  rebuildOverflowMode === 'shift'
                                    ? 'bg-[#1E40AF] text-white'
                                    : 'text-[#475569] hover:text-[#111827]'
                                }`}
                              >
                                Shift to next slide
                              </button>
                              <button
                                type="button"
                                onClick={() => setRebuildOverflowMode('fit')}
                                className={`py-1 rounded text-[10px] font-semibold transition-colors ${
                                  rebuildOverflowMode === 'fit'
                                    ? 'bg-[#1E40AF] text-white'
                                    : 'text-[#475569] hover:text-[#111827]'
                                }`}
                              >
                                Fit on same slide
                              </button>
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              disabled={isRebuildingImage}
                              onClick={() => handleRebuildSlideImage('replace')}
                              className="px-2 py-1.5 rounded-md bg-[#1E40AF] text-white text-[11px] font-semibold hover:bg-[#1E3A8A] disabled:opacity-50"
                            >
                              {isRebuildingImage ? 'Rebuilding…' : 'Replace slide'}
                            </button>
                            <button
                              type="button"
                              disabled={isRebuildingImage}
                              onClick={() => handleRebuildSlideImage('insert')}
                              className="px-2 py-1.5 rounded-md border border-[#1E40AF]/40 bg-white text-[#1E40AF] text-[11px] font-semibold hover:bg-[#EEF2FF] disabled:opacity-50"
                            >
                              Insert editable copy
                            </button>
                          </div>
                          <button
                            type="button"
                            disabled={isExtractingPalette}
                            onClick={() => handleApplyPaletteFromImage(currentSlide.imageDataUrl!)}
                            className="w-full inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-md border border-[#D4DAE3] bg-white hover:bg-[#F8FAFC] text-[11px] font-medium text-[#334155] disabled:opacity-50"
                          >
                            <Palette className="h-3.5 w-3.5 text-[#1E40AF]" />
                            {isExtractingPalette ? 'Matching colors…' : 'Match deck colors from image'}
                          </button>
                        </div>
                      )}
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

                  {currentSlide.layout === 'labeled-diagram' && (() => {
                    const diag: LabeledDiagramData = currentSlide.diagramData || {
                      diagramType: 'map',
                      backgroundMode: currentSlide.imageDataUrl ? 'hybrid' : 'vector',
                      showLabels: true,
                      showPinNumbers: true,
                      showLeaderLines: true,
                      showLegend: false,
                      imageFilter: 'clean',
                      pins: [],
                      arrows: [],
                      legend: [],
                    };
                    const setDiag = (patch: Partial<LabeledDiagramData>) => {
                      updateSlide(safeIndex, { diagramData: { ...diag, ...patch } });
                    };
                    const updatePin = (pinId: string, patch: Partial<DiagramPin>) => {
                      setDiag({
                        pins: (diag.pins || []).map((p) =>
                          p.id === pinId ? { ...p, ...patch } : p,
                        ),
                      });
                    };
                    const deletePin = (pinId: string) => {
                      const nextPins = (diag.pins || [])
                        .filter((p) => p.id !== pinId)
                        .map((p, i) => ({ ...p, number: i + 1 }));
                      setDiag({ pins: nextPins });
                      if (selectedPinId === pinId) setSelectedPinId(null);
                    };

                    return (
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#1E40AF]">
                            <MapPin className="h-3.5 w-3.5" />
                            Labeled Map &amp; Diagram
                          </span>
                          <label className="cursor-pointer px-2 py-1 rounded border border-[#CBD5E1] bg-white text-[10px] font-semibold text-[#1E40AF] hover:bg-[#EEF2FF]">
                            {currentSlide.imageDataUrl ? 'Replace map' : 'Upload map'}
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              className="hidden"
                              onChange={(e) => handleSlideImageUpload(e.target.files?.[0])}
                            />
                          </label>
                        </div>

                        {currentSlide.imageDataUrl && (
                          <button
                            type="button"
                            disabled={isAutoLabelingMap}
                            onClick={() =>
                              void handleAutoLabelMapImage(
                                currentSlide.imageDataUrl!,
                                currentSlide.title,
                              )
                            }
                            className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#1E40AF] text-white text-[11px] font-semibold hover:bg-[#1E3A8A] disabled:opacity-50"
                          >
                            {isAutoLabelingMap ? (
                              <>
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                Detecting map labels…
                              </>
                            ) : (
                              <>
                                <Wand2 className="h-3.5 w-3.5" />
                                Auto-Label Map with AI
                              </>
                            )}
                          </button>
                        )}

                        <div className="grid grid-cols-2 gap-1.5">
                          <label className="text-[10px] text-[#334155] font-medium">
                            Background mode
                            <select
                              value={diag.backgroundMode || 'hybrid'}
                              onChange={(e) =>
                                setDiag({
                                  backgroundMode: e.target.value as 'image' | 'vector' | 'hybrid',
                                })
                              }
                              className="mt-0.5 w-full rounded border border-[#CBD5E1] bg-white px-1.5 py-1 text-[11px]"
                            >
                              <option value="hybrid">Map + Labels</option>
                              <option value="image">Clean Map Only</option>
                              <option value="vector">Grid Blueprint</option>
                            </select>
                          </label>
                          <label className="text-[10px] text-[#334155] font-medium">
                            Scan filter
                            <select
                              value={diag.imageFilter || 'clean'}
                              onChange={(e) =>
                                setDiag({ imageFilter: e.target.value as ImageFilterMode })
                              }
                              className="mt-0.5 w-full rounded border border-[#CBD5E1] bg-white px-1.5 py-1 text-[11px]"
                            >
                              <option value="clean">Clean Scan</option>
                              <option value="original">Original Photo</option>
                              <option value="bw">B&amp;W Ink</option>
                              <option value="high-contrast">High Contrast</option>
                            </select>
                          </label>
                        </div>

                        <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[11px] text-[#334155]">
                          <label className="inline-flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={diag.showLabels !== false}
                              onChange={(e) => setDiag({ showLabels: e.target.checked })}
                            />
                            Show labels
                          </label>
                          <label className="inline-flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={diag.showPinNumbers !== false}
                              onChange={(e) => setDiag({ showPinNumbers: e.target.checked })}
                            />
                            Pin numbers
                          </label>
                          <label className="inline-flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={diag.showLeaderLines !== false}
                              onChange={(e) => setDiag({ showLeaderLines: e.target.checked })}
                            />
                            Leader lines
                          </label>
                          <label className="inline-flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={diag.showLegend !== false}
                              onChange={(e) => setDiag({ showLegend: e.target.checked })}
                            />
                            Legend bar
                          </label>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => setAddPinMode((v) => !v)}
                            className={`px-2 py-1.5 rounded-md text-[11px] font-semibold border transition-colors ${
                              addPinMode
                                ? 'bg-[#2563EB] text-white border-[#2563EB]'
                                : 'bg-white text-[#1E40AF] border-[#BFDBFE] hover:bg-[#EFF6FF]'
                            }`}
                          >
                            {addPinMode ? 'Done adding pins' : '+ Add Pin on Click'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDiag({ pins: autoSpreadDiagramPins(diag.pins || []) })
                            }
                            disabled={(diag.pins || []).length === 0}
                            className="px-2 py-1.5 rounded-md text-[11px] font-semibold border border-[#CBD5E1] bg-white text-[#334155] hover:bg-[#F8FAFC] disabled:opacity-40"
                          >
                            Auto-Spread Labels
                          </button>
                        </div>

                        <div className="space-y-1.5 max-h-56 overflow-y-auto pr-0.5">
                          {(diag.pins || []).length === 0 ? (
                            <p className="text-[11px] text-[#64748B] leading-snug">
                              Upload a handwritten map/diagram and click Auto-Label Map, or use + Add Pin on Click.
                            </p>
                          ) : (
                            (diag.pins || []).map((pin) => {
                              const isSel = selectedPinId === pin.id;
                              return (
                                <div
                                  key={pin.id}
                                  onClick={() => setSelectedPinId(pin.id)}
                                  className={`p-2 rounded-md border space-y-1 cursor-pointer ${
                                    isSel
                                      ? 'border-[#2563EB] bg-[#EFF6FF]'
                                      : 'border-[#E2E5EB] bg-white'
                                  }`}
                                >
                                  <div className="flex items-center gap-1.5">
                                    <input
                                      type="color"
                                      value={pin.color || '#DC2626'}
                                      onChange={(e) => updatePin(pin.id, { color: e.target.value })}
                                      className="w-5 h-5 rounded border-0 p-0 cursor-pointer shrink-0"
                                      aria-label={`Pin ${pin.number} color`}
                                    />
                                    <span className="text-[10px] font-bold text-[#475569] tabular-nums shrink-0">
                                      #{pin.number}
                                    </span>
                                    <input
                                      type="text"
                                      value={pin.label}
                                      onChange={(e) => updatePin(pin.id, { label: e.target.value })}
                                      className="flex-1 min-w-0 rounded border border-[#D4DAE3] px-1.5 py-0.5 text-[11px] font-medium"
                                    />
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        deletePin(pin.id);
                                      }}
                                      className="text-[#94A3B8] hover:text-[#DC2626]"
                                      title="Delete pin"
                                    >
                                      <Trash2 className="h-3 w-3" />
                                    </button>
                                  </div>
                                  <input
                                    type="text"
                                    value={pin.detail || ''}
                                    placeholder="Short note / detail (optional)"
                                    onChange={(e) => updatePin(pin.id, { detail: e.target.value })}
                                    className="w-full rounded border border-[#E2E5EB] px-1.5 py-0.5 text-[10px] text-[#475569]"
                                  />
                                </div>
                              );
                            })
                          )}
                        </div>
                      </div>
                    );
                  })()}

                  {currentSlide.layout === 'mindmap' && (() => {
                    const mm = currentSlide.mindmapData || {
                      center: currentSlide.title || 'Core Topic',
                      subtitle: '',
                      style: 'radial' as const,
                      branches: [],
                    };
                    const setMm = (patch: Partial<typeof mm>) => {
                      updateSlide(safeIndex, { mindmapData: { ...mm, ...patch } });
                    };
                    return (
                      <div className="space-y-2.5">
                        <div className="flex rounded-lg border border-[#CBD5E1] bg-[#F1F5F9] p-0.5 text-[11px] font-medium">
                          <button
                            type="button"
                            onClick={() => setMm({ style: 'radial' })}
                            className={`flex-1 py-1 rounded-md transition-colors ${
                              (mm.style || 'radial') === 'radial'
                                ? 'bg-white text-[#1E40AF] shadow-sm'
                                : 'text-[#525B6C] hover:text-[#111827]'
                            }`}
                          >
                            Radial Hub
                          </button>
                          <button
                            type="button"
                            onClick={() => setMm({ style: 'tree' })}
                            className={`flex-1 py-1 rounded-md transition-colors ${
                              mm.style === 'tree'
                                ? 'bg-white text-[#1E40AF] shadow-sm'
                                : 'text-[#525B6C] hover:text-[#111827]'
                            }`}
                          >
                            Concept Tree
                          </button>
                        </div>

                        <div className="p-2.5 rounded-lg border border-[#E2E5EB] bg-[#F8FAFC] space-y-1.5">
                          <label className="block font-medium text-[#525B6C]">Central hub topic</label>
                          <input
                            type="text"
                            value={mm.center}
                            onChange={(e) => setMm({ center: e.target.value })}
                            placeholder="Main concept / root node"
                            className="w-full rounded border border-[#D4DAE3] bg-white px-2 py-1 text-xs font-medium"
                          />
                          <input
                            type="text"
                            value={mm.subtitle || ''}
                            onChange={(e) => setMm({ subtitle: e.target.value })}
                            placeholder="Optional root subtitle"
                            className="w-full rounded border border-[#D4DAE3] bg-white px-2 py-1 text-xs"
                          />
                        </div>

                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <label className="font-medium text-[#525B6C]">
                              Branches ({mm.branches.length})
                            </label>
                            <button
                              type="button"
                              onClick={() =>
                                setMm({
                                  branches: [
                                    ...mm.branches,
                                    {
                                      title: `Branch ${mm.branches.length + 1}`,
                                      detail: '',
                                      children: ['Sub-point 1'],
                                      accent: mm.branches.length % 2 === 0 ? 'primary' : 'secondary',
                                    },
                                  ],
                                })
                              }
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1E40AF] hover:underline"
                            >
                              <Plus className="h-3 w-3" />
                              Add branch
                            </button>
                          </div>

                          {mm.branches.map((br, bIdx) => (
                            <div
                              key={bIdx}
                              className="p-2.5 rounded-lg border border-[#E2E5EB] bg-[#F8FAFC] space-y-1.5"
                            >
                              <div className="flex items-center justify-between gap-1.5">
                                <span className="font-mono text-[10px] font-semibold text-[#64748B]">
                                  Branch {bIdx + 1}
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <select
                                    value={br.accent || (bIdx % 2 === 0 ? 'primary' : 'secondary')}
                                    onChange={(e) => {
                                      const next = mm.branches.map((item, i) =>
                                        i === bIdx
                                          ? { ...item, accent: e.target.value as 'primary' | 'secondary' }
                                          : item,
                                      );
                                      setMm({ branches: next });
                                    }}
                                    className="rounded border border-[#D4DAE3] bg-white px-1.5 py-0.5 text-[10px]"
                                  >
                                    <option value="primary">Primary</option>
                                    <option value="secondary">Secondary</option>
                                  </select>
                                  {mm.branches.length > 1 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setMm({
                                          branches: mm.branches.filter((_, i) => i !== bIdx),
                                        })
                                      }
                                      aria-label={`Remove branch ${bIdx + 1}`}
                                      className="p-0.5 text-[#64748B] hover:text-[#DC2626]"
                                    >
                                      <Trash2 className="h-3 w-3" />
                                    </button>
                                  )}
                                </div>
                              </div>
                              <input
                                type="text"
                                value={br.title}
                                onChange={(e) => {
                                  const next = mm.branches.map((item, i) =>
                                    i === bIdx ? { ...item, title: e.target.value } : item,
                                  );
                                  setMm({ branches: next });
                                }}
                                placeholder="Branch title"
                                className="w-full rounded border border-[#D4DAE3] bg-white px-2 py-1 text-xs font-medium"
                              />
                              <input
                                type="text"
                                value={br.detail || ''}
                                onChange={(e) => {
                                  const next = mm.branches.map((item, i) =>
                                    i === bIdx ? { ...item, detail: e.target.value } : item,
                                  );
                                  setMm({ branches: next });
                                }}
                                placeholder="Brief note (optional)"
                                className="w-full rounded border border-[#D4DAE3] bg-white px-2 py-1 text-xs"
                              />
                              <textarea
                                rows={2}
                                value={(br.children || []).join('\n')}
                                onChange={(e) => {
                                  const parsed = e.target.value
                                    .split('\n')
                                    .filter((l) => l.length > 0);
                                  const next = mm.branches.map((item, i) =>
                                    i === bIdx ? { ...item, children: parsed } : item,
                                  );
                                  setMm({ branches: next });
                                }}
                                placeholder="Sub-points (one per line)"
                                className="w-full rounded border border-[#D4DAE3] bg-white px-2 py-1 text-xs"
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })()}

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

              {/* Quick Rewrite Bar + One-Click Smart Transforms */}
              <div className="pt-4 border-t border-[#ECEFF4]">
                <label className="block font-semibold text-[#111827] mb-1.5">
                  Rewrite or transform this slide
                </label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {(
                    [
                      { label: 'Table', cmd: 'Convert this slide into a structured comparison table layout.' },
                      { label: 'Mind Map', cmd: 'Convert this slide into a structured mindmap diagram with central topic, main branches, and sub-points.' },
                      { label: 'Chart', cmd: 'Convert the key quantities or weightage on this slide into a chart visual.' },
                      { label: 'Compare', cmd: 'Restructure this slide into a crisp side-by-side comparison layout.' },
                      { label: 'Timeline', cmd: 'Turn this content into a chronological timeline layout.' },
                      { label: 'Flow', cmd: 'Turn this concept into a step-by-step process-flow diagram.' },
                      { label: 'As MCQ', cmd: 'Turn this concept into a board/competitive exam MCQ with 4 options A-D and answer.' },
                      { label: 'Simplify', cmd: 'Make text shorter, clearer, and easier to read on a classroom digital board.' },
                    ] as const
                  ).map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      disabled={isRefining}
                      onClick={() => handleRefineSlide(preset.cmd)}
                      className="px-2 py-1 rounded border border-[#E2E5EB] bg-[#F8FAFC] hover:border-[#1E40AF]/40 hover:bg-[#EEF2FF] text-[10px] font-medium text-[#334155] hover:text-[#1E40AF] transition-colors disabled:opacity-45"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={refineInput}
                    onChange={(e) => setRefineInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleRefineSlide();
                    }}
                    placeholder="e.g. Add solved numerical or hint"
                    className="flex-1 min-w-0 rounded-lg border border-[#D4DAE3] px-2.5 py-2 text-xs focus:outline-none focus:border-[#1E40AF]"
                  />
                  <button
                    type="button"
                    onClick={() => handleRefineSlide()}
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

      {/* Contextual AI Slide Generator & Image Structure Replicator Modal */}
      {showAiAppendModal && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => !isAiAppending && setShowAiAppendModal(false)}
          onPaste={handleAiAppendPaste}
        >
          <div
            className="w-full max-w-lg max-h-[90vh] bg-white border border-[#E2E5EB] rounded-t-2xl sm:rounded-2xl shadow-xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 px-5 py-4 border-b border-[#ECEFF4] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#1E40AF]" />
                <h3 className="font-display text-base font-semibold text-[#111827]">
                  Generate AI Slides
                </h3>
              </div>
              <button
                type="button"
                disabled={isAiAppending}
                onClick={() => setShowAiAppendModal(false)}
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F1F5F9]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              <p className="text-xs text-[#525B6C]">
                Upload a diagram, table, mind map, flowchart, or notes image (or describe a topic)
                to insert editable slides right after Slide #{safeIndex + 1}.
              </p>

              {/* Image / PDF Upload & Paste Zone */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-medium text-[#334155]">
                    Reference image or PDF page (optional)
                  </label>
                  {aiAppendImages.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setAiAppendImages([]);
                        setAiAppendReplicationFocus('auto');
                      }}
                      className="text-[11px] font-medium text-[#64748B] hover:text-[#DC2626]"
                    >
                      Clear all
                    </button>
                  )}
                </div>
                <input
                  ref={aiAppendFileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,application/pdf"
                  multiple
                  onChange={handleAiAppendFileInput}
                  className="hidden"
                />
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsAiAppendDragging(true);
                  }}
                  onDragLeave={() => setIsAiAppendDragging(false)}
                  onDrop={handleAiAppendDrop}
                  onClick={() => !isAiAppending && !isConvertingAiPdf && aiAppendFileRef.current?.click()}
                  className={`rounded-xl border border-dashed px-3.5 py-3 text-center cursor-pointer transition-colors ${
                    isAiAppendDragging
                      ? 'border-[#1E40AF] bg-[#EEF2FF]'
                      : 'border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#1E40AF]/60 hover:bg-[#F1F5F9]/70'
                  }`}
                >
                  {isConvertingAiPdf ? (
                    <div className="inline-flex items-center gap-2 text-xs text-[#1E40AF] font-medium py-1">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Reading PDF pages…
                    </div>
                  ) : (
                    <div className="flex items-center justify-center gap-2.5 text-xs text-[#334155]">
                      <ImagePlus className="h-4 w-4 text-[#1E40AF] shrink-0" />
                      <span>
                        <span className="font-semibold text-[#1E40AF]">Click to upload</span>, drop
                        PNG/JPG/PDF, or press{' '}
                        <kbd className="px-1.5 py-0.5 text-[10px] font-mono bg-white border border-[#D4DAE3] rounded">
                          Ctrl+V
                        </kbd>{' '}
                        to paste
                      </span>
                    </div>
                  )}
                </div>

                {aiAppendImages.length > 0 && (
                  <div className="mt-2.5 grid grid-cols-3 gap-2">
                    {aiAppendImages.map((img) => (
                      <div
                        key={img.id}
                        className="relative group rounded-lg border border-[#E2E5EB] bg-[#F8FAFC] overflow-hidden"
                      >
                        {img.kind === 'image' ? (
                          <img
                            src={img.dataUrl}
                            alt={img.name}
                            className="w-full h-16 object-cover bg-white"
                          />
                        ) : (
                          <div className="w-full h-16 flex items-center justify-center text-[#64748B]">
                            <FileText className="h-5 w-5" />
                          </div>
                        )}
                        <div className="px-1.5 py-1 text-[10px] text-[#334155] truncate border-t border-[#ECEFF4]">
                          {img.name}
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setAiAppendImages((prev) => prev.filter((item) => item.id !== img.id));
                          }}
                          aria-label={`Remove ${img.name}`}
                          className="absolute top-1 right-1 h-5 w-5 rounded-full bg-black/65 text-white flex items-center justify-center hover:bg-[#DC2626]"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Structure Replication Selector (active whenever images are uploaded) */}
              {aiAppendImages.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-xs font-medium text-[#334155]">
                      Image structure replication
                    </label>
                    {aiAppendImages.some((x) => x.kind === 'image') && (
                      <button
                        type="button"
                        disabled={isExtractingPalette}
                        onClick={() => {
                          const firstImg = aiAppendImages.find((x) => x.kind === 'image');
                          if (firstImg) handleApplyPaletteFromImage(firstImg.dataUrl);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1E40AF] hover:underline disabled:opacity-50"
                      >
                        <Palette className="h-3 w-3" />
                        {isExtractingPalette ? 'Matching…' : 'Match colors from image'}
                      </button>
                    )}
                  </div>
                  <select
                    value={aiAppendReplicationFocus}
                    onChange={(e) =>
                      setAiAppendReplicationFocus(
                        e.target.value as typeof aiAppendReplicationFocus,
                      )
                    }
                    className="w-full rounded-lg border border-[#D4DAE3] bg-white px-3 py-2 text-xs font-medium text-[#111827] focus:outline-none focus:border-[#1E40AF]"
                  >
                    <option value="auto">
                      Auto-detect layout (Maps, Tables, Mind Maps, Diagrams, Charts, Notes)
                    </option>
                    <option value="labeled-diagram">
                      Replicate as Labeled Map / Diagram (keeps map + editable labels)
                    </option>
                    <option value="table">Replicate as Table (exact rows &amp; columns)</option>
                    <option value="mindmap">Replicate as Mind Map / Concept Tree</option>
                    <option value="process-flow">Replicate as Process Flow / Cycle Diagram</option>
                    <option value="chart">Replicate as Chart / Quantitative Graph</option>
                    <option value="comparison">Replicate as Side-by-Side Comparison</option>
                    <option value="mcq">Extract as Practice MCQs</option>
                  </select>
                  <p className="text-[11px] text-[#475569] leading-snug">
                    Two-Way AI: 1. Extracts 100% of visible content &amp; map labels · 2. Designs clean editable PPT slides.
                  </p>
                </div>
              )}

              {/* Overflow Handling Option (Shift to next slide vs Adjust on same slide) */}
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#334155]">
                  If extracted content exceeds 1 page:
                </label>
                <div className="grid grid-cols-2 rounded-lg border border-[#D4DAE3] bg-[#F8FAFC] p-0.5 gap-1">
                  <button
                    type="button"
                    onClick={() => setAiAppendOverflowMode('shift')}
                    className={`py-1.5 px-2.5 rounded-md text-xs font-semibold transition-colors ${
                      aiAppendOverflowMode === 'shift'
                        ? 'bg-[#1E40AF] text-white shadow-xs'
                        : 'text-[#525B6C] hover:text-[#111827]'
                    }`}
                  >
                    Shift to next slide
                  </button>
                  <button
                    type="button"
                    onClick={() => setAiAppendOverflowMode('fit')}
                    className={`py-1.5 px-2.5 rounded-md text-xs font-semibold transition-colors ${
                      aiAppendOverflowMode === 'fit'
                        ? 'bg-[#1E40AF] text-white shadow-xs'
                        : 'text-[#525B6C] hover:text-[#111827]'
                    }`}
                  >
                    Adjust on same slide
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  {aiAppendImages.length > 0
                    ? 'Instructions (optional — leave blank to auto-replicate image structure)'
                    : 'What slides should be added?'}
                </label>
                <textarea
                  rows={aiAppendImages.length > 0 ? 2 : 3}
                  value={aiAppendPrompt}
                  onChange={(e) => setAiAppendPrompt(e.target.value)}
                  placeholder={
                    aiAppendImages.length > 0
                      ? 'e.g. Replicate this exact table & mind map cleanly, or extract Hindi + English.'
                      : "e.g. Add 3 PYQ MCQs on Gauss's Law with solutions, or create a formula table and solved numerical."
                  }
                  className="w-full rounded-lg border border-[#D4DAE3] px-3 py-2 text-xs text-[#111827] focus:outline-none focus:border-[#1E40AF]"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="flex items-center gap-2 text-xs text-[#334155]">
                  <span>Slides to add:</span>
                  <select
                    value={aiAppendCount}
                    onChange={(e) =>
                      setAiAppendCount(
                        e.target.value === 'auto' ? 'auto' : Number(e.target.value),
                      )
                    }
                    className="rounded-md border border-[#D4DAE3] bg-white px-2 py-1 text-xs font-medium tabular-nums"
                  >
                    <option value="auto">Auto (match input)</option>
                    {[1, 2, 3, 5, 8, 10].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex items-center gap-2 text-xs text-[#1E40AF] font-medium cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={aiAppendBilingual}
                    onChange={(e) => setAiAppendBilingual(e.target.checked)}
                    className="rounded border-[#CBD5E1] text-[#1E40AF]"
                  />
                  Bilingual MCQs (HI ↔ EN)
                </label>
              </div>
              {aiAppendError && (
                <p className="text-xs text-[#DC2626]">{aiAppendError}</p>
              )}
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={isAiAppending}
                  onClick={() => setShowAiAppendModal(false)}
                  className="px-3.5 py-2 rounded-lg border border-[#E2E5EB] text-xs font-medium text-[#334155] hover:bg-[#F8FAFC]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={
                    isAiAppending ||
                    isConvertingAiPdf ||
                    (!aiAppendPrompt.trim() && aiAppendImages.length === 0)
                  }
                  onClick={handleGenerateAppendSlides}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1E40AF] text-white text-xs font-semibold hover:bg-[#1E3A8A] disabled:opacity-50"
                >
                  {isAiAppending ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Generating…
                    </>
                  ) : (
                    <>
                      {aiAppendImages.length > 0 ? (
                        <Upload className="h-3.5 w-3.5" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" />
                      )}
                      {aiAppendImages.length > 0
                        ? 'Replicate & Insert'
                        : 'Generate & Insert'}
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Digital Board Presentation Mode */}
      {isPresenting && (
        <div className="fixed inset-0 z-50 bg-[#0A0D12] flex flex-col items-center justify-center p-3 sm:p-6 md:p-8 pb-[max(4.5rem,env(safe-area-inset-bottom))]">
          <div className="w-full max-w-[1280px] flex-1 flex items-center justify-center min-h-0">
            <div className="w-full rounded-lg overflow-hidden shadow-2xl">
              <ResponsiveSlideFrame
                slide={currentSlide}
                slideNumber={safeIndex + 1}
                totalSlides={deck.slides.length}
                brandKit={deck.brandKit}
                showAnswer={showAnswers}
                showLabelsOverride={
                  currentSlide.layout === 'labeled-diagram'
                    ? presentLabelsVisible
                    : undefined
                }
              />
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-center gap-2 sm:gap-3 text-white/90 text-xs z-50">
            <button
              type="button"
              onClick={() => setSelectedIndex((i) => Math.max(0, i - 1))}
              disabled={safeIndex === 0}
              className="px-3.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-35"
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
              className="px-3.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-35"
            >
              Next
            </button>
            <button
              type="button"
              onClick={() => setShowAnswers((v) => !v)}
              className="px-3.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20"
            >
              {showAnswers ? 'Hide answer' : 'Reveal answer'}
            </button>
            <button
              type="button"
              onClick={() => setIsPresenting(false)}
              className="px-3.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 inline-flex items-center gap-1"
            >
              <X className="h-3.5 w-3.5" />
              Exit
            </button>
          </div>

          <PresentAnnotator
            slideKey={`${currentSlide.id}-${safeIndex}`}
            isLabeledDiagram={currentSlide.layout === 'labeled-diagram'}
            labelsVisible={presentLabelsVisible}
            onToggleLabels={() => setPresentLabelsVisible((v) => !v)}
          />
        </div>
      )}
    </>
  );
}
