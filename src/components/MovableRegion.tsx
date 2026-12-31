import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { CSSProperties, PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import { ArrowUpRight, Pencil, RotateCcw } from 'lucide-react';

export interface RegionOffset {
  dx: number;
  dy: number;
}

export interface HitCandidate {
  id: string;
  label: string;
  element: HTMLElement;
}

interface LiveDragState {
  id: string;
  dx: number;
  dy: number;
}

interface MovableCanvasContextValue {
  moveMode: boolean;
  selectedId: string | null;
  hoveredId: string | null;
  liveDrag: LiveDragState | null;
  offsets?: Record<string, RegionOffset>;
  onSelect?: (id: string | null) => void;
  onCommitOffset?: (id: string, next: RegionOffset) => void;
  onSwitchToEdit?: () => void;
}

const MovableCanvasContext = createContext<MovableCanvasContextValue>({
  moveMode: false,
  selectedId: null,
  hoveredId: null,
  liveDrag: null,
});

const clampPct = (v: number) => Math.max(-55, Math.min(55, Math.round(v * 10) / 10));
const snapZero = (v: number) => (Math.abs(v) < 0.6 ? 0 : v);

/**
 * Port of visual-html-editor's runtimeHitCandidates:
 * Collects all nested [data-region-id] elements under the pointer ordered from
 * innermost leaf element (candidates[0]) outward to ancestor groups.
 */
export function getRegionHitCandidates(
  clientX: number,
  clientY: number,
  rootEl: HTMLElement | null,
): HitCandidate[] {
  if (!rootEl || typeof document === 'undefined') return [];
  const stack = document.elementsFromPoint(clientX, clientY);
  const candidates: HitCandidate[] = [];
  const seen = new Set<string>();

  for (const raw of stack) {
    if (!(raw instanceof HTMLElement)) continue;
    if (!rootEl.contains(raw)) break;
    if (raw.closest('[data-vhe-toolbar="true"], [data-overlay-id]')) {
      return [];
    }
    const regionEl = raw.closest('[data-region-id]') as HTMLElement | null;
    if (regionEl && rootEl.contains(regionEl)) {
      const id = regionEl.getAttribute('data-region-id');
      if (id && !seen.has(id)) {
        seen.add(id);
        const label = regionEl.getAttribute('data-region-label') || id;
        candidates.push({ id, label, element: regionEl });
      }
    }
  }
  return candidates;
}

interface MovableCanvasProviderProps {
  rootRef: React.RefObject<HTMLDivElement | null>;
  moveMode: boolean;
  selectedId: string | null;
  offsets?: Record<string, RegionOffset>;
  onSelect?: (id: string | null) => void;
  onCommitOffset?: (id: string, next: RegionOffset) => void;
  onSwitchToEdit?: () => void;
  children: ReactNode;
}

export function MovableCanvasProvider({
  rootRef,
  moveMode,
  selectedId,
  offsets,
  onSelect,
  onCommitOffset,
  onSwitchToEdit,
  children,
}: MovableCanvasProviderProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [liveDrag, setLiveDrag] = useState<LiveDragState | null>(null);

  useEffect(() => {
    if (!moveMode) {
      setHoveredId(null);
      setLiveDrag(null);
    }
  }, [moveMode]);

  const value = useMemo<MovableCanvasContextValue>(
    () => ({
      moveMode,
      selectedId,
      hoveredId,
      liveDrag,
      offsets,
      onSelect,
      onCommitOffset,
      onSwitchToEdit,
    }),
    [moveMode, selectedId, hoveredId, liveDrag, offsets, onSelect, onCommitOffset, onSwitchToEdit],
  );

  // Expose hover/drag updaters via window-free closure hook below
  return (
    <MovableCanvasInternalContext.Provider
      value={{ value, rootRef, setHoveredId, setLiveDrag }}
    >
      <MovableCanvasContext.Provider value={value}>
        {children}
      </MovableCanvasContext.Provider>
    </MovableCanvasInternalContext.Provider>
  );
}

interface InternalCtx {
  value: MovableCanvasContextValue;
  rootRef: React.RefObject<HTMLDivElement | null>;
  setHoveredId: React.Dispatch<React.SetStateAction<string | null>>;
  setLiveDrag: React.Dispatch<React.SetStateAction<LiveDragState | null>>;
}

const MovableCanvasInternalContext = createContext<InternalCtx | null>(null);

export function useMovableCanvasHandlers() {
  const internal = useContext(MovableCanvasInternalContext);
  const dragCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.();
    };
  }, []);

  const handlePointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (!internal || !internal.value.moveMode || internal.value.liveDrag) return;
      const root = internal.rootRef.current;
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-vhe-toolbar="true"], [data-overlay-id]')) {
        internal.setHoveredId(null);
        return;
      }
      const candidates = getRegionHitCandidates(e.clientX, e.clientY, root);
      const nextId = candidates[0]?.id ?? null;
      internal.setHoveredId((prev) => (prev === nextId ? prev : nextId));
    },
    [internal],
  );

  const handlePointerLeave = useCallback(() => {
    if (!internal || internal.value.liveDrag) return;
    internal.setHoveredId(null);
  }, [internal]);

  const handlePointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (!internal || !internal.value.moveMode || e.button !== 0) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-vhe-toolbar="true"], [data-overlay-id]')) {
        return;
      }

      const root = internal.rootRef.current;
      const candidates = getRegionHitCandidates(e.clientX, e.clientY, root);
      if (candidates.length === 0) {
        internal.value.onSelect?.(null);
        return;
      }

      // visual-html-editor hit-testing: innermost element by default; Alt+Click cycles parent layers
      let picked = candidates[0];
      if (e.altKey && internal.value.selectedId) {
        const curIdx = candidates.findIndex((c) => c.id === internal.value.selectedId);
        if (curIdx >= 0) {
          picked = candidates[(curIdx + 1) % candidates.length];
        }
      }

      e.preventDefault();
      e.stopPropagation();
      internal.value.onSelect?.(picked.id);

      const rect = root?.getBoundingClientRect();
      const canvasW = rect?.width && rect.width > 40 ? rect.width : 920;
      const canvasH = rect?.height && rect.height > 40 ? rect.height : 517.5;
      const orig = internal.value.offsets?.[picked.id] ?? { dx: 0, dy: 0 };
      const startX = e.clientX;
      const startY = e.clientY;
      let dragging = false;
      let latestOffset: RegionOffset = orig;

      dragCleanupRef.current?.();

      const onWinMove = (me: PointerEvent) => {
        const dxPx = me.clientX - startX;
        const dyPx = me.clientY - startY;
        if (!dragging && Math.hypot(dxPx, dyPx) < 4) return;
        dragging = true;
        const next: RegionOffset = {
          dx: snapZero(clampPct(orig.dx + (dxPx / canvasW) * 100)),
          dy: snapZero(clampPct(orig.dy + (dyPx / canvasH) * 100)),
        };
        latestOffset = next;
        internal.setLiveDrag({ id: picked.id, dx: next.dx, dy: next.dy });
      };

      const cleanup = () => {
        window.removeEventListener('pointermove', onWinMove, true);
        window.removeEventListener('pointerup', onWinUp, true);
        window.removeEventListener('pointercancel', onWinUp, true);
        if (dragCleanupRef.current === cleanup) dragCleanupRef.current = null;
      };

      const onWinUp = (ue: PointerEvent) => {
        cleanup();
        internal.setLiveDrag(null);
        if (ue.type === 'pointercancel' || !dragging) return;

        // Suppress synthetic trailing click from deselecting or re-triggering parent handlers
        const suppressClick = (ce: MouseEvent) => ce.stopPropagation();
        window.addEventListener('click', suppressClick, { capture: true, once: true });
        window.setTimeout(() => {
          window.removeEventListener('click', suppressClick, { capture: true });
        }, 60);

        if (
          Math.abs(latestOffset.dx - orig.dx) > 0.05 ||
          Math.abs(latestOffset.dy - orig.dy) > 0.05
        ) {
          internal.value.onCommitOffset?.(picked.id, latestOffset);
        }
      };

      dragCleanupRef.current = cleanup;
      window.addEventListener('pointermove', onWinMove, true);
      window.addEventListener('pointerup', onWinUp, true);
      window.addEventListener('pointercancel', onWinUp, true);
    },
    [internal],
  );

  const handleDoubleClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!internal || !internal.value.moveMode) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-vhe-toolbar="true"], [data-overlay-id]')) return;
      const candidates = getRegionHitCandidates(e.clientX, e.clientY, internal.rootRef.current);
      if (candidates.length > 0 && internal.value.onSwitchToEdit) {
        e.preventDefault();
        e.stopPropagation();
        internal.value.onSwitchToEdit();
      }
    },
    [internal],
  );

  return {
    onPointerMove: handlePointerMove,
    onPointerLeave: handlePointerLeave,
    onPointerDown: handlePointerDown,
    onDoubleClick: handleDoubleClick,
  };
}

