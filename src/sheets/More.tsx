import { useState } from 'react';
import { Check, ChevronDown, ChevronUp, Heart, Plus, ShoppingCart, Trash2, X } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useData, money } from '../ui/data';
import { db } from '../lib/db';
import { addGrocery, addStock, consume, deleteLocation, mutate, setSetting, uid } from '../lib/repo';
import { CATEGORIES, guessLocation } from '../lib/categories';
import { BUILT_IN, suggest } from '../lib/recipes';
import type { DateKind, Recipe } from '../lib/types';
import { Btn, Chip, Confirm, DateField, DatePill, Field, IconBtn, LOC_ICONS, LocIcon, Photo, Seg, SheetFrame, Stepper } from '../ui/kit';
import { celebrate, close, NO_FILTER, open, run, setFilter, toast, useUI, type InvFilter, type InvStatus } from '../ui/store';
import { PriceInput } from './Scanner';

export const useRecipes = () => useLiveQuery(async () => [...(await db.recipes.toArray()), ...BUILT_IN]) ?? BUILT_IN;
export const toggleFavorite = (favs: string[], id: string) => { const on = favs.includes(id); void setSetting('favorites', on ? favs.filter(x => x !== id) : [...favs, id]); toast(on ? 'Removed from favorites' : 'Saved to favorites', { tone: 'info' }); };

/** Checked groceries go into inventory in one tap; every field already has a sensible value. */
export function PutAway({ k }: { k: number }) {
  const { grocery, byId, locations, settings, locName } = useData();
  const [rows, setRows] = useState(() => grocery.filter(g => g.checked).map(g => { const p = byId.get(g.productId)?.p; return { g, qty: g.qty, price: g.price, expDate: '', expKind: 'best-by' as DateKind, loc: p?.locationId ?? guessLocation(g.category, locations.map(l => l.id)), photo: p?.photo ?? '' }; }));
  const [openId, setOpenId] = useState(''), [busy, setBusy] = useState(false);
  const set = (id: string, c: Partial<(typeof rows)[number]>) => setRows(rs => rs.map(r => (r.g.id === id ? { ...r, ...c } : r)));
  const sum = rows.reduce((s, r) => s + (r.price ?? 0) * r.qty, 0);
  const save = async () => {
    setBusy(true);
    const n = await run(mutate(async w => { for (const r of rows) { await addStock(w, { productId: byId.has(r.g.productId) ? r.g.productId : undefined, name: r.g.name, category: r.g.category, qty: r.qty, price: r.price, expDate: r.expDate, expKind: r.expKind, locationId: r.loc }); await w.del('grocery', r.g.id); } return rows.length; }), c => `${c} ${c === 1 ? 'item' : 'items'} put away`);
    setBusy(false); if (n) { celebrate(); close(k); }
  };
  return <SheetFrame k={k} title="Put groceries away" tall footer={<div className="stack">{sum > 0 && <div className="row between"><span>Total</span><b>{money(sum, settings.currency)}</b></div>}<Btn v="main" className="wide big" disabled={!rows.length || busy} onClick={save}>Add {rows.length} to inventory</Btn></div>}>
    <p className="muted">All set to go. Open an item only if you want to add a date or price.</p>
    {rows.map(r => <div className="traycard" key={r.g.id}><div className="trayrow"><button type="button" className="rowmain" aria-expanded={openId === r.g.id} onClick={() => setOpenId(openId === r.g.id ? '' : r.g.id)}><Photo src={r.photo} category={r.g.category} size={44} /><span className="grow"><b>{r.g.name}</b><small>{locName(r.loc)}{r.price !== null && ` · ${money(r.price, settings.currency)} each`}</small>{r.expDate && <DatePill lot={r} />}</span></button><Stepper small label={`quantity of ${r.g.name}`} min={1} value={r.qty} onChange={qty => set(r.g.id, { qty })} /></div>
      {openId === r.g.id && <div className="trayedit"><DateField compact date={r.expDate} kind={r.expKind} onChange={(expDate, expKind) => set(r.g.id, { expDate, expKind })} /><div className="chips">{locations.map(l => <Chip key={l.id} on={l.id === r.loc} onClick={() => set(r.g.id, { loc: l.id })}>{l.name}</Chip>)}</div>
        <div className="row"><PriceInput value={r.price} currency={settings.currency} onChange={price => set(r.g.id, { price })} /><Btn onClick={() => setRows(rs => rs.filter(x => x !== r))}>Skip</Btn></div></div>}</div>)}
  </SheetFrame>;
}

