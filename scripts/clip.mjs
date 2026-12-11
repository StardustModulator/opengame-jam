// Records a gameplay clip (webm) of the real game playing recorded solutions. Run `npm run build` first.
import { chromium } from 'playwright';
import { readFileSync, renameSync, readdirSync, mkdirSync, rmSync } from 'node:fs';
import { serve } from './serve.mjs';

const sol = JSON.parse(readFileSync(new URL('./solutions.json', import.meta.url), 'utf8'));
const tmp = new URL('../.clip-tmp/', import.meta.url).pathname;
rmSync(tmp, { recursive: true, force: true }); mkdirSync(tmp, { recursive: true });
const server = serve(4318);
// Playwright's bundled Chromium if installed, otherwise the system Chrome (no browser download needed)
const launchOpts = { args: ['--renderer-process-limit=1', '--disable-dev-shm-usage', '--disable-gpu', '--js-flags=--max-old-space-size=256'] };
const browser = await chromium.launch(launchOpts).catch(() => chromium.launch({ ...launchOpts, channel: 'chrome' }));
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: { dir: tmp, size: { width: +(process.env.CLIP_W ?? 960), height: +(process.env.CLIP_H ?? 540) } } });
const page = await ctx.newPage();
await page.goto('http://127.0.0.1:4318/index.html');
await page.waitForFunction(() => window.__teach?.screen === 'title');
await page.waitForTimeout(2500);
for (const name of (process.env.LEVELS ?? 'HOLD,UPSWING,PIGGYBACK,RUSH HOUR,SHAFT').split(',')) {
  const idx = await page.evaluate((n) => window.__teach.levelIndexOf(n), name);
  await page.evaluate(([k, ops]) => window.__teach.play(k, ops, 1.2), [idx, sol[name]]);
  for (let w = 0; w < 800; w++) { await page.waitForTimeout(50); if (await page.evaluate(() => window.__teach.screen === 'won')) break; }
  await page.waitForTimeout(1400);
}
await ctx.close(); await browser.close(); server.close();
const f = readdirSync(tmp).find((x) => x.endsWith('.webm'));
const out = new URL(`../docs/media/${process.env.OUT ?? 'gameplay-clip.webm'}`, import.meta.url).pathname;
renameSync(tmp + f, out);
rmSync(tmp, { recursive: true, force: true });
console.log('clip saved', out);