interface BoxRect {
  id: string;
  label: string;
  leftPct: number;
  topPct: number;
  widthPct: number;
  heightPct: number;
  parentId: string | null;
  parentLabel: string | null;
}

function measureRegionBox(rootEl: HTMLElement | null, id: string | null): BoxRect | null {
  if (!rootEl || !id) return null;
  const target = rootEl.querySelector(`[data-region-id="${CSS.escape(id)}"]`) as HTMLElement | null;
  if (!target) return null;
  const rootRect = rootEl.getBoundingClientRect();
  if (rootRect.width < 20 || rootRect.height < 20) return null;
  const elRect = target.getBoundingClientRect();

  const parentRegion = target.parentElement?.closest('[data-region-id]') as HTMLElement | null;
  const parentId =
    parentRegion && rootEl.contains(parentRegion)
      ? parentRegion.getAttribute('data-region-id')
      : null;
  const parentLabel = parentId
    ? parentRegion?.getAttribute('data-region-label') || parentId
    : null;

  return {
    id,
    label: target.getAttribute('data-region-label') || id,
    leftPct: ((elRect.left - rootRect.left) / rootRect.width) * 100,
    topPct: ((elRect.top - rootRect.top) / rootRect.height) * 100,
    widthPct: (elRect.width / rootRect.width) * 100,
    heightPct: (elRect.height / rootRect.height) * 100,
    parentId,
    parentLabel,
  };
}

