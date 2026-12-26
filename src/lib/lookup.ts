import { guessCategory } from './categories';
export interface Found { name: string; brand: string; size: string; category: string; photo: string; source: string }
export type LookupResult = { status: 'found'; data: Found } | { status: 'notfound' } | { status: 'offline' };
/** Open Food Facts and its free sister databases, so cleaning and baby items have a chance too. */
export const SOURCES: [string, string, string][] = [
  ['Open Food Facts', 'https://world.openfoodfacts.org', ''],
  ['Open Products Facts', 'https://world.openproductsfacts.org', 'Household'],
  ['Open Beauty Facts', 'https://world.openbeautyfacts.org', 'Personal Care']
];
const FIELDS = 'code,lang,product_name,product_name_en,generic_name,brands,quantity,image_front_small_url,image_front_url,categories_tags';
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

export function mapProduct(p: Record<string, unknown>, source: string, fallback = ''): Found | null {
  // product_name is in the entry's main language; product_name_en is a rarely checked
  // translation that sometimes holds junk. Prefer the main name when it is English or names the brand.
  const main = str(p.product_name), en = str(p.product_name_en), brands = String(p.brands ?? '').toLowerCase().split(',').map(b => b.trim()).filter(Boolean);
  const branded = (n: string) => brands.some(b => n.toLowerCase().includes(b));
  const raw = (p.lang === 'en' || (branded(main) && !branded(en)) ? main || en : en || main) || str(p.generic_name);
  const name = raw.charAt(0).toUpperCase() + raw.slice(1);
  const brand = (Array.isArray(p.brands) ? str(p.brands[0]) : str(p.brands)).split(',')[0].trim();
  if (!name && !brand) return null;
  const tags = (Array.isArray(p.categories_tags) ? p.categories_tags : []).filter((t): t is string => typeof t === 'string').map(t => t.replace(/^\w\w:/, ''));
  let category = guessCategory(name);
  // Tags run broad to specific; try the specific end first.
  if (category === 'Other') for (const t of [...tags].reverse()) { category = guessCategory(t); if (category !== 'Other') break; }
  if (tags.some(t => /^frozen/.test(t))) category = 'Frozen';
  if (category === 'Other' && fallback) category = fallback;
  const img = str(p.image_front_small_url) || str(p.image_front_url);
  return { name: name || brand, brand, size: str(p.quantity).replace(/\s*[e℮]$/, ''), category, photo: /^https:\/\//.test(img) ? img : '', source };
}
export async function lookupBarcode(code: string): Promise<LookupResult> {
  let unreachable = false;
  for (const [source, base, fb] of SOURCES) {
    try {
      const r = await fetch(`${base}/api/v2/product/${encodeURIComponent(code)}.json?fields=${FIELDS}`, { signal: AbortSignal.timeout(7000), headers: { Accept: 'application/json' } });
      if (r.status === 404) continue;
      if (!r.ok) { unreachable = true; continue; }
      const j = await r.json();
      const data = j?.product && j.status !== 0 ? mapProduct(j.product, source, fb) : null;
      if (data) return { status: 'found', data };
    } catch { unreachable = true; if (!navigator.onLine) break; }
  }
  // "Couldn't check" and "isn't listed" are different answers: only the first is worth retrying.
  return { status: unreachable ? 'offline' : 'notfound' };
}
/** Shrinks any picture to a small JPEG kept inside the app's own storage. */
export async function shrink(blob: Blob, max = 420): Promise<string> {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.78);
  } finally { URL.revokeObjectURL(url); }
}
/** Saves a product picture for offline use; keeps the web address if the copy is refused. */
export async function localPhoto(url: string): Promise<string> {
  if (!url.startsWith('https://')) return url;
  try { const r = await fetch(url, { signal: AbortSignal.timeout(8000) }); return r.ok ? await shrink(await r.blob(), 300) : url; } catch { return url; }
}
