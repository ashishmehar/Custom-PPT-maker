import { useEffect, useRef, useState } from 'react';
import BrandKitView from './components/BrandKitView';
import BuilderView from './components/BuilderView';
import CodeExportView from './components/CodeExportView';
import ExportModal from './components/ExportModal';
import HomeView from './components/HomeView';
import LegalPages from './components/LegalPages';
import SiteFooter from './components/SiteFooter';
import SlideStudioView from './components/SlideStudioView';
import { DEFAULT_BRAND_KIT, SAMPLE_DECK } from './data/presets';
import { buildTribalHeritageTemplateDeck } from './data/templateLibrary';
import {
  applyDocumentMeta,
  pathToView,
  ROUTES,
  SITE_BRAND,
  WORKSPACE_NAV_VIEWS,
} from './utils/seo';
import { paginateOverflowSlides } from './utils/slidePagination';
import { getImageAspectRatio } from './utils/imageEnhance';
import {
  AppView,
  BrandKit,
  CompilerTarget,
  DeckType,
  GeneratedDeck,
  GenerationProgressState,
  GenerationStep,
  Slide,
  ThemePalette,
  UploadedNoteImage,
} from './types/deck';

function normalizeClientDedupeKey(value?: string): string {
  return (value || '')
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097f]+/g, ' ')
    .trim()
    .slice(0, 60);
}

async function hydrateLabeledDiagramImages(
  slides: Slide[],
  sourceImages: Array<{ dataUrl?: string }>,
): Promise<Slide[]> {
  if (!Array.isArray(slides) || slides.length === 0 || sourceImages.length === 0) {
    return slides;
  }
  return Promise.all(
    slides.map(async (rawSlide) => {
      const s = rawSlide as Slide & { sourceImageIndex?: number };
      const idx =
        typeof s.sourceImageIndex === 'number' && Number.isFinite(s.sourceImageIndex)
          ? Math.max(0, Math.min(sourceImages.length - 1, Math.round(s.sourceImageIndex)))
          : s.layout === 'labeled-diagram' && !s.imageDataUrl && sourceImages.length === 1
            ? 0
            : -1;
      const { sourceImageIndex: _drop, ...cleanSlide } = s;
      void _drop;
      if (idx >= 0 && !cleanSlide.imageDataUrl && sourceImages[idx]?.dataUrl) {
        const dataUrl = sourceImages[idx].dataUrl!;
        const ratio = await getImageAspectRatio(dataUrl).catch(() => 1.33);
        return {
          ...cleanSlide,
          imageDataUrl: dataUrl,
          diagramData: cleanSlide.diagramData
            ? {
                ...cleanSlide.diagramData,
                aspectRatio: cleanSlide.diagramData.aspectRatio || ratio,
                imageFilter: cleanSlide.diagramData.imageFilter || 'clean',
              }
            : {
                aspectRatio: ratio,
                imageFilter: 'clean',
                showLabels: true,
                pins: [],
                arrows: [],
                legend: [],
              },
        };
      }
      return cleanSlide;
    }),
  );
}

