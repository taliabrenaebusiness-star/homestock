import { useEffect, useMemo, useState } from 'react';
import { Camera, ImagePlus, PackageOpen, Pencil, Plus, ScanBarcode, ShoppingCart, Trash2, Utensils } from 'lucide-react';
import { useData, money } from '../ui/data';
import { addGrocery, addStock, bump, consume, deleteProduct, findExisting, mutate, openOne, round, saveProduct, syncAuto } from '../lib/repo';
import { CATEGORIES, guessCategory, guessLocation, parseQuick, words } from '../lib/categories';
import { fmt, KIND_HELP, relative, today } from '../lib/dates';
import { normalizeBarcode } from '../lib/barcode';
import { shrink } from '../lib/lookup';
import { db } from '../lib/db';
import { unlockSound } from '../lib/camera';
import { Btn, Chip, Confirm, DateField, DatePill, Field, Photo, PhotoInput, SheetFrame, Stepper, Toggle } from '../ui/kit';
import { celebrate, close, open, run, toast } from '../ui/store';
import { PriceInput } from './Scanner';
import type { CatalogEntry, DateKind, Lot, Product } from '../lib/types';

/** The fastest path: type a name, press return. Everything else is optional. */
export function QuickAdd({ k, name: initial = '' }: { k: number; name?: string }) {
  const { locations, items, settings } = useData();
  const [text, setText] = useState(initial), [loc, setLoc] = useState(''), [date, setDate] = useState(''), [kind, setKind] = useState<DateKind>('best-by'), [price, setPrice] = useState<number | null>(null), [qtyOver, setQty] = useState<number | null>(null), [cat, setCat] = useState(''), [memory, setMemory] = useState<CatalogEntry[]>([]), [busy, setBusy] = useState(false), [added, setAdded] = useState<string[]>([]);
  useEffect(() => { void db.catalog.toArray().then(setMemory); }, []);
  const q = parseQuick(text), qty = qtyOver ?? q.qty, w0 = words(q.name);
  const names = useMemo(() => { const m = new Map<string, { name: string; brand: string; category: string; photo: string; locationId: string; at: number }>(); for (const x of [...memory, ...items.map(i => i.p)]) m.set(x.name.toLowerCase(), { ...x, at: x.updatedAt }); return [...m.values()].sort((a, b) => b.at - a.at); }, [memory, items]);
  const hits = names.filter(n => { if (!w0.length) return true; const hay = n.name.toLowerCase(); return w0.every(w => hay.includes(w)) && hay !== q.name.toLowerCase(); }).slice(0, 6);
  const known = names.find(n => n.name.toLowerCase() === q.name.toLowerCase());
  const category = cat || known?.category || guessCategory(q.name), locationId = loc || (known && locations.some(l => l.id === known.locationId) ? known.locationId : guessLocation(category, locations.map(l => l.id)));
  const have = items.find(i => i.p.name.toLowerCase() === q.name.toLowerCase())?.total ?? 0;
  const save = async (more: boolean) => {
    if (!q.name || busy) return; setBusy(true);
    const p = await run(mutate(w => addStock(w, { name: q.name, category, locationId, qty, expDate: date, expKind: kind, price })), r => `${r.name} added`);
    setBusy(false); if (!p) return;
    if (more) { setAdded([p.name, ...added]); setText(''); setDate(''); setPrice(null); setQty(null); setCat(''); setLoc(''); document.getElementById('quick-name')?.focus(); } else close(k);
  };
  return <SheetFrame k={k} title="Quick add" footer={<div className="row"><Btn className="grow" disabled={!q.name || busy} onClick={() => save(true)}>Add another</Btn><Btn v="main" className="grow big" disabled={!q.name || busy} onClick={() => save(false)}>Add{q.name ? ` ${qty}` : ''}</Btn></div>}>
    <form onSubmit={e => { e.preventDefault(); void save(true); }}><input id="quick-name" className="hero" autoFocus autoComplete="off" autoCapitalize="sentences" enterKeyHint="done" aria-label="What did you get?" placeholder="What did you get? Try “2 milk”" value={text} onChange={e => { setText(e.target.value); setQty(null); }} /></form>
    {added.length > 0 && !text && <p className="note">Added {added.slice(0, 3).join(', ')}{added.length > 3 ? ` and ${added.length - 3} more` : ''}.</p>}
    {hits.length > 0 && <div className="chips">{hits.map(h => <Chip key={h.name} onClick={() => { setText(q.qty > 1 ? `${q.qty} ${h.name}` : h.name); document.getElementById('quick-name')?.focus(); }}>{h.name}</Chip>)}</div>}
    {q.name && <div className="enter stack">
      {have > 0 && <p className="note">You have {have} at home. This is added as a new batch.</p>}
      <div className="row between"><b>How many</b><Stepper label="quantity" value={qty} min={1} onChange={setQty} /></div>
      <DateField compact date={date} kind={kind} onChange={(d, kd) => { setDate(d); setKind(kd); }} />
      <div className="chips">{locations.map(l => <Chip key={l.id} on={l.id === locationId} onClick={() => setLoc(l.id)}>{l.name}</Chip>)}</div>
      <div className="row"><select aria-label="Category" value={category} onChange={e => setCat(e.target.value)}>{CATEGORIES.map(c => <option key={c}>{c}</option>)}</select><PriceInput value={price} currency={settings.currency} onChange={setPrice} /></div>
    </div>}
    <div className="row"><Btn className="grow" icon={<ScanBarcode size={18} />} onClick={() => { unlockSound(); close(k); open({ t: 'scan', mode: 'add' }); }}>Scan instead</Btn><Btn className="grow" icon={<Pencil size={18} />} onClick={() => { close(k); open({ t: 'edit', name: q.name }); }}>Full details</Btn></div>
  </SheetFrame>;
}

