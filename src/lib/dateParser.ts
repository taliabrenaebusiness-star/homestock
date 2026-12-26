import { iso } from './dates';
import type { DateKind } from './types';

export interface DateCandidate { date: string; kind: DateKind | null; raw: string; score: number; note?: string }
const MONTHS: Record<string, number> = { JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12 };
const MON = '(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)[A-Z]*';
// Characters OCR commonly confuses with digits on printed codes.
const D = '[0-9OQILSBZ|]';
const num = (s: string) => Number(s.replace(/[OQ]/g, '0').replace(/[IL|]/g, '1').replace(/S/g, '5').replace(/B/g, '8').replace(/Z/g, '2'));
const make = (y: number, m: number, d: number): string | null => {
  if (y < 100) y += 2000;
  const t = new Date(y, m - 1, d);
  return m >= 1 && m <= 12 && d >= 1 && t.getMonth() === m - 1 && t.getDate() === d ? iso(t) : null;
};
const lastDay = (y: number, m: number) => new Date(y < 100 ? y + 2000 : y, m, 0).getDate();

export function kindFrom(text: string): DateKind | null {
  const t = text.toUpperCase().replace(/[^A-Z]+/g, ' ');
  // "Best if used by" must be tested before "use by".
  if (/\bBEST\b|\bBB[ED]?\b|\bBETTER IF\b|\bSELL BY\b|\bFRESH/.test(t)) return 'best-by';
  if (/\bUSE ?(OR FREEZE )?(BY|BEFORE)\b|\bEXP(IRY|IRES|IRATION|D)?\b/.test(t)) return 'use-by';
  return null;
}
const isPackDate = (t: string) => /\b(MFG|MFD|PKD|PACKED|PROD|PRODUCED|MANUFACTURED|BORN|BOTTLED)\b/.test(t);

