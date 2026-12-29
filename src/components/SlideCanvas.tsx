import { Image as ImageIcon } from 'lucide-react';
import { BrandKit, ChartData, Slide } from '../types/deck';
import { getResolvedMcq, joinInlineBilingualOption, normalizeFontScale } from '../utils/mcqHelpers';
import { resolveSlideTheme } from '../utils/themeTokens';
import MathBlock from './MathBlock';

interface SlideCanvasProps {
  slide: Slide;
  slideNumber: number;
  totalSlides: number;
  brandKit: BrandKit;
  showAnswer?: boolean;
  compact?: boolean;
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
}) {
  const fs = (px: number) => (compact ? undefined : `${Math.round(px * fontScale * 10) / 10}px`);
  return (
    <div className="flex items-start justify-between gap-3 shrink-0">
      <div className="min-w-0">
        {kicker && (
          <div
            className={compact ? 'text-[5.5px] font-semibold mb-0.5' : 'font-semibold mb-1'}
            style={{ color: accentColor, fontSize: fs(12.5) }}
          >
            {kicker}
          </div>
        )}
        <h3
          className={`font-bold leading-tight break-words ${compact ? 'text-[8.5px] truncate' : ''}`}
          style={{ color: textColor, fontFamily: displayFont, fontSize: fs(26) }}
        >
          {title}
        </h3>
        {showAccentRule && !compact && (
          <div
            className="mt-2 h-[2.5px] w-10 rounded-full"
            style={{ backgroundColor: accentColor }}
          />
        )}
        {subtitle && !compact && (
          <p
            className="mt-1.5 leading-snug"
            style={{ color: mutedColor, fontSize: fs(14) }}
          >
            {subtitle}
          </p>
        )}
      </div>
      {logoDataUrl && !compact && (
        <img
          src={logoDataUrl}
          alt={instituteName}
          referrerPolicy="no-referrer"
          className="h-9 w-9 object-contain shrink-0 opacity-90"
        />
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

export default function SlideCanvas({
  slide,
  slideNumber,
  totalSlides,
  brandKit,
  showAnswer = true,
  compact = false,
}: SlideCanvasProps) {
  const { palette, instituteName, classLabel, footerText, logoDataUrl, instructorName, subject } =
    brandKit;
  const theme = resolveSlideTheme(palette, slide, slideNumber - 1);
  const fontScale = normalizeFontScale(brandKit.fontScale);
  const fs = (px: number) => (compact ? undefined : `${Math.round(px * fontScale * 10) / 10}px`);

  const scaleClass = compact
    ? 'text-[7px] leading-snug'
    : 'text-[15px] md:text-[16px] leading-relaxed';

  const hideFooterOnBookend =
    theme.motifStyle === 'tribal-geometric' &&
    (slide.layout === 'title' || slide.layout === 'closing');

  return (
    <div
      className={`slide-canvas-root relative aspect-[16/9] w-full overflow-hidden select-none flex flex-col justify-between ${scaleClass}`}
      style={{
        backgroundColor: theme.bg,
        color: theme.text,
        fontFamily: theme.bodyFont,
      }}
    >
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
        className={`relative z-10 flex-1 flex flex-col justify-center overflow-hidden ${
          compact ? 'px-3 py-1.5' : 'px-[5.5%] pt-[5%] pb-[3.5%]'
        }`}
      >
        {/* Layout A: Cover / Title */}
        {slide.layout === 'title' && (
          <div className="flex flex-col justify-center h-full max-w-[82%]">
            <div className={`flex items-center ${compact ? 'gap-1.5 mb-1.5' : 'gap-4 mb-5'}`}>
              {logoDataUrl && (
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
              )}
              <div
                className={`font-semibold tracking-wide ${
                  compact ? 'text-[6px]' : ''
                }`}
                style={{ color: theme.slideAccent, fontSize: fs(13) }}
              >
                {slide.kicker || `${instituteName} · ${classLabel}`}
              </div>
            </div>
            <h2
              className={`font-bold tracking-tight ${
                compact ? 'text-[11px] leading-tight mb-1' : 'leading-[1.16] mb-4'
              }`}
              style={{
                color: theme.text,
                fontFamily: theme.displayFont,
                fontSize: fs(39),
                textWrap: 'balance',
              }}
            >
              {slide.title}
            </h2>
            {slide.subtitle && (
              <p
                className={compact ? 'text-[6.5px] line-clamp-2' : 'max-w-2xl leading-snug'}
                style={{ color: theme.textMuted, fontSize: fs(17) }}
              >
                {slide.subtitle}
              </p>
            )}
            <div
              className={compact ? 'mt-2 h-[2px] w-6' : 'mt-7 h-[3.5px] w-14 rounded-full'}
              style={{ backgroundColor: theme.slideAccent }}
            />
            {!compact && (
              <div className="mt-4" style={{ color: theme.textMuted, fontSize: fs(13) }}>
                {subject}
                <span className="mx-2 opacity-60">·</span>
                {instructorName || instituteName}
              </div>
            )}
          </div>
        )}

        {/* Layout B: Section Divider */}
        {slide.layout === 'section' && (
          <div className="flex flex-col items-center justify-center text-center h-full px-6">
            {theme.isBookend && (
              <div
                className={compact ? 'mb-1.5 h-[2px] w-5' : 'mb-5 h-[3.5px] w-12 rounded-full'}
                style={{ backgroundColor: theme.slideAccent }}
              />
            )}
            <div
              className={
                compact ? 'text-[5.5px] font-semibold mb-1' : 'font-semibold mb-3'
              }
              style={{ color: theme.slideAccent, fontSize: fs(13) }}
            >
              {slide.kicker || 'Section'}
            </div>
            <h2
              className={`font-bold ${
                compact ? 'text-[10px]' : 'max-w-3xl leading-tight'
              }`}
              style={{
                color: theme.text,
                fontFamily: theme.displayFont,
                fontSize: fs(40),
                textWrap: 'balance',
              }}
            >
              {slide.title}
            </h2>
            {slide.subtitle && (
              <p
                className={compact ? 'text-[6px] mt-1 max-w-[85%]' : 'mt-4 max-w-xl leading-snug'}
                style={{ color: theme.textMuted, fontSize: fs(17) }}
              >
                {slide.subtitle}
              </p>
            )}
          </div>
        )}

        {/* Layout L: Closing / Thank You */}
        {slide.layout === 'closing' && (
          <div className="flex flex-col items-center justify-center text-center h-full px-6">
            <div
              className={compact ? 'mb-2 h-[2px] w-5' : 'mb-6 h-[3.5px] w-12 rounded-full'}
              style={{ backgroundColor: theme.slideAccent }}
            />
            <h2
              className={`font-bold ${
                compact ? 'text-[11px]' : 'leading-tight'
              }`}
              style={{
                color: theme.text,
                fontFamily: theme.displayFont,
                fontSize: fs(42),
                textWrap: 'balance',
              }}
            >
              {slide.title}
            </h2>
            {slide.subtitle && (
              <p
                className={compact ? 'text-[6px] mt-1 max-w-[85%]' : 'mt-4 max-w-xl leading-snug'}
                style={{ color: theme.textMuted, fontSize: fs(17) }}
              >
                {slide.subtitle}
              </p>
            )}
          </div>
        )}

        {/* Layout D: Two-Column Split (45 / 55) */}
        {slide.layout === 'two-column' && (
          <div className="flex flex-col h-full justify-between">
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
            />

            <div
              className={`grid grid-cols-12 items-stretch flex-1 min-h-0 ${
                compact ? 'gap-1.5 mt-1.5' : 'gap-6 mt-4 mb-1'
              }`}
            >
              {/* Left 5-col feature panel */}
              <div
                className={`col-span-5 flex flex-col justify-center overflow-hidden ${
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
                      : undefined,
                }}
              >
                {slide.leftPanel?.eyebrow && (
                  <div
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
                  >
                    {slide.leftPanel.eyebrow}
                  </div>
                )}
                {slide.leftPanel?.title && (
                  <div
                    className={
                      compact ? 'text-[7px] font-bold leading-tight' : 'font-bold leading-snug'
                    }
                    style={{ fontFamily: theme.displayFont, fontSize: fs(21) }}
                  >
                    {slide.leftPanel.title}
                  </div>
                )}
                {!compact && slide.leftPanel?.body && (
                  <p
                    className="mt-3 leading-relaxed opacity-90 whitespace-pre-line"
                    style={{ fontSize: fs(13.5) }}
                  >
                    {slide.leftPanel.body}
                  </p>
                )}
              </div>

              {/* Right 7-col content column */}
              <div className="col-span-7 flex flex-col justify-center min-w-0 overflow-hidden">
                {slide.rightHeading && (
                  <h4
                    className={
                      compact ? 'text-[6.5px] font-bold mb-0.5' : 'font-bold mb-2 leading-snug'
                    }
                    style={{
                      color: theme.slideAccent,
                      fontFamily: theme.displayFont,
                      fontSize: fs(18.5),
                    }}
                  >
                    {slide.rightHeading}
                  </h4>
                )}
                {slide.rightBody && !compact && (
                  <p
                    className="leading-relaxed mb-3.5 whitespace-pre-line"
                    style={{ color: theme.text, fontSize: fs(14) }}
                  >
                    {slide.rightBody}
                  </p>
                )}
                <ul className={compact ? 'space-y-0.5' : 'space-y-2.5'}>
                  {(slide.bullets || []).slice(0, compact ? 3 : 5).map((b, i) => (
                    <li
                      key={i}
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
                      <span className={compact ? 'truncate' : 'leading-snug'}>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}

        {/* Layout E: Three-Card Grid */}
        {slide.layout === 'card-grid-3' && (
          <div className="flex flex-col h-full justify-between">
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
            />
            <div
              className={`grid grid-cols-3 items-stretch my-auto ${
                compact ? 'gap-1.5 pt-1' : 'gap-5 pt-4 pb-2'
              }`}
            >
              {(slide.cards || []).slice(0, 3).map((card, i) => {
                const cardAccent =
                  card.accent === 'secondary' ? palette.accent : palette.primary;
                return (
                  <div
                    key={i}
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
                    <div
                      className={`font-bold leading-snug ${
                        compact ? 'text-[6.5px] truncate' : 'mb-2'
                      }`}
                      style={{
                        color: theme.text,
                        fontFamily: theme.displayFont,
                        fontSize: fs(17.5),
                      }}
                    >
                      {card.title}
                    </div>
                    {!compact && (
                      <p
                        className="leading-relaxed"
                        style={{ color: theme.textMuted, fontSize: fs(13) }}
                      >
                        {card.body}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Layout F: Four-Card Grid (2×2) */}
        {slide.layout === 'card-grid-4' && (
          <div className="flex flex-col h-full justify-between">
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
            />
            <div
              className={`grid grid-cols-2 items-stretch my-auto ${
                compact ? 'gap-1 pt-1' : 'gap-4 pt-4 pb-1'
              }`}
            >
              {(slide.cards || []).slice(0, 4).map((card, i) => {
                const cardAccent =
                  card.accent === 'secondary' ? palette.accent : palette.primary;
                return (
                  <div
                    key={i}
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
                      <div
                        className={`font-bold leading-snug ${
                          compact ? 'text-[6.5px] truncate' : 'mb-1'
                        }`}
                        style={{
                          color: theme.text,
                          fontFamily: theme.displayFont,
                          fontSize: fs(16.5),
                        }}
                      >
                        {card.title}
                      </div>
                      {!compact && (
                        <p
                          className="leading-snug"
                          style={{ color: theme.textMuted, fontSize: fs(13) }}
                        >
                          {card.body}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Layout G: Table / Data */}
        {slide.layout === 'table' && (
          <div className="flex flex-col h-full justify-between">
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
            />

            <div className={`w-full my-auto ${compact ? 'pt-1' : 'pt-4'}`}>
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
                          {hdr}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {(slide.tableRows || []).slice(0, compact ? 4 : 7).map((row, rIdx) => (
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
                                : `px-5 py-2.5 leading-snug ${cIdx === 0 ? 'font-semibold' : ''}`
                            }
                            style={{
                              color: cIdx === 0 && !compact ? palette.primary : theme.text,
                              fontSize: fs(12.8),
                            }}
                          >
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {slide.tableNote && !compact && (
                <p
                  className="mt-3 font-medium"
                  style={{ color: palette.primary, fontSize: fs(12) }}
                >
                  {slide.tableNote}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Chart / Graph Layout */}
        {slide.layout === 'chart' && (
          <div className="flex flex-col h-full justify-between">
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
            />
            <div className={`w-full my-auto ${compact ? 'pt-1' : 'pt-4'}`}>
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
                <p className="mt-2.5" style={{ color: theme.textMuted, fontSize: fs(11.5) }}>
                  {slide.chartData.sourceNote}
                </p>
              )}
            </div>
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
          ).slice(0, compact ? 4 : 5);
          return (
            <div className="flex flex-col h-full justify-between">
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
              />
              <div className={`relative w-full my-auto ${compact ? 'pt-2' : 'pt-8 pb-2'}`}>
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
                      <div key={idx} className="flex flex-col items-center text-center min-w-0">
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
                          <div
                            className={compact ? 'text-[5px] font-bold truncate' : 'font-bold leading-snug mb-1.5'}
                            style={{ color: theme.text, fontFamily: theme.displayFont, fontSize: fs(14.5) }}
                          >
                            {item.title}
                          </div>
                          {!compact && item.body && (
                            <p
                              className="leading-snug line-clamp-4"
                              style={{ color: theme.textMuted, fontSize: fs(12.2) }}
                            >
                              {item.body}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              {slide.callout && !compact && (
                <div
                  className="px-4 py-2 rounded-xl border font-medium shrink-0"
                  style={{
                    backgroundColor: theme.calloutBg,
                    borderColor: theme.calloutBorder,
                    color: theme.calloutText,
                    fontSize: fs(13),
                  }}
                >
                  {slide.callout}
                </div>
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
          ).slice(0, 4);
          const cols = stats.length === 4 ? 'grid-cols-4' : stats.length === 2 ? 'grid-cols-2' : 'grid-cols-3';
          return (
            <div className="flex flex-col h-full justify-between">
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
              />
              <div className={`grid ${cols} items-stretch my-auto ${compact ? 'gap-1 pt-1' : 'gap-5 pt-4 pb-2'}`}>
                {stats.map((st, idx) => {
                  const accentCol = idx % 2 === 0 ? theme.slideAccent : theme.secondaryAccent;
                  return (
                    <div
                      key={idx}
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
                      <div
                        className={`font-extrabold tabular-nums tracking-tight leading-none ${
                          compact ? 'text-[8px] truncate' : ''
                        }`}
                        style={{
                          color: accentCol,
                          fontFamily: theme.displayFont,
                          fontSize: fs(stats.length === 4 ? 30 : 38),
                        }}
                      >
                        {st.value}
                      </div>
                      <div className={compact ? 'mt-0.5' : 'mt-4'}>
                        <div
                          className={`font-bold leading-snug ${compact ? 'text-[5.5px] truncate' : ''}`}
                          style={{ color: theme.text, fontSize: fs(15) }}
                        >
                          {st.label}
                        </div>
                        {!compact && st.detail && (
                          <p
                            className="mt-1.5 leading-snug line-clamp-3"
                            style={{ color: theme.textMuted, fontSize: fs(12.5) }}
                          >
                            {st.detail}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              {slide.callout && !compact && (
                <div
                  className="px-4 py-2 rounded-xl border font-medium shrink-0"
                  style={{
                    backgroundColor: theme.calloutBg,
                    borderColor: theme.calloutBorder,
                    color: theme.calloutText,
                    fontSize: fs(13),
                  }}
                >
                  {slide.callout}
                </div>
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
          ).slice(0, compact ? 4 : 5);
          return (
            <div className="flex flex-col h-full justify-between">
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
              />
              <div className={`flex items-stretch justify-between w-full my-auto ${compact ? 'gap-0.5 pt-1' : 'gap-2.5 pt-4 pb-2'}`}>
                {steps.map((st, idx) => {
                  const accentCol = idx % 2 === 0 ? theme.slideAccent : theme.secondaryAccent;
                  return (
                    <div key={idx} className="flex items-center flex-1 min-w-0">
                      <div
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
                        <div
                          className={`font-bold leading-snug ${compact ? 'text-[5.5px] truncate' : 'mb-1.5'}`}
                          style={{ color: theme.text, fontFamily: theme.displayFont, fontSize: fs(15) }}
                        >
                          {st.title}
                        </div>
                        {!compact && st.detail && (
                          <p
                            className="leading-snug line-clamp-4"
                            style={{ color: theme.textMuted, fontSize: fs(12.2) }}
                          >
                            {st.detail}
                          </p>
                        )}
                      </div>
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
              </div>
              {slide.callout && !compact && (
                <div
                  className="px-4 py-2 rounded-xl border font-medium shrink-0"
                  style={{
                    backgroundColor: theme.calloutBg,
                    borderColor: theme.calloutBorder,
                    color: theme.calloutText,
                    fontSize: fs(13),
                  }}
                >
                  {slide.callout}
                </div>
              )}
            </div>
          );
        })()}

        {/* Layout H: Image + Text */}
        {slide.layout === 'image-text' && (
          <div className="flex flex-col h-full justify-between">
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
            />

            <div
              className={`grid grid-cols-12 items-center flex-1 ${
                compact ? 'gap-1.5 mt-1' : 'gap-7 mt-4'
              }`}
            >
              <div className="col-span-6 h-full flex flex-col justify-center">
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
                {slide.imageCaption && !compact && (
                  <p className="mt-2" style={{ color: theme.textMuted, fontSize: fs(11) }}>
                    {slide.imageCaption}
                  </p>
                )}
              </div>

              <div className="col-span-6 flex flex-col justify-center min-w-0">
                {slide.rightHeading && (
                  <h4
                    className={
                      compact ? 'text-[6.5px] font-bold mb-0.5' : 'font-bold mb-2 leading-snug'
                    }
                    style={{
                      color: theme.text,
                      fontFamily: theme.displayFont,
                      fontSize: fs(19.5),
                    }}
                  >
                    {slide.rightHeading}
                  </h4>
                )}
                {slide.rightBody && !compact && (
                  <p
                    className="leading-relaxed mb-3.5"
                    style={{ color: theme.textMuted, fontSize: fs(13.5) }}
                  >
                    {slide.rightBody}
                  </p>
                )}
                <ul className={compact ? 'space-y-0.5' : 'space-y-2'}>
                  {(slide.bullets || []).slice(0, compact ? 3 : 4).map((b, i) => (
                    <li
                      key={i}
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
                      <span className={compact ? 'truncate' : ''}>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}

        {/* Layout I: Quote / Key Takeaway */}
        {slide.layout === 'quote' && (
          <div className="flex flex-col justify-center h-full max-w-[84%] mx-auto text-center items-center">
            <div
              className={`font-serif leading-none select-none ${
                compact ? 'text-[14px] mb-0.5' : 'text-6xl md:text-7xl mb-3'
              }`}
              style={{ color: palette.primary }}
            >
              “
            </div>
            <blockquote
              className={`font-bold leading-snug ${
                compact ? 'text-[8px] line-clamp-3' : 'leading-[1.35]'
              }`}
              style={{
                color: theme.text,
                fontFamily: theme.displayFont,
                fontSize: fs(26),
                textWrap: 'balance',
              }}
            >
              {slide.quoteText || slide.title}
            </blockquote>
            <div
              className={compact ? 'my-1.5 h-[1.5px] w-5' : 'my-6 h-[3px] w-12 rounded-full'}
              style={{ backgroundColor: palette.primary }}
            />
            {slide.quoteAttribution && (
              <div
                className={compact ? 'text-[5.5px]' : 'font-medium'}
                style={{ color: theme.textMuted, fontSize: fs(13.5) }}
              >
                {slide.quoteAttribution}
              </div>
            )}
          </div>
        )}

        {/* Layout J: Comparison */}
        {slide.layout === 'comparison' && (
          <div className="flex flex-col h-full justify-between">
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
            />

            <div
              className={`grid grid-cols-2 items-stretch my-auto ${
                compact ? 'gap-1.5 pt-1' : 'gap-6 pt-4 pb-1'
              }`}
            >
              {[
                { side: slide.comparisonLeft, color: palette.primary },
                { side: slide.comparisonRight, color: palette.accent },
              ].map(({ side, color }, sIdx) => (
                <div
                  key={sIdx}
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
                  <div
                    className={`font-bold ${
                      compact ? 'text-[6.5px] mb-1 truncate' : 'mb-4 leading-snug'
                    }`}
                    style={{ color, fontFamily: theme.displayFont, fontSize: fs(19) }}
                  >
                    {side?.title || `Column ${sIdx === 0 ? 'A' : 'B'}`}
                  </div>
                  <ul className={compact ? 'space-y-0.5' : 'space-y-2.5'}>
                    {(side?.items || []).slice(0, compact ? 3 : 5).map((item, iIdx) => (
                      <li
                        key={iIdx}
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
                        <span className={compact ? 'truncate' : 'leading-snug'}>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Layout K: Full-Slide Visual */}
        {slide.layout === 'visual' && (
          <div className="flex flex-col h-full justify-between">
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
            />
            <div className={`flex-1 flex flex-col justify-center ${compact ? 'mt-1' : 'mt-4'}`}>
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
            </div>
          </div>
        )}

        {/* MCQ Practice Layout */}
        {slide.layout === 'mcq' && (
          <div className="flex flex-col h-full justify-between">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div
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
                </div>
                <h3
                  className={`font-bold ${
                    compact
                      ? 'text-[8.5px] truncate'
                      : 'leading-tight line-clamp-2 break-words'
                  }`}
                  style={{
                    color: theme.text,
                    fontFamily: theme.displayFont,
                    fontSize: fs(21),
                  }}
                >
                  {slide.title}
                </h3>
              </div>
              {logoDataUrl && !compact && (
                <img
                  src={logoDataUrl}
                  alt={instituteName}
                  referrerPolicy="no-referrer"
                  className="h-9 w-9 object-contain shrink-0 opacity-90"
                />
              )}
            </div>

            {(() => {
              const resolved = getResolvedMcq(slide);
              return (
                <>
                  <div
                    className={`rounded-xl border ${
                      compact ? 'px-2 py-1 my-1' : 'px-5 py-3.5 my-3'
                    }`}
                    style={{
                      backgroundColor: theme.surface,
                      borderColor: theme.surfaceBorder,
                    }}
                  >
                    <p
                      className={compact ? 'text-[6.5px] line-clamp-2' : 'leading-snug font-medium'}
                      style={{ color: theme.text, fontSize: fs(16.5) }}
                    >
                      {resolved.questionText}
                    </p>
                  </div>

                  {resolved.options.length > 0 ? (
                    <div className={`grid grid-cols-2 ${compact ? 'gap-1' : 'gap-3'}`}>
                      {resolved.options.map((opt) => {
                        const isCorrect = showAnswer && slide.correctAnswer === opt.label;
                        return (
                          <div
                            key={opt.label}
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
                            <span
                              className={`${
                                compact
                                  ? 'text-[6px] truncate'
                                  : 'leading-snug break-words line-clamp-3'
                              } ${isCorrect ? 'font-semibold' : ''}`}
                              style={{ color: theme.text, fontSize: fs(14.5) }}
                            >
                              {opt.text}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  ) : !compact ? (
                    <div
                      className="rounded-xl border border-dashed px-4 py-3 text-center"
                      style={{
                        borderColor: theme.surfaceBorder,
                        color: theme.textMuted,
                        fontSize: fs(13),
                      }}
                    >
                      Options were not detected for this question — add options A–D in Slide Studio.
                    </div>
                  ) : null}

                  {showAnswer && (slide.correctAnswer || slide.explanation) && !compact && (
                    <div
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
                      <span
                        style={{
                          color: theme.calloutIsDark ? theme.calloutText : theme.textMuted,
                          opacity: theme.calloutIsDark ? 0.92 : 1,
                        }}
                      >
                        {slide.explanation}
                      </span>
                    </div>
                  )}
                </>
              );
            })()}
          </div>
        )}

        {/* Bilingual Split-Screen MCQ Layout (Hindi Left | English Right + Explanation Space) */}
        {slide.layout === 'mcq-bilingual' && (
          <div className="flex flex-col h-full min-h-0 justify-between">
            <div className="flex items-start justify-between gap-3 shrink-0">
              <div className="min-w-0">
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
                {slide.title && (
                  <h3
                    className={`font-bold ${
                      compact
                        ? 'text-[7.5px] truncate'
                        : 'leading-tight truncate'
                    }`}
                    style={{
                      color: theme.text,
                      fontFamily: theme.displayFont,
                      fontSize: fs(16.5),
                    }}
                  >
                    {slide.title}
                  </h3>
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
            </div>

            {/* 50/50 Split: Hindi Left | English Right */}
            <div
              className={`grid grid-cols-2 flex-1 min-h-0 ${
                compact ? 'gap-1.5 my-1' : 'gap-0 my-2.5'
              }`}
            >
              {/* Left Column — Hindi */}
              <div
                className={`flex flex-col min-w-0 min-h-0 ${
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
                <p
                  className={`shrink-0 whitespace-pre-line ${
                    compact
                      ? 'text-[5.5px] leading-tight line-clamp-2 mb-0.5'
                      : 'leading-snug line-clamp-6 mb-2 font-medium'
                  }`}
                  style={{ color: theme.text, fontSize: fs(12.5) }}
                >
                  {slide.questionTextHi || slide.questionText || slide.subtitle || slide.bullets?.join('\n') || ''}
                </p>
                <div className={`flex flex-col ${compact ? 'gap-0.5' : 'gap-1.5'} mt-auto`}>
                  {(['A', 'B', 'C', 'D'] as const).map((lbl) => {
                    const hiOpt =
                      slide.optionsHi?.find((o) => o.label === lbl) ||
                      slide.options?.find((o) => o.label === lbl);
                    const isCorrect = showAnswer && slide.correctAnswer === lbl;
                    return (
                      <div
                        key={`hi-${lbl}`}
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
                            fontSize: fs(12),
                          }}
                        >
                          {lbl}.
                        </span>
                        <span
                          className={`${
                            compact
                              ? 'text-[4.5px] truncate'
                              : 'leading-tight line-clamp-2 break-words'
                          } ${isCorrect ? 'font-semibold' : ''}`}
                          style={{ color: theme.text, fontSize: fs(12) }}
                        >
                          {hiOpt?.text || ''}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Right Column — English */}
              <div
                className={`flex flex-col min-w-0 min-h-0 ${compact ? 'pl-1' : 'pl-4'}`}
              >
                <div
                  className={`font-semibold shrink-0 ${
                    compact ? 'text-[5px] mb-0.5' : 'uppercase tracking-wider mb-1'
                  }`}
                  style={{ color: theme.secondaryAccent, fontSize: fs(10) }}
                >
                  English
                </div>
                <p
                  className={`shrink-0 whitespace-pre-line ${
                    compact
                      ? 'text-[5.5px] leading-tight line-clamp-2 mb-0.5'
                      : 'leading-snug line-clamp-6 mb-2 font-medium'
                  }`}
                  style={{ color: theme.text, fontSize: fs(12.5) }}
                >
                  {slide.questionText || slide.subtitle || slide.questionTextHi || slide.bullets?.join('\n') || ''}
                </p>
                <div className={`flex flex-col ${compact ? 'gap-0.5' : 'gap-1.5'} mt-auto`}>
                  {(['A', 'B', 'C', 'D'] as const).map((lbl) => {
                    const enOpt =
                      slide.options?.find((o) => o.label === lbl) ||
                      slide.optionsHi?.find((o) => o.label === lbl);
                    const isCorrect = showAnswer && slide.correctAnswer === lbl;
                    return (
                      <div
                        key={`en-${lbl}`}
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
                            fontSize: fs(12),
                          }}
                        >
                          {lbl}.
                        </span>
                        <span
                          className={`${
                            compact
                              ? 'text-[4.5px] truncate'
                              : 'leading-tight line-clamp-2 break-words'
                          } ${isCorrect ? 'font-semibold' : ''}`}
                          style={{ color: theme.text, fontSize: fs(12) }}
                        >
                          {enOpt?.text || ''}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Bottom Explanation / Live Board Work Area */}
            <div
              className={`rounded-xl border border-dashed shrink-0 flex flex-col justify-between ${
                compact ? 'px-1.5 py-1 h-[14px]' : 'px-4 py-2 min-h-[78px] md:min-h-[96px]'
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
                      className="leading-snug line-clamp-2"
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
                  <div className="space-y-2.5 pt-2">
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
            </div>
          </div>
        )}

        {/* Bilingual One-After-One MCQ Layout: Hindi Q → English Q below → Single-row (A)-(D) options → Large Solving Space */}
        {slide.layout === 'mcq-bilingual-stacked' && (() => {
          const resolvedEn = getResolvedMcq(slide);
          const hiStem = (slide.questionTextHi || '').trim();
          const enStem = resolvedEn.questionText;
          const showBothStems =
            Boolean(hiStem) && Boolean(enStem) && hiStem.toLowerCase() !== enStem.toLowerCase();
          const labels = ['A', 'B', 'C', 'D'] as const;
          const hasAnyOptions =
            resolvedEn.options.length > 0 ||
            (slide.optionsHi || []).some((o) => (o?.text || '').trim().length > 0);
          return (
            <div className="flex flex-col h-full min-h-0 gap-2 md:gap-2.5">
              {/* Header: Kicker + Question (Hindi FIRST, English BELOW) */}
              <div className="flex items-start justify-between gap-3 shrink-0">
                <div className="min-w-0 flex-1 space-y-1">
                  <div
                    className={`font-bold tabular-nums ${
                      compact ? 'text-[5px]' : 'tracking-wide'
                    }`}
                    style={{ color: theme.slideAccent, fontSize: fs(12) }}
                  >
                    Q{slide.questionNumber ?? slideNumber}.
                    {slide.examTag && <span className="ml-1.5">[{slide.examTag}]</span>}
                    {slide.difficulty && (
                      <>
                        <span className="mx-1.5 opacity-60">·</span>
                        {slide.difficulty}
                      </>
                    )}
                  </div>
                  {/* First line: Hindi question */}
                  <h3
                    className={`font-bold whitespace-pre-line ${
                      compact ? 'text-[5.8px] leading-tight line-clamp-2' : 'leading-[1.3] line-clamp-4'
                    }`}
                    style={{ color: theme.text, fontFamily: theme.displayFont, fontSize: fs(17) }}
                  >
                    {hiStem || enStem || slide.title}
                  </h3>
                  {/* Second line: English question directly below Hindi */}
                  {showBothStems && (
                    <p
                      className={`font-semibold whitespace-pre-line ${
                        compact ? 'text-[5px] leading-tight line-clamp-1 opacity-85' : 'leading-[1.28] line-clamp-4 opacity-90'
                      }`}
                      style={{ color: theme.text, fontFamily: theme.bodyFont, fontSize: fs(15) }}
                    >
                      {enStem}
                    </p>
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
              </div>

              {/* Options: (A), (B), (C), (D) one after another, each option single-row inline HI / EN */}
              {hasAnyOptions ? (
                <div className={`flex flex-col shrink-0 ${compact ? 'gap-0.5' : 'gap-1.5'}`}>
                  {labels.map((lbl) => {
                    const hiText = slide.optionsHi?.find((o) => o.label === lbl)?.text;
                    const enText = resolvedEn.options.find((o) => o.label === lbl)?.text;
                    const optText = joinInlineBilingualOption(hiText, enText);
                    if (!optText) return null;
                    const isCorrect = showAnswer && slide.correctAnswer === lbl;
                    return (
                      <div
                        key={`stk-${lbl}`}
                        className={`flex items-baseline min-w-0 rounded-md transition-colors ${
                          compact ? 'px-1 py-0.5 gap-1' : 'px-2.5 py-1 gap-2'
                        }`}
                        style={{
                          backgroundColor: isCorrect ? theme.calloutBg : 'transparent',
                          border: isCorrect
                            ? `${compact ? '0.75px' : '1.5px'} solid ${theme.slideAccent}`
                            : '1px solid transparent',
                        }}
                      >
                        <span
                          className={`font-bold shrink-0 ${compact ? 'text-[4.8px]' : ''}`}
                          style={{
                            color: isCorrect ? theme.slideAccent : theme.text,
                            fontSize: fs(14),
                          }}
                        >
                          ({lbl})
                        </span>
                        <span
                          className={`min-w-0 ${
                            compact
                              ? 'text-[4.8px] truncate'
                              : 'leading-snug line-clamp-1 break-words'
                          } ${isCorrect ? 'font-semibold' : 'font-normal'}`}
                          style={{
                            color: isCorrect && theme.calloutIsDark ? theme.calloutText : theme.text,
                            fontSize: fs(14),
                          }}
                        >
                          {optText}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : !compact ? (
                <div
                  className="rounded-lg border border-dashed px-3 py-2 shrink-0"
                  style={{ borderColor: theme.surfaceBorder, color: theme.textMuted, fontSize: fs(12.5) }}
                >
                  Options missing — add options A–D in Slide Studio.
                </div>
              ) : null}

              {/* Large open solving box matching classroom board screenshot */}
              <div
                className={`flex-1 min-h-[72px] rounded-md border flex flex-col justify-start overflow-hidden ${
                  compact ? 'px-1.5 py-1' : 'px-4 py-2.5'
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
                    className="pb-2 mb-2 border-b border-dashed leading-snug line-clamp-2"
                    style={{ borderColor: theme.surfaceBorder, color: theme.text, fontSize: fs(13) }}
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
              </div>
            </div>
          );
        })()}

        {/* Formula Highlight Layout */}
        {slide.layout === 'formula' && (
          <div className="flex flex-col h-full justify-between">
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
            />

            <div
              className={`rounded-2xl border flex flex-col items-center justify-center text-center ${
                compact ? 'px-2 py-1.5 my-1' : 'px-6 py-5 my-4'
              }`}
              style={{
                backgroundColor: theme.calloutIsDark ? theme.calloutBg : theme.surface,
                borderColor: theme.calloutIsDark ? theme.calloutBg : theme.slideAccent,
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
            </div>

            {slide.bullets && slide.bullets.length > 0 && (
              <ul className={compact ? 'space-y-0.5' : 'space-y-2.5'}>
                {slide.bullets.slice(0, compact ? 3 : 5).map((b, i) => (
                  <li
                    key={i}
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
                    <span className={compact ? 'truncate' : ''}>{b}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Worked Example Layout */}
        {slide.layout === 'worked-example' && (
          <div className="flex flex-col h-full justify-between">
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
            />

            <div className={compact ? 'space-y-1 my-1' : 'space-y-2.5 my-3'}>
              {(slide.steps || []).slice(0, compact ? 3 : 4).map((st, idx) => (
                <div
                  key={idx}
                  className={`rounded-xl border flex items-center justify-between gap-4 ${
                    compact ? 'px-1.5 py-0.5' : 'px-4 py-2.5'
                  }`}
                  style={{
                    backgroundColor: theme.surface,
                    borderColor: theme.surfaceBorder,
                  }}
                >
                  <div className="min-w-0">
                    <div
                      className={`font-semibold tabular-nums ${
                        compact ? 'text-[5.5px]' : ''
                      }`}
                      style={{ color: theme.slideAccent, fontSize: fs(12) }}
                    >
                      Step {idx + 1} · {st.stepTitle}
                    </div>
                    {!compact && (
                      <div className="mt-0.5" style={{ color: theme.text, fontSize: fs(13.5) }}>
                        {st.content}
                      </div>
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
                </div>
              ))}
            </div>

            {slide.callout && !compact && (
              <div
                className="px-4 py-2 rounded-xl border font-medium"
                style={{
                  backgroundColor: theme.calloutBg,
                  borderColor: theme.calloutBorder,
                  color: theme.calloutText,
                  fontSize: fs(13),
                }}
              >
                {slide.callout}
              </div>
            )}
          </div>
        )}

        {/* Layout C / Summary: Standard Information */}
        {(slide.layout === 'concept' || slide.layout === 'summary') && (
          <div className="flex flex-col h-full justify-between">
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
            />

            <ul
              className={
                compact
                  ? 'space-y-1 my-1 flex-1'
                  : 'space-y-3.5 my-5 flex-1 flex flex-col justify-center'
              }
            >
              {(slide.bullets || []).slice(0, compact ? 4 : 6).map((b, i) => (
                <li
                  key={i}
                  className={`flex items-start ${compact ? 'gap-1 text-[5.8px]' : 'gap-3.5'}`}
                  style={{ color: theme.text, fontSize: fs(16.5) }}
                >
                  <span
                    className={`rounded-full shrink-0 ${
                      compact ? 'h-1 w-1 mt-1' : 'h-2 w-2 mt-2'
                    }`}
                    style={{ backgroundColor: theme.slideAccent }}
                  />
                  <span className={compact ? 'truncate' : 'leading-snug'}>{b}</span>
                </li>
              ))}
            </ul>

            {slide.callout && !compact && (
              <div
                className="px-4 py-2.5 rounded-xl border font-medium"
                style={{
                  backgroundColor: theme.calloutBg,
                  borderColor: theme.calloutBorder,
                  color: theme.calloutText,
                  fontSize: fs(13),
                }}
              >
                {slide.callout}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer — quiet and consistent; omitted on Tribal Heritage cover/closing */}
      {!hideFooterOnBookend && (
        <div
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
                <span className="mx-2 opacity-60">·</span>
                {classLabel}
              </>
            )}
          </span>
          <span className="tabular-nums shrink-0 font-mono">
            {slideNumber} / {totalSlides}
          </span>
        </div>
      )}
    </div>
  );
}
