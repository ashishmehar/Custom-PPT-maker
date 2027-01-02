import { Image as ImageIcon } from 'lucide-react';
import { useRef, useState } from 'react';
import { BrandKit, ChartData, McqOption, Slide, SlideImageOverlay } from '../types/deck';
import {
  getResolvedMcq,
  getResolvedMcqHi,
  joinInlineBilingualOption,
  normalizeCompareText,
  normalizeFontScale,
} from '../utils/mcqHelpers';
import { resolveSlideTheme } from '../utils/themeTokens';
import InlineEditText from './InlineEditText';
import LabeledDiagramStage from './LabeledDiagramStage';
import MathBlock from './MathBlock';
import MovableRegion, {
  MovableCanvasProvider,
  RegionOffset,
  useMovableCanvasHandlers,
  VisualSelectionOverlay,
} from './MovableRegion';
import SlideImageOverlaysLayer from './SlideImageOverlaysLayer';

interface SlideCanvasProps {
  slide: Slide;
  slideNumber: number;
  totalSlides: number;
  brandKit: BrandKit;
  showAnswer?: boolean;
  compact?: boolean;
  editable?: boolean;
  onUpdateSlide?: (patch: Partial<Slide>) => void;
  interactionMode?: 'edit' | 'move';
  selectedElementId?: string | null;
  onSelectElement?: (id: string | null) => void;
  selectedOverlayId?: string | null;
  onSelectOverlay?: (id: string | null) => void;
  onConvertOverlayToMap?: (overlay: SlideImageOverlay) => void;
  selectedPinId?: string | null;
  onSelectPin?: (id: string | null) => void;
  addPinMode?: boolean;
  showGrid?: boolean;
  showLabelsOverride?: boolean;
  onSwitchToEdit?: () => void;
}

/**
 * Restrained regional-craft geometric corner motif (5–9% visual prominence),
 * strictly positioned along the outer edge away from text and tables.
 */
function GeometricCornerMotif({
  color,
  variant = 'bookend',
  compact,
}: {
  color: string;
  variant?: 'bookend' | 'light';
  compact?: boolean;
}) {
  if (compact) return null;
  const opacity = variant === 'bookend' ? 0.1 : 0.065;
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 180 180"
      className="pointer-events-none absolute right-0 bottom-0 w-44 h-44 select-none"
      style={{ opacity }}
      fill="none"
    >
      <path d="M90 180L180 90V180H90Z" stroke={color} strokeWidth="1.2" />
      <path d="M118 180L180 118" stroke={color} strokeWidth="1.2" />
      <path d="M62 180L180 62" stroke={color} strokeWidth="0.9" />
      <path d="M135 135L150 120L165 135L150 150L135 135Z" stroke={color} strokeWidth="1.2" />
      <path d="M107 163L122 148L137 163L122 178L107 163Z" stroke={color} strokeWidth="1.2" />
      <path d="M150 92L162 80L174 92L162 104L150 92Z" stroke={color} strokeWidth="1.1" />
      <circle cx="150" cy="135" r="2.2" fill={color} />
      <circle cx="122" cy="163" r="2.2" fill={color} />
    </svg>
  );
}

function SlideHeader({
  kicker,
  title,
  subtitle,
  accentColor,
  textColor,
  mutedColor,
  displayFont,
  logoDataUrl,
  instituteName,
  showAccentRule,
  compact,
  fontScale = 1.1,
  editable = false,
  onUpdateSlide,
}: {
  kicker?: string;
  title: string;
  subtitle?: string;
  accentColor: string;
  textColor: string;
  mutedColor: string;
  displayFont: string;
  logoDataUrl?: string;
  instituteName: string;
  showAccentRule?: boolean;
  compact?: boolean;
  fontScale?: number;
  editable?: boolean;
  onUpdateSlide?: (patch: Partial<Slide>) => void;
}) {
  const fs = (px: number) => (compact ? undefined : `${Math.round(px * fontScale * 10) / 10}px`);
  const canEdit = Boolean(editable && !compact && onUpdateSlide);
  return (
    <div className="flex items-start justify-between gap-3 shrink-0">
      <div className="min-w-0 flex-1">
        {(kicker || canEdit) && (
          <MovableRegion id="kicker" label="Kicker">
            <InlineEditText
              as="div"
              value={kicker || ''}
              editable={canEdit}
              placeholder="Add label"
              ariaLabel="Slide label"
              onChange={(next) => onUpdateSlide?.({ kicker: next })}
              className={compact ? 'text-[5.5px] font-semibold mb-0.5' : 'font-semibold mb-1'}
              style={{ color: accentColor, fontSize: fs(12.5) }}
            />
          </MovableRegion>
        )}
        <MovableRegion id="title" label="Heading">
          <InlineEditText
            as="h3"
            value={title}
            editable={canEdit}
            multiline
            placeholder="Click to add title"
            ariaLabel="Slide title"
            onChange={(next) => onUpdateSlide?.({ title: next })}
            className={`font-bold leading-tight break-words ${compact ? 'text-[8.5px] truncate' : ''}`}
            style={{ color: textColor, fontFamily: displayFont, fontSize: fs(26) }}
          />
        </MovableRegion>
        {showAccentRule && !compact && (
          <MovableRegion id="accent" label="Accent Rule" className="w-fit">
            <div
              className="mt-2 h-[2.5px] w-10 rounded-full"
              style={{ backgroundColor: accentColor }}
            />
          </MovableRegion>
        )}
        {(subtitle || (canEdit && subtitle !== undefined && subtitle !== '')) && !compact && (
          <MovableRegion id="subtitle" label="Subtitle">
            <InlineEditText
              as="p"
              value={subtitle || ''}
              editable={canEdit}
              multiline
              placeholder="Click to add subtitle"
              ariaLabel="Slide subtitle"
              onChange={(next) => onUpdateSlide?.({ subtitle: next })}
              className="mt-1.5 leading-snug"
              style={{ color: mutedColor, fontSize: fs(14) }}
            />
          </MovableRegion>
        )}
      </div>
      {logoDataUrl && !compact && (
        <MovableRegion id="logo" label="Logo" className="shrink-0">
          <img
            src={logoDataUrl}
            alt={instituteName}
            referrerPolicy="no-referrer"
            className="h-9 w-9 object-contain shrink-0 opacity-90"
          />
        </MovableRegion>
      )}
    </div>
  );
}

