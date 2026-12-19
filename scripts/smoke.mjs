// Headless smoke test. Run `npm run build` first. Serves dist/, plays, saves screenshots to docs/media/.
// Each phase runs in a fresh page so a memory-starved box does not take the whole run down.
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { serve } from './serve.mjs';

const sol = JSON.parse(readFileSync(new URL('./solutions.json', import.meta.url), 'utf8'));
const PORT = +(process.env.SMOKE_PORT ?? 4317); // override if another checkout is running its smoke test
const server = serve(PORT);
const url = `http://127.0.0.1:${PORT}/index.html`;
const out = new URL('../docs/media/', import.meta.url).pathname;
const VW = +(process.env.VW ?? 1920), VH = +(process.env.VH ?? 1080);
// Playwright's bundled Chromium if installed, otherwise the system Chrome (no browser download needed)
const launchOpts = { args: ['--renderer-process-limit=1', '--disable-dev-shm-usage', '--disable-gpu', '--js-flags=--max-old-space-size=256'] };
const browser = await chromium.launch(launchOpts).catch(() => chromium.launch({ ...launchOpts, channel: 'chrome' }));
const errors = [];
const results = {};

async function phase(name, fn, tries = 5, vp = { width: VW, height: VH }) {
  for (let t = 1; t <= tries; t++) {
    const page = await browser.newPage({ viewport: vp });
    let crashed = false;
    page.on('crash', () => { crashed = true; });
    page.on('pageerror', (e) => errors.push(`${name}: ${e}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`${name}: ${m.text()}`); });
    page.on('requestfailed', (r) => errors.push(`${name}: request failed ${r.url()}`));
    page.on('response', (r) => { if (r.status() >= 400) errors.push(`${name}: HTTP ${r.status()} ${r.url()}`); });
    try {
      const t0 = Date.now();
      await page.goto(url);
      await page.waitForFunction(() => window.__teach?.screen === 'title', null, { timeout: 120000 });
      results[`${name} load ms`] = Date.now() - t0;
      await fn(page);
      await page.close();
      return;
    } catch (e) {
      await page.close().catch(() => {});
      if (!crashed || t === tries) { errors.push(`${name}: ${String(e).split('\n')[0]}`); return; }
      console.log(`${name}: renderer crashed (box memory pressure?), retry ${t}`);
    }
  }
}

await phase('title', async (page) => { await page.waitForTimeout(1200); await page.screenshot({ path: out + 'title.png' }); });

await phase('level1-keyboard', async (page) => {
  await page.keyboard.press('Space');
  await page.waitForTimeout(300);
  await page.keyboard.down('ArrowRight');
  for (let i = 0; i < 400; i++) {
    await page.waitForTimeout(60);
    if (await page.evaluate(() => window.__teach.sim.status === 'won')) break;
    if (await page.evaluate(()=>window.__teach.sim.lockTick>0)) { await page.keyboard.up('ArrowRight'); await page.waitForFunction(()=>window.__teach.sim.inBand);await page.keyboard.press('e');break; }
    const need = await page.evaluate(() => { const s = window.__teach.sim; const ahead = (d) => s.tileAt(Math.floor((s.p.x + 11 + d) / 32), Math.floor((s.p.y + 20) / 32)); return s.p.onGround && [24, 40, 56].some((d) => ahead(d) === '#' || ahead(d) === '^'); });
    if (need) { await page.keyboard.down('Space'); await page.waitForTimeout(260); await page.keyboard.up('Space'); }
  }
  await page.keyboard.up('ArrowRight');
  results['level 1 by keyboard'] = await page.evaluate(() => window.__teach.sim.status);
});

await phase('level2-keyboard', async (page) => {
  await page.evaluate(() => window.__teach.startLevel(1));
  await page.waitForTimeout(300);
  await page.keyboard.down('ArrowRight'); await page.waitForTimeout(520); await page.keyboard.up('ArrowRight');
  await page.waitForTimeout(400);
  await page.keyboard.press('KeyR');
  await page.waitForTimeout(150);
  await page.keyboard.down('ArrowRight'); await page.waitForTimeout(1500);
  await page.screenshot({ path: out + 'level02-echo-holds-door.png' });
  await page.waitForFunction(()=>window.__teach.sim.lockTick>0); await page.keyboard.up('ArrowRight');
  await page.waitForFunction(()=>window.__teach.sim.inBand);await page.keyboard.press('e');
  await page.waitForTimeout(900);
  results['level 2 by keyboard'] = await page.evaluate(() => window.__teach.screen);
  await page.screenshot({ path: out + 'level02-docked.png' });
});

await phase('death', async (page) => {
  await page.evaluate(() => window.__teach.startLevel(0));
  await page.waitForTimeout(200);
  await page.evaluate(() => { const s = window.__teach.sim; s.p.x = 18 * 32 - 30; s.p.y = 13 * 32; s.p.vx = 3; });
  for (let i = 0; i < 40; i++) { await page.waitForTimeout(20); if (await page.evaluate(() => window.__teach.sim.status === 'dead')) break; }
  await page.waitForTimeout(160);
  await page.screenshot({ path: out + 'death-debris.png' });
});

// Every level: play the recorded solver solution in the real game.
const shots = { 'PIGGYBACK': 0.82, 'SHAFT': 0.8, 'RUSH HOUR': 0.62, 'FINAL CALIBRATION': 0.93, 'BELTWAY': 0.7, 'POWER LIFT': 0.85, 'DOUBLE TAP': 0.55, 'UPSWING': 0.8, 'TOWER': 0.85, 'DRY RUN': 0.9 };
const names = Object.keys(sol);
let docked = 0;
for (const name of names) {
  await phase(`solution ${name}`, async (page) => {
    const idx = await page.evaluate((n) => window.__teach.levelIndexOf(n), name);
    await page.evaluate(([k, ops]) => window.__teach.play(k, ops, 0), [idx, sol[name]]);
    const frac = shots[name], total = sol[name].length;
    let shot = false;
    for (let w = 0; w < 800; w++) {
      await page.waitForTimeout(50);
      const st = await page.evaluate(() => ({ s: window.__teach.sim.status, i: window.__teach.progress }));
      if (frac && !shot && st.i >= frac * total) { await page.screenshot({ path: out + `level${String(idx + 1).padStart(2, '0')}-${name.toLowerCase().replace(/[^a-z]+/g, '-')}.png` }); shot = true; }
      if (st.s === 'won') { docked++; return; }
    }
    throw new Error(`${name} solution did not dock in the browser`);
  }, 6, { width: 1280, height: 720 }); // smaller canvas: less renderer memory on a shared box
}
results['recorded solutions docked in browser'] = `${docked}/${names.length}`;

await phase('menus', async (page) => {
  await page.evaluate(() => window.__teach.startLevel(5));
  await page.waitForTimeout(300);
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  await page.screenshot({ path: out + 'pause.png' });
  // pause menu: RESUME, RESTART LEVEL, LEVEL SELECT, SETTINGS (wraps)
  await page.keyboard.press('ArrowUp'); await page.keyboard.press('Enter'); await page.waitForTimeout(200);
  if (await page.evaluate(() => window.__teach.screen) !== 'settings') throw new Error('pause menu did not open settings');
  await page.screenshot({ path: out + 'settings.png' });
  await page.keyboard.press('Escape'); await page.keyboard.press('ArrowUp'); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  if (await page.evaluate(() => window.__teach.screen) !== 'select') throw new Error('pause menu did not open level select');
  results['headless fps (software rendering, indicative)'] = await page.evaluate(() => new Promise((r) => { let n = 0; const s = performance.now(); const f = () => { n++; if (performance.now() - s < 2000) requestAnimationFrame(f); else r(n / 2); }; requestAnimationFrame(f); }));
});

// Level select: a v0.9 (v1, index-keyed) save migrates, every level has a card, cards fit the window.
await phase('level-select', async (page) => {
  await page.evaluate(() => {
    const best = {}; for (let i = 0; i < 12; i++) best[i] = { gears: 1 + (i % 3), time: 5, takes: 1 };
    localStorage.removeItem('teachmode.save.v2');
    localStorage.setItem('teachmode.save.v1', JSON.stringify({ unlocked: 13, best }));
  });
  await page.reload();
  await page.waitForFunction(() => window.__teach?.screen === 'title', null, { timeout: 120000 });
  await page.keyboard.press('KeyL'); await page.waitForTimeout(400);
  const info = await page.evaluate(() => ({ n: window.__teach.levelCount, rects: window.__teach.selectRects, unlocked: window.__teach.unlocked, w: innerWidth, h: innerHeight }));
  if (info.n !== names.length) throw new Error(`game has ${info.n} levels, solutions.json has ${names.length}`);
  if (info.rects.length !== info.n) throw new Error(`level select shows ${info.rects.length} cards, expected ${info.n}`);
  if (info.unlocked < 13) throw new Error(`v1 save migration lost unlocks (${info.unlocked})`);
  // BACK button top edge is at innerHeight - 110 * ui (same ui formula as the game)
  const backTop = (w, h) => h - 110 * Math.max(0.7, Math.min(1.8, Math.min(w / 1500, h / 860)));
  const offscreen = info.rects.filter((r) => r.x < 0 || r.y < 0 || r.x + r.w > info.w || r.y + r.h > backTop(info.w, info.h));
  if (offscreen.length) throw new Error(`${offscreen.length} level cards off screen / under BACK`);
  results['level select cards'] = `${info.rects.length}/${info.n}, unlocked after v1 migration ${info.unlocked}`;
  await page.screenshot({ path: out + 'level-select.png' });
  for (const [w, h] of [[1024, 640], [1366, 768]]) {
    await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(300);
    const r = await page.evaluate(() => window.__teach.selectRects);
    if (r.length !== info.n || r.some((q) => q.x < 0 || q.x + q.w > w || q.y + q.h > backTop(w, h))) throw new Error(`level cards overflow at ${w}x${h}`);
    if (w === 1024) await page.screenshot({ path: out + `level-select-${w}x${h}.png` });
  }
  await page.evaluate(() => { localStorage.removeItem('teachmode.save.v1'); localStorage.removeItem('teachmode.save.v2'); });
});

await phase('sizes', async (page) => {
  await page.evaluate(() => window.__teach.startLevel(window.__teach.levelIndexOf('DOUBLE TAP')));
  for (const [w, h] of [[1366, 768], [2560, 1440], [3440, 1440], [1024, 640]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(500);
    await page.screenshot({ path: out + `size-${w}x${h}.png` });
  }
});

console.log(JSON.stringify(results, null, 1));
console.log('errors:', errors.length ? errors : 'none');
await browser.close(); server.close();
process.exit(errors.length || docked !== names.length ? 1 : 0);