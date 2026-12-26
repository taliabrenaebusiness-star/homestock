import { useMemo, useState } from 'react';
import { Bell, CalendarPlus, ChartColumn, Check, ChefHat, ChevronRight, CircleAlert, Clock, Heart, Leaf, MapPin, PackageMinus, PackageOpen, Plus, ScanBarcode, Search, Settings as Cog, ShoppingCart, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useData, type Item, money } from '../ui/data';
import { db } from '../lib/db';
import { addGrocery, bump, consume, mutate, removeGrocery, round, syncAuto } from '../lib/repo';
import { CATEGORIES, parseQuick, sameName, words } from '../lib/categories';
import { bucketOf, daysUntil, type Bucket } from '../lib/dates';
import { suggest } from '../lib/recipes';
import { acknowledge, dueReminders, toIcs } from '../lib/reminders';
import { deliver } from '../lib/backup';
import { unlockSound } from '../lib/camera';
import { Btn, Chip, DatePill, Empty, IconBtn, LocIcon, Photo, Seg, Stepper, Verse } from '../ui/kit';
import { celebrate, go, NO_FILTER, open, run, setFilter, toast, useUI, type InvFilter } from '../ui/store';
import { toggleFavorite, useRecipes } from '../sheets/More';
import type { GroceryItem, Lot, Product } from '../lib/types';

export const scan = (mode: 'add' | 'use') => { unlockSound(); open({ t: 'scan', mode }); };
const plural = (n: number, s: string) => `${n} ${s}${n === 1 ? '' : 's'}`;