/**
 * visual-html-editor style non-clipping overlay rendered at root canvas level:
 * draws hover highlight, active selection box + 4 handles, and floating toolbar
 * with parent-layer selector, inline-edit jump, and reset button.
 */
export function VisualSelectionOverlay({ slideKey }: { slideKey: string }) {
  const internal = useContext(MovableCanvasInternalContext);
  const ctx = internal?.value;
  const rootRef = internal?.rootRef;

  const [hoveredBox, setHoveredBox] = useState<BoxRect | null>(null);
  const [selectedBox, setSelectedBox] = useState<BoxRect | null>(null);

  const remeasure = useCallback(() => {
    const root = rootRef?.current ?? null;
    if (!ctx?.moveMode || !root) {
      setHoveredBox(null);
      setSelectedBox(null);
      return;
    }
    const nextHover =
      ctx.hoveredId && ctx.hoveredId !== ctx.selectedId
        ? measureRegionBox(root, ctx.hoveredId)
        : null;
    const nextSelected = ctx.selectedId ? measureRegionBox(root, ctx.selectedId) : null;
    setHoveredBox(nextHover);
    setSelectedBox(nextSelected);
  }, [ctx?.moveMode, ctx?.hoveredId, ctx?.selectedId, rootRef]);

  useLayoutEffect(() => {
    remeasure();
  }, [remeasure, ctx?.liveDrag, ctx?.offsets, slideKey]);

  useEffect(() => {
    const root = rootRef?.current;
    if (!ctx?.moveMode || !root || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(remeasure);
    ro.observe(root);
    return () => ro.disconnect();
  }, [ctx?.moveMode, rootRef, remeasure]);

  if (!ctx?.moveMode) return null;

  const selectedOffset = selectedBox
    ? ctx.liveDrag?.id === selectedBox.id
      ? { dx: ctx.liveDrag.dx, dy: ctx.liveDrag.dy }
      : ctx.offsets?.[selectedBox.id] ?? { dx: 0, dy: 0 }
    : { dx: 0, dy: 0 };
  const isMoved =
    Math.abs(selectedOffset.dx) > 0.05 || Math.abs(selectedOffset.dy) > 0.05;

  const showToolbarBelow = selectedBox ? selectedBox.topPct < 10 : false;
  const alignToolbarRight = selectedBox ? selectedBox.leftPct > 65 : false;

  return (
    <div
      className="absolute inset-0 pointer-events-none"
      style={{ zIndex: 42 }}
      aria-hidden="true"
    >
      {/* Center home snap indicators while actively dragging */}
      {ctx.liveDrag && Math.abs(ctx.liveDrag.dx) < 0.1 && (
        <div
          className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-px pointer-events-none"
          style={{ borderLeft: '1.5px dashed #10B981' }}
        />
      )}
      {ctx.liveDrag && Math.abs(ctx.liveDrag.dy) < 0.1 && (
        <div
          className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-px pointer-events-none"
          style={{ borderTop: '1.5px dashed #10B981' }}
        />
      )}

      {/* Hovered Element Frame (deepest element under pointer) */}
      {hoveredBox && !ctx.liveDrag && (
        <div
          className="absolute rounded-[5px] pointer-events-none transition-all duration-75"
          style={{
            left: `${hoveredBox.leftPct}%`,
            top: `${hoveredBox.topPct}%`,
            width: `${hoveredBox.widthPct}%`,
            height: `${hoveredBox.heightPct}%`,
            outline: '1.5px dashed #3B82F6',
            outlineOffset: '2px',
            backgroundColor: 'rgba(59, 130, 246, 0.04)',
          }}
        >
          <span
            className={`absolute ${
              hoveredBox.topPct < 8 ? 'top-full mt-1' : '-top-5'
            } left-0 px-1.5 py-0.5 rounded bg-[#3B82F6] text-white text-[9.5px] font-semibold whitespace-nowrap shadow-xs`}
          >
            {hoveredBox.label}
          </span>
        </div>
      )}

      {/* Active Selected Element Frame + Floating Toolbar */}
      {selectedBox && (
        <div
          className="absolute rounded-[5px] pointer-events-none"
          style={{
            left: `${selectedBox.leftPct}%`,
            top: `${selectedBox.topPct}%`,
            width: `${selectedBox.widthPct}%`,
            height: `${selectedBox.heightPct}%`,
            outline: '2px solid #2563EB',
            outlineOffset: '2px',
            backgroundColor: 'rgba(37, 99, 235, 0.05)',
          }}
        >
          {/* 4 corner anchors */}
          <span className="absolute -top-1.5 -left-1.5 h-2.5 w-2.5 rounded-[2px] bg-white border-[1.5px] border-[#2563EB] shadow-xs" />
          <span className="absolute -top-1.5 -right-1.5 h-2.5 w-2.5 rounded-[2px] bg-white border-[1.5px] border-[#2563EB] shadow-xs" />
          <span className="absolute -bottom-1.5 -left-1.5 h-2.5 w-2.5 rounded-[2px] bg-white border-[1.5px] border-[#2563EB] shadow-xs" />
          <span className="absolute -bottom-1.5 -right-1.5 h-2.5 w-2.5 rounded-[2px] bg-white border-[1.5px] border-[#2563EB] shadow-xs" />

          {/* Floating visual-html-editor action toolbar */}
          <div
            data-vhe-toolbar="true"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            className={`pointer-events-auto absolute ${
              showToolbarBelow ? 'top-full mt-1.5' : '-top-7'
            } ${
              alignToolbarRight ? 'right-0' : 'left-0'
            } flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#1E293B] text-white text-[10px] font-semibold whitespace-nowrap shadow-md border border-white/10`}
          >
            <span className="text-[#93C5FD]">{selectedBox.label}</span>
            {isMoved && (
              <span className="font-mono text-[9.5px] text-white/80 tabular-nums">
                {selectedOffset.dx >= 0 ? '+' : ''}
                {selectedOffset.dx.toFixed(1)}%, {selectedOffset.dy >= 0 ? '+' : ''}
                {selectedOffset.dy.toFixed(1)}%
              </span>
            )}
            {selectedBox.parentId && (
              <button
                type="button"
                onClick={() => ctx.onSelect?.(selectedBox.parentId)}
                className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-white/10 hover:bg-[#2563EB] text-[9.5px] text-white transition-colors"
                title={`Select outer group: ${selectedBox.parentLabel} (or Alt+Click)`}
              >
                <ArrowUpRight className="w-2.5 h-2.5" />
                {selectedBox.parentLabel}
              </button>
            )}
            {ctx.onSwitchToEdit && (
              <button
                type="button"
                onClick={() => ctx.onSwitchToEdit?.()}
                className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[9.5px] text-white transition-colors"
                title="Switch to Edit Text (or double-click element)"
              >
                <Pencil className="w-2.5 h-2.5" />
                Edit
              </button>
            )}
            {isMoved && (
              <button
                type="button"
                onClick={() => ctx.onCommitOffset?.(selectedBox.id, { dx: 0, dy: 0 })}
                className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-rose-500/20 hover:bg-rose-500 text-rose-200 hover:text-white text-[9.5px] transition-colors"
                title="Reset element position"
              >
                <RotateCcw className="w-2.5 h-2.5" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

interface MovableRegionProps {
  id: string;
  label: string;
  offsets?: Record<string, RegionOffset>;
  moveMode?: boolean;
  selectedId?: string | null;
  onSelect?: (id: string | null) => void;
  onCommitOffset?: (id: string, next: RegionOffset) => void;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}

export default function MovableRegion({
  id,
  label,
  offsets: propOffsets,
  moveMode: propMoveMode,
  selectedId: propSelectedId,
  className = '',
  style,
  children,
}: MovableRegionProps) {
  const ctx = useContext(MovableCanvasContext);
  const moveMode = propMoveMode ?? ctx.moveMode;
  const selectedId = propSelectedId ?? ctx.selectedId;
  const offsets = propOffsets ?? ctx.offsets;

  const saved = offsets?.[id] ?? { dx: 0, dy: 0 };
  const cur = ctx.liveDrag && ctx.liveDrag.id === id ? { dx: ctx.liveDrag.dx, dy: ctx.liveDrag.dy } : saved;
  const tx = (cur.dx / 100) * 920;
  const ty = (cur.dy / 100) * 517.5;
  const isSelected = moveMode && selectedId === id;
  const isMoved = Math.abs(cur.dx) > 0.05 || Math.abs(cur.dy) > 0.05;

  const mergedTransform =
    tx !== 0 || ty !== 0
      ? `translate(${Math.round(tx * 10) / 10}px, ${Math.round(ty * 10) / 10}px)${
          style?.transform ? ` ${style.transform}` : ''
        }`
      : style?.transform;

  return (
    <div
      data-region-id={id}
      data-region-label={label}
      className={`relative ${
        moveMode
          ? 'cursor-move select-none outline outline-1 outline-dashed outline-[#3B82F6]/20 rounded-[4px]'
          : ''
      } ${className}`}
      style={{
        ...style,
        transform: mergedTransform,
        zIndex: isSelected || ctx.liveDrag?.id === id ? 25 : isMoved ? 12 : style?.zIndex,
      }}
    >
      {children}
    </div>
  );
}
