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
import {
  AppView,
  BrandKit,
  CompilerTarget,
  DeckType,
  GeneratedDeck,
  GenerationProgressState,
  GenerationStep,
  ThemePalette,
  UploadedNoteImage,
} from './types/deck';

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
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota issues when large logos are stored
  }
}

const NAV_ITEMS: Array<{ id: AppView; label: string; path: string }> = WORKSPACE_NAV_VIEWS.map(
  (id) => ({
    id,
    label: ROUTES[id].label,
    path: ROUTES[id].path,
  }),
);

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
    loadJson<BrandKit>(STORAGE_KEYS.brandKit, DEFAULT_BRAND_KIT),
  );
  const [savedKits, setSavedKits] = useState<BrandKit[]>(() =>
    loadJson<BrandKit[]>(STORAGE_KEYS.savedKits, []),
  );
  const [activeDeck, setActiveDeck] = useState<GeneratedDeck>(() =>
    loadJson<GeneratedDeck>(STORAGE_KEYS.activeDeck, SAMPLE_DECK),
  );
  const [recentDecks, setRecentDecks] = useState<GeneratedDeck[]>(() =>
    loadJson<GeneratedDeck[]>(STORAGE_KEYS.recentDecks, [SAMPLE_DECK]),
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

  const handleOpenTribalTemplate = () => {
    const templateDeck = buildTribalHeritageTemplateDeck(brandKit);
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
            'Uploaded files exceed the serverless request size limit (HTTP 413). Upload fewer or smaller pages per batch.',
          );
        }
        if (response.status === 504) {
          throw new Error(
            'The server timed out while starting slide generation (HTTP 504). Try fewer pages at a time.',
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
        const elapsedSec = Math.round((Date.now() - startedAt) / 1000);
        throw new Error(
          elapsedSec >= 55
            ? 'The server reached its 60s timeout while finalizing your deck. Please try again — retry requests normally finish in under 25 seconds.'
            : 'The stream ended before the deck was completed. Please try again.',
        );
      }

      const data = completedDeckData as {
        deckTitle: string;
        deckSubtitle: string;
        subject: string;
        extractedSummary?: string;
        slides: GeneratedDeck['slides'];
      };

      const now = new Date().toISOString();
      const newDeck: GeneratedDeck = {
        id: `deck-${Date.now()}`,
        title: data.deckTitle,
        subtitle: data.deckSubtitle,
        subject: data.subject,
        classLabel: brandKit.classLabel,
        deckType: payload.deckType,
        compilerTarget: payload.compilerTarget,
        slides: data.slides,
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
      />
    </div>
  );
}
