import { db } from './db';
import { guessCategory, guessLocation, sameName } from './categories';
import { today } from './dates';
import type { CatalogEntry, EventType, GroceryItem, Location, Lot, Product, Recipe, Row, Settings, TrayItem } from './types';

/*
 * Every change to user data goes through mutate(). It stamps updatedAt, records
 * deletions as tombstones and keeps before-images for Undo. That is also the
 * single seam where household syncing can be attached later (see README).
 */
type Tbl = 'locations' | 'products' | 'lots' | 'catalog' | 'grocery' | 'events' | 'tray' | 'recipes';
type Of<T extends Tbl> = { locations: Location; products: Product; lots: Lot; catalog: CatalogEntry; grocery: GroceryItem; events: import('./types').HistoryEvent; tray: TrayItem; recipes: Recipe }[T];
export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id-' + [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join(''));

export class Writer {
  journal: { t: Tbl; id: string; before: Row | undefined }[] = [];
  private tab(t: Tbl) { return db.table<Row, string>(t); }
  async put<T extends Tbl>(t: T, row: Omit<Of<T>, keyof Row> & Partial<Row>): Promise<Of<T>> {
    const now = Date.now(), id = row.id ?? uid(), before = await this.tab(t).get(id);
    const full = { ...row, id, createdAt: row.createdAt ?? before?.createdAt ?? now, updatedAt: now } as unknown as Of<T>;
    this.journal.push({ t, id, before });
    await this.tab(t).put(full as Row);
    return full;
  }
  async patch<T extends Tbl>(t: T, id: string, change: Partial<Of<T>>) {
    const cur = await this.tab(t).get(id);
    if (cur) return await this.put(t, { ...cur, ...change } as never);
  }
  async del(t: Tbl, id: string) {
    const before = await this.tab(t).get(id);
    if (!before) return;
    this.journal.push({ t, id, before });
    await this.tab(t).delete(id);
    if (t !== 'tray') await db.tombstones.put({ id: `${t}:${id}`, table: t, rowId: id, at: Date.now() });
  }
}
export interface Done<T> { result: T; undo: () => Promise<void> }
export async function mutate<T>(fn: (w: Writer) => Promise<T>): Promise<Done<T>> {
  const w = new Writer();
  const result = await db.transaction('rw', db.tables, async () => await fn(w));
  return {
    result,
    undo: () => db.transaction('rw', db.tables, async () => {
      for (const { t, id, before } of [...w.journal].reverse()) {
        if (before) { await db.table(t).put({ ...before, updatedAt: Date.now() }); await db.tombstones.delete(`${t}:${id}`); }
        else { await db.table(t).delete(id); if (t !== 'tray') await db.tombstones.put({ id: `${t}:${id}`, table: t, rowId: id, at: Date.now() }); }
      }
      w.journal = [];
    })
  };
}

// ---------- settings ----------
export const DEFAULTS: Settings = {
  name: '', onboarded: false, theme: 'system', remindDays: [0, 1, 3], sound: true, notify: false, currency: 'USD',
  dateOrder: typeof navigator !== 'undefined' && navigator.language && !/^en-(US|PH)|^en$/.test(navigator.language) ? 'dmy' : 'mdy',
  favorites: [], lastExport: 0, notified: {}
};
export async function getSettings(): Promise<Settings> {
  const rows = await db.settings.toArray();
  return { ...DEFAULTS, ...Object.fromEntries(rows.map(r => [r.key, r.value])) };
}
export const setSetting = <K extends keyof Settings>(key: K, value: Settings[K]) => db.settings.put({ key, value });

// ---------- stock ----------
export const round = (n: number) => Math.round(n * 100) / 100;
export const stockOf = async (productId: string) => round((await db.lots.where('productId').equals(productId).toArray()).reduce((s, l) => s + l.qty, 0));
export const isLow = (p: Pick<Product, 'minStock'>, total: number) => p.minStock > 0 && total < p.minStock;
/** Use first: opened items, then the earliest date, then undated stock. */
export const useOrder = (a: Lot, b: Lot) => +!!b.openedDate - +!!a.openedDate || (a.expDate || '9999').localeCompare(b.expDate || '9999') || a.createdAt - b.createdAt;

// Note: inside mutate(), always `return await` a promise. A bare return can outlive the transaction.
const log = (w: Writer, type: EventType, p: Product, qty: number, price: number | null = null) =>
  w.put('events', { type, productId: p.id, name: p.name, category: p.category, qty: round(qty), price, at: Date.now() });

