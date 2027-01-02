import { Slide, ThemePalette } from '../types/deck';

export interface ResolvedSlideTheme {
  isBookend: boolean;
  isAlternated: boolean;
  bg: string;
  surface: string;
  surfaceSoft: string;
  surfaceBorder: string;
  text: string;
  textMuted: string;
  slideAccent: string;
  secondaryAccent: string;
  calloutBg: string;
  calloutText: string;
  calloutBorder: string;
  calloutIsDark: boolean;
  showTopRule: boolean;
  footerBorder: string;
  displayFont: string;
  bodyFont: string;
  motifStyle: 'none' | 'tribal-geometric';
}

/**
 * Resolves per-slide colors, typography, and surface tokens so editorial templates
 * (such as Tribal Heritage — Chhattisgarh) preserve dark bookends, alternating warm
 * ivory/white content rhythm, dual terracotta/teal accents, soft row bands, and
 * subtle geometric motifs without altering standard classroom themes.
 */
export function resolveSlideTheme(
  palette: ThemePalette,
  slide: Slide,
  slideIndex: number,
): ResolvedSlideTheme {
  const isQuoteDark = slide.layout === 'quote' && Boolean(slide.quoteDark);
  const isBookend =
    isQuoteDark ||
    Boolean(
      palette.bookendBg &&
        (slide.layout === 'title' || slide.layout === 'section' || slide.layout === 'closing'),
    );

  // Respect warm ivory (#F8F5EF) as primary content background; only alternate if explicitly set
  const isAlternated =
    !isBookend && Boolean(palette.alternateBackground) && slideIndex % 2 === 0;

  const bg = isBookend
    ? palette.bookendBg || '#2C1711'
    : isAlternated
      ? palette.alternateBackground!
      : palette.background;

  const surface =
    isAlternated && palette.alternateSurface ? palette.alternateSurface : palette.surface;

  const surfaceSoft = palette.surfaceSoft || surface;

  const text = isBookend ? palette.bookendText || '#F8F5EF' : palette.text;
  const textMuted = isBookend ? palette.bookendMuted || '#D8CCC3' : palette.textMuted;

  const slideAccent = isBookend
    ? palette.bookendAccent || palette.primary
    : isAlternated
      ? palette.accent
      : palette.primary;

  const secondaryAccent = isBookend
    ? palette.bookendAccent || palette.accent
    : isAlternated
      ? palette.primary
      : palette.accent;

  const calloutIsDark = Boolean(palette.calloutBg);
  const calloutBg = palette.calloutBg || surface;
  const calloutText = palette.calloutText || secondaryAccent;
  const calloutBorder = palette.isDark
    ? palette.surfaceBorder
    : palette.calloutBg || secondaryAccent;

  return {
    isBookend,
    isAlternated,
    bg,
    surface,
    surfaceSoft,
    surfaceBorder: palette.surfaceBorder,
    text,
    textMuted,
    slideAccent,
    secondaryAccent,
    calloutBg,
    calloutText,
    calloutBorder,
    calloutIsDark,
    showTopRule: !palette.noTopRule,
    footerBorder: isBookend ? 'rgba(248, 245, 239, 0.14)' : palette.surfaceBorder,
    displayFont: '"Poppins", "Noto Sans Devanagari", ui-sans-serif, system-ui, sans-serif',
    bodyFont: '"Poppins", "Noto Sans Devanagari", ui-sans-serif, system-ui, sans-serif',
    motifStyle: palette.motifStyle || 'none',
  };
}
