import type { CSSProperties, PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import { useRef, useState } from 'react';

export interface RegionOffset {
  dx: number;
  dy: number;
}

interface MovableRegionProps {
  id: string;
  label: string;
  offsets?: Record<string, RegionOffset>;
  moveMode: boolean;
  selectedId: string | null;
  onSelect?: (id: string | null) => void;
  onCommitOffset?: (id: string, next: RegionOffset) => void;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}

const clampPct = (v: number) => Math.max(-42, Math.min(42, Math.round(v * 10) / 10));
const snapZero = (v: number) => (Math.abs(v) < 0.6 ? 0 : v);

export default function MovableRegion({
  id,
  label,
  offsets,
  moveMode,
  selectedId,
  onSelect,
  onCommitOffset,
  className = '',
  style,
  children,
}: MovableRegionProps) {
  const saved = offsets?.[id] ?? { dx: 0, dy: 0 };
  const [live, setLive] = useState<RegionOffset | null>(null);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    origDx: number;
    origDy: number;
    canvasW: number;
    canvasH: number;
  } | null>(null);

  const cur = live ?? saved;
  const tx = (cur.dx / 100) * 920;
  const ty = (cur.dy / 100) * 517.5;
  const isSelected = moveMode && selectedId === id;
  const isMoved = Math.abs(cur.dx) > 0.05 || Math.abs(cur.dy) > 0.05;

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!moveMode) return;
    e.preventDefault();
    e.stopPropagation();
    onSelect?.(id);

    const rootEl = e.currentTarget.closest('.slide-canvas-root') as HTMLElement | null;
    const rect = rootEl?.getBoundingClientRect();
    const canvasW = rect?.width && rect.width > 40 ? rect.width : 920;
    const canvasH = rect?.height && rect.height > 40 ? rect.height : 517.5;

    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origDx: saved.dx,
      origDy: saved.dy,
      canvasW,
      canvasH,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d) return;
    const deltaDx = ((e.clientX - d.startX) / d.canvasW) * 100;
    const deltaDy = ((e.clientY - d.startY) / d.canvasH) * 100;
    setLive({
      dx: snapZero(clampPct(d.origDx + deltaDx)),
      dy: snapZero(clampPct(d.origDy + deltaDy)),
    });
  };

  const finishDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d) return;
    dragRef.current = null;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    const deltaDx = ((e.clientX - d.startX) / d.canvasW) * 100;
    const deltaDy = ((e.clientY - d.startY) / d.canvasH) * 100;
    const next: RegionOffset = {
      dx: snapZero(clampPct(d.origDx + deltaDx)),
      dy: snapZero(clampPct(d.origDy + deltaDy)),
    };
    setLive(null);
    if (Math.abs(next.dx - saved.dx) > 0.05 || Math.abs(next.dy - saved.dy) > 0.05) {
      onCommitOffset?.(id, next);
    }
  };

  const mergedTransform =
    tx !== 0 || ty !== 0
      ? `translate(${Math.round(tx * 10) / 10}px, ${Math.round(ty * 10) / 10}px)${
          style?.transform ? ` ${style.transform}` : ''
        }`
      : style?.transform;

  return (
    <div
      data-region-id={id}
      className={`relative ${className}`}
      style={{
        ...style,
        transform: mergedTransform,
        zIndex: isSelected ? 25 : isMoved ? 12 : style?.zIndex,
      }}
    >
      {children}
      {moveMode && (
        <div
          role="button"
          tabIndex={0}
          aria-label={`Move ${label}`}
          title={`Drag to move ${label}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishDrag}
          onPointerCancel={finishDrag}
          onClick={(e) => {
            e.stopPropagation();
            onSelect?.(id);
          }}
          className={`absolute -inset-1 z-30 cursor-move rounded-[5px] transition-shadow touch-none select-none ${
            isSelected
              ? 'ring-2 ring-[#2563EB] bg-[#2563EB]/[0.05]'
              : 'hover:outline hover:outline-[1.5px] hover:outline-dashed hover:outline-[#3B82F6]/80'
          }`}
        >
          {isSelected && (
            <>
              <span className="pointer-events-none absolute -top-1 -left-1 h-2.5 w-2.5 rounded-[2px] bg-white border-[1.5px] border-[#2563EB]" />
              <span className="pointer-events-none absolute -top-1 -right-1 h-2.5 w-2.5 rounded-[2px] bg-white border-[1.5px] border-[#2563EB]" />
              <span className="pointer-events-none absolute -bottom-1 -left-1 h-2.5 w-2.5 rounded-[2px] bg-white border-[1.5px] border-[#2563EB]" />
              <span className="pointer-events-none absolute -bottom-1 -right-1 h-2.5 w-2.5 rounded-[2px] bg-white border-[1.5px] border-[#2563EB]" />
              <span className="pointer-events-none absolute -top-5 left-0 px-1.5 py-0.5 rounded bg-[#2563EB] text-white text-[9.5px] font-semibold whitespace-nowrap tabular-nums shadow-xs">
                {label}
                {isMoved
                  ? ` · ${cur.dx >= 0 ? '+' : ''}${cur.dx.toFixed(1)}%, ${cur.dy >= 0 ? '+' : ''}${cur.dy.toFixed(1)}%`
                  : ''}
              </span>
            </>
          )}
        </div>
      )}
    </div>
  );
}
