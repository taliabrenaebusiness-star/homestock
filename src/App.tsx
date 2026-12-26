import { Component, useEffect, useState, type ReactNode } from 'react';
import { Check, CircleAlert, House, Leaf, Package, ScanBarcode, ShoppingCart, Soup } from 'lucide-react';
import { DataProvider, useData } from './ui/data';
import { close, dismiss, go, open, run, toast, useRoute, useUI } from './ui/store';
import { Btn, Verse } from './ui/kit';
import { Grocery, Home, Inventory, Meals, scan, UseFirst } from './screens/Main';
import { Insights } from './screens/Insights';
import { applyTheme, installed, SettingsPage } from './screens/Settings';
import { Scanner } from './sheets/Scanner';
import { DateScanner } from './sheets/DateScanner';
import { EditProduct, LotSheet, ProductSheet, QuickAdd } from './sheets/Stock';
import { EditRecipe, Filters, Locations, PutAway, RecipeSheet } from './sheets/More';
import { setSetting } from './lib/repo';
import { snapshot } from './lib/backup';
import { notifyOnOpen } from './lib/reminders';
import { addSample } from './lib/sample';

const PAGES: Record<string, () => ReactNode> = { home: Home, inventory: Inventory, grocery: Grocery, meals: Meals, usefirst: UseFirst, insights: Insights, settings: SettingsPage };
export class Boundary extends Component<{ children: ReactNode }, { bad: boolean }> {
  state = { bad: false };
  static getDerivedStateFromError() { return { bad: true }; }
  render() { return this.state.bad ? <div className="empty full"><h3>Something went wrong</h3><p>Your inventory is safe on this device.</p><Btn v="main" onClick={() => location.reload()}>Reload Provision</Btn></div> : this.props.children; }
}
export const App = () => <DataProvider><Shell /></DataProvider>;
function Shell() {
  const { ready, settings, grocery } = useData(), route = useRoute(), sheets = useUI(u => u.sheets), Page = PAGES[route] ?? Home, top = sheets.at(-1);
  useEffect(() => { if (ready) applyTheme(settings.theme); }, [ready, settings.theme]);
  useEffect(() => { scrollTo(0, 0); }, [route]);
  useEffect(() => { const f = (e: KeyboardEvent) => e.key === 'Escape' && close(); addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, []);
  useEffect(() => { document.body.classList.toggle('locked', !!sheets.length); }, [sheets.length]);
  useEffect(() => { // keep sheet buttons above the iPhone keyboard
    const v = visualViewport; if (!v) return; const f = () => document.documentElement.style.setProperty('--kb', `${Math.max(0, innerHeight - v.height - v.offsetTop)}px`);
    v.addEventListener('resize', f); v.addEventListener('scroll', f); return () => { v.removeEventListener('resize', f); v.removeEventListener('scroll', f); };
  }, []);
  useEffect(() => { if (!settings.onboarded) return; const f = () => { if (!document.hidden) { void notifyOnOpen(); void snapshot().catch(console.error); } }; f(); document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f); }, [settings.onboarded]);
  if (!ready) return <div className="splash"><Leaf size={40} /></div>;
  if (!settings.onboarded) return <><Welcome /><Toasts /></>;
  const left = grocery.filter(g => !g.checked).length;
  const tab = (id: string, label: string, icon: ReactNode, n = 0) => <button type="button" className={route === id ? 'on' : ''} aria-current={route === id ? 'page' : undefined} onClick={() => go(id)}><span>{icon}{n > 0 && <i>{n > 99 ? '99+' : n}</i>}</span>{label}</button>;
  return <>
    <div className="app" inert={sheets.length > 0}><div key={route} className="fade"><Page /></div>
      <nav aria-label="Main">{tab('home', 'Home', <House size={23} />)}{tab('inventory', 'Inventory', <Package size={23} />)}<button type="button" className="fab" onClick={() => scan('add')}><span><ScanBarcode size={28} /></span>Scan</button>{tab('grocery', 'Groceries', <ShoppingCart size={23} />, left)}{tab('meals', 'Meals', <Soup size={23} />)}</nav></div>
    {sheets.map(({ key: k, s }) => { const covered = k !== top?.key; return <div key={k} inert={covered}>{
      s.t === 'quick' ? <QuickAdd k={k} name={s.name} /> : s.t === 'product' ? <ProductSheet k={k} id={s.id} /> : s.t === 'edit' ? <EditProduct k={k} id={s.id} name={s.name} /> : s.t === 'lot' ? <LotSheet k={k} id={s.id} productId={s.productId} />
        : s.t === 'scan' ? <Scanner k={k} mode={s.mode} covered={covered && top?.s.t === 'date'} /> : s.t === 'date' ? <DateScanner k={k} onPick={s.onPick} /> : s.t === 'recipe' ? <RecipeSheet k={k} id={s.id} /> : s.t === 'editRecipe' ? <EditRecipe k={k} id={s.id} />
          : s.t === 'putaway' ? <PutAway k={k} /> : s.t === 'locations' ? <Locations k={k} /> : <Filters k={k} />}</div>; })}
    <Toasts /><Burst /></>;
}
function Toasts() {
  const t = useUI(u => u.toast), over = useUI(u => u.sheets.length > 0);
  return <div className={`toasts ${over ? 'high' : ''}`} role="status" aria-live="polite">{t && <div key={t.id} className={`toast ${t.tone}`}>{t.tone === 'bad' ? <CircleAlert size={18} /> : <Check size={18} strokeWidth={3} />}<span className="grow">{t.msg}</span>{t.undo && <button type="button" onClick={async () => { dismiss(); try { await t.undo!(); toast('Undone', { tone: 'info' }); } catch { toast('That couldn’t be undone.', { tone: 'bad' }); } }}>Undo</button>}</div>}</div>;
}
/** A brief burst of leaves when something gets finished. */
function Burst() { const n = useUI(u => u.burst); return n ? <div className="burst" key={n} aria-hidden>{Array.from({ length: 12 }, (_, i) => <i key={i} style={{ '--a': `${i * 30}deg`, '--d': `${70 + (i % 3) * 28}px` } as React.CSSProperties} />)}<b><Check size={34} strokeWidth={3} /></b></div> : null; }
function Welcome() {
  const [name, setName] = useState(''), [busy, setBusy] = useState(false);
  const start = async (sample: boolean) => { setBusy(true); void navigator.storage?.persist?.(); await setSetting('name', name.trim()); if (sample) await run(addSample()); await setSetting('onboarded', true); if (!sample) open({ t: 'quick' }); };
  return <main className="welcome"><span className="logo"><Leaf size={38} /></span><h1>Know what’s home.<br />Waste less.</h1><p>Scan groceries in seconds, use things in time, and let your shopping list write itself.</p><Verse />
    {!installed() && /iP(hone|ad|od)/.test(navigator.userAgent) && <p className="note">First, tap Share, then Add to Home Screen, and open Provision from there. The installed app keeps its own data.</p>}
    <label htmlFor="wname">What should we call you?</label><input id="wname" autoComplete="given-name" placeholder="Your first name" value={name} onChange={e => setName(e.target.value)} />
    <Btn v="main" className="wide big" disabled={busy} onClick={() => start(false)}>Start my inventory</Btn><Btn className="wide big" disabled={busy} onClick={() => start(true)}>Try it with sample items</Btn><small className="muted">No account. Everything stays on this device. You can erase samples in Settings.</small></main>;
}
