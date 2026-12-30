import {
  AlertTriangle,
  Check,
  Code2,
  FileCheck2,
  FileDown,
  FileText,
  FolderDown,
  Image as ImageIcon,
  Loader2,
  Presentation,
  Scissors,
  Upload,
  X,
} from 'lucide-react';
import { ChangeEvent, useMemo, useRef, useState } from 'react';
import { GeneratedDeck } from '../types/deck';
import {
  generateLatexBeamer,
  generatePowerPointVba,
  generatePythonPptx,
} from '../utils/codeGenerators';
import {
  downloadPdf,
  downloadPptx,
  downloadSlide4kPng,
  downloadSlideSvg,
  downloadTextFile,
  exportPptxArrayBuffer,
} from '../utils/exporters';
import { analyzePptxBuffer, PptxAuditReport } from '../utils/pptxTools';
import { paginateOverflowSlides, slideHasOverflow } from '../utils/slidePagination';

interface ExportModalProps {
  deck: GeneratedDeck;
  isOpen: boolean;
  onClose: () => void;
  activeSlideIndex?: number;
  onUpdateDeck?: (deck: GeneratedDeck) => void;
}

export default function ExportModal({
  deck,
  isOpen,
  onClose,
  activeSlideIndex = 0,
  onUpdateDeck,
}: ExportModalProps) {
  const [includeAnswers, setIncludeAnswers] = useState(true);
  const [busyFormat, setBusyFormat] = useState<string | null>(null);
  const [doneFormat, setDoneFormat] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [auditReport, setAuditReport] = useState<PptxAuditReport | null>(null);
  const [auditSourceLabel, setAuditSourceLabel] = useState<string>('');
  const [isAuditing, setIsAuditing] = useState(false);
  const auditFileRef = useRef<HTMLInputElement>(null);

  const overflowSlideNumbers = useMemo(
    () =>
      deck.slides.reduce<number[]>((acc, s, idx) => {
        if (slideHasOverflow(s)) acc.push(idx + 1);
        return acc;
      }, []),
    [deck.slides],
  );

  if (!isOpen) return null;

  const safeSlideIdx = Math.max(0, Math.min(activeSlideIndex, Math.max(0, deck.slides.length - 1)));
  const slideLabel = `Slide ${safeSlideIdx + 1}`;

  const markDone = (fmt: string) => {
    setDoneFormat(fmt);
    setTimeout(() => setDoneFormat(null), 2200);
  };

  const handlePptx = async () => {
    setBusyFormat('pptx');
    setExportError(null);
    try {
      await downloadPptx(deck, includeAnswers);
      markDone('pptx');
    } catch {
      setExportError('Failed to generate PowerPoint file. Please try again.');
    } finally {
      setBusyFormat(null);
    }
  };

  const handlePdf = async () => {
    setBusyFormat('pdf');
    setExportError(null);
    try {
      await downloadPdf(deck, includeAnswers);
      markDone('pdf');
    } catch {
      setExportError('Failed to generate PDF file. Please try again.');
    } finally {
      setBusyFormat(null);
    }
  };

  const handle4kPng = async () => {
    setBusyFormat('png4k');
    setExportError(null);
    try {
      await downloadSlide4kPng(deck, safeSlideIdx, includeAnswers);
      markDone('png4k');
    } catch {
      setExportError('Failed to render 4K PNG slide image. Please try again.');
    } finally {
      setBusyFormat(null);
    }
  };

  const handleSvg = () => {
    setExportError(null);
    try {
      downloadSlideSvg(deck, safeSlideIdx);
      markDone('svg');
    } catch {
      setExportError('Failed to export SVG slide file. Please try again.');
    }
  };

  const handleLatex = () => {
    downloadTextFile('presentation.tex', generateLatexBeamer(deck));
    markDone('latex');
  };

  const handlePython = () => {
    downloadTextFile('build_deck.py', generatePythonPptx(deck));
    markDone('python');
  };

  const handleVba = () => {
    downloadTextFile('BoardDeckBuilder.bas', generatePowerPointVba(deck));
    markDone('vba');
  };

  const handleAutoSplitOverflow = () => {
    if (!onUpdateDeck || overflowSlideNumbers.length === 0) return;
    const splitSlides = paginateOverflowSlides(deck.slides);
    onUpdateDeck({
      ...deck,
      slides: splitSlides,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleAuditCurrentDeck = async () => {
    setIsAuditing(true);
    setExportError(null);
    try {
      const buffer = await exportPptxArrayBuffer(deck, includeAnswers);
      const report = await analyzePptxBuffer(buffer);
      setAuditReport(report);
      setAuditSourceLabel('Current deck (.pptx)');
    } catch {
      setExportError('Could not inspect generated .pptx OOXML structure.');
    } finally {
      setIsAuditing(false);
    }
  };

  const handleAuditExternalPptx = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsAuditing(true);
    setExportError(null);
    try {
      const buffer = await file.arrayBuffer();
      const report = await analyzePptxBuffer(buffer);
      setAuditReport(report);
      setAuditSourceLabel(file.name);
    } catch {
      setExportError('Could not read selected .pptx file for editability inspection.');
    } finally {
      setIsAuditing(false);
    }
  };

  const handleProjectBackup = () => {
    const slug = (deck.title || 'boarddeck-project')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48);
    downloadTextFile(`${slug || 'boarddeck-project'}.boarddeck.json`, JSON.stringify(deck, null, 2));
    markDone('json');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[92vh] flex flex-col bg-white border border-[#E2E5EB] rounded-t-2xl sm:rounded-2xl shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 px-4 sm:px-6 py-4 border-b border-[#ECEFF4] flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-semibold text-[#111827]">
              Export deck
            </h2>
            <p className="text-xs text-[#64748B] truncate tabular-nums">
              {deck.title} · {deck.slides.length} slides · {deck.brandKit.palette.name}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export modal"
            className="p-2 rounded-lg text-[#64748B] hover:bg-[#F1F5F9] shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4">
          {/* Pre-export text capacity guard */}
          {overflowSlideNumbers.length > 0 && (
            <div className="rounded-xl border border-[#F59E0B]/40 bg-[#FFFBEB] px-3.5 py-2.5 flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <AlertTriangle className="h-4 w-4 text-[#B45309] shrink-0 mt-0.5" />
                <div className="text-xs text-[#78350F]">
                  <span className="font-semibold">
                    {overflowSlideNumbers.length} dense slide
                    {overflowSlideNumbers.length === 1 ? '' : 's'} may overflow
                  </span>{' '}
                  (#{overflowSlideNumbers.slice(0, 6).join(', #')}
                  {overflowSlideNumbers.length > 6 ? '…' : ''}).
                </div>
              </div>
              {onUpdateDeck && (
                <button
                  type="button"
                  onClick={handleAutoSplitOverflow}
                  className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#B45309] text-white text-[11px] font-semibold hover:bg-[#92400E] whitespace-nowrap"
                >
                  <Scissors className="h-3 w-3" />
                  Auto-split
                </button>
              )}
            </div>
          )}

          <div className="space-y-2">
            <div className="text-xs font-medium text-[#334155]">
              MCQ answer mode (applies to PPTX, PDF &amp; 4K PNG)
            </div>
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#F1F5F9] border border-[#E2E5EB]">
              <button
                type="button"
                onClick={() => setIncludeAnswers(true)}
                className={`px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  includeAnswers
                    ? 'bg-white text-[#1E40AF] shadow-xs'
                    : 'text-[#525B6C] hover:text-[#111827]'
                }`}
              >
                With answers
              </button>
              <button
                type="button"
                onClick={() => setIncludeAnswers(false)}
                className={`px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  !includeAnswers
                    ? 'bg-white text-[#1E40AF] shadow-xs'
                    : 'text-[#525B6C] hover:text-[#111827]'
                }`}
              >
                Without answers
              </button>
            </div>
            <p className="text-[11px] text-[#64748B]">
              {includeAnswers
                ? 'Highlights correct options, shows explanations, and includes the answer key.'
                : 'Hides correct options, explanations, and answer-key summary for student sheets.'}
            </p>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handlePptx}
              disabled={busyFormat !== null}
              className="w-full flex items-center justify-between gap-4 p-4 rounded-xl border border-[#1E40AF] bg-[#F5F8FF] hover:bg-[#EBF2FF] transition-colors text-left"
            >
              <div className="flex items-center gap-3.5">
                <Presentation className="h-5 w-5 text-[#1E40AF] shrink-0" />
                <div>
                  <div className="text-sm font-semibold text-[#111827]">
                    PowerPoint Deck (.pptx){' '}
                    <span className="font-normal text-[#525B6C]">
                      · {includeAnswers ? 'With answers' : 'Questions only'}
                    </span>
                  </div>
                  <div className="text-xs text-[#525B6C]">
                    Editable 16:9 native shapes, Slide Masters, tables &amp; speaker notes
                  </div>
                </div>
              </div>
              {busyFormat === 'pptx' ? (
                <Loader2 className="h-4 w-4 animate-spin text-[#1E40AF]" />
              ) : doneFormat === 'pptx' ? (
                <Check className="h-4 w-4 text-[#15803D]" />
              ) : (
                <FileDown className="h-4 w-4 text-[#1E40AF]" />
              )}
            </button>

            <button
              type="button"
              onClick={handlePdf}
              disabled={busyFormat !== null}
              className="w-full flex items-center justify-between gap-4 p-4 rounded-xl border border-[#E2E5EB] bg-white hover:bg-[#F8FAFC] transition-colors text-left"
            >
              <div className="flex items-center gap-3.5">
                <FileText className="h-5 w-5 text-[#334155] shrink-0" />
                <div>
                  <div className="text-sm font-semibold text-[#111827]">
                    PDF Handout (.pdf){' '}
                    <span className="font-normal text-[#525B6C]">
                      · {includeAnswers ? 'With answers' : 'Questions only'}
                    </span>
                  </div>
                  <div className="text-xs text-[#525B6C] tabular-nums">
                    140 × 78 cm custom size · 4267 × 2400 px crisp raster · Hindi &amp; Unicode ready
                  </div>
                </div>
              </div>
              {busyFormat === 'pdf' ? (
                <Loader2 className="h-4 w-4 animate-spin text-[#334155]" />
              ) : doneFormat === 'pdf' ? (
                <Check className="h-4 w-4 text-[#15803D]" />
              ) : (
                <FileDown className="h-4 w-4 text-[#64748B]" />
              )}
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={handle4kPng}
                disabled={busyFormat !== null}
                className="flex items-center justify-between gap-2 px-3.5 py-3 rounded-xl border border-[#E2E5EB] bg-white hover:bg-[#F8FAFC] text-left disabled:opacity-60"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <ImageIcon className="h-4 w-4 text-[#525B6C] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#111827] truncate">
                      4K PNG ({slideLabel})
                    </div>
                    <div className="text-[11px] text-[#64748B] truncate tabular-nums">
                      3840 × 2160 px
                    </div>
                  </div>
                </div>
                {busyFormat === 'png4k' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#525B6C] shrink-0" />
                ) : doneFormat === 'png4k' ? (
                  <Check className="h-3.5 w-3.5 text-[#15803D] shrink-0" />
                ) : null}
              </button>

              <button
                type="button"
                onClick={handleSvg}
                className="flex items-center justify-between gap-2 px-3.5 py-3 rounded-xl border border-[#E2E5EB] bg-white hover:bg-[#F8FAFC] text-left"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <ImageIcon className="h-4 w-4 text-[#525B6C] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#111827] truncate">
                      Vector SVG ({slideLabel})
                    </div>
                    <div className="text-[11px] text-[#64748B] truncate">Editable text</div>
                  </div>
                </div>
                {doneFormat === 'svg' && <Check className="h-3.5 w-3.5 text-[#15803D] shrink-0" />}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={handlePython}
                className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border border-[#E2E5EB] bg-white hover:bg-[#F8FAFC] text-left"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Code2 className="h-4 w-4 text-[#525B6C] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#111827]">Python (.py)</div>
                    <div className="text-[10px] text-[#64748B] truncate">python-pptx</div>
                  </div>
                </div>
                {doneFormat === 'python' && <Check className="h-3.5 w-3.5 text-[#15803D] shrink-0" />}
              </button>

              <button
                type="button"
                onClick={handleVba}
                className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border border-[#E2E5EB] bg-white hover:bg-[#F8FAFC] text-left"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Code2 className="h-4 w-4 text-[#525B6C] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#111827]">VBA (.bas)</div>
                    <div className="text-[10px] text-[#64748B] truncate">Office Macro</div>
                  </div>
                </div>
                {doneFormat === 'vba' && <Check className="h-3.5 w-3.5 text-[#15803D] shrink-0" />}
              </button>

              <button
                type="button"
                onClick={handleLatex}
                className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border border-[#E2E5EB] bg-white hover:bg-[#F8FAFC] text-left"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Code2 className="h-4 w-4 text-[#525B6C] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#111827]">LaTeX (.tex)</div>
                    <div className="text-[10px] text-[#64748B] truncate">Beamer slides</div>
                  </div>
                </div>
                {doneFormat === 'latex' && <Check className="h-3.5 w-3.5 text-[#15803D] shrink-0" />}
              </button>
            </div>

            <button
              type="button"
              onClick={handleProjectBackup}
              className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] hover:bg-white text-left transition-colors"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <FolderDown className="h-4 w-4 text-[#525B6C] shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#111827]">
                    Editable Project File (.boarddeck.json)
                  </div>
                  <div className="text-[11px] text-[#64748B] truncate">
                    Save full slides &amp; brand kit to re-import anytime
                  </div>
                </div>
              </div>
              {doneFormat === 'json' && <Check className="h-3.5 w-3.5 text-[#15803D] shrink-0" />}
            </button>

            {/* OOXML Editability Inspector */}
            <div className="rounded-xl border border-[#E2E5EB] bg-[#F8FAFC] p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FileCheck2 className="h-4 w-4 text-[#1E40AF] shrink-0" />
                  <span className="text-xs font-semibold text-[#111827]">
                    OOXML Editability Check
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleAuditCurrentDeck}
                    disabled={isAuditing}
                    className="px-2.5 py-1 rounded-md border border-[#D4DAE3] bg-white hover:bg-[#F1F5F9] text-[11px] font-semibold text-[#1E40AF] disabled:opacity-50 whitespace-nowrap"
                  >
                    {isAuditing ? 'Inspecting…' : 'Inspect current .pptx'}
                  </button>
                  <button
                    type="button"
                    onClick={() => auditFileRef.current?.click()}
                    disabled={isAuditing}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[#D4DAE3] bg-white hover:bg-[#F1F5F9] text-[11px] font-medium text-[#334155] whitespace-nowrap"
                    title="Inspect any external .pptx file"
                  >
                    <Upload className="h-3 w-3" />
                    Other .pptx
                  </button>
                  <input
                    ref={auditFileRef}
                    type="file"
                    accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"
                    onChange={handleAuditExternalPptx}
                    className="hidden"
                  />
                </div>
              </div>

              {auditReport && (
                <div className="rounded-lg border border-[#E2E5EB] bg-white p-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[#525B6C] truncate">
                      {auditSourceLabel}
                    </span>
                    <span
                      className={`text-xs font-mono font-bold tabular-nums ${
                        auditReport.peiScore >= 80
                          ? 'text-[#15803D]'
                          : auditReport.peiScore >= 55
                            ? 'text-[#B45309]'
                            : 'text-[#DC2626]'
                      }`}
                    >
                      Editability {auditReport.peiScore}/100
                    </span>
                  </div>
                  <div className="text-[11px] text-[#64748B] tabular-nums">
                    {auditReport.slideCount} slides · {auditReport.totalTextBoxes} text boxes ·{' '}
                    {auditReport.nonTextShapes} shapes · {auditReport.totalNativeTables} tables ·{' '}
                    {auditReport.uniqueMasters} Slide Master(s)
                  </div>
                  <div className="space-y-1 pt-1 border-t border-[#ECEFF4]">
                    {auditReport.checks.map((chk) => (
                      <div key={chk.id} className="flex items-start gap-1.5 text-[11px]">
                        <span
                          className={`font-semibold shrink-0 ${
                            chk.passed ? 'text-[#15803D]' : 'text-[#B45309]'
                          }`}
                        >
                          {chk.passed ? 'PASS' : 'WARN'}
                        </span>
                        <span className="text-[#334155]">
                          {chk.label}: {chk.detail}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {exportError && (
            <p className="text-xs text-[#DC2626]">{exportError}</p>
          )}
        </div>
      </div>
    </div>
  );
}
