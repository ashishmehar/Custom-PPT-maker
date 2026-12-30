import { ThemePalette } from '../types/deck';

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((c) => c.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

function luminance(r: number, g: number, b: number): number {
  const [rs, gs, bs] = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
}

function saturation(r: number, g: number, b: number): number {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max === min) return 0;
  const l = (max + min) / 510;
  const d = (max - min) / 255;
  return l > 0.5 ? d / (2 - max / 255 - min / 255) : d / (max / 255 + min / 255);
}

function mixRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number,
): [number, number, number] {
  return [
    a[0] * (1 - t) + b[0] * t,
    a[1] * (1 - t) + b[1] * t,
    a[2] * (1 - t) + b[2] * t,
  ];
}

function colorDist(a: [number, number, number], b: [number, number, number]): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function hueAngle(r: number, g: number, b: number): number {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  if (d === 0) return 0;
  let h = 0;
  if (max === rn) h = ((gn - bn) / d) % 6;
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return ((h * 60) + 360) % 360;
}

/**
 * Samples dominant background, surface, primary, and secondary accent colors
 * from an uploaded slide image or diagram screenshot (Slide-Alchemy color sampler).
 */
export async function extractPaletteFromImage(dataUrl: string): Promise<ThemePalette> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode image for color sampling'));
    el.src = dataUrl;
  });

  const sampleW = 96;
  const sampleH = 54;
  const canvas = document.createElement('canvas');
  canvas.width = sampleW;
  canvas.height = sampleH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }
  ctx.drawImage(img, 0, 0, sampleW, sampleH);
  const { data } = ctx.getImageData(0, 0, sampleW, sampleH);

  // Quantize into 24-level RGB buckets (step 16)
  const buckets = new Map<
    string,
    { rSum: number; gSum: number; bSum: number; count: number; edgeCount: number }
  >();

  for (let y = 0; y < sampleH; y++) {
    for (let x = 0; x < sampleW; x++) {
      const i = (y * sampleW + x) * 4;
      const a = data[i + 3];
      if (a < 180) continue;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const qr = Math.floor(r / 16) * 16;
      const qg = Math.floor(g / 16) * 16;
      const qb = Math.floor(b / 16) * 16;
      const key = `${qr},${qg},${qb}`;
      const isEdge = x < 6 || x >= sampleW - 6 || y < 5 || y >= sampleH - 5;
      const prev = buckets.get(key) || { rSum: 0, gSum: 0, bSum: 0, count: 0, edgeCount: 0 };
      prev.rSum += r;
      prev.gSum += g;
      prev.bSum += b;
      prev.count += 1;
      if (isEdge) prev.edgeCount += 1;
      buckets.set(key, prev);
    }
  }

  const swatches = Array.from(buckets.values()).map((b) => {
    const r = b.rSum / b.count;
    const g = b.gSum / b.count;
    const bl = b.bSum / b.count;
    return {
      rgb: [r, g, bl] as [number, number, number],
      count: b.count,
      edgeCount: b.edgeCount,
      lum: luminance(r, g, bl),
      sat: saturation(r, g, bl),
      hue: hueAngle(r, g, bl),
    };
  });

  // Dominant background comes preferentially from outer frame pixels with highest frequency
  const bgSorted = [...swatches].sort((a, b) => b.edgeCount * 2.5 + b.count - (a.edgeCount * 2.5 + a.count));
  const bgRgb: [number, number, number] = bgSorted[0]?.rgb || [255, 255, 255];
  const bgLum = luminance(bgRgb[0], bgRgb[1], bgRgb[2]);
  const isDark = bgLum < 0.36;

  // Vivid candidate accents contrasting well against background
  const accentCandidates = swatches
    .filter((s) => s.sat >= 0.24 && colorDist(s.rgb, bgRgb) > 55)
    .filter((s) => {
      const cLum = s.lum;
      const ratio = (Math.max(cLum, bgLum) + 0.05) / (Math.min(cLum, bgLum) + 0.05);
      return ratio >= 2.1;
    })
    .sort((a, b) => b.sat * Math.sqrt(b.count) - a.sat * Math.sqrt(a.count));

  let primaryRgb: [number, number, number] =
    accentCandidates[0]?.rgb || (isDark ? [56, 189, 248] : [30, 64, 175]);

  // Nudge primary brightness if contrast is borderline
  if (isDark && luminance(...primaryRgb) < 0.25) {
    primaryRgb = mixRgb(primaryRgb, [255, 255, 255], 0.35);
  } else if (!isDark && luminance(...primaryRgb) > 0.45) {
    primaryRgb = mixRgb(primaryRgb, [15, 23, 42], 0.3);
  }

  const secondaryCandidate = accentCandidates.find(
    (s) =>
      colorDist(s.rgb, primaryRgb) > 75 &&
      Math.abs(s.hue - hueAngle(...primaryRgb)) > 30,
  );
  let accentRgb: [number, number, number] =
    secondaryCandidate?.rgb || (isDark ? [245, 158, 11] : [15, 118, 110]);
  if (isDark && luminance(...accentRgb) < 0.24) {
    accentRgb = mixRgb(accentRgb, [255, 255, 255], 0.3);
  }

  const surfaceRgb = isDark
    ? mixRgb(bgRgb, [255, 255, 255], 0.08)
    : mixRgb(bgRgb, [241, 245, 249], 0.55);
  const surfaceSoftRgb = isDark
    ? mixRgb(bgRgb, [255, 255, 255], 0.13)
    : mixRgb(bgRgb, [226, 232, 240], 0.45);
  const borderRgb = isDark
    ? mixRgb(bgRgb, [255, 255, 255], 0.2)
    : mixRgb(bgRgb, [148, 163, 184], 0.35);

  const primaryLum = luminance(...primaryRgb);
  const onPrimary = primaryLum > 0.36 ? '#111827' : '#FFFFFF';

  return {
    id: `sampled-${Date.now()}`,
    name: 'Matched from Image',
    description: 'Colors sampled directly from the uploaded slide or diagram.',
    category: isDark ? 'Dark Board' : 'Light Print',
    background: rgbToHex(...bgRgb),
    surface: rgbToHex(...surfaceRgb),
    surfaceSoft: rgbToHex(...surfaceSoftRgb),
    surfaceBorder: rgbToHex(...borderRgb),
    primary: rgbToHex(...primaryRgb),
    secondary: isDark ? '#94A3B8' : '#475569',
    accent: rgbToHex(...accentRgb),
    text: isDark ? '#F1F5F9' : '#0F172A',
    textMuted: isDark ? '#94A3B8' : '#526071',
    onPrimary,
    isDark,
  };
}
