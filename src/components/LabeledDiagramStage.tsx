import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  DiagramArrow,
  DiagramPin,
  ImageFilterMode,
  LabeledDiagramData,
  Slide,
} from '../types/deck';
import { enhanceImageDataUrl, getImageFilterCss } from '../utils/imageEnhance';
import { ResolvedSlideTheme } from '../utils/themeTokens';

function isHexDark(hex: string): boolean {
  const clean = (hex || '').replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return false;
  return 0.299 * r + 0.587 * g + 0.114 * b < 128;
}

interface LabeledDiagramStageProps {
  slide: Slide;
  theme: ResolvedSlideTheme;
  fontScale?: number;
  compact?: boolean;
  editable?: boolean;
  addPinMode?: boolean;
  selectedPinId?: string | null;
  onSelectPin?: (pinId: string | null) => void;
  onUpdateSlide?: (patch: Partial<Slide>) => void;
  showLabelsOverride?: boolean;
}

const DEFAULT_PIN_COLORS = [
  '#DC2626',
  '#2563EB',
  '#059669',
  '#D97706',
  '#7C3AED',
  '#0891B2',
  '#BE185D',
  '#4F46E5',
];

function clampPct(v: number, min = 2, max = 98): number {
  return Math.max(min, Math.min(max, v));
}

function getLabelCenter(pin: DiagramPin): { lx: number; ly: number } {
  if (typeof pin.labelX === 'number' && typeof pin.labelY === 'number') {
    return { lx: clampPct(pin.labelX, 8, 92), ly: clampPct(pin.labelY, 6, 94) };
  }
  const onLeft = pin.x < 50;
  return {
    lx: onLeft ? 13 : 87,
    ly: clampPct(pin.y, 10, 90),
  };
}

/**
 * Helper to spread callout labels neatly down the left and right margins
 * sorted by anchor Y position so leader lines never cross awkwardly.
 */
export function autoSpreadDiagramPins(pins: DiagramPin[]): DiagramPin[] {
  const leftPins = pins
    .filter((p) => p.x < 50)
    .sort((a, b) => a.y - b.y);
  const rightPins = pins
    .filter((p) => p.x >= 50)
    .sort((a, b) => a.y - b.y);

  const updates = new Map<string, { labelX: number; labelY: number }>();

  const distribute = (list: DiagramPin[], labelX: number) => {
    const n = list.length;
    if (n === 0) return;
    const minY = 11;
    const maxY = 89;
    const step = n === 1 ? 0 : (maxY - minY) / (n - 1);
    list.forEach((p, idx) => {
      updates.set(p.id, {
        labelX,
        labelY: n === 1 ? 50 : Math.round((minY + idx * step) * 10) / 10,
      });
    });
  };

  distribute(leftPins, 12.5);
  distribute(rightPins, 87.5);

  return pins.map((p) => {
    const u = updates.get(p.id);
    return u ? { ...p, labelX: u.labelX, labelY: u.labelY } : p;
  });
}

