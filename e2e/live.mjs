// Optional: checks lookups against the real Open Food Facts site.
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright');
const s = spawn('node_modules/.bin/vite', ['preview', '--port', '4191', '--strictPort'], { stdio: 'ignore' }), U = 'http://localhost:4191/';
for (let i = 0; i < 60; i++) { try { await fetch(U); break; } catch { await new Promise(r => setTimeout(r, 150)); } }
const px = process.env.HTTPS_PROXY, b = await chromium.launch(px ? { proxy: { server: px, bypass: 'localhost' } } : {}), p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
p.on('requestfailed', r => !r.url().includes('localhost') && console.log('failed', new URL(r.url()).host, r.failure()?.errorText)); p.setDefaultTimeout(9000);
try { await p.goto(U); await p.getByRole('button', { name: 'Start my inventory' }).click(); await p.getByRole('button', { name: 'Scan instead' }).click();
  for (const c of ['3017620422003', '049000028904', '021000658831', '016000275287']) { await p.getByRole('button', { name: 'Type number' }).click(); await p.getByLabel('Barcode number').fill(c); const t = Date.now(); await p.getByRole('button', { name: 'Add', exact: true }).click(); const n = c.padStart(13, '0'); const get = () => p.evaluate(n => new Promise(r => { const o = indexedDB.open('homestock'); o.onsuccess = () => { const q = o.result.transaction('tray').objectStore('tray').getAll(); q.onsuccess = () => { o.result.close(); r(q.result.find(x => x.barcode === n)); }; }; }), n); let x; while (Date.now() - t < 12000 && (!(x = await get()) || x.status === 'looking')) await p.waitForTimeout(40); console.log(c, Date.now() - t, 'ms', [x.name, x.brand, x.size, x.category, x.locationId].join(' | ')); await p.waitForTimeout(1500); console.log('   photo:', (await get()).photo.slice(0, 40)); }
  await p.screenshot({ path: 'e2e/out/19-live.png' });
} catch (e) { console.log(String(e).slice(0, 400)); } await b.close(); s.kill();
