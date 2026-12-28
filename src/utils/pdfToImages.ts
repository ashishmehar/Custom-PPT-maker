import * as pdfjsLib from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

export interface RenderedPdfPage {
  pageNumber: number;
  totalPages: number;
  dataUrl: string;
  mimeType: 'image/jpeg';
  sizeBytes: number;
}

/**
 * Renders every page of an uploaded PDF file into crisp JPEG images in the browser
 * so vector text, embedded photos, scanned pages, tables, and charts can all be
 * analyzed in parallel by vision-language models.
 */
export async function convertPdfToImages(
  file: File,
  maxPages = 20,
  maxDimension = 1800,
): Promise<{ pages: RenderedPdfPage[]; totalPdfPages: number; truncated: boolean }> {
  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) });
  const pdf = await loadingTask.promise;
  const totalPdfPages = pdf.numPages;
  const count = Math.min(totalPdfPages, maxPages);
  const pages: RenderedPdfPage[] = [];

  for (let p = 1; p <= count; p++) {
    const page = await pdf.getPage(p);
    const baseViewport = page.getViewport({ scale: 1 });
    const longestSide = Math.max(baseViewport.width, baseViewport.height, 1);
    const scale = Math.min(2.2, Math.max(1.0, maxDimension / longestSide));
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not initialize canvas for PDF rendering.');
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({
      canvas,
      canvasContext: ctx,
      viewport,
    }).promise;

    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    const approxBytes = Math.round(((dataUrl.length - 23) * 3) / 4);
    pages.push({
      pageNumber: p,
      totalPages: totalPdfPages,
      dataUrl,
      mimeType: 'image/jpeg',
      sizeBytes: approxBytes,
    });
  }

  return {
    pages,
    totalPdfPages,
    truncated: totalPdfPages > maxPages,
  };
}
