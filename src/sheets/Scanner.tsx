import { useCallback, useEffect, useRef, useState } from 'react';
import { CloudOff, ImageUp, Keyboard, LoaderCircle, PackageMinus, Trash2, X } from 'lucide-react';
import { CameraView } from '../ui/CameraView';
import { useData } from '../ui/data';
import { beep } from '../lib/camera';
import { readCode, warmScanner } from '../lib/scanner';
import { resolve, resumeLookups, scanIn } from '../lib/tray';
import { fileToCanvas } from '../lib/ocr';
import { normalizeBarcode } from '../lib/barcode';
import { CATEGORIES, guessCategory, guessLocation } from '../lib/categories';
import { consume, findExisting, mutate, saveTray, type Done } from '../lib/repo';
import { db } from '../lib/db';
import { Btn, Chip, DateField, DatePill, IconBtn, Photo, PhotoInput, Seg, Stepper } from '../ui/kit';
import { celebrate, close, go, open, run, toast } from '../ui/store';
import type { TrayItem } from '../lib/types';

export function Scanner({ k, mode: initial, covered }: { k: number; mode: 'add' | 'use'; covered: boolean }) {
  const { tray, byId, settings } = useData();
  const [mode, setMode] = useState(initial), [typing, setTyping] = useState(false), [code, setCode] = useState(''), [flash, setFlash] = useState(0), [openId, setOpenId] = useState(''), [saving, setSaving] = useState(false);
  const [used, setUsed] = useState<{ id: string; code: string; msg: string; done?: Done<number>; empty?: boolean } | null>(null);
  const last = useRef({ code: '', at: 0 }), pending = useRef(''), modeRef = useRef(mode); modeRef.current = mode;
  useEffect(() => { void warmScanner().catch(() => toast('The scanner didn’t load. Check your connection once, then reopen it.', { tone: 'bad' })); void resumeLookups(); }, []);
  useEffect(() => { const f = () => void resumeLookups(); addEventListener('online', f); return () => removeEventListener('online', f); }, []);

  const handle = useCallback(async (c: string) => {
    if (modeRef.current === 'add') { const id = await scanIn(c); /* never fold away a card being typed in */ if (!document.activeElement?.matches('.traycard input')) setOpenId(id); if (settings.sound) beep(); setFlash(f => f + 1); return; }
    const p = await db.products.where('barcode').equals(c).first();
    if (!p) { if (settings.sound) beep(false); setUsed({ id: '', code: c, msg: 'That barcode isn’t in your inventory' }); return; }
    const done = await mutate(w => consume(w, p.id, 1));
    if (settings.sound) beep(done.result > 0);
    if (done.result) setFlash(f => f + 1);
    setUsed(done.result ? { id: p.id, code: c, msg: '', done } : { id: p.id, code: c, msg: 'None left to use up', empty: true });
  }, [settings.sound]);

  const onFrame = useCallback(async (c: HTMLCanvasElement) => {
    const hit = await readCode(c.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, c.width, c.height)), now = Date.now();
    if (!hit) return;
    if (hit.short && pending.current !== hit.code) { pending.current = hit.code; return; }
    pending.current = '';
    // The same package counts again only after it has left the frame for a moment.
    const repeat = hit.code === last.current.code && now - last.current.at < 1400;
    last.current = { code: hit.code, at: now };
    if (!repeat) await handle(hit.code);
  }, [handle]);

  const submit = async () => {
    const c = normalizeBarcode(code);
    if (!c) { toast('Check the number. Barcodes have 8, 12 or 13 digits.', { tone: 'bad' }); return; }
    setCode(''); setTyping(false); await handle(c);
  };
  const fromPhoto = async (f: File) => {
    try {
      const c = await fileToCanvas(f), hit = await readCode(c.getContext('2d')!.getImageData(0, 0, c.width, c.height), true);
      hit ? await handle(hit.code) : toast('No barcode found in that photo. Try closer, or type the number.', { tone: 'bad' });
    } catch { toast('That photo couldn’t be opened.', { tone: 'bad' }); }
  };
  const ready = tray.filter(t => t.name.trim() && t.status !== 'looking'), waiting = tray.length - ready.length;
  const save = async () => {
    setSaving(true);
    const n = await run(mutate(w => saveTray(w)), c => `${c} ${c === 1 ? 'item' : 'items'} added to your inventory`);
    setSaving(false);
    if (n) { celebrate(); if (!waiting) close(k); }
  };
  const u = used?.id ? byId.get(used.id) : undefined;
  return <div className="scanner" role="dialog" aria-modal="true" aria-label="Scan barcodes" hidden={covered}>
    <div className="scantop"><IconBtn label="Close scanner" onClick={() => close(k)}><X size={22} /></IconBtn>
      <Seg label="Scan mode" value={mode} onChange={m => { setMode(m); setUsed(null); last.current.code = ''; }} options={[['add', 'Add items'], ['use', 'Use up']]} /><span style={{ width: 44 }} /></div>
    {!covered ? <CameraView region={{ w: 0.88, h: 0.62 }} onFrame={onFrame} flash={flash} hint={mode === 'add' ? 'Point at a barcode. Keep going, no need to stop.' : 'Scan what you finished. One is taken off each time.'} /> : <div className="camera" />}
    <div className="scanpanel">
      <div className="scanalt"><Btn icon={<Keyboard size={18} />} onClick={() => setTyping(!typing)} aria-expanded={typing}>Type number</Btn><PhotoInput onFile={fromPhoto}><ImageUp size={18} />Use photo</PhotoInput></div>
      {typing && <form className="row" onSubmit={e => { e.preventDefault(); void submit(); }}><input autoFocus inputMode="numeric" autoComplete="off" aria-label="Barcode number" placeholder="Barcode number" value={code} onChange={e => setCode(e.target.value.replace(/[^\d ]/g, ''))} /><Btn v="main" type="submit">{mode === 'add' ? 'Add' : 'Use up'}</Btn></form>}
      {mode === 'use' ? <div className="traylist" aria-live="polite">
        {!used && <p className="muted center pad">Finished items leave your inventory, earliest date first.</p>}
        {used && <div className="traycard enter" key={used.code + flash}><div className="trayrow">
          {u && <Photo src={u.p.photo} category={u.p.category} />}
          <div className="grow"><b>{u?.p.name ?? used.code}</b><small>{used.msg || `Used 1. ${u?.total ?? 0} left.`}</small></div></div>
          <div className="chips wrap">
            {used.done && <><Chip onClick={async () => { await used.done!.undo(); setUsed(null); toast('Put back', { tone: 'info' }); }}>Undo</Chip>
              <Chip onClick={async () => { await used.done!.undo(); const d = await mutate(w => consume(w, used.id, 1, { type: 'wasted' })); setUsed({ ...used, done: d, msg: `Thrown away 1. ${await left(used.id)} left.` }); }}><Trash2 size={15} />It was thrown away</Chip></>}
            {u && u.lots.length > 0 && u.lots.some(l => l.expDate) && <Chip onClick={() => open({ t: 'product', id: u.p.id })}>See dates</Chip>}
            {!used.id && <Chip onClick={() => { setMode('add'); void scanIn(used.code).then(setOpenId); setUsed(null); }}>Add it instead</Chip>}
          </div></div>}
      </div> : <div className="traylist">
        {!tray.length && <p className="muted center pad">Scanned items collect here. Save them all with one tap.</p>}
        {tray.map(t => <TrayCard key={t.id} t={t} open={openId === t.id} toggle={() => setOpenId(openId === t.id ? '' : t.id)} />)}
      </div>}
      {mode === 'add' && tray.length > 0 && <footer>{waiting > 0 && <small className="muted">{waiting} still {waiting === 1 ? 'needs' : 'need'} a name</small>}<Btn v="main" className="wide big" disabled={!ready.length || saving} onClick={save}>{ready.length ? `Save ${ready.length} ${ready.length === 1 ? 'item' : 'items'}` : 'Add a name to save'}</Btn></footer>}
      {mode === 'use' && used?.empty && <footer><Btn className="wide" icon={<PackageMinus size={18} />} onClick={() => go('grocery')}>Open grocery list</Btn></footer>}
    </div>
  </div>;
}
const left = async (id: string) => (await db.lots.where('productId').equals(id).toArray()).reduce((s, l) => s + l.qty, 0);

