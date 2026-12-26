import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, ImageUp, X } from 'lucide-react';
import { CameraView } from '../ui/CameraView';
import { useData } from '../ui/data';
import { fileToCanvas, readDates, readPhoto, stopOcr, warmOcr } from '../lib/ocr';
import type { DateCandidate } from '../lib/dateParser';
import { fmt, KIND_HELP, relative, validIso } from '../lib/dates';
import { beep } from '../lib/camera';
import type { DateKind } from '../lib/types';
import { Btn, Chip, IconBtn, PhotoInput, Seg } from '../ui/kit';
import { close, toast } from '../ui/store';

export function DateScanner({ k, onPick }: { k: number; onPick: (d: string, kind: DateKind | null) => void }) {
  const { settings } = useData();
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading'), [pct, setPct] = useState(0), [found, setFound] = useState<DateCandidate[]>([]), [date, setDate] = useState(''), [kind, setKind] = useState<DateKind>('best-by'), [text, setText] = useState(''), [reading, setReading] = useState(false);
  const alive = useRef(true), seen = useRef(new Map<string, number>());
  const load = () => { setState('loading'); warmOcr(p => alive.current && setPct(Math.round(p * 100))).then(() => alive.current && setState('ready'), () => alive.current && setState('failed')); };
  useEffect(() => { alive.current = true; load(); return () => { alive.current = false; void stopOcr(); }; }, []);
  const show = (dates: DateCandidate[]) => { setFound(dates); setDate(dates[0].date); setKind(dates[0].kind ?? 'best-by'); if (settings.sound) beep(); };
  const onFrame = useCallback(async (c: HTMLCanvasElement) => {
    const r = await readDates(c, settings.dateOrder);
    if (!alive.current) return;
    setText(r.text);
    if (!r.dates.length) return;
    // Wait for two frames to agree, unless the first reading is very clear.
    const top = r.dates[0], n = (seen.current.get(top.date) ?? 0) + 1; seen.current.set(top.date, n);
    if (n >= 2 || top.score >= 14) show(r.dates);
  }, [settings.dateOrder]);
  const again = () => { setFound([]); setDate(''); setText(''); seen.current.clear(); };
  const photo = async (f: File) => {
    setReading(true);
    try { const r = await readPhoto(await fileToCanvas(f), settings.dateOrder); r.dates.length ? show(r.dates) : toast('No date found in that photo. Enter it below.', { tone: 'bad' }); }
    catch { toast('That photo couldn’t be read. Enter the date below.', { tone: 'bad' }); }
    setReading(false);
  };
  return <div className="scanner" role="dialog" aria-modal="true" aria-label="Scan package date">
    <div className="scantop"><IconBtn label="Close date scanner" onClick={() => close(k)}><X size={22} /></IconBtn><b>Scan package date</b><span style={{ width: 44 }} /></div>
    <CameraView region={{ w: 0.88, h: 0.3 }} scale={2} paused={!!found.length || state !== 'ready' || reading} onFrame={onFrame} hint={state === 'loading' ? `Getting the date reader ready${pct ? ` ${pct}%` : '…'}` : state === 'failed' ? 'The date reader didn’t load' : found.length ? 'Found a date. Check it below.' : text ? 'Reading… hold steady and fill the box with the date' : 'Fill the box with the printed date'} />
    <div className="scanpanel"><div className="traylist pad">
      {found.length > 0 && <div className="enter"><p className="muted sm">Read from the package. Is this right?</p><div className="chips wrap">{found.map(c => <Chip key={c.date} on={c.date === date} onClick={() => { setDate(c.date); if (c.kind) setKind(c.kind); }}>{fmt(c.date)}{found.length > 1 && c.note ? <small> {c.note}</small> : null}</Chip>)}</div>
        {found[0].note && found.length === 1 && <small className="note">{found[0].note}.</small>}</div>}
      {state === 'failed' && <p className="note" role="alert">The date reader needs one download (about 7 MB). <button type="button" className="link" onClick={load}>Try again</button> or enter the date yourself.</p>}
      <div className="field"><label htmlFor="scan-date">{found.length ? 'Correct it if needed' : 'Or enter it yourself'}</label><input id="scan-date" type="date" value={date} onChange={e => { setDate(e.target.value); }} /></div>
      {date && <><Seg label="Type of date" value={kind} onChange={setKind} options={[['best-by', 'Best by'], ['use-by', 'Use by']]} /><small className="muted">{KIND_HELP[kind]}{validIso(date) ? ` That’s ${relative(date)}.` : ''}</small></>}
      {!found.length && <PhotoInput onFile={photo}><ImageUp size={18} />{reading ? 'Reading photo…' : 'Read from a photo'}</PhotoInput>}
    </div><footer className="row">{found.length > 0 && <Btn onClick={again}>Scan again</Btn>}<Btn v="main" className="wide big" icon={<Check size={20} />} disabled={!validIso(date)} onClick={() => { onPick(date, kind); close(k); }}>{validIso(date) ? `Use ${fmt(date)}` : 'Use this date'}</Btn></footer></div>
  </div>;
}
