import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import { readFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const s = spawn('node_modules/.bin/vite', ['--port', '4190', '--strictPort'], { stdio: 'ignore' }); for (let i = 0; i < 60; i++) { try { await fetch('http://localhost:4190/'); break; } catch { await new Promise(r => setTimeout(r, 150)); } }
const list = JSON.parse(readFileSync('e2e/out/labels/list.json')), b = await chromium.launch();
const run = async part => { const p = await b.newPage(); await p.goto('http://localhost:4190/'); const r = []; for (const [f, d] of part) { const u = 'data:image/jpeg;base64,' + readFileSync(`e2e/out/labels/${f}`).toString('base64');
  r.push([f, d, ...await p.evaluate(async u => { const o = await import('/src/lib/ocr.ts'), blob = await (await fetch(u)).blob(); const c = await o.fileToCanvas(blob); const box = document.createElement('canvas'); box.width = 1400; box.height = 525; box.getContext('2d').drawImage(c, 240, 210, 800, 300, 0, 0, 1400, 525);
    const t = performance.now(), live = await o.readDates(box, 'mdy'), t1 = performance.now(), ph = await (o.readPhoto ?? o.readDates)(c, 'mdy'); return [live.dates[0]?.date, Math.round(t1 - t), ph.dates[0]?.date, Math.round(performance.now() - t1), ph.text.replace(/\n/g, ' / ').slice(0, 50)]; }, u)]); } return r; };
const res = (await Promise.all([0, 1].map(k => run(list.filter((_, i) => i % 2 === k))))).flat().sort();
let L = 0, P = 0; for (const [f, d, a, ta, c, tc, txt] of res) { L += a === d; P += c === d; if (a !== d || c !== d) console.log(f.padEnd(18), 'want', d, 'live', a, 'photo', c, '|', txt); }
console.log(`live box ${L}/${res.length}, whole photo ${P}/${res.length}, median ms live ${res.map(r => r[3]).sort((a, b) => a - b)[res.length >> 1]} photo ${res.map(r => r[5]).sort((a, b) => a - b)[res.length >> 1]}`);
await b.close(); s.kill();
