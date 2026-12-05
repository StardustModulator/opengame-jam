// Headless smoke test. Run `npm run build` first. Serves dist/, plays, saves screenshots to docs/media/.
// Each phase runs in a fresh page so a memory-starved box does not take the whole run down.
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { serve } from './serve.mjs';

const sol = JSON.parse(readFileSync(new URL('./solutions.json', import.meta.url), 'utf8'));
const server = serve(4317);
const url = 'http://127.0.0.1:4317/index.html';
const out = new URL('../docs/media/', import.meta.url).pathname;
const VW = +(process.env.VW ?? 1920), VH = +(process.env.VH ?? 1080);
const browser = await chromium.launch({ args: ['--renderer-process-limit=1'] });
const errors = [];
const results = {};

async function phase(name, fn, tries = 3) {
  for (let t = 1; t <= tries; t++) {
    const page = await browser.newPage({ viewport: { width: VW, height: VH } });
    let crashed = false;
    page.on('crash', () => { crashed = true; });
    page.on('pageerror', (e) => errors.push(`${name}: ${e}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`${name}: ${m.text()}`); });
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
  await page.waitForTimeout(2600); await page.keyboard.up('ArrowRight');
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
const shots = { 'PIGGYBACK': 0.82, 'SHAFT': 0.8, 'RUSH HOUR': 0.62, 'FINAL CALIBRATION': 0.93, 'BELTWAY': 0.7, 'POWER LIFT': 0.85, 'DOUBLE TAP': 0.55 };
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
  });
}
results['recorded solutions docked in browser'] = `${docked}/${names.length}`;

await phase('menus', async (page) => {
  await page.evaluate(() => window.__teach.startLevel(5));
  await page.waitForTimeout(300);
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  await page.screenshot({ path: out + 'pause.png' });
  await page.keyboard.press('ArrowUp'); await page.keyboard.press('Enter'); await page.waitForTimeout(200);
  await page.screenshot({ path: out + 'settings.png' });
  await page.keyboard.press('Escape'); await page.keyboard.press('ArrowUp'); await page.keyboard.press('ArrowUp'); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  await page.screenshot({ path: out + 'level-select.png' });
  results['headless fps (software rendering, indicative)'] = await page.evaluate(() => new Promise((r) => { let n = 0; const s = performance.now(); const f = () => { n++; if (performance.now() - s < 2000) requestAnimationFrame(f); else r(n / 2); }; requestAnimationFrame(f); }));
});

await phase('sizes', async (page) => {
  await page.evaluate(() => window.__teach.startLevel(15));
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
