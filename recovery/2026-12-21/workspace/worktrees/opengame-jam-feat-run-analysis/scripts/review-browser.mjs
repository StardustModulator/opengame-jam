// Drives the run review with real clicks and keys. Node 24+ (loads the TypeScript sim to plan the runs).
// After `npm run build`: node scripts/review-browser.mjs            serves dist/
//                        node scripts/review-browser.mjs game.html  opens the portable file offline
// Takes no screenshots unless SHOTS=<folder> is supplied: then review-1280x800.png and review-390x844.png, a real run
// with three faults and the second one selected. Files of those names in that folder are replaced.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';
import { faultOps, MISSION } from './fault-run.ts';

const SHOTS = process.env.SHOTS ?? '';
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const file = process.argv[2], server = file ? null : serve(+(process.env.REVIEW_PORT ?? 0));
if (server) await once(server, 'listening');
const url = file ? pathToFileURL(file).href : `http://127.0.0.1:${server.address().port}/index.html`;
const options = { args: ['--disable-gpu', '--disable-dev-shm-usage'] };
const browser = await chromium.launch(options).catch(() => chromium.launch({ ...options, channel: 'chrome' }));
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  const page = await context.newPage(), errors = [], foreign = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('request', (r) => { if (!r.url().startsWith(file ? url : new URL(url).origin) && !r.url().startsWith('data:')) foreign.push(r.url()); });
  if (file) await context.setOffline(true);
  await page.addInitScript(() => { // a hand-cranked clock, as in blackout-browser.mjs
    let queue = [], now = 0;
    window.requestAnimationFrame = (f) => queue.push(f);
    window.fast = (n = 1) => { now ||= performance.now(); while (n--) { now += 99.9; const batch = queue; queue = []; batch.forEach((f) => f(now)); } };
  });
  await page.goto(url); await page.evaluate(() => window.fast(3));
  await page.evaluate(() => document.fonts.ready);
  assert.deepEqual(await page.evaluate(() => ['16px "Dune Rise"', '16px Roboto', '700 16px Roboto'].map((f) => document.fonts.check(f))), [true, true, true]);
  assert.equal(await page.evaluate(() => [...document.fonts].filter((f) => f.status === 'loaded').length), 3, 'all three faces really loaded');
  assert(await page.evaluate(() => [...document.querySelectorAll('#art img')].every((i) => i.complete && i.naturalWidth > 0)), 'all artwork decoded');

  const screen = () => page.evaluate(() => window.__teach.screen);
  const open = async (count) => {
    const ops = faultOps(count);
    await page.evaluate(([i, o]) => { const a = window.__teach; a.play(i, o, 0); for (let k = 0; a.screen === 'play' && k < o.length; k++) window.fast(); window.fast(2); }, [MISSION, ops]);
    assert.equal(await screen(), 'won');
    assert.equal(await page.evaluate(() => window.__teach.run.causes.length), count, 'deaths in the real game');
    await page.keyboard.press('c');
    assert.equal(await screen(), 'review');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'review-title');
  };
  // the dialog's close event is asynchronous; poll on a timer, because the page's animation frames are cranked by hand
  const leave = async () => { await page.keyboard.press('Escape'); await page.waitForFunction(() => window.__teach.screen === 'won', null, { polling: 50, timeout: 5000 }); };
  const state = () => page.evaluate(() => {
    const q = (s) => document.querySelector(`#review ${s}`), ring = q('.fault.selected circle');
    return { count: q('.fault-card h3')?.textContent, text: q('.fault-card')?.textContent, at: ring && [+ring.getAttribute('cx'), +ring.getAttribute('cy')] };
  });
  const recorded = (n) => page.evaluate((k) => { const f = window.__teach.run.causes[k - 1]; return { at: [Math.round(f.x), Math.round(f.y)], when: `${(f.t / 60).toFixed(2)}s` }; }, n);
  const shows = async (n, total) => {
    const s = await state(), r = await recorded(n);
    assert.equal(s.count, `Fault ${n} of ${total}`); assert.deepEqual(s.at, r.at, 'highlight = recorded position'); assert(s.text.includes(r.when), 'time = recorded time');
  };

  await open(0);
  assert.equal(await page.locator('#review [data-fault-nav]').count(), 0); assert((await page.locator('#review .map').textContent()).includes('No faults on this mission'));
  await leave();
  assert.equal(await page.evaluate(() => document.activeElement.id), 'game', 'Escape returns to the game');

  await open(1); await shows(1, 1);
  assert.equal(await page.locator('#review [data-fault-nav]').count(), 0);
  await page.locator('[data-action=close]').click(); assert.equal(await screen(), 'won');

  await open(55); await shows(55, 55);
  assert((await page.locator('#review .map').textContent()).includes('Showing the last 40 of 55 faults'));
  const tick = await page.evaluate(() => window.__teach.sim.t), previous = page.locator('[data-fault-nav=previous]'), next = page.locator('[data-fault-nav=next]');
  await previous.click(); await shows(54, 55);
  await page.keyboard.press('ArrowLeft'); await shows(53, 55);
  await page.keyboard.press('Home'); await shows(16, 55);
  assert.equal(await previous.getAttribute('aria-disabled'), 'true');
  await page.keyboard.press('Enter'); await shows(16, 55);
  assert(await previous.evaluate((b) => b === document.activeElement), 'reaching the end keeps the focus');
  await next.focus(); await page.keyboard.press('Space'); await shows(17, 55);
  await page.keyboard.press('End'); await shows(55, 55);
  await page.evaluate(() => window.fast(5));
  assert.equal(await page.evaluate(() => window.__teach.sim.t), tick, 'inspection never replays the run');
  for (let i = 0; i < 20; i++) { await page.keyboard.press('Tab'); assert(await page.evaluate(() => document.activeElement === document.body || document.querySelector('#review').contains(document.activeElement)), 'Tab stays in the dialog'); }

  for (const [width, height] of [[320, 568], [390, 844], [568, 320], [844, 390], [1280, 800]]) {
    await page.setViewportSize({ width, height });
    const box = await page.evaluate(() => {
      const d = document.querySelector('#review'), r = d.getBoundingClientRect();
      return { fits: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, wide: d.scrollWidth - d.clientWidth,
        small: [...d.querySelectorAll('button')].filter((b) => b.getBoundingClientRect().height < 44).length };
    });
    assert.deepEqual(box, { fits: true, wide: 0, small: 0 }, `dialog at ${width}x${height}`);
    await previous.scrollIntoViewIfNeeded(); await previous.click({ trial: true });
  }
  // the selection belongs to one opening of one run
  await previous.click(); await shows(54, 55);
  await leave();
  await page.keyboard.press('c'); await shows(55, 55);
  await page.locator('[data-action=retry]').click(); assert.equal(await screen(), 'play');
  await open(3); await shows(3, 3);

  const credits = page.locator('#review .credits a');
  if (file) {
    const [download] = await Promise.all([page.waitForEvent('download'), credits.click()]);
    assert.equal(download.suggestedFilename(), 'TEACH-MODE-credits.txt');
  } else {
    const reply = await page.request.get(new URL(await credits.getAttribute('href'), page.url()).href);
    assert(reply.ok() && (await reply.text()).includes('FreeGameAssets'));
  }
  if (SHOTS) {
    await previous.click(); await shows(2, 3); // the middle fault, so both fault buttons are live
    await page.mouse.move(0, 0); // no hover colour in the picture
    for (const [width, height] of [[1280, 800], [390, 844]]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => window.fast(2)); // the canvas behind the dialog redraws only when cranked
      const hidden = await page.evaluate(() => {
        const d = document.querySelector('#review'); d.scrollTop = 0;
        d.querySelector('.fault-nav').scrollIntoView({ block: 'nearest', behavior: 'instant' }); // scroll-padding clears the sticky buttons
        // top, middle and bottom of each must be on screen with nothing drawn over them
        return ['#review-title', '.fault.selected', '.fault-card', '[data-fault-nav=previous]', '[data-fault-nav=next]'].filter((q) => {
          const e = d.querySelector(q), r = e.getBoundingClientRect(), x = r.left + r.width / 2;
          return ![r.top + 2, r.top + r.height / 2, r.bottom - 2].every((y) => e.contains(document.elementFromPoint(x, y)));
        });
      });
      assert.deepEqual(hidden, [], `readable in the ${width}x${height} picture`);
      await page.screenshot({ path: join(SHOTS, `review-${width}x${height}.png`) });
    }
    console.log('review pictures saved in', SHOTS);
  }
  assert.deepEqual(errors, []); assert.deepEqual(foreign, []);
  console.log(`review in browser (${file ? 'portable, offline' : 'dist'}): 0, 1, 3 and 55 real faults, keys, focus, reset, five sizes and credits passed`);
} finally { await browser.close(); server?.close(); }
