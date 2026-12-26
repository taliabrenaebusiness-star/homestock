import { useSyncExternalStore } from 'react';
import type { DateKind } from '../lib/types';
import type { Done } from '../lib/repo';

export type Sheet =
  | { t: 'quick'; name?: string; barcode?: string } | { t: 'product'; id: string } | { t: 'edit'; id?: string; name?: string }
  | { t: 'lot'; id?: string; productId: string } | { t: 'scan'; mode: 'add' | 'use' } | { t: 'date'; onPick: (date: string, kind: DateKind | null) => void }
  | { t: 'recipe'; id: string } | { t: 'editRecipe'; id?: string } | { t: 'putaway' } | { t: 'locations' } | { t: 'filters' };
export interface Toast { id: number; msg: string; undo?: () => Promise<void>; tone: 'good' | 'info' | 'bad' }
export type InvStatus = 'all' | 'low' | 'soon' | 'out';
export interface InvFilter { q: string; loc: string; cat: string; status: InvStatus; sort: 'name' | 'date' | 'recent' | 'qty' }
export const NO_FILTER: InvFilter = { q: '', loc: '', cat: '', status: 'all', sort: 'name' };
interface UI { sheets: { key: number; s: Sheet }[]; toast: Toast | null; filter: InvFilter; burst: number }
let ui: UI = { sheets: [], toast: null, filter: NO_FILTER, burst: 0 };
const subs = new Set<() => void>(); let n = 1, timer: ReturnType<typeof setTimeout>;
const set = (p: Partial<UI>) => { ui = { ...ui, ...p }; subs.forEach(f => f()); };
export const useUI = <T,>(f: (u: UI) => T) => useSyncExternalStore(cb => { subs.add(cb); return () => subs.delete(cb); }, () => f(ui));
export const open = (s: Sheet) => set({ sheets: [...ui.sheets, { key: n++, s }] });
export const close = (key?: number) => set({ sheets: key ? ui.sheets.filter(x => x.key !== key) : ui.sheets.slice(0, -1) });
export const closeAll = () => set({ sheets: [] });
export const setFilter = (f: Partial<InvFilter>) => set({ filter: { ...ui.filter, ...f } });
export const dismiss = () => { clearTimeout(timer); set({ toast: null }); };
export function toast(msg: string, o: { undo?: () => Promise<void>; tone?: Toast['tone'] } = {}) {
  clearTimeout(timer);
  set({ toast: { id: n++, msg, undo: o.undo, tone: o.tone ?? 'good' } });
  timer = setTimeout(dismiss, o.undo ? 6000 : 3200);
}
export const celebrate = () => set({ burst: ui.burst + 1 });
/** Runs a change, then offers Undo. Any failure is shown instead of silently lost. */
export async function run<T>(p: Promise<Done<T>>, msg?: string | ((r: T) => string)): Promise<T | undefined> {
  try { const d = await p; if (msg) toast(typeof msg === 'function' ? msg(d.result) : msg, { undo: d.undo }); return d.result; }
  catch (e) {
    console.error(e);
    toast((e as Error)?.name === 'QuotaExceededError' ? 'Your phone is out of storage, so that wasn’t saved.' : 'That didn’t save. Please try again.', { tone: 'bad' });
    return undefined;
  }
}
export const go = (path: string) => { closeAll(); location.hash = '/' + path; };
export const useRoute = () => useSyncExternalStore(cb => { addEventListener('hashchange', cb); return () => removeEventListener('hashchange', cb); }, () => location.hash.replace(/^#\/?/, '') || 'home');
