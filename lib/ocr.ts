// Read text from a receipt or screenshot ON THE PHONE. Uses the browser's TextDetector when it
// exists, else the bundled Tesseract reader served from /hisab-flow/ocr (same origin, cached
// after the first use). Images are never uploaded anywhere.
type Detector = new () => { detect(source: ImageBitmap): Promise<{ rawValue: string }[]> };

const BASE = '/hisab-flow/ocr';
const MAX_SIDE = 2000;
const TIME_LIMIT = 120_000;

export const hasNativeReader = () => typeof window !== 'undefined' && 'TextDetector' in window;

async function shrink(image: ImageBitmap, file: File): Promise<Blob> {
  const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
  if (scale === 1 || typeof OffscreenCanvas === 'undefined') return file;
  const canvas = new OffscreenCanvas(Math.round(image.width * scale), Math.round(image.height * scale));
  canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.convertToBlob({ type: 'image/png' });
}

function withTimeout<T>(p: Promise<T>, onTimeout: () => void): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    p,
    new Promise<never>((_, reject) => { timer = setTimeout(() => { onTimeout(); reject(Error('OCR_TIMEOUT')); }, TIME_LIMIT); }),
  ]).finally(() => clearTimeout(timer));
}

/** Returns the text found in the image (may be empty). `onProgress` gets 0..1. */
export async function readImageText(file: File, onProgress?: (p: number) => void): Promise<string> {
  const image = await createImageBitmap(file);
  try {
    const Native = (window as Window & { TextDetector?: Detector }).TextDetector;
    if (Native) {
      try {
        const text = (await new Native().detect(image)).map((l) => l.rawValue).join('\n').trim();
        if (text) return text;
      } catch {
        /* fall through to the bundled reader */
      }
    }
    const source = await shrink(image, file);
    const { createWorker } = await import('tesseract.js');
    const worker = await createWorker('eng', 1, {
      workerPath: `${BASE}/worker.min.js`,
      corePath: BASE,
      langPath: BASE,
      gzip: true,
      logger: (m: { status: string; progress: number }) => {
        if (m.status === 'recognizing text') onProgress?.(m.progress);
      },
    });
    try {
      const { data } = await withTimeout(worker.recognize(source), () => void worker.terminate());
      return data.text.trim();
    } finally {
      void worker.terminate().catch(() => undefined);
    }
  } finally {
    image.close();
  }
}

/** A short shop/merchant guess for the note: the first line that looks like a name. */
export function guessTitle(text: string): string {
  for (const raw of text.split(/\r?\n/).slice(0, 8)) {
    const line = raw.replace(/[^\p{L}\p{N}&'. -]/gu, ' ').replace(/\s+/g, ' ').trim();
    const letters = (line.match(/\p{L}/gu) || []).length;
    // skip phone status bars ("5:30 wal FTE"), app screen titles and receipt headings
    if (/\d{1,2}[:.]\d{2}/.test(raw) || /^(lte|wifi|vo|4g|5g)\b/i.test(line)) continue;
    if (letters >= 3 && letters >= line.length / 2 && line.length <= 40 && !/\b(receipt|invoice|tax|date|time|bill|cash|total|ntn|strn|tel|phone|checkout|order|summary|payment|details|back|cart)\b/i.test(line)) return line;
  }
  return '';
}
