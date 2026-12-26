import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { App, Boundary } from './App';
import { seed } from './lib/db';
import './style.css';

// Updates install quietly, and only while the app is in the background with nothing
// open, so a new version never interrupts a half-filled form or a scan.
const update = registerSW({ immediate: true, onNeedRefresh() {
  document.addEventListener('visibilitychange', () => { if (document.hidden && !document.body.classList.contains('locked')) void update(true); });
} });
const root = createRoot(document.getElementById('root')!);
seed().then(() => root.render(<Boundary><App /></Boundary>), e => {
  console.error(e);
  root.render(<div className="empty full"><h3>HomeStock can’t save here</h3><p>This browser is blocking storage. Turn off Private Browsing, or free up space, then reopen.</p></div>);
});
