import { useEffect, useRef, useState } from 'react';
import BrandKitView from './components/BrandKitView';
import BuilderView from './components/BuilderView';
import CodeExportView from './components/CodeExportView';
import ExportModal from './components/ExportModal';
import SlideStudioView from './components/SlideStudioView';
import { DEFAULT_BRAND_KIT, SAMPLE_DECK } from './data/presets';
import { buildTribalHeritageTemplateDeck } from './data/templateLibrary';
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

const NAV_ITEMS: Array<{ id: AppView; label: string }> = [
  { id: 'builder', label: 'Builder' },
  { id: 'studio', label: 'Slide Studio' },
  { id: 'brand', label: 'Brand Kit' },
  { id: 'code', label: 'Code Export' },
];

export default function App() {
  const [view, setView] = useState<AppView>('builder');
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
        throw new Error('Could not start slide generation stream.');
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
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 h-[61px] bg-white border-b border-[#E2E5EB] px-6 flex items-center justify-between gap-8">
        {/* Zone 1: Single text wordmark */}
        <button
          type="button"
          onClick={() => setView('builder')}
          className="font-display text-lg font-bold tracking-tight text-[#111827] whitespace-nowrap shrink-0 cursor-pointer"
        >
          BoardDeck
        </button>

        {/* Zone 2: 4 clean single-line nav links */}
        <nav className="flex items-center gap-6 overflow-x-auto">
          {NAV_ITEMS.map((item) => {
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id)}
                className={`relative py-4 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active ? 'text-[#111827]' : 'text-[#64748B] hover:text-[#111827]'
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#1E40AF]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={() => setIsExportOpen(true)}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#1E40AF] rounded-lg hover:bg-[#1E3A8A] transition-colors whitespace-nowrap shrink-0"
          >
            Export Deck
          </button>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1">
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
      </div>

      <ExportModal
        deck={activeDeck}
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        activeSlideIndex={activeSlideIndex}
      />
    </div>
  );
}
