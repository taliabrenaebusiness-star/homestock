import { db } from './db';
import { daysUntil, describe, iso, KIND_LABEL, parseIso } from './dates';
import { getSettings, setSetting } from './repo';
import type { Lot, Product, Settings } from './types';

/** The reminder step a batch has reached: a day count, 'past', or null for nothing due. */
export function reached(l: Lot, remindDays: number[]): number | 'past' | null {
  const list = l.remind ?? remindDays;
  if (!l.expDate || !list.length) return null;
  const n = daysUntil(l.expDate);
  if (n < 0) return 'past';
  const hit = list.filter(d => d >= n);
  return hit.length ? Math.min(...hit) : null;
}
export interface Due { lot: Lot; product: Product; key: string }
export function dueReminders(lots: Lot[], products: Product[], s: Pick<Settings, 'remindDays' | 'notified'>): Due[] {
  const by = new Map(products.map(p => [p.id, p]));
  return lots.flatMap(lot => {
    const step = reached(lot, s.remindDays), product = by.get(lot.productId), key = `${lot.expDate}:${step}`;
    return step !== null && product && s.notified[lot.id] !== key ? [{ lot, product, key }] : [];
  }).sort((a, b) => a.lot.expDate.localeCompare(b.lot.expDate));
}
export async function acknowledge(due: Due[]) {
  const s = await getSettings(), live = new Set((await db.lots.toCollection().primaryKeys()) as string[]);
  const next = Object.fromEntries(Object.entries(s.notified).filter(([id]) => live.has(id)));
  for (const d of due) next[d.lot.id] = d.key;
  await setSetting('notified', next);
}
/** Runs when the app opens. A web app cannot wake itself, so this never fires while it is closed. */
export async function notifyOnOpen() {
  const [s, lots, products] = await Promise.all([getSettings(), db.lots.toArray(), db.products.toArray()]);
  const soon = lots.filter(l => l.expDate && daysUntil(l.expDate) <= 3).length;
  try { const n = navigator as Navigator & { setAppBadge?: (n: number) => Promise<void>; clearAppBadge?: () => Promise<void> }; soon ? await n.setAppBadge?.(soon) : await n.clearAppBadge?.(); } catch { /* badge not permitted */ }
  if (!s.notify || !('Notification' in window) || Notification.permission !== 'granted') return;
  const due = dueReminders(lots, products, s), last = localStorage.getItem('hs-notified-on'), day = iso(new Date());
  if (!due.length || last === day) return;
  const reg = await navigator.serviceWorker?.getRegistration();
  if (!reg) return;
  localStorage.setItem('hs-notified-on', day);
  await reg.showNotification(due.length === 1 ? `Use first: ${due[0].product.name}` : `${due.length} items to use first`, {
    body: due.slice(0, 4).map(d => `${d.product.name}: ${describe(d.lot).toLowerCase()}`).join('\n'), icon: './icons/icon-192.png', tag: 'homestock-use-first'
  });
}
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\r?\n/g, '\\n');
const fold = (s: string) => { const enc = new TextEncoder(); let out = '', n = 0; for (const c of s) { const b = enc.encode(c).length; if (n + b > 73) { out += '\r\n '; n = 1; } out += c; n += b; } return out; };
/** Calendar file whose alarms ring even when HomeStock is closed (9 am on each reminder day). */
export function toIcs(lots: Lot[], products: Product[], remindDays: number[], now = new Date()): { text: string; count: number } {
  const by = new Map(products.map(p => [p.id, p])), stamp = now.toISOString().replace(/[-:]|\.\d+/g, '');
  const ev = lots.filter(l => l.expDate && daysUntil(l.expDate) >= 0 && by.has(l.productId)).map(l => {
    const p = by.get(l.productId)!, d = l.expDate.replace(/-/g, ''), end = parseIso(l.expDate); end.setDate(end.getDate() + 1);
    const alarms = (l.remind ?? remindDays).filter(n => daysUntil(l.expDate) >= n).map(n => { const h = 9 - 24 * n;
      return ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(p.name)}`, `TRIGGER:${h < 0 ? '-' : ''}PT${Math.abs(h)}H`, 'END:VALARM']; }).flat();
    return ['BEGIN:VEVENT', `UID:${l.id}@homestock`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${iso(end).replace(/-/g, '')}`,
      `SUMMARY:${esc(`Use first: ${p.name}`)}`, `DESCRIPTION:${esc(`${KIND_LABEL[l.expKind]} date. Quantity ${l.qty}. This is a reminder, not a food safety guarantee.`)}`, 'TRANSP:TRANSPARENT', ...alarms, 'END:VEVENT'];
  });
  return { count: ev.length, text: ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//HomeStock//EN', 'CALSCALE:GREGORIAN', ...ev.flat(), 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n' };
}
