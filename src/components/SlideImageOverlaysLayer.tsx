import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  MapPin,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { ImageFilterMode, SlideImageOverlay } from '../types/deck';
import { enhanceImageDataUrl, getImageFilterCss } from '../utils/imageEnhance';

interface SlideImageOverlaysLayerProps {
  overlays?: SlideImageOverlay[];
  editable?: boolean;
  compact?: boolean;
  selectedOverlayId?: string | null;
  onSelectOverlay?: (id: string | null) => void;
  onChangeOverlays?: (next: SlideImageOverlay[]) => void;
  onConvertToLabeledMap?: (overlay: SlideImageOverlay) => void;
}

const FILTER_CYCLE: ImageFilterMode[] = ['original', 'clean', 'bw', 'high-contrast'];
const FILTER_SHORT: Record<ImageFilterMode, string> = {
  original: 'Raw',
  clean: 'Clean',
  bw: 'B&W',
  'high-contrast': 'Vivid',
};

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

export default function SlideImageOverlaysLayer({
  overlays = [],
  editable = false,
  compact = false,
  selectedOverlayId = null,
  onSelectOverlay,
  onChangeOverlays,
  onConvertToLabeledMap,
}: SlideImageOverlaysLayerProps) {
  const layerRef = useRef<HTMLDivElement>(null);
  const [enhancedMap, setEnhancedMap] = useState<Record<string, string>>({});
  const [snapGuides, setSnapGuides] = useState<{ cx: boolean; cy: boolean }>({
    cx: false,
    cy: false,
  });

  const dragRef = useRef<{
    mode: 'move' | 'nw' | 'ne' | 'sw' | 'se';
    id: string;
    startClientX: number;
    startClientY: number;
    orig: SlideImageOverlay;
  } | null>(null);

  // Enhance overlay images client-side when a scan filter is active
  useEffect(() => {
    if (compact || overlays.length === 0) return;
    let active = true;
    overlays.forEach((ov) => {
      const filter = ov.filter || 'original';
      if (filter === 'original') return;
      const cacheKey = `${ov.id}:${filter}:${ov.dataUrl.length}`;
      if (enhancedMap[cacheKey]) return;
      enhanceImageDataUrl(ov.dataUrl, filter)
        .then((out) => {
          if (active) {
            setEnhancedMap((prev) => ({ ...prev, [cacheKey]: out }));
          }
        })
        .catch(() => {
          // fallback handled cleanly via raw dataUrl
        });
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [overlays, compact]);

  if (!overlays || overlays.length === 0) return null;

  const updateOverlay = (id: string, patch: Partial<SlideImageOverlay>) => {
    if (!onChangeOverlays) return;
    onChangeOverlays(overlays.map((o) => (o.id === id ? { ...o, ...patch } : o)));
  };

  const duplicateOverlay = (ov: SlideImageOverlay) => {
    if (!onChangeOverlays) return;
    const copy: SlideImageOverlay = {
      ...ov,
      id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      x: clamp(ov.x + 3, 2, 92 - ov.width),
      y: clamp(ov.y + 3, 2, 92 - ov.height),
    };
    onChangeOverlays([...overlays, copy]);
    onSelectOverlay?.(copy.id);
  };

  const deleteOverlay = (id: string) => {
    if (!onChangeOverlays) return;
    onChangeOverlays(overlays.filter((o) => o.id !== id));
    if (selectedOverlayId === id) onSelectOverlay?.(null);
  };

  const reorderOverlay = (id: string, dir: 'front' | 'back') => {
    if (!onChangeOverlays) return;
    const idx = overlays.findIndex((o) => o.id === id);
    if (idx === -1) return;
    const target = overlays[idx];
    const rest = overlays.filter((o) => o.id !== id);
    onChangeOverlays(dir === 'front' ? [...rest, target] : [target, ...rest]);
  };

  const cycleFilter = (ov: SlideImageOverlay) => {
    const cur = ov.filter || 'original';
    const next = FILTER_CYCLE[(FILTER_CYCLE.indexOf(cur) + 1) % FILTER_CYCLE.length];
    updateOverlay(ov.id, { filter: next });
  };

  const startDrag = (
    e: React.PointerEvent<HTMLElement>,
    mode: 'move' | 'nw' | 'ne' | 'sw' | 'se',
    ov: SlideImageOverlay,
  ) => {
    if (!editable || !onChangeOverlays) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    onSelectOverlay?.(ov.id);
    dragRef.current = {
      mode,
      id: ov.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      orig: { ...ov },
    };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    const rect = layerRef.current?.getBoundingClientRect();
    if (!drag || !rect || !onChangeOverlays) return;
    e.stopPropagation();

    const dxPct = ((e.clientX - drag.startClientX) / rect.width) * 100;
    const dyPct = ((e.clientY - drag.startClientY) / rect.height) * 100;
    const orig = drag.orig;

    if (drag.mode === 'move') {
      let nx = clamp(orig.x + dxPct, -5, 100 - orig.width + 5);
      let ny = clamp(orig.y + dyPct, -5, 100 - orig.height + 5);

      // Smart center snap guides
      const centerX = nx + orig.width / 2;
      const centerY = ny + orig.height / 2;
      let snapX = false;
      let snapY = false;
      if (Math.abs(centerX - 50) < 1.3) {
        nx = 50 - orig.width / 2;
        snapX = true;
      }
      if (Math.abs(centerY - 50) < 1.3) {
        ny = 50 - orig.height / 2;
        snapY = true;
      }
      setSnapGuides({ cx: snapX, cy: snapY });
      updateOverlay(drag.id, {
        x: Math.round(nx * 10) / 10,
        y: Math.round(ny * 10) / 10,
      });
      return;
    }

    // 4-corner resize keeping aspect ratio when fit !== 'cover'
    setSnapGuides({ cx: false, cy: false });
    const aspectSlide = 16 / 9; // slide width / height
    const natAspect = orig.naturalAspect || (orig.width * aspectSlide) / Math.max(1, orig.height);
    const keepRatio = orig.fit !== 'cover';

    let newX = orig.x;
    let newY = orig.y;
    let newW = orig.width;
    let newH = orig.height;

    if (drag.mode === 'se') {
      newW = clamp(orig.width + dxPct, 6, 98 - orig.x);
      newH = keepRatio ? (newW * aspectSlide) / natAspect : clamp(orig.height + dyPct, 6, 98 - orig.y);
    } else if (drag.mode === 'sw') {
      const right = orig.x + orig.width;
      newW = clamp(orig.width - dxPct, 6, right);
      newX = right - newW;
      newH = keepRatio ? (newW * aspectSlide) / natAspect : clamp(orig.height + dyPct, 6, 98 - orig.y);
    } else if (drag.mode === 'ne') {
      const bottom = orig.y + orig.height;
      newW = clamp(orig.width + dxPct, 6, 98 - orig.x);
      newH = keepRatio ? (newW * aspectSlide) / natAspect : clamp(orig.height - dyPct, 6, bottom);
      newY = bottom - newH;
    } else if (drag.mode === 'nw') {
      const right = orig.x + orig.width;
      const bottom = orig.y + orig.height;
      newW = clamp(orig.width - dxPct, 6, right);
      newH = keepRatio ? (newW * aspectSlide) / natAspect : clamp(orig.height - dyPct, 6, bottom);
      newX = right - newW;
      newY = bottom - newH;
    }

    updateOverlay(drag.id, {
      x: Math.round(clamp(newX, 0, 96) * 10) / 10,
      y: Math.round(clamp(newY, 0, 96) * 10) / 10,
      width: Math.round(clamp(newW, 6, 100) * 10) / 10,
      height: Math.round(clamp(newH, 6, 100) * 10) / 10,
    });
  };

  const onPointerUp = (e: React.PointerEvent<HTMLElement>) => {
    if (dragRef.current) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      dragRef.current = null;
      setSnapGuides({ cx: false, cy: false });
    }
  };

  return (
    <div
      ref={layerRef}
      className="absolute inset-0 pointer-events-none"
      style={{ zIndex: 28 }}
    >
      {/* Smart Center Snap Guides */}
      {editable && !compact && snapGuides.cx && (
        <div
          className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-px pointer-events-none"
          style={{ borderLeft: '1.5px dashed #2563EB', zIndex: 45 }}
        />
      )}
      {editable && !compact && snapGuides.cy && (
        <div
          className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-px pointer-events-none"
          style={{ borderTop: '1.5px dashed #2563EB', zIndex: 45 }}
        />
      )}

      {overlays.map((ov, idx) => {
        const filter = ov.filter || 'original';
        const cacheKey = `${ov.id}:${filter}:${ov.dataUrl.length}`;
        const displaySrc =
          filter !== 'original' && !compact && enhancedMap[cacheKey]
            ? enhancedMap[cacheKey]
            : ov.dataUrl;
        const cssFilter =
          filter !== 'original' && (compact || !enhancedMap[cacheKey])
            ? getImageFilterCss(filter)
            : undefined;
        const isSelected = editable && !compact && selectedOverlayId === ov.id;
        const radius = ov.borderRadius ?? 6;

        return (
          <div
            key={ov.id}
            data-overlay-id={ov.id}
            onPointerDown={(e) => startDrag(e, 'move', ov)}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onClick={(e) => {
              if (editable && !compact) {
                e.stopPropagation();
                onSelectOverlay?.(ov.id);
              }
            }}
            className={`absolute group ${
              editable && !compact
                ? 'pointer-events-auto cursor-move'
                : 'pointer-events-none'
            }`}
            style={{
              left: `${ov.x}%`,
              top: `${ov.y}%`,
              width: `${ov.width}%`,
              height: `${ov.height}%`,
              opacity: ov.opacity ?? 1,
              zIndex: isSelected ? 40 : 28 + idx,
            }}
          >
            {/* Image Container */}
            <div
              className="w-full h-full overflow-hidden flex flex-col"
              style={{
                borderRadius: `${compact ? Math.min(3, radius) : radius}px`,
                boxShadow: ov.shadow
                  ? '0 10px 24px -6px rgba(15, 23, 42, 0.28)'
                  : undefined,
                border: ov.border ? '1.5px solid rgba(15, 23, 42, 0.22)' : undefined,
                outline: isSelected
                  ? '2px solid #2563EB'
                  : editable && !compact
                    ? '1px dashed transparent'
                    : undefined,
                outlineOffset: '2px',
              }}
            >
              <img
                src={displaySrc}
                alt={ov.caption || ov.name || 'Inserted slide image'}
                draggable={false}
                className="w-full flex-1 min-h-0 select-none"
                style={{
                  objectFit: ov.fit === 'cover' ? 'cover' : 'contain',
                  filter: cssFilter,
                }}
              />
              {ov.caption && !compact && (
                <div className="px-2 py-0.5 text-[10px] text-center bg-white/92 text-slate-800 border-t border-slate-200 truncate">
                  {ov.caption}
                </div>
              )}
            </div>

            {/* Selected Resize Handles & Floating Quick Toolbar */}
            {isSelected && (
              <>
                {(['nw', 'ne', 'sw', 'se'] as const).map((corner) => (
                  <div
                    key={corner}
                    onPointerDown={(e) => startDrag(e, corner, ov)}
                    onPointerMove={onPointerMove}
                    onPointerUp={onPointerUp}
                    className="absolute w-3 h-3 rounded-full bg-white border-2 border-[#2563EB] shadow-sm"
                    style={{
                      top: corner.startsWith('n') ? '-6px' : undefined,
                      bottom: corner.startsWith('s') ? '-6px' : undefined,
                      left: corner.endsWith('w') ? '-6px' : undefined,
                      right: corner.endsWith('e') ? '-6px' : undefined,
                      cursor:
                        corner === 'nw' || corner === 'se'
                          ? 'nwse-resize'
                          : 'nesw-resize',
                    }}
                  />
                ))}

                {/* Floating action bar */}
                <div
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => e.stopPropagation()}
                  className="absolute -top-9 left-1/2 -translate-x-1/2 flex items-center gap-0.5 px-1.5 py-1 rounded-md bg-slate-900 text-white shadow-lg whitespace-nowrap text-[10px] font-medium"
                  style={{ zIndex: 50 }}
                >
                  <button
                    type="button"
                    onClick={() => cycleFilter(ov)}
                    className="px-1.5 py-0.5 rounded hover:bg-slate-700 flex items-center gap-1"
                    title="Cycle scan enhancement filter"
                  >
                    <Sparkles className="w-3 h-3 text-amber-300" />
                    {FILTER_SHORT[filter]}
                  </button>
                  {onConvertToLabeledMap && (
                    <button
                      type="button"
                      onClick={() => onConvertToLabeledMap(ov)}
                      className="px-1.5 py-0.5 rounded bg-[#2563EB] hover:bg-[#1D4ED8] flex items-center gap-1"
                      title="Convert to Labeled Map slide & auto-detect labels"
                    >
                      <MapPin className="w-3 h-3" />
                      Auto-Label
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => reorderOverlay(ov.id, 'front')}
                    className="p-1 rounded hover:bg-slate-700"
                    title="Bring to front"
                  >
                    <ArrowUp className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => reorderOverlay(ov.id, 'back')}
                    className="p-1 rounded hover:bg-slate-700"
                    title="Send to back"
                  >
                    <ArrowDown className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => duplicateOverlay(ov)}
                    className="p-1 rounded hover:bg-slate-700"
                    title="Duplicate image"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteOverlay(ov.id)}
                    className="p-1 rounded hover:bg-red-600 text-red-300 hover:text-white"
                    title="Remove image"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