/** Finds likely package dates in OCR text, best guess first. The user always confirms. */
export function parseDates(text: string, order: 'mdy' | 'dmy' = 'mdy', now = new Date()): DateCandidate[] {
  const src = text.toUpperCase().replace(/[‘’'`]/g, ' ').replace(/[ \t]+/g, ' ');
  const out: DateCandidate[] = [];
  const used: [number, number][] = [];
  const scan = (re: RegExp, fn: (m: RegExpExecArray) => { d: string | null; note?: string; p?: number }[]) => {
    for (let m; (m = re.exec(src));) {
      const a = m.index, b = a + m[0].length;
      if (used.some(([x, y]) => a < y && b > x)) continue;
      const got = fn(m).filter(g => g.d) as { d: string; note?: string; p?: number }[];
      if (!got.length) continue;
      used.push([a, b]);
      const before = src.slice(Math.max(0, a - 40), a), near = before + ' ' + src.slice(b, b + 12);
      for (const g of got) {
        const days = (new Date(g.d + 'T12:00').getTime() - now.getTime()) / 864e5;
        const pack = isPackDate(before.split('\n').slice(-2).join(' '));
        let score = 10 - (g.p ?? 0);
        if (kindFrom(near)) score += 4;
        if (pack) score -= 8;
        if (days < -365 * 3 || days > 365 * 12) continue;   // not plausible on a package
        if (days < -30) score -= 3;
        out.push({ date: g.d, kind: kindFrom(near) ?? kindFrom(src), raw: m[0].trim(), score, note: pack ? 'Looks like a packed-on date' : g.note });
      }
    }
  };
  const SEP = '\\s?[\\/.\\-]\\s?';
  // 2027-01-31
  scan(new RegExp(`(?<![0-9])(2[0O]${D}{2})[\\s\\/.\\-]?(${D}{2})[\\s\\/.\\-]?(${D}{2})(?![0-9])`, 'g'), m => [{ d: make(num(m[1]), num(m[2]), num(m[3])) }]);
  // 31 JAN 2027, 31JAN27
  scan(new RegExp(`(?<![0-9])(${D}{1,2})[\\s\\/.\\-]*${MON}[\\s\\/.,\\-]*(2[0O]${D}{2}|${D}{2})(?![0-9:])`, 'g'), m => [{ d: make(num(m[3]), MONTHS[m[2]], num(m[1])) }]);
  // JAN 31 2027, JAN3127
  scan(new RegExp(`${MON}[\\s\\/.\\-]*(${D}{1,2})[\\s\\/.,\\-]+(2[0O]${D}{2}|${D}{2})(?![0-9:])|${MON}[\\s.\\-]*(${D}{2})(${D}{2})(?![0-9:])`, 'g'), m =>
    m[1] ? [{ d: make(num(m[3]), MONTHS[m[1]], num(m[2])) }]
         : m[5] === '20' ? [{ d: make(num(m[5] + m[6]), MONTHS[m[4]], lastDay(num(m[5] + m[6]), MONTHS[m[4]])), note: 'Month only: last day used', p: 1 }]
         : [{ d: make(num(m[6]), MONTHS[m[4]], num(m[5])) }]);
  // 01/31/2027 or 31/01/2027
  scan(new RegExp(`(?<![0-9])(${D}{1,2})${SEP}(${D}{1,2})${SEP}(2[0O]${D}{2}|${D}{2})(?![0-9])`, 'g'), m => {
    const [a, b, y] = [num(m[1]), num(m[2]), num(m[3])];
    const mdy = make(y, a, b), dmy = make(y, b, a);
    const first = order === 'mdy' ? mdy : dmy, second = order === 'mdy' ? dmy : mdy;
    if (first && second && first !== second) return [{ d: first, note: 'Day and month could be swapped' }, { d: second, p: 2, note: 'Day and month swapped' }];
    return [{ d: first ?? second }];
  });
  // JAN 2027
  scan(new RegExp(`${MON}[\\s\\/.\\-]*(2[0O]${D}{2})(?![0-9])`, 'g'), m => [{ d: make(num(m[2]), MONTHS[m[1]], lastDay(num(m[2]), MONTHS[m[1]])), note: 'Month only: last day used', p: 1 }]);
  // JAN 31 (year inferred) and 31 JAN
  const infer = (mo: number, d: number) => { const y = now.getFullYear(); const s = make(y, mo, d); return s && (new Date(s + 'T12:00').getTime() - now.getTime()) / 864e5 < -60 ? make(y + 1, mo, d) : s; };
  scan(new RegExp(`${MON}[\\s.\\-]*(${D}{1,2})(?![0-9])`, 'g'), m => [{ d: infer(MONTHS[m[1]], num(m[2])), note: 'No year printed: nearest year used', p: 2 }]);
  scan(new RegExp(`(?<![0-9])(${D}{1,2})[\\s\\-]*${MON}(?![A-Z])`, 'g'), m => [{ d: infer(MONTHS[m[2]], num(m[1])), note: 'No year printed: nearest year used', p: 2 }]);
  // 01/2027
  scan(new RegExp(`(?<![0-9\\/])(${D}{2})${SEP}(2[0O]${D}{2})(?![0-9])`, 'g'), m => [{ d: make(num(m[2]), num(m[1]), lastDay(num(m[2]), num(m[1]) || 1)), note: 'Month only: last day used', p: 1 }]);
  // 013127
  scan(/(?<![0-9])([0-9]{2}) ?([0-9]{2}) ?([0-9]{2})(?![0-9:])/g, m => {
    const [a, b, y] = [m[1], m[2], m[3]].map(Number);
    const x = order === 'mdy' ? make(y, a, b) ?? make(y, b, a) : make(y, b, a) ?? make(y, a, b);
    return [{ d: x, p: 5, note: 'Read from a 6-digit code' }];
  });
  const best = new Map<string, DateCandidate>();
  for (const c of out) if (!best.has(c.date) || best.get(c.date)!.score < c.score) best.set(c.date, c);
  return [...best.values()].sort((a, b) => b.score - a.score || b.date.localeCompare(a.date)).slice(0, 4);
}
