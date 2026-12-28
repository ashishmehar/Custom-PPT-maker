import { ThemePalette } from '../types/deck';

interface Rgb {
  r: number;
  g: number;
  b: number;
}

function rgbToHex({ r, g, b }: Rgb): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

export function hexToRgb(hex: string): Rgb {
  const clean = hex.replace('#', '').trim();
  const normalized =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = Number.parseInt(normalized, 16);
  if (Number.isNaN(num)) return { r: 30, g: 64, b: 175 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function luminance({ r, g, b }: Rgb): number {
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const l1 = luminance(hexToRgb(hexA));
  const l2 = luminance(hexToRgb(hexB));
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function pickReadableText(bgHex: string): string {
  return getContrastRatio(bgHex, '#FFFFFF') >= getContrastRatio(bgHex, '#0F172A')
    ? '#FFFFFF'
    : '#0F172A';
}

function mixRgb(a: Rgb, b: Rgb, weightB: number): Rgb {
  const w = Math.max(0, Math.min(1, weightB));
  return {
    r: a.r * (1 - w) + b.r * w,
    g: a.g * (1 - w) + b.g * w,
    b: a.b * (1 - w) + b.b * w,
  };
}

function saturation({ r, g, b }: Rgb): number {
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  if (max === min) return 0;
  const l = (max + min) / 2;
  return (max - min) / (1 - Math.abs(2 * l - 1));
}

function colorDistance(a: Rgb, b: Rgb): number {
  const dr = a.r - b.r;
  const dg = a.g - b.g;
  const db = a.b - b.b;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

/**
 * Extracts dominant brand colors from an uploaded logo data URL using canvas sampling
 * and constructs a classroom-legible slide theme palette.
 */
export async function extractColorsFromLogo(dataUrl: string): Promise<{
  swatches: string[];
  primary: string;
  accent: string;
}> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const size = 96;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);

        const buckets = new Map<string, { sumR: number; sumG: number; sumB: number; count: number }>();

        for (let i = 0; i < data.length; i += 4) {
          const a = data[i + 3];
          if (a < 180) continue;
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];

          // Skip near-white background pixels and pure near-black noise
          const lum = luminance({ r, g, b });
          if (lum > 0.92 || lum < 0.025) continue;

          // Quantize to 24-unit buckets to group similar logo hues
          const kr = Math.round(r / 24) * 24;
          const kg = Math.round(g / 24) * 24;
          const kb = Math.round(b / 24) * 24;
          const key = `${kr},${kg},${kb}`;
          const existing = buckets.get(key);
          if (existing) {
            existing.sumR += r;
            existing.sumG += g;
            existing.sumB += b;
            existing.count += 1;
          } else {
            buckets.set(key, { sumR: r, sumG: g, sumB: b, count: 1 });
          }
        }

        const candidates = Array.from(buckets.values())
          .map((bucket) => {
            const rgb: Rgb = {
              r: bucket.sumR / bucket.count,
              g: bucket.sumG / bucket.count,
              b: bucket.sumB / bucket.count,
            };
            const sat = saturation(rgb);
            // Weight vibrant colors higher so brand accents beat gray shadows
            const score = bucket.count * (0.4 + sat * 2.2);
            return { rgb, score, hex: rgbToHex(rgb) };
          })
          .sort((a, b) => b.score - a.score);

        const picked: Array<{ rgb: Rgb; hex: string }> = [];
        for (const c of candidates) {
          if (picked.every((p) => colorDistance(p.rgb, c.rgb) > 55)) {
            picked.push({ rgb: c.rgb, hex: c.hex });
          }
          if (picked.length >= 4) break;
        }

        const primary = picked[0]?.hex ?? '#1E40AF';
        const accent = picked[1]?.hex ?? '#D97706';
        const swatches = picked.length > 0 ? picked.map((p) => p.hex) : [primary, accent];

        resolve({ swatches, primary, accent });
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => reject(new Error('Could not load logo image for color extraction.'));
    img.src = dataUrl;
  });
}

export function buildPaletteFromBrandColors(
  primaryHex: string,
  accentHex: string,
  mode: 'dark' | 'light',
  name = 'Institute Logo Match',
): ThemePalette {
  const pRgb = hexToRgb(primaryHex);
  if (mode === 'dark') {
    const bg = rgbToHex(mixRgb(pRgb, { r: 10, g: 14, b: 22 }, 0.88));
    const surface = rgbToHex(mixRgb(pRgb, { r: 18, g: 24, b: 36 }, 0.8));
    const border = rgbToHex(mixRgb(pRgb, { r: 44, g: 56, b: 78 }, 0.72));
    // Ensure primary has crisp legibility on dark surfaces
    const primaryOnDark =
      getContrastRatio(primaryHex, bg) >= 3.2
        ? primaryHex
        : rgbToHex(mixRgb(pRgb, { r: 255, g: 255, b: 255 }, 0.42));
    return {
      id: `brand-dark-${Date.now()}`,
      name,
      description: 'Auto-matched dark digital-board palette built from your institute logo.',
      category: 'Institute',
      background: bg,
      surface,
      surfaceBorder: border,
      primary: primaryOnDark,
      secondary: '#94A3B8',
      accent: accentHex,
      text: '#F8FAFC',
      textMuted: '#AAB6C8',
      onPrimary: pickReadableText(primaryOnDark),
      isDark: true,
    };
  }

  const bg = rgbToHex(mixRgb(pRgb, { r: 255, g: 255, b: 255 }, 0.96));
  const surface = rgbToHex(mixRgb(pRgb, { r: 244, g: 246, b: 250 }, 0.91));
  const border = rgbToHex(mixRgb(pRgb, { r: 210, g: 218, b: 230 }, 0.82));
  const primaryOnLight =
    getContrastRatio(primaryHex, bg) >= 3.6
      ? primaryHex
      : rgbToHex(mixRgb(pRgb, { r: 15, g: 23, b: 42 }, 0.38));
  return {
    id: `brand-light-${Date.now()}`,
    name,
    description: 'Auto-matched light print & classroom palette built from your institute logo.',
    category: 'Institute',
    background: bg,
    surface,
    surfaceBorder: border,
    primary: primaryOnLight,
    secondary: '#475569',
    accent: accentHex,
    text: '#0F172A',
    textMuted: '#526071',
    onPrimary: pickReadableText(primaryOnLight),
    isDark: false,
  };
}
