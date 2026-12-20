// Records a gameplay clip (webm) of the real game playing recorded solutions. Run `npm run build` first.
//   node scripts/clip.mjs                                      writes docs/development/gameplay-clip.webm
//   LEVELS=HOLD,SHAFT OUT=short.webm CLIP_W=1280 CLIP_H=720 node scripts/clip.mjs
// OUT is a file name inside docs/development/, never a path, and an existing file is never replaced: pick a new name.
// The clip is copied there only after every chosen mission reached its result screen. The raw recording stays in a
// private folder under the system temp folder (TMPDIR), also after a failure. This script deletes nothing.
import { chromium } from 'playwright';
import { once } from 'node:events';
import { constants, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from './serve.mjs';

// every setting is checked before a server, browser or folder exists
const sol = JSON.parse(readFileSync(new URL('./solutions.json', import.meta.url), 'utf8'));
const check = (cond, msg) => { if (!cond) throw new Error(msg); };
const name = process.env.OUT ?? 'gameplay-clip.webm';
check(/^[A-Za-z0-9][A-Za-z0-9._-]*\.webm$/.test(name), `OUT must be a plain .webm file name (letters, digits, dot, dash, underscore), got ${JSON.stringify(name)}`);
const folder = fileURLToPath(new URL('../docs/development/', import.meta.url)), out = join(folder, name);
check(!existsSync(out), `${out} already exists and will not be replaced: choose another name with OUT=<name>.webm`);
const missions = (process.env.LEVELS ?? 'HOLD,UPSWING,PIGGYBACK,RUSH HOUR,SHAFT').split(',');
for (const m of missions) check(Object.hasOwn(sol, m), `LEVELS: no recorded solution for ${JSON.stringify(m)}`);
const size = { width: +(process.env.CLIP_W ?? 960), height: +(process.env.CLIP_H ?? 540) };
check(Object.values(size).every((v) => Number.isInteger(v) && v > 0), 'CLIP_W and CLIP_H must be whole numbers above 0');

const server = serve(0);
await once(server, 'listening');
let browser;
try {
  const tmp = mkdtempSync(join(tmpdir(), 'teach-mode-clip-')); // readable by this user only
  console.log('raw recording kept in', tmp);
  // Playwright's bundled Chromium if installed, otherwise the system Chrome (no browser download needed)
  const launchOpts = { args: ['--renderer-process-limit=1', '--disable-dev-shm-usage', '--disable-gpu', '--js-flags=--max-old-space-size=256'] };
  browser = await chromium.launch(launchOpts).catch(() => chromium.launch({ ...launchOpts, channel: 'chrome' }));
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: { dir: tmp, size } });
  const page = await ctx.newPage(), t0 = performance.now(), video = page.video(), errors = [];
  const at = () => `${((performance.now() - t0) / 1000).toFixed(2)}s`; // the video starts with the page, so this is close to clip time
  page.on('pageerror', (e) => errors.push(`pageerror ${e}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console ${m.text()}`); });
  page.on('requestfailed', (r) => errors.push(`request failed ${r.url()}`));
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`HTTP ${r.status()} ${r.url()}`); });
  const clean = (when) => check(!errors.length, `${when}: ${errors.join(' | ')}`);

  const reply = await page.goto(`http://127.0.0.1:${server.address().port}/index.html`);
  check(reply.ok(), `dist/index.html answered HTTP ${reply.status()}: run npm run build first`);
  await page.waitForFunction(() => window.__teach?.screen === 'title');
  await page.waitForTimeout(2500);
  clean('title');
  for (const mission of missions) {
    const idx = await page.evaluate((n) => window.__teach.levelIndexOf(n), mission);
    check(idx >= 0, `${mission}: this build has no such mission`);
    await page.evaluate(([k, ops]) => window.__teach.play(k, ops, 1.2), [idx, sol[mission]]);
    const start = at(), limit = Math.max(60000, sol[mission].length * 50); // at least 3x real time
    // ends on the result screen, or as soon as the inputs run out without a win
    const end = await page.waitForFunction((n) => {
      const a = window.__teach, s = a.sim;
      if (s.def.name !== n) return `${s.def.name} is running instead`;
      if (a.screen === 'won') return 'won';
      return a.playing || s.status === 'won' ? '' : `the replay ended without a win (${s.status})`;
    }, mission, { polling: 50, timeout: limit }).then((h) => h.jsonValue(), (e) => { throw new Error(`${mission}: no win within ${limit / 1000}s, clip not saved (${String(e).split('\n')[0]})`, { cause: e }); });
    const won = at();
    check(end === 'won', `${mission}: ${end}, clip not saved`);
    await page.waitForTimeout(1400);
    clean(mission);
    console.log(`${mission}: start ${start}, won ${won}`);
  }
  await ctx.close(); // finishes the video file
  const raw = await video.path();
  check(statSync(raw).size > 0, `empty recording ${raw}`);
  mkdirSync(folder, { recursive: true });
  copyFileSync(raw, out, constants.COPYFILE_EXCL); // fails rather than replace a file that appeared meanwhile
  console.log('clip saved', out);
} finally {
  try { await browser?.close(); } finally { server.close(); }
}