export function Home() {
  const { items, lots, grocery, settings, tray } = useData(), h = new Date().getHours();
  const units = round(items.reduce((s, i) => s + i.total, 0)), low = items.filter(i => i.low).length, list = grocery.filter(g => !g.checked).length;
  const soon = lots.filter(l => l.expDate && daysUntil(l.expDate) <= 7).sort((a, b) => a.expDate.localeCompare(b.expDate)), past = soon.filter(l => daysUntil(l.expDate) < 0).length;
  const recent = [...items].filter(i => i.lots.length).sort((a, b) => Math.max(...b.lots.map(l => l.createdAt)) - Math.max(...a.lots.map(l => l.createdAt))).slice(0, 8);
  const due = dueReminders(lots, items.map(i => i.p), settings), by = new Map(items.map(i => [i.p.id, i.p]));
  const nag = items.length >= 10 && Date.now() - settings.lastExport > 30 * 864e5;
  return <main className="page">
    <header className="top"><div><p className="muted">{new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</p><h1>{h < 5 ? 'Hello' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'}{settings.name && `, ${settings.name}`}</h1></div><div className="row"><IconBtn label="Insights" onClick={() => go('insights')}><ChartColumn size={21} /></IconBtn><IconBtn label="Settings" onClick={() => go('settings')}><Cog size={21} /></IconBtn></div></header>
    <Verse />
    {tray.length > 0 && <button type="button" className="banner" onClick={() => scan('add')}><ScanBarcode size={20} /><span className="grow"><b>{plural(tray.length, 'scanned item')} waiting</b><small>Finish saving your haul</small></span><ChevronRight size={18} /></button>}
    <section className="quick"><button type="button" className="scanhero" onClick={() => scan('add')}><ScanBarcode size={34} strokeWidth={1.8} /><span><b>Scan groceries</b><small>One after another, save once</small></span></button>
      <button type="button" className="quickbtn" onClick={() => open({ t: 'quick' })}><Plus size={22} /><b>Quick add</b></button><button type="button" className="quickbtn" onClick={() => scan('use')}><PackageMinus size={22} /><b>Scan to use up</b></button></section>
    <section className="stats">
      <button type="button" onClick={() => { setFilter(NO_FILTER); go('inventory'); }}><b className="num">{units}</b><span>Items at home</span></button>
      <button type="button" className={soon.length ? 'warm' : ''} onClick={() => go('usefirst')}><b className="num">{soon.length}</b><span>To use soon</span></button>
      <button type="button" className={low ? 'amber' : ''} onClick={() => { setFilter({ ...NO_FILTER, status: 'low' }); go('inventory'); }}><b className="num">{low}</b><span>Running low</span></button>
      <button type="button" onClick={() => go('grocery')}><b className="num">{list}</b><span>On grocery list</span></button>
    </section>
    {due.length > 0 && <div className="banner" role="status"><Bell size={20} /><span className="grow"><b>{due.length === 1 ? `Reminder: ${due[0].product.name}` : `${due.length} date reminders`}</b><small>{due.slice(0, 3).map(d => d.product.name).join(', ')}</small></span><Btn onClick={() => go('usefirst')}>See</Btn><IconBtn label="Dismiss reminders" onClick={() => void acknowledge(due)}><X size={18} /></IconBtn></div>}
    {soon.length > 0 && <section><div className="sechead"><h2>Use first</h2><button type="button" className="link" onClick={() => go('usefirst')}>See all{past ? ` (${past} past date)` : ''}</button></div><ul className="list card">{soon.slice(0, 3).map(l => <UseRow key={l.id} l={l} p={by.get(l.productId)!} />)}</ul></section>}
    {recent.length > 0 ? <section><div className="sechead"><h2>Recently added</h2></div><div className="hscroll">{recent.map(({ p, total }) => <button type="button" key={p.id} className="recent" onClick={() => open({ t: 'product', id: p.id })}><Photo src={p.photo} category={p.category} size={84} /><b>{p.name}</b><small>{total} at home</small></button>)}</div></section>
      : <Empty icon={<Leaf size={28} />} title="Let’s stock your home" body="Scan a few things from the fridge. It takes a couple of seconds each."><Btn v="main" onClick={() => scan('add')}>Scan your first item</Btn></Empty>}
    {nag && <button type="button" className="banner" onClick={() => go('settings')}><CircleAlert size={20} /><span className="grow"><b>Keep a copy of your inventory</b><small>It lives only on this device. Save a backup file.</small></span><ChevronRight size={18} /></button>}
  </main>;
}
function UseRow({ l, p, full }: { l: Lot; p: Product; full?: boolean }) {
  const { locName } = useData(), [leaving, setLeaving] = useState(false);
  if (!p) return null;
  const take = async (type: 'used' | 'wasted', all = false) => { const last = all || l.qty <= 1; if (last) { setLeaving(true); await new Promise(r => setTimeout(r, 220)); } const n = await run(mutate(w => consume(w, p.id, all ? l.qty : 1, { lotId: l.id, type })), x => (type === 'used' ? `Used ${x} ${p.name}` : `Threw away ${x} ${p.name}`)); if (n && last && type === 'used') celebrate(); setLeaving(false); };
  return <li className={`${full ? 'col' : ''} ${leaving ? 'leaving' : ''}`}><div className="row wide"><button type="button" className="rowmain" onClick={() => open({ t: 'product', id: p.id })}><Photo src={p.photo} category={p.category} size={46} /><span className="grow"><b>{p.name}</b><DatePill lot={l} /><small>{l.qty} in {locName(l.locationId)}{l.openedDate && ', opened'}</small></span></button><Btn v={full ? 'main' : 'soft'} icon={<Check size={18} />} aria-label={`Used 1 ${p.name}`} onClick={() => take('used')}>Used{l.qty > 1 ? ' 1' : ''}</Btn></div>
    {full && <div className="chips"><Chip onClick={() => take('wasted', l.qty <= 1)}><Trash2 size={15} />Threw away{l.qty > 1 ? ' 1' : ''}</Chip><Chip onClick={() => open({ t: 'lot', id: l.id, productId: p.id })}>Change date</Chip>{l.qty > 1 && <Chip onClick={() => take('used', true)}>Used all {l.qty}</Chip>}{l.qty > 1 && <Chip onClick={() => take('wasted', true)}>Threw away all</Chip>}<Chip onClick={() => void run(mutate(async w => { await w.del('lots', l.id); await syncAuto(w, p.id); }), 'Removed')}>Remove</Chip></div>}</li>;
}

const GROUPS: [Bucket, string, string][] = [['past', 'Past their date', 'Check these today. Don’t rely on looks or smell for a use-by date.'], ['today', 'Due today', ''], ['d3', 'Within 3 days', ''], ['d7', 'Within 7 days', ''], ['d30', 'Within 30 days', '']];
export function UseFirst() {
  const { items, lots, settings } = useData(), by = new Map(items.map(i => [i.p.id, i.p]));
  const groups = GROUPS.map(([b, t, d]) => ({ b, t, d, rows: lots.filter(l => l.expDate && bucketOf(l.expDate) === b).sort((x, y) => x.expDate.localeCompare(y.expDate)) })), any = groups.some(g => g.rows.length);
  const cal = async () => { const { text, count } = toIcs(lots, items.map(i => i.p), settings.remindDays); if (!count) return toast('Nothing with an upcoming date yet.', { tone: 'info' }); const r = await deliver('provision-reminders.ics', 'text/calendar', text); if (r !== 'cancelled') toast(`${plural(count, 'reminder')} ready. Open the file to add ${count === 1 ? 'it' : 'them'} to Calendar.`, { tone: 'info' }); };
  return <main className="page"><header className="top"><div><h1>Use first</h1><p className="muted">Oldest dates on top.</p></div>{any && <Btn icon={<CalendarPlus size={18} />} onClick={cal}>Add to Calendar</Btn>}</header>
    {any && <div className="meter" aria-hidden>{groups.map(g => g.rows.length > 0 && <i key={g.b} className={g.b} style={{ flex: g.rows.length }} />)}</div>}
    {groups.filter(g => g.rows.length).map(g => <section key={g.b}><div className="sechead"><h2 className={`bucket ${g.b}`}><i />{g.t}</h2><span className="count">{g.rows.length}</span></div>{g.d && <p className="muted sm">{g.d}</p>}<ul className="list card">{g.rows.map(l => <UseRow full key={l.id} l={l} p={by.get(l.productId)!} />)}</ul></section>)}
    {!any && <Empty icon={<Leaf size={28} />} title="Nothing needs using up" body="Items with a date in the next 30 days show here." />}
    <p className="note">Dates come from packages or from you. They help you plan and are not a food safety guarantee. Best-by is about quality; use-by is the stricter date.</p></main>;
}

function match(i: Item, f: InvFilter) {
  if (f.loc && !(i.lots.length ? i.lots.some(l => l.locationId === f.loc) : i.p.locationId === f.loc)) return false;
  if (f.cat && i.p.category !== f.cat) return false;
  if (f.status === 'low' && !i.low) return false;
  if (f.status === 'out' && i.total) return false;
  if (f.status === 'soon' && !(i.next && daysUntil(i.next.expDate) <= 7)) return false;
  const hay = `${i.p.name} ${i.p.brand} ${i.p.category} ${i.p.barcode} ${i.p.notes}`.toLowerCase();
  return f.q.toLowerCase().split(/\s+/).every(w => hay.includes(w));
}
export function Inventory() {
  const { items, locations, lots } = useData(), f = useUI(u => u.filter);
  const inLoc = (i: Item) => (f.loc ? round(i.lots.filter(l => l.locationId === f.loc).reduce((s, l) => s + l.qty, 0)) : i.total);
  const rows = useMemo(() => items.filter(i => match(i, f)).sort((a, b) => (f.sort === 'date' ? (a.next?.expDate ?? '9999').localeCompare(b.next?.expDate ?? '9999') : f.sort === 'recent' ? b.p.createdAt - a.p.createdAt : f.sort === 'qty' ? a.total - b.total : +!a.total - +!b.total) || a.p.name.localeCompare(b.p.name)), [items, f]);
  const [cap, setCap] = useState(80), n = +(f.status !== 'all') + +!!f.cat + +(f.sort !== 'name');
  return <main className="page"><header className="top"><h1>Inventory</h1><Btn icon={<Plus size={18} />} onClick={() => open({ t: 'quick' })}>Add</Btn></header>
    <div className="row"><div className="search"><Search size={18} aria-hidden /><input type="search" aria-label="Search inventory" placeholder="Search name, brand, notes" value={f.q} onChange={e => setFilter({ q: e.target.value })} /></div><IconBtn label={`Filter and sort${n ? `, ${n} active` : ''}`} className={n ? 'dot' : ''} onClick={() => open({ t: 'filters' })}><SlidersHorizontal size={20} /></IconBtn></div>
    <div className="chips bleed"><Chip on={!f.loc} onClick={() => setFilter({ loc: '' })}>Everywhere</Chip>{locations.map(l => { const c = new Set(lots.filter(x => x.locationId === l.id).map(x => x.productId)).size; return <Chip key={l.id} on={f.loc === l.id} onClick={() => setFilter({ loc: f.loc === l.id ? '' : l.id })}><LocIcon icon={l.icon} size={16} />{l.name}{c > 0 && <small>{c}</small>}</Chip>; })}<Chip onClick={() => open({ t: 'locations' })}><MapPin size={16} />Edit locations</Chip></div>
    {n > 0 && <div className="row between"><small className="muted">{[f.status !== 'all' && { low: 'Running low', soon: 'Use soon', out: 'Out of stock' }[f.status], f.cat, f.sort !== 'name' && `Sorted by ${{ date: 'date', recent: 'recently added', qty: 'quantity' }[f.sort]}`].filter(Boolean).join(' · ')}</small><button type="button" className="link" onClick={() => setFilter({ ...NO_FILTER, q: f.q, loc: f.loc })}>Clear</button></div>}
    {rows.length > 0 && <ul className="list card">{rows.slice(0, cap).map(i => <InvRow key={i.p.id} i={i} qty={inLoc(i)} loc={f.loc} />)}</ul>}
    {rows.length > cap && <Btn className="wide" onClick={() => setCap(cap + 80)}>Show more</Btn>}
    {!rows.length && (items.length ? <Empty icon={<Search size={28} />} title="Nothing matches" body={f.q ? `No “${f.q}” here.` : 'Try another location or filter.'}>{f.q && <Btn v="main" onClick={() => open({ t: 'quick', name: f.q })}>Add “{f.q}”</Btn>}<Btn onClick={() => setFilter(NO_FILTER)}>Show everything</Btn></Empty>
      : <Empty icon={<PackageOpen size={28} />} title="Your shelves are empty" body="Scan a barcode or type a name to begin."><Btn v="main" onClick={() => scan('add')}>Scan items</Btn><Btn onClick={() => open({ t: 'quick' })}>Quick add</Btn></Empty>)}
  </main>;
}
function InvRow({ i, qty, loc }: { i: Item; qty: number; loc: string }) {
  const { locName } = useData(), { p } = i, places = [...new Set(i.lots.map(l => locName(l.locationId)))];
  return <li className={i.total ? '' : 'dim'}><button type="button" className="rowmain" onClick={() => open({ t: 'product', id: p.id })}><Photo src={p.photo} category={p.category} /><span className="grow"><b>{p.name}</b><small>{[p.brand, p.size, places.join(', ') || locName(p.locationId)].filter(Boolean).join(' · ')}</small><span className="pills">{i.next && <DatePill lot={i.next} />}{!i.total ? <span className="pill later">Out</span> : i.low && <span className="pill d3">Low</span>}</span></span></button>
    <div className="stepper small" role="group" aria-label={`Quantity of ${p.name}`}><button type="button" aria-label={`Used 1 ${p.name}`} disabled={!qty} onClick={() => void run(mutate(w => consume(w, p.id, 1, { locationId: loc || undefined })), `Used 1 ${p.name}`)}><span aria-hidden>−</span></button><span key={qty} className="pop">{qty}</span><button type="button" aria-label={`Add 1 ${p.name}`} onClick={() => void run(mutate(w => bump(w, p.id)))}><span aria-hidden>+</span></button></div></li>;
}

export function Grocery() {
  const { grocery, items, settings } = useData(), [text, setText] = useState('');
  const events = useLiveQuery(() => db.events.where('type').equals('purchase').toArray()) ?? [];
  const todo = grocery.filter(g => !g.checked), done = grocery.filter(g => g.checked), q = parseQuick(text), w0 = words(q.name);
  const home = (name: string, id = '') => items.find(i => i.p.id === id || sameName(i.p.name, name))?.total ?? 0;
  const often = useMemo(() => { const m = new Map<string, { name: string; n: number }>(); for (const e of events) { const k = e.name.toLowerCase(), c = m.get(k); c ? c.n++ : m.set(k, { name: e.name, n: 1 }); } return [...m.values()].sort((a, b) => b.n - a.n).filter(x => !grocery.some(g => sameName(g.name, x.name))); }, [events, grocery]);
  const sugg = (w0.length ? [...often, ...items.map(i => ({ name: i.p.name, n: 0 }))].filter((x, i, a) => a.findIndex(y => y.name === x.name) === i && w0.every(w => x.name.toLowerCase().includes(w))) : often).slice(0, 8);
  const near = q.name ? items.filter(i => i.total > 0 && w0.length && w0.every(w => words(i.p.name).includes(w))) : [];
  const add = async (name = q.name, qty = q.qty) => { if (!name) return; const have = home(name); setText(''); await run(mutate(w => addGrocery(w, name, qty)), g => (have ? `${g.name} added. You have ${have} at home` : `${g.name} added`)); };
  const check = async (g: GroceryItem) => { await run(mutate(w => w.patch('grocery', g.id, { checked: !g.checked }))); if (!g.checked && todo.length === 1) celebrate(); };
  const est = todo.concat(done).reduce((s, g) => s + (g.price ?? 0) * g.qty, 0), cats = CATEGORIES.filter(c => todo.some(g => g.category === c));
  const row = (g: GroceryItem) => { const n = home(g.name, g.productId); return <li key={g.id} className={g.checked ? 'done' : ''}><button type="button" className="rowmain" role="checkbox" aria-checked={g.checked} onClick={() => void check(g)}><span className={`tick big ${g.checked ? 'on' : ''}`}><Check size={20} strokeWidth={3} /></span><span className="grow"><b>{g.name}</b>{!g.checked && <small>{[g.source === 'auto' ? 'Running low' : g.source === 'recipe' ? 'For a recipe' : '', g.price !== null && `about ${money(g.price * g.qty, settings.currency)}`].filter(Boolean).join(' · ')}</small>}{!g.checked && n > 0 && <span className="pill d3">{n} at home</span>}</span></button>{!g.checked && <Stepper small label={`quantity of ${g.name}`} value={g.qty} min={1} onChange={qty => void run(mutate(w => w.patch('grocery', g.id, { qty })))} />}<IconBtn label={`Remove ${g.name}`} onClick={() => void run(mutate(w => removeGrocery(w, g.id)), `${g.name} removed`)}><X size={18} /></IconBtn></li>; };
  return <main className="page"><header className="top"><div><h1>Groceries</h1><p className="muted">{todo.length ? `${todo.length} to get` : 'All done'}{est > 0 && `, about ${money(est, settings.currency)}`}</p></div></header>
    <form className="row" onSubmit={e => { e.preventDefault(); void add(); }}><div className="search"><Plus size={18} aria-hidden /><input aria-label="Add to grocery list" placeholder="Add an item, like “3 lemons”" autoComplete="off" enterKeyHint="done" value={text} onChange={e => setText(e.target.value)} /></div><Btn v="main" type="submit" disabled={!q.name}>Add</Btn></form>
    {near.length > 0 && <p className="warn" role="status"><CircleAlert size={18} />You already have {near.slice(0, 2).map(i => `${i.total} ${i.p.name}`).join(' and ')} at home.</p>}
    {sugg.length > 0 && <div><small className="muted">{q.name ? 'Suggestions' : 'You buy these often'}</small><div className="chips bleed">{sugg.map(s => <Chip key={s.name} onClick={() => void add(s.name, q.name ? q.qty : 1)}><Plus size={15} />{s.name}</Chip>)}</div></div>}
    {done.length > 0 && <button type="button" className="banner main" onClick={() => open({ t: 'putaway' })}><PackageOpen size={22} /><span className="grow"><b>Put away {plural(done.length, 'item')}</b><small>Adds them to your inventory</small></span><ChevronRight size={18} /></button>}
    {cats.map(c => <section key={c}><div className="sechead"><h2>{c}</h2></div><ul className="list card">{todo.filter(g => g.category === c).map(row)}</ul></section>)}
    {done.length > 0 && <section><div className="sechead"><h2>In your cart</h2><button type="button" className="link" onClick={() => void run(mutate(async w => { for (const g of done) await w.del('grocery', g.id); }), 'Cleared checked items')}>Clear</button></div><ul className="list card">{done.map(row)}</ul></section>}
    {!grocery.length && <Empty icon={<ShoppingCart size={28} />} title="Your list is clear" body="Type above, or set a restock level on a product and it will appear here when you run low." />}
  </main>;
}
export function Meals() {
  const { items, lots, settings } = useData(), recipes = useRecipes(), [tab, setTab] = useState<'now' | 'fav' | 'all'>('now'), [q, setQ] = useState('');
  const ideas = useMemo(() => suggest(recipes, items.map(i => i.p), lots), [recipes, items, lots]);
  const need = (i: (typeof ideas)[number]) => i.missing.filter(m => !m.optional).length;
  const show = ideas.filter(i => (tab === 'fav' ? settings.favorites.includes(i.recipe.id) : tab === 'all' || (i.have.some(h => !h.ing.optional) && need(i) <= 2)) && (tab !== 'all' || !q || `${i.recipe.name} ${i.recipe.ingredients.map(x => x.name).join(' ')}`.toLowerCase().includes(q.toLowerCase())));
  return <main className="page"><header className="top"><div><h1>Meals</h1><p className="muted">Ideas that use what’s due first.</p></div><Btn icon={<Plus size={18} />} onClick={() => open({ t: 'editRecipe' })}>Recipe</Btn></header>
    <Seg label="Recipes" value={tab} onChange={setTab} options={[['now', 'For you'], ['fav', 'Favorites'], ['all', 'All']]} />
    {tab === 'all' && <div className="search"><Search size={18} aria-hidden /><input type="search" aria-label="Search recipes" placeholder="Search meal or ingredient" value={q} onChange={e => setQ(e.target.value)} /></div>}
    {show.slice(0, tab === 'now' ? 12 : 200).map(i => { const miss = i.missing.filter(m => !m.optional), fav = settings.favorites.includes(i.recipe.id); return <article className="card meal" key={i.recipe.id}><button type="button" className="rowmain" onClick={() => open({ t: 'recipe', id: i.recipe.id })}><span className="grow"><b className="lead">{i.recipe.name}</b><small><Clock size={14} /> {i.recipe.minutes} min · {miss.length ? `missing ${miss.map(m => m.name).join(', ')}` : 'you have everything'}</small>{i.soon.length > 0 && <span className="pill d7"><Leaf size={13} /> Uses up {i.soon.slice(0, 2).map(p => p.name).join(', ')}</span>}</span></button><IconBtn label={fav ? `Remove ${i.recipe.name} from favorites` : `Save ${i.recipe.name}`} aria-pressed={fav} className={fav ? 'fav' : ''} onClick={() => toggleFavorite(settings.favorites, i.recipe.id)}><Heart size={20} fill={fav ? 'currentColor' : 'none'} /></IconBtn></article>; })}
    {!show.length && <Empty icon={<ChefHat size={28} />} title={tab === 'fav' ? 'No favorites yet' : tab === 'all' ? 'No recipes match' : 'No close matches yet'} body={tab === 'fav' ? 'Tap the heart on a meal to keep it here.' : tab === 'all' ? 'Try another word, or add your own recipe.' : 'Add a few ingredients to your inventory and ideas will appear.'}>{tab !== 'all' && <Btn onClick={() => setTab('all')}>Browse all recipes</Btn>}</Empty>}
  </main>;
}
