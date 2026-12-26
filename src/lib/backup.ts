import { DATA_TABLES, db, type DataTable } from './db';
import { validIso } from './dates';
import { getSettings, setSetting, stockOf, syncAuto, mutate } from './repo';
import type { Row, Settings } from './types';

const KEEP: (keyof Settings)[] = ['name', 'theme', 'remindDays', 'dateOrder', 'sound', 'currency', 'favorites'];
export async function exportJson(): Promise<string> {
  const data: Record<string, unknown[]> = {}, s = await getSettings();
  await db.transaction('r', db.tables, async () => { for (const t of DATA_TABLES) data[t] = await db.table(t).toArray(); });
  return JSON.stringify({ app: 'homestock', format: 1, exportedAt: new Date().toISOString(), settings: Object.fromEntries(KEEP.map(k => [k, s[k]])), data });
}
const isStr = (v: unknown) => typeof v === 'string', isNum = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
const text = (r: any, ...k: string[]) => k.every(x => isStr(r[x]));
const day = (v: unknown) => v === '' || validIso(v), money = (v: unknown) => v === null || isNum(v);
const pic = (v: unknown) => v === '' || (isStr(v) && /^(data:image\/(jpeg|png|webp);base64,|https:\/\/)/.test(v as string));
const kind = (v: unknown) => v === 'use-by' || v === 'best-by' || v === 'estimate';
const CHECK: Record<DataTable, (r: any) => boolean> = {
  locations: r => text(r, 'name', 'icon') && isNum(r.order),
  products: r => text(r, 'name', 'brand', 'category', 'size', 'barcode', 'locationId', 'notes') && pic(r.photo) && isNum(r.minStock),
  lots: r => text(r, 'productId', 'locationId') && isNum(r.qty) && r.qty > 0 && [r.purchaseDate, r.openedDate, r.preparedDate, r.expDate].every(day) && kind(r.expKind) && money(r.price) && (r.remind === null || (Array.isArray(r.remind) && r.remind.every(isNum))),
  catalog: r => text(r, 'barcode', 'name', 'brand', 'size', 'category', 'locationId') && pic(r.photo) && isNum(r.minStock) && money(r.price),
  grocery: r => text(r, 'name', 'category', 'productId', 'source') && isNum(r.qty) && typeof r.checked === 'boolean' && money(r.price),
  events: r => text(r, 'type', 'productId', 'name', 'category') && isNum(r.qty) && isNum(r.at) && money(r.price),
  recipes: r => text(r, 'name') && isNum(r.minutes) && Array.isArray(r.ingredients) && r.ingredients.every((i: any) => i && isStr(i.name)) && Array.isArray(r.steps) && r.steps.every(isStr)
};
export interface Parsed { data: Record<DataTable, Row[]>; settings: Partial<Settings>; exportedAt: string; skipped: number; products: number }
/** Checks a backup completely before anything in the app is touched. */
export function parseBackup(json: string): Parsed {
  let j: any;
  try { j = JSON.parse(json); } catch { throw new Error('That file isn’t readable. Choose a HomeStock backup (.json).'); }
  if (j?.app !== 'homestock' || typeof j.data !== 'object' || !j.data) throw new Error('That isn’t a HomeStock backup.');
  if (j.format > 1) throw new Error('This backup is from a newer version of HomeStock. Update the app first.');
  let skipped = 0;
  const data = Object.fromEntries(DATA_TABLES.map(t => [t, (Array.isArray(j.data[t]) ? j.data[t] : []).filter((r: any) => {
    const ok = r && isStr(r.id) && r.id && isNum(r.createdAt) && isNum(r.updatedAt) && CHECK[t](r); if (!ok) skipped++; return ok;
  })])) as Parsed['data'];
  const ids = new Set(data.products.map(p => p.id)), n = data.lots.length;
  data.lots = data.lots.filter(l => ids.has((l as any).productId)); skipped += n - data.lots.length;
  if (!data.locations.length) throw new Error('This backup has no storage locations, so it can’t be restored.');
  const s = j.settings && typeof j.settings === 'object' ? j.settings : {}, settings: Partial<Settings> = {};
  if (isStr(s.name)) settings.name = s.name;
  if (['system', 'light', 'dark'].includes(s.theme)) settings.theme = s.theme;
  if (Array.isArray(s.remindDays) && s.remindDays.every(isNum)) settings.remindDays = s.remindDays;
  if (['mdy', 'dmy'].includes(s.dateOrder)) settings.dateOrder = s.dateOrder;
  if (typeof s.sound === 'boolean') settings.sound = s.sound;
  if (isStr(s.currency) && /^[A-Z]{3}$/.test(s.currency)) settings.currency = s.currency;
  if (Array.isArray(s.favorites) && s.favorites.every(isStr)) settings.favorites = s.favorites;
  return { data, settings, exportedAt: isStr(j.exportedAt) ? j.exportedAt : '', skipped, products: data.products.length };
}
export async function restore(p: Parsed, mode: 'replace' | 'merge') {
  await snapshot(true); // so an import can itself be rolled back
  await db.transaction('rw', db.tables, async () => {
    for (const t of DATA_TABLES) {
      const tab = db.table<Row, string>(t);
      if (mode === 'replace') { await tab.clear(); if (t !== 'catalog') { await tab.bulkPut(p.data[t]); continue; } }
      for (const r of p.data[t]) { // merge: the most recently edited copy wins
        const cur = await tab.get(r.id);
        if (cur && cur.updatedAt >= r.updatedAt) continue;
        if (t === 'catalog') { const c = await db.catalog.where('barcode').equals((r as any).barcode).first(); if (c && c.id !== r.id) { if (c.updatedAt >= r.updatedAt) continue; await tab.delete(c.id); } }
        await tab.put(r);
      }
    }
    if (mode === 'replace') { await db.tray.clear(); await db.tombstones.clear(); for (const [k, v] of Object.entries(p.settings)) await db.settings.put({ key: k, value: v }); }
  });
  await repair();
}
/** Points orphaned stock at a location that exists, and refreshes automatic grocery lines. */
async function repair() {
  await mutate(async w => {
    const locs = await db.locations.orderBy('order').toArray(), ok = new Set(locs.map(l => l.id));
    for (const l of await db.lots.toArray()) if (!ok.has(l.locationId)) await w.patch('lots', l.id, { locationId: locs[0].id });
    for (const x of await db.products.toArray()) { if (!ok.has(x.locationId)) await w.patch('products', x.id, { locationId: locs[0].id }); await syncAuto(w, x.id); }
  });
}
/** Automatic on-device restore points: at most one a day, newest three kept. */
export async function snapshot(force = false) {
  const last = await db.backups.orderBy('at').last(), items = await db.products.count();
  if (!items || (!force && last && Date.now() - last.at < 864e5)) return;
  await db.backups.add({ at: Date.now(), json: await exportJson(), items });
  const keys = await db.backups.orderBy('at').primaryKeys();
  await db.backups.bulkDelete(keys.slice(0, -3) as number[]);
}
export async function exportCsv(): Promise<string> {
  // Leading = + - @ would run as a formula when opened in a spreadsheet.
  const q = (v: unknown) => { let s = String(v ?? ''); if (/^[=+\-@\t]/.test(s) && !isNum(v)) s = "'" + s; return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const [ps, ls, locs] = await Promise.all([db.products.toArray(), db.lots.toArray(), db.locations.toArray()]);
  const loc = new Map(locs.map(l => [l.id, l.name])), rows: unknown[][] = [['Product', 'Brand', 'Category', 'Location', 'Quantity', 'Package size', 'Barcode', 'Printed or set date', 'Date type', 'Purchased', 'Opened', 'Prepared', 'Price each', 'Restock below', 'Notes']];
  for (const p of ps.sort((a, b) => a.name.localeCompare(b.name))) {
    const mine = ls.filter(l => l.productId === p.id);
    for (const l of mine.length ? mine : [null]) rows.push([p.name, p.brand, p.category, loc.get(l?.locationId ?? p.locationId), l?.qty ?? 0, p.size, p.barcode, l?.expDate, l?.expDate ? l.expKind : '', l?.purchaseDate, l?.openedDate, l?.preparedDate, l?.price, p.minStock, p.notes]);
  }
  return '\ufeff' + rows.map(r => r.map(q).join(',')).join('\r\n');
}
/** Uses the iPhone share sheet when it accepts the file; otherwise downloads it. */
export async function deliver(name: string, type: string, body: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const file = new File([body], name, { type });
  if (navigator.canShare?.({ files: [file] }) && /iP(hone|ad|od)|Mac/.test(navigator.userAgent)) {
    try { await navigator.share({ files: [file] }); return 'shared'; } catch (e) { if ((e as Error).name === 'AbortError') return 'cancelled'; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
  return 'downloaded';
}
export const markExported = () => setSetting('lastExport', Date.now());
export { stockOf };
