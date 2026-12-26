import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { CameraOff, Flashlight, FlashlightOff } from 'lucide-react';
import { acquireCamera, PROBLEM, releaseCamera, type CameraProblem } from '../lib/camera';
import { Btn, IconBtn } from './kit';

type Caps = MediaTrackCapabilities & { torch?: boolean; zoom?: { min: number; max: number } };
/**
 * Live rear camera. Calls onFrame with just the part of the picture inside the
 * guide box, one frame at a time, so slow phones never build a backlog.
 */
export function CameraView({ region, onFrame, paused, hint, scale = 1, flash, children }: { region: { w: number; h: number }; onFrame: (c: HTMLCanvasElement) => Promise<void>; paused?: boolean; hint: string; scale?: number; flash?: number; children?: ReactNode }) {
  const video = useRef<HTMLVideoElement>(null), cb = useRef(onFrame), stop = useRef(paused);
  cb.current = onFrame; stop.current = paused;
  const [state, setState] = useState<'starting' | 'on' | CameraProblem>('starting'), [attempt, setAttempt] = useState(0), [caps, setCaps] = useState<Caps>({}), [torch, setTorch] = useState(false), [zoom, setZoom] = useState(1);
  const track = useRef<MediaStreamTrack | null>(null);
  const retry = useCallback(() => { setState('starting'); setAttempt(a => a + 1); }, []);
  useEffect(() => {
    let alive = true, held = false; const canvas = document.createElement('canvas');
    const loop = async () => {
      while (alive) {
        const v = video.current;
        if (v && !stop.current && v.readyState >= 2 && v.videoWidth && !document.hidden) {
          const box = v.getBoundingClientRect(), k = Math.max(box.width / v.videoWidth, box.height / v.videoHeight);
          if (box.width) {
            const sw = Math.min(v.videoWidth, box.width * region.w / k), sh = Math.min(v.videoHeight, box.height * region.h / k), z = Math.min(scale, 1400 / sw);
            canvas.width = Math.round(sw * z); canvas.height = Math.round(sh * z);
            canvas.getContext('2d', { willReadFrequently: true })!.drawImage(v, (v.videoWidth - sw) / 2, (v.videoHeight - sh) / 2, sw, sh, 0, 0, canvas.width, canvas.height);
            try { await cb.current(canvas); } catch (e) { console.warn('Frame skipped', e); await new Promise(r => setTimeout(r, 600)); }
          }
        }
        await new Promise(r => setTimeout(r, 70));
      }
    };
    acquireCamera().then(async s => {
      if (!alive) return releaseCamera();
      held = true; track.current = s.getVideoTracks()[0];
      track.current.addEventListener('ended', () => alive && setState('busy'));
      video.current!.srcObject = s;
      await video.current!.play().catch(() => {});
      if (!alive) return;
      setCaps((track.current.getCapabilities?.() ?? {}) as Caps); setState('on'); void loop();
    }).catch((e: CameraProblem) => alive && setState(e in PROBLEM ? e : 'unknown'));
    return () => { alive = false; if (held) releaseCamera(); };
  }, [attempt]);
  // iPhone freezes the camera in the background: let go when hidden, restart on return.
  useEffect(() => {
    const f = () => {
      if (document.hidden) track.current?.stop(); else if (track.current?.readyState === 'ended') retry();
    };
    document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f);
  }, []);
  const set = (c: object) => track.current?.applyConstraints({ advanced: [c as MediaTrackConstraintSet] });
  const problem = state !== 'starting' && state !== 'on' ? PROBLEM[state] : null;
  return <div className="camera">
    <video ref={video} playsInline muted autoPlay aria-label="Camera preview" />
    {!problem && <div className="guide" style={{ width: `${region.w * 100}%`, height: `${region.h * 100}%` }}><i /><i /><i /><i />{flash ? <b key={flash} /> : null}</div>}
    {!problem && <p className="camhint">{state === 'starting' ? 'Starting camera…' : hint}</p>}
    {state === 'on' && <div className="camtools">
      {caps.torch && <IconBtn label={torch ? 'Turn light off' : 'Turn light on'} onClick={() => { void set({ torch: !torch })?.then(() => setTorch(!torch), () => {}); }}>{torch ? <FlashlightOff size={20} /> : <Flashlight size={20} />}</IconBtn>}
      {caps.zoom && caps.zoom.max >= 2 && <IconBtn label={zoom === 1 ? 'Zoom in 2 times' : 'Zoom out'} onClick={() => { const z = zoom === 1 ? 2 : 1; void set({ zoom: Math.max(caps.zoom!.min, z) })?.then(() => setZoom(z), () => {}); }}><span>{zoom === 1 ? '2×' : '1×'}</span></IconBtn>}
    </div>}
    {problem && <div className="camproblem" role="alert"><CameraOff size={34} aria-hidden /><h3>{problem.title}</h3><p>{problem.body}</p><Btn v="main" onClick={retry}>Try again</Btn></div>}
    {children}
  </div>;
}