function SlideChartView({
  chart,
  primary,
  accent,
  secondary,
  text,
  muted,
  border,
  surface,
  compact,
  fontScale = 1.1,
}: {
  chart: ChartData;
  primary: string;
  accent: string;
  secondary: string;
  text: string;
  muted: string;
  border: string;
  surface: string;
  compact?: boolean;
  fontScale?: number;
}) {
  const fs = (px: number) => (compact ? undefined : `${Math.round(px * fontScale * 10) / 10}px`);
  const paletteColors = [primary, accent, '#D97706', '#4F46E5', secondary, '#0E7490', '#9333EA'];
  const series = chart.series.slice(0, 8);
  const maxVal = Math.max(1, ...series.map((d) => Math.max(0, d.value)));
  const unit = chart.unit || '';

  if (chart.type === 'pie' || chart.type === 'donut') {
    const isDonut = chart.type === 'donut';
    const rawTotal = series.reduce((sum, d) => sum + Math.max(0, d.value), 0);
    const total = Math.max(1, rawTotal);
    let runningAngle = -Math.PI / 2;
    const cx = 110;
    const cy = 110;
    const r = 84;
    const slices = series.map((item, idx) => {
      const val = Math.max(0, item.value);
      const frac = val / total;
      const startAngle = runningAngle;
      const endAngle = runningAngle + frac * Math.PI * 2;
      runningAngle = endAngle;
      const x1 = cx + r * Math.cos(startAngle);
      const y1 = cy + r * Math.sin(startAngle);
      const x2 = cx + r * Math.cos(endAngle);
      const y2 = cy + r * Math.sin(endAngle);
      const largeArc = frac > 0.5 ? 1 : 0;
      const d =
        frac >= 0.999
          ? `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx - 0.01} ${cy - r} Z`
          : `M ${cx} ${cy} L ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(1)} ${y2.toFixed(1)} Z`;
      return {
        ...item,
        pct: Math.round(frac * 100),
        color: item.color || paletteColors[idx % paletteColors.length],
        d,
      };
    });

    return (
      <div
        className={`flex items-center justify-center rounded-2xl border ${
          compact ? 'gap-2 p-1.5 h-16' : 'gap-10 p-6 h-[270px]'
        }`}
        style={{ backgroundColor: surface, borderColor: border }}
      >
        <svg viewBox="0 0 220 220" className={compact ? 'h-12 w-12 shrink-0' : 'h-48 w-48 shrink-0'}>
          {slices.map((sl, i) => (
            <path key={i} d={sl.d} fill={sl.color} stroke={surface} strokeWidth="2.5" />
          ))}
          <circle cx={cx} cy={cy} r={isDonut ? '50' : '0'} fill={surface} />
          {isDonut && !compact && (
            <>
              <text
                x={cx}
                y={cy - 4}
                textAnchor="middle"
                fontSize="24"
                fontWeight="700"
                fill={text}
              >
                {Number.isInteger(rawTotal) ? rawTotal : rawTotal.toFixed(1)}
                {unit}
              </text>
              <text
                x={cx}
                y={cy + 16}
                textAnchor="middle"
                fontSize="10.5"
                fontWeight="600"
                fill={muted}
              >
                TOTAL
              </text>
            </>
          )}
        </svg>
        {!compact && (
          <div className="space-y-2.5 min-w-[200px]">
            {slices.map((sl, i) => (
              <div
                key={i}
                className="flex items-center justify-between gap-4"
                style={{ fontSize: fs(13) }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="h-3 w-3 rounded-sm shrink-0" style={{ backgroundColor: sl.color }} />
                  <span className="truncate" style={{ color: text }}>
                    {sl.label}
                  </span>
                </div>
                <span className="font-mono font-semibold tabular-nums shrink-0" style={{ color: text }}>
                  {sl.value}
                  {unit} ({sl.pct}%)
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (chart.type === 'horizontal-bar') {
    return (
      <div
        className={`rounded-2xl border flex flex-col justify-center ${
          compact ? 'p-1.5 gap-0.5 h-16' : 'p-6 gap-3 h-[270px]'
        }`}
        style={{ backgroundColor: surface, borderColor: border }}
      >
        {series.map((item, idx) => {
          const pct = Math.max(2, (Math.max(0, item.value) / maxVal) * 100);
          const color = item.color || (idx % 2 === 0 ? primary : accent);
          return (
            <div key={idx} className="grid grid-cols-12 items-center gap-3">
              <div
                className={`col-span-4 truncate font-medium ${compact ? 'text-[5px]' : ''}`}
                style={{ color: text, fontSize: fs(13) }}
              >
                {item.label}
              </div>
              <div className={`col-span-6 rounded-full overflow-hidden ${compact ? 'h-1.5' : 'h-5'}`} style={{ backgroundColor: border }}>
                <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: color }} />
              </div>
              <div
                className={`col-span-2 text-right font-mono font-semibold tabular-nums ${compact ? 'text-[5px]' : ''}`}
                style={{ color: text, fontSize: fs(13) }}
              >
                {item.value}
                {unit}
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  if (chart.type === 'line' || chart.type === 'area') {
    const isArea = chart.type === 'area';
    const w = 680;
    const h = 230;
    const padL = 44;
    const padR = 24;
    const padT = 22;
    const padB = 34;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const pts = series.map((item, idx) => {
      const x = padL + (series.length > 1 ? (idx / (series.length - 1)) * plotW : plotW / 2);
      const y = padT + plotH - (Math.max(0, item.value) / maxVal) * plotH;
      return { x, y, ...item };
    });
    const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    const areaPath = `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${padT + plotH} L ${pts[0].x.toFixed(1)} ${padT + plotH} Z`;
    const gradId = `area-grad-${primary.replace(/[^a-zA-Z0-9]/g, '')}`;

    return (
      <div
        className={`rounded-2xl border flex items-center justify-center ${
          compact ? 'p-1 h-16' : 'p-5 h-[270px]'
        }`}
        style={{ backgroundColor: surface, borderColor: border }}
      >
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full">
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={primary} stopOpacity={isArea ? '0.38' : '0.14'} />
              <stop offset="100%" stopColor={primary} stopOpacity="0.02" />
            </linearGradient>
          </defs>
          {[0, 0.5, 1].map((t) => {
            const gy = padT + plotH * (1 - t);
            return (
              <g key={t}>
                <line x1={padL} y1={gy} x2={w - padR} y2={gy} stroke={border} strokeWidth="1" strokeDasharray={t > 0 ? '4 4' : undefined} />
                {!compact && (
                  <text x={padL - 8} y={gy + 4} textAnchor="end" fontSize="11" fill={muted}>
                    {Math.round(maxVal * t)}
                  </text>
                )}
              </g>
            );
          })}
          <path d={areaPath} fill={`url(#${gradId})`} />
          <path d={linePath} fill="none" stroke={primary} strokeWidth={isArea ? '3.8' : '3.2'} strokeLinecap="round" strokeLinejoin="round" />
          {pts.map((p, idx) => (
            <g key={idx}>
              <circle cx={p.x} cy={p.y} r="5.5" fill={accent} stroke={surface} strokeWidth="2" />
              {!compact && (
                <>
                  <text x={p.x} y={p.y - 12} textAnchor="middle" fontSize="12" fontWeight="700" fill={text}>
                    {p.value}
                    {unit}
                  </text>
                  <text x={p.x} y={h - 10} textAnchor="middle" fontSize="11" fill={muted}>
                    {p.label.length > 14 ? `${p.label.slice(0, 12)}…` : p.label}
                  </text>
                </>
              )}
            </g>
          ))}
        </svg>
      </div>
    );
  }

  // Default: vertical bar chart
  return (
    <div
      className={`rounded-2xl border flex items-end justify-around ${
        compact ? 'p-1.5 gap-1 h-16' : 'px-8 pt-9 pb-6 gap-4 h-[270px]'
      }`}
      style={{ backgroundColor: surface, borderColor: border }}
    >
      {series.map((item, idx) => {
        const pct = Math.max(4, (Math.max(0, item.value) / maxVal) * 100);
        const color = item.color || (idx % 2 === 0 ? primary : accent);
        return (
          <div key={idx} className="flex-1 h-full flex flex-col items-center justify-end min-w-0">
            {!compact && (
              <span
                className="font-mono font-semibold tabular-nums mb-1.5"
                style={{ color: text, fontSize: fs(12) }}
              >
                {item.value}
                {unit}
              </span>
            )}
            <div className="w-full max-w-[74px] flex-1 flex items-end">
              <div
                className={compact ? 'w-full rounded-t-[2px]' : 'w-full rounded-t-lg transition-all'}
                style={{ height: `${pct}%`, backgroundColor: color }}
              />
            </div>
            {!compact && (
              <span
                className="mt-2.5 font-medium truncate max-w-full text-center"
                style={{ color: muted, fontSize: fs(11) }}
              >
                {item.label}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

export default function SlideCanvas(props: SlideCanvasProps) {
  const {
    slide,
    compact = false,
    editable = false,
    onUpdateSlide,
    interactionMode = 'edit',
    selectedElementId = null,
    onSelectElement,
    onSwitchToEdit,
  } = props;
  const canvasRootRef = useRef<HTMLDivElement>(null);
  const moveActive = Boolean(editable && !compact && interactionMode === 'move' && onUpdateSlide);

  const commitRegionOffset = (regionId: string, next: RegionOffset) => {
    if (!onUpdateSlide) return;
    const prevMap = { ...(slide.elementOffsets || {}) };
    if (Math.abs(next.dx) < 0.05 && Math.abs(next.dy) < 0.05) {
      delete prevMap[regionId];
    } else {
      prevMap[regionId] = next;
    }
    onUpdateSlide({
      elementOffsets: Object.keys(prevMap).length > 0 ? prevMap : undefined,
    });
  };

  return (
    <MovableCanvasProvider
      rootRef={canvasRootRef}
      moveMode={moveActive}
      selectedId={selectedElementId ?? null}
      offsets={compact ? undefined : slide.elementOffsets}
      onSelect={onSelectElement}
      onCommitOffset={commitRegionOffset}
      onSwitchToEdit={onSwitchToEdit}
    >
      <SlideCanvasSurface
        {...props}
        canvasRootRef={canvasRootRef}
        moveActive={moveActive}
        commitRegionOffset={commitRegionOffset}
      />
    </MovableCanvasProvider>
  );
}

function SlideCanvasSurface({
  slide,
  slideNumber,
  totalSlides,
  brandKit,
  showAnswer = true,
  compact = false,
  editable = false,
  onUpdateSlide,
  selectedElementId = null,
  onSelectElement,
  selectedOverlayId = null,
  onSelectOverlay,
  onConvertOverlayToMap,
  selectedPinId = null,
  onSelectPin,
  addPinMode = false,
  showGrid = false,
  showLabelsOverride,
  canvasRootRef,
  moveActive,
  commitRegionOffset,
}: SlideCanvasProps & {
  canvasRootRef: React.RefObject<HTMLDivElement | null>;
  moveActive: boolean;
  commitRegionOffset: (regionId: string, next: RegionOffset) => void;
}) {
  const { palette, instituteName, classLabel, footerText, logoDataUrl, instructorName, subject } =
    brandKit;
  const theme = resolveSlideTheme(palette, slide, slideNumber - 1);
  const fontScale = slide.slideFontScale
    ? normalizeFontScale(slide.slideFontScale)
    : normalizeFontScale(brandKit.fontScale);
  const fitMode = Boolean(slide.fitToSlide);
  const fs = (px: number) => (compact ? undefined : `${Math.round(px * fontScale * 10) / 10}px`);
  const canEdit = Boolean(editable && !compact && onUpdateSlide && !moveActive);
  const [editingStackedOpt, setEditingStackedOpt] = useState<'A' | 'B' | 'C' | 'D' | null>(null);
  const movableHandlers = useMovableCanvasHandlers();

  const regionProps = (id: string, label: string) => ({
    id,
    label,
    offsets: compact ? undefined : slide.elementOffsets,
    moveMode: moveActive,
    selectedId: selectedElementId ?? null,
    onSelect: onSelectElement,
    onCommitOffset: commitRegionOffset,
  });

  const patchOptionList = (
    field: 'options' | 'optionsHi',
    label: McqOption['label'],
    text: string,
  ) => {
    if (!onUpdateSlide) return;
    const base: McqOption[] =
      slide[field] && slide[field]!.length > 0
        ? slide[field]!
        : [
            { label: 'A', text: '' },
            { label: 'B', text: '' },
            { label: 'C', text: '' },
            { label: 'D', text: '' },
          ];
    const hasLabel = base.some((o) => o.label === label);
    const updated = hasLabel
      ? base.map((o) => (o.label === label ? { ...o, text } : o))
      : [...base, { label, text }];
    onUpdateSlide({ [field]: updated } as Partial<Slide>);
  };

  const scaleClass = compact
    ? 'text-[7px] leading-snug'
    : 'text-[15px] md:text-[16px] leading-relaxed';

  const hideFooterOnBookend =
    theme.motifStyle === 'tribal-geometric' &&
    (slide.layout === 'title' || slide.layout === 'closing');

  return (
    <div
      ref={canvasRootRef}
      {...movableHandlers}
      onClick={() => {
        if (selectedOverlayId) onSelectOverlay?.(null);
        if (selectedPinId && !addPinMode) onSelectPin?.(null);
      }}
      className={`slide-canvas-root relative aspect-[16/9] w-full overflow-hidden select-none flex flex-col justify-between ${scaleClass}`}
      style={{
        backgroundColor: theme.bg,
        color: theme.text,
        fontFamily: theme.bodyFont,
      }}
    >
      {/* Optional Alignment Grid (Editor Only) */}
      {showGrid && !compact && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            zIndex: 35,
            backgroundImage:
              'linear-gradient(to right, rgba(37,99,235,0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(37,99,235,0.14) 1px, transparent 1px)',
            backgroundSize: '46px 46px',
          }}
        >
          <div
            className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-px"
            style={{ backgroundColor: 'rgba(37,99,235,0.32)' }}
          />
          <div
            className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-px"
            style={{ backgroundColor: 'rgba(37,99,235,0.32)' }}
          />
        </div>
      )}
      {/* Top crisp brand rule (omitted for minimal editorial themes) */}
      {theme.showTopRule && (
        <div
          className="w-full shrink-0"
          style={{
            height: compact ? '2px' : '5px',
            backgroundColor: theme.slideAccent,
          }}
        />
      )}

      {/* Subtle edge geometric motif for Tribal Heritage theme */}
      {theme.motifStyle === 'tribal-geometric' && (
        <GeometricCornerMotif
          color={theme.isBookend ? theme.text : theme.slideAccent}
          variant={theme.isBookend ? 'bookend' : 'light'}
          compact={compact}
        />
      )}

      {/* Main Slide Body — 5.5% horizontal, ~6% top, ~5% bottom safe area */}
      <div
        className={`relative z-10 flex-1 flex flex-col justify-center ${
          moveActive ? 'overflow-visible' : 'overflow-hidden'
        } ${
          compact ? 'px-3 py-1.5' : 'px-[5.5%] pt-[5%] pb-[3.5%]'
        }`}
      >
        {/* Layout A: Cover / Title */}
        {slide.layout === 'title' && (
          <MovableRegion {...regionProps('hero', 'Title Slide Group')} className="flex flex-col justify-center h-full max-w-[82%]">
            <div className={`flex items-center ${compact ? 'gap-1.5 mb-1.5' : 'gap-4 mb-5'}`}>
              {logoDataUrl && (
                <MovableRegion {...regionProps('logo', 'Logo')} className="shrink-0">
                  <img
                    src={logoDataUrl}
                    alt={instituteName}
                    referrerPolicy="no-referrer"
                    className={
                      compact
                        ? 'h-4 w-4 object-contain'
                        : 'h-12 w-12 md:h-14 md:w-14 object-contain rounded'
                    }
                  />
                </MovableRegion>
              )}
              <MovableRegion {...regionProps('kicker', 'Kicker / Label')} className="min-w-0">
                <InlineEditText
                  as="div"
                  value={slide.kicker || [instituteName, classLabel].filter(Boolean).join(' · ')}
                  editable={canEdit}
                  placeholder="Institute · Class"
                  ariaLabel="Cover label"
                  onChange={(next) => onUpdateSlide?.({ kicker: next })}
                  className={`font-semibold tracking-wide ${
                    compact ? 'text-[6px]' : ''
                  }`}
                  style={{ color: theme.slideAccent, fontSize: fs(13) }}
                />
              </MovableRegion>
            </div>
            <MovableRegion {...regionProps('title', 'Main Title')}>
              <InlineEditText
                as="h2"
                value={slide.title}
                editable={canEdit}
                multiline
                placeholder="Click to add presentation title"
                ariaLabel="Presentation title"
                onChange={(next) => onUpdateSlide?.({ title: next })}
                className={`font-bold tracking-tight ${
                  compact ? 'text-[11px] leading-tight mb-1' : 'leading-[1.16] mb-4'
                }`}
                style={{
                  color: theme.text,
                  fontFamily: theme.displayFont,
                  fontSize: fs(39),
                  textWrap: 'balance',
                }}
              />
            </MovableRegion>
            {(slide.subtitle || canEdit) && (
              <MovableRegion {...regionProps('subtitle', 'Subtitle')}>
                <InlineEditText
                  as="p"
                  value={slide.subtitle || ''}
                  editable={canEdit}
                  multiline
                  placeholder="Click to add subtitle"
                  ariaLabel="Presentation subtitle"
                  onChange={(next) => onUpdateSlide?.({ subtitle: next })}
                  className={compact ? 'text-[6.5px] line-clamp-2' : 'max-w-2xl leading-snug'}
                  style={{ color: theme.textMuted, fontSize: fs(17) }}
                />
              </MovableRegion>
            )}
            <MovableRegion {...regionProps('accent', 'Divider Line')} className="w-fit">
              <div
                className={compact ? 'mt-2 h-[2px] w-6' : 'mt-7 h-[3.5px] w-14 rounded-full'}
                style={{ backgroundColor: theme.slideAccent }}
              />
            </MovableRegion>
            {!compact && (subject || instructorName) && (
              <MovableRegion {...regionProps('meta', 'Subject & Faculty')} className="mt-4 w-fit" style={{ color: theme.textMuted, fontSize: fs(13) }}>
                {[subject, instructorName].filter(Boolean).map((part, i) => (
                  <span key={`${part}-${i}`}>
                    {i > 0 && <span className="mx-2 opacity-60">·</span>}
                    {part}
                  </span>
                ))}
              </MovableRegion>
            )}
          </MovableRegion>
        )}

        {/* Layout B: Section Divider */}
        {slide.layout === 'section' && (
          <MovableRegion {...regionProps('hero', 'Section Group')} className="flex flex-col items-center justify-center text-center h-full px-6">
            {theme.isBookend && (
              <MovableRegion {...regionProps('accent', 'Divider Line')}>
                <div
                  className={compact ? 'mb-1.5 h-[2px] w-5' : 'mb-5 h-[3.5px] w-12 rounded-full'}
                  style={{ backgroundColor: theme.slideAccent }}
                />
              </MovableRegion>
            )}
            <MovableRegion {...regionProps('kicker', 'Section Label')}>
              <InlineEditText
                as="div"
                value={slide.kicker || 'Section'}
                editable={canEdit}
                placeholder="Section"
                ariaLabel="Section label"
                onChange={(next) => onUpdateSlide?.({ kicker: next })}
                className={
                  compact ? 'text-[5.5px] font-semibold mb-1' : 'font-semibold mb-3'
                }
                style={{ color: theme.slideAccent, fontSize: fs(13) }}
              />
            </MovableRegion>
            <MovableRegion {...regionProps('title', 'Section Title')}>
              <InlineEditText
                as="h2"
                value={slide.title}
                editable={canEdit}
                multiline
                placeholder="Click to add section title"
                ariaLabel="Section title"
                onChange={(next) => onUpdateSlide?.({ title: next })}
                className={`font-bold ${
                  compact ? 'text-[10px]' : 'max-w-3xl leading-tight'
                }`}
                style={{
                  color: theme.text,
                  fontFamily: theme.displayFont,
                  fontSize: fs(40),
                  textWrap: 'balance',
                }}
              />
            </MovableRegion>
            {(slide.subtitle || canEdit) && (
              <MovableRegion {...regionProps('subtitle', 'Section Subtitle')}>
                <InlineEditText
                  as="p"
                  value={slide.subtitle || ''}
                  editable={canEdit}
                  multiline
                  placeholder="Click to add subtitle"
                  ariaLabel="Section subtitle"
                  onChange={(next) => onUpdateSlide?.({ subtitle: next })}
                  className={compact ? 'text-[6px] mt-1 max-w-[85%]' : 'mt-4 max-w-xl leading-snug'}
                  style={{ color: theme.textMuted, fontSize: fs(17) }}
                />
              </MovableRegion>
            )}
          </MovableRegion>
        )}

        {/* Layout L: Closing / Thank You */}
        {slide.layout === 'closing' && (
          <MovableRegion {...regionProps('hero', 'Closing Group')} className="flex flex-col items-center justify-center text-center h-full px-6">
            <MovableRegion {...regionProps('accent', 'Divider Line')}>
              <div
                className={compact ? 'mb-2 h-[2px] w-5' : 'mb-6 h-[3.5px] w-12 rounded-full'}
                style={{ backgroundColor: theme.slideAccent }}
              />
            </MovableRegion>
            <MovableRegion {...regionProps('title', 'Closing Title')}>
              <InlineEditText
                as="h2"
                value={slide.title}
                editable={canEdit}
                multiline
                placeholder="Click to add closing title"
                ariaLabel="Closing title"
                onChange={(next) => onUpdateSlide?.({ title: next })}
                className={`font-bold ${
                  compact ? 'text-[11px]' : 'leading-tight'
                }`}
                style={{
                  color: theme.text,
                  fontFamily: theme.displayFont,
                  fontSize: fs(42),
                  textWrap: 'balance',
                }}
              />
            </MovableRegion>
            {(slide.subtitle || canEdit) && (
              <MovableRegion {...regionProps('subtitle', 'Closing Subtitle')}>
                <InlineEditText
                  as="p"
                  value={slide.subtitle || ''}
                  editable={canEdit}
                  multiline
                  placeholder="Click to add subtitle"
                  ariaLabel="Closing subtitle"
                  onChange={(next) => onUpdateSlide?.({ subtitle: next })}
                  className={compact ? 'text-[6px] mt-1 max-w-[85%]' : 'mt-4 max-w-xl leading-snug'}
                  style={{ color: theme.textMuted, fontSize: fs(17) }}
                />
              </MovableRegion>
            )}
          </MovableRegion>
        )}

        {/* Layout D: Two-Column Split (45 / 55) */}
        {slide.layout === 'two-column' && (
          <div className="flex flex-col h-full justify-between">
            <MovableRegion {...regionProps('header', 'Header & Title')}>
              <SlideHeader
                kicker={slide.kicker || undefined}
                title={slide.title}
                subtitle={slide.subtitle}
                accentColor={theme.slideAccent}
                textColor={theme.text}
                mutedColor={theme.textMuted}
                displayFont={theme.displayFont}
                logoDataUrl={logoDataUrl}
                instituteName={instituteName}
                showAccentRule={slide.showAccentRule}
                compact={compact}
                fontScale={fontScale}
                editable={canEdit}
                onUpdateSlide={onUpdateSlide}
              />
            </MovableRegion>

            <div
              className={`grid grid-cols-12 items-stretch flex-1 min-h-0 ${
                compact ? 'gap-1.5 mt-1.5' : 'gap-6 mt-4 mb-1'
              }`}
            >
              {/* Left 5-col feature panel */}
              <MovableRegion
                {...regionProps('left', 'Left Feature Card')}
                className={`col-span-5 flex flex-col justify-center ${
                  moveActive ? 'overflow-visible' : 'overflow-hidden'
                } ${
                  compact ? 'rounded p-1.5' : 'rounded-2xl p-6'
                }`}
                style={{
                  backgroundColor:
                    slide.leftPanel?.variant === 'soft'
                      ? theme.surfaceSoft
                      : slide.leftPanel?.variant === 'white'
                        ? theme.surface
                        : theme.calloutBg,
                  color:
                    slide.leftPanel?.variant === 'soft' || slide.leftPanel?.variant === 'white'
                      ? theme.text
                      : theme.calloutText,
                  border:
                    slide.leftPanel?.variant === 'white'
                      ? `1px solid ${theme.surfaceBorder}`
                      : slide.leftPanel?.variant !== 'soft' && palette.isDark
                        ? `1px solid ${theme.calloutBorder}`
                        : undefined,
                }}
              >
                {slide.leftPanel?.eyebrow && (
                  <MovableRegion {...regionProps('left-eyebrow', 'Panel Label')}>
                    <InlineEditText
                      as="div"
                      value={slide.leftPanel.eyebrow}
                      editable={canEdit}
                      ariaLabel="Panel eyebrow"
                      onChange={(next) =>
                        onUpdateSlide?.({
                          leftPanel: {
                            title: slide.leftPanel?.title || '',
                            body: slide.leftPanel?.body || '',
                            variant: slide.leftPanel?.variant || 'dark',
                            eyebrow: next,
                          },
                        })
                      }
                      className={
                        compact ? 'text-[5px] font-semibold mb-0.5' : 'font-semibold mb-2'
                      }
                      style={{
                        color:
                          slide.leftPanel?.variant === 'dark' || !slide.leftPanel?.variant
                            ? palette.bookendAccent || theme.slideAccent
                            : theme.slideAccent,
                        fontSize: fs(12),
                      }}
                    />
                  </MovableRegion>
                )}
                {slide.leftPanel?.title && (
                  <MovableRegion {...regionProps('left-title', 'Panel Title')}>
                    <InlineEditText
                      as="div"
                      value={slide.leftPanel.title}
                      editable={canEdit}
                      multiline
                      ariaLabel="Panel title"
                      onChange={(next) =>
                        onUpdateSlide?.({
                          leftPanel: {
                            eyebrow: slide.leftPanel?.eyebrow || '',
                            body: slide.leftPanel?.body || '',
                            variant: slide.leftPanel?.variant || 'dark',
                            title: next,
                          },
                        })
                      }
                      className={
                        compact ? 'text-[7px] font-bold leading-tight' : 'font-bold leading-snug'
                      }
                      style={{ fontFamily: theme.displayFont, fontSize: fs(21) }}
                    />
                  </MovableRegion>
                )}
                {!compact && slide.leftPanel?.body && (
                  <MovableRegion {...regionProps('left-body', 'Panel Body')}>
                    <InlineEditText
                      as="p"
                      value={slide.leftPanel.body}
                      editable={canEdit}
                      multiline
                      ariaLabel="Panel body"
                      onChange={(next) =>
                        onUpdateSlide?.({
                          leftPanel: {
                            eyebrow: slide.leftPanel?.eyebrow || '',
                            title: slide.leftPanel?.title || '',
                            variant: slide.leftPanel?.variant || 'dark',
                            body: next,
                          },
                        })
                      }
                      className="mt-3 leading-relaxed opacity-90 whitespace-pre-line"
                      style={{ fontSize: fs(13.5) }}
                    />
                  </MovableRegion>
                )}
              </MovableRegion>

              {/* Right 7-col content column */}
              <MovableRegion {...regionProps('right', 'Right Column')} className={`col-span-7 flex flex-col justify-center min-w-0 ${moveActive ? 'overflow-visible' : 'overflow-hidden'}`}>
                {slide.rightHeading && (
                  <MovableRegion {...regionProps('right-heading', 'Right Heading')}>
                    <InlineEditText
                      as="h4"
                      value={slide.rightHeading}
                      editable={canEdit}
                      ariaLabel="Right column heading"
                      onChange={(next) => onUpdateSlide?.({ rightHeading: next })}
                      className={
                        compact ? 'text-[6.5px] font-bold mb-0.5' : 'font-bold mb-2 leading-snug'
                      }
                      style={{
                        color: theme.slideAccent,
                        fontFamily: theme.displayFont,
                        fontSize: fs(18.5),
                      }}
                    />
                  </MovableRegion>
                )}
                {slide.rightBody && !compact && (
                  <MovableRegion {...regionProps('right-body', 'Right Paragraph')}>
                    <InlineEditText
                      as="p"
                      value={slide.rightBody}
                      editable={canEdit}
                      multiline
                      ariaLabel="Right column body"
                      onChange={(next) => onUpdateSlide?.({ rightBody: next })}
                      className="leading-relaxed mb-3.5 whitespace-pre-line"
                      style={{ color: theme.text, fontSize: fs(14) }}
                    />
                  </MovableRegion>
                )}
                <MovableRegion {...regionProps('bullets', 'Bullet List')}>
                  <ul className={compact ? 'space-y-0.5' : fitMode ? 'space-y-1.5' : 'space-y-2.5'}>
                    {(slide.bullets || []).slice(0, compact ? 3 : fitMode ? 12 : 5).map((b, i) => (
                      <MovableRegion
                        key={i}
                        {...regionProps(`bullet-${i}`, `Bullet ${i + 1}`)}
                        className={`flex items-start ${
                          compact ? 'gap-1 text-[5.5px]' : 'gap-2.5'
                        }`}
                        style={{ color: theme.text, fontSize: fs(14) }}
                      >
                        <span
                          className={`rounded-full shrink-0 ${
                            compact ? 'h-1 w-1 mt-1' : 'h-1.5 w-1.5 mt-2'
                          }`}
                          style={{ backgroundColor: theme.slideAccent }}
                        />
                        <InlineEditText
                          as="span"
                          value={b}
                          editable={canEdit}
                          ariaLabel={`Bullet ${i + 1}`}
                          onChange={(next) => {
                            const updated = [...(slide.bullets || [])];
                            updated[i] = next;
                            onUpdateSlide?.({ bullets: updated });
                          }}
                          className={compact ? 'truncate' : 'leading-snug flex-1 min-w-0'}
                        />
                      </MovableRegion>
                    ))}
                  </ul>
                </MovableRegion>
              </MovableRegion>
            </div>
          </div>
        )}

        {/* Layout E: Three-Card Grid */}
        {slide.layout === 'card-grid-3' && (
          <div className="flex flex-col h-full justify-between">
            <MovableRegion {...regionProps('header', 'Header & Title')}>
              <SlideHeader
                kicker={slide.kicker || undefined}
                title={slide.title}
                subtitle={slide.subtitle}
                accentColor={theme.slideAccent}
                textColor={theme.text}
                mutedColor={theme.textMuted}
                displayFont={theme.displayFont}
                logoDataUrl={logoDataUrl}
                instituteName={instituteName}
                showAccentRule={slide.showAccentRule}
                compact={compact}
                fontScale={fontScale}
                editable={canEdit}
                onUpdateSlide={onUpdateSlide}
              />
            </MovableRegion>
            <MovableRegion
              {...regionProps('cards', 'Card Grid')}
              className={`grid grid-cols-3 items-stretch my-auto ${
                compact ? 'gap-1.5 pt-1' : 'gap-5 pt-4 pb-2'
              }`}
            >
              {(slide.cards || []).slice(0, fitMode ? 6 : 3).map((card, i) => {
                const cardAccent =
                  card.accent === 'secondary' ? palette.accent : palette.primary;
                return (
                  <MovableRegion
                    key={i}
                    {...regionProps(`card-${i}`, `Card ${i + 1}`)}
                    className={`flex flex-col justify-start border ${
                      compact ? 'rounded p-1.5' : 'rounded-2xl p-6 min-h-[180px]'
                    }`}
                    style={{
                      backgroundColor: theme.surface,
                      borderColor: theme.surfaceBorder,
                      boxShadow: compact ? undefined : '0 2px 10px rgba(44, 23, 17, 0.03)',
                    }}
                  >
                    <div
                      className={`font-mono font-semibold tabular-nums ${
                        compact ? 'text-[5.5px] mb-0.5' : 'mb-3'
                      }`}
                      style={{ color: cardAccent, fontSize: fs(12) }}
                    >
                      {card.marker || `0${i + 1}`}
                    </div>
                    <InlineEditText
                      as="div"
                      value={card.title}
                      editable={canEdit}
                      ariaLabel={`Card ${i + 1} title`}
                      onChange={(next) => {
                        const nextCards = (slide.cards || []).map((c, idx) =>
                          idx === i ? { ...c, title: next } : c,
                        );
                        onUpdateSlide?.({ cards: nextCards });
                      }}
                      className={`font-bold leading-snug ${
                        compact ? 'text-[6.5px] truncate' : 'mb-2'
                      }`}
                      style={{
                        color: theme.text,
                        fontFamily: theme.displayFont,
                        fontSize: fs(17.5),
                      }}
                    />
                    {!compact && (
                      <InlineEditText
                        as="p"
                        value={card.body}
                        editable={canEdit}
                        multiline
                        ariaLabel={`Card ${i + 1} body`}
                        onChange={(next) => {
                          const nextCards = (slide.cards || []).map((c, idx) =>
                            idx === i ? { ...c, body: next } : c,
                          );
                          onUpdateSlide?.({ cards: nextCards });
                        }}
                        className="leading-relaxed"
                        style={{ color: theme.textMuted, fontSize: fs(13) }}
                      />
                    )}
                  </MovableRegion>
                );
              })}
            </MovableRegion>
          </div>
        )}

        {/* Layout F: Four-Card Grid (2×2) */}
        {slide.layout === 'card-grid-4' && (
          <div className="flex flex-col h-full justify-between">
            <MovableRegion {...regionProps('header', 'Header & Title')}>
              <SlideHeader
                kicker={slide.kicker || undefined}
                title={slide.title}
                subtitle={slide.subtitle}
                accentColor={theme.slideAccent}
                textColor={theme.text}
                mutedColor={theme.textMuted}
                displayFont={theme.displayFont}
                logoDataUrl={logoDataUrl}
                instituteName={instituteName}
                showAccentRule={slide.showAccentRule}
                compact={compact}
                fontScale={fontScale}
                editable={canEdit}
                onUpdateSlide={onUpdateSlide}
              />
            </MovableRegion>
            <MovableRegion
              {...regionProps('cards', 'Card Grid')}
              className={`grid grid-cols-2 items-stretch my-auto ${
                compact ? 'gap-1 pt-1' : 'gap-4 pt-4 pb-1'
              }`}
            >
              {(slide.cards || []).slice(0, fitMode ? 8 : 4).map((card, i) => {
                const cardAccent =
                  card.accent === 'secondary' ? palette.accent : palette.primary;
                return (
                  <MovableRegion
                    key={i}
                    {...regionProps(`card-${i}`, `Card ${i + 1}`)}
                    className={`flex items-start border ${
                      compact ? 'rounded p-1.5 gap-1.5' : 'rounded-2xl p-5 gap-4'
                    }`}
                    style={{
                      backgroundColor: theme.surface,
                      borderColor: theme.surfaceBorder,
                      boxShadow: compact ? undefined : '0 2px 10px rgba(44, 23, 17, 0.03)',
                    }}
                  >
                    <div
                      className={`shrink-0 rounded-full flex items-center justify-center font-semibold font-mono ${
                        compact ? 'h-3 w-3 text-[5px]' : 'h-10 w-10'
                      }`}
                      style={{
                        backgroundColor: cardAccent,
                        color: '#F8F5EF',
                        fontSize: fs(12),
                      }}
                    >
                      {card.marker || `0${i + 1}`}
                    </div>
                    <div className="min-w-0">
                      <InlineEditText
                        as="div"
                        value={card.title}
                        editable={canEdit}
                        ariaLabel={`Card ${i + 1} title`}
                        onChange={(next) => {
                          const nextCards = (slide.cards || []).map((c, idx) =>
                            idx === i ? { ...c, title: next } : c,
                          );
                          onUpdateSlide?.({ cards: nextCards });
                        }}
                        className={`font-bold leading-snug ${
                          compact ? 'text-[6.5px] truncate' : 'mb-1'
                        }`}
                        style={{
                          color: theme.text,
                          fontFamily: theme.displayFont,
                          fontSize: fs(16.5),
                        }}
                      />
                      {!compact && (
                        <InlineEditText
                          as="p"
                          value={card.body}
                          editable={canEdit}
                          multiline
                          ariaLabel={`Card ${i + 1} body`}
                          onChange={(next) => {
                            const nextCards = (slide.cards || []).map((c, idx) =>
                              idx === i ? { ...c, body: next } : c,
                            );
                            onUpdateSlide?.({ cards: nextCards });
                          }}
                          className="leading-snug"
                          style={{ color: theme.textMuted, fontSize: fs(13) }}
                        />
                      )}
                    </div>
                  </MovableRegion>
                );
              })}
            </MovableRegion>
          </div>
        )}

        {/* Layout G: Table / Data */}
        {slide.layout === 'table' && (
          <div className="flex flex-col h-full justify-between">
            <MovableRegion {...regionProps('header', 'Header & Title')}>
              <SlideHeader
                kicker={slide.kicker || undefined}
                title={slide.title}
                subtitle={slide.subtitle}
                accentColor={theme.slideAccent}
                textColor={theme.text}
                mutedColor={theme.textMuted}
                displayFont={theme.displayFont}
                logoDataUrl={logoDataUrl}
                instituteName={instituteName}
                showAccentRule={slide.showAccentRule}
                compact={compact}
                fontScale={fontScale}
                editable={canEdit}
                onUpdateSlide={onUpdateSlide}
              />
            </MovableRegion>

            <MovableRegion {...regionProps('table', 'Table')} className={`w-full my-auto ${compact ? 'pt-1' : 'pt-4'}`}>
              <div
                className={`overflow-hidden border ${compact ? 'rounded' : 'rounded-xl'}`}
                style={{ borderColor: theme.surfaceBorder }}
              >
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr
                      style={{
                        backgroundColor:
                          slide.tableHeaderTone === 'primary' ? palette.primary : palette.accent,
                        color: '#F8F5EF',
                      }}
                    >
                      {(slide.tableHeaders || []).map((hdr, hIdx) => (
                        <th
                          key={hIdx}
                          className={
                            compact
                              ? 'px-1.5 py-0.5 text-[5.5px] font-semibold'
                              : 'px-5 py-3 font-semibold'
                          }
                          style={{ fontSize: fs(13) }}
                        >
                          <InlineEditText
                            as="span"
                            value={hdr}
                            editable={canEdit}
                            ariaLabel={`Table header ${hIdx + 1}`}
                            onChange={(next) => {
                              const nextHeaders = [...(slide.tableHeaders || [])];
                              nextHeaders[hIdx] = next;
                              onUpdateSlide?.({ tableHeaders: nextHeaders });
                            }}
                          />
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {(slide.tableRows || []).slice(0, compact ? 4 : fitMode ? 18 : 7).map((row, rIdx) => (
                      <tr
                        key={rIdx}
                        style={{
                          backgroundColor: rIdx % 2 === 0 ? theme.surface : theme.surfaceSoft,
                          borderTop: `1px solid ${theme.surfaceBorder}`,
                        }}
                      >
                        {row.map((cell, cIdx) => (
                          <td
                            key={cIdx}
                            className={
                              compact
                                ? 'px-1.5 py-0.5 text-[5px] truncate'
                                : `${fitMode ? 'px-3.5 py-1.5' : 'px-5 py-2.5'} leading-snug ${cIdx === 0 ? 'font-semibold' : ''}`
                            }
                            style={{
                              color: cIdx === 0 && !compact ? palette.primary : theme.text,
                              fontSize: fs(12.8),
                            }}
                          >
                            <InlineEditText
                              as="span"
                              value={cell}
                              editable={canEdit}
                              ariaLabel={`Row ${rIdx + 1} column ${cIdx + 1}`}
                              onChange={(next) => {
                                const nextRows = (slide.tableRows || []).map((r, ri) =>
                                  ri === rIdx ? r.map((c, ci) => (ci === cIdx ? next : c)) : r,
                                );
                                onUpdateSlide?.({ tableRows: nextRows });
                              }}
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {slide.tableNote && !compact && (
                <MovableRegion {...regionProps('table-note', 'Table Note')} className="mt-3 w-fit">
                  <p
                    className="font-medium"
                    style={{ color: palette.primary, fontSize: fs(12) }}
                  >
                    {slide.tableNote}
                  </p>
                </MovableRegion>
              )}
            </MovableRegion>
          </div>
        )}

        {/* Chart / Graph Layout */}
        {slide.layout === 'chart' && (
          <div className="flex flex-col h-full justify-between">
            <MovableRegion {...regionProps('header', 'Header & Title')}>
              <SlideHeader
                kicker={slide.kicker || 'Data Visual'}
                title={slide.title}
                subtitle={slide.subtitle}
                accentColor={theme.slideAccent}
                textColor={theme.text}
                mutedColor={theme.textMuted}
                displayFont={theme.displayFont}
                logoDataUrl={logoDataUrl}
                instituteName={instituteName}
                showAccentRule={slide.showAccentRule}
                compact={compact}
                fontScale={fontScale}
                editable={canEdit}
                onUpdateSlide={onUpdateSlide}
              />
            </MovableRegion>
            <MovableRegion {...regionProps('chart', 'Chart Visual')} className={`w-full my-auto ${compact ? 'pt-1' : 'pt-4'}`}>
              <SlideChartView
                chart={
                  slide.chartData || {
                    type: 'bar',
                    series: [
                      { label: 'A', value: 40 },
                      { label: 'B', value: 65 },
                      { label: 'C', value: 52 },
                    ],
                  }
                }
                primary={palette.primary}
                accent={palette.accent}
                secondary={palette.secondary}
                text={theme.text}
                muted={theme.textMuted}
                border={theme.surfaceBorder}
                surface={theme.surface}
                compact={compact}
                fontScale={fontScale}
              />
              {slide.chartData?.sourceNote && !compact && (
                <MovableRegion {...regionProps('chart-note', 'Chart Note')} className="mt-2.5 w-fit">
                  <p style={{ color: theme.textMuted, fontSize: fs(11.5) }}>
                    {slide.chartData.sourceNote}
                  </p>
                </MovableRegion>
              )}
            </MovableRegion>
          </div>
        )}

        {/* Timeline Layout */}
        {slide.layout === 'timeline' && (() => {
          const items = (slide.timelineItems && slide.timelineItems.length > 0
            ? slide.timelineItems
            : [
                { label: 'Phase 1', title: 'Introduction', body: 'Core idea and background context.' },
                { label: 'Phase 2', title: 'Development', body: 'Key milestone or transformation.' },
                { label: 'Phase 3', title: 'Outcome', body: 'Final impact and exam takeaway.' },
              ]
          ).slice(0, compact ? 4 : fitMode ? 8 : 5);
          return (
            <div className="flex flex-col h-full justify-between">
              <MovableRegion {...regionProps('header', 'Header & Title')}>
                <SlideHeader
                kicker={slide.kicker || 'Timeline'}
                title={slide.title}
                subtitle={slide.subtitle}
                accentColor={theme.slideAccent}
                textColor={theme.text}
                mutedColor={theme.textMuted}
                displayFont={theme.displayFont}
                logoDataUrl={logoDataUrl}
                instituteName={instituteName}
                showAccentRule={slide.showAccentRule}
                compact={compact}
                fontScale={fontScale}
                editable={canEdit}
                onUpdateSlide={onUpdateSlide}
              />
              </MovableRegion>
              <MovableRegion {...regionProps('timeline', 'Timeline Track')} className={`relative w-full my-auto ${compact ? 'pt-2' : 'pt-8 pb-2'}`}>
                {/* Horizontal connector line */}
                <div
                  className={compact ? 'absolute left-2 right-2 top-[13px] h-[1.5px]' : 'absolute left-6 right-6 top-[56px] h-[3px] rounded-full'}
                  style={{ backgroundColor: theme.surfaceBorder }}
                />
                <div
                  className={`relative grid ${compact ? 'gap-1' : 'gap-4'}`}
                  style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
                >
                  {items.map((item, idx) => {
                    const nodeColor = idx % 2 === 0 ? theme.slideAccent : theme.secondaryAccent;
                    return (
                      <MovableRegion
                        key={idx}
                        {...regionProps(`timeline-${idx}`, `Milestone ${idx + 1}`)}
                        className="flex flex-col items-center text-center min-w-0"
                      >
                        <div
                          className={`rounded-full flex items-center justify-center font-bold tabular-nums border-2 shrink-0 ${
                            compact ? 'h-3.5 w-3.5 text-[4.5px] mb-0.5' : 'h-12 w-12 text-xs mb-3.5 shadow-sm'
                          }`}
                          style={{
                            backgroundColor: nodeColor,
                            borderColor: theme.bg,
                            color: '#FFFFFF',
                          }}
                        >
                          {compact ? idx + 1 : item.label.length <= 6 ? item.label : `0${idx + 1}`}
                        </div>
                        <div
                          className={`rounded-xl border w-full flex-1 flex flex-col justify-start ${
                            compact ? 'p-1' : 'p-4 text-left'
                          }`}
                          style={{ backgroundColor: theme.surface, borderColor: theme.surfaceBorder }}
                        >
                          {!compact && (
                            <div
                              className="text-[11px] font-bold uppercase tracking-wider mb-1"
                              style={{ color: nodeColor }}
                            >
                              {item.label}
                            </div>
                          )}
                          <InlineEditText
                            as="div"
                            value={item.title}
                            editable={canEdit}
                            multiline
                            ariaLabel={`Milestone ${idx + 1} title`}
                            onChange={(next) => {
                              const base = slide.timelineItems && slide.timelineItems.length > 0 ? slide.timelineItems : items;
                              const nextItems = base.map((it, i) => (i === idx ? { ...it, title: next } : it));
                              onUpdateSlide?.({ timelineItems: nextItems });
                            }}
                            className={compact ? 'text-[5px] font-bold truncate' : 'font-bold leading-snug mb-1.5'}
                            style={{ color: theme.text, fontFamily: theme.displayFont, fontSize: fs(14.5) }}
                          />
                          {!compact && (item.body || canEdit) && (
                            <InlineEditText
                              as="p"
                              value={item.body || ''}
                              editable={canEdit}
                              multiline
                              placeholder="Add detail"
                              ariaLabel={`Milestone ${idx + 1} detail`}
                              onChange={(next) => {
                                const base = slide.timelineItems && slide.timelineItems.length > 0 ? slide.timelineItems : items;
                                const nextItems = base.map((it, i) => (i === idx ? { ...it, body: next } : it));
                                onUpdateSlide?.({ timelineItems: nextItems });
                              }}
                              className="leading-snug"
                              style={{ color: theme.textMuted, fontSize: fs(12.2) }}
                            />
                          )}
                        </div>
                      </MovableRegion>
                    );
                  })}
                </div>
              </MovableRegion>
              {slide.callout && !compact && (
                <MovableRegion
                  {...regionProps('callout', 'Callout Box')}
                  className="px-4 py-2 rounded-xl border font-medium shrink-0"
                  style={{
                    backgroundColor: theme.calloutBg,
                    borderColor: theme.calloutBorder,
                    color: theme.calloutText,
                    fontSize: fs(13),
                  }}
                >
                  <InlineEditText
                    as="div"
                    value={slide.callout}
                    editable={canEdit}
                    multiline
                    ariaLabel="Callout note"
                    onChange={(next) => onUpdateSlide?.({ callout: next })}
                  />
                </MovableRegion>
              )}
            </div>
          );
        })()}

        {/* KPI / Key Stats Grid Layout */}
        {slide.layout === 'kpi-grid' && (() => {
          const stats = (slide.stats && slide.stats.length > 0
            ? slide.stats
            : [
                { value: '9.8 m/s²', label: 'Gravity (g)', detail: 'Standard Earth surface value' },
                { value: '3×10⁸', label: 'Speed of Light', detail: 'Meters per second in vacuum' },
                { value: '6.02×10²³', label: 'Avogadro No.', detail: 'Particles per mole' },
              ]
          ).slice(0, fitMode ? 6 : 4);
          const cols = stats.length >= 4 ? 'grid-cols-4' : stats.length === 2 ? 'grid-cols-2' : 'grid-cols-3';
          return (
            <div className="flex flex-col h-full justify-between">
              <MovableRegion {...regionProps('header', 'Header & Title')}>
                <SlideHeader
                  kicker={slide.kicker || 'Key Figures'}
                  title={slide.title}
                  subtitle={slide.subtitle}
                  accentColor={theme.slideAccent}
                  textColor={theme.text}
                  mutedColor={theme.textMuted}
                  displayFont={theme.displayFont}
                  logoDataUrl={logoDataUrl}
                  instituteName={instituteName}
                  showAccentRule={slide.showAccentRule}
                  compact={compact}
                  fontScale={fontScale}
                  editable={canEdit}
                  onUpdateSlide={onUpdateSlide}
                />
              </MovableRegion>
              <MovableRegion {...regionProps('kpi', 'KPI Cards')} className={`grid ${cols} items-stretch my-auto ${compact ? 'gap-1 pt-1' : 'gap-5 pt-4 pb-2'}`}>
                {stats.map((st, idx) => {
                  const accentCol = idx % 2 === 0 ? theme.slideAccent : theme.secondaryAccent;
                  return (
                    <MovableRegion
                      key={idx}
                      {...regionProps(`kpi-${idx}`, `Stat ${idx + 1}`)}
                      className={`border flex flex-col justify-between ${
                        compact ? 'rounded p-1.5' : 'rounded-2xl p-6 min-h-[190px]'
                      }`}
                      style={{
                        backgroundColor: theme.surface,
                        borderColor: theme.surfaceBorder,
                        borderTopWidth: compact ? '2px' : '4px',
                        borderTopColor: accentCol,
                      }}
                    >
                      <InlineEditText
                        as="div"
                        value={st.value}
                        editable={canEdit}
                        ariaLabel={`Stat ${idx + 1} value`}
                        onChange={(next) => {
                          const base = slide.stats && slide.stats.length > 0 ? slide.stats : stats;
                          const nextStats = base.map((item, i) => (i === idx ? { ...item, value: next } : item));
                          onUpdateSlide?.({ stats: nextStats });
                        }}
                        className={`font-extrabold tabular-nums tracking-tight leading-none ${
                          compact ? 'text-[8px] truncate' : ''
                        }`}
                        style={{
                          color: accentCol,
                          fontFamily: theme.displayFont,
                          fontSize: fs(stats.length === 4 ? 30 : 38),
                        }}
                      />
                      <div className={compact ? 'mt-0.5' : 'mt-4'}>
                        <InlineEditText
                          as="div"
                          value={st.label}
                          editable={canEdit}
                          multiline
                          ariaLabel={`Stat ${idx + 1} label`}
                          onChange={(next) => {
                            const base = slide.stats && slide.stats.length > 0 ? slide.stats : stats;
                            const nextStats = base.map((item, i) => (i === idx ? { ...item, label: next } : item));
                            onUpdateSlide?.({ stats: nextStats });
                          }}
                          className={`font-bold leading-snug ${compact ? 'text-[5.5px] truncate' : ''}`}
                          style={{ color: theme.text, fontSize: fs(15) }}
                        />
                        {!compact && (st.detail || canEdit) && (
                          <InlineEditText
                            as="p"
                            value={st.detail || ''}
                            editable={canEdit}
                            multiline
                            placeholder="Add detail"
                            ariaLabel={`Stat ${idx + 1} detail`}
                            onChange={(next) => {
                              const base = slide.stats && slide.stats.length > 0 ? slide.stats : stats;
                              const nextStats = base.map((item, i) => (i === idx ? { ...item, detail: next } : item));
                              onUpdateSlide?.({ stats: nextStats });
                            }}
                            className="mt-1.5 leading-snug"
                            style={{ color: theme.textMuted, fontSize: fs(12.5) }}
                          />
                        )}
                      </div>
                    </MovableRegion>
                  );
                })}
              </MovableRegion>
              {slide.callout && !compact && (
                <MovableRegion
                  {...regionProps('callout', 'Callout Box')}
                  className="px-4 py-2 rounded-xl border font-medium shrink-0"
                  style={{
                    backgroundColor: theme.calloutBg,
                    borderColor: theme.calloutBorder,
                    color: theme.calloutText,
                    fontSize: fs(13),
                  }}
                >
                  <InlineEditText
                    as="div"
                    value={slide.callout}
                    editable={canEdit}
                    multiline
                    ariaLabel="Callout note"
                    onChange={(next) => onUpdateSlide?.({ callout: next })}
                  />
                </MovableRegion>
              )}
            </div>
          );
        })()}

        {/* Process Flow / Connected Diagram Layout */}
        {slide.layout === 'process-flow' && (() => {
          const steps = (slide.flowSteps && slide.flowSteps.length > 0
            ? slide.flowSteps
            : [
                { badge: '1', title: 'Input', detail: 'Identify given data and terms' },
                { badge: '2', title: 'Process', detail: 'Apply rule or formula cleanly' },
                { badge: '3', title: 'Output', detail: 'Verify unit and final answer' },
              ]
          ).slice(0, compact ? 4 : fitMode ? 8 : 5);
          return (
            <div className="flex flex-col h-full justify-between">
              <MovableRegion {...regionProps('header', 'Header & Title')}>
                <SlideHeader
                  kicker={slide.kicker || 'Process Flow'}
                  title={slide.title}
                  subtitle={slide.subtitle}
                  accentColor={theme.slideAccent}
                  textColor={theme.text}
                  mutedColor={theme.textMuted}
                  displayFont={theme.displayFont}
                  logoDataUrl={logoDataUrl}
                  instituteName={instituteName}
                  showAccentRule={slide.showAccentRule}
                  compact={compact}
                  fontScale={fontScale}
                  editable={canEdit}
                  onUpdateSlide={onUpdateSlide}
                />
              </MovableRegion>
              <MovableRegion {...regionProps('flow', 'Process Flow')} className={`flex items-stretch justify-between w-full my-auto ${compact ? 'gap-0.5 pt-1' : 'gap-2.5 pt-4 pb-2'}`}>
                {steps.map((st, idx) => {
                  const accentCol = idx % 2 === 0 ? theme.slideAccent : theme.secondaryAccent;
                  return (
                    <div key={idx} className="flex items-center flex-1 min-w-0">
                      <MovableRegion
                        {...regionProps(`flow-${idx}`, `Step ${idx + 1}`)}
                        className={`flex-1 h-full border flex flex-col justify-start min-w-0 ${
                          compact ? 'rounded p-1' : 'rounded-2xl p-4 min-h-[175px]'
                        }`}
                        style={{ backgroundColor: theme.surface, borderColor: theme.surfaceBorder }}
                      >
                        <div
                          className={`rounded-lg inline-flex items-center justify-center font-bold tabular-nums shrink-0 ${
                            compact ? 'h-3 w-3 text-[4.5px] mb-0.5' : 'h-8 min-w-[32px] px-2 text-xs mb-3'
                          }`}
                          style={{ backgroundColor: accentCol, color: '#FFFFFF' }}
                        >
                          {st.badge || String(idx + 1)}
                        </div>
                        <InlineEditText
                          as="div"
                          value={st.title}
                          editable={canEdit}
                          multiline
                          ariaLabel={`Step ${idx + 1} title`}
                          onChange={(next) => {
                            const base = slide.flowSteps && slide.flowSteps.length > 0 ? slide.flowSteps : steps;
                            const nextSteps = base.map((item, i) => (i === idx ? { ...item, title: next } : item));
                            onUpdateSlide?.({ flowSteps: nextSteps });
                          }}
                          className={`font-bold leading-snug ${compact ? 'text-[5.5px] truncate' : 'mb-1.5'}`}
                          style={{ color: theme.text, fontFamily: theme.displayFont, fontSize: fs(15) }}
                        />
                        {!compact && (st.detail || canEdit) && (
                          <InlineEditText
                            as="p"
                            value={st.detail || ''}
                            editable={canEdit}
                            multiline
                            placeholder="Add detail"
                            ariaLabel={`Step ${idx + 1} detail`}
                            onChange={(next) => {
                              const base = slide.flowSteps && slide.flowSteps.length > 0 ? slide.flowSteps : steps;
                              const nextSteps = base.map((item, i) => (i === idx ? { ...item, detail: next } : item));
                              onUpdateSlide?.({ flowSteps: nextSteps });
                            }}
                            className="leading-snug"
                            style={{ color: theme.textMuted, fontSize: fs(12.2) }}
                          />
                        )}
                      </MovableRegion>
                      {idx < steps.length - 1 && (
                        <div
                          className={`shrink-0 font-bold select-none ${compact ? 'px-0.5 text-[6px]' : 'px-1.5 text-xl'}`}
                          style={{ color: theme.slideAccent }}
                        >
                          →
                        </div>
                      )}
                    </div>
                  );
                })}
              </MovableRegion>
              {slide.callout && !compact && (
                <MovableRegion
                  {...regionProps('callout', 'Callout Box')}
                  className="px-4 py-2 rounded-xl border font-medium shrink-0"
                  style={{
                    backgroundColor: theme.calloutBg,
                    borderColor: theme.calloutBorder,
                    color: theme.calloutText,
                    fontSize: fs(13),
                  }}
                >
                  <InlineEditText
                    as="div"
                    value={slide.callout}
                    editable={canEdit}
                    multiline
                    ariaLabel="Callout note"
                    onChange={(next) => onUpdateSlide?.({ callout: next })}
                  />
                </MovableRegion>
              )}
            </div>
          );
        })()}

        {/* Labeled Handwritten Map / Diagram Layout */}
        {slide.layout === 'labeled-diagram' && (
          <div className="h-full flex flex-col min-h-0">
            <MovableRegion {...regionProps('header', 'Title & Subtitle')}>
              {slide.kicker && (
                <MovableRegion
                  {...regionProps('kicker', 'Kicker')}
                  className={
                    compact
                      ? 'text-[4.5px] font-bold uppercase tracking-[0.12em] mb-0.5'
                      : 'text-[10.5px] font-bold uppercase tracking-[0.14em] mb-1'
                  }
                  style={{ color: theme.slideAccent }}
                >
                  <InlineEditText
                    value={slide.kicker}
                    editable={canEdit}
                    ariaLabel="Slide kicker"
                    onChange={(next) => onUpdateSlide?.({ kicker: next })}
                  />
                </MovableRegion>
              )}
              <div className="flex items-baseline justify-between gap-3">
                <MovableRegion {...regionProps('title', 'Heading')} className="min-w-0">
                  <h2
                    className={
                      compact
                        ? 'text-[9px] font-bold leading-tight truncate'
                        : 'text-[23px] md:text-[26px] font-bold leading-tight tracking-tight'
                    }
                    style={{
                      color: theme.text,
                      fontFamily: theme.displayFont,
                      fontSize: fs(24),
                    }}
                  >
                    <InlineEditText
                      value={slide.title || 'Labeled Map / Diagram'}
                      editable={canEdit}
                      ariaLabel="Diagram slide title"
                      onChange={(next) => onUpdateSlide?.({ title: next })}
                    />
                  </h2>
                </MovableRegion>
                {!compact && slide.subtitle && (
                  <MovableRegion {...regionProps('subtitle', 'Subtitle')} className="shrink-0 max-w-[38%]">
                    <p
                      className="text-[12px] truncate"
                      style={{ color: theme.textMuted }}
                    >
                      <InlineEditText
                        value={slide.subtitle}
                        editable={canEdit}
                        ariaLabel="Diagram subtitle"
                        onChange={(next) => onUpdateSlide?.({ subtitle: next })}
                      />
                    </p>
                  </MovableRegion>
                )}
              </div>
              <MovableRegion {...regionProps('accent', 'Accent Line')} className="w-fit">
                <div
                  className={compact ? 'h-[1px] w-6 mt-0.5 mb-1' : 'h-[2.5px] w-12 mt-1.5 mb-2.5'}
                  style={{ backgroundColor: theme.slideAccent }}
                />
              </MovableRegion>
            </MovableRegion>

            <MovableRegion
              {...regionProps('diagram', 'Labeled Map / Diagram')}
              className="flex-1 min-h-0 flex flex-col"
            >
              <LabeledDiagramStage
                slide={slide}
                theme={theme}
                fontScale={fontScale}
                compact={compact}
                editable={Boolean(editable && !compact && !moveActive)}
                addPinMode={addPinMode}
                selectedPinId={selectedPinId}
                onSelectPin={onSelectPin}
                onUpdateSlide={onUpdateSlide}
                showLabelsOverride={showLabelsOverride}
              />
            </MovableRegion>
          </div>
        )}

        {/* Mind Map / Concept Tree Diagram Layout */}
        {slide.layout === 'mindmap' && (() => {
          const fallbackMm = {
            center: slide.title || 'Core Topic',
            subtitle: slide.subtitle || '',
            style: 'radial' as const,
            branches: [
              {
                title: 'Branch 1',
                detail: 'Core concept',
                children: ['Point A', 'Point B'],
                accent: 'primary' as const,
              },
              {
                title: 'Branch 2',
                detail: 'Mechanism',
                children: ['Point C', 'Point D'],
                accent: 'secondary' as const,
              },
              {
                title: 'Branch 3',
                detail: 'Examples',
                children: ['Example 1', 'Example 2'],
                accent: 'primary' as const,
              },
              {
                title: 'Branch 4',
                detail: 'Key Exception',
                children: ['Exam tip'],
                accent: 'secondary' as const,
              },
            ],
          };
          const mm =
            slide.mindmapData && slide.mindmapData.branches && slide.mindmapData.branches.length > 0
              ? slide.mindmapData
              : fallbackMm;
          const branches = mm.branches.slice(0, compact ? 4 : fitMode ? 8 : 6);
          const isTree = mm.style === 'tree';
          const updateMindmap = (patch: Partial<typeof mm>) => {
            onUpdateSlide?.({ mindmapData: { ...mm, ...patch } });
          };
          const updateBranch = (bIdx: number, bPatch: Partial<(typeof branches)[number]>) => {
            const base = mm.branches.length > 0 ? mm.branches : branches;
            const nextBranches = base.map((b, i) => (i === bIdx ? { ...b, ...bPatch } : b));
            updateMindmap({ branches: nextBranches });
          };

          if (isTree) {
            const count = Math.max(1, branches.length);
            const xCenters = branches.map((_, i) => ((i + 0.5) / count) * 1000);
            return (
              <div className="flex flex-col h-full justify-between">
                <MovableRegion {...regionProps('header', 'Header')}>
                  <SlideHeader
                    kicker={slide.kicker || 'Concept Tree'}
                    title={slide.title}
                    subtitle={slide.subtitle}
                    accentColor={theme.slideAccent}
                    textColor={theme.text}
                    mutedColor={theme.textMuted}
                    displayFont={theme.displayFont}
                    logoDataUrl={logoDataUrl}
                    instituteName={instituteName}
                    showAccentRule={slide.showAccentRule}
                    compact={compact}
                    fontScale={fontScale}
                    editable={canEdit}
                    onUpdateSlide={onUpdateSlide}
                  />
                </MovableRegion>

                <MovableRegion
                  {...regionProps('mindmap', 'Concept Tree')}
                  className={`flex-1 min-h-0 flex flex-col justify-center ${compact ? 'my-0.5' : 'my-2'}`}
                >
                  {/* Top Root Node */}
                  <div className="flex justify-center shrink-0">
                    <MovableRegion
                      {...regionProps('mindmap-center', 'Center Topic')}
                      className={`text-center shadow-xs ${
                        compact ? 'rounded px-2 py-0.5 max-w-[65%]' : 'rounded-xl px-5 py-2.5 min-w-[210px] max-w-[440px]'
                      }`}
                      style={{
                        backgroundColor: theme.slideAccent,
                        color: '#FFFFFF',
                      }}
                    >
                      <InlineEditText
                        as="div"
                        value={mm.center}
                        editable={canEdit}
                        ariaLabel="Mind map center"
                        onChange={(next) => updateMindmap({ center: next })}
                        className={compact ? 'text-[5.5px] font-bold truncate' : 'font-bold leading-snug'}
                        style={{ fontFamily: theme.displayFont, fontSize: fs(15.5) }}
                      />
                      {mm.subtitle && !compact && (
                        <InlineEditText
                          as="div"
                          value={mm.subtitle}
                          editable={canEdit}
                          ariaLabel="Mind map subtitle"
                          onChange={(next) => updateMindmap({ subtitle: next })}
                          className="opacity-90 mt-0.5 leading-tight"
                          style={{ fontSize: fs(11) }}
                        />
                      )}
                    </MovableRegion>
                  </div>

                  {/* Connector Trunk & Bus */}
                  <svg
                    viewBox="0 0 1000 90"
                    preserveAspectRatio="none"
                    className={`w-full shrink-0 ${compact ? 'h-2' : 'h-7'}`}
                    aria-hidden="true"
                  >
                    <line
                      x1="500"
                      y1="0"
                      x2="500"
                      y2="45"
                      stroke={theme.slideAccent}
                      strokeWidth={compact ? 10 : 4}
                    />
                    {count > 1 && (
                      <line
                        x1={xCenters[0]}
                        y1="45"
                        x2={xCenters[count - 1]}
                        y2="45"
                        stroke={theme.surfaceBorder}
                        strokeWidth={compact ? 8 : 3.5}
                      />
                    )}
                    {xCenters.map((cx, i) => (
                      <line
                        key={i}
                        x1={cx}
                        y1="45"
                        x2={cx}
                        y2="90"
                        stroke={i % 2 === 0 ? theme.slideAccent : theme.secondaryAccent}
                        strokeWidth={compact ? 8 : 3.5}
                      />
                    ))}
                  </svg>

                  {/* Branch Columns */}
                  <div
                    className={`grid flex-1 min-h-0 ${compact ? 'gap-1' : 'gap-2.5'}`}
                    style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
                  >
                    {branches.map((br, bIdx) => {
                      const colAccent =
                        br.accent === 'secondary' || (br.accent !== 'primary' && bIdx % 2 === 1)
                          ? theme.secondaryAccent
                          : theme.slideAccent;
                      return (
                        <MovableRegion
                          key={bIdx}
                          {...regionProps(`mindmap-branch-${bIdx}`, `Branch ${bIdx + 1}`)}
                          className={`border flex flex-col justify-start min-w-0 ${
                            moveActive ? 'overflow-visible' : 'overflow-hidden'
                          } ${
                            compact ? 'rounded p-1' : 'rounded-xl p-2.5'
                          }`}
                          style={{
                            backgroundColor: theme.surface,
                            borderColor: theme.surfaceBorder,
                          }}
                        >
                          <div
                            className={compact ? 'h-0.5 w-full mb-0.5 rounded' : 'h-1 w-full mb-2 rounded-full'}
                            style={{ backgroundColor: colAccent }}
                          />
                          <InlineEditText
                            as="div"
                            value={br.title}
                            editable={canEdit}
                            multiline
                            ariaLabel={`Branch ${bIdx + 1} title`}
                            onChange={(next) => updateBranch(bIdx, { title: next })}
                            className={`font-bold leading-snug ${compact ? 'text-[5px] truncate' : 'mb-1'}`}
                            style={{
                              color: colAccent,
                              fontFamily: theme.displayFont,
                              fontSize: fs(count >= 5 ? 12 : 13.5),
                            }}
                          />
                          {!compact && br.detail && (
                            <InlineEditText
                              as="p"
                              value={br.detail}
                              editable={canEdit}
                              multiline
                              ariaLabel={`Branch ${bIdx + 1} detail`}
                              onChange={(next) => updateBranch(bIdx, { detail: next })}
                              className="leading-snug mb-1.5"
                              style={{ color: theme.textMuted, fontSize: fs(11) }}
                            />
                          )}
                          {!compact && br.children && br.children.length > 0 && (
                            <ul className="space-y-1 mt-0.5 border-t pt-1.5" style={{ borderColor: theme.surfaceBorder }}>
                              {br.children.slice(0, fitMode ? 8 : 5).map((child, cIdx) => (
                                <li
                                  key={cIdx}
                                  className="flex items-start gap-1.5 leading-snug"
                                  style={{ color: theme.text, fontSize: fs(count >= 5 ? 10.5 : 11.5) }}
                                >
                                  <span
                                    className="rounded-full shrink-0 h-1 w-1 mt-1.5"
                                    style={{ backgroundColor: colAccent }}
                                  />
                                  <InlineEditText
                                    as="span"
                                    value={child}
                                    editable={canEdit}
                                    ariaLabel={`Branch ${bIdx + 1} child ${cIdx + 1}`}
                                    onChange={(next) => {
                                      const nextChildren = (br.children || []).map((c, j) =>
                                        j === cIdx ? next : c,
                                      );
                                      updateBranch(bIdx, { children: nextChildren });
                                    }}
                                    className="flex-1 min-w-0"
                                  />
                                </li>
                              ))}
                            </ul>
                          )}
                        </MovableRegion>
                      );
                    })}
                  </div>
                </MovableRegion>
              </div>
            );
          }

          // Radial Hub & Spokes Mind Map
          const leftCount = Math.ceil(branches.length / 2);
          const leftBranches = branches.slice(0, leftCount).map((b, i) => ({ b, idx: i }));
          const rightBranches = branches.slice(leftCount).map((b, i) => ({ b, idx: leftCount + i }));

          const renderBranchCard = (br: (typeof branches)[number], realIdx: number) => {
            const colAccent =
              br.accent === 'secondary' || (br.accent !== 'primary' && realIdx % 2 === 1)
                ? theme.secondaryAccent
                : theme.slideAccent;
            return (
              <MovableRegion
                key={realIdx}
                {...regionProps(`mindmap-branch-${realIdx}`, `Branch ${realIdx + 1}`)}
                className={`border min-w-0 ${
                  compact ? 'rounded p-1' : 'rounded-xl px-3.5 py-2.5 shadow-xs'
                }`}
                style={{
                  backgroundColor: theme.surface,
                  borderColor: theme.surfaceBorder,
                }}
              >
                <div className="flex items-center gap-1.5">
                  <span
                    className={`rounded-full shrink-0 ${compact ? 'h-1 w-1' : 'h-2 w-2'}`}
                    style={{ backgroundColor: colAccent }}
                  />
                  <InlineEditText
                    as="div"
                    value={br.title}
                    editable={canEdit}
                    ariaLabel={`Branch ${realIdx + 1} title`}
                    onChange={(next) => updateBranch(realIdx, { title: next })}
                    className={`font-bold leading-snug flex-1 min-w-0 ${compact ? 'text-[5px] truncate' : ''}`}
                    style={{
                      color: colAccent,
                      fontFamily: theme.displayFont,
                      fontSize: fs(branches.length > 4 ? 12.5 : 13.5),
                    }}
                  />
                </div>
                {!compact && br.detail && (
                  <InlineEditText
                    as="p"
                    value={br.detail}
                    editable={canEdit}
                    ariaLabel={`Branch ${realIdx + 1} detail`}
                    onChange={(next) => updateBranch(realIdx, { detail: next })}
                    className="leading-snug mt-0.5 pl-3.5"
                    style={{ color: theme.textMuted, fontSize: fs(11) }}
                  />
                )}
                {!compact && br.children && br.children.length > 0 && (
                  <ul className="space-y-0.5 mt-1 pl-3.5">
                    {br.children.slice(0, fitMode ? 7 : 4).map((child, cIdx) => (
                      <li
                        key={cIdx}
                        className="flex items-start gap-1.5 leading-snug"
                        style={{ color: theme.text, fontSize: fs(branches.length > 4 ? 10.8 : 11.8) }}
                      >
                        <span className="opacity-60 shrink-0">•</span>
                        <InlineEditText
                          as="span"
                          value={child}
                          editable={canEdit}
                          ariaLabel={`Branch ${realIdx + 1} subpoint ${cIdx + 1}`}
                          onChange={(next) => {
                            const nextChildren = (br.children || []).map((c, j) =>
                              j === cIdx ? next : c,
                            );
                            updateBranch(realIdx, { children: nextChildren });
                          }}
                          className="flex-1 min-w-0"
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </MovableRegion>
            );
          };

          return (
            <div className="flex flex-col h-full justify-between">
              <MovableRegion {...regionProps('header', 'Header')}>
                <SlideHeader
                  kicker={slide.kicker || 'Mind Map'}
                  title={slide.title}
                  subtitle={slide.subtitle}
                  accentColor={theme.slideAccent}
                  textColor={theme.text}
                  mutedColor={theme.textMuted}
                  displayFont={theme.displayFont}
                  logoDataUrl={logoDataUrl}
                  instituteName={instituteName}
                  showAccentRule={slide.showAccentRule}
                  compact={compact}
                  fontScale={fontScale}
                  editable={canEdit}
                  onUpdateSlide={onUpdateSlide}
                />
              </MovableRegion>

              <MovableRegion
                {...regionProps('mindmap', 'Mind Map Diagram')}
                className={`relative flex-1 min-h-0 flex items-stretch justify-between ${compact ? 'gap-1 my-0.5' : 'gap-4 my-2'}`}
              >
                {/* Curved Bézier Spokes */}
                <svg
                  viewBox="0 0 1000 500"
                  preserveAspectRatio="none"
                  className="absolute inset-0 w-full h-full pointer-events-none"
                  aria-hidden="true"
                >
                  {leftBranches.map((item, i) => {
                    const y = ((i + 0.5) / Math.max(1, leftBranches.length)) * 500;
                    const strokeCol =
                      item.b.accent === 'secondary' || (item.b.accent !== 'primary' && item.idx % 2 === 1)
                        ? theme.secondaryAccent
                        : theme.slideAccent;
                    return (
                      <path
                        key={`l-${i}`}
                        d={`M 500 250 C 415 250, 390 ${y}, 325 ${y}`}
                        fill="none"
                        stroke={strokeCol}
                        strokeWidth={compact ? 5 : 2.6}
                        strokeOpacity={0.68}
                        strokeLinecap="round"
                      />
                    );
                  })}
                  {rightBranches.map((item, i) => {
                    const y = ((i + 0.5) / Math.max(1, rightBranches.length)) * 500;
                    const strokeCol =
                      item.b.accent === 'secondary' || (item.b.accent !== 'primary' && item.idx % 2 === 1)
                        ? theme.secondaryAccent
                        : theme.slideAccent;
                    return (
                      <path
                        key={`r-${i}`}
                        d={`M 500 250 C 585 250, 610 ${y}, 675 ${y}`}
                        fill="none"
                        stroke={strokeCol}
                        strokeWidth={compact ? 5 : 2.6}
                        strokeOpacity={0.68}
                        strokeLinecap="round"
                      />
                    );
                  })}
                </svg>

                {/* Left Branches */}
                <div className={`relative z-10 w-[33%] flex flex-col justify-around ${compact ? 'gap-0.5' : 'gap-2'}`}>
                  {leftBranches.map(({ b, idx }) => renderBranchCard(b, idx))}
                </div>

                {/* Central Hub */}
                <div className="relative z-10 w-[28%] flex items-center justify-center">
                  <MovableRegion
                    {...regionProps('mindmap-center', 'Center Topic')}
                    className={`w-full text-center shadow-sm border-2 ${
                      compact ? 'rounded-md px-1.5 py-1' : 'rounded-2xl px-4 py-4'
                    }`}
                    style={{
                      backgroundColor: theme.slideAccent,
                      borderColor: theme.slideAccent,
                      color: '#FFFFFF',
                    }}
                  >
                    <InlineEditText
                      as="div"
                      value={mm.center}
                      editable={canEdit}
                      multiline
                      ariaLabel="Central hub title"
                      onChange={(next) => updateMindmap({ center: next })}
                      className={compact ? 'text-[5.5px] font-bold leading-tight' : 'font-bold leading-snug'}
                      style={{ fontFamily: theme.displayFont, fontSize: fs(16) }}
                    />
                    {mm.subtitle && !compact && (
                      <InlineEditText
                        as="div"
                        value={mm.subtitle}
                        editable={canEdit}
                        multiline
                        ariaLabel="Central hub subtitle"
                        onChange={(next) => updateMindmap({ subtitle: next })}
                        className="opacity-90 mt-1 leading-snug"
                        style={{ fontSize: fs(11.5) }}
                      />
                    )}
                  </MovableRegion>
                </div>

                {/* Right Branches */}
                <div className={`relative z-10 w-[33%] flex flex-col justify-around ${compact ? 'gap-0.5' : 'gap-2'}`}>
                  {rightBranches.map(({ b, idx }) => renderBranchCard(b, idx))}
                </div>
              </MovableRegion>
            </div>
          );
        })()}

        {/* Layout H: Image + Text */}
        {slide.layout === 'image-text' && (
          <div className="flex flex-col h-full justify-between">
            <MovableRegion {...regionProps('header', 'Header')}>
              <SlideHeader
                kicker={slide.kicker || undefined}
                title={slide.title}
                subtitle={slide.subtitle}
                accentColor={theme.slideAccent}
                textColor={theme.text}
                mutedColor={theme.textMuted}
                displayFont={theme.displayFont}
                logoDataUrl={logoDataUrl}
                instituteName={instituteName}
                showAccentRule={slide.showAccentRule}
                compact={compact}
                fontScale={fontScale}
                editable={canEdit}
                onUpdateSlide={onUpdateSlide}
              />
            </MovableRegion>

            <div
              className={`grid grid-cols-12 items-center flex-1 ${
                compact ? 'gap-1.5 mt-1' : 'gap-7 mt-4'
              }`}
            >
              <div className="col-span-6 h-full flex flex-col justify-center">
                <MovableRegion
                  {...regionProps('image', 'Image Frame')}
                  className="w-full flex flex-col justify-center"
                >
                  <div
                    className={`relative overflow-hidden border flex flex-col items-center justify-center text-center ${
                      compact ? 'h-16 rounded' : 'h-[245px] md:h-[268px] rounded-2xl'
                    }`}
                    style={{
                      backgroundColor: theme.surfaceSoft,
                      borderColor: theme.surfaceBorder,
                    }}
                  >
                    {slide.imageDataUrl ? (
                      <img
                        src={slide.imageDataUrl}
                        alt={slide.imageCaption || slide.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <>
                        <ImageIcon
                          className={compact ? 'h-3 w-3 mb-0.5' : 'h-8 w-8 mb-2'}
                          style={{ color: theme.textMuted }}
                        />
                        <span
                          className={compact ? 'text-[5px] font-medium' : 'font-medium'}
                          style={{ color: theme.textMuted, fontSize: fs(12) }}
                        >
                          {slide.imageLabel || 'Visual placeholder'}
                        </span>
                      </>
                    )}
                  </div>
                </MovableRegion>
                {slide.imageCaption && !compact && (
                  <MovableRegion {...regionProps('image-caption', 'Image Caption')} className="mt-2 w-fit">
                    <p style={{ color: theme.textMuted, fontSize: fs(11) }}>
                      {slide.imageCaption}
                    </p>
                  </MovableRegion>
                )}
              </div>

              <MovableRegion
                {...regionProps('right', 'Right Column')}
                className="col-span-6 flex flex-col justify-center min-w-0"
              >
                {slide.rightHeading && (
                  <MovableRegion {...regionProps('right-heading', 'Right Heading')}>
                    <InlineEditText
                      as="h4"
                      value={slide.rightHeading}
                      editable={canEdit}
                      multiline
                      ariaLabel="Right column heading"
                      onChange={(next) => onUpdateSlide?.({ rightHeading: next })}
                      className={
                        compact ? 'text-[6.5px] font-bold mb-0.5' : 'font-bold mb-2 leading-snug'
                      }
                      style={{
                        color: theme.text,
                        fontFamily: theme.displayFont,
                        fontSize: fs(19.5),
                      }}
                    />
                  </MovableRegion>
                )}
                {slide.rightBody && !compact && (
                  <MovableRegion {...regionProps('right-body', 'Right Paragraph')}>
                    <InlineEditText
                      as="p"
                      value={slide.rightBody}
                      editable={canEdit}
                      multiline
                      ariaLabel="Right column body"
                      onChange={(next) => onUpdateSlide?.({ rightBody: next })}
                      className="leading-relaxed mb-3.5"
                      style={{ color: theme.textMuted, fontSize: fs(13.5) }}
                    />
                  </MovableRegion>
                )}
                <MovableRegion {...regionProps('bullets', 'Bullet List')}>
                  <ul className={compact ? 'space-y-0.5' : fitMode ? 'space-y-1' : 'space-y-2'}>
                    {(slide.bullets || []).slice(0, compact ? 3 : fitMode ? 12 : 4).map((b, i) => (
                      <MovableRegion key={i} {...regionProps(`bullet-${i}`, `Bullet ${i + 1}`)}>
                        <li
                          className={`flex items-start ${
                            compact ? 'gap-1 text-[5.5px]' : 'gap-2.5'
                          }`}
                          style={{ color: theme.text, fontSize: fs(13.5) }}
                        >
                          <span
                            className={`rounded-full shrink-0 ${
                              compact ? 'h-1 w-1 mt-1' : 'h-1.5 w-1.5 mt-2'
                            }`}
                            style={{ backgroundColor: palette.accent }}
                          />
                          <InlineEditText
                            as="span"
                            value={b}
                            editable={canEdit}
                            multiline
                            ariaLabel={`Bullet ${i + 1}`}
                            onChange={(next) => {
                              const updated = [...(slide.bullets || [])];
                              updated[i] = next;
                              onUpdateSlide?.({ bullets: updated });
                            }}
                            className={compact ? 'truncate' : 'leading-snug flex-1 min-w-0'}
                          />
                        </li>
                      </MovableRegion>
                    ))}
                  </ul>
                </MovableRegion>
              </MovableRegion>
            </div>
          </div>
        )}

        {/* Layout I: Quote / Key Takeaway */}
        {slide.layout === 'quote' && (
          <MovableRegion
            {...regionProps('quote', 'Quote Block')}
            className="flex flex-col justify-center h-full max-w-[84%] mx-auto text-center items-center"
          >
            <div
              className={`font-serif leading-none select-none ${
                compact ? 'text-[14px] mb-0.5' : 'text-6xl md:text-7xl mb-3'
              }`}
              style={{ color: palette.primary }}
            >
              “
            </div>
            <MovableRegion {...regionProps('quote-text', 'Quote Text')}>
              <InlineEditText
                as="blockquote"
                value={slide.quoteText || slide.title}
                editable={canEdit}
                multiline
                placeholder="Click to add quote"
                ariaLabel="Quote text"
                onChange={(next) => onUpdateSlide?.({ quoteText: next })}
                className={`font-bold leading-snug ${
                  compact ? 'text-[8px] line-clamp-3' : 'leading-[1.35]'
                }`}
                style={{
                  color: theme.text,
                  fontFamily: theme.displayFont,
                  fontSize: fs(26),
                  textWrap: 'balance',
                }}
              />
            </MovableRegion>
            <MovableRegion {...regionProps('accent', 'Divider Line')} className="w-fit">
              <div
                className={compact ? 'my-1.5 h-[1.5px] w-5' : 'my-6 h-[3px] w-12 rounded-full'}
                style={{ backgroundColor: palette.primary }}
              />
            </MovableRegion>
            {(slide.quoteAttribution || canEdit) && (
              <MovableRegion {...regionProps('quote-author', 'Attribution')}>
                <InlineEditText
                  as="div"
                  value={slide.quoteAttribution || ''}
                  editable={canEdit}
                  placeholder="Click to add attribution"
                  ariaLabel="Quote attribution"
                  onChange={(next) => onUpdateSlide?.({ quoteAttribution: next })}
                  className={compact ? 'text-[5.5px]' : 'font-medium'}
                  style={{ color: theme.textMuted, fontSize: fs(13.5) }}
                />
              </MovableRegion>
            )}
          </MovableRegion>
        )}

        {/* Layout J: Comparison */}
        {slide.layout === 'comparison' && (
          <div className="flex flex-col h-full justify-between">
            <MovableRegion {...regionProps('header', 'Header')}>
              <SlideHeader
                kicker={slide.kicker || undefined}
                title={slide.title}
                subtitle={slide.subtitle}
                accentColor={theme.slideAccent}
                textColor={theme.text}
                mutedColor={theme.textMuted}
                displayFont={theme.displayFont}
                logoDataUrl={logoDataUrl}
                instituteName={instituteName}
                showAccentRule={slide.showAccentRule}
                compact={compact}
                fontScale={fontScale}
                editable={canEdit}
                onUpdateSlide={onUpdateSlide}
              />
            </MovableRegion>

            <div
              className={`grid grid-cols-2 items-stretch my-auto ${
                compact ? 'gap-1.5 pt-1' : 'gap-6 pt-4 pb-1'
              }`}
            >
              {[
                { side: slide.comparisonLeft, color: palette.primary },
                { side: slide.comparisonRight, color: palette.accent },
              ].map(({ side, color }, sIdx) => (
                <MovableRegion
                  key={sIdx}
                  {...regionProps(sIdx === 0 ? 'left' : 'right', sIdx === 0 ? 'Left Column' : 'Right Column')}
                  className={`border flex flex-col justify-start ${
                    compact ? 'rounded p-1.5' : 'rounded-2xl p-6 min-h-[210px]'
                  }`}
                  style={{
                    backgroundColor: theme.surface,
                    borderColor: theme.surfaceBorder,
                    borderTopWidth: compact ? '2px' : '4px',
                    borderTopColor: color,
                  }}
                >
                  <MovableRegion
                    {...regionProps(sIdx === 0 ? 'left-title' : 'right-title', sIdx === 0 ? 'Left Title' : 'Right Title')}
                  >
                    <InlineEditText
                      as="div"
                      value={side?.title || `Column ${sIdx === 0 ? 'A' : 'B'}`}
                      editable={canEdit}
                      multiline
                      ariaLabel={`Comparison column ${sIdx === 0 ? 'left' : 'right'} title`}
                      onChange={(next) => {
                        const key = sIdx === 0 ? 'comparisonLeft' : 'comparisonRight';
                        onUpdateSlide?.({
                          [key]: { title: next, items: side?.items || [] },
                        } as Partial<Slide>);
                      }}
                      className={`font-bold ${
                        compact ? 'text-[6.5px] mb-1 truncate' : 'mb-4 leading-snug'
                      }`}
                      style={{ color, fontFamily: theme.displayFont, fontSize: fs(19) }}
                    />
                  </MovableRegion>
                  <ul className={compact ? 'space-y-0.5' : fitMode ? 'space-y-1.5' : 'space-y-2.5'}>
                    {(side?.items || []).slice(0, compact ? 3 : fitMode ? 12 : 5).map((item, iIdx) => (
                      <MovableRegion
                        key={iIdx}
                        {...regionProps(
                          `${sIdx === 0 ? 'left' : 'right'}-item-${iIdx}`,
                          `${sIdx === 0 ? 'Left' : 'Right'} Item ${iIdx + 1}`,
                        )}
                      >
                        <li
                          className={`flex items-start ${
                            compact ? 'gap-1 text-[5.3px]' : 'gap-2.5'
                          }`}
                          style={{ color: theme.text, fontSize: fs(14) }}
                        >
                          <span
                            className={`rounded-full shrink-0 ${
                              compact ? 'h-1 w-1 mt-0.5' : 'h-1.5 w-1.5 mt-2'
                            }`}
                            style={{ backgroundColor: color }}
                          />
                          <InlineEditText
                            as="span"
                            value={item}
                            editable={canEdit}
                            multiline
                            ariaLabel={`Comparison item ${iIdx + 1}`}
                            onChange={(next) => {
                              const key = sIdx === 0 ? 'comparisonLeft' : 'comparisonRight';
                              const nextItems = [...(side?.items || [])];
                              nextItems[iIdx] = next;
                              onUpdateSlide?.({
                                [key]: { title: side?.title || '', items: nextItems },
                              } as Partial<Slide>);
                            }}
                            className={compact ? 'truncate' : 'leading-snug flex-1 min-w-0'}
                          />
                        </li>
                      </MovableRegion>
                    ))}
                  </ul>
                </MovableRegion>
              ))}
            </div>
          </div>
        )}

        {/* Layout K: Full-Slide Visual */}
        {slide.layout === 'visual' && (
          <div className="flex flex-col h-full justify-between">
            <MovableRegion {...regionProps('header', 'Header')}>
              <SlideHeader
                kicker={slide.kicker || undefined}
                title={slide.title}
                subtitle={slide.subtitle}
                accentColor={theme.slideAccent}
                textColor={theme.text}
                mutedColor={theme.textMuted}
                displayFont={theme.displayFont}
                logoDataUrl={logoDataUrl}
                instituteName={instituteName}
                showAccentRule={slide.showAccentRule}
                compact={compact}
                fontScale={fontScale}
                editable={canEdit}
                onUpdateSlide={onUpdateSlide}
              />
            </MovableRegion>
            <MovableRegion
              {...regionProps('image', 'Visual Frame')}
              className={`flex-1 flex flex-col justify-center ${compact ? 'mt-1' : 'mt-4'}`}
            >
              <div
                className={`w-full overflow-hidden border flex flex-col items-center justify-center text-center ${
                  compact ? 'h-16 rounded' : 'flex-1 max-h-[300px] rounded-2xl'
                }`}
                style={{
                  backgroundColor: theme.surfaceSoft,
                  borderColor: theme.surfaceBorder,
                }}
              >
                {slide.imageDataUrl ? (
                  <img
                    src={slide.imageDataUrl}
                    alt={slide.imageCaption || slide.title}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <>
                    <ImageIcon
                      className={compact ? 'h-3.5 w-3.5 mb-0.5' : 'h-9 w-9 mb-2'}
                      style={{ color: theme.textMuted }}
                    />
                    <span
                      className={compact ? 'text-[5.5px] font-medium' : 'font-medium'}
                      style={{ color: theme.textMuted, fontSize: fs(13) }}
                    >
                      {slide.imageLabel || 'Upload diagram or map'}
                    </span>
                  </>
                )}
              </div>
              {slide.imageCaption && !compact && (
                <p
                  className="mt-2.5 text-center"
                  style={{ color: theme.textMuted, fontSize: fs(11.5) }}
                >
                  {slide.imageCaption}
                </p>
              )}
            </MovableRegion>
          </div>
        )}

        {/* MCQ Practice Layout */}
        {slide.layout === 'mcq' && (
          <div className="flex flex-col h-full justify-between">
            <MovableRegion
              {...regionProps('header', 'Question Header')}
              className="flex items-start justify-between gap-3"
            >
              <div className="min-w-0 flex-1">
                <MovableRegion
                  {...regionProps('kicker', 'Question Tag')}
                  className={`font-semibold tabular-nums ${
                    compact ? 'text-[5.5px] mb-0.5' : 'mb-1'
                  }`}
                  style={{ color: theme.slideAccent, fontSize: fs(12) }}
                >
                  Q{slide.questionNumber ?? slideNumber}
                  {slide.examTag && (
                    <>
                      <span className="mx-1.5 opacity-60">·</span>
                      {slide.examTag}
                    </>
                  )}
                  {slide.difficulty && (
                    <>
                      <span className="mx-1.5 opacity-60">·</span>
                      {slide.difficulty}
                    </>
                  )}
                </MovableRegion>
                <MovableRegion {...regionProps('title', 'Question Title')}>
                  <InlineEditText
                    as="h3"
                    value={slide.title}
                    editable={canEdit}
                    placeholder="Question title"
                    ariaLabel="MCQ title"
                    onChange={(next) => onUpdateSlide?.({ title: next })}
                    className={`font-bold ${
                      compact
                        ? 'text-[8.5px] truncate'
                        : 'leading-tight break-words'
                    }`}
                    style={{
                      color: theme.text,
                      fontFamily: theme.displayFont,
                      fontSize: fs(21),
                    }}
                  />
                </MovableRegion>
              </div>
              {logoDataUrl && !compact && (
                <MovableRegion {...regionProps('logo', 'Logo')} className="shrink-0">
                  <img
                    src={logoDataUrl}
                    alt={instituteName}
                    referrerPolicy="no-referrer"
                    className="h-9 w-9 object-contain shrink-0 opacity-90"
                  />
                </MovableRegion>
              )}
            </MovableRegion>

            {(() => {
              const resolved = getResolvedMcq(slide);
              return (
                <>
                  <MovableRegion
                    {...regionProps('question', 'Question Stem')}
                    className={`rounded-xl border ${
                      compact ? 'px-2 py-1 my-1' : 'px-5 py-3.5 my-3'
                    }`}
                    style={{
                      backgroundColor: theme.surface,
                      borderColor: theme.surfaceBorder,
                    }}
                  >
                    <InlineEditText
                      as="p"
                      value={resolved.questionText}
                      editable={canEdit}
                      multiline
                      placeholder="Click to edit question stem"
                      ariaLabel="Question stem"
                      onChange={(next) => onUpdateSlide?.({ questionText: next })}
                      className={compact ? 'text-[6.5px] line-clamp-2' : 'leading-snug font-medium whitespace-pre-line'}
                      style={{ color: theme.text, fontSize: fs(16.5) }}
                    />
                  </MovableRegion>

                  {resolved.options.length > 0 ? (
                    <MovableRegion
                      {...regionProps('options', 'Answer Options')}
                      className={`grid grid-cols-2 ${compact ? 'gap-1' : 'gap-3'}`}
                    >
                      {resolved.options.map((opt) => {
                        const isCorrect = showAnswer && slide.correctAnswer === opt.label;
                        return (
                          <MovableRegion
                            key={opt.label}
                            {...regionProps(`option-${opt.label}`, `Option ${opt.label}`)}
                            className={`rounded-xl border flex items-center transition-colors ${
                              compact ? 'px-1.5 py-0.5 gap-1' : 'px-4 py-2.5 gap-3'
                            }`}
                            style={{
                              backgroundColor: theme.surface,
                              borderColor: isCorrect ? theme.slideAccent : theme.surfaceBorder,
                              borderWidth: isCorrect && !compact ? '2px' : '1px',
                            }}
                          >
                            <span
                              className={`font-semibold shrink-0 ${compact ? 'text-[6px]' : ''}`}
                              style={{
                                color: isCorrect ? theme.slideAccent : theme.secondaryAccent,
                                fontSize: fs(14.5),
                              }}
                            >
                              {opt.label}.
                            </span>
                            <InlineEditText
                              as="span"
                              value={opt.text}
                              editable={canEdit}
                              placeholder={`Option ${opt.label}`}
                              ariaLabel={`Option ${opt.label}`}
                              onChange={(next) => patchOptionList('options', opt.label, next)}
                              className={`flex-1 min-w-0 ${
                                compact
                                  ? 'text-[6px] truncate'
                                  : 'leading-snug break-words'
                              } ${isCorrect ? 'font-semibold' : ''}`}
                              style={{ color: theme.text, fontSize: fs(14.5) }}
                            />
                          </MovableRegion>
                        );
                      })}
                    </MovableRegion>
                  ) : !compact ? (
                    <MovableRegion
                      {...regionProps('options', 'Answer Options')}
                      className="rounded-xl border border-dashed px-4 py-3 text-center"
                      style={{
                        borderColor: theme.surfaceBorder,
                        color: theme.textMuted,
                        fontSize: fs(13),
                      }}
                    >
                      Options were not detected for this question — add options A–D in Slide Studio.
                    </MovableRegion>
                  ) : null}

                  {showAnswer && (slide.correctAnswer || slide.explanation) && !compact && (
                    <MovableRegion
                      {...regionProps('explanation', 'Answer & Explanation')}
                      className="mt-3 px-4 py-2.5 rounded-xl border leading-snug"
                      style={{
                        backgroundColor: theme.calloutBg,
                        borderColor: theme.calloutBorder,
                        color: theme.calloutIsDark ? theme.calloutText : theme.text,
                        fontSize: fs(13),
                      }}
                    >
                      <span
                        className="font-semibold mr-2"
                        style={{
                          color: theme.calloutIsDark
                            ? palette.bookendAccent || theme.slideAccent
                            : theme.calloutText,
                        }}
                      >
                        Answer: {slide.correctAnswer || '—'}
                      </span>
                      <InlineEditText
                        as="span"
                        value={slide.explanation || ''}
                        editable={canEdit}
                        placeholder="Add explanation"
                        ariaLabel="MCQ explanation"
                        onChange={(next) => onUpdateSlide?.({ explanation: next })}
                        style={{
                          color: theme.calloutIsDark ? theme.calloutText : theme.textMuted,
                          opacity: theme.calloutIsDark ? 0.92 : 1,
                        }}
                      />
                    </MovableRegion>
                  )}
                </>
              );
            })()}
          </div>
        )}

        {/* Bilingual Split-Screen MCQ Layout (Hindi Left | English Right + Explanation Space) */}
        {slide.layout === 'mcq-bilingual' && (() => {
          const resolvedEn = getResolvedMcq(slide);
          const resolvedHi = getResolvedMcqHi(slide);
          const hiStem = resolvedHi.questionTextHi || resolvedEn.questionText || '';
          const enStem = resolvedEn.questionText || resolvedHi.questionTextHi || '';
          const maxStemLen = Math.max(hiStem.length, enStem.length);
          const maxStemLines = Math.max(hiStem.split('\n').length, enStem.split('\n').length);
          const score = maxStemLen + (maxStemLines - 1) * 35;
          const stemBase = score < 140 ? 12.8 : score < 240 ? 11.4 : score < 360 ? 10.2 : 9.2;
          const optBase = score < 200 ? 12 : score < 340 ? 11 : 10;
          return (
          <div className="flex flex-col h-full min-h-0 justify-between">
            <MovableRegion
              {...regionProps('header', 'Question Header')}
              className="flex items-start justify-between gap-3 shrink-0"
            >
              <div className="min-w-0 flex-1">
                <div
                  className={`font-semibold tabular-nums ${
                    compact ? 'text-[5.5px] mb-0.5' : 'mb-0.5'
                  }`}
                  style={{ color: theme.slideAccent, fontSize: fs(11.5) }}
                >
                  Q{slide.questionNumber ?? slideNumber}
                  <span className="mx-1.5 opacity-60">·</span>
                  HI | EN
                  {slide.examTag && (
                    <>
                      <span className="mx-1.5 opacity-60">·</span>
                      {slide.examTag}
                    </>
                  )}
                  {slide.difficulty && (
                    <>
                      <span className="mx-1.5 opacity-60">·</span>
                      {slide.difficulty}
                    </>
                  )}
                </div>
                {(slide.title || canEdit) && (
                  <InlineEditText
                    as="h3"
                    value={slide.title}
                    editable={canEdit}
                    placeholder="Question title"
                    ariaLabel="Bilingual question title"
                    onChange={(next) => onUpdateSlide?.({ title: next })}
                    className={`font-bold ${
                      compact
                        ? 'text-[7.5px] truncate'
                        : 'leading-tight truncate'
                    }`}
                    style={{
                      color: theme.text,
                      fontFamily: theme.displayFont,
                      fontSize: fs(16),
                    }}
                  />
                )}
              </div>
              {logoDataUrl && !compact && (
                <img
                  src={logoDataUrl}
                  alt={instituteName}
                  referrerPolicy="no-referrer"
                  className="h-8 w-8 object-contain shrink-0 opacity-90"
                />
              )}
            </MovableRegion>

            {/* 50/50 Split: Hindi Left | English Right */}
            <div
              className={`grid grid-cols-2 flex-1 min-h-0 ${
                compact ? 'gap-1.5 my-1' : 'gap-0 my-2'
              }`}
            >
              {/* Left Column — Hindi */}
              <MovableRegion
                {...regionProps('left', 'Hindi Column')}
                className={`flex flex-col min-w-0 min-h-0 ${
                  moveActive ? 'overflow-visible' : 'overflow-hidden'
                } ${
                  compact ? 'pr-1 border-r' : 'pr-4 border-r'
                }`}
                style={{ borderColor: theme.surfaceBorder }}
              >
                <div
                  className={`font-semibold shrink-0 ${
                    compact ? 'text-[5px] mb-0.5' : 'uppercase tracking-wider mb-1'
                  }`}
                  style={{ color: theme.slideAccent, fontSize: fs(10) }}
                >
                  हिन्दी
                </div>
                <MovableRegion {...regionProps('question-hi', 'Hindi Question')}>
                  <InlineEditText
                    as="p"
                    value={hiStem}
                    editable={canEdit}
                    multiline
                    placeholder="प्रश्न हिन्दी में…"
                    ariaLabel="Hindi question stem"
                    onChange={(next) => onUpdateSlide?.({ questionTextHi: next })}
                    className={`shrink-0 whitespace-pre-line ${
                      compact
                        ? 'text-[5.5px] leading-tight line-clamp-2 mb-0.5'
                        : 'leading-snug mb-2 font-medium break-words'
                    }`}
                    style={{ color: theme.text, fontSize: fs(stemBase) }}
                  />
                </MovableRegion>
                <div className={`flex flex-col ${compact ? 'gap-0.5' : 'gap-1.5'} mt-auto`}>
                  {(['A', 'B', 'C', 'D'] as const).map((lbl) => {
                    const hiOpt =
                      resolvedHi.optionsHi.find((o) => o.label === lbl) ||
                      resolvedEn.options.find((o) => o.label === lbl);
                    const isCorrect = showAnswer && slide.correctAnswer === lbl;
                    return (
                      <MovableRegion
                        key={`hi-${lbl}`}
                        {...regionProps(`option-hi-${lbl}`, `Hindi Option ${lbl}`)}
                        className={`rounded-lg border flex items-center min-w-0 ${
                          compact ? 'px-1 py-0.5 gap-1' : 'px-2.5 py-1.5 gap-2'
                        }`}
                        style={{
                          backgroundColor: theme.surface,
                          borderColor: isCorrect ? theme.slideAccent : theme.surfaceBorder,
                          borderWidth: isCorrect && !compact ? '2px' : '1px',
                        }}
                      >
                        <span
                          className={`font-mono font-semibold shrink-0 ${
                            compact ? 'text-[4.5px]' : ''
                          }`}
                          style={{
                            color: isCorrect ? theme.slideAccent : theme.secondaryAccent,
                            fontSize: fs(optBase),
                          }}
                        >
                          {lbl}.
                        </span>
                        <InlineEditText
                          as="span"
                          value={hiOpt?.text || ''}
                          editable={canEdit}
                          placeholder={`विकल्प ${lbl}`}
                          ariaLabel={`Hindi option ${lbl}`}
                          onChange={(next) => patchOptionList('optionsHi', lbl, next)}
                          className={`flex-1 min-w-0 ${
                            compact
                              ? 'text-[4.5px] truncate'
                              : 'leading-tight break-words'
                          } ${isCorrect ? 'font-semibold' : ''}`}
                          style={{ color: theme.text, fontSize: fs(optBase) }}
                        />
                      </MovableRegion>
                    );
                  })}
                </div>
              </MovableRegion>

              {/* Right Column — English */}
              <MovableRegion
                {...regionProps('right', 'English Column')}
                className={`flex flex-col min-w-0 min-h-0 ${
                  moveActive ? 'overflow-visible' : 'overflow-hidden'
                } ${compact ? 'pl-1' : 'pl-4'}`}
              >
                <div
                  className={`font-semibold shrink-0 ${
                    compact ? 'text-[5px] mb-0.5' : 'uppercase tracking-wider mb-1'
                  }`}
                  style={{ color: theme.secondaryAccent, fontSize: fs(10) }}
                >
                  English
                </div>
                <MovableRegion {...regionProps('question-en', 'English Question')}>
                  <InlineEditText
                    as="p"
                    value={enStem}
                    editable={canEdit}
                    multiline
                    placeholder="Question in English…"
                    ariaLabel="English question stem"
                    onChange={(next) => onUpdateSlide?.({ questionText: next })}
                    className={`shrink-0 whitespace-pre-line ${
                      compact
                        ? 'text-[5.5px] leading-tight line-clamp-2 mb-0.5'
                        : 'leading-snug mb-2 font-medium break-words'
                    }`}
                    style={{ color: theme.text, fontSize: fs(stemBase) }}
                  />
                </MovableRegion>
                <div className={`flex flex-col ${compact ? 'gap-0.5' : 'gap-1.5'} mt-auto`}>
                  {(['A', 'B', 'C', 'D'] as const).map((lbl) => {
                    const enOpt =
                      resolvedEn.options.find((o) => o.label === lbl) ||
                      resolvedHi.optionsHi.find((o) => o.label === lbl);
                    const isCorrect = showAnswer && slide.correctAnswer === lbl;
                    return (
                      <MovableRegion
                        key={`en-${lbl}`}
                        {...regionProps(`option-en-${lbl}`, `English Option ${lbl}`)}
                        className={`rounded-lg border flex items-center min-w-0 ${
                          compact ? 'px-1 py-0.5 gap-1' : 'px-2.5 py-1.5 gap-2'
                        }`}
                        style={{
                          backgroundColor: theme.surface,
                          borderColor: isCorrect ? theme.slideAccent : theme.surfaceBorder,
                          borderWidth: isCorrect && !compact ? '2px' : '1px',
                        }}
                      >
                        <span
                          className={`font-mono font-semibold shrink-0 ${
                            compact ? 'text-[4.5px]' : ''
                          }`}
                          style={{
                            color: isCorrect ? theme.slideAccent : theme.secondaryAccent,
                            fontSize: fs(optBase),
                          }}
                        >
                          {lbl}.
                        </span>
                        <InlineEditText
                          as="span"
                          value={enOpt?.text || ''}
                          editable={canEdit}
                          placeholder={`Option ${lbl}`}
                          ariaLabel={`English option ${lbl}`}
                          onChange={(next) => patchOptionList('options', lbl, next)}
                          className={`flex-1 min-w-0 ${
                            compact
                              ? 'text-[4.5px] truncate'
                              : 'leading-tight break-words'
                          } ${isCorrect ? 'font-semibold' : ''}`}
                          style={{ color: theme.text, fontSize: fs(optBase) }}
                        />
                      </MovableRegion>
                    );
                  })}
                </div>
              </MovableRegion>
            </div>

            {/* Bottom Explanation / Live Board Work Area */}
            <MovableRegion
              {...regionProps('explanation', 'Solving Space')}
              className={`rounded-xl border border-dashed shrink-0 flex flex-col justify-between ${
                compact ? 'px-1.5 py-1 h-[14px]' : 'px-4 py-2 min-h-[68px] md:min-h-[82px]'
              }`}
              style={{
                backgroundColor:
                  showAnswer && (slide.correctAnswer || slide.explanation || slide.explanationHi)
                    ? theme.calloutBg
                    : theme.surface,
                borderColor:
                  showAnswer && (slide.correctAnswer || slide.explanation || slide.explanationHi)
                    ? theme.calloutBorder
                    : theme.surfaceBorder,
              }}
            >
              {compact ? (
                <div
                  className="text-[4.2px] truncate"
                  style={{ color: theme.textMuted }}
                >
                  {showAnswer && slide.correctAnswer
                    ? `Ans: ${slide.correctAnswer} · हल / Explanation`
                    : 'हल / Explanation Space'}
                </div>
              ) : (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <div
                      className="leading-snug"
                      style={{
                        color:
                          showAnswer && (slide.correctAnswer || slide.explanation || slide.explanationHi)
                            ? theme.calloutIsDark
                              ? theme.calloutText
                              : theme.text
                            : theme.textMuted,
                        fontSize: fs(11.5),
                      }}
                    >
                      {showAnswer &&
                      (slide.correctAnswer || slide.explanation || slide.explanationHi) ? (
                        <>
                          <span
                            className="font-semibold mr-2"
                            style={{
                              color: theme.calloutIsDark
                                ? palette.bookendAccent || theme.slideAccent
                                : theme.calloutText,
                            }}
                          >
                            Answer: {slide.correctAnswer || '—'}
                          </span>
                          <span>
                            {[slide.explanationHi, slide.explanation]
                              .filter(Boolean)
                              .join('  |  ')}
                          </span>
                        </>
                      ) : (
                        <span className="font-semibold tracking-wide">
                          हल / Explanation Space
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="space-y-2 pt-1.5">
                    <div
                      className="border-b border-dotted opacity-45"
                      style={{ borderColor: theme.calloutIsDark && showAnswer ? theme.calloutText : theme.textMuted }}
                    />
                    <div
                      className="border-b border-dotted opacity-45"
                      style={{ borderColor: theme.calloutIsDark && showAnswer ? theme.calloutText : theme.textMuted }}
                    />
                  </div>
                </>
              )}
            </MovableRegion>
          </div>
          );
        })()}

        {/* Bilingual One-After-One MCQ Layout: Hindi Q → English Q below → Single-row (A)-(D) options → Large Solving Space */}
        {slide.layout === 'mcq-bilingual-stacked' && (() => {
          const resolvedEn = getResolvedMcq(slide);
          const resolvedHi = getResolvedMcqHi(slide);
          const hiStem = resolvedHi.questionTextHi;
          const enStem = resolvedEn.questionText;
          const showBothStems =
            Boolean(hiStem) &&
            Boolean(enStem) &&
            normalizeCompareText(hiStem) !== normalizeCompareText(enStem);
          const labels = ['A', 'B', 'C', 'D'] as const;
          const hasAnyOptions =
            resolvedEn.options.length > 0 || resolvedHi.optionsHi.length > 0;

          // Length-aware auto-fit so long multi-statement & Assertion-Reason questions never clip
          const combinedChars = hiStem.length + (showBothStems ? enStem.length : 0);
          const extraLines =
            Math.max(0, hiStem.split('\n').length - 1) +
            (showBothStems ? Math.max(0, enStem.split('\n').length - 1) : 0);
          const loadScore = combinedChars + extraLines * 28;
          const hiBase =
            loadScore < 130 ? 16 : loadScore < 260 ? 13.8 : loadScore < 420 ? 12 : 10.6;
          const enBase =
            loadScore < 130 ? 14 : loadScore < 260 ? 12.2 : loadScore < 420 ? 10.8 : 9.8;
          const optBase =
            loadScore < 130 ? 13.5 : loadScore < 260 ? 12.5 : loadScore < 420 ? 11.5 : 10.5;
          const compactGap = loadScore >= 260;

          return (
            <div className={`flex flex-col h-full min-h-0 ${compactGap ? 'gap-1.5' : 'gap-2 md:gap-2.5'}`}>
              {/* Header: Kicker + Question (Hindi FIRST, English BELOW) */}
              <MovableRegion
                {...regionProps('question', 'Bilingual Question')}
                className="flex items-start justify-between gap-3 shrink-0"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <MovableRegion
                    {...regionProps('kicker', 'Question Tag')}
                    className={`font-bold tabular-nums w-fit ${
                      compact ? 'text-[5px]' : 'tracking-wide'
                    }`}
                    style={{ color: theme.slideAccent, fontSize: fs(compactGap ? 11 : 12) }}
                  >
                    Q{slide.questionNumber ?? slideNumber}.
                    {slide.examTag && <span className="ml-1.5">[{slide.examTag}]</span>}
                    {slide.difficulty && (
                      <>
                        <span className="mx-1.5 opacity-60">·</span>
                        {slide.difficulty}
                      </>
                    )}
                  </MovableRegion>
                  {/* First block: Hindi question (or English fallback if Hindi missing) */}
                  <MovableRegion {...regionProps('question-hi', 'Hindi Question')}>
                    <InlineEditText
                      as="h3"
                      value={hiStem || enStem || slide.title}
                      editable={canEdit}
                      multiline
                      placeholder="Click to add question (Hindi)"
                      ariaLabel="Question stem in Hindi"
                      onChange={(next) =>
                        hiStem
                          ? onUpdateSlide?.({ questionTextHi: next })
                          : onUpdateSlide?.({ questionText: next })
                      }
                      className={`font-bold whitespace-pre-line break-words ${
                        compact ? 'text-[5.8px] leading-tight line-clamp-2' : 'leading-[1.28]'
                      }`}
                      style={{ color: theme.text, fontFamily: theme.displayFont, fontSize: fs(hiBase) }}
                    />
                  </MovableRegion>
                  {/* Second block: English question directly below Hindi */}
                  {showBothStems && (
                    <MovableRegion {...regionProps('question-en', 'English Question')}>
                      <InlineEditText
                        as="p"
                        value={enStem}
                        editable={canEdit}
                        multiline
                        placeholder="Click to add English translation"
                        ariaLabel="Question stem in English"
                        onChange={(next) => onUpdateSlide?.({ questionText: next })}
                        className={`font-semibold whitespace-pre-line break-words ${
                          compact ? 'text-[5px] leading-tight line-clamp-1 opacity-85' : 'leading-[1.26] opacity-90'
                        }`}
                        style={{ color: theme.text, fontFamily: theme.bodyFont, fontSize: fs(enBase) }}
                      />
                    </MovableRegion>
                  )}
                </div>
                {logoDataUrl && !compact && (
                  <MovableRegion {...regionProps('logo', 'Logo')} className="shrink-0">
                    <img
                      src={logoDataUrl}
                      alt={instituteName}
                      referrerPolicy="no-referrer"
                      className="h-8 w-8 object-contain shrink-0 opacity-90"
                    />
                  </MovableRegion>
                )}
              </MovableRegion>

              {/* Options: (A), (B), (C), (D) one after another, each option inline HI / EN */}
              {hasAnyOptions ? (
                <MovableRegion
                  {...regionProps('options', 'Options (A)-(D)')}
                  className={`flex flex-col shrink-0 ${compact ? 'gap-0.5' : compactGap ? 'gap-1' : 'gap-1.5'}`}
                >
                  {labels.map((lbl) => {
                    const hiRaw = resolvedHi.optionsHi.find((o) => o.label === lbl)?.text || '';
                    const enRaw = resolvedEn.options.find((o) => o.label === lbl)?.text || '';
                    const optText = joinInlineBilingualOption(hiRaw, enRaw);
                    if (!optText && !canEdit) return null;
                    const isCorrect = showAnswer && slide.correctAnswer === lbl;
                    const isEditingThis = canEdit && editingStackedOpt === lbl;

                    if (isEditingThis) {
                      return (
                        <div
                          key={`stk-edit-${lbl}`}
                          className="relative flex items-center gap-2 rounded-md px-2.5 py-1 border-[1.5px] border-[#1E40AF] bg-white/90 shadow-sm"
                          style={{ zIndex: 30 }}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <span className="font-bold shrink-0 text-[#1E40AF]" style={{ fontSize: fs(optBase) }}>
                            ({lbl})
                          </span>
                          <input
                            type="text"
                            autoFocus
                            value={hiRaw}
                            placeholder={`हिन्दी विकल्प ${lbl}`}
                            onChange={(e) => patchOptionList('optionsHi', lbl, e.target.value)}
                            onKeyDown={(e) => {
                              e.stopPropagation();
                              if (e.key === 'Escape' || e.key === 'Enter') setEditingStackedOpt(null);
                            }}
                            className="flex-1 min-w-0 bg-transparent border-b border-[#CBD5E1] focus:border-[#1E40AF] outline-none text-[#111827] py-0.5"
                            style={{ fontSize: fs(optBase * 0.92) }}
                          />
                          <span className="text-[#94A3B8] font-bold text-xs">/</span>
                          <input
                            type="text"
                            value={enRaw}
                            placeholder={`English option ${lbl}`}
                            onChange={(e) => patchOptionList('options', lbl, e.target.value)}
                            onKeyDown={(e) => {
                              e.stopPropagation();
                              if (e.key === 'Escape' || e.key === 'Enter') setEditingStackedOpt(null);
                            }}
                            className="flex-1 min-w-0 bg-transparent border-b border-[#CBD5E1] focus:border-[#1E40AF] outline-none text-[#111827] py-0.5"
                            style={{ fontSize: fs(optBase * 0.92) }}
                          />
                          <button
                            type="button"
                            onClick={() => setEditingStackedOpt(null)}
                            className="px-2 py-0.5 text-[10px] font-semibold rounded bg-[#1E40AF] text-white shrink-0"
                          >
                            Done
                          </button>
                        </div>
                      );
                    }

                    return (
                      <MovableRegion
                        key={`stk-${lbl}`}
                        {...regionProps(`option-${lbl}`, `Option (${lbl})`)}
                        className={`flex items-baseline min-w-0 rounded-md transition-colors ${
                          compact ? 'px-1 py-0.5 gap-1' : compactGap ? 'px-2 py-0.5 gap-2' : 'px-2.5 py-1 gap-2'
                        } ${
                          canEdit
                            ? 'cursor-text hover:outline hover:outline-[1.5px] hover:outline-dashed hover:outline-[#1E40AF]/60'
                            : ''
                        }`}
                        style={{
                          backgroundColor: isCorrect ? theme.calloutBg : 'transparent',
                          border: isCorrect
                            ? `${compact ? '0.75px' : '1.5px'} solid ${theme.slideAccent}`
                            : '1px solid transparent',
                        }}
                      >
                        <div
                          onClick={
                            canEdit
                              ? (e) => {
                                  e.stopPropagation();
                                  setEditingStackedOpt(lbl);
                                }
                              : undefined
                          }
                          title={canEdit ? 'Click to edit Hindi / English option' : undefined}
                          className="flex items-baseline gap-2 min-w-0 w-full"
                        >
                          <span
                            className={`font-bold shrink-0 ${compact ? 'text-[4.8px]' : ''}`}
                            style={{
                              color: isCorrect ? theme.slideAccent : theme.text,
                              fontSize: fs(optBase),
                            }}
                          >
                            ({lbl})
                          </span>
                          <span
                            className={`min-w-0 ${
                              compact
                                ? 'text-[4.8px] truncate'
                                : 'leading-snug break-words'
                            } ${isCorrect ? 'font-semibold' : 'font-normal'}`}
                            style={{
                              color: isCorrect && theme.calloutIsDark ? theme.calloutText : theme.text,
                              fontSize: fs(optBase),
                            }}
                          >
                            {optText || `Click to add option ${lbl}`}
                          </span>
                        </div>
                      </MovableRegion>
                    );
                  })}
                </MovableRegion>
              ) : !compact ? (
                <MovableRegion
                  {...regionProps('options', 'Options (A)-(D)')}
                  className="rounded-lg border border-dashed px-3 py-2 shrink-0"
                  style={{ borderColor: theme.surfaceBorder, color: theme.textMuted, fontSize: fs(12.5) }}
                >
                  Options missing — add options A–D in Slide Studio.
                </MovableRegion>
              ) : null}

              {/* Large open solving box matching classroom board screenshot */}
              <MovableRegion
                {...regionProps('explanation', 'Solving Space')}
                className={`flex-1 min-h-[44px] rounded-md border flex flex-col justify-start overflow-hidden ${
                  compact ? 'px-1.5 py-1' : 'px-4 py-2'
                }`}
                style={{
                  borderColor:
                    showAnswer && (slide.correctAnswer || slide.explanation || slide.explanationHi)
                      ? theme.slideAccent
                      : theme.surfaceBorder,
                  backgroundColor: 'transparent',
                }}
              >
                {compact ? (
                  <span className="text-[4.2px] opacity-60" style={{ color: theme.textMuted }}>
                    {showAnswer && slide.correctAnswer ? `Ans: (${slide.correctAnswer})` : 'Solving Space'}
                  </span>
                ) : showAnswer &&
                  (slide.correctAnswer || slide.explanation || slide.explanationHi) ? (
                  <div
                    className="pb-1.5 mb-1.5 border-b border-dashed leading-snug break-words"
                    style={{ borderColor: theme.surfaceBorder, color: theme.text, fontSize: fs(compactGap ? 11.5 : 12.8) }}
                  >
                    <span className="font-bold mr-2" style={{ color: theme.slideAccent }}>
                      Answer: {slide.correctAnswer ? `(${slide.correctAnswer})` : '—'}
                    </span>
                    <span style={{ color: theme.textMuted }}>
                      {[slide.explanationHi, slide.explanation].filter(Boolean).join('  |  ')}
                    </span>
                  </div>
                ) : (
                  <span
                    className="font-medium opacity-55"
                    style={{ color: theme.textMuted, fontSize: fs(11) }}
                  >
                    हल / Solving Space
                  </span>
                )}
              </MovableRegion>
            </div>
          );
        })()}

        {/* Formula Highlight Layout */}
        {slide.layout === 'formula' && (
          <div className="flex flex-col h-full justify-between">
            <MovableRegion {...regionProps('header', 'Header')}>
              <SlideHeader
                kicker={slide.kicker || 'Key Formula'}
                title={slide.title}
                subtitle={slide.subtitle}
                accentColor={theme.slideAccent}
                textColor={theme.text}
                mutedColor={theme.textMuted}
                displayFont={theme.displayFont}
                logoDataUrl={logoDataUrl}
                instituteName={instituteName}
                showAccentRule={slide.showAccentRule}
                compact={compact}
                fontScale={fontScale}
                editable={canEdit}
                onUpdateSlide={onUpdateSlide}
              />
            </MovableRegion>

            <MovableRegion
              {...regionProps('formula', 'Formula Box')}
              className={`rounded-2xl border flex flex-col items-center justify-center text-center ${
                compact ? 'px-2 py-1.5 my-1' : 'px-6 py-5 my-4'
              }`}
              style={{
                backgroundColor: theme.calloutIsDark ? theme.calloutBg : theme.surface,
                borderColor: theme.calloutIsDark ? theme.calloutBorder : theme.slideAccent,
              }}
            >
              <div
                className={compact ? 'text-[7px] truncate max-w-full' : ''}
                style={{
                  color: theme.calloutIsDark ? theme.calloutText : theme.slideAccent,
                  fontSize: fs(21),
                }}
              >
                {compact ? (
                  <span className="font-mono">{slide.formula}</span>
                ) : (
                  <MathBlock latex={slide.formula || ''} displayMode />
                )}
              </div>
              {slide.formulaCaption && !compact && (
                <p
                  className="mt-2"
                  style={{
                    color: theme.calloutIsDark
                      ? palette.bookendMuted || theme.calloutText
                      : theme.textMuted,
                    fontSize: fs(12.5),
                  }}
                >
                  {slide.formulaCaption}
                </p>
              )}
            </MovableRegion>

            {slide.bullets && slide.bullets.length > 0 && (
              <MovableRegion {...regionProps('bullets', 'Key Notes')}>
                <ul className={compact ? 'space-y-0.5' : fitMode ? 'space-y-1.5' : 'space-y-2.5'}>
                  {slide.bullets.slice(0, compact ? 3 : fitMode ? 12 : 5).map((b, i) => (
                    <MovableRegion
                      key={i}
                      {...regionProps(`bullet-${i}`, `Bullet ${i + 1}`)}
                      className={`flex items-start ${
                        compact ? 'gap-1 text-[5.8px]' : 'gap-3'
                      }`}
                      style={{ color: theme.text, fontSize: fs(14.5) }}
                    >
                      <span
                        className={`rounded-full shrink-0 ${
                          compact ? 'h-1 w-1 mt-1' : 'h-1.5 w-1.5 mt-2'
                        }`}
                        style={{ backgroundColor: theme.slideAccent }}
                      />
                      <InlineEditText
                        as="span"
                        value={b}
                        editable={canEdit}
                        multiline
                        ariaLabel={`Bullet ${i + 1}`}
                        onChange={(next) => {
                          const updated = [...(slide.bullets || [])];
                          updated[i] = next;
                          onUpdateSlide?.({ bullets: updated });
                        }}
                        className={compact ? 'truncate' : 'leading-snug flex-1 min-w-0'}
                      />
                    </MovableRegion>
                  ))}
                </ul>
              </MovableRegion>
            )}
          </div>
        )}

        {/* Worked Example Layout */}
        {slide.layout === 'worked-example' && (
          <div className="flex flex-col h-full justify-between">
            <MovableRegion {...regionProps('header', 'Header')}>
              <SlideHeader
                kicker={slide.kicker || 'Worked Example'}
                title={slide.title}
                subtitle={slide.subtitle}
                accentColor={theme.slideAccent}
                textColor={theme.text}
                mutedColor={theme.textMuted}
                displayFont={theme.displayFont}
                logoDataUrl={logoDataUrl}
                instituteName={instituteName}
                showAccentRule={slide.showAccentRule}
                compact={compact}
                fontScale={fontScale}
                editable={canEdit}
                onUpdateSlide={onUpdateSlide}
              />
            </MovableRegion>

            <MovableRegion
              {...regionProps('steps', 'Solution Steps')}
              className={compact ? 'space-y-1 my-1' : fitMode ? 'space-y-1.5 my-2' : 'space-y-2.5 my-3'}
            >
              {(slide.steps || []).slice(0, compact ? 3 : fitMode ? 8 : 4).map((st, idx) => (
                <MovableRegion
                  key={idx}
                  {...regionProps(`step-${idx}`, `Step ${idx + 1}`)}
                  className={`rounded-xl border flex items-center justify-between gap-4 ${
                    compact ? 'px-1.5 py-0.5' : 'px-4 py-2.5'
                  }`}
                  style={{
                    backgroundColor: theme.surface,
                    borderColor: theme.surfaceBorder,
                  }}
                >
                  <div className="min-w-0 flex-1">
                    <div
                      className={`font-semibold tabular-nums flex items-baseline gap-1 ${
                        compact ? 'text-[5.5px]' : ''
                      }`}
                      style={{ color: theme.slideAccent, fontSize: fs(12) }}
                    >
                      <span className="shrink-0">Step {idx + 1} ·</span>
                      <InlineEditText
                        as="span"
                        value={st.stepTitle}
                        editable={canEdit}
                        ariaLabel={`Step ${idx + 1} title`}
                        onChange={(next) => {
                          const nextSteps = (slide.steps || []).map((item, i) =>
                            i === idx ? { ...item, stepTitle: next } : item,
                          );
                          onUpdateSlide?.({ steps: nextSteps });
                        }}
                        className="flex-1 min-w-0"
                      />
                    </div>
                    {!compact && (
                      <InlineEditText
                        as="div"
                        value={st.content}
                        editable={canEdit}
                        multiline
                        ariaLabel={`Step ${idx + 1} content`}
                        onChange={(next) => {
                          const nextSteps = (slide.steps || []).map((item, i) =>
                            i === idx ? { ...item, content: next } : item,
                          );
                          onUpdateSlide?.({ steps: nextSteps });
                        }}
                        className="mt-0.5 leading-snug"
                        style={{ color: theme.text, fontSize: fs(13.5) }}
                      />
                    )}
                  </div>
                  {st.formula && !compact && (
                    <div
                      className="shrink-0"
                      style={{ color: theme.secondaryAccent, fontSize: fs(13.5) }}
                    >
                      <MathBlock latex={st.formula} displayMode={false} />
                    </div>
                  )}
                </MovableRegion>
              ))}
            </MovableRegion>

            {slide.callout && !compact && (
              <MovableRegion
                {...regionProps('callout', 'Callout Box')}
                className="px-4 py-2 rounded-xl border font-medium"
                style={{
                  backgroundColor: theme.calloutBg,
                  borderColor: theme.calloutBorder,
                  color: theme.calloutText,
                  fontSize: fs(13),
                }}
              >
                {slide.callout}
              </MovableRegion>
            )}
          </div>
        )}

        {/* Layout C / Summary: Standard Information */}
        {(slide.layout === 'concept' || slide.layout === 'summary') && (
          <div className="flex flex-col h-full justify-between">
            <MovableRegion {...regionProps('header', 'Header')}>
              <SlideHeader
                kicker={slide.kicker || (slide.layout === 'summary' ? 'Session Recap' : subject)}
                title={slide.title}
                subtitle={slide.subtitle}
                accentColor={theme.slideAccent}
                textColor={theme.text}
                mutedColor={theme.textMuted}
                displayFont={theme.displayFont}
                logoDataUrl={logoDataUrl}
                instituteName={instituteName}
                showAccentRule={slide.showAccentRule}
                compact={compact}
                fontScale={fontScale}
                editable={canEdit}
                onUpdateSlide={onUpdateSlide}
              />
            </MovableRegion>

            <MovableRegion
              {...regionProps('bullets', 'Bullet List')}
              className={
                compact
                  ? 'my-1 flex-1'
                  : fitMode
                    ? 'my-2 flex-1 flex flex-col justify-center'
                    : 'my-5 flex-1 flex flex-col justify-center'
              }
            >
              <ul className={compact ? 'space-y-1' : fitMode ? 'space-y-1.5' : 'space-y-3.5'}>
                {(slide.bullets || []).slice(0, compact ? 4 : fitMode ? 16 : 7).map((b, i) => (
                  <MovableRegion
                    key={i}
                    {...regionProps(`bullet-${i}`, `Bullet ${i + 1}`)}
                    className={`flex items-start ${compact ? 'gap-1 text-[5.8px]' : 'gap-3.5'}`}
                    style={{ color: theme.text, fontSize: fs(16.5) }}
                  >
                    <span
                      className={`rounded-full shrink-0 ${
                        compact ? 'h-1 w-1 mt-1' : 'h-2 w-2 mt-2'
                      }`}
                      style={{ backgroundColor: theme.slideAccent }}
                    />
                    <InlineEditText
                      as="span"
                      value={b}
                      editable={canEdit}
                      ariaLabel={`Bullet ${i + 1}`}
                      onChange={(next) => {
                        const updated = [...(slide.bullets || [])];
                        updated[i] = next;
                        onUpdateSlide?.({ bullets: updated });
                      }}
                      className={compact ? 'truncate' : 'leading-snug flex-1 min-w-0'}
                    />
                  </MovableRegion>
                ))}
              </ul>
            </MovableRegion>

            {slide.callout && !compact && (
              <MovableRegion
                {...regionProps('callout', 'Callout Box')}
                className="px-4 py-2.5 rounded-xl border font-medium"
                style={{
                  backgroundColor: theme.calloutBg,
                  borderColor: theme.calloutBorder,
                  color: theme.calloutText,
                  fontSize: fs(13),
                }}
              >
                <InlineEditText
                  as="div"
                  value={slide.callout}
                  editable={canEdit}
                  multiline
                  ariaLabel="Callout note"
                  onChange={(next) => onUpdateSlide?.({ callout: next })}
                />
              </MovableRegion>
            )}
          </div>
        )}
      </div>

      {/* Floating Draggable / Resizable Image Overlays (supported on ANY slide) */}
      <SlideImageOverlaysLayer
        overlays={slide.imageOverlays}
        editable={Boolean(editable && !compact)}
        compact={compact}
        selectedOverlayId={selectedOverlayId}
        onSelectOverlay={onSelectOverlay}
        onChangeOverlays={
          onUpdateSlide ? (next) => onUpdateSlide({ imageOverlays: next }) : undefined
        }
        onConvertToLabeledMap={onConvertOverlayToMap}
      />

      {/* visual-html-editor Style Active Element Selection Frame & Floating Toolbar */}
      <VisualSelectionOverlay slideKey={`${slide.id}-${slideNumber}`} />

      {/* Footer — quiet and consistent; omitted on Tribal Heritage cover/closing */}
      {!hideFooterOnBookend && (
        <MovableRegion
          {...regionProps('footer', 'Footer Bar')}
          className={`relative z-10 flex items-center justify-between shrink-0 ${
            compact ? 'px-3 py-1 text-[5px]' : 'px-[5.5%] py-2.5 text-[11px]'
          }`}
          style={{
            borderTop:
              theme.motifStyle === 'tribal-geometric'
                ? theme.isBookend
                  ? undefined
                  : `1px solid ${theme.surfaceBorder}`
                : `1px solid ${theme.footerBorder}`,
            color: theme.textMuted,
          }}
        >
          <span className="truncate max-w-[75%]">
            {footerText || instituteName}
            {!compact && classLabel && (
              <>
                {(footerText || instituteName) && <span className="mx-2 opacity-60">·</span>}
                {classLabel}
              </>
            )}
          </span>
          <span className="tabular-nums shrink-0 font-mono">
            {slideNumber} / {totalSlides}
          </span>
        </MovableRegion>
      )}
    </div>
  );
}
