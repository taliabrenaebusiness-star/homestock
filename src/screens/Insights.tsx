import { useState } from 'react';
import { ChartColumn, ChevronLeft } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import { round } from '../lib/repo';
import { money, useData } from '../ui/data';
import { Empty, IconBtn } from '../ui/kit';
import { go } from '../ui/store';
import type { HistoryEvent } from '../lib/types';

const key = (t: number | Date) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
const months = () => { const n = new Date(); return Array.from({ length: 6 }, (_, i) => new Date(n.getFullYear(), n.getMonth() - 5 + i, 1)); };
const group = (es: HistoryEvent[], by: (e: HistoryEvent) => string, val: (e: HistoryEvent) => number) => { const m = new Map<string, number>(); for (const e of es) m.set(by(e), (m.get(by(e)) ?? 0) + val(e)); return [...m].filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]); };
function Columns({ data, label, sel, onSel, tone, format }: { data: [string, string, number][]; label: string; sel: string; onSel: (k: string) => void; tone?: string; format: (n: number) => string }) {
  const max = Math.max(...data.map(d => d[2]), 1);
  return <div className={`cols ${tone ?? ''}`} role="group" aria-label={label}>{data.map(([k, m, v]) => <button type="button" key={k} aria-pressed={k === sel} aria-label={`${m}: ${format(v)}`} onClick={() => onSel(k)}><small className="num">{v ? format(v) : ''}</small><span><i style={{ height: `${v / max * 100}%` }} /></span><small>{m}</small></button>)}</div>;
}
const Bars = ({ rows, format, tone }: { rows: [string, number][]; format: (n: number) => string; tone?: string }) => { const max = Math.max(...rows.map(r => r[1]), 1); return <ul className={`bars ${tone ?? ''}`}>{rows.map(([n, v]) => <li key={n}><span>{n}</span><b className="num">{format(v)}</b><i><em style={{ width: `${v / max * 100}%` }} /></i></li>)}</ul>; };

export function Insights() {
  const { settings } = useData(), ev = useLiveQuery(() => db.events.orderBy('at').reverse().toArray());
  const [sel, setSel] = useState(key(new Date())), [all, setAll] = useState(20);
  if (!ev) return <main className="page" />;
  const ms = months(), names = Object.fromEntries(ms.map(d => [key(d), d.toLocaleDateString(undefined, { month: 'short' })])), full = new Date(sel + '-15T12:00').toLocaleDateString(undefined, { month: 'long' });
  const buys = ev.filter(e => e.type === 'purchase'), waste = ev.filter(e => e.type === 'wasted'), used = ev.filter(e => e.type === 'used');
  const spend = (e: HistoryEvent) => (e.price ?? 0) * e.qty, inSel = (e: HistoryEvent) => key(e.at) === sel, sum = (es: HistoryEvent[], f: (e: HistoryEvent) => number) => es.reduce((s, e) => s + f(e), 0);
  const cash = (n: number) => money(n, settings.currency), short = (n: number) => { try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: settings.currency, maximumFractionDigits: 0 }).format(n); } catch { return String(Math.round(n)); } }, cnt = (n: number) => String(round(n));
  const mSpend = sum(buys.filter(inSel), spend), mUsed = sum(used.filter(inSel), e => e.qty), mWaste = sum(waste.filter(inSel), e => e.qty), lost = sum(waste.filter(inSel), spend), noPrice = buys.filter(inSel).filter(e => e.price === null).length;
  const cats = group(buys.filter(inSel), e => e.category, spend), top = group(buys, e => e.name, () => 1).slice(0, 6), tossed = group(waste, e => e.name, e => e.qty).slice(0, 6), rate = mUsed + mWaste ? Math.round(mWaste / (mUsed + mWaste) * 100) : 0;
  const verb = { purchase: 'Added', used: 'Used', wasted: 'Threw away', adjust: 'Adjusted' };
  const series = (es: HistoryEvent[], f: (e: HistoryEvent) => number): [string, string, number][] => ms.map(d => [key(d), names[key(d)], round(sum(es.filter(e => key(e.at) === key(d)), f))]);
  return <main className="page"><header className="top"><div className="row"><IconBtn label="Back to home" onClick={() => go('home')}><ChevronLeft size={22} /></IconBtn><h1>Insights</h1></div></header>
    {!ev.length ? <Empty icon={<ChartColumn size={28} />} title="Your patterns will show here" body="Add and use a few items, and enter prices if you want spending." /> : <>
      <section className="stats three"><div><b className="num">{short(mSpend)}</b><span>Spent in {full}</span></div><div><b className="num">{round(mUsed)}</b><span>Used up</span></div><div><b className="num">{round(mWaste)}</b><span>Thrown away</span></div></section>
      <section className="card pad"><h2>Grocery spending</h2><p className="muted sm">Tap a month to see its breakdown.</p><Columns label="Spending by month" data={series(buys, spend)} sel={sel} onSel={setSel} format={short} />
        <h3>{full} by category</h3>{cats.length ? <Bars rows={cats} format={cash} /> : <p className="muted">No prices entered for {full}.</p>}{noPrice > 0 && cats.length > 0 && <small className="muted">{noPrice} {noPrice === 1 ? 'purchase has' : 'purchases have'} no price, so the real total is higher.</small>}</section>
      <section className="card pad"><h2>Food waste</h2><p className="muted sm">{mUsed + mWaste ? `In ${full}, ${rate}% of what you finished was thrown away${lost ? `, worth ${cash(lost)}` : ''}.` : `Nothing used or thrown away in ${full}.`}</p><Columns tone="clay" label="Items thrown away by month" data={series(waste, e => e.qty)} sel={sel} onSel={setSel} format={cnt} />
        <h3>Most often thrown away</h3>{tossed.length ? <Bars tone="clay" rows={tossed} format={cnt} /> : <p className="muted">Nothing yet. Nice work.</p>}</section>
      <section className="card pad"><h2>Bought most often</h2>{top.length ? <Bars rows={top} format={n => `${n} ${n === 1 ? 'time' : 'times'}`} /> : <p className="muted">No purchases yet.</p>}</section>
      <section className="card pad"><h2>History</h2><ul className="history">{ev.slice(0, all).map(e => <li key={e.id}><span className={`dotmark ${e.type}`} /><span className="grow">{verb[e.type]} {e.type === 'adjust' && e.qty > 0 ? '+' : ''}{e.qty} {e.name}</span><small className="muted">{new Date(e.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</small></li>)}</ul>{ev.length > all && <button type="button" className="link" onClick={() => setAll(all + 50)}>Show more</button>}</section></>}
  </main>;
}
