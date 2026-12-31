import { ImageFilterMode } from '../types/deck';

const enhancedCache = new Map<string, string>();
const MAX_CACHE_ENTRIES = 28;

function setCache(key: string, value: string): void {
  if (enhancedCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = enhancedCache.keys().next().value;
    if (oldestKey) enhancedCache.delete(oldestKey);
  }
  enhancedCache.set(key, value);
}

/**
 * Returns the natural width/height aspect ratio of a data URL image.
 */
export function getImageAspectRatio(dataUrl: string): Promise<number> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        resolve(img.naturalWidth / img.naturalHeight);
      } else {
        resolve(4 / 3);
      }
    };
    img.onerror = () => resolve(4 / 3);
    img.src = dataUrl;
  });
}

/**
 * Client-side scan enhancement for photographed handwritten maps, whiteboard
 * sketches, and notebook diagrams. Removes warm/gray paper cast and sharpens
 * ink lines so maps look clean and readable on classroom boards & PDF/PPTX.
 */
export function enhanceImageDataUrl(
  dataUrl: string,
  mode: ImageFilterMode = 'original',
): Promise<string> {
  if (!dataUrl || mode === 'original') return Promise.resolve(dataUrl);
  const cacheKey = `${mode}:${dataUrl.slice(0, 64)}:${dataUrl.length}`;
  const hit = enhancedCache.get(cacheKey);
  if (hit) return Promise.resolve(hit);

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const maxDim = 1800;
        const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        const w = Math.max(1, Math.round((img.naturalWidth || 800) * scale));
        const h = Math.max(1, Math.round((img.naturalHeight || 600) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);

        const imageData = ctx.getImageData(0, 0, w, h);
        const data = imageData.data;

        // Estimate paper background luminance using 85th percentile sampling
        const samples: number[] = [];
        const step = Math.max(4, Math.floor((w * h) / 6000) * 4);
        for (let i = 0; i < data.length; i += step) {
          const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
          samples.push(lum);
        }
        samples.sort((a, b) => a - b);
        const whitePoint = Math.max(155, samples[Math.floor(samples.length * 0.86)] || 225);

        if (mode === 'clean') {
          // Removes yellow/gray paper shadow while preserving colored pen/marker ink
          const gain = 255 / Math.max(120, whitePoint - 12);
          for (let i = 0; i < data.length; i += 4) {
            let r = (data[i] - 8) * gain;
            let g = (data[i + 1] - 8) * gain;
            let b = (data[i + 2] - 8) * gain;
            const lum = 0.299 * r + 0.587 * g + 0.114 * b;
            // Gently snap near-white paper pixels to pure crisp white
            if (lum > 218 && Math.abs(r - g) < 28 && Math.abs(g - b) < 28) {
              r = 255;
              g = 255;
              b = 255;
            } else {
              // Mild contrast boost to keep ink sharp
              r = (r - 128) * 1.16 + 128;
              g = (g - 128) * 1.16 + 128;
              b = (b - 128) * 1.16 + 128;
            }
            data[i] = Math.max(0, Math.min(255, r));
            data[i + 1] = Math.max(0, Math.min(255, g));
            data[i + 2] = Math.max(0, Math.min(255, b));
          }
        } else if (mode === 'bw') {
          // Crisp monochrome ink-on-white diagram scan
          const threshold = Math.max(110, whitePoint * 0.78);
          for (let i = 0; i < data.length; i += 4) {
            const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
            const val =
              lum >= threshold
                ? 255
                : lum <= threshold - 65
                  ? 18
                  : Math.round(((lum - (threshold - 65)) / 65) * 237 + 18);
            data[i] = val;
            data[i + 1] = val;
            data[i + 2] = val;
          }
        } else if (mode === 'high-contrast') {
          // Strong contrast + saturation boost for colored map regions & arrows
          const gain = 255 / Math.max(120, whitePoint);
          for (let i = 0; i < data.length; i += 4) {
            let r = (data[i] * gain - 128) * 1.38 + 128;
            let g = (data[i + 1] * gain - 128) * 1.38 + 128;
            let b = (data[i + 2] * gain - 128) * 1.38 + 128;
            const avg = (r + g + b) / 3;
            r = avg + (r - avg) * 1.32;
            g = avg + (g - avg) * 1.32;
            b = avg + (b - avg) * 1.32;
            data[i] = Math.max(0, Math.min(255, r));
            data[i + 1] = Math.max(0, Math.min(255, g));
            data[i + 2] = Math.max(0, Math.min(255, b));
          }
        }

        ctx.putImageData(imageData, 0, 0);
        const out = canvas.toDataURL('image/png');
        setCache(cacheKey, out);
        resolve(out);
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

/**
 * Optimizes an uploaded, dropped, or pasted image file into a data URL plus
 * its natural aspect ratio for crisp insertion onto any slide.
 */
export async function optimizeOverlayImageFile(file: File): Promise<{
  dataUrl: string;
  naturalAspect: number;
  name: string;
}> {
  const rawUrl: string = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read image file'));
    reader.readAsDataURL(file);
  });

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const natW = img.naturalWidth || 800;
      const natH = img.naturalHeight || 600;
      const aspect = natW / Math.max(1, natH);
      const maxDim = 1800;
      const needsResize = file.size > 480 * 1024 || Math.max(natW, natH) > maxDim;
      if (!needsResize) {
        resolve({ dataUrl: rawUrl, naturalAspect: aspect, name: file.name || 'image' });
        return;
      }
      const scale = Math.min(1, maxDim / Math.max(natW, natH));
      const w = Math.max(1, Math.round(natW * scale));
      const h = Math.max(1, Math.round(natH * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({ dataUrl: rawUrl, naturalAspect: aspect, name: file.name || 'image' });
        return;
      }
      // Preserve transparency for PNG/WebP
      const isPngLike = file.type === 'image/png' || file.type === 'image/webp';
      if (!isPngLike) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
      }
      ctx.drawImage(img, 0, 0, w, h);
      const out = isPngLike
        ? canvas.toDataURL('image/png')
        : canvas.toDataURL('image/jpeg', 0.88);
      resolve({ dataUrl: out, naturalAspect: aspect, name: file.name || 'image' });
    };
    img.onerror = () => resolve({ dataUrl: rawUrl, naturalAspect: 4 / 3, name: file.name || 'image' });
    img.src = rawUrl;
  });
}

/**
 * Returns CSS filter preview fallback for instant feedback while async
 * pixel-level scan enhancement finishes (or inside compact thumbnails).
 */
export function getImageFilterCss(mode: ImageFilterMode = 'original'): string | undefined {
  if (mode === 'clean') return 'brightness(1.08) contrast(1.22)';
  if (mode === 'bw') return 'grayscale(1) contrast(1.9) brightness(1.15)';
  if (mode === 'high-contrast') return 'contrast(1.42) saturate(1.38) brightness(1.04)';
  return undefined;
}
