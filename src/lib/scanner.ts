import { prepareZXingModule, readBarcodes, type ReaderOptions } from 'zxing-wasm/reader';
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';
import { normalizeBarcode } from './barcode';

// ZXing compiled to WebAssembly and served from this app: works in iPhone Safari,
// which has no built-in barcode detection, and works offline.
let ready: Promise<unknown> | null = null;
export const warmScanner = () => (ready ??= Promise.resolve(prepareZXingModule({ overrides: { locateFile: (p: string, prefix: string) => (p.endsWith('.wasm') ? new URL(wasmUrl, document.baseURI).href : prefix + p) }, fireImmediately: true })).catch(e => { ready = null; throw e; }));
const LIVE: ReaderOptions = { formats: ['EAN13', 'EAN8', 'UPCA', 'UPCE'], tryHarder: true, tryRotate: true, tryInvert: false, maxNumberOfSymbols: 1 };
export interface Hit { code: string; short: boolean }
export async function readCode(img: ImageData | Blob, still = false): Promise<Hit | null> {
  await warmScanner();
  for (const r of await readBarcodes(img, still ? { ...LIVE, tryInvert: true, maxNumberOfSymbols: 4 } : LIVE)) {
    if (!r.isValid) continue;
    const code = normalizeBarcode(r.text, r.format);
    if (code) return { code, short: /UPC-?E|EAN-?8/i.test(r.format) }; // short codes misread more, so callers want them twice
  }
  return null;
}