export function ProductSheet({ k, id }: { k: number; id: string }) {
  const { byId, locName, settings } = useData(), it = byId.get(id);
  if (!it) return <SheetFrame k={k} title="Product"><p className="muted pad center">This product was removed.</p></SheetFrame>;
  const { p, lots, total, low } = it;
  const take = async (type: 'used' | 'wasted') => { const n = await run(mutate(w => consume(w, id, 1, { type })), type === 'used' ? `Used 1 ${p.name}` : `Threw away 1 ${p.name}`); if (n && total <= 1 && type === 'used') celebrate(); };
  return <SheetFrame k={k} title={p.name} tall footer={<div className="row"><Btn className="grow" disabled={!total} icon={<Trash2 size={18} />} onClick={() => take('wasted')}>Threw away 1</Btn><Btn v="main" className="grow big" disabled={!total} onClick={() => take('used')}>Used 1</Btn></div>}>
    <div className="prodhead"><Photo src={p.photo} category={p.category} size={92} /><div>{(p.brand || p.size) && <p>{[p.brand, p.size].filter(Boolean).join(' · ')}</p>}<p className="muted sm">{p.category} · usually in {locName(p.locationId)}</p>{low && <span className="pill d3">Low: restock below {p.minStock}</span>}</div></div>
    <div className="row between card flat"><div><b className="num">{total}</b> <span className="muted">at home</span></div><div className="row"><Btn onClick={() => void run(mutate(w => bump(w, id)))} icon={<Plus size={18} />}>1 more</Btn><Btn icon={<ShoppingCart size={18} />} onClick={() => void run(mutate(w => addGrocery(w, p.name)), `${p.name} is on your list`)}>Buy</Btn></div></div>
    <div className="row between"><h3>Batches</h3><Btn icon={<Plus size={18} />} onClick={() => open({ t: 'lot', productId: id })}>New batch</Btn></div>
    {!lots.length && <p className="muted">None at home. Add a batch when you buy more.</p>}
    <ul className="list">{lots.map(l => <li key={l.id}><button type="button" className="rowmain" onClick={() => open({ t: 'lot', id: l.id, productId: id })}><b className="num sm">{l.qty}</b><span className="grow"><span>{l.expDate ? <DatePill lot={l} /> : <span className="muted">No date</span>}</span><small>{[locName(l.locationId), l.openedDate && `opened ${relative(l.openedDate)}`, l.preparedDate && `made ${relative(l.preparedDate)}`, l.purchaseDate && `bought ${fmt(l.purchaseDate)}`, l.price !== null && money(l.price, settings.currency)].filter(Boolean).join(' · ')}</small></span></button>
      {!l.openedDate && <Btn icon={<PackageOpen size={18} />} onClick={() => void run(mutate(w => openOne(w, l.id)), 'Marked 1 as opened today')}>Open 1</Btn>}</li>)}</ul>
    <div className="row between"><div><b>Restock when below</b><small className="block muted">0 means don’t track</small></div><Stepper label="restock level" value={p.minStock} onChange={minStock => void run(mutate(w => saveProduct(w, { ...p, minStock })))} /></div>
    {p.notes && <div className="card flat"><b>Notes</b><p className="pre">{p.notes}</p></div>}
    {p.barcode && <p className="muted sm">Barcode {p.barcode}</p>}
    <div className="row"><Btn className="grow" icon={<Pencil size={18} />} onClick={() => open({ t: 'edit', id })}>Edit details</Btn><Btn v="danger" className="grow" icon={<Trash2 size={18} />} onClick={async () => { close(k); await run(mutate(w => deleteProduct(w, id)), `${p.name} deleted`); }}>Delete</Btn></div>
  </SheetFrame>;
}