export function RecipeSheet({ k, id }: { k: number; id: string }) {
  const { items, lots, settings } = useData(), recipes = useRecipes(), r = recipes.find(x => x.id === id);
  const [cooked, setCooked] = useState<Set<string> | null>(null);
  if (!r) return <SheetFrame k={k} title="Recipe"><p className="muted pad center">This recipe was removed.</p></SheetFrame>;
  const [idea] = suggest([r], items.map(i => i.p), lots), fav = settings.favorites.includes(id), need = idea.missing.filter(m => !m.optional);
  const uses = [...new Map(idea.have.map(h => [h.product.id, h.product])).values()];
  const addMissing = async (list = idea.missing) => { await run(mutate(async w => { for (const m of list) await addGrocery(w, m.name.charAt(0).toUpperCase() + m.name.slice(1), 1, 'recipe'); }), `${list.length} added to your grocery list`); };
  const finish = async () => { await run(mutate(async w => { for (const p of cooked!) await consume(w, p, 1); }), 'Enjoy! Your inventory is up to date'); celebrate(); close(k); };
  return <SheetFrame k={k} title={r.name} tall action={<IconBtn label={fav ? 'Remove from favorites' : 'Save to favorites'} className={fav ? 'fav' : ''} aria-pressed={fav} onClick={() => toggleFavorite(settings.favorites, id)}><Heart size={20} fill={fav ? 'currentColor' : 'none'} /></IconBtn>}
    footer={cooked ? <div className="row"><Btn className="grow" onClick={() => setCooked(null)}>Back</Btn><Btn v="main" className="grow big" onClick={finish}>{cooked.size ? `Take off ${cooked.size}` : 'Done'}</Btn></div> : <Btn v="main" className="wide big" onClick={() => setCooked(new Set())}>I made this</Btn>}>
    {cooked ? <><p>Which did you finish? Tap those and one of each comes off your inventory. Leave the rest.</p>{uses.map(p => <button type="button" key={p.id} className="checkrow" aria-pressed={cooked.has(p.id)} onClick={() => { const n = new Set(cooked); n.has(p.id) ? n.delete(p.id) : n.add(p.id); setCooked(n); }}><span className={`tick ${cooked.has(p.id) ? 'on' : ''}`}><Check size={16} /></span>{p.name}</button>)}{!uses.length && <p className="muted">Nothing from your inventory matched this recipe.</p>}</> : <>
      <p className="muted">{r.minutes} minutes{idea.soon.length ? ` · uses up ${idea.soon.map(p => p.name).join(', ')}` : ''}</p>
      <h3>Ingredients</h3>
      <ul className="list">{r.ingredients.map(i => { const h = idea.have.find(x => x.ing === i), lot = h && lots.filter(l => l.productId === h.product.id && l.expDate).sort((a, b) => a.expDate.localeCompare(b.expDate))[0]; return <li key={i.name}><span className={`tick ${h ? 'on' : ''}`}>{h ? <Check size={16} /> : null}</span><span className="grow"><span className="cap">{i.name}</span>{i.optional && <span className="muted"> (optional)</span>}{h && <small>{h.product.name}</small>}</span>{lot && h.days !== null && h.days <= 7 ? <DatePill lot={lot} /> : !h && <IconBtn label={`Add ${i.name} to grocery list`} onClick={() => void addMissing([i])}><ShoppingCart size={18} /></IconBtn>}</li>; })}</ul>
      {need.length > 0 && <Btn className="wide" icon={<ShoppingCart size={18} />} onClick={() => void addMissing(need)}>Add {need.length} missing to grocery list</Btn>}
      <small className="muted">Oil, salt, pepper and water are assumed.</small>
      <h3>Steps</h3><ol className="steps">{r.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
      {r.custom && <div className="row"><Btn className="grow" onClick={() => open({ t: 'editRecipe', id })}>Edit</Btn><Btn v="danger" className="grow" icon={<Trash2 size={18} />} onClick={() => { close(k); void run(mutate(w => w.del('recipes', id)), 'Recipe deleted'); }}>Delete</Btn></div>}</>}
  </SheetFrame>;
}
export function EditRecipe({ k, id }: { k: number; id?: string }) {
  const { settings } = useData(), all = useRecipes(), cur = all.find(r => r.id === id && r.custom);
  const [name, setName] = useState(cur?.name ?? ''), [minutes, setMin] = useState(cur?.minutes ?? 20), [ings, setIngs] = useState(cur?.ingredients.map(i => i.name + (i.optional ? '?' : '')).join('\n') ?? ''), [steps, setSteps] = useState(cur?.steps.join('\n') ?? '');
  const lines = (s: string) => s.split('\n').map(x => x.trim()).filter(Boolean);
  const save = async () => {
    const list = lines(ings); if (!name.trim() || !list.length) return toast('Add a name and at least one ingredient.', { tone: 'bad' });
    const rid = cur?.id ?? uid(), row: Partial<Recipe> & Omit<Recipe, 'id' | 'createdAt' | 'updatedAt'> = { id: rid, createdAt: cur?.createdAt, name: name.trim(), minutes, custom: true, ingredients: list.map(s => (s.endsWith('?') ? { name: s.slice(0, -1).trim(), optional: true } : { name: s })).filter(i => i.name), steps: lines(steps) };
    const ok = await run(mutate(async w => { await w.put('recipes', row); return true; }), 'Recipe saved');
    if (ok) { if (!cur) await setSetting('favorites', [...settings.favorites, rid]); close(k); }
  };
  return <SheetFrame k={k} title={cur ? 'Edit recipe' : 'New recipe'} tall footer={<Btn v="main" className="wide big" onClick={save}>Save recipe</Btn>}>
    <Field label="Name">{i => <input id={i} value={name} autoFocus={!cur} onChange={e => setName(e.target.value)} />}</Field>
    <div className="row between"><b>Minutes</b><Stepper label="minutes" value={minutes} min={5} onChange={n => setMin(n > minutes ? minutes + 5 : Math.max(5, minutes - 5))} /></div>
    <Field label="Ingredients, one per line" hint="Just the food, like “chicken”. End with ? if it’s optional.">{i => <textarea id={i} rows={6} value={ings} onChange={e => setIngs(e.target.value)} />}</Field>
    <Field label="Steps, one per line">{i => <textarea id={i} rows={5} value={steps} onChange={e => setSteps(e.target.value)} />}</Field>
  </SheetFrame>;
}

export function Locations({ k }: { k: number }) {
  const { locations, lots } = useData(), [name, setName] = useState(''), [icon, setIcon] = useState('box'), [edit, setEdit] = useState('');
  const add = async () => { const n = name.trim(); if (!n) return; if (locations.some(l => l.name.toLowerCase() === n.toLowerCase())) return toast('You already have that location.', { tone: 'bad' }); await run(mutate(w => w.put('locations', { name: n, icon, order: Math.max(0, ...locations.map(l => l.order)) + 1 })), `${n} added`); setName(''); setIcon('box'); };
  const swap = (i: number, j: number) => run(mutate(async w => { const list = [...locations]; [list[i], list[j]] = [list[j], list[i]]; for (const [order, l] of list.entries()) if (l.order !== order) await w.patch('locations', l.id, { order }); }));
  const icons = (v: string, on: (s: string) => void) => <div className="chips wrap">{Object.keys(LOC_ICONS).map(n => <Chip key={n} on={v === n} aria-label={`${n} icon`} onClick={() => on(n)}><LocIcon icon={n} /></Chip>)}</div>;
  return <SheetFrame k={k} title="Storage locations" tall>
    <ul className="list">{locations.map((l, i) => { const n = lots.filter(x => x.locationId === l.id).length, to = locations.find(x => x.id !== l.id); return <li key={l.id} className="col"><div className="row wide"><span className="photo" style={{ width: 40, height: 40 }}><LocIcon icon={l.icon} /></span>
      {edit === l.id ? <input className="grow" aria-label="Location name" autoFocus defaultValue={l.name} onBlur={e => { const v = e.target.value.trim(); if (v && v !== l.name) void run(mutate(w => w.patch('locations', l.id, { name: v })), 'Renamed'); }} onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()} /> : <button type="button" className="rowmain" onClick={() => setEdit(l.id)}><span className="grow"><b>{l.name}</b><small>{n} {n === 1 ? 'batch' : 'batches'}. Tap to edit.</small></span></button>}
      <IconBtn label={`Move ${l.name} up`} disabled={!i} onClick={() => void swap(i, i - 1)}><ChevronUp size={18} /></IconBtn><IconBtn label={`Move ${l.name} down`} disabled={i === locations.length - 1} onClick={() => void swap(i, i + 1)}><ChevronDown size={18} /></IconBtn></div>
      {edit === l.id && <div className="stack wide">{icons(l.icon, icon => void run(mutate(w => w.patch('locations', l.id, { icon }))))}<div className="row"><Btn onClick={() => setEdit('')}>Done</Btn>{to && <Confirm label="Delete location" ask={n ? `Move ${n} to ${to.name}?` : 'Tap again to delete'} icon={<Trash2 size={18} />} onYes={() => void run(mutate(w => deleteLocation(w, l.id, to.id)), n ? `Deleted. Items moved to ${to.name}` : 'Location deleted')} />}</div></div>}</li>; })}</ul>
    <h3>Add a location</h3><form className="row" onSubmit={e => { e.preventDefault(); void add(); }}><input className="grow" aria-label="New location name" placeholder="e.g. Garage freezer" value={name} onChange={e => setName(e.target.value)} /><Btn v="main" type="submit" icon={<Plus size={18} />}>Add</Btn></form>{name && icons(icon, setIcon)}
  </SheetFrame>;
}
export function Filters({ k }: { k: number }) {
  const f = useUI(u => u.filter), { items } = useData(), cats = CATEGORIES.filter(c => items.some(i => i.p.category === c));
  return <SheetFrame k={k} title="Filter and sort" footer={<div className="row"><Btn className="grow" icon={<X size={18} />} onClick={() => setFilter(NO_FILTER)}>Clear</Btn><Btn v="main" className="grow big" onClick={() => close(k)}>Show items</Btn></div>}>
    <h3>Show</h3><Seg<InvStatus> label="Show" value={f.status} onChange={status => setFilter({ status })} options={[['all', 'All'], ['soon', 'Use soon'], ['low', 'Low'], ['out', 'Out']]} />
    <h3>Sort by</h3><div className="chips wrap">{([['name', 'Name'], ['date', 'Soonest date'], ['recent', 'Recently added'], ['qty', 'Lowest quantity']] as [InvFilter['sort'], string][]).map(([v, t]) => <Chip key={v} on={f.sort === v} onClick={() => setFilter({ sort: v })}>{t}</Chip>)}</div>
    <h3>Category</h3><div className="chips wrap"><Chip on={!f.cat} onClick={() => setFilter({ cat: '' })}>All</Chip>{cats.map(c => <Chip key={c} on={f.cat === c} onClick={() => setFilter({ cat: c })}>{c}</Chip>)}</div>
  </SheetFrame>;
}
