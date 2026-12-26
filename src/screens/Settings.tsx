import { useEffect, useRef, useState } from 'react';
import { CalendarPlus, ChevronLeft, ChevronRight, Download, FileSpreadsheet, History, MapPin, Trash2, Upload } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useData } from '../ui/data';
import { Btn, Confirm, Field, IconBtn, Seg, Toggle } from '../ui/kit';
import { go, open, toast } from '../ui/store';
import { RemindChips } from '../sheets/Stock';
import { setSetting } from '../lib/repo';
import { db, seed } from '../lib/db';
import { deliver, exportCsv, exportJson, markExported, parseBackup, restore, snapshot, type Parsed } from '../lib/backup';
import { toIcs } from '../lib/reminders';
import { today } from '../lib/dates';

export const applyTheme = (t: string) => { t === 'system' ? delete document.documentElement.dataset.theme : (document.documentElement.dataset.theme = t); try { t === 'system' ? localStorage.removeItem('hs-theme') : localStorage.setItem('hs-theme', t); } catch { /* private mode */ } };
export const installed = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
export function SettingsPage() {
  const { settings: s, lots, items } = useData(), [name, setName] = useState(s.name), [kept, setKept] = useState<boolean | null>(null), [pending, setPending] = useState<Parsed | null>(null), [busy, setBusy] = useState(false), file = useRef<HTMLInputElement>(null);
  const backups = useLiveQuery(() => db.backups.orderBy('at').reverse().toArray()) ?? [];
  useEffect(() => { void navigator.storage?.persisted?.().then(setKept); }, []);
  const task = async (fn: () => Promise<void>, fail: string) => { if (busy) return; setBusy(true); try { await fn(); } catch (e) { const known = e instanceof Error && /Provision|backup/.test(e.message); if (!known) console.error(e); toast(known ? (e as Error).message : fail, { tone: 'bad' }); } setBusy(false); };
  const send = (n: string, type: string, make: () => Promise<string>, full = false) => task(async () => { const r = await deliver(n, type, await make()); if (r === 'cancelled') return; if (full) await markExported(); toast(r === 'shared' ? 'Shared' : `Saved ${n}`); }, 'That file couldn’t be created.');
  const notify = async (on: boolean) => {
    if (!on) return void setSetting('notify', false);
    if (!('Notification' in window)) return toast(installed() ? 'This iPhone version doesn’t support notifications here.' : 'Add Provision to your Home Screen first, then turn this on.', { tone: 'bad' });
    const p = await Notification.requestPermission(); await setSetting('notify', p === 'granted');
    if (p !== 'granted') toast('Notifications are blocked. Allow them in iPhone Settings, under Notifications.', { tone: 'bad' });
  };
  const apply = (mode: 'replace' | 'merge') => task(async () => { await restore(pending!, mode); setPending(null); toast(mode === 'merge' ? 'Backup merged in' : 'Backup restored'); }, 'The restore didn’t finish. Your data wasn’t changed.');
  return <main className="page"><header className="top"><div className="row"><IconBtn label="Back to home" onClick={() => go('home')}><ChevronLeft size={22} /></IconBtn><h1>Settings</h1></div></header>
    <section className="card pad stack"><Field label="Your name">{i => <input id={i} value={name} autoComplete="given-name" onChange={e => setName(e.target.value)} onBlur={() => void setSetting('name', name.trim())} />}</Field>
      <b>Appearance</b><Seg label="Appearance" value={s.theme} onChange={t => { applyTheme(t); void setSetting('theme', t); }} options={[['system', 'Automatic'], ['light', 'Light'], ['dark', 'Dark']]} />
      <Toggle label="Scan sounds" hint="iPhone also needs its silent switch off" on={s.sound} onChange={v => void setSetting('sound', v)} /></section>
    <section className="card pad stack"><h2>Reminders</h2><p className="muted sm">Remind me this long before an item’s date:</p><RemindChips value={s.remindDays} onChange={v => void setSetting('remindDays', v)} />
      <Toggle label="Notify me when I open the app" hint="Shows a summary and an icon badge. The app can’t alert you while it’s closed." on={s.notify} onChange={v => void notify(v)} />
      <Btn icon={<CalendarPlus size={18} />} onClick={() => { const { text, count } = toIcs(lots, items.map(i => i.p), s.remindDays); if (!count) return toast('Nothing with an upcoming date yet.', { tone: 'info' }); void send('provision-reminders.ics', 'text/calendar', async () => text); }}>Send reminders to Calendar</Btn><small className="muted">Calendar alerts work even when Provision is closed. Send again after big changes.</small></section>
    <section className="card pad stack"><h2>Scanning and money</h2><b>Printed dates usually read</b><Seg label="Date order" value={s.dateOrder} onChange={v => void setSetting('dateOrder', v)} options={[['mdy', 'Month / day'], ['dmy', 'Day / month']]} />
      <Field label="Currency">{i => <select id={i} value={s.currency} onChange={e => void setSetting('currency', e.target.value)}>{['USD', 'CAD', 'GBP', 'EUR', 'AUD', 'NZD', 'INR', 'JPY', 'MXN', 'ZAR', 'NGN', 'GHS', 'JMD', 'TTD'].map(c => <option key={c}>{c}</option>)}</select>}</Field>
      <button type="button" className="navrow" onClick={() => open({ t: 'locations' })}><MapPin size={20} /><span className="grow">Storage locations</span><ChevronRight size={18} /></button></section>
    <section className="card pad stack"><h2>Backup</h2><p className="muted sm">Your inventory is stored on this device only. {s.lastExport ? `Last backup file: ${new Date(s.lastExport).toLocaleDateString()}.` : 'You haven’t saved a backup file yet.'}</p>
      <Btn v="main" disabled={busy} icon={<Download size={18} />} onClick={() => send(`provision-${today()}.json`, 'application/json', exportJson, true)}>Save backup file</Btn>
      <Btn disabled={busy} icon={<Upload size={18} />} onClick={() => file.current?.click()}>Restore from a file</Btn><input ref={file} hidden type="file" accept=".json,application/json" aria-label="Backup file" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void task(async () => setPending(parseBackup(await f.text())), 'That file couldn’t be opened.'); }} />
      {pending && <div className="note stack" role="status"><b>{pending.products} products{pending.exportedAt && `, saved ${new Date(pending.exportedAt).toLocaleDateString()}`}</b>{pending.skipped > 0 && <span>{pending.skipped} damaged {pending.skipped === 1 ? 'entry' : 'entries'} will be skipped.</span>}<span>Merge keeps what you have and adds newer changes. Replace swaps everything.</span><div className="row wrap"><Btn v="main" disabled={busy} onClick={() => apply('merge')}>Merge</Btn><Confirm label="Replace all" ask="Tap again to replace" onYes={() => void apply('replace')} /><Btn onClick={() => setPending(null)}>Cancel</Btn></div></div>}
      <Btn disabled={busy} icon={<FileSpreadsheet size={18} />} onClick={() => send(`provision-${today()}.csv`, 'text/csv', exportCsv)}>Export spreadsheet (CSV)</Btn>
      {backups.length > 0 && <><b>Automatic restore points</b>{backups.map(b => <div className="row between" key={b.id}><span><History size={16} /> {new Date(b.at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}<small className="block muted">{b.items} products</small></span><Confirm label="Restore" ask="Replace current?" onYes={() => void task(async () => { await restore(parseBackup(b.json), 'replace'); toast('Restored'); }, 'That restore point couldn’t be used.')} /></div>)}</>}
      {kept === false && <Btn onClick={async () => { const ok = await navigator.storage.persist(); setKept(ok); toast(ok ? 'Storage is protected' : 'Not granted yet. Adding Provision to your Home Screen helps.', { tone: ok ? 'good' : 'info' }); }}>Protect storage from clean-up</Btn>}</section>
    <section className="card pad stack"><h2>What works where</h2><ul className="caps">
      <li><i className="on" />On this device, even offline<small>Inventory, barcode reading, date reading (after first use), groceries, meals, insights, backups</small></li>
      <li><i className="net" />Needs internet<small>Looking up new barcodes in Open Food Facts, Open Products Facts and Open Beauty Facts. Only the barcode number is sent.</small></li>
      <li><i />Not included: needs a paid or hosted service<small>Household syncing between phones, alerts while the app is closed, live store prices</small></li></ul>
      {!installed() && <p className="note">To install on iPhone: in Safari, tap Share, then Add to Home Screen. Do this before adding items, because the installed app keeps its own data.</p>}
      <small className="muted">Product data from Open Food Facts contributors, under the Open Database License.</small></section>
    <section className="card pad stack"><h2>Start over</h2><Confirm label="Erase everything" ask="Tap again to erase" icon={<Trash2 size={18} />} onYes={() => void task(async () => { await snapshot(true); await db.transaction('rw', db.tables, async () => { for (const t of db.tables) if (t.name !== 'backups') await t.clear(); }); await seed(); applyTheme('system'); go('home'); }, 'That didn’t work. Please try again.')} /><small className="muted">A restore point is kept on this device.</small></section>
  </main>;
}