function dedupeAndSortClientSlides(
  slides: Slide[],
  deckType: DeckType,
): { slides: Slide[]; removed: number } {
  const isMcqSlide = (s: Slide) =>
    s.layout === 'mcq' || s.layout === 'mcq-bilingual' || s.layout === 'mcq-bilingual-stacked';
  const seenMcqNumbers = new Set<number>();
  const seenMcqTexts = new Set<string>();
  const seenNonMcq = new Set<string>();
  const unique: Slide[] = [];
  let removed = 0;

  for (const s of slides) {
    if (isMcqSlide(s)) {
      const textKey = normalizeClientDedupeKey(s.questionText || s.questionTextHi || s.title);
      const qNum =
        typeof s.questionNumber === 'number' && s.questionNumber > 0 ? s.questionNumber : null;
      if (textKey.length >= 12 && seenMcqTexts.has(textKey)) {
        removed += 1;
        continue;
      }
      if (qNum !== null && seenMcqNumbers.has(qNum) && textKey.length > 0 && seenMcqTexts.has(textKey)) {
        removed += 1;
        continue;
      }
      if (qNum !== null) seenMcqNumbers.add(qNum);
      if (textKey.length >= 12) seenMcqTexts.add(textKey);
      unique.push(s);
    } else {
      const key = `${s.layout}:${normalizeClientDedupeKey(s.title)}`;
      if (key.length > 10 && seenNonMcq.has(key)) {
        removed += 1;
        continue;
      }
      seenNonMcq.add(key);
      unique.push(s);
    }
  }

  if (deckType === 'mcq') {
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

const STORAGE_KEYS = {
  activeDeck: 'boarddeck_active_deck_v1',
  recentDecks: 'boarddeck_recent_decks_v1',
  brandKit: 'boarddeck_brand_kit_v1',
  savedKits: 'boarddeck_saved_kits_v1',
};

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function saveJson<T>(key: string, value: T) {
  const payload = JSON.stringify(value);
  try {
    localStorage.setItem(key, payload);
  } catch {
    // Free up space from recentDecks archive so activeDeck and brandKit always persist
    try {
      if (key === STORAGE_KEYS.recentDecks && Array.isArray(value)) {
        for (const keep of [6, 3, 1]) {
          try {
            localStorage.setItem(key, JSON.stringify(value.slice(0, keep)));
            return;
          } catch {
            // Try smaller slice
          }
        }
        return;
      }
      const existingRecent = loadJson<GeneratedDeck[]>(STORAGE_KEYS.recentDecks, []);
      if (existingRecent.length > 2) {
        localStorage.setItem(
          STORAGE_KEYS.recentDecks,
          JSON.stringify(existingRecent.slice(0, 2)),
        );
        localStorage.setItem(key, payload);
        return;
      }
      if (existingRecent.length > 0) {
        localStorage.removeItem(STORAGE_KEYS.recentDecks);
        localStorage.setItem(key, payload);
      }
    } catch {
      // Final fallback when browser storage is completely disabled
    }
  }
}

const NAV_ITEMS: Array<{ id: AppView; label: string; path: string }> = WORKSPACE_NAV_VIEWS.map(
  (id) => ({
    id,
    label: ROUTES[id].label,
    path: ROUTES[id].path,
  }),
);

function upgradeLegacyDefaultBrandKit(kit: BrandKit): BrandKit {
  const isUntouchedLegacy =
    kit.id === 'default-academy' &&
    kit.instituteName === 'Horizon Science Academy' &&
    !kit.logoDataUrl;
  if (!isUntouchedLegacy) return kit;
  return {
    ...DEFAULT_BRAND_KIT,
    palette: kit.palette || DEFAULT_BRAND_KIT.palette,
    fontScale: kit.fontScale,
  };
}

function upgradeLegacyDeckBrandKit(deck: GeneratedDeck): GeneratedDeck {
  const upgradedKit = upgradeLegacyDefaultBrandKit(deck.brandKit);
  if (upgradedKit === deck.brandKit) return deck;
  return {
    ...deck,
    brandKit: upgradedKit,
    classLabel:
      deck.id === 'sample-optics-deck' && deck.classLabel === 'Class 12 · JEE & Board Batch'
        ? ''
        : deck.classLabel,
  };
}

export default function App() {
  const [view, setViewState] = useState<AppView>(() =>
    typeof window !== 'undefined' ? pathToView(window.location.pathname) : 'home',
  );

  const navigate = (nextView: AppView, replace = false) => {
    setViewState(nextView);
    if (typeof window !== 'undefined') {
      const targetPath = ROUTES[nextView].path;
      if (window.location.pathname !== targetPath) {
        if (replace) {
          window.history.replaceState({ view: nextView }, '', targetPath);
        } else {
          window.history.pushState({ view: nextView }, '', targetPath);
        }
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  const setView = (nextView: AppView) => navigate(nextView);

  useEffect(() => {
    applyDocumentMeta(view);
  }, [view]);

  useEffect(() => {
    const onPopState = () => {
      setViewState(pathToView(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);
  const [brandKit, setBrandKit] = useState<BrandKit>(() =>
    upgradeLegacyDefaultBrandKit(loadJson<BrandKit>(STORAGE_KEYS.brandKit, DEFAULT_BRAND_KIT)),
  );
  const [savedKits, setSavedKits] = useState<BrandKit[]>(() =>
    loadJson<BrandKit[]>(STORAGE_KEYS.savedKits, []),
  );
  const [activeDeck, setActiveDeck] = useState<GeneratedDeck>(() =>
    upgradeLegacyDeckBrandKit(loadJson<GeneratedDeck>(STORAGE_KEYS.activeDeck, SAMPLE_DECK)),
  );
  const [recentDecks, setRecentDecks] = useState<GeneratedDeck[]>(() =>
    loadJson<GeneratedDeck[]>(STORAGE_KEYS.recentDecks, [SAMPLE_DECK]).map(
      upgradeLegacyDeckBrandKit,
    ),
  );

  const [isGenerating, setIsGenerating] = useState(false);
  const [generationProgress, setGenerationProgress] =
    useState<GenerationProgressState | null>(null);
  const [genError, setGenError] = useState<string | null>(null);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const abortControllerRef = useRef<AbortController | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    saveJson(STORAGE_KEYS.brandKit, brandKit);
  }, [brandKit]);

  useEffect(() => {
    saveJson(STORAGE_KEYS.savedKits, savedKits);
  }, [savedKits]);

  useEffect(() => {
    saveJson(STORAGE_KEYS.activeDeck, activeDeck);
  }, [activeDeck]);

  useEffect(() => {
    saveJson(STORAGE_KEYS.recentDecks, recentDecks);
  }, [recentDecks]);

  const handleChangeBrandKit = (nextKit: BrandKit) => {
    setBrandKit(nextKit);
    setActiveDeck((prev) => ({
      ...prev,
      brandKit: nextKit,
      classLabel: nextKit.classLabel,
      updatedAt: new Date().toISOString(),
    }));
  };

  const handlePaletteSelect = (palette: ThemePalette) => {
    handleChangeBrandKit({ ...brandKit, palette });
  };

  const handleSaveKit = (kit: BrandKit) => {
    setSavedKits((prev) => [kit, ...prev].slice(0, 10));
  };

  const handleDeleteKit = (id: string) => {
    setSavedKits((prev) => prev.filter((k) => k.id !== id));
  };

  const handleUpdateDeck = (nextDeck: GeneratedDeck) => {
    setActiveDeck(nextDeck);
    setRecentDecks((prev) => {
      const exists = prev.some((d) => d.id === nextDeck.id);
      if (exists) {
        return prev.map((d) => (d.id === nextDeck.id ? nextDeck : d));
      }
      return [nextDeck, ...prev].slice(0, 12);
    });
  };

  const handleSelectDeck = (deck: GeneratedDeck) => {
    setActiveDeck(deck);
    setBrandKit(deck.brandKit);
    setActiveSlideIndex(0);
    setView('studio');
  };

  const handleOpenTribalTemplate = (paletteOverride?: ThemePalette) => {
    const templateDeck = buildTribalHeritageTemplateDeck(brandKit, paletteOverride);
    setBrandKit(templateDeck.brandKit);
    setActiveDeck(templateDeck);
    setRecentDecks((prev) => {
      const withoutDup = prev.filter((d) => d.id !== templateDeck.id);
      return [templateDeck, ...withoutDup].slice(0, 12);
    });
    setActiveSlideIndex(0);
    setView('studio');
  };

  const handleDeleteRecentDeck = (id: string) => {
    setRecentDecks((prev) => prev.filter((d) => d.id !== id));
  };

  const handleDuplicateRecentDeck = (deck: GeneratedDeck) => {
    const now = new Date().toISOString();
    const copy: GeneratedDeck = {
      ...deck,
      id: `deck-${Date.now()}-copy`,
      title: `${deck.title} (Copy)`,
      createdAt: now,
      updatedAt: now,
    };
    setRecentDecks((prev) => [copy, ...prev].slice(0, 12));
  };

  const handleImportDeck = (imported: GeneratedDeck) => {
    const now = new Date().toISOString();
    const normalizedDeck: GeneratedDeck = {
      ...imported,
      id: `deck-${Date.now()}-imp`,
      title: imported.title || 'Imported Deck',
      slides: Array.isArray(imported.slides) ? paginateOverflowSlides(imported.slides) : [],
      brandKit: imported.brandKit
        ? upgradeLegacyDefaultBrandKit(imported.brandKit)
        : brandKit,
      createdAt: imported.createdAt || now,
      updatedAt: now,
    };
    setActiveDeck(normalizedDeck);
    setBrandKit(normalizedDeck.brandKit);
    setRecentDecks((prev) => [normalizedDeck, ...prev].slice(0, 12));
    setActiveSlideIndex(0);
    setView('studio');
  };

  const stopElapsedTimer = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      stopElapsedTimer();
      abortControllerRef.current?.abort();
    };
  }, []);

  const handleCancelGenerate = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    stopElapsedTimer();
    setIsGenerating(false);
    setGenerationProgress((prev) =>
      prev
        ? {
            ...prev,
            phase: 'error',
            headline: 'Generation cancelled',
            steps: prev.steps.map((s) =>
              s.status === 'active' ? { ...s, status: 'error' } : s,
            ),
          }
        : null,
    );
  };

  const handleGenerate = async (payload: {
    images: UploadedNoteImage[];
    prompt: string;
    deckType: DeckType;
    compilerTarget: CompilerTarget;
    slideCountHint: number | 'auto';
    includeAnswers: boolean;
    includeSummary: boolean;
    bilingualMcq: boolean;
    bilingualMcqLayout: 'split' | 'stacked';
  }) => {
    abortControllerRef.current?.abort();
    stopElapsedTimer();

    const controller = new AbortController();
    abortControllerRef.current = controller;

    const startedAt = Date.now();
    const initialSteps: GenerationStep[] = [
      {
        id: 'prepare',
        label:
          payload.images.length > 0
            ? `Preparing ${payload.images.length} uploaded file${payload.images.length === 1 ? '' : 's'}`
            : 'Preparing deck prompt',
        status: 'active',
        startedAt,
      },
      {
        id: 'analyze',
        label:
          payload.images.length > 0
            ? 'Reading notes, formulas, and MCQs'
            : 'Analyzing prompt structure',
        status: 'pending',
      },
      {
        id: 'thinking',
        label: 'Thinking through slide layout',
        status: 'pending',
      },
      {
        id: 'generating',
        label:
          payload.slideCountHint === 'auto'
            ? 'Drafting all slides automatically'
            : `Drafting ~${payload.slideCountHint} slides`,
        status: 'pending',
      },
      {
        id: 'finalize',
        label: 'Finalizing deck and math formatting',
        status: 'pending',
      },
    ];

    setIsGenerating(true);
    setGenError(null);
    setGenerationProgress({
      phase: 'prepare',
      percent: 6,
      headline: 'Preparing uploaded notes and settings',
      elapsedMs: 0,
      thinkingMs: 0,
      thoughtText: '',
      slidesDetected: 0,
      targetSlides: payload.slideCountHint,
      steps: initialSteps,
      outputItems: [],
    });

    timerRef.current = window.setInterval(() => {
      setGenerationProgress((prev) => {
        if (!prev) return prev;
        const nextElapsed = Date.now() - startedAt;
        const activeThinkStep = prev.steps.find(
          (s) => s.id === 'thinking' && s.status === 'active',
        );
        return {
          ...prev,
          elapsedMs: nextElapsed,
          thinkingMs:
            activeThinkStep && activeThinkStep.startedAt
              ? Date.now() - activeThinkStep.startedAt
              : prev.thinkingMs,
        };
      });
    }, 250);

    try {
      let data: {
        deckTitle: string;
        deckSubtitle: string;
        subject: string;
        extractedSummary?: string;
        slides: GeneratedDeck['slides'];
      };

      if (payload.images.length > 1) {
        // Multi-page uploads: send one HTTP request per page so large batches never hit payload or duration limits
        const totalPages = payload.images.length;
        const allSlides: Slide[] = [];
        const allTitles: string[] = [];
        let deckTitle = '';
        let deckSubtitle = '';
        let detectedSubject = brandKit.subject;
        let thoughtText = '';
        const thinkingStartAt = Date.now();

        setGenerationProgress((prev) => {
          if (!prev) return prev;
          const now = Date.now();
          return {
            ...prev,
            phase: 'analyze',
            percent: 12,
            headline: `Prepared ${totalPages} pages for extraction`,
            steps: prev.steps.map((s) => {
              if (s.id === 'prepare') {
                return {
                  ...s,
                  label: `Prepared ${totalPages} pages`,
                  status: 'done',
                  durationMs: s.startedAt ? now - s.startedAt : undefined,
                };
              }
              if (s.id === 'analyze') {
                return {
                  ...s,
                  label: `Extracting all items across ${totalPages} pages`,
                  status: 'done',
                  startedAt: now,
                  durationMs: 0,
                };
              }
              if (s.id === 'thinking') {
                return {
                  ...s,
                  label: 'Thinking skipped (fast mode)',
                  status: 'done',
                };
              }
              if (s.id === 'generating') {
                return {
                  ...s,
                  label: `Extracting page 1 of ${totalPages}`,
                  status: 'active',
                  startedAt: now,
                };
              }
              return s;
            }),
          };
        });

        const CONCURRENCY = Math.min(2, totalPages);
        const pageSlidesBuckets: Slide[][] = Array.from({ length: totalPages }, () => []);
        const pageErrors: Array<{ pageIndex: number; error: unknown }> = [];
        let completedPages = 0;
        let totalSlidesFound = 0;
        let nextPageCursor = 0;
        let fatalError: unknown = null;

        const processPage = async (pageIdx: number) => {
          if (controller.signal.aborted || fatalError) return;
          const img = payload.images[pageIdx];

          try {
            const pageRes = await fetch('/api/extract-page', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              signal: controller.signal,
              body: JSON.stringify({
                image: { dataUrl: img.dataUrl, name: img.name },
                prompt: payload.prompt,
                deckType: payload.deckType,
                includeAnswers: payload.includeAnswers,
                bilingualMcq: payload.bilingualMcq,
                bilingualMcqLayout: payload.bilingualMcqLayout,
                instituteName: brandKit.instituteName,
                classLabel: brandKit.classLabel,
                subject: brandKit.subject,
                pageIndex: pageIdx,
                totalPages,
              }),
            });

            if (!pageRes.ok) {
              let detail = '';
              try {
                const parsedErr = (await pageRes.json()) as { error?: string; message?: string };
                detail = parsedErr.error || parsedErr.message || '';
              } catch {
                detail = '';
              }
              if (pageRes.status === 401 || pageRes.status === 403) {
                fatalError = new Error(
                  detail || 'API key rejected by server. Please verify GEMINI_API_KEY.',
                );
                return;
              }
              pageErrors.push({
                pageIndex: pageIdx,
                error: new Error(detail || `Could not read page ${pageIdx + 1} (HTTP ${pageRes.status}).`),
              });
              const skipLine = `Page ${pageIdx + 1}/${totalPages} (${img.name}): skipped — keeping other extracted slides.\n`;
              thoughtText = (thoughtText + skipLine).slice(-1600);
            } else {
              const pageData = (await pageRes.json()) as {
                deckTitle?: string;
                deckSubtitle?: string;
                subject?: string;
                slides?: Slide[];
              };
              if (!deckTitle && pageData.deckTitle) deckTitle = pageData.deckTitle;
              if (!deckSubtitle && pageData.deckSubtitle) deckSubtitle = pageData.deckSubtitle;
              if (!detectedSubject && pageData.subject) detectedSubject = pageData.subject;

              const rawPageSlides = Array.isArray(pageData.slides) ? pageData.slides : [];
              const pageSlides = await hydrateLabeledDiagramImages(rawPageSlides, [img]);
              pageSlidesBuckets[pageIdx] = pageSlides;
              totalSlidesFound += pageSlides.length;

              for (const ps of pageSlides) {
                const isMcq =
                  ps.layout === 'mcq' ||
                  ps.layout === 'mcq-bilingual' ||
                  ps.layout === 'mcq-bilingual-stacked';
                allTitles.push(
                  isMcq && ps.questionNumber ? `Q${ps.questionNumber}. ${ps.title}` : ps.title,
                );
              }

              const okLine = `Page ${pageIdx + 1}/${totalPages} (${img.name}): extracted ${pageSlides.length} slide${pageSlides.length === 1 ? '' : 's'} (total: ${totalSlidesFound}).\n`;
              thoughtText = (thoughtText + okLine).slice(-1600);
            }
          } catch (pageErr) {
            if (controller.signal.aborted) return;
            const msg = pageErr instanceof Error ? pageErr.message : 'network error';
            if (/GEMINI_API_KEY|API key/i.test(msg)) {
              fatalError = pageErr;
              return;
            }
            pageErrors.push({ pageIndex: pageIdx, error: pageErr });
            const errLine = `Page ${pageIdx + 1}/${totalPages} (${img.name}): skipped (${msg}) — continuing.\n`;
            thoughtText = (thoughtText + errLine).slice(-1600);
          } finally {
            completedPages += 1;
            if (!controller.signal.aborted && !fatalError) {
              const donePct = 14 + Math.round((completedPages / totalPages) * 78);
              setGenerationProgress((prev) =>
                prev
                  ? {
                      ...prev,
                      phase: 'generating',
                      percent: Math.min(93, Math.max(prev.percent, donePct)),
                      slidesDetected: totalSlidesFound,
                      outputItems: allTitles.slice(-18),
                      thoughtText,
                      thinkingMs: Date.now() - thinkingStartAt,
                      headline: `Extracted ${totalSlidesFound} slides (${completedPages}/${totalPages} pages)`,
                      steps: prev.steps.map((s) =>
                        s.id === 'generating'
                          ? {
                              ...s,
                              status: 'active',
                              label: `Processed ${completedPages} of ${totalPages} pages (${totalSlidesFound} slides found)`,
                            }
                          : s,
                      ),
                    }
                  : prev,
              );
            }
          }
        };

        await Promise.all(
          Array.from({ length: CONCURRENCY }, async () => {
            while (!controller.signal.aborted && !fatalError) {
              const current = nextPageCursor;
              nextPageCursor += 1;
              if (current >= totalPages) break;
              await processPage(current);
            }
          }),
        );

        if (controller.signal.aborted) return;
        if (fatalError) throw fatalError;

        for (const bucket of pageSlidesBuckets) {
          if (bucket.length > 0) allSlides.push(...bucket);
        }
        if (allSlides.length === 0 && pageErrors.length > 0) {
          const firstErr = pageErrors[0].error;
          throw firstErr instanceof Error
            ? firstErr
            : new Error('No slides could be extracted from the uploaded pages.');
        }

        if (controller.signal.aborted) return;

        setGenerationProgress((prev) => {
          if (!prev) return prev;
          const now = Date.now();
          return {
            ...prev,
            phase: 'finalize',
            percent: 96,
            headline: 'Removing duplicates and assembling final deck',
            steps: prev.steps.map((s) => {
              if (s.id === 'generating') {
                return {
                  ...s,
                  status: 'done',
                  durationMs: s.startedAt ? now - s.startedAt : undefined,
                };
              }
              if (s.id === 'finalize') {
                return { ...s, status: 'active', label: 'Finalizing slides', startedAt: now };
              }
              return s;
            }),
          };
        });

        const { slides: dedupedRaw, removed } = dedupeAndSortClientSlides(
          allSlides,
          payload.deckType,
        );
        const dedupedSlides = paginateOverflowSlides(dedupedRaw);
        if (dedupedSlides.length === 0) {
          throw new Error(
            'No readable questions or notes could be extracted. Please try clearer files.',
          );
        }

        const finalTitle = deckTitle || `${detectedSubject || 'Lecture'} Practice Deck`;
        const finalSubtitle =
          deckSubtitle || [brandKit.classLabel, brandKit.instituteName].filter(Boolean).join(' · ');
        const finalSlides: Slide[] = [
          {
            id: `slide-${Date.now()}-title`,
            layout: 'title',
            kicker: `${detectedSubject || 'Course'} · ${dedupedSlides.length} Slides`,
            title: finalTitle,
            subtitle: finalSubtitle,
            speakerNotes: `Auto-extracted from ${totalPages} source page(s).${
              removed > 0 ? ` Removed ${removed} overlapping duplicate item(s).` : ''
            }`,
          },
          ...dedupedSlides.map((s, idx) => ({ ...s, id: s.id || `slide-${Date.now()}-${idx + 1}` })),
        ];

        if (payload.includeSummary) {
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
                  `Extracted ${dedupedSlides.length} structured slides from ${totalPages} source page(s).`,
                  'Review key concepts and formulas before presenting on the digital board.',
                ];

          finalSlides.push({
            id: `slide-${Date.now()}-summary`,
            layout: 'summary',
            kicker: 'Session Recap',
            title: mcqList.length > 0 ? 'Answer Key & Summary' : 'Key Takeaways',
            subtitle: `${finalTitle} · ${mcqList.length > 0 ? `${mcqList.length} MCQs` : `${dedupedSlides.length} slides`}`,
            bullets: summaryBullets.slice(0, 6),
          });
        }

        const fixedTarget =
          payload.slideCountHint !== 'auto' && payload.slideCountHint > 0
            ? payload.slideCountHint
            : null;
        const outputSlides =
          fixedTarget && finalSlides.length > fixedTarget
            ? finalSlides.slice(0, fixedTarget)
            : finalSlides;

        data = {
          deckTitle: finalTitle,
          deckSubtitle: finalSubtitle,
          subject: detectedSubject || brandKit.subject || 'General Studies',
          extractedSummary: `Extracted ${dedupedSlides.length} unique slides across ${totalPages} page(s)${
            removed > 0 ? ` (${removed} duplicates merged)` : ''
          }.`,
          slides: outputSlides,
        };
      } else {
        const response = await fetch('/api/generate-deck-stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            images: payload.images.map((img) => ({ dataUrl: img.dataUrl, name: img.name })),
            prompt: payload.prompt,
            deckType: payload.deckType,
            compilerTarget: payload.compilerTarget,
            slideCountHint: payload.slideCountHint,
            includeAnswers: payload.includeAnswers,
            includeSummary: payload.includeSummary,
            bilingualMcq: payload.bilingualMcq,
            bilingualMcqLayout: payload.bilingualMcqLayout,
            instituteName: brandKit.instituteName,
            classLabel: brandKit.classLabel,
            subject: brandKit.subject,
          }),
        });

        if (!response.ok || !response.body) {
          let detail = '';
          try {
            const text = await response.text();
            if (text) {
              try {
                const parsed = JSON.parse(text) as { error?: string; message?: string };
                detail = parsed.error || parsed.message || '';
              } catch {
                detail = '';
              }
            }
          } catch {
            detail = '';
          }
          if (detail) {
            throw new Error(detail);
          }
          if (response.status === 404) {
            throw new Error(
              'Slide generation API endpoint was not found (HTTP 404). Redeploy the project with the latest api/index.ts and vercel.json files.',
            );
          }
          if (response.status === 413) {
            throw new Error(
              'Uploaded file exceeds the serverless request size limit (HTTP 413). Please try a smaller or compressed file.',
            );
          }
          throw new Error(
            `Could not start slide generation stream (HTTP ${response.status}). Please verify GEMINI_API_KEY and redeploy.`,
          );
        }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let sseBuffer = '';
      let completedDeckData: Record<string, unknown> | null = null;
      let streamError: string | null = null;

      const updateStepState = (
        steps: GenerationStep[],
        stepId?: string,
        stepStatus?: string,
        stepLabel?: string,
        nextStepId?: string,
        nextStepLabel?: string,
      ): GenerationStep[] => {
        const now = Date.now();
        return steps.map((s) => {
          if (stepId && s.id === stepId) {
            const nextStatus =
              stepStatus === 'done' || stepStatus === 'active' || stepStatus === 'error'
                ? stepStatus
                : s.status;
            return {
              ...s,
              label: stepLabel || s.label,
              status: nextStatus,
              durationMs:
                nextStatus === 'done' && s.startedAt ? now - s.startedAt : s.durationMs,
              startedAt: nextStatus === 'active' && !s.startedAt ? now : s.startedAt,
            };
          }
          if (nextStepId && s.id === nextStepId) {
            return {
              ...s,
              label: nextStepLabel || s.label,
              status: 'active',
              startedAt: s.startedAt ?? now,
            };
          }
          // If jumping straight over a step (e.g. model skipped thought step), mark it done cleanly
          if (nextStepId === 'generating' && s.id === 'thinking' && s.status === 'pending') {
            return { ...s, label: 'Thinking skipped (fast mode)', status: 'done' };
          }
          return s;
        });
      };

      const processBlock = (block: string) => {
        const lines = block.split(/\r?\n/);
        let eventName = 'message';
        let dataRaw = '';
        for (const line of lines) {
          if (line.startsWith('event:')) {
            eventName = line.slice(6).trim();
          } else if (line.startsWith('data:')) {
            dataRaw += line.slice(5).trim();
          }
        }
        if (!dataRaw) return;

        let parsed: Record<string, unknown>;
        try {
          parsed = JSON.parse(dataRaw) as Record<string, unknown>;
        } catch {
          return;
        }

        if (eventName === 'status') {
          setGenerationProgress((prev) => {
            if (!prev) return prev;
            const phase =
              typeof parsed.phase === 'string'
                ? (parsed.phase as GenerationProgressState['phase'])
                : prev.phase;
            const percent =
              typeof parsed.percent === 'number'
                ? Math.max(prev.percent, parsed.percent)
                : prev.percent;
            return {
              ...prev,
              phase,
              percent,
              headline:
                typeof parsed.headline === 'string' ? parsed.headline : prev.headline,
              thinkingMs:
                typeof parsed.thinkingMs === 'number' && parsed.thinkingMs > 0
                  ? parsed.thinkingMs
                  : prev.thinkingMs,
              steps: updateStepState(
                prev.steps,
                typeof parsed.stepId === 'string' ? parsed.stepId : undefined,
                typeof parsed.stepStatus === 'string' ? parsed.stepStatus : undefined,
                typeof parsed.stepLabel === 'string' ? parsed.stepLabel : undefined,
                typeof parsed.nextStepId === 'string' ? parsed.nextStepId : undefined,
                typeof parsed.nextStepLabel === 'string' ? parsed.nextStepLabel : undefined,
              ),
            };
          });
        } else if (eventName === 'thought') {
          const delta = typeof parsed.delta === 'string' ? parsed.delta : '';
          const thinkingMs =
            typeof parsed.thinkingMs === 'number' ? parsed.thinkingMs : undefined;
          setGenerationProgress((prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              thoughtText: (prev.thoughtText + delta).slice(-1600),
              thinkingMs: thinkingMs ?? prev.thinkingMs,
            };
          });
        } else if (eventName === 'progress') {
          setGenerationProgress((prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              phase: 'generating',
              percent:
                typeof parsed.percent === 'number'
                  ? Math.max(prev.percent, parsed.percent)
                  : prev.percent,
              slidesDetected:
                typeof parsed.slidesDetected === 'number'
                  ? parsed.slidesDetected
                  : prev.slidesDetected,
              headline:
                typeof parsed.headline === 'string' ? parsed.headline : prev.headline,
              outputItems: Array.isArray(parsed.outputItems)
                ? parsed.outputItems.map(String)
                : prev.outputItems,
            };
          });
        } else if (eventName === 'error') {
          streamError =
            typeof parsed.message === 'string'
              ? parsed.message
              : 'Could not generate slides. Please try again.';
        } else if (eventName === 'complete') {
          completedDeckData = parsed;
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        sseBuffer += decoder.decode(value, { stream: true });
        const parts = sseBuffer.split(/\r?\n\r?\n/);
        sseBuffer = parts.pop() ?? '';
        for (const part of parts) {
          if (part.trim()) processBlock(part);
        }
      }
      if (sseBuffer.trim()) processBlock(sseBuffer);

        if (streamError) {
          throw new Error(streamError);
        }
        if (!completedDeckData) {
          throw new Error('The stream ended before the deck was completed. Please try again.');
        }

        data = completedDeckData as {
          deckTitle: string;
          deckSubtitle: string;
          subject: string;
          extractedSummary?: string;
          slides: GeneratedDeck['slides'];
        };
      }

      const hydratedStreamSlides = await hydrateLabeledDiagramImages(
        data.slides,
        payload.images,
      );
      const now = new Date().toISOString();
      const newDeck: GeneratedDeck = {
        id: `deck-${Date.now()}`,
        title: data.deckTitle,
        subtitle: data.deckSubtitle,
        subject: data.subject,
        classLabel: brandKit.classLabel,
        deckType: payload.deckType,
        compilerTarget: payload.compilerTarget,
        slides: paginateOverflowSlides(hydratedStreamSlides),
        brandKit: {
          ...brandKit,
          subject: data.subject || brandKit.subject,
        },
        sourcePrompt: payload.prompt,
        extractedSummary: data.extractedSummary,
        createdAt: now,
        updatedAt: now,
      };

      stopElapsedTimer();
      setGenerationProgress((prev) =>
        prev
          ? {
              ...prev,
              phase: 'done',
              percent: 100,
              headline: `Created ${data.slides.length} slides`,
              elapsedMs: Date.now() - startedAt,
              slidesDetected: data.slides.length,
              steps: prev.steps.map((s) => ({
                ...s,
                status: 'done',
                durationMs:
                  s.durationMs ?? (s.startedAt ? Date.now() - s.startedAt : undefined),
              })),
            }
          : null,
      );

      setActiveDeck(newDeck);
      setRecentDecks((prev) => [newDeck, ...prev].slice(0, 12));
      setTimeout(() => {
        setView('studio');
      }, 450);
    } catch (err) {
      if (controller.signal.aborted) return;
      stopElapsedTimer();
      const msg =
        err instanceof Error
          ? err.message
          : 'Something went wrong while building your deck.';
      setGenError(msg);
      setGenerationProgress((prev) =>
        prev
          ? {
              ...prev,
              phase: 'error',
              headline: 'Generation failed',
              steps: prev.steps.map((s) =>
                s.status === 'active' ? { ...s, status: 'error' } : s,
              ),
            }
          : null,
      );
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      stopElapsedTimer();
      setIsGenerating(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7F9] text-[#111827]">
      {/* Responsive 3-Zone Top Bar (2 rows on mobile, single 61px row on md+) */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-[#E2E6EE]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-[56px] md:h-[62px] flex items-center justify-between gap-3 md:gap-6">
          {/* Zone 1: Clean single-element monogram + wordmark linking to Home */}
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              setView('home');
            }}
            className="inline-flex items-center gap-2.5 font-display text-[17px] sm:text-[18px] font-semibold tracking-[-0.02em] text-[#0F172A] hover:text-[#1E40AF] transition-colors whitespace-nowrap shrink-0"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="w-6 h-6 shrink-0"
              fill="none"
            >
              <rect width="24" height="24" rx="6" fill="#0F172A" />
              <rect x="4.5" y="6" width="15" height="10.5" rx="1.5" stroke="#FFFFFF" strokeWidth="1.5" />
              <rect x="7" y="9" width="6.5" height="1.5" rx="0.75" fill="#60A5FA" />
              <rect x="7" y="12" width="10" height="1.4" rx="0.7" fill="#FFFFFF" fillOpacity="0.78" />
              <path d="M9.5 18.5h5" stroke="#94A3B8" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
            <span>{SITE_BRAND.appName}</span>
          </a>

          {/* Zone 2 (Desktop / Tablet landscape): inline page links */}
          <nav aria-label="Main pages" className="hidden md:flex items-center gap-6">
            {NAV_ITEMS.map((item) => {
              const active = view === item.id;
              return (
                <a
                  key={item.id}
                  href={item.path}
                  onClick={(e) => {
                    e.preventDefault();
                    setView(item.id);
                  }}
                  aria-current={active ? 'page' : undefined}
                  className={`relative py-4 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active ? 'text-[#111827]' : 'text-[#64748B] hover:text-[#111827]'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#1E40AF]" />
                  )}
                </a>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setIsExportOpen(true)}
              className="px-3.5 sm:px-4 py-2 text-xs font-semibold text-white bg-[#1E40AF] rounded-lg hover:bg-[#1E3A8A] transition-colors whitespace-nowrap shrink-0"
            >
              Export Deck
            </button>
          </div>
        </div>

        {/* Mobile / Portrait-Phone 4-tab bar */}
        <nav
          aria-label="Mobile pages"
          className="md:hidden grid grid-cols-4 border-t border-[#ECEFF4] bg-white"
        >
          {NAV_ITEMS.map((item) => {
            const active = view === item.id;
            return (
              <a
                key={item.id}
                href={item.path}
                onClick={(e) => {
                  e.preventDefault();
                  setView(item.id);
                }}
                aria-current={active ? 'page' : undefined}
                className={`relative py-2.5 text-center text-[11px] sm:text-xs font-medium transition-colors truncate px-1 ${
                  active ? 'text-[#1E40AF] font-semibold' : 'text-[#64748B]'
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute inset-x-2 bottom-0 h-[2px] rounded-full bg-[#1E40AF]" />
                )}
              </a>
            );
          })}
        </nav>
      </header>

      {/* Main Content */}
      <div className="flex-1">
        {view === 'home' && (
          <HomeView
            brandKit={brandKit}
            recentDecks={recentDecks}
            onNavigate={setView}
            onSelectDeck={handleSelectDeck}
            onOpenTemplate={handleOpenTribalTemplate}
          />
        )}

        {view === 'builder' && (
          <BuilderView
            brandKit={brandKit}
            recentDecks={recentDecks}
            onSelectDeck={handleSelectDeck}
            onDeleteRecentDeck={handleDeleteRecentDeck}
            onDuplicateRecentDeck={handleDuplicateRecentDeck}
            onImportDeck={handleImportDeck}
            onPaletteSelect={handlePaletteSelect}
            onGenerate={handleGenerate}
            isGenerating={isGenerating}
            generationProgress={generationProgress}
            onCancelGenerate={handleCancelGenerate}
            errorMessage={genError}
            onClearError={() => setGenError(null)}
            onOpenBrandKit={() => setView('brand')}
            onOpenTemplate={handleOpenTribalTemplate}
          />
        )}

        {view === 'studio' && (
          <SlideStudioView
            deck={activeDeck}
            onUpdateDeck={handleUpdateDeck}
            onOpenExport={() => setIsExportOpen(true)}
            onActiveSlideChange={setActiveSlideIndex}
            onPaletteSelect={handlePaletteSelect}
          />
        )}

        {view === 'brand' && (
          <BrandKitView
            brandKit={brandKit}
            savedKits={savedKits}
            onChangeBrandKit={handleChangeBrandKit}
            onSaveKit={handleSaveKit}
            onDeleteKit={handleDeleteKit}
            onOpenTemplate={handleOpenTribalTemplate}
          />
        )}

        {view === 'code' && <CodeExportView deck={activeDeck} />}

        {(view === 'about' ||
          view === 'privacy' ||
          view === 'terms' ||
          view === 'disclaimer' ||
          view === 'contact') && (
          <LegalPages view={view} onNavigate={setView} />
        )}
      </div>

      {view !== 'studio' && <SiteFooter activeView={view} onNavigate={setView} />}

      <ExportModal
        deck={activeDeck}
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        activeSlideIndex={activeSlideIndex}
        onUpdateDeck={handleUpdateDeck}
      />
    </div>
  );
}
