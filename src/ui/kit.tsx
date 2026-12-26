import { useEffect, useId, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Apple, Archive, Baby, Bath, Beef, Box, CalendarDays, Camera, Coffee, Cookie, Croissant, CupSoda, House, Milk, Minus, Package, PawPrint, Plus, Refrigerator, ScanLine, Snowflake, Soup, SprayCan, Utensils, Wheat, X, type LucideIcon } from 'lucide-react';
import { addDays, bucketOf, fmt, KIND_HELP, KIND_LABEL, relative, today, type Bucket } from '../lib/dates';
import type { DateKind, Lot } from '../lib/types';
import { close, open } from './store';

const CAT: Record<string, LucideIcon> = { Produce: Apple, 'Dairy & Eggs': Milk, 'Meat & Seafood': Beef, Bakery: Croissant, Frozen: Snowflake, Prepared: Utensils, Breakfast: Coffee, Pantry: Wheat, 'Canned Goods': Soup, Condiments: Soup, Snacks: Cookie, Beverages: CupSoda, Baby, Cleaning: SprayCan, Household: House, 'Personal Care': Bath, Pet: PawPrint, Other: Package };
export const LOC_ICONS: Record<string, LucideIcon> = { fridge: Refrigerator, freezer: Snowflake, pantry: Wheat, cabinet: Archive, cleaning: SprayCan, home: House, baby: Baby, box: Box, bath: Bath, pet: PawPrint };
export const LocIcon = ({ icon, size = 18 }: { icon: string; size?: number }) => { const I = LOC_ICONS[icon] ?? Box; return <I size={size} aria-hidden />; };
export function Photo({ src, category, size = 52 }: { src: string; category: string; size?: number }) {
  const [bad, setBad] = useState(''); const I = CAT[category] ?? Package;
  return <span className="photo" data-cat={category} style={{ width: size, height: size }}>{src && bad !== src ? <img src={src} alt="" loading="lazy" onError={() => setBad(src)} /> : <I size={size * 0.46} strokeWidth={1.7} aria-hidden />}</span>;
}
type B = ButtonHTMLAttributes<HTMLButtonElement> & { v?: 'main' | 'soft' | 'plain' | 'danger'; icon?: ReactNode };
export const Btn = ({ v = 'soft', icon, children, className = '', ...r }: B) => <button type="button" className={`btn ${v} ${className}`} {...r}>{icon}{children}</button>;
export const IconBtn = ({ label, children, className = '', ...r }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) => <button type="button" className={`iconbtn ${className}`} aria-label={label} {...r}>{children}</button>;
export const Chip = ({ on, children, className = '', ...r }: ButtonHTMLAttributes<HTMLButtonElement> & { on?: boolean }) => <button type="button" className={`chip ${on ? 'on' : ''} ${className}`} aria-pressed={on} {...r}>{children}</button>;

export function Stepper({ value, onChange, min = 0, label, small }: { value: number; onChange: (n: number) => void; min?: number; label: string; small?: boolean }) {
  return <div className={`stepper ${small ? 'small' : ''}`} role="group" aria-label={label}>
    <button type="button" aria-label={`Less ${label}`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))}><Minus size={18} /></button>
    <span key={value} className="pop" aria-live="polite">{value}</span>
    <button type="button" aria-label={`More ${label}`} onClick={() => onChange(value + 1)}><Plus size={18} /></button>
  </div>;
}
export const Field = ({ label, hint, children }: { label: string; hint?: string; children: (id: string) => ReactNode }) => { const id = useId(); return <div className="field"><label htmlFor={id}>{label}</label>{children(id)}{hint && <small>{hint}</small>}</div>; };
export function Seg<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: [T, string][]; label: string }) {
  return <div className="seg" role="group" aria-label={label}>{options.map(([v, t]) => <button type="button" key={v} aria-pressed={v === value} className={v === value ? 'on' : ''} onClick={() => onChange(v)}>{t}</button>)}</div>;
}
export const Toggle = ({ on, onChange, label, hint, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; hint?: string; disabled?: boolean }) =>
  <button type="button" className="toggle" role="switch" aria-checked={on} disabled={disabled} onClick={() => onChange(!on)}><span><b>{label}</b>{hint && <small>{hint}</small>}</span><i /></button>;
export const Verse = () => <figure className="verse"><blockquote>“And my God will supply every need of yours according to his riches in glory in Christ Jesus.”</blockquote><figcaption>Philippians 4:19 (ESV)</figcaption></figure>;
export const Empty = ({ icon, title, body, children }: { icon: ReactNode; title: string; body?: string; children?: ReactNode }) => <div className="empty"><span className="emptyicon">{icon}</span><h3>{title}</h3>{body && <p>{body}</p>}{children}</div>;