function TrayCard({ t, open: isOpen, toggle }: { t: TrayItem; open: boolean; toggle: () => void }) {
  const { locations, items, locName, settings } = useData(); const [have, setHave] = useState(0);
  const patch = (c: Partial<TrayItem>) => void run(mutate(w => w.patch('tray', t.id, c)));
  useEffect(() => { let on = true; if (t.name) void findExisting(t).then(p => on && setHave(items.find(i => i.p.id === p?.id)?.total ?? 0)); return () => { on = false; }; }, [t.name, t.brand, items]);
  const unnamed = t.status === 'notfound' || t.status === 'offline' || (t.status !== 'looking' && !t.name);
  return <div className="traycard enter">
    <div className="trayrow"><button type="button" className="rowmain" onClick={toggle} aria-expanded={isOpen}>
      {t.status === 'looking' ? <span className="photo"><LoaderCircle className="spin" size={22} /></span> : t.status === 'offline' && !t.name ? <span className="photo"><CloudOff size={22} /></span> : <Photo src={t.photo} category={t.category} />}
      <span className="grow"><b>{t.name || (t.status === 'looking' ? 'Looking it up…' : t.status === 'offline' ? 'Couldn’t check online' : 'New to HomeStock')}</b>
        <small>{t.name ? [t.brand, t.size, locName(t.locationId)].filter(Boolean).join(' · ') : t.barcode}</small>{t.expDate && <DatePill lot={t} />}</span></button>
      <Stepper small label={`quantity of ${t.name || 'item'}`} value={t.qty} min={1} onChange={qty => patch({ qty })} /></div>
    {t.status === 'offline' && !t.name && <Btn onClick={() => { patch({ status: 'looking' }); void resolve(t.id); }}>Try lookup again</Btn>}
    {have > 0 && <small className="note">You have {have} at home. This will be kept as a separate batch with its own date.</small>}
    {isOpen && <div className="trayedit">
      {(unnamed || t.status === 'found' || t.status === 'known') && <NameInput t={t} locs={locations.map(l => l.id)} missing={unnamed} />}
      <DateField compact date={t.expDate} kind={t.expKind} onChange={(expDate, expKind) => patch({ expDate, expKind })} />
      <div className="chips">{locations.map(l => <Chip key={l.id} on={l.id === t.locationId} onClick={() => patch({ locationId: l.id })}>{l.name}</Chip>)}</div>
      <div className="row"><select aria-label="Category" value={t.category} onChange={e => patch({ category: e.target.value })}>{CATEGORIES.map(c => <option key={c}>{c}</option>)}</select>
        <PriceInput value={t.price} currency={settings.currency} onChange={price => patch({ price })} />
        <IconBtn label={`Remove ${t.name || 'item'}`} onClick={() => void run(mutate(w => w.del('tray', t.id)), 'Removed from this scan')}><Trash2 size={18} /></IconBtn></div>
    </div>}
  </div>;
}
function NameInput({ t, locs, missing }: { t: TrayItem; locs: string[]; missing: boolean }) {
  const [v, setV] = useState(t.name); const dirty = useRef(false);
  useEffect(() => { if (!dirty.current) setV(t.name); }, [t.name]);
  const save = async () => { const name = v.trim(); if (name === t.name) return; const category = t.category === 'Other' ? guessCategory(name) : t.category; await run(mutate(w => w.patch('tray', t.id, { name, category, status: t.status === 'offline' || t.status === 'notfound' ? 'found' : t.status, locationId: t.locationId === guessLocation('Other', locs) ? guessLocation(category, locs) : t.locationId }))); };
  return <div className="row"><input aria-label="Product name" placeholder={missing ? 'What is it? We’ll remember next time' : 'Product name'} value={v} enterKeyHint="done" onChange={e => { dirty.current = true; setV(e.target.value); }} onBlur={() => void save()} onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()} /></div>;
}
export function PriceInput({ value, onChange, currency, id }: { value: number | null; onChange: (n: number | null) => void; currency: string; id?: string }) {
  const [v, setV] = useState(value === null ? '' : String(value));
  useEffect(() => { setV(value === null ? '' : String(value)); }, [value]);
  const commit = () => { const n = parseFloat(v.replace(',', '.')); onChange(Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null); };
  return <input id={id} className="price" inputMode="decimal" aria-label={id ? undefined : `Price each (${currency})`} placeholder="Price each" value={v} onChange={e => setV(e.target.value.replace(/[^\d.,]/g, ''))} onBlur={commit} onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()} />;
}
