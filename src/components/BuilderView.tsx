import { ArrowRight, Check, Copy, FileText, FolderUp, Loader2, Plus, Trash2, Upload } from 'lucide-react';
import { ChangeEvent, DragEvent, useRef, useState } from 'react';
import { DECK_TYPE_OPTIONS, PRESET_THEMES } from '../data/presets';
import {
  BilingualMcqLayout,
  BrandKit,
  CompilerTarget,
  DeckType,
  GeneratedDeck,
  GenerationProgressState,
  ThemePalette,
  UploadedNoteImage,
} from '../types/deck';
import { convertPdfToImages } from '../utils/pdfToImages';
import { importPptxFile } from '../utils/pptxTools';
import GenerationProgressPanel from './GenerationProgressPanel';

interface BuilderViewProps {
  brandKit: BrandKit;
  recentDecks: GeneratedDeck[];
  onSelectDeck: (deck: GeneratedDeck) => void;
  onDeleteRecentDeck: (id: string) => void;
  onDuplicateRecentDeck?: (deck: GeneratedDeck) => void;
  onImportDeck?: (deck: GeneratedDeck) => void;
  onPaletteSelect: (palette: ThemePalette) => void;
  onGenerate: (payload: {
    images: UploadedNoteImage[];
    prompt: string;
    deckType: DeckType;
    compilerTarget: CompilerTarget;
    slideCountHint: number | 'auto';
    includeAnswers: boolean;
    includeSummary: boolean;
    bilingualMcq: boolean;
    bilingualMcqLayout: BilingualMcqLayout;
  }) => Promise<void>;
  isGenerating: boolean;
  generationProgress: GenerationProgressState | null;
  onCancelGenerate: () => void;
  errorMessage: string | null;
  onClearError: () => void;
  onOpenBrandKit: () => void;
  onOpenTemplate?: (palette?: ThemePalette) => void;
}

const ACCEPTED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const PDF_MIME = 'application/pdf';
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const MAX_FILES = 20;
const MAX_FILE_BYTES = 15 * 1024 * 1024;

function resolveFileKind(file: File): Pick<UploadedNoteImage, 'kind' | 'mimeType'> | null {
  const lower = file.name.toLowerCase();
  if (ACCEPTED_IMAGE_TYPES.has(file.type)) {
    return {
      kind: 'image',
      mimeType: file.type as 'image/jpeg' | 'image/png' | 'image/webp',
    };
  }
  if (file.type === PDF_MIME || lower.endsWith('.pdf')) {
    return { kind: 'pdf', mimeType: PDF_MIME };
  }
  if (file.type === DOCX_MIME || lower.endsWith('.docx')) {
    return { kind: 'docx', mimeType: DOCX_MIME };
  }
  return null;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

async function optimizeImageForUpload(file: File): Promise<{
  dataUrl: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  sizeBytes: number;
}> {
  const rawUrl = await readFileAsDataUrl(file);
  // Keep already-compact images untouched
  if (file.size <= 450 * 1024) {
    return {
      dataUrl: rawUrl,
      mimeType: file.type as 'image/jpeg' | 'image/png' | 'image/webp',
      sizeBytes: file.size,
    };
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      // Keep up to 2000px so small Hindi/math text on dense exam pages stays sharp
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
          mimeType: file.type as 'image/jpeg' | 'image/png' | 'image/webp',
          sizeBytes: file.size,
        });
        return;
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.drawImage(img, 0, 0, targetW, targetH);
      const jpegUrl = canvas.toDataURL('image/jpeg', 0.88);
      const approxBytes = Math.round(((jpegUrl.length - 23) * 3) / 4);
      resolve({
        dataUrl: jpegUrl,
        mimeType: 'image/jpeg',
        sizeBytes: approxBytes,
      });
    };
    img.onerror = () =>
      resolve({
        dataUrl: rawUrl,
        mimeType: file.type as 'image/jpeg' | 'image/png' | 'image/webp',
        sizeBytes: file.size,
      });
    img.src = rawUrl;
  });
}