export function EditProduct({ k, id, name = '' }: { k: number; id?: string; name?: string }) {
  const { byId, locations, settings } = useData(), cur = id ? byId.get(id)?.p : undefined;
  const [f, setF] = useState<Omit<Product, 'id' | 'createdAt' | 'updatedAt'>>(() => cur ?? { name, brand: '', category: name ? guessCategory(name) : 'Other', size: '', barcode: '', photo: '', locationId: guessLocation(name ? guessCategory(name) : 'Other', locations.map(l => l.id)), minStock: 0, notes: '' });
  const [qty, setQty] = useState(1), [d, setD] = useState<{ expDate: string; expKind: DateKind; purchaseDate: string; preparedDate: string; price: number | null }>({ expDate: '', expKind: 'best-by', purchaseDate: today(), preparedDate: '', price: null }), [touched, setTouched] = useState(false), [busy, setBusy] = useState(false);
  const set = (c: Partial<typeof f>) => setF({ ...f, ...c });
  const photo = async (file: File) => { try { set({ photo: await shrink(file) }); } catch { toast('That photo couldn’t be opened.', { tone: 'bad' }); } };
  const save = async () => {
    if (!f.name.trim()) return setTouched(true);
    const barcode = f.barcode.trim() ? normalizeBarcode(f.barcode) : '';
    if (barcode === null) return toast('That barcode number isn’t valid. Fix it or leave it blank.', { tone: 'bad' });
    const clash = barcode && (await db.products.where('barcode').equals(barcode).first());
    if (clash && clash.id !== id && id) return toast(`${clash.name} already uses that barcode.`, { tone: 'bad' });
    setBusy(true); const v = { ...f, name: f.name.trim(), barcode };
    const ok = cur ? await run(mutate(async w => { await saveProduct(w, { ...cur, ...v }); return true; }), 'Changes saved')
      : await run(mutate(async w => { const had = await findExisting(v), p = await addStock(w, { ...v, ...d, qty }); if (!had || v.minStock || v.notes) await saveProduct(w, { ...p, minStock: v.minStock || p.minStock, notes: v.notes || p.notes }); return p; }), p => `${p.name} added`);
    setBusy(false); if (ok) close(k);
  };
  return <SheetFrame k={k} title={cur ? 'Edit product' : 'New product'} tall footer={<Btn v="main" className="wide big" disabled={busy} onClick={save}>{cur ? 'Save changes' : 'Add to inventory'}</Btn>}>
    <div className="prodhead"><Photo src={f.photo} category={f.category} size={92} /><div className="stack sm"><PhotoInput capture onFile={photo}><Camera size={18} />Take photo</PhotoInput><PhotoInput onFile={photo}><ImagePlus size={18} />Choose photo</PhotoInput>{f.photo && <button type="button" className="link" onClick={() => set({ photo: '' })}>Remove photo</button>}</div></div>
    <Field label="Name" hint={touched && !f.name.trim() ? 'Give it a name first' : undefined}>{i => <input id={i} value={f.name} autoFocus={!cur && !name} aria-invalid={touched && !f.name.trim()} onChange={e => set({ name: e.target.value })} onBlur={() => !cur && f.category === 'Other' && f.name && (c => set({ category: c, locationId: guessLocation(c, locations.map(l => l.id)) }))(guessCategory(f.name))} />}</Field>
    <div className="two"><Field label="Brand">{i => <input id={i} value={f.brand} onChange={e => set({ brand: e.target.value })} />}</Field><Field label="Package size">{i => <input id={i} placeholder="e.g. 16 oz" value={f.size} onChange={e => set({ size: e.target.value })} />}</Field></div>
    <div className="two"><Field label="Category">{i => <select id={i} value={f.category} onChange={e => set({ category: e.target.value })}>{CATEGORIES.map(c => <option key={c}>{c}</option>)}</select>}</Field><Field label="Usual location">{i => <select id={i} value={f.locationId} onChange={e => set({ locationId: e.target.value })}>{locations.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select>}</Field></div>
    {!cur && <><div className="row between"><b>Quantity</b><Stepper label="quantity" value={qty} min={1} onChange={setQty} /></div>
      <DateField date={d.expDate} kind={d.expKind} onChange={(expDate, expKind) => setD({ ...d, expDate, expKind })} />
      <div className="two"><Field label="Purchased">{i => <input id={i} type="date" value={d.purchaseDate} onChange={e => setD({ ...d, purchaseDate: e.target.value })} />}</Field><Field label="Prepared (homemade)">{i => <input id={i} type="date" value={d.preparedDate} onChange={e => setD({ ...d, preparedDate: e.target.value })} />}</Field></div>
      <Field label={`Price each (${settings.currency})`}>{i => <PriceInput id={i} value={d.price} currency={settings.currency} onChange={price => setD(x => ({ ...x, price }))} />}</Field></>}
    <div className="row between"><div><b>Restock when below</b><small className="block muted">Goes on your grocery list by itself</small></div><Stepper label="restock level" value={f.minStock} onChange={minStock => set({ minStock })} /></div>
    <Field label="Barcode">{i => <input id={i} inputMode="numeric" value={f.barcode} onChange={e => set({ barcode: e.target.value.replace(/\D/g, '') })} />}</Field>
    <Field label="Notes">{i => <textarea id={i} rows={3} value={f.notes} onChange={e => set({ notes: e.target.value })} />}</Field>
  </SheetFrame>;
}

const DAYS: [number, string][] = [[0, 'Same day'], [1, '1 day before'], [3, '3 days'], [7, '1 week'], [14, '2 weeks'], [30, '1 month']];
export const RemindChips = ({ value, onChange, disabled }: { value: number[]; onChange: (v: number[]) => void; disabled?: boolean }) => <div className="chips wrap">{DAYS.map(([n, t]) => <Chip key={n} disabled={disabled} on={value.includes(n)} onClick={() => onChange(value.includes(n) ? value.filter(x => x !== n) : [...value, n].sort((a, b) => a - b))}>{t}</Chip>)}</div>;

/** One batch: its own quantity, place, dates, price and reminders. */
export function LotSheet({ k, id, productId }: { k: number; id?: string; productId: string }) {
  const { byId, locations, settings } = useData(), it = byId.get(productId), cur = it?.lots.find(l => l.id === id);
  const [f, setF] = useState<Omit<Lot, 'id' | 'createdAt' | 'updatedAt'>>(() => cur ?? { productId, locationId: it?.p.locationId ?? locations[0].id, qty: 1, purchaseDate: today(), openedDate: '', preparedDate: '', expDate: '', expKind: 'best-by', price: null, remind: null }), [qtyText, setQtyText] = useState(String(f.qty));
  const set = (c: Partial<typeof f>) => setF(x => ({ ...x, ...c }));
  if (!it || (id && !cur)) return <SheetFrame k={k} title="Batch"><p className="muted pad center">This batch has been used up.</p></SheetFrame>;
  const save = async () => {
    const qty = round(parseFloat(qtyText.replace(',', '.')));
    if (!(qty > 0)) return toast('Enter a quantity above 0.', { tone: 'bad' });
    const ok = await run(mutate(async w => {
      if (cur) {
        await w.put('lots', { ...cur, ...f, qty });
        if (qty !== cur.qty) await w.put('events', { type: 'adjust', productId, name: it.p.name, category: it.p.category, qty: round(qty - cur.qty), price: null, at: Date.now() });
        await syncAuto(w, productId);
      } else { await addStock(w, { ...f, name: it.p.name, qty }); if (f.remind) { const l = (await db.lots.where('productId').equals(productId).sortBy('createdAt')).at(-1); if (l) await w.patch('lots', l.id, { remind: f.remind }); } }
      return true;
    }), 'Batch saved');
    if (ok) close(k);
  };
  const gone = async (type: 'used' | 'wasted') => { close(k); await run(mutate(w => consume(w, productId, cur!.qty, { lotId: cur!.id, type })), type === 'used' ? 'Batch used up' : 'Batch thrown away'); if (type === 'used') celebrate(); };
  return <SheetFrame k={k} title={cur ? `${it.p.name} batch` : `New batch of ${it.p.name}`} tall footer={<Btn v="main" className="wide big" onClick={save}>Save batch</Btn>}>
    <DateField date={f.expDate} kind={f.expKind} onChange={(expDate, expKind) => set({ expDate, expKind })} />
    <div className="two"><Field label="Quantity">{i => <input id={i} inputMode="decimal" value={qtyText} onChange={e => setQtyText(e.target.value)} />}</Field><Field label="Location">{i => <select id={i} value={f.locationId} onChange={e => set({ locationId: e.target.value })}>{locations.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select>}</Field></div>
    <div className="two"><Field label="Purchased">{i => <input id={i} type="date" value={f.purchaseDate} onChange={e => set({ purchaseDate: e.target.value })} />}</Field><Field label="Opened">{i => <input id={i} type="date" value={f.openedDate} onChange={e => set({ openedDate: e.target.value })} />}</Field></div>
    <div className="two"><Field label="Prepared">{i => <input id={i} type="date" value={f.preparedDate} onChange={e => set({ preparedDate: e.target.value })} />}</Field><Field label={`Price each (${settings.currency})`}>{i => <PriceInput id={i} value={f.price} currency={settings.currency} onChange={price => set({ price })} />}</Field></div>
    <Toggle label="Custom reminders for this batch" hint={f.remind ? undefined : 'Using your usual reminder days'} on={!!f.remind} onChange={on => set({ remind: on ? settings.remindDays : null })} />
    {f.remind && <RemindChips value={f.remind} onChange={remind => set({ remind })} />}
    <small className="muted">{KIND_HELP[f.expKind]}</small>
    {cur && <div className="row"><Btn className="grow" icon={<Utensils size={18} />} onClick={() => gone('used')}>Used all</Btn><Confirm label="Threw it away" ask="Tap again to confirm" icon={<Trash2 size={18} />} onYes={() => void gone('wasted')} /></div>}
  </SheetFrame>;
}