export default function LabeledDiagramStage({
  slide,
  theme,
  fontScale = 1,
  compact = false,
  editable = false,
  addPinMode = false,
  selectedPinId = null,
  onSelectPin,
  onUpdateSlide,
  showLabelsOverride,
}: LabeledDiagramStageProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [enhancedUrl, setEnhancedUrl] = useState<string | undefined>(slide.imageDataUrl);
  const [isEnhancing, setIsEnhancing] = useState(false);

  const dragRef = useRef<{
    type: 'pin' | 'label';
    pinId: string;
    startX: number;
    startY: number;
    moved: boolean;
  } | null>(null);

  const diagram: LabeledDiagramData = useMemo(
    () =>
      slide.diagramData || {
        diagramType: 'map',
        backgroundMode: slide.imageDataUrl ? 'hybrid' : 'vector',
        showLabels: true,
        showPinNumbers: true,
        showLeaderLines: true,
        showLegend: false,
        imageFilter: 'clean',
        pins: [],
        arrows: [],
        legend: [],
      },
    [slide.diagramData, slide.imageDataUrl],
  );

  const pins = diagram.pins || [];
  const arrows: DiagramArrow[] = diagram.arrows || [];
  const legend = diagram.legend || [];
  const hasImage = Boolean(slide.imageDataUrl);
  const backgroundMode = diagram.backgroundMode || (hasImage ? 'hybrid' : 'vector');
  const imageFilter: ImageFilterMode = diagram.imageFilter || 'clean';
  const showLabels =
    typeof showLabelsOverride === 'boolean'
      ? showLabelsOverride
      : diagram.showLabels !== false;
  const showPinNumbers = diagram.showPinNumbers !== false;
  const showLeaderLines = diagram.showLeaderLines !== false;
  const showLegend = diagram.showLegend !== false && legend.length > 0;

  useEffect(() => {
    let active = true;
    const raw = slide.imageDataUrl;
    if (!raw) {
      setEnhancedUrl(undefined);
      setIsEnhancing(false);
      return;
    }
    if (compact || imageFilter === 'original' || backgroundMode === 'vector') {
      setEnhancedUrl(raw);
      setIsEnhancing(false);
      return;
    }
    setIsEnhancing(true);
    enhanceImageDataUrl(raw, imageFilter)
      .then((res) => {
        if (active) {
          setEnhancedUrl(res);
          setIsEnhancing(false);
        }
      })
      .catch(() => {
        if (active) {
          setEnhancedUrl(raw);
          setIsEnhancing(false);
        }
      });
    return () => {
      active = false;
    };
  }, [slide.imageDataUrl, imageFilter, compact, backgroundMode]);

  const toPct = (clientX: number, clientY: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return { x: 50, y: 50 };
    return {
      x: Math.round(clampPct(((clientX - rect.left) / rect.width) * 100, 2, 98) * 10) / 10,
      y: Math.round(clampPct(((clientY - rect.top) / rect.height) * 100, 2, 98) * 10) / 10,
    };
  };

  const updateDiagram = (patch: Partial<LabeledDiagramData>) => {
    if (!onUpdateSlide) return;
    onUpdateSlide({
      diagramData: {
        ...diagram,
        ...patch,
      },
    });
  };

  const handleStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!editable || !onUpdateSlide) return;
    if (addPinMode) {
      e.stopPropagation();
      const { x, y } = toPct(e.clientX, e.clientY);
      const nextNum = pins.length > 0 ? Math.max(...pins.map((p) => p.number || 0)) + 1 : 1;
      const onLeft = x < 50;
      const newPin: DiagramPin = {
        id: `pin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        number: nextNum,
        x,
        y,
        labelX: onLeft ? 13 : 87,
        labelY: clampPct(y, 12, 88),
        label: `Label ${nextNum}`,
        color: DEFAULT_PIN_COLORS[(nextNum - 1) % DEFAULT_PIN_COLORS.length],
        showLeader: true,
      };
      updateDiagram({ pins: [...pins, newPin], showLabels: true });
      onSelectPin?.(newPin.id);
      return;
    }
    onSelectPin?.(null);
  };

  const handlePointerDownItem = (
    e: React.PointerEvent<HTMLElement>,
    type: 'pin' | 'label',
    pinId: string,
  ) => {
    if (!editable || !onUpdateSlide || addPinMode) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    onSelectPin?.(pinId);
    dragRef.current = {
      type,
      pinId,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
    };
  };

  const handlePointerMoveItem = (e: React.PointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag || !editable || !onUpdateSlide) return;
    if (
      !drag.moved &&
      Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 2
    ) {
      return;
    }
    drag.moved = true;
    e.stopPropagation();
    const { x, y } = toPct(e.clientX, e.clientY);
    const nextPins = pins.map((p) => {
      if (p.id !== drag.pinId) return p;
      if (drag.type === 'pin') {
        return { ...p, x, y };
      }
      return {
        ...p,
        labelX: clampPct(x, 8, 92),
        labelY: clampPct(y, 7, 93),
      };
    });
    updateDiagram({ pins: nextPins });
  };

  const handlePointerUpItem = (e: React.PointerEvent<HTMLElement>) => {
    if (dragRef.current) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      dragRef.current = null;
    }
  };

  const showImageLayer = hasImage && backgroundMode !== 'vector';
  const showBlueprintGrid = !hasImage || backgroundMode === 'vector';
  const cssFilterFallback =
    compact || isEnhancing ? getImageFilterCss(imageFilter) : undefined;

  const pinSize = compact ? 10 : Math.round(19 * Math.max(0.85, Math.min(1.15, fontScale)));
  const calloutFontSize = compact
    ? 6.5
    : Math.max(9.5, Math.min(13.5, 11.2 * fontScale));
  const detailFontSize = compact ? 5 : Math.max(8, Math.min(10.5, 9 * fontScale));

  const isDark = theme.isBookend || isHexDark(theme.bg);

  const stageBg =
    showImageLayer
      ? '#FFFFFF'
      : isDark
        ? 'rgba(255,255,255,0.03)'
        : '#F8FAFC';

  const cardBg = isDark ? 'rgba(15, 23, 42, 0.94)' : 'rgba(255, 255, 255, 0.96)';
  const cardBorder = isDark ? 'rgba(255,255,255,0.2)' : 'rgba(15,23,42,0.16)';
  const cardText = isDark ? '#F8FAFC' : '#0F172A';
  const cardMuted = isDark ? '#CBD5E1' : '#475569';

  return (
    <div className="flex flex-col w-full h-full min-h-0">
      <div
        ref={stageRef}
        onClick={handleStageClick}
        className={`relative flex-1 min-h-0 w-full rounded-xl overflow-hidden select-none border ${
          addPinMode ? 'cursor-crosshair ring-2 ring-[#2563EB]/60' : ''
        }`}
        style={{
          backgroundColor: stageBg,
          borderColor: theme.surfaceBorder,
        }}
      >
        {/* Vector Blueprint Grid */}
        {showBlueprintGrid && (
          <svg
            className="absolute inset-0 w-full h-full pointer-events-none"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
          >
            <defs>
              <pattern
                id={`diag-grid-${slide.id}`}
                width="5"
                height="5"
                patternUnits="userSpaceOnUse"
              >
                <path
                  d="M 5 0 L 0 0 0 5"
                  fill="none"
                  stroke={isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.06)'}
                  strokeWidth="0.2"
                />
              </pattern>
            </defs>
            <rect width="100" height="100" fill={`url(#diag-grid-${slide.id})`} />
            {pins.length === 0 && !compact && (
              <g>
                <text
                  x="50"
                  y="48"
                  textAnchor="middle"
                  fill={theme.textMuted}
                  fontSize="2.8"
                  fontFamily="Inter, sans-serif"
                >
                  Upload a handwritten map or diagram in the inspector
                </text>
                <text
                  x="50"
                  y="54"
                  textAnchor="middle"
                  fill={theme.textMuted}
                  fontSize="2.1"
                  fontFamily="Inter, sans-serif"
                >
                  then click Auto-Label Map or Add Pin to annotate
                </text>
              </g>
            )}
          </svg>
        )}

        {/* Base Map / Handwritten Diagram Image */}
        {showImageLayer && enhancedUrl && (
          <img
            src={enhancedUrl}
            alt={slide.imageLabel || slide.title || 'Labeled diagram'}
            draggable={false}
            className="absolute inset-0 w-full h-full object-contain pointer-events-none"
            style={{
              filter: cssFilterFallback,
              padding: showLabels && backgroundMode === 'hybrid' ? '2% 16%' : '1%',
            }}
          />
        )}

        {/* SVG Overlay: Directional Arrows + Leader Lines */}
        <svg
          className="absolute inset-0 w-full h-full pointer-events-none"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
        >
          <defs>
            {arrows.map((arrow) => {
              const color = arrow.color || theme.slideAccent || '#DC2626';
              return (
                <marker
                  key={`mk-${arrow.id}`}
                  id={`arrow-${slide.id}-${arrow.id}`}
                  markerWidth="6"
                  markerHeight="6"
                  refX="5"
                  refY="3"
                  orient="auto"
                >
                  <path d="M0,0.6 L5.5,3 L0,5.4 z" fill={color} />
                </marker>
              );
            })}
          </defs>

          {/* Optional Shapes / Regions */}
          {(diagram.shapes || []).map((shape) => {
            const fill = shape.fill || `${theme.slideAccent}22`;
            const stroke = shape.stroke || theme.slideAccent;
            if (shape.kind === 'ellipse') {
              return (
                <ellipse
                  key={shape.id}
                  cx={shape.x}
                  cy={shape.y}
                  rx={(shape.width || 12) / 2}
                  ry={(shape.height || 10) / 2}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth="0.35"
                />
              );
            }
            if (shape.kind === 'box') {
              return (
                <rect
                  key={shape.id}
                  x={shape.x}
                  y={shape.y}
                  width={shape.width || 14}
                  height={shape.height || 10}
                  rx="0.8"
                  fill={fill}
                  stroke={stroke}
                  strokeWidth="0.35"
                />
              );
            }
            return null;
          })}

          {/* Arrows */}
          {arrows.map((arrow) => {
            const color = arrow.color || theme.slideAccent || '#DC2626';
            const midX = (arrow.fromX + arrow.toX) / 2;
            const midY = (arrow.fromY + arrow.toY) / 2;
            return (
              <g key={arrow.id}>
                <line
                  x1={arrow.fromX}
                  y1={arrow.fromY}
                  x2={arrow.toX}
                  y2={arrow.toY}
                  stroke={color}
                  strokeWidth={compact ? 0.55 : 0.48}
                  strokeDasharray={arrow.dashed ? '1.2 0.8' : undefined}
                  markerEnd={`url(#arrow-${slide.id}-${arrow.id})`}
                />
                {arrow.label && !compact && (
                  <text
                    x={midX}
                    y={midY - 1.2}
                    textAnchor="middle"
                    fill={color}
                    fontSize="1.95"
                    fontWeight="600"
                    fontFamily="Inter, Noto Sans Devanagari, sans-serif"
                    paintOrder="stroke"
                    stroke="#FFFFFF"
                    strokeWidth="0.65"
                  >
                    {arrow.label}
                  </text>
                )}
              </g>
            );
          })}

          {/* Leader lines connecting pins to label callout boxes */}
          {showLabels &&
            showLeaderLines &&
            pins.map((pin) => {
              if (pin.showLeader === false) return null;
              const { lx, ly } = getLabelCenter(pin);
              const color = pin.color || theme.slideAccent || '#2563EB';
              const isSelected = selectedPinId === pin.id;
              // Connect near edge of callout towards anchor pin
              const edgeX = lx < pin.x ? Math.min(pin.x, lx + 8.5) : Math.max(pin.x, lx - 8.5);
              return (
                <g key={`ld-${pin.id}`}>
                  <line
                    x1={pin.x}
                    y1={pin.y}
                    x2={edgeX}
                    y2={ly}
                    stroke="#FFFFFF"
                    strokeWidth={isSelected ? 0.9 : 0.65}
                    strokeOpacity="0.85"
                  />
                  <line
                    x1={pin.x}
                    y1={pin.y}
                    x2={edgeX}
                    y2={ly}
                    stroke={color}
                    strokeWidth={isSelected ? 0.55 : 0.34}
                    strokeDasharray={isSelected ? undefined : '1.0 0.55'}
                  />
                </g>
              );
            })}
        </svg>

        {/* Pins (Anchor dots / numbered badges) */}
        {pins.map((pin) => {
          const color = pin.color || theme.slideAccent || '#DC2626';
          const isSelected = selectedPinId === pin.id && editable;
          return (
            <button
              key={`pin-${pin.id}`}
              type="button"
              title={`${pin.number}. ${pin.label}${editable ? ' (drag to reposition)' : ''}`}
              onPointerDown={(e) => handlePointerDownItem(e, 'pin', pin.id)}
              onPointerMove={handlePointerMoveItem}
              onPointerUp={handlePointerUpItem}
              onClick={(e) => {
                if (editable && !addPinMode) {
                  e.stopPropagation();
                  onSelectPin?.(pin.id);
                }
              }}
              className={`absolute flex items-center justify-center rounded-full font-bold text-white shadow-sm transition-transform ${
                editable && !addPinMode ? 'cursor-grab active:cursor-grabbing hover:scale-110' : 'pointer-events-none'
              }`}
              style={{
                left: `${pin.x}%`,
                top: `${pin.y}%`,
                width: `${pinSize}px`,
                height: `${pinSize}px`,
                transform: 'translate(-50%, -50%)',
                backgroundColor: color,
                border: `${compact ? 1 : 2}px solid #FFFFFF`,
                boxShadow: isSelected
                  ? `0 0 0 3px ${color}55, 0 2px 6px rgba(0,0,0,0.28)`
                  : '0 1px 4px rgba(0,0,0,0.28)',
                fontSize: `${compact ? 6 : 10}px`,
                lineHeight: 1,
                zIndex: isSelected ? 22 : 12,
              }}
            >
              {showPinNumbers ? pin.number : ''}
            </button>
          );
        })}

        {/* Independent Draggable Callout Labels */}
        {showLabels &&
          pins.map((pin) => {
            const { lx, ly } = getLabelCenter(pin);
            const color = pin.color || theme.slideAccent || '#2563EB';
            const isSelected = selectedPinId === pin.id && editable;
            return (
              <div
                key={`lbl-${pin.id}`}
                onPointerDown={(e) => handlePointerDownItem(e, 'label', pin.id)}
                onPointerMove={handlePointerMoveItem}
                onPointerUp={handlePointerUpItem}
                onClick={(e) => {
                  if (editable && !addPinMode) {
                    e.stopPropagation();
                    onSelectPin?.(pin.id);
                  }
                }}
                className={`absolute rounded-md border shadow-sm ${
                  editable && !addPinMode
                    ? 'cursor-grab active:cursor-grabbing'
                    : 'pointer-events-none'
                }`}
                style={{
                  left: `${lx}%`,
                  top: `${ly}%`,
                  transform: 'translate(-50%, -50%)',
                  maxWidth: compact ? '22%' : '19.5%',
                  minWidth: compact ? '12%' : '10.5%',
                  padding: compact ? '1px 3px' : '4px 7px',
                  backgroundColor: cardBg,
                  borderColor: isSelected ? color : cardBorder,
                  borderWidth: isSelected ? 1.5 : 1,
                  boxShadow: isSelected
                    ? `0 0 0 2px ${color}40, 0 4px 10px rgba(0,0,0,0.16)`
                    : '0 1px 4px rgba(15,23,42,0.12)',
                  zIndex: isSelected ? 24 : 15,
                }}
              >
                <div className="flex items-start gap-1">
                  {showPinNumbers && !compact && (
                    <span
                      className="inline-flex items-center justify-center rounded-full text-white font-bold shrink-0 mt-0.5"
                      style={{
                        width: '13px',
                        height: '13px',
                        fontSize: '8.5px',
                        backgroundColor: color,
                      }}
                    >
                      {pin.number}
                    </span>
                  )}
                  <div className="min-w-0 leading-tight">
                    <div
                      className="font-semibold break-words"
                      style={{
                        color: cardText,
                        fontSize: `${calloutFontSize}px`,
                        lineHeight: 1.18,
                      }}
                    >
                      {pin.label}
                    </div>
                    {pin.detail && !compact && (
                      <div
                        className="mt-0.5 break-words"
                        style={{
                          color: cardMuted,
                          fontSize: `${detailFontSize}px`,
                          lineHeight: 1.15,
                        }}
                      >
                        {pin.detail}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}

        {/* Add-Pin Hint Banner (editor only) */}
        {addPinMode && editable && !compact && (
          <div className="absolute top-2.5 left-1/2 -translate-x-1/2 px-3 py-1 rounded-md bg-[#1D4ED8] text-white text-[11px] font-medium shadow-md pointer-events-none z-30">
            Click anywhere on the map or diagram to place Pin #{pins.length + 1}
          </div>
        )}
      </div>

      {/* Optional Legend Strip */}
      {showLegend && !compact && (
        <div
          className="mt-2 px-3 py-1.5 rounded-lg border flex flex-wrap items-center gap-x-4 gap-y-1 shrink-0"
          style={{
            backgroundColor: theme.surface,
            borderColor: theme.surfaceBorder,
          }}
        >
          <span
            className="text-[10px] font-bold uppercase tracking-wider"
            style={{ color: theme.textMuted }}
          >
            Key
          </span>
          {legend.map((item, idx) => (
            <div key={idx} className="flex items-center gap-1.5 text-[11px]">
              <span
                className="w-2.5 h-2.5 rounded-sm shrink-0"
                style={{ backgroundColor: item.color }}
              />
              <span style={{ color: theme.text }}>{item.label}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