/** Keeps the automatic grocery line in step with stock. */
export async function syncAuto(w: Writer, productId: string) {
  const p = await db.products.get(productId);
  const lines = (await db.grocery.where('productId').equals(productId).toArray()).filter(g => !g.checked);
  if (!p) { for (const g of lines) if (g.source === 'auto') await w.del('grocery', g.id); return; }
  const total = await stockOf(productId), low = isLow(p, total);
  if (low && !p.autoSnoozed) {
    const need = Math.max(1, Math.ceil(p.minStock - total)), auto = lines.find(g => g.source === 'auto');
    if (auto) { if (auto.qty < need) await w.patch('grocery', auto.id, { qty: need }); }
    else if (!lines.length) {
      const price = (await db.catalog.where('barcode').equals(p.barcode || '~').first())?.price ?? null;
      await w.put('grocery', { name: p.name, category: p.category, qty: need, checked: false, productId, source: 'auto', price });
    }
  } else if (!low) {
    for (const g of lines) if (g.source === 'auto') await w.del('grocery', g.id);
    if (p.autoSnoozed) await w.patch('products', p.id, { autoSnoozed: false });
  }
}

export interface NewStock {
  productId?: string; name: string; brand?: string; category?: string; size?: string; barcode?: string; photo?: string; locationId?: string;
  qty: number; minStock?: number; notes?: string; expDate?: string; expKind?: Lot['expKind']; purchaseDate?: string; preparedDate?: string; openedDate?: string; price?: number | null;
}
export async function findExisting(s: Pick<NewStock, 'productId' | 'barcode' | 'name' | 'brand'>): Promise<Product | undefined> {
  if (s.productId) return await db.products.get(s.productId);
  if (s.barcode) { const p = await db.products.where('barcode').equals(s.barcode).first(); if (p) return p; }
  return (await db.products.toArray()).find(p => sameName(p.name, s.name) && (!s.brand || !p.brand || p.brand.toLowerCase() === s.brand.toLowerCase()) && !(s.barcode && p.barcode));
}
/** Adds stock. The same product gains a new batch; batches merge only when every date matches. */
export async function addStock(w: Writer, s: NewStock): Promise<Product> {
  const locs = (await db.locations.orderBy('order').toArray()).map(l => l.id);
  let p = await findExisting(s);
  const category = s.category || p?.category || guessCategory(s.name);
  const locationId = s.locationId || p?.locationId || guessLocation(category, locs);
  if (!p) p = await w.put('products', { name: s.name.trim(), brand: s.brand ?? '', category, size: s.size ?? '', barcode: s.barcode ?? '', photo: s.photo ?? '', locationId, minStock: s.minStock ?? 0, notes: s.notes ?? '' });
  else {
    const fill: Partial<Product> = {};
    if (!p.barcode && s.barcode) fill.barcode = s.barcode;
    if (!p.photo && s.photo) fill.photo = s.photo;
    if (!p.size && s.size) fill.size = s.size;
    if (!p.brand && s.brand) fill.brand = s.brand;
    if (s.locationId && s.locationId !== p.locationId) fill.locationId = s.locationId;
    if (Object.keys(fill).length) p = (await w.patch('products', p.id, fill))!;
  }
  if (s.qty > 0) {
    const lot = { productId: p.id, locationId, purchaseDate: s.purchaseDate ?? today(), openedDate: s.openedDate ?? '', preparedDate: s.preparedDate ?? '', expDate: s.expDate ?? '', expKind: s.expKind ?? 'best-by' as const, price: s.price ?? null };
    const twin = (await db.lots.where('productId').equals(p.id).toArray()).find(l => (Object.keys(lot) as (keyof typeof lot)[]).every(k => l[k] === lot[k]) && !l.remind);
    if (twin) await w.patch('lots', twin.id, { qty: round(twin.qty + s.qty) });
    else await w.put('lots', { ...lot, qty: s.qty, remind: null });
    await log(w, 'purchase', p, s.qty, s.price ?? null);
    for (const g of await db.grocery.toArray()) if (g.productId === p.id || sameName(g.name, p.name)) await w.del('grocery', g.id);
  }
  await remember(w, p, locationId, s.price ?? null);
  await syncAuto(w, p.id);
  return p;
}
async function remember(w: Writer, p: Product, locationId: string, price: number | null) {
  if (!p.barcode) return;
  const c = await db.catalog.where('barcode').equals(p.barcode).first();
  await w.put('catalog', { id: c?.id, createdAt: c?.createdAt, barcode: p.barcode, name: p.name, brand: p.brand, size: p.size, category: p.category, photo: p.photo, locationId, minStock: p.minStock, price: price ?? c?.price ?? null });
}
/** Uses up or throws out stock, first-expiring first unless a batch is named. Returns the amount taken. */
export async function consume(w: Writer, productId: string, qty: number, o: { lotId?: string; locationId?: string; type?: 'used' | 'wasted' } = {}): Promise<number> {
  const p = await db.products.get(productId);
  if (!p) return 0;
  let lots = (await db.lots.where('productId').equals(productId).toArray()).sort(useOrder);
  if (o.lotId) lots = lots.filter(l => l.id === o.lotId);
  else if (o.locationId) lots.sort((a, b) => +(b.locationId === o.locationId) - +(a.locationId === o.locationId));
  let left = qty; const type = o.type ?? 'used';
  for (const l of lots) {
    if (left <= 0) break;
    const take = Math.min(left, l.qty); left = round(left - take);
    if (l.qty - take > 0.001) await w.patch('lots', l.id, { qty: round(l.qty - take) }); else await w.del('lots', l.id);
    await log(w, type, p, take, l.price);
  }
  await syncAuto(w, productId);
  return round(qty - left);
}
/** The + button: one more of the newest batch, or a fresh undated batch. */
export async function bump(w: Writer, productId: string) {
  const p = await db.products.get(productId);
  if (!p) return;
  const lots = await db.lots.where('productId').equals(productId).sortBy('createdAt');
  const last = lots.filter(l => !l.openedDate).at(-1);
  if (last) await w.patch('lots', last.id, { qty: round(last.qty + 1) });
  else await w.put('lots', { productId, locationId: p.locationId, qty: 1, purchaseDate: today(), openedDate: '', preparedDate: '', expDate: '', expKind: 'best-by', price: null, remind: null });
  await log(w, 'adjust', p, 1);
  await syncAuto(w, productId);
}
/** Marks one unit as opened, splitting it from its batch so the others keep their dates. */
export async function openOne(w: Writer, lotId: string) {
  const l = await db.lots.get(lotId);
  if (!l || l.openedDate) return;
  if (l.qty > 1) {
    await w.patch('lots', l.id, { qty: round(l.qty - 1) });
    const { id: _i, createdAt: _c, updatedAt: _u, ...rest } = l;
    await w.put('lots', { ...rest, qty: 1, openedDate: today() });
  } else await w.patch('lots', l.id, { openedDate: today() });
}
export async function saveProduct(w: Writer, p: Product) {
  const old = await db.products.get(p.id);
  const saved = await w.put('products', p);
  if (old && old.locationId !== p.locationId) // moving the product moves the batches that were in its usual spot
    for (const l of await db.lots.where('productId').equals(p.id).toArray()) if (l.locationId === old.locationId) await w.patch('lots', l.id, { locationId: p.locationId });
  for (const g of await db.grocery.where('productId').equals(p.id).toArray()) if (g.name !== p.name || g.category !== p.category) await w.patch('grocery', g.id, { name: p.name, category: p.category });
  await remember(w, saved, p.locationId, null);
  await syncAuto(w, p.id);
}
export async function deleteProduct(w: Writer, id: string) {
  for (const l of await db.lots.where('productId').equals(id).toArray()) await w.del('lots', l.id);
  for (const g of await db.grocery.where('productId').equals(id).toArray()) g.source === 'auto' ? await w.del('grocery', g.id) : await w.patch('grocery', g.id, { productId: '' });
  await w.del('products', id);
}
/** Deleting a location moves its contents; nothing is lost. */
export async function deleteLocation(w: Writer, id: string, moveTo: string) {
  for (const l of await db.lots.where('locationId').equals(id).toArray()) await w.patch('lots', l.id, { locationId: moveTo });
  for (const t of ['products', 'catalog', 'tray'] as const)
    for (const r of await db.table(t).toArray()) if (r.locationId === id) await w.patch(t, r.id, { locationId: moveTo });
  await w.del('locations', id);
}

