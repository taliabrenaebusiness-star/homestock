import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import { DEFAULTS, getSettings, isLow, round, useOrder } from '../lib/repo';
import type { GroceryItem, Location, Lot, Product, Settings, TrayItem } from '../lib/types';

export interface Item { p: Product; lots: Lot[]; total: number; low: boolean; next: Lot | null }
interface Data { ready: boolean; items: Item[]; byId: Map<string, Item>; locations: Location[]; locName: (id: string) => string; lots: Lot[]; grocery: GroceryItem[]; tray: TrayItem[]; settings: Settings }
const Ctx = createContext<Data>(null!);
export const useData = () => useContext(Ctx);
export function DataProvider({ children }: { children: ReactNode }) {
  const raw = useLiveQuery(async () => {
    const [products, lots, locations, grocery, tray, settings] = await Promise.all([db.products.toArray(), db.lots.toArray(), db.locations.orderBy('order').toArray(), db.grocery.toArray(), db.tray.orderBy('createdAt').reverse().toArray(), getSettings()]);
    return { products, lots, locations, grocery, tray, settings };
  });
  const value = useMemo<Data>(() => {
    if (!raw) return { ready: false, items: [], byId: new Map(), locations: [], locName: () => '', lots: [], grocery: [], tray: [], settings: DEFAULTS };
    const by = new Map<string, Lot[]>();
    for (const l of raw.lots) { const a = by.get(l.productId); a ? a.push(l) : by.set(l.productId, [l]); }
    const items = raw.products.map(p => {
      const lots = (by.get(p.id) ?? []).sort(useOrder), total = round(lots.reduce((s, l) => s + l.qty, 0));
      const dated = lots.filter(l => l.expDate).sort((a, b) => a.expDate.localeCompare(b.expDate));
      return { p, lots, total, low: isLow(p, total), next: dated[0] ?? null };
    });
    const names = new Map(raw.locations.map(l => [l.id, l.name]));
    return { ready: true, items, byId: new Map(items.map(i => [i.p.id, i])), locations: raw.locations, locName: id => names.get(id) ?? 'No location', lots: raw.lots, grocery: raw.grocery, tray: raw.tray, settings: raw.settings };
  }, [raw]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const money = (n: number, currency: string) => { try { return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(n); } catch { return n.toFixed(2); } };
