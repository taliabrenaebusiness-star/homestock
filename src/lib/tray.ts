import { db } from './db';
import { guessLocation } from './categories';
import { localPhoto, lookupBarcode } from './lookup';
import { mutate } from './repo';
import type { TrayItem } from './types';

const locIds = async () => (await db.locations.orderBy('order').toArray()).map(l => l.id);
/** Puts a scanned code in the tray at once and fills in the details in the background. */
export async function scanIn(barcode: string): Promise<string> {
  const same = (await db.tray.toArray()).filter(t => t.barcode === barcode).sort((a, b) => b.createdAt - a.createdAt)[0];
  if (same && !same.expDate) { await mutate(w => w.patch('tray', same.id, { qty: same.qty + 1 })); return same.id; }
  const base = { barcode, qty: 1, expDate: '', expKind: 'best-by' as const, price: null };
  const known = (await db.products.where('barcode').equals(barcode).first()) ?? (await db.catalog.where('barcode').equals(barcode).first());
  const ids = await locIds();
  if (known) {
    const { result } = await mutate(w => w.put('tray', { ...base, status: 'known', name: known.name, brand: known.brand, size: known.size, category: known.category, photo: known.photo, locationId: ids.includes(known.locationId) ? known.locationId : guessLocation(known.category, ids) }));
    return result.id;
  }
  const { result } = await mutate(w => w.put('tray', { ...base, status: 'looking', name: '', brand: '', size: '', category: 'Other', photo: '', locationId: guessLocation('Other', ids) }));
  void resolve(result.id);
  return result.id;
}
const busy = new Set<string>();
export async function resolve(id: string) {
  if (busy.has(id)) return;
  busy.add(id);
  try {
    const t = await db.tray.get(id);
    if (!t) return;
    const r = await lookupBarcode(t.barcode), ids = await locIds();
    let photo = '';
    await mutate(async w => {
      const cur = await db.tray.get(id);
      if (!cur) return; // removed while looking
      if (cur.name) return void await w.patch('tray', id, { status: 'found' }); // typed by hand meanwhile
      if (r.status !== 'found') return void await w.patch('tray', id, { status: r.status });
      photo = r.data.photo;
      const moved = cur.locationId !== guessLocation('Other', ids);
      const { source: _s, ...d } = r.data;
      await w.patch('tray', id, { ...d, status: 'found', locationId: moved ? cur.locationId : guessLocation(d.category, ids) });
    });
    if (photo) {
      const local = await localPhoto(photo);
      if (local !== photo) await mutate(async w => { // the item may already have been saved
        if ((await db.tray.get(id))?.photo === photo) await w.patch('tray', id, { photo: local });
        for (const p of await db.products.where('barcode').equals(t.barcode).toArray()) if (p.photo === photo) await w.patch('products', p.id, { photo: local });
        const c = await db.catalog.where('barcode').equals(t.barcode).first();
        if (c?.photo === photo) await w.patch('catalog', c.id, { photo: local });
      });
    }
  } finally { busy.delete(id); }
}
/** Retries anything interrupted by a closed app or a lost connection. */
export async function resumeLookups() {
  for (const t of await db.tray.toArray() as TrayItem[]) if (!t.name && (t.status === 'looking' || t.status === 'offline')) void resolve(t.id);
}