// ---------- groceries ----------
export async function addGrocery(w: Writer, name: string, qty = 1, source: GroceryItem['source'] = 'manual') {
  const same = (await db.grocery.toArray()).find(g => !g.checked && sameName(g.name, name));
  if (same) return (await w.patch('grocery', same.id, { qty: source === 'recipe' ? Math.max(same.qty, qty) : same.qty + qty, source: same.source === 'auto' ? 'manual' : same.source }))!;
  const p = (await db.products.toArray()).find(x => sameName(x.name, name));
  const price = p?.barcode ? (await db.catalog.where('barcode').equals(p.barcode).first())?.price ?? null : null;
  return await w.put('grocery', { name: p?.name ?? name, category: p?.category ?? guessCategory(name), qty, checked: false, productId: p?.id ?? '', source, price });
}
export async function removeGrocery(w: Writer, id: string) {
  const g = await db.grocery.get(id);
  if (!g) return;
  await w.del('grocery', id);
  // Respect the removal: don't add it straight back until it has been restocked.
  if (g.productId) { const p = await db.products.get(g.productId); if (p && isLow(p, await stockOf(p.id))) await w.patch('products', p.id, { autoSnoozed: true }); }
}

// ---------- scanning tray ----------
export async function saveTray(w: Writer, ids?: string[]) {
  const items = (await db.tray.orderBy('createdAt').toArray()).filter(t => t.name.trim() && t.status !== 'looking' && (!ids || ids.includes(t.id)));
  for (const t of items) {
    await addStock(w, { name: t.name, brand: t.brand, size: t.size, category: t.category, photo: t.photo, barcode: t.barcode, locationId: t.locationId, qty: t.qty, expDate: t.expDate, expKind: t.expKind, price: t.price });
    await w.del('tray', t.id);
  }
  return items.length;
}
