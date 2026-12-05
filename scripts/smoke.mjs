// Headless smoke test. Run `npm run build` first. Serves dist/, plays, saves screenshots to docs/media/.
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { extname, join } from 'node:path';

const root = new URL('../dist/', import.meta.url).pathname;
const sol = JSON.parse(readFileSync(new URL('./solutions.json', import.meta.url), 'utf8'));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
export function serve(port) {
  return createServer(async (req, res) => {
    try {
      const p = join(root, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
      const body = await readFile(p);
      res.writeHead(200, { 'content-type': types[extname(p)] ?? 'application/octet-stream' }); res.end(body);
    } catch { res.writeHead(404); res.end(); }
  }).listen(port);
}
const server = serve(4317);
const url = 'http://127.0.0.1:4317/index.html';
const out = new URL('../docs/media/', import.meta.url).pathname;
const browser = await chromium.launch();
const errors = [];
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const t0 = Date.now();
await page.goto(url);
await page.waitForFunction(() => window.__teach?.screen === 'title');
console.log('title ready in', Date.now() - t0, 'ms');
await page.waitForTimeout(900);
await page.screenshot({ path: out + 'title.png' });

// Level 1 by real keyboard: hold right, jump at obstacles
await page.keyboard.press('Space');
await page.waitForTimeout(300);
await page.keyboard.down('ArrowRight');
for (let i = 0; i < 150; i++) {
  await page.waitForTimeout(60);
  if (await page.evaluate(() => window.__teach.sim.status === 'won')) break;
  const need = await page.evaluate(() => { const s = window.__teach.sim; const ahead = (d) => s.tileAt(Math.floor((s.p.x + 11 + d) / 32), Math.floor((s.p.y + 20) / 32)); return s.p.onGround && [24, 40, 56].some((d) => ahead(d) === '#' || ahead(d) === '^'); });
  if (need) { await page.keyboard.down('Space'); await page.waitForTimeout(260); await page.keyboard.up('Space'); }
}
await page.keyboard.up('ArrowRight');
console.log('level 1 (keyboard):', await page.evaluate(() => window.__teach.sim.status));

// Level 2 by keyboard: the core hook
await page.evaluate(() => window.__teach.startLevel(1));
await page.waitForTimeout(300);
await page.keyboard.down('ArrowRight'); await page.waitForTimeout(520); await page.keyboard.up('ArrowRight');
await page.waitForTimeout(400);
await page.keyboard.press('KeyR');
await page.waitForTimeout(150);
await page.keyboard.down('ArrowRight'); await page.waitForTimeout(1500);
await page.screenshot({ path: out + 'level02-echo-holds-door.png' });
await page.waitForTimeout(2600); await page.keyboard.up('ArrowRight');
await page.waitForTimeout(900);
console.log('level 2 (keyboard):', await page.evaluate(() => window.__teach.screen));
await page.screenshot({ path: out + 'level02-docked.png' });

// Death debris on level 1 spikes
await page.evaluate(() => window.__teach.startLevel(0));
await page.waitForTimeout(200);
await page.evaluate(() => { const s = window.__teach.sim; s.p.x = 18 * 32 - 30; s.p.y = 13 * 32; s.p.vx = 3; });
for (let i = 0; i < 40; i++) { await page.waitForTimeout(20); if (await page.evaluate(() => window.__teach.sim.status === 'dead')) break; }
await page.waitForTimeout(160);
await page.screenshot({ path: out + 'death-debris.png' });

// Every level: play the recorded solver solution in the real game; screenshot a few mid-run
const shots = { 'PIGGYBACK': 0.82, 'SHAFT': 0.8, 'RUSH HOUR': 0.62, 'FINAL CALIBRATION': 0.93, 'BELTWAY': 0.7, 'POWER LIFT': 0.85, 'DOUBLE TAP': 0.55 };
const names = await page.evaluate(() => window.__LEVEL_NAMES ?? null);
const levelNames = Object.keys(sol);
let docked = 0;
for (let i = 0; i < levelNames.length; i++) {
  const name = levelNames[i];
  const idx = await page.evaluate((n) => window.__teach.levelIndexOf(n), name);
  await page.evaluate(([k, ops]) => window.__teach.play(k, ops, 0), [idx, sol[name]]);
  const frac = shots[name];
  const total = sol[name].length;
  let shot = false;
  for (let w = 0; w < 400; w++) {
    await page.waitForTimeout(50);
    const st = await page.evaluate(() => ({ s: window.__teach.sim.status, i: window.__teach.progress }));
    if (frac && !shot && st.i >= frac * total) { await page.screenshot({ path: out + `level${String(idx + 1).padStart(2, '0')}-${name.toLowerCase().replace(/[^a-z]+/g, '-')}.png` }); shot = true; }
    if (st.s === 'won') { docked++; break; }
  }
}
console.log(`recorded solutions docked in browser: ${docked}/${levelNames.length}`);

// Settings + pause + select screens
await page.evaluate(() => window.__teach.startLevel(5));
await page.keyboard.press('Escape'); await page.waitForTimeout(200);
await page.screenshot({ path: out + 'pause.png' });
await page.keyboard.press('ArrowUp'); await page.keyboard.press('Enter'); await page.waitForTimeout(200);
await page.screenshot({ path: out + 'settings.png' });
await page.keyboard.press('Escape'); await page.keyboard.press('ArrowUp'); await page.keyboard.press('ArrowUp'); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
await page.screenshot({ path: out + 'level-select.png' });

const fps = await page.evaluate(() => new Promise((r) => { let n = 0; const s = performance.now(); const f = () => { n++; if (performance.now() - s < 2000) requestAnimationFrame(f); else r(n / 2); }; requestAnimationFrame(f); }));
console.log('headless fps (software rendering, indicative only):', fps);
await page.evaluate(() => window.__teach.startLevel(15));
for (const [w, h] of [[1366, 768], [2560, 1440], [3440, 1440], [1024, 640]]) {
  await page.setViewportSize({ width: w, height: h });
  await page.waitForTimeout(400);
  await page.screenshot({ path: out + `size-${w}x${h}.png` });
}
console.log('errors:', errors.length ? errors : 'none');
await browser.close(); server.close();
process.exit(errors.length || docked !== levelNames.length ? 1 : 0);
