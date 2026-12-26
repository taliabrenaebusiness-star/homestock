export type CameraProblem = 'insecure' | 'denied' | 'none' | 'busy' | 'unknown';
export const PROBLEM: Record<CameraProblem, { title: string; body: string }> = {
  insecure: { title: 'The camera needs a secure address', body: 'Open HomeStock from its https:// web address, or from your Home Screen.' },
  denied: { title: 'Camera access is off', body: 'On iPhone, open Settings, then Apps, then Safari, then Camera, and choose Ask or Allow. Come back and tap Try again.' },
  none: { title: 'No camera found', body: 'You can still type the number or choose a photo.' },
  busy: { title: 'The camera is busy', body: 'Another app or call may be using it. Close that, then tap Try again.' },
  unknown: { title: 'The camera didn’t start', body: 'Tap Try again. If it keeps happening, close HomeStock and reopen it.' }
};
const classify = (e: unknown): CameraProblem => {
  const n = (e as Error)?.name;
  return n === 'NotAllowedError' || n === 'SecurityError' ? 'denied' : n === 'NotFoundError' || n === 'OverconstrainedError' ? 'none' : n === 'NotReadableError' || n === 'AbortError' ? 'busy' : 'unknown';
};
// One shared stream: switching between barcode and date scanning doesn't restart
// the camera, which on iPhone would be slow and could ask for permission again.
let current: Promise<MediaStream> | null = null, users = 0, timer: ReturnType<typeof setTimeout> | undefined;
const live = (s: MediaStream) => s.getVideoTracks().some(t => t.readyState === 'live');
export async function acquireCamera(): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) throw 'insecure' satisfies CameraProblem;
  users++; clearTimeout(timer);
  try {
    if (current) { const s = await current.catch(() => null); if (s && live(s)) return s; current = null; }
    current ??= navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
    const s = await current;
    try { await s.getVideoTracks()[0].applyConstraints({ advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet] }); } catch { /* not adjustable */ }
    return s;
  } catch (e) { users--; current = null; throw classify(e); }
}
export function releaseCamera(now = false) {
  users = Math.max(0, users - 1);
  clearTimeout(timer);
  const stop = () => { if (users) return; const c = current; current = null; void c?.then(s => s.getTracks().forEach(t => t.stop()), () => {}); };
  if (now) stop(); else timer = setTimeout(stop, 700);
}
let audio: AudioContext | null = null;
/** Must be called from a tap first; iPhone keeps sound locked until then. */
export function unlockSound() { try { audio ??= new AudioContext(); void audio.resume(); } catch { /* no audio */ } }
export function beep(ok = true) {
  try { navigator.vibrate?.(ok ? 30 : [40, 40, 40]); } catch { /* unsupported */ }
  if (!audio || audio.state !== 'running') return;
  const t = audio.currentTime, o = audio.createOscillator(), g = audio.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(ok ? 880 : 260, t); if (ok) o.frequency.setValueAtTime(1320, t + 0.06);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
  o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.2);
}
