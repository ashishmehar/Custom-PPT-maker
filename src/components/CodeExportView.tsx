import { Check, Copy, Download } from 'lucide-react';
import { useMemo, useState } from 'react';
import { GeneratedDeck } from '../types/deck';
import {
  generateLatexBeamer,
  generatePowerPointVba,
  generatePythonPptx,
} from '../utils/codeGenerators';
import { downloadTextFile } from '../utils/exporters';

interface CodeExportViewProps {
  deck: GeneratedDeck;
}

export default function CodeExportView({ deck }: CodeExportViewProps) {
  const [tab, setTab] = useState<'python' | 'vba' | 'latex'>('python');
  const [copied, setCopied] = useState(false);

  const pythonCode = useMemo(() => generatePythonPptx(deck), [deck]);
  const vbaCode = useMemo(() => generatePowerPointVba(deck), [deck]);
  const latexCode = useMemo(() => generateLatexBeamer(deck), [deck]);

  const activeCode = tab === 'python' ? pythonCode : tab === 'vba' ? vbaCode : latexCode;
  const filename =
    tab === 'python'
      ? 'build_deck.py'
      : tab === 'vba'
        ? 'BoardDeckBuilder.bas'
        : 'presentation.tex';
  const extLabel = tab === 'python' ? '.py' : tab === 'vba' ? '.bas' : '.tex';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-6 md:py-10">
      <div className="mb-6 flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#E2E5EB] pb-6">
        <div>
          <p className="text-xs font-medium text-[#1E40AF] mb-1.5">
            Compiler Source · Reproducible Automation
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#111827]">
            Python, PowerPoint VBA &amp; LaTeX source
          </h1>
          <p className="text-sm text-[#525B6C] mt-1.5">
            Run this exact script in python-pptx, desktop PowerPoint/WPS VBA, or Overleaf to
            regenerate <strong className="font-medium text-[#111827]">{deck.title}</strong> with
            matching institute colors.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
          <div className="grid grid-cols-3 sm:flex items-center gap-1 p-1 bg-[#E9EDF3] rounded-lg w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setTab('python')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                tab === 'python' ? 'bg-white text-[#111827] shadow-sm' : 'text-[#525B6C]'
              }`}
            >
              Python (.py)
            </button>
            <button
              type="button"
              onClick={() => setTab('vba')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                tab === 'vba' ? 'bg-white text-[#111827] shadow-sm' : 'text-[#525B6C]'
              }`}
            >
              PowerPoint VBA (.bas)
            </button>
            <button
              type="button"
              onClick={() => setTab('latex')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                tab === 'latex' ? 'bg-white text-[#111827] shadow-sm' : 'text-[#525B6C]'
              }`}
            >
              LaTeX (.tex)
            </button>
          </div>
        </div>
      </div>

      <div className="bg-[#0F172A] rounded-xl overflow-hidden border border-[#1E293B]">
        <div className="px-3.5 sm:px-4 py-3 border-b border-[#1E293B] flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
          <div className="text-xs text-[#CBD5E1] font-mono min-w-0">
            <span>{filename}</span>
            <span className="hidden sm:inline mx-2 text-[#475569]">·</span>
            <span className="hidden sm:inline text-[#94A3B8]">
              {tab === 'python'
                ? 'pip install python-pptx && python build_deck.py'
                : tab === 'vba'
                  ? 'PowerPoint Alt+F11 → Insert Module → Run BuildBoardDeck'
                  : 'pdflatex presentation.tex'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#1E293B] hover:bg-[#334155] text-xs font-medium text-[#F1F5F9] whitespace-nowrap"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
            <button
              type="button"
              onClick={() => downloadTextFile(filename, activeCode)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#1E40AF] hover:bg-[#2563EB] text-xs font-medium text-white whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              Download {extLabel}
            </button>
          </div>
        </div>

        <pre className="p-3.5 sm:p-5 overflow-x-auto max-h-[65vh] sm:max-h-[600px] text-[11px] sm:text-xs leading-relaxed font-mono text-[#E2E8F0]">
          <code>{activeCode}</code>
        </pre>
      </div>
    </div>
  );
}
