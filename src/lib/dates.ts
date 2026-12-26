import type { DateKind, Lot } from './types';
/** Dates are local calendar days stored as YYYY-MM-DD, never timestamps, so time zones can't shift them. */
export const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const today = () => iso(new Date());
export const parseIso = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s: string, n: number) => { const d = parseIso(s); d.setDate(d.getDate() + n); return iso(d); };
export const daysUntil = (s: string, from = today()) => Math.round((parseIso(s).getTime() - parseIso(from).getTime()) / 864e5);
export const validIso = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && iso(parseIso(s)) === s;
export const fmt = (s: string) => {
  const d = parseIso(s), y = d.getFullYear() !== new Date().getFullYear();
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(y ? { year: 'numeric' } : {}) });
};
export type Bucket = 'past' | 'today' | 'd3' | 'd7' | 'd30' | 'later';
export const bucketOf = (s: string): Bucket => {
  const n = daysUntil(s);
  return n < 0 ? 'past' : n === 0 ? 'today' : n <= 3 ? 'd3' : n <= 7 ? 'd7' : n <= 30 ? 'd30' : 'later';
};
export const KIND_LABEL: Record<DateKind, string> = { 'use-by': 'Use by', 'best-by': 'Best by', estimate: 'Your estimate' };
export const relative = (s: string) => {
  const n = daysUntil(s);
  return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n === -1 ? 'yesterday' : n > 0 ? `in ${n} days` : `${-n} days ago`;
};
/** Always says which kind of date this is, and never says that food is safe. */
export const describe = (l: Pick<Lot, 'expDate' | 'expKind'>) =>
  l.expKind === 'estimate' ? `Your estimate: ${relative(l.expDate)}` : `${KIND_LABEL[l.expKind]} ${relative(l.expDate)}`;
export const KIND_HELP: Record<DateKind, string> = {
  'use-by': 'The maker’s last recommended day. Treat it as the stricter date.',
  'best-by': 'About peak quality, not safety. Check the food before deciding.',
  estimate: 'Your own reminder, not a printed date and not a safety date.'
};
