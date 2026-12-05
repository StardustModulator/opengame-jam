// Headless smoke test: build must already exist in dist/. Serves it, plays a bit, saves screenshots.
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';

const root = new URL('../dist/', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = createServer(async (req, res) => {
  try {
    const p = join(root, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
    const body = await readFile(p);
    res.writeHead(200, { 'content-type': types[extname(p)] ?? 'application/octet-stream' }); res.end(body);
  } catch { res.writeHead(404); res.end(); }
}).listen(4317);
const url = 'http://127.0.0.1:4317/index.html';
const out = new URL('../docs/media/', import.meta.url).pathname;

const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const t0 = Date.now();
await page.goto(url);
await page.waitForFunction(() => window.__teach?.screen === 'title');
console.log('title ready in', Date.now() - t0, 'ms');
await page.waitForTimeout(800);
await page.screenshot({ path: out + 'title.png' });

// Level 1: play with keyboard
await page.keyboard.press('Space');
await page.waitForTimeout(400);
await page.keyboard.down('ArrowRight');
for (let i = 0; i < 150; i++) {
  await page.waitForTimeout(60);
  if (await page.evaluate(() => window.__teach.sim.status === 'won')) break;
  const need = await page.evaluate(() => { const s = window.__teach.sim; const ahead = (d) => s.tileAt(Math.floor((s.p.x + 11 + d) / 32), Math.floor((s.p.y + 20) / 32)); return s.p.onGround && [24, 40, 56].some((d) => ahead(d) === '#' || ahead(d) === '^'); });
  if (need) { await page.keyboard.down('Space'); await page.waitForTimeout(260); await page.keyboard.up('Space'); }
  if (i === 18) await page.screenshot({ path: out + 'level1-run.png' });
}
await page.keyboard.up('ArrowRight');
const l1 = await page.evaluate(() => ({ screen: window.__teach.screen, status: window.__teach.sim.status, x: window.__teach.sim.p.x }));
console.log('level 1 after play:', JSON.stringify(l1));

// Level 2: the core hook — record a take on the plate, then walk through the door
await page.evaluate(() => window.__teach.startLevel(1));
await page.waitForTimeout(300);
await page.keyboard.down('ArrowRight'); await page.waitForTimeout(520); await page.keyboard.up('ArrowRight');
await page.waitForTimeout(400);
await page.keyboard.press('KeyR');
await page.waitForTimeout(150);
await page.keyboard.down('ArrowRight'); await page.waitForTimeout(1500);
await page.screenshot({ path: out + 'level2-echo-holds-door.png' });
await page.waitForTimeout(2600); await page.keyboard.up('ArrowRight');
await page.waitForTimeout(900);
const l2 = await page.evaluate(() => ({ screen: window.__teach.screen, takes: window.__teach.sim.takes.length, status: window.__teach.sim.status }));
console.log('level 2 after play:', JSON.stringify(l2));
await page.screenshot({ path: out + 'level2-docked.png' });

// Later level for visuals: final calibration with a couple of takes
await page.evaluate(() => window.__teach.startLevel(9));
await page.waitForTimeout(2400);
await page.keyboard.down('ArrowRight'); await page.waitForTimeout(300); await page.keyboard.up('ArrowRight');
await page.waitForTimeout(300); await page.keyboard.press('KeyR');
await page.keyboard.down('ArrowRight'); await page.waitForTimeout(700); await page.keyboard.up('ArrowRight');
await page.keyboard.press('Space'); await page.waitForTimeout(250);
await page.screenshot({ path: out + 'level10-gameplay.png' });

// fps estimate over 2 s
const fps = await page.evaluate(() => new Promise((r) => { let n = 0; const s = performance.now(); const f = () => { n++; if (performance.now() - s < 2000) requestAnimationFrame(f); else r(n / 2); }; requestAnimationFrame(f); }));
console.log('headless fps (software GL, indicative only):', fps);

// Window sizes required by the jam
for (const [w, h] of [[1366, 768], [2560, 1440], [3440, 1440], [1024, 640]]) {
  await page.setViewportSize({ width: w, height: h });
  await page.waitForTimeout(300);
  await page.screenshot({ path: out + `size-${w}x${h}.png` });
}
await page.setViewportSize({ width: 1920, height: 1080 });
await page.evaluate(() => window.__teach.startLevel(0));
await page.keyboard.press('Escape'); await page.waitForTimeout(200);
await page.screenshot({ path: out + 'pause.png' });
await page.keyboard.press('Escape');
await page.keyboard.press('Escape');

console.log('errors:', errors.length ? errors : 'none');
await browser.close(); server.close();
process.exit(errors.length ? 1 : 0);
