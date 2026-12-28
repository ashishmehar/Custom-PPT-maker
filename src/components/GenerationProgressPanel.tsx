import {
  Brain,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  FileText,
  Loader2,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { GenerationProgressState } from '../types/deck';

interface GenerationProgressPanelProps {
  progress: GenerationProgressState;
  isGenerating: boolean;
  onCancel: () => void;
}

function formatDuration(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

export default function GenerationProgressPanel({
  progress,
  isGenerating,
  onCancel,
}: GenerationProgressPanelProps) {
  const [stepsExpanded, setStepsExpanded] = useState(true);
  const [thoughtExpanded, setThoughtExpanded] = useState(true);
  const [slidesExpanded, setSlidesExpanded] = useState(true);

  const clampedPercent = Math.max(0, Math.min(100, Math.round(progress.percent)));
  const isDone = progress.phase === 'done';
  const isError = progress.phase === 'error';

  return (
    <div className="mt-4 rounded-xl border border-[#DCE1EA] bg-[#F8FAFC] overflow-hidden">
      {/* Summary Header */}
      <div className="px-4 py-3 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setStepsExpanded((v) => !v)}
          className="flex items-center gap-2.5 min-w-0 text-left flex-1"
        >
          {isGenerating ? (
            <Loader2 className="h-4 w-4 text-[#1E40AF] animate-spin shrink-0" />
          ) : isError ? (
            <Clock className="h-4 w-4 text-[#DC2626] shrink-0" />
          ) : (
            <Check className="h-4 w-4 text-[#15803D] shrink-0" />
          )}
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#111827] truncate">
              {isGenerating
                ? progress.headline
                : isError
                  ? 'Generation stopped'
                  : 'Presentation ready'}
            </div>
            <div className="text-[11px] text-[#64748B] tabular-nums">
              {isGenerating ? 'Working' : 'Worked'} for {formatDuration(progress.elapsedMs)}
              {progress.slidesDetected > 0 && (
                <>
                  <span className="mx-1.5 opacity-60">·</span>
                  {progress.slidesDetected} slide{progress.slidesDetected === 1 ? '' : 's'} drafted
                </>
              )}
            </div>
          </div>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          <span className="font-mono text-xs font-medium text-[#334155] tabular-nums">
            {clampedPercent}%
          </span>
          {isGenerating && (
            <button
              type="button"
              onClick={onCancel}
              aria-label="Cancel generation"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-[#64748B] hover:text-[#DC2626] hover:bg-white border border-transparent hover:border-[#E2E5EB] transition-colors"
            >
              <X className="h-3 w-3" />
              Stop
            </button>
          )}
          <button
            type="button"
            onClick={() => setStepsExpanded((v) => !v)}
            aria-label={stepsExpanded ? 'Collapse activity' : 'Expand activity'}
            className="p-1 rounded text-[#64748B] hover:text-[#111827]"
          >
            {stepsExpanded ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Live Progress Bar */}
      <div className="px-4 pb-3">
        <div className="h-1.5 w-full rounded-full bg-[#E2E8F0] overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ease-out ${
              isError ? 'bg-[#DC2626]' : isDone ? 'bg-[#15803D]' : 'bg-[#1E40AF]'
            }`}
            style={{ width: `${clampedPercent}%` }}
          />
        </div>
      </div>

      {/* Collapsible Step & Thinking Log */}
      {stepsExpanded && (
        <div className="border-t border-[#E6EAF0] bg-white divide-y divide-[#F1F5F9]">
          {/* Step Timeline */}
          <div className="px-4 py-3 space-y-2">
            {progress.steps.map((step) => (
              <div
                key={step.id}
                className="flex items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {step.status === 'active' ? (
                    <Loader2 className="h-3.5 w-3.5 text-[#1E40AF] animate-spin shrink-0" />
                  ) : step.status === 'done' ? (
                    <Check className="h-3.5 w-3.5 text-[#15803D] shrink-0" />
                  ) : step.status === 'error' ? (
                    <X className="h-3.5 w-3.5 text-[#DC2626] shrink-0" />
                  ) : (
                    <span className="h-3.5 w-3.5 flex items-center justify-center shrink-0">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#CBD5E1]" />
                    </span>
                  )}
                  <span
                    className={`truncate ${
                      step.status === 'active'
                        ? 'font-medium text-[#111827]'
                        : step.status === 'done'
                          ? 'text-[#334155]'
                          : 'text-[#94A3B8]'
                    }`}
                  >
                    {step.label}
                  </span>
                </div>
                {typeof step.durationMs === 'number' && step.durationMs >= 500 && (
                  <span className="font-mono text-[10px] text-[#64748B] tabular-nums shrink-0">
                    {formatDuration(step.durationMs)}
                  </span>
                )}
              </div>
            ))}
          </div>

          {/* Thinking Summary Section (only shown when thinking phase started or text received) */}
          {(progress.thinkingMs > 0 || progress.thoughtText.length > 0) && (
            <div className="px-4 py-2.5">
              <button
                type="button"
                onClick={() => setThoughtExpanded((v) => !v)}
                className="w-full flex items-center justify-between gap-2 text-xs text-[#334155] hover:text-[#111827]"
              >
                <span className="flex items-center gap-2 font-medium">
                  <Brain className="h-3.5 w-3.5 text-[#1E40AF] shrink-0" />
                  <span>
                    {progress.phase === 'thinking' ? 'Thinking' : 'Thought'} for{' '}
                    <span className="font-mono tabular-nums">
                      {formatDuration(progress.thinkingMs)}
                    </span>
                  </span>
                </span>
                {thoughtExpanded ? (
                  <ChevronUp className="h-3.5 w-3.5 text-[#94A3B8]" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5 text-[#94A3B8]" />
                )}
              </button>
              {thoughtExpanded && progress.thoughtText && (
                <p className="mt-2 pl-5 text-[11px] leading-relaxed text-[#525B6C] whitespace-pre-wrap max-h-28 overflow-y-auto">
                  {progress.thoughtText}
                </p>
              )}
            </div>
          )}

          {/* Streamed Slides List (matching AI Studio's live file list style) */}
          {progress.outputItems.length > 0 && (
            <div className="px-4 py-2.5">
              <button
                type="button"
                onClick={() => setSlidesExpanded((v) => !v)}
                className="w-full flex items-center justify-between gap-2 text-xs text-[#334155] hover:text-[#111827]"
              >
                <span className="flex items-center gap-2 font-medium tabular-nums">
                  <FileText className="h-3.5 w-3.5 text-[#525B6C] shrink-0" />
                  <span>
                    Drafted {progress.outputItems.length} slide
                    {progress.outputItems.length === 1 ? '' : 's'}
                  </span>
                </span>
                {slidesExpanded ? (
                  <ChevronUp className="h-3.5 w-3.5 text-[#94A3B8]" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5 text-[#94A3B8]" />
                )}
              </button>

              {slidesExpanded && (
                <ul className="mt-2 pl-5 space-y-1 max-h-36 overflow-y-auto">
                  {progress.outputItems.map((title, idx) => (
                    <li
                      key={`${idx}-${title}`}
                      className="flex items-center gap-2 text-[11px] font-mono text-[#525B6C]"
                    >
                      <span className="text-[#94A3B8] tabular-nums w-4 shrink-0">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="truncate">{title}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
