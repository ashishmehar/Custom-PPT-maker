import { Check, Copy, Download } from 'lucide-react';
import { useMemo, useState } from 'react';
import { GeneratedDeck } from '../types/deck';
import { generateLatexBeamer, generatePythonPptx } from '../utils/codeGenerators';
import { downloadTextFile } from '../utils/exporters';

interface CodeExportViewProps {
  deck: GeneratedDeck;
}

export default function CodeExportView({ deck }: CodeExportViewProps) {
  const [tab, setTab] = useState<'latex' | 'python'>('python');
  const [copied, setCopied] = useState(false);

  const pythonCode = useMemo(() => generatePythonPptx(deck), [deck]);
  const latexCode = useMemo(() => generateLatexBeamer(deck), [deck]);

  const activeCode = tab === 'python' ? pythonCode : latexCode;
  const filename = tab === 'python' ? 'build_deck.py' : 'presentation.tex';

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
    <div className="max-w-[1280px] mx-auto px-6 py-8 md:py-10">
      <div className="mb-6 flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#E2E5EB] pb-6">
        <div>
          <p className="text-xs font-medium text-[#1E40AF] mb-1.5">
            Compiler Source · Reproducible Automation
          </p>
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#111827]">
            Python &amp; LaTeX Beamer source
          </h1>
          <p className="text-sm text-[#525B6C] mt-1.5">
            Run this exact script on your team’s compiler server or Overleaf to regenerate{' '}
            <strong className="font-medium text-[#111827]">{deck.title}</strong> with matching
            institute colors.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center gap-1 p-1 bg-[#E9EDF3] rounded-lg">
            <button
              type="button"
              onClick={() => setTab('python')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === 'python' ? 'bg-white text-[#111827] shadow-sm' : 'text-[#525B6C]'
              }`}
            >
              Python (python-pptx)
            </button>
            <button
              type="button"
              onClick={() => setTab('latex')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === 'latex' ? 'bg-white text-[#111827] shadow-sm' : 'text-[#525B6C]'
              }`}
            >
              LaTeX Beamer (.tex)
            </button>
          </div>
        </div>
      </div>

      <div className="bg-[#0F172A] rounded-xl overflow-hidden border border-[#1E293B]">
        <div className="px-4 py-3 border-b border-[#1E293B] flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-[#CBD5E1] font-mono">
            {filename}
            <span className="mx-2 text-[#475569]">·</span>
            <span className="text-[#94A3B8]">
              {tab === 'python'
                ? 'pip install python-pptx && python build_deck.py'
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
              {copied ? 'Copied' : 'Copy code'}
            </button>
            <button
              type="button"
              onClick={() => downloadTextFile(filename, activeCode)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#1E40AF] hover:bg-[#2563EB] text-xs font-medium text-white whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              Download {tab === 'python' ? '.py' : '.tex'}
            </button>
          </div>
        </div>

        <pre className="p-5 overflow-x-auto max-h-[600px] text-xs leading-relaxed font-mono text-[#E2E8F0]">
          <code>{activeCode}</code>
        </pre>
      </div>
    </div>
  );
}