export function DatePill({ lot }: { lot: Pick<Lot, 'expDate' | 'expKind'> }) {
  const b: Bucket = bucketOf(lot.expDate), short = { 'use-by': 'Use by', 'best-by': 'Best by', estimate: 'Est.' }[lot.expKind];
  return <span className={`pill ${b}`} title={`${KIND_LABEL[lot.expKind]} ${fmt(lot.expDate)}`}>{short} {b === 'later' ? fmt(lot.expDate) : relative(lot.expDate)}</span>;
}
const EST: [string, number][] = [['3 days', 3], ['1 week', 7], ['2 weeks', 14], ['1 month', 30], ['3 months', 90]];
export function DateField({ date, kind, onChange, compact }: { date: string; kind: DateKind; onChange: (date: string, kind: DateKind) => void; compact?: boolean }) {
  const id = useId();
  return <div className="datefield">
    <div className="daterow">
      <div className="dateinput"><CalendarDays size={18} aria-hidden /><label htmlFor={id} className={date ? 'sr' : ''}>{date ? 'Package date' : 'Pick date'}</label><input id={id} type="date" value={date} onChange={e => onChange(e.target.value, kind === 'estimate' ? 'best-by' : kind)} /></div>
      <Btn icon={<ScanLine size={18} />} onClick={() => open({ t: 'date', onPick: (d, k) => onChange(d, k ?? (kind === 'estimate' ? 'best-by' : kind)) })}>Scan date</Btn>
      {date && <IconBtn label="Clear date" onClick={() => onChange('', 'best-by')}><X size={18} /></IconBtn>}
    </div>
    {date && <><Seg label="Type of date" value={kind} onChange={k => onChange(date, k)} options={[['best-by', 'Best by'], ['use-by', 'Use by'], ['estimate', 'My estimate']]} />{!compact && <small>{KIND_HELP[kind]}</small>}</>}
    {!date && <div className="chips wrap"><span className="muted sm">Or remind me in</span>{EST.map(([t, n]) => <Chip key={n} onClick={() => onChange(addDays(today(), n), 'estimate')}>{t}</Chip>)}</div>}
  </div>;
}
export const PhotoInput = ({ onFile, children, capture, className = 'btn soft' }: { onFile: (f: File) => void; children: ReactNode; capture?: boolean; className?: string }) =>
  <label className={className + ' filebtn'}><input type="file" accept="image/*" {...(capture ? { capture: 'environment' as const } : {})} onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile(f); }} />{children}</label>;
export const CameraIcon = Camera;

/** Bottom sheet: drag down, tap outside or press Escape to close. */
export function SheetFrame({ title, k, children, footer, tall, action }: { title: string; k: number; children: ReactNode; footer?: ReactNode; tall?: boolean; action?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null), drag = useRef<{ y: number; d: number } | null>(null), titleId = useId();
  const prev = useRef(document.activeElement as HTMLElement | null);
  useLayoutEffect(() => { if (!ref.current?.contains(document.activeElement)) ref.current?.focus({ preventScroll: true }); return () => prev.current?.isConnected ? prev.current.focus({ preventScroll: true }) : undefined; }, []);
  const move = (y: number) => { const s = drag.current; if (!s || !ref.current) return; s.d = Math.max(0, y - s.y); ref.current.style.transform = `translateY(${s.d}px)`; };
  const end = () => { const s = drag.current; drag.current = null; if (!s || !ref.current) return; if (s.d > 110) close(k); else ref.current.style.transform = ''; };
  return <div className="scrim" onClick={e => e.target === e.currentTarget && close(k)}>
    <div className={`sheet ${tall ? 'tall' : ''}`} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} ref={ref}>
      <header onPointerDown={e => { if ((e.target as HTMLElement).closest('button')) return; drag.current = { y: e.clientY, d: 0 }; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={e => move(e.clientY)} onPointerUp={end} onPointerCancel={end}>
        <span className="grab" /><h2 id={titleId}>{title}</h2>{action}<IconBtn label="Close" onClick={() => close(k)}><X size={20} /></IconBtn>
      </header>
      <div className="sheetbody">{children}</div>
      {footer && <footer>{footer}</footer>}
    </div>
  </div>;
}
/** Asks once in place, so destructive actions never need a pop-up. */
export function Confirm({ label, ask, onYes, icon }: { label: string; ask: string; onYes: () => void; icon?: ReactNode }) {
  const [on, setOn] = useState(false);
  useEffect(() => { if (!on) return; const t = setTimeout(() => setOn(false), 5000); return () => clearTimeout(t); }, [on]);
  return <Btn v="danger" icon={icon} onClick={() => { if (on) onYes(); setOn(!on); }}>{on ? ask : label}</Btn>;
}
