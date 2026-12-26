import type { Worker } from 'tesseract.js';
import { parseDates, type DateCandidate } from './dateParser';

let worker: Promise<Worker> | null = null;
export function warmOcr(onProgress?: (p: number) => void): Promise<Worker> {
  return (worker ??= (async () => {
    const { createWorker } = await import('tesseract.js');
    const base = new URL('ocr', document.baseURI).href;
    const w = await createWorker('eng', 1, {
      workerPath: `${base}/worker.min.js`, corePath: base, langPath: base, workerBlobURL: false, gzip: true, cachePath: 'homestock',
      logger: m => { if (/load/.test(m.status)) onProgress?.(m.progress); }
    });
    await w.setParameters({ tessedit_pageseg_mode: '6' as never, tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789/.:- ' });
    return w;
  })().catch(e => { worker = null; throw e; }));
}
/** Frees roughly 100 MB when date scanning ends, which matters on iPhone. */
export async function stopOcr() { const w = worker; worker = null; try { await (await w)?.terminate(); } catch { /* already gone */ } }

/** Grayscale, stretched contrast, dark text on light: what the reader copes with best. */
export function enhance(c: HTMLCanvasElement): HTMLCanvasElement {
  const g = c.getContext('2d', { willReadFrequently: true })!, im = g.getImageData(0, 0, c.width, c.height), d = im.data, hist = new Uint32Array(256);
  for (let i = 0; i < d.length; i += 4) { const y = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8; d[i] = y; hist[y]++; }
  // Printed dates can cover well under 1% of a photo, so clip only true outliers,
  // and treat the most common brightness as the background.
  const cut = d.length / 4 * 0.001; let lo = 0, hi = 255, a = 0, bg = 0;
  while (lo < 254 && (a += hist[lo]) < cut) lo++;
  a = 0; while (hi > lo + 1 && (a += hist[hi]) < cut) hi--;
  for (let i = 1; i < 256; i++) if (hist[i] > hist[bg]) bg = i;
  const invert = bg < (lo + hi) / 2, k = 255 / (hi - lo);
  for (let i = 0; i < d.length; i += 4) { let v = Math.max(0, Math.min(255, (d[i] - lo) * k)); if (invert) v = 255 - v; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
  g.putImageData(im, 0, 0);
  return c;
}
export async function readDates(c: HTMLCanvasElement, order: 'mdy' | 'dmy'): Promise<{ text: string; dates: DateCandidate[] }> {
  const w = await warmOcr(), { data } = await w.recognize(enhance(c));
  return { text: data.text.trim(), dates: parseDates(data.text, order) };
}
/** Photos hold more than the date, so look for scattered text first, then closer in. */
export async function readPhoto(c: HTMLCanvasElement, order: 'mdy' | 'dmy'): Promise<{ text: string; dates: DateCandidate[] }> {
  const w = await warmOcr(), seen: string[] = [], all: DateCandidate[] = [];
  const crop = (f: number) => {
    const o = document.createElement('canvas'), sw = c.width * f, sh = c.height * f, z = Math.min(3, 2000 / Math.max(sw, sh));
    o.width = Math.round(sw * z); o.height = Math.round(sh * z);
    o.getContext('2d', { willReadFrequently: true })!.drawImage(c, (c.width - sw) / 2, (c.height - sh) / 2, sw, sh, 0, 0, o.width, o.height);
    return enhance(o);
  };
  try {
    for (const [f, mode] of [[1, '11'], [0.6, '6'], [0.4, '11']] as const) {
      await w.setParameters({ tessedit_pageseg_mode: mode as never });
      const { data } = await w.recognize(crop(f)); seen.push(data.text);
      const found = parseDates(data.text, order); all.push(...found);
      if (found[0]?.score >= 14) break; // a date next to words like "use by" is convincing enough
    }
  } finally { await w.setParameters({ tessedit_pageseg_mode: '6' as never }); }
  const best = new Map<string, DateCandidate>();
  for (const d of all) { const b = best.get(d.date); best.set(d.date, b ? { ...d, score: Math.max(b.score, d.score) + 3 } : d); } // agreeing passes count for more
  return { text: seen.join('\n').trim(), dates: [...best.values()].sort((a, b) => b.score - a.score).slice(0, 4) };
}
export async function fileToCanvas(f: Blob, max = 2400): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(f);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d', { willReadFrequently: true })!.drawImage(img, 0, 0, c.width, c.height);
    return c;
  } finally { URL.revokeObjectURL(url); }
}