export default function BuilderView({
  brandKit,
  recentDecks,
  onSelectDeck,
  onDeleteRecentDeck,
  onDuplicateRecentDeck,
  onImportDeck,
  onPaletteSelect,
  onGenerate,
  isGenerating,
  generationProgress,
  onCancelGenerate,
  errorMessage,
  onClearError,
  onOpenBrandKit,
  onOpenTemplate,
}: BuilderViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const importDeckRef = useRef<HTMLInputElement>(null);
  const [images, setImages] = useState<UploadedNoteImage[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isConvertingPdf, setIsConvertingPdf] = useState(false);
  const [uploadWarning, setUploadWarning] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const [deckType, setDeckType] = useState<DeckType>('hybrid');
  const [compilerTarget, setCompilerTarget] = useState<CompilerTarget>('pptx');
  const [prompt, setPrompt] = useState('');
  const [slideCountHint, setSlideCountHint] = useState<number | 'auto'>('auto');
  const [includeAnswers, setIncludeAnswers] = useState(true);
  const [includeSummary, setIncludeSummary] = useState(true);
  const [bilingualMcq, setBilingualMcq] = useState(false);
  const [bilingualMcqLayout, setBilingualMcqLayout] = useState<BilingualMcqLayout>('split');

  const handleImportDeckFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onImportDeck) return;
    setImportError(null);
    const lower = file.name.toLowerCase();
    if (lower.endsWith('.pptx')) {
      try {
        const result = await importPptxFile(file, brandKit);
        if (!result.deck.slides || result.deck.slides.length === 0) {
          setImportError('No slides could be extracted from this .pptx file.');
          return;
        }
        onImportDeck(result.deck);
      } catch (err) {
        setImportError(
          err instanceof Error
            ? err.message
            : 'Could not read .pptx file. Please check it is a valid PowerPoint file.',
        );
      }
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as GeneratedDeck;
        if (!parsed || !Array.isArray(parsed.slides) || parsed.slides.length === 0) {
          setImportError('Invalid project file: no slides found.');
          return;
        }
        onImportDeck(parsed);
      } catch {
        setImportError('Could not read file. Upload a valid .pptx or .boarddeck.json project.');
      }
    };
    reader.readAsText(file);
  };

  const ingestFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setUploadWarning(null);
    onClearError();

    const remaining = MAX_FILES - images.length;
    if (remaining <= 0) {
      setUploadWarning(`You can upload up to ${MAX_FILES} files per deck.`);
      return;
    }

    const incoming = Array.from(fileList).slice(0, remaining);
    const next: UploadedNoteImage[] = [];
    for (const file of incoming) {
      const resolved = resolveFileKind(file);
      if (!resolved) {
        setUploadWarning('Supported files: PNG, JPEG, WEBP, PDF, and DOCX.');
        continue;
      }
      if (file.size > MAX_FILE_BYTES) {
        setUploadWarning(`"${file.name}" exceeds the 15 MB file limit.`);
        continue;
      }
      try {
        if (resolved.kind === 'image') {
          const optimized = await optimizeImageForUpload(file);
          next.push({
            id: `file-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            name: file.name,
            kind: 'image',
            mimeType: optimized.mimeType,
            dataUrl: optimized.dataUrl,
            sizeBytes: optimized.sizeBytes,
          });
        } else if (resolved.kind === 'pdf') {
          setIsConvertingPdf(true);
          try {
            const roomLeft = Math.max(1, MAX_FILES - images.length - next.length);
            const { pages, totalPdfPages, truncated } = await convertPdfToImages(
              file,
              Math.min(20, roomLeft),
            );
            pages.forEach((pg) => {
              next.push({
                id: `pdf-${Date.now()}-${pg.pageNumber}-${Math.random().toString(36).slice(2, 6)}`,
                name: `${file.name} (p.${pg.pageNumber}/${totalPdfPages})`,
                kind: 'image',
                mimeType: pg.mimeType,
                dataUrl: pg.dataUrl,
                sizeBytes: pg.sizeBytes,
                fromPdf: file.name,
                pageNumber: pg.pageNumber,
              });
            });
            if (truncated) {
              setUploadWarning(
                `Converted first ${pages.length} of ${totalPdfPages} pages from "${file.name}" into images.`,
              );
            }
          } catch {
            // Fallback: keep raw PDF so Gemini path can still process it
            const dataUrl = await readFileAsDataUrl(file);
            next.push({
              id: `file-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              name: file.name,
              kind: 'pdf',
              mimeType: resolved.mimeType,
              dataUrl,
              sizeBytes: file.size,
            });
            setUploadWarning(
              `Could not render "${file.name}" as page images in-browser; attached raw PDF instead.`,
            );
          } finally {
            setIsConvertingPdf(false);
          }
        } else {
          const dataUrl = await readFileAsDataUrl(file);
          next.push({
            id: `file-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            name: file.name,
            kind: resolved.kind,
            mimeType: resolved.mimeType,
            dataUrl,
            sizeBytes: file.size,
          });
        }
      } catch {
        setUploadWarning(`Could not read "${file.name}".`);
      }
    }
    if (next.length > 0) {
      setImages((prev) => [...prev, ...next].slice(0, MAX_FILES));
    }
  };

  const handleDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    await ingestFiles(e.dataTransfer.files);
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    await ingestFiles(e.target.files);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removeImage = (id: string) => {
    setImages((prev) => prev.filter((item) => item.id !== id));
  };

  const handleSubmit = async () => {
    await onGenerate({
      images,
      prompt,
      deckType,
      compilerTarget,
      slideCountHint,
      includeAnswers,
      includeSummary,
      bilingualMcq,
      bilingualMcqLayout,
    });
  };

  const canGenerate =
    !isGenerating && !isConvertingPdf && (images.length > 0 || prompt.trim().length >= 10);

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-6 md:py-10">
      {/* Editorial Intro */}
      <div className="mb-8 flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#E2E5EB] pb-6">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-[#1E40AF] mb-2">
            PPT Maker for Teaching Institutes · Made by{' '}
            <a
              href="https://ashishmehar.in/"
              target="_blank"
              rel="noopener noreferrer"
              className="underline decoration-[#93C5FD] hover:text-[#1E3A8A]"
            >
              Ashish Mehar
            </a>{' '}
            · Bilaspur
          </p>
          <h1
            className="font-display text-3xl md:text-4xl font-bold tracking-tight text-[#111827]"
            style={{ textWrap: 'balance' }}
          >
            Turn notes, PDFs, and MCQ sheets into classroom slides
          </h1>
          <p className="mt-2.5 text-[15px] text-[#525B6C] leading-relaxed">
            Built for coaching classes and teaching institutes in Bilaspur and across India. Upload
            photos, PDFs, or Word documents, extract bilingual Hindi–English MCQs, match your
            institute’s colors, and export PPTX, PDF, LaTeX Beamer, or Python decks.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenBrandKit}
          className="self-start md:self-auto flex items-center gap-3 px-4 py-2.5 bg-white border border-[#E2E5EB] rounded-lg hover:border-[#CBD5E1] transition-colors text-left shrink-0"
        >
          <span
            className="h-7 w-7 rounded-md shrink-0 border border-black/10"
            style={{ backgroundColor: brandKit.palette.background }}
          >
            <span
              className="block h-2 w-full rounded-t-[5px]"
              style={{ backgroundColor: brandKit.palette.primary }}
            />
          </span>
          <span className="min-w-0">
            <span className="block text-xs font-semibold text-[#111827] truncate max-w-[180px]">
              {brandKit.instituteName}
            </span>
            <span className="block text-[11px] text-[#64748B] truncate max-w-[180px]">
              {brandKit.palette.name}
            </span>
          </span>
        </button>
      </div>

      {/* Main Two-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Upload & Prompt */}
        <div className="lg:col-span-7 space-y-6">
          {/* Step 1: Upload Notes / MCQs */}
          <section className="bg-white border border-[#E2E5EB] rounded-xl p-6">
            <div className="flex items-center justify-between gap-4 mb-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#111827]">
                  01. Upload notes, PDF, or DOCX files
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5 tabular-nums">
                  {images.length} / {MAX_FILES} files attached · PNG, JPG, WEBP, PDF, or DOCX up to 15 MB each
                </p>
              </div>
              {images.length > 0 && (
                <button
                  type="button"
                  onClick={() => setImages([])}
                  className="text-xs font-medium text-[#64748B] hover:text-[#DC2626] transition-colors whitespace-nowrap shrink-0"
                >
                  Clear all
                </button>
              )}
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
              }}
              className={`border border-dashed rounded-lg px-6 py-8 text-center cursor-pointer transition-colors ${
                isDragging
                  ? 'border-[#1E40AF] bg-[#EFF6FF]'
                  : 'border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#94A3B8]'
              }`}
            >
              <Upload className="h-6 w-6 mx-auto text-[#1E40AF] mb-2.5" />
              <p className="text-sm font-medium text-[#111827]">
                Drop photos of notes, MCQ sheets, PDF papers, or Word (.docx) files
              </p>
              <p className="text-xs text-[#64748B] mt-1">
                or click to browse from your device · multi-page extraction extracts every question
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,application/pdf,.pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.docx"
                multiple
                onChange={handleFileChange}
                className="hidden"
              />
            </div>

            {isConvertingPdf && (
              <div className="mt-3 flex items-center gap-2 text-xs font-medium text-[#1E40AF]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Converting PDF pages into crisp images for parallel vision analysis…
              </div>
            )}

            {uploadWarning && (
              <p className="mt-3 text-xs font-medium text-[#B45309]">{uploadWarning}</p>
            )}

            {images.length > 0 && (
              <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {images.map((item, idx) => (
                  <div
                    key={item.id}
                    className="group relative border border-[#E2E5EB] rounded-lg overflow-hidden bg-[#F8FAFC]"
                  >
                    {item.kind === 'image' ? (
                      <img
                        src={item.dataUrl}
                        alt={item.name}
                        className="w-full h-24 object-cover"
                      />
                    ) : (
                      <div className="w-full h-24 flex flex-col items-center justify-center bg-[#F1F5F9] px-2 text-center">
                        <FileText className="h-6 w-6 text-[#1E40AF] mb-1" />
                        <span className="text-[11px] font-semibold text-[#111827] uppercase tracking-wide">
                          {item.kind}
                        </span>
                        <span className="text-[10px] text-[#64748B] tabular-nums">
                          {formatFileSize(item.sizeBytes)}
                        </span>
                      </div>
                    )}
                    <div className="px-2 py-1.5 flex items-center justify-between gap-2 bg-white border-t border-[#E2E5EB]">
                      <span className="text-[11px] text-[#334155] truncate tabular-nums">
                        {idx + 1}. {item.name}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeImage(item.id);
                        }}
                        aria-label={`Remove ${item.name}`}
                        className="text-[#94A3B8] hover:text-[#DC2626] shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
                {images.length < MAX_FILES && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="h-[126px] border border-dashed border-[#CBD5E1] rounded-lg flex flex-col items-center justify-center text-xs font-medium text-[#525B6C] hover:border-[#1E40AF] hover:text-[#1E40AF] transition-colors bg-[#F8FAFC]"
                  >
                    <Plus className="h-5 w-5 mb-1" />
                    Add more
                  </button>
                )}
              </div>
            )}
          </section>

          {/* Step 2: Prompt instructions */}
          <section className="bg-white border border-[#E2E5EB] rounded-xl p-6">
            <h2 className="font-display text-lg font-semibold text-[#111827] mb-1">
              02. Describe the presentation you want
            </h2>
            <p className="text-xs text-[#64748B] mb-4">
              Mention the topic, target exam, language style, or extra practice questions to add.
            </p>

            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={4}
              placeholder="Example: Extract all kinematics MCQs cleanly with one question per slide, highlight the key equations before the quiz, and include step-by-step solutions suitable for a Class 11 NEET batch."
              className="w-full rounded-lg border border-[#D4DAE3] bg-white px-4 py-3 text-sm text-[#111827] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/25 focus:border-[#1E40AF] resize-y"
            />

            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-[#64748B] mr-1">Starters:</span>
              {(
                [
                  {
                    label: 'Lecture + Tables & Charts',
                    deckType: 'notes' as DeckType,
                    bi: false,
                    text: 'Build a complete visual lecture deck using comparison tables, data charts, key KPI numbers, process-flow diagrams, and crisp classroom summaries.',
                  },
                  {
                    label: 'Bilingual HI ↔ EN MCQs',
                    deckType: 'mcq' as DeckType,
                    bi: true,
                    text: 'Extract every single MCQ cleanly with bilingual Hindi (Devanagari) and English side by side, plus option-wise explanations and final answer key.',
                  },
                  {
                    label: 'Rapid Revision Sheet',
                    deckType: 'revision' as DeckType,
                    bi: false,
                    text: 'Create a high-yield rapid revision deck with formula cards, comparison tables, timelines, exam traps, and 5 quick practice MCQs.',
                  },
                  {
                    label: 'Solved Derivations',
                    deckType: 'worked-examples' as DeckType,
                    bi: false,
                    text: 'Present key governing formulas followed by step-by-step solved numerical examples and highlighted final answers.',
                  },
                ] as const
              ).map((starter) => (
                <button
                  key={starter.label}
                  type="button"
                  onClick={() => {
                    setPrompt(starter.text);
                    setDeckType(starter.deckType);
                    setBilingualMcq(starter.bi);
                  }}
                  className="px-2.5 py-1 rounded border border-[#E2E5EB] bg-[#F8FAFC] hover:border-[#1E40AF]/40 hover:bg-[#EEF2FF] text-[11px] font-medium text-[#334155] hover:text-[#1E40AF] transition-colors"
                >
                  {starter.label}
                </button>
              ))}
            </div>

            <div className="mt-4 pt-4 border-t border-[#ECEFF4] flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                <label className="flex items-center gap-2 text-xs text-[#334155] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeAnswers}
                    onChange={(e) => setIncludeAnswers(e.target.checked)}
                    className="rounded border-[#CBD5E1] text-[#1E40AF] focus:ring-[#1E40AF]"
                  />
                  Include answers &amp; explanations
                </label>
                <label className="flex items-center gap-2 text-xs text-[#334155] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeSummary}
                    onChange={(e) => setIncludeSummary(e.target.checked)}
                    className="rounded border-[#CBD5E1] text-[#1E40AF] focus:ring-[#1E40AF]"
                  />
                  End with recap slide
                </label>
                <label className="flex items-center gap-2 text-xs font-medium text-[#1E40AF] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={bilingualMcq}
                    onChange={(e) => setBilingualMcq(e.target.checked)}
                    className="rounded border-[#CBD5E1] text-[#1E40AF] focus:ring-[#1E40AF]"
                  />
                  Bilingual MCQs (Hindi &amp; English)
                </label>
                {bilingualMcq && (
                  <div className="inline-flex rounded-lg border border-[#CBD5E1] bg-[#F1F5F9] p-0.5 text-[11px] font-medium">
                    <button
                      type="button"
                      onClick={() => setBilingualMcqLayout('split')}
                      className={`px-2.5 py-1 rounded-md transition-colors ${
                        bilingualMcqLayout === 'split'
                          ? 'bg-white text-[#1E40AF] shadow-sm'
                          : 'text-[#525B6C] hover:text-[#111827]'
                      }`}
                    >
                      Side by side (HI | EN)
                    </button>
                    <button
                      type="button"
                      onClick={() => setBilingualMcqLayout('stacked')}
                      className={`px-2.5 py-1 rounded-md transition-colors ${
                        bilingualMcqLayout === 'stacked'
                          ? 'bg-white text-[#1E40AF] shadow-sm'
                          : 'text-[#525B6C] hover:text-[#111827]'
                      }`}
                    >
                      One after one (HI → EN + space)
                    </button>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 text-xs text-[#334155]">
                <span className="text-[#64748B]">Target slides:</span>
                <select
                  value={slideCountHint}
                  onChange={(e) =>
                    setSlideCountHint(
                      e.target.value === 'auto' ? 'auto' : Number(e.target.value),
                    )
                  }
                  className="rounded-md border border-[#D4DAE3] bg-white px-2.5 py-1 text-xs font-medium text-[#111827] tabular-nums focus:outline-none focus:border-[#1E40AF]"
                >
                  <option value="auto">Auto (all content)</option>
                  {[5, 8, 10, 12, 15, 20, 30, 50].map((n) => (
                    <option key={n} value={n}>
                      {n} slides
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>
        </div>

        {/* Right Column: Format, Theme & Generate */}
        <div className="lg:col-span-5 space-y-6">
          {/* Deck Type Selector */}
          <section className="bg-white border border-[#E2E5EB] rounded-xl p-6">
            <h2 className="font-display text-lg font-semibold text-[#111827] mb-3">
              03. Choose deck format
            </h2>
            <div className="divide-y divide-[#ECEFF4]">
              {DECK_TYPE_OPTIONS.map((opt) => {
                const active = deckType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDeckType(opt.id)}
                    className={`w-full text-left py-3 px-3 -mx-3 rounded-lg transition-colors flex items-start justify-between gap-3 ${
                      active ? 'bg-[#F0F4FF]' : 'hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2 text-sm font-semibold text-[#111827]">
                        <span>{opt.label}</span>
                      </div>
                      <p className="text-xs text-[#525B6C] mt-0.5 leading-snug">
                        {opt.description}
                      </p>
                      <p className="text-[11px] text-[#64748B] mt-1">{opt.bestFor}</p>
                    </div>
                    <span
                      className={`mt-1 h-4 w-4 rounded-full border shrink-0 flex items-center justify-center ${
                        active
                          ? 'bg-[#1E40AF] border-[#1E40AF] text-white'
                          : 'border-[#CBD5E1] bg-white'
                      }`}
                    >
                      {active && <Check className="h-2.5 w-2.5" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Theme & Compiler Output */}
          <section className="bg-white border border-[#E2E5EB] rounded-xl p-6">
            <div className="flex items-center justify-between gap-3 mb-3">
              <h2 className="font-display text-lg font-semibold text-[#111827]">
                04. Theme &amp; compiler target
              </h2>
              <button
                type="button"
                onClick={onOpenBrandKit}
                className="text-xs font-medium text-[#1E40AF] hover:underline whitespace-nowrap shrink-0"
              >
                Match logo
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 mb-5">
              {PRESET_THEMES.map((theme) => {
                const active = brandKit.palette.id === theme.id;
                const isDualTone = Boolean(theme.bookendBg);
                if (isDualTone) {
                  return (
                    <div
                      key={theme.id}
                      className={`col-span-2 sm:col-span-3 rounded-lg border p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 transition-all ${
                        active
                          ? 'border-[#1E40AF] ring-2 ring-[#1E40AF]/20 bg-[#F8FAFF]'
                          : 'border-[#E2E5EB] hover:border-[#CBD5E1] bg-white'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onPaletteSelect(theme)}
                        className="flex items-center gap-3 min-w-0 flex-1 text-left"
                      >
                        <div className="h-10 w-20 sm:w-24 shrink-0 rounded-md overflow-hidden border border-black/10 grid grid-cols-2">
                          <div
                            className="p-1.5 flex flex-col justify-between"
                            style={{ backgroundColor: theme.bookendBg }}
                          >
                            <div
                              className="h-1 w-5 rounded-full"
                              style={{ backgroundColor: theme.bookendAccent || theme.primary }}
                            />
                            <div
                              className="h-1 w-6 rounded-full"
                              style={{ backgroundColor: theme.bookendText || '#F8F5EF' }}
                            />
                          </div>
                          <div
                            className="p-1.5 flex flex-col justify-between"
                            style={{ backgroundColor: theme.background }}
                          >
                            <div
                              className="h-1 w-5 rounded-full"
                              style={{ backgroundColor: theme.primary }}
                            />
                            <div className="flex items-center gap-1">
                              <div
                                className="h-1 w-3 rounded-full"
                                style={{ backgroundColor: theme.accent }}
                              />
                              <div
                                className="h-1 w-3 rounded-full"
                                style={{ backgroundColor: theme.text }}
                              />
                            </div>
                          </div>
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#111827] truncate">
                            {theme.name}
                          </div>
                          <div className="text-[11px] text-[#64748B] truncate">
                            {theme.isDark
                              ? '12 master layouts · Deep Ebony, Cocoa, Terracotta & Teal'
                              : '12 master layouts · Espresso, Ivory, Terracotta & Teal'}
                          </div>
                        </div>
                      </button>

                      {onOpenTemplate && (
                        <button
                          type="button"
                          onClick={() => onOpenTemplate(theme)}
                          className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#D4DAE3] bg-white hover:bg-[#F8FAFC] text-[11px] font-semibold text-[#1E40AF] whitespace-nowrap"
                        >
                          Open template
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  );
                }
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => onPaletteSelect(theme)}
                    className={`rounded-lg border p-2 text-left transition-all ${
                      active
                        ? 'border-[#1E40AF] ring-2 ring-[#1E40AF]/20'
                        : 'border-[#E2E5EB] hover:border-[#CBD5E1]'
                    }`}
                  >
                    <>
                        <div
                          className="h-10 rounded-md overflow-hidden border border-black/10 flex flex-col justify-between p-1.5"
                          style={{ backgroundColor: theme.background }}
                        >
                          <div
                            className="h-1 w-7 rounded-full"
                            style={{ backgroundColor: theme.primary }}
                          />
                          <div className="flex items-center gap-1">
                            <div
                              className="h-1 w-4 rounded-full opacity-80"
                              style={{ backgroundColor: theme.text }}
                            />
                            <div
                              className="h-1 w-2.5 rounded-full"
                              style={{ backgroundColor: theme.accent }}
                            />
                          </div>
                        </div>
                        <div className="mt-1.5 text-[11px] font-medium text-[#111827] truncate">
                          {theme.name}
                        </div>
                      </>
                  </button>
                );
              })}
            </div>

            <div>
              <div className="text-xs font-medium text-[#525B6C] mb-2">
                Preferred compiler source
              </div>
              <div className="grid grid-cols-3 gap-1 p-1 bg-[#F1F5F9] rounded-lg">
                {(
                  [
                    { id: 'pptx', shortLabel: 'PPTX', label: 'Direct PPTX' },
                    { id: 'python-pptx', shortLabel: 'Python', label: 'Python' },
                    { id: 'latex-beamer', shortLabel: 'LaTeX', label: 'LaTeX Beamer' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setCompilerTarget(item.id)}
                    className={`min-w-0 px-1.5 sm:px-2 py-1.5 text-[11px] sm:text-xs font-medium rounded-md transition-colors whitespace-nowrap truncate ${
                      compilerTarget === item.id
                        ? 'bg-white text-[#111827] shadow-sm'
                        : 'text-[#525B6C] hover:text-[#111827]'
                    }`}
                  >
                    <span className="sm:hidden">{item.shortLabel}</span>
                    <span className="hidden sm:inline">{item.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {errorMessage && (
              <div className="mt-4 px-3.5 py-2.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-xs text-[#991B1B]">
                {errorMessage}
              </div>
            )}

            <button
              type="button"
              onClick={handleSubmit}
              disabled={!canGenerate}
              className="mt-5 w-full flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#1E40AF] text-white text-sm font-semibold hover:bg-[#1E3A8A] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {generationProgress
                    ? `${Math.round(generationProgress.percent)}% · ${generationProgress.headline}`
                    : 'Extracting & building slides...'}
                </>
              ) : (
                <>
                  Generate presentation
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>

            {generationProgress && (
              <GenerationProgressPanel
                progress={generationProgress}
                isGenerating={isGenerating}
                onCancel={onCancelGenerate}
              />
            )}

            <p className="mt-2.5 text-center text-[11px] text-[#64748B]">
              Exports ready as PowerPoint (.pptx), PDF (.pdf), LaTeX (.tex), and Python (.py)
            </p>
          </section>
        </div>
      </div>

      {/* Recent Decks Library */}
      {(recentDecks.length > 0 || onImportDeck) && (
        <section className="mt-12 pt-8 border-t border-[#E2E5EB]">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-baseline gap-3">
              <h2 className="font-display text-xl font-semibold text-[#111827]">
                Saved decks
              </h2>
              <span className="text-xs text-[#64748B] tabular-nums">
                {recentDecks.length} stored locally
              </span>
            </div>
            {onImportDeck && (
              <div>
                <button
                  type="button"
                  onClick={() => importDeckRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D4DAE3] bg-white hover:bg-[#F8FAFC] text-xs font-medium text-[#334155]"
                >
                  <FolderUp className="h-3.5 w-3.5 text-[#1E40AF]" />
                  Import .pptx / .json
                </button>
                <input
                  ref={importDeckRef}
                  type="file"
                  accept=".pptx,.json,.boarddeck.json,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/json"
                  onChange={handleImportDeckFile}
                  className="hidden"
                />
              </div>
            )}
          </div>
          {importError && (
            <p className="mb-3 text-xs text-[#DC2626]">{importError}</p>
          )}
          {/* Mobile card list */}
          <div className="sm:hidden space-y-2.5">
            {recentDecks.map((d) => (
              <div
                key={d.id}
                className="bg-white border border-[#E2E5EB] rounded-xl p-4 flex flex-col gap-2"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-[#111827] leading-snug">
                      {d.title}
                    </h3>
                    <p className="text-xs text-[#64748B] mt-0.5 truncate">
                      {[d.subject, d.brandKit.palette.name].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs font-mono tabular-nums text-[#334155] bg-[#F1F5F9] px-2 py-0.5 rounded-md">
                    {d.slides.length} slides
                  </span>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-[#ECEFF4]">
                  <span className="text-[11px] text-[#64748B] capitalize">
                    {d.deckType.replace('-', ' ')}
                  </span>
                  <div className="flex items-center gap-3.5">
                    <button
                      type="button"
                      onClick={() => onSelectDeck(d)}
                      className="text-xs font-semibold text-[#1E40AF]"
                    >
                      Open
                    </button>
                    {onDuplicateRecentDeck && (
                      <button
                        type="button"
                        onClick={() => onDuplicateRecentDeck(d)}
                        className="text-xs text-[#525B6C] hover:text-[#111827]"
                      >
                        Duplicate
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteRecentDeck(d.id)}
                      className="text-xs text-[#94A3B8] hover:text-[#DC2626]"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Tablet & Desktop table */}
          <div className="hidden sm:block overflow-x-auto bg-white border border-[#E2E5EB] rounded-xl">
            <table className="w-full text-left text-sm min-w-[600px]">
              <thead>
                <tr className="border-b border-[#ECEFF4] text-xs font-medium text-[#64748B]">
                  <th className="py-3 px-4">Deck title</th>
                  <th className="py-3 px-4">Subject</th>
                  <th className="py-3 px-4">Format</th>
                  <th className="py-3 px-4">Theme</th>
                  <th className="py-3 px-4 text-right">Slides</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEFF4]">
                {recentDecks.map((d) => (
                  <tr key={d.id} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="py-3 px-4 font-medium text-[#111827]">{d.title}</td>
                    <td className="py-3 px-4 text-[#525B6C]">{d.subject || '—'}</td>
                    <td className="py-3 px-4 text-[#525B6C] capitalize">
                      {d.deckType.replace('-', ' ')}
                    </td>
                    <td className="py-3 px-4 text-[#525B6C]">{d.brandKit.palette.name}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#334155]">
                      {d.slides.length}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onSelectDeck(d)}
                        className="text-xs font-semibold text-[#1E40AF] hover:underline mr-3.5"
                      >
                        Open
                      </button>
                      {onDuplicateRecentDeck && (
                        <button
                          type="button"
                          onClick={() => onDuplicateRecentDeck(d)}
                          title="Make a copy"
                          className="inline-flex items-center gap-1 text-xs text-[#525B6C] hover:text-[#111827] mr-3.5"
                        >
                          <Copy className="h-3 w-3" />
                          Copy
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteRecentDeck(d.id)}
                        className="text-xs text-[#94A3B8] hover:text-[#DC2626]"
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
