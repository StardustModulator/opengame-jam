// Browser QA regression suite (36-mission BLACKOUT campaign). Run `npm run build` first, then `npm run qa`.
// Drives the production build with real keyboard/mouse/touch events and checks input, extraction, dash, rogue,
// rehearsal, flow, save, settings, audio-gesture, offline and window-size edge cases (history: QA-CODE.md).
// Writes no screenshots unless SHOTS=<folder> is supplied.
import { chromium } from 'playwright';
import { readFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { serve } from './serve.mjs';

const sol = JSON.parse(readFileSync(new URL('./solutions.json', import.meta.url), 'utf8'));
const SAVE = 'teachmode.save.v3';
const PORT = +(process.env.QA_PORT ?? 4318), ORIGIN = `http://127.0.0.1:${PORT}`, url = `${ORIGIN}/index.html`;
const SHOTS = process.env.SHOTS ?? '';
if (process.env.QA_SHOTS && !SHOTS) throw new Error('QA_SHOTS was replaced: pass the output folder as SHOTS=<folder>');
const server = serve(PORT);
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const launchOpts = { args: ['--renderer-process-limit=1', '--disable-dev-shm-usage', '--disable-gpu', '--js-flags=--max-old-space-size=256', '--autoplay-policy=user-gesture-required'] };
const browser = await chromium.launch(launchOpts).catch(() => chromium.launch({ ...launchOpts, channel: 'chrome' }));
const errors = [], passed = [], info = {};
const check = (cond, msg) => { if (!cond) throw new Error(msg); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const T = (page, expr, arg) => page.evaluate(expr, arg);

// Count AudioContext constructions so we can prove audio starts only after a gesture.
const AUDIO_SPY = () => {
  const AC = window.AudioContext; if (!AC) return;
  window.__acCount = 0;
  window.AudioContext = class extends AC { constructor(...a) { super(...a); window.__acCount++; } };
};

// every page a phase opens must be watched, or its errors go unreported
const watch = (page, local) => {
  page.on('pageerror', (e) => local.push(`pageerror ${e}`));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') local.push(`console.${m.type()} ${m.text()}`); });
  page.on('requestfailed', (r) => local.push(`request failed ${r.url()}`));
  page.on('response', (r) => { if (r.status() >= 400) local.push(`HTTP ${r.status()} ${r.url()}`); });
};

const ONLY = process.env.QA_ONLY; // e.g. QA_ONLY=pause to run matching phases only
async function phase(name, fn, { vp = { width: 1024, height: 640 }, ctx: ctxOpts = {}, init, tries = 3 } = {}) {
  if (ONLY && !name.includes(ONLY)) return;
  for (let t = 1; t <= tries; t++) {
    const context = await browser.newContext({ viewport: vp, ...ctxOpts });
    if (init) for (const f of [].concat(init)) await context.addInitScript(f);
    await context.addInitScript(AUDIO_SPY);
    const page = await context.newPage();
    let crashed = false;
    const local = [];
    page.on('crash', () => { crashed = true; });
    watch(page, local);
    try {
      await page.goto(url);
      await page.waitForFunction(() => window.__teach?.screen === 'title', null, { timeout: 60000 });
      await fn(page, context, local);
      check(!local.length, `console/page errors: ${local.join(' | ')}`);
      passed.push(name); console.log(`PASS ${name}`);
      await context.close();
      return;
    } catch (e) {
      await context.close().catch(() => {});
      if (!crashed || t === tries) { errors.push(`${name}: ${String(e).split('\n')[0]}`); console.log(`FAIL ${name}: ${String(e).split('\n')[0]}`); return; }
      console.log(`${name}: renderer crashed (memory pressure?), retry ${t}`);
    }
  }
}
const frames = (page, n = 3) => T(page, (k) => new Promise((r) => { let i = 0; const f = () => (++i >= k ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
const clickLabel = async (page, label) => {
  await frames(page, 2); // the button list is rebuilt by render(): let the current screen draw first
  const b = (await T(page, () => window.__teach.buttons)).find((q) => q.label === label);
  check(b, `no button "${label}" on screen ${await T(page, () => window.__teach.screen)}`);
  await page.mouse.click(b.x + b.w / 2, b.y + b.h / 2);
  await sleep(120);
};
const screen = (page) => T(page, () => window.__teach.screen);
// Replays a recorded solution. __teach.play starts the level with roll 1, so no echo may turn rogue: checked, not assumed.
async function playToDock(page, name) {
  const idx = await T(page, (n) => window.__teach.levelIndexOf(n), name);
  check(idx >= 0 && sol[name], `${name}: no such level or no recorded solution`);
  check(await T(page, ([k, ops]) => { window.__teach.play(k, ops, 0); return window.__teach.sim.roll; }, [idx, sol[name]]) === 1, `${name}: replay did not start with the rogue-free roll`);
  const end = Date.now() + Math.max(60000, sol[name].length * 50); // at least 3x real time
  while (Date.now() < end) {
    await sleep(50);
    const s = await T(page, () => { const q = window.__teach.sim; return { status: q.status, rogue: !!q.rogue || q.purged, playing: window.__teach.playing }; });
    check(!s.rogue, `${name}: an echo turned rogue during a replay`);
    if (s.status === 'won') return idx;
    check(s.playing, `${name}: replay ended without docking (${s.status})`);
  }
  throw new Error(`${name} did not dock`);
}
// Controlled set-up for an extraction: stand the robot in the iris with the cores restored. The win itself still has to
// come from real E presses, so it runs the game's win handler (assigning sim.status = 'won' skips it, saving included).
const toIris = (page, cores = true) => T(page, (c) => {
  const s = window.__teach.sim; if (c) { s.keys = s.keyCount; s.synced=true; } // controlled setup; duet itself tested with full routes
  s.p.x = s.exit.x + 9; s.p.y = s.exit.y; s.p.vx = s.p.vy = 0;
}, cores);
async function extract(page) {
  for (let presses = 0; presses < 15; presses++) {
    await page.waitForFunction(() => { const s = window.__teach.sim; return s.status === 'won' || (s.inBand && !s.cooldown); }, null, { timeout: 10000 });
    if (await T(page, () => window.__teach.sim.status === 'won')) return presses;
    await page.keyboard.press('KeyE'); await frames(page, 3);
  }
  throw new Error('15 E presses in the lit band did not open the iris');
}
const wonScreen = (page) => page.waitForFunction(() => window.__teach.screen === 'won', null, { timeout: 5000 });
// records every localStorage write from now on (until the page reloads)
const spyWrites = (page) => T(page, () => {
  window.__writes = []; const f = Storage.prototype.setItem;
  Storage.prototype.setItem = function (k, v) { window.__writes.push(k); return f.call(this, k, v); };
});

// 1. audio context is created only by a user gesture, not on load
await phase('audio-gesture', async (page) => {
  await sleep(800);
  check(await T(page, () => window.__acCount) === 0, 'AudioContext created before any user gesture');
  await page.keyboard.press('KeyL');
  check(await T(page, () => window.__acCount) === 1, 'AudioContext not created on first key press');
  await page.keyboard.press('Escape'); await page.mouse.click(5, 5);
  check(await T(page, () => window.__acCount) === 1, 'AudioContext created twice');
});

// 2. Tab must not move focus off the canvas (keys would stop reaching the game); Tab on title opens select
await phase('tab-focus', async (page) => {
  await page.mouse.click(5, 5); // title: click on empty space -> level select, focuses canvas
  check(await screen(page) === 'select', 'click on title background did not open select');
  await page.keyboard.press('Enter'); await sleep(100);
  check(await screen(page) === 'play', 'Enter on select did not start level 1');
  for (let i = 0; i < 3; i++) await page.keyboard.press('Tab');
  check(await T(page, () => document.activeElement?.id === 'game'), 'Tab moved focus off the game canvas');
  const x0 = await T(page, () => window.__teach.sim.p.x);
  await page.keyboard.down('ArrowRight'); await sleep(400); await page.keyboard.up('ArrowRight');
  check(await T(page, () => window.__teach.sim.p.x) > x0 + 20, 'keys stopped working after Tab');
});

// 3. stuck keys: blur, hidden tab, and Cmd/Ctrl combos must not leave a key held
await phase('stuck-keys', async (page) => {
  await T(page, () => window.__teach.startLevel(0)); await sleep(100);
  await page.keyboard.down('ArrowRight'); await sleep(100);
  check((await T(page, () => window.__teach.held)).includes('ArrowRight'), 'ArrowRight not held');
  await T(page, () => window.dispatchEvent(new Event('blur')));
  check((await T(page, () => window.__teach.held)).length === 0, 'blur did not release held keys');
  await page.keyboard.up('ArrowRight');
  await page.keyboard.down('KeyD'); await sleep(50);
  await T(page, () => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  check((await T(page, () => window.__teach.held)).length === 0, 'hidden tab did not release held keys');
  await T(page, () => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); });
  await page.keyboard.up('KeyD');
  // Ctrl+D / Cmd+D (bookmark shortcut): the D must not become a held move key
  for (const mod of ['Control', 'Meta']) {
    await page.keyboard.down(mod); await page.keyboard.down('KeyD'); await sleep(50);
    check(!(await T(page, () => window.__teach.held)).includes('KeyD'), `${mod}+D held D as game input`);
    await page.keyboard.up('KeyD'); await page.keyboard.up(mod);
  }
  // holding D, then a Cmd chord: macOS drops D's keyup, so releasing Meta must release everything
  await page.keyboard.down('KeyD'); await page.keyboard.down('Meta'); await page.keyboard.up('Meta');
  check((await T(page, () => window.__teach.held)).length === 0, 'Meta release did not clear held keys');
  await page.keyboard.up('KeyD');
  // opposite keys together: no movement, no crash
  await T(page, () => window.__teach.startLevel(0)); await sleep(100);
  await page.keyboard.down('ArrowLeft'); await page.keyboard.down('ArrowRight'); await sleep(200);
  const x0 = await T(page, () => window.__teach.sim.p.x); await sleep(300);
  check(Math.abs(await T(page, () => window.__teach.sim.p.x) - x0) < 0.01, 'left+right together moved the robot');
  await page.keyboard.up('ArrowLeft'); await page.keyboard.up('ArrowRight');
});

// 4. R/Z/ENTER while docked must not cancel the result; nothing breaks while dead
await phase('docked-and-dead-keys', async (page) => {
  await playToDock(page, 'HOLD');
  for (const k of ['KeyR', 'KeyZ', 'Enter', 'Backspace']) { await page.keyboard.press(k); check(await T(page, () => window.__teach.sim.status) === 'won', `${k} while docked cancelled the dock`); }
  await page.waitForFunction(() => window.__teach.screen === 'won', null, { timeout: 5000 });
  check(await T(page, () => window.__teach.sim.takes.length) === 1, 'docked keys changed the take count');
  // dead: R is ignored, Z (undo) and ENTER recover immediately
  await T(page, () => window.__teach.startLevel(window.__teach.levelIndexOf('HOLD'))); await sleep(100);
  await page.keyboard.down('ArrowRight'); await sleep(300); await page.keyboard.up('ArrowRight');
  await page.keyboard.press('KeyR'); check(await T(page, () => window.__teach.sim.takes.length) === 1, 'R did not commit');
  await T(page, () => { const s = window.__teach.sim; s.p.y = s.rows * 32 + 100; }); await sleep(100);
  check(await T(page, () => window.__teach.sim.status) === 'dead', 'fall did not kill');
  await page.keyboard.press('KeyR'); check(await T(page, () => window.__teach.sim.takes.length) === 1, 'R while dead committed');
  await page.keyboard.press('KeyZ');
  check(await T(page, () => window.__teach.sim.status === 'play' && window.__teach.sim.takes.length === 0), 'Z while dead did not undo + recover');
  await sleep(400);
  const run = () => T(page, () => { const s = window.__teach.sim; return { status: s.status, takes: s.takes.length, t: s.t, attempts: s.attempts }; });
  const r0 = await run(); check(r0.t >= 10, `run clock is not advancing (${r0.t})`);
  await page.keyboard.press('KeyZ'); // nothing to undo: denied, and the run goes on
  const r1 = await run();
  check(r1.status === 'play' && r1.takes === 0 && r1.attempts === r0.attempts && r1.t >= r0.t, `Z with nothing to undo disturbed the run ${JSON.stringify(r1)}`);
  await page.keyboard.press('Enter');
  const r2 = await run();
  check(r2.status === 'play' && r2.attempts === r1.attempts + 1 && r2.t < r1.t, `ENTER did not restart ${JSON.stringify(r2)}`);
});

// 5. a frozen timer (dead/docked) must not tick 60 times a second
await phase('timer-tick-frozen', async (page) => {
  await T(page, () => window.__teach.startLevel(window.__teach.levelIndexOf('ONE-SHOT'))); await sleep(100);
  const before = await T(page, () => { const s = window.__teach.sim; s.timers[0] = 30; s.status = 'dead'; s.deadTimer = 40; return window.__teach.timerTicks; });
  await sleep(400);
  const n = (await T(page, () => window.__teach.timerTicks)) - before;
  check(n === 0, `timer tick sound fired ${n} times while dead`);
});

// 6. pause menu: ESC and P both toggle; keyboard wrap-around; mouse on every item; pausing in the dock delay
await phase('pause-menu', async (page) => {
  await T(page, () => window.__teach.startLevel(2)); await sleep(100);
  await page.keyboard.press('KeyP'); check(await screen(page) === 'pause', 'P did not pause');
  await page.keyboard.press('KeyP'); check(await screen(page) === 'play', 'P did not resume');
  await page.keyboard.press('Escape'); check(await screen(page) === 'pause', 'ESC did not pause');
  const t0 = await T(page, () => window.__teach.sim.t); await sleep(300);
  check(await T(page, () => window.__teach.sim.t) === t0, 'sim runs while paused');
  await clickLabel(page, 'RESUME'); check(await screen(page) === 'play', 'RESUME click');
  await page.keyboard.press('Escape'); await clickLabel(page, 'RESTART LEVEL'); check(await screen(page) === 'play', 'RESTART click');
  await page.keyboard.press('Escape'); await clickLabel(page, 'SETTINGS'); check(await screen(page) === 'settings', 'SETTINGS click');
  await clickLabel(page, 'BACK'); check(await screen(page) === 'pause', 'settings BACK did not return to pause');
  await clickLabel(page, 'LEVEL SELECT'); check(await screen(page) === 'select', 'LEVEL SELECT click');
  // dock delay: pause, wait, resume -> result screen still arrives, save written once
  const idx = await T(page, () => window.__teach.levelIndexOf('BOOT SEQUENCE'));
  await spyWrites(page);
  await T(page, ([k, ops]) => window.__teach.play(k, ops, 0), [idx, sol['BOOT SEQUENCE']]);
  // press ESC (a real keydown event) in the same frame the robot docks; the box may be too slow to do it from outside
  await T(page, () => new Promise((r) => { const f = () => { if (window.__teach.sim.status === 'won') { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape' })); r(); } else requestAnimationFrame(f); }; f(); }));
  check(await screen(page) === 'pause', 'ESC in the dock delay did not pause');
  await sleep(1200);
  check(await screen(page) === 'pause', 'dock delay ran through the pause menu');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.__teach.screen === 'won', null, { timeout: 5000 });
  const w = await T(page, (key) => ({ n: window.__writes.filter((k) => k === key).length, unlocked: window.__teach.unlocked }), SAVE);
  check(w.n === 1 && w.unlocked === 2, `pausing in the dock delay: save written ${w.n} times, unlocked ${w.unlocked}`);
});

// 7. title / select / settings keyboard + mouse, wrap-around, locked levels
await phase('menus-keyboard-mouse', async (page) => {
  await clickLabel(page, 'SETTINGS'); check(await screen(page) === 'settings', 'title SETTINGS');
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowDown'); // wraps back to VOLUME
  const v0 = (await T(page, () => window.__teach.settings)).volume;
  await page.keyboard.press('ArrowLeft');
  check(Math.abs((await T(page, () => window.__teach.settings)).volume - (v0 - 0.1)) < 1e-9, 'settings ↓ wrap / ← volume');
  await page.keyboard.press('ArrowUp'); await page.keyboard.press('Enter'); // BACK
  check(await screen(page) === 'title', 'settings BACK via keyboard');
  await clickLabel(page, 'LEVELS'); check(await screen(page) === 'select', 'title LEVELS');
  // fresh save: only test 1 unlocked; locked cards are not buttons and Enter on them is refused
  check(!(await T(page, () => window.__teach.buttons)).some((b) => b.label === 'CARD 2'), 'locked card is clickable');
  const r = (await T(page, () => window.__teach.selectRects))[1];
  await page.mouse.click(r.x + r.w / 2, r.y + r.h / 2); check(await screen(page) === 'select', 'clicking a locked card started it');
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('Enter'); check(await screen(page) === 'select', 'Enter on a locked card started it');
  await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft'); // 2 -> 1 -> 36 (wrap)
  await page.keyboard.press('Enter'); check(await screen(page) === 'select', 'wrapped to 36 and started a locked level');
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('Enter'); // 36 -> 1: only a real wrap lands on the unlocked card
  check(await T(page, () => window.__teach.screen === 'play' && window.__teach.sim.def.name === 'BOOT SEQUENCE'), 'select cursor did not wrap 1 -> 36 -> 1');
  await T(page, () => window.__teach.startLevel(-1));
  await clickLabel(page, 'BACK'); check(await screen(page) === 'title', 'select BACK');
  await page.keyboard.press('KeyL'); await page.keyboard.press('Escape'); check(await screen(page) === 'title', 'select ESC');
  await clickLabel(page, 'LEVELS'); await clickLabel(page, 'CARD 1'); check(await screen(page) === 'play', 'clicking card 1');
  // Space on title == PLAY button
  await T(page, () => window.__teach.startLevel(-1)); await page.keyboard.press('Escape');
  check(await screen(page) === 'title', 'ESC from select to title');
  await page.keyboard.press('Space'); check(await T(page, () => window.__teach.screen === 'play' && window.__teach.sim.def.name === 'BOOT SEQUENCE'), 'Space on title (new player) did not start test 1');
  // browser shortcut chords must not act in game: Ctrl+Z must not undo a take
  await T(page, () => window.__teach.startLevel(1)); await page.keyboard.down('ArrowRight'); await sleep(200); await page.keyboard.up('ArrowRight');
  await page.keyboard.down('Control'); await page.keyboard.press('KeyZ'); await page.keyboard.up('Control');
  await page.keyboard.press('KeyR'); await page.keyboard.down('Control'); await page.keyboard.press('KeyZ'); await page.keyboard.up('Control');
  check(await T(page, () => window.__teach.sim.takes.length) === 1, 'Ctrl+Z acted as undo');
});

// 7a. (v1.0.2, third pass) first-time-player UX (QA2-DOCS S1-S7)
// Records every fillText (text, px size, measured width) so copy, font floors and panel fit can be checked.
const TEXT_SPY = () => {
  window.__texts = [];
  const f = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function (s, x, y, ...r) {
    if (window.__texts.length > 4000) window.__texts.splice(0, 2000);
    const px = +(/(\d+(?:\.\d+)?)px/.exec(this.font)?.[1] ?? 0);
    window.__texts.push({ s: String(s), px, x, y, w: this.measureText(s).width, align: this.textAlign });
    return f.call(this, s, x, y, ...r);
  };
};
const drawn = async (page) => { await T(page, () => { window.__texts.length = 0; }); await frames(page, 2); return T(page, () => window.__texts); };
await phase('first-time-ux', async (page) => {
  const takes = () => T(page, () => window.__teach.sim.takes.length);
  const texts = () => drawn(page);
  // title: what a new player reads first (keys, rehearsal, mission count) is drawn, legible and inside the window
  const title = await texts(), count = await T(page, () => window.__teach.levelCount);
  check(count === 36 && Object.keys(sol).length === count, `${count} levels, ${Object.keys(sol).length} recorded solutions, expected 36`);
  for (const s of [`B L A C K O U T    /    ${[...String(count)].join(' ')}    M I S S I O N S`, 'Record a run. Your echo may turn on you.', 'B  /  REHEARSE ANY MISSION', 'SPACE  campaign   /   L  levels   /   M  music']) {
    const t = title.find((q) => q.s === s); check(t, `title text "${s}" not drawn`);
    check(t.px >= 11 && t.w < 1024 && t.y > 0 && t.y + t.px / 2 < 640, `title text "${s}" illegible or off screen: ${JSON.stringify(t)}`);
  }
  // S1: R before moving (the HOLD hint is on screen during the intro) is refused and keeps the tape
  await T(page, () => window.__teach.startLevel(window.__teach.levelIndexOf('HOLD'))); await sleep(200);
  await page.keyboard.press('KeyR');
  check(await takes() === 0, 'R at spawn before moving recorded an idle take');
  check(await T(page, () => window.__teach.toast) === 'MOVE FIRST, THEN RECORD', `idle R toast: ${await T(page, () => window.__teach.toast)}`);
  const card = await texts();
  for (const s of ['ASSEMBLY   //   2 OF 36', 'Walk onto the plate, then press R to commit a TAKE. Your echo will hold it.']) check(card.some((t) => t.s === s), `HOLD intro text "${s}" not drawn`);
  await sleep(700); await page.keyboard.press('KeyR');
  check(await takes() === 0, 'R after idling 0.9 s at spawn recorded an idle take');
  // S2: the LEVEL card fades as soon as the player moves (draw only)
  check(await T(page, () => window.__teach.intro) > 0.3, 'intro card already gone before any movement');
  await page.keyboard.down('ArrowRight'); await sleep(120);
  check(await T(page, () => window.__teach.intro) <= 0.3, 'intro card did not fade on the first movement');
  await sleep(200); await page.keyboard.up('ArrowRight');
  await page.keyboard.press('KeyR'); check(await takes() === 1, 'R after moving did not commit');
  // out of tape: the real reason is shown, not "move first"; Z refunds; after ENTER, idle R is refused again
  await page.keyboard.press('KeyR');
  check(await T(page, () => window.__teach.toast) === 'OUT OF TAPE — Z TO UNDO', 'out-of-tape toast');
  await page.keyboard.press('KeyZ'); check(await takes() === 0, 'Z did not refund');
  await page.keyboard.press('KeyR'); check(await takes() === 0, 'idle R right after undo recorded a take');
  // a jump in place is movement: it records
  await page.keyboard.press('Space'); await sleep(500); await page.keyboard.press('KeyR');
  check(await takes() === 1, 'R after jumping in place did not commit');
  // a level with no tape still says so
  await T(page, () => window.__teach.startLevel(0)); await sleep(100); await page.keyboard.press('KeyR');
  check(await T(page, () => window.__teach.toast) === 'NO TAPE IN THIS LEVEL', 'no-tape toast');
  check((await texts()).some((t) => t.s.endsWith('reach the iris · E on the lit band')), 'mission 1 does not teach the E extraction');
  // S3 + S7: HUD hint, controls line and out-of-tape line are >= 11 px at 1024x640 and say "ENTER restart"
  await T(page, () => window.__teach.startLevel(window.__teach.levelIndexOf('PIGGYBACK'))); await sleep(100);
  await page.keyboard.down('ArrowRight'); await sleep(200); await page.keyboard.up('ArrowRight'); await page.keyboard.press('KeyR');
  let tx = await texts();
  const find = (arr, pre) => arr.find((t) => t.s.startsWith(pre));
  for (const pre of ['E pulse', 'OUT OF TAPE · Z undo · ENTER restart', 'TAPE', 'The lift alone']) {
    const t = find(tx, pre); check(t, `HUD text "${pre}" not drawn`); check(t.px >= 11, `"${pre}" is ${t.px}px at 1024x640`);
  }
  check(!tx.some((t) => /ENTER retry/.test(t.s)), 'HUD still says "ENTER retry"');
  const hint = find(tx, 'The lift alone'), ctl = find(tx, 'E pulse');
  check(hint.y + hint.px / 2 < ctl.y - ctl.px / 2, 'hint and controls lines overlap');
  check(hint.w < 1024 && ctl.w < 1024, 'hint/controls wider than the window');
  // S4 + S5: result panel names the gears and shows its keys, all inside the panel
  await playToDock(page, 'HOLD'); await page.waitForFunction(() => window.__teach.screen === 'won'); await sleep(900);
  tx = await texts();
  const panelW = 460 * 0.7;
  for (const pre of ['IRIS BREACHED', 'extraction   /   speed   /   tape economy', 'ENTER next · R retry · ESC levels', 'time ', 'takes ']) {
    const t = find(tx, pre); check(t, `result text "${pre}" not drawn`); check(t.w <= panelW - 16, `"${pre}" (${t.w.toFixed(0)} px) overflows the ${panelW} px panel`); check(t.px >= 10, `"${pre}" ${t.px}px`);
  }
  const btns = await T(page, () => window.__teach.buttons), keys = find(tx, 'ENTER next');
  check(btns.every((b) => keys.y - keys.px / 2 > b.y + b.h), 'result key line overlaps the buttons');
  // the advertised keys do what the line says
  await page.keyboard.press('KeyR'); check(await T(page, () => window.__teach.screen === 'play' && window.__teach.sim.def.name === 'HOLD'), 'R on the result panel did not retry');
  await playToDock(page, 'HOLD'); await page.waitForFunction(() => window.__teach.screen === 'won'); await sleep(300);
  await page.keyboard.press('Escape'); check(await screen(page) === 'select', 'ESC on the result panel did not go to levels');
  // last level: "ENTER finish"; end screen: "ENTER levels"
  await T(page, () => { window.__teach.startLevel(window.__teach.levelCount - 1); window.__teach.sim.status = 'won'; });
  await page.waitForFunction(() => window.__teach.screen === 'won'); await sleep(300);
  check(find(await texts(), 'ENTER finish · R retry · ESC levels'), 'last level result panel does not say "ENTER finish"');
  await page.keyboard.press('Enter'); check(await screen(page) === 'end', 'FINISH');
  check(find(await texts(), 'ENTER levels'), 'end screen has no key hint');
  await page.keyboard.press('Enter'); check(await screen(page) === 'select', 'ENTER on the end screen');
}, { init: TEXT_SPY });

// 7a2. (third pass) two tabs, stale toast, keyboard cursor on a locked level card
const STROKE_SPY = () => {
  window.__strokes = [];
  const f = CanvasRenderingContext2D.prototype.stroke;
  CanvasRenderingContext2D.prototype.stroke = function (...a) { if (window.__strokes.length > 4000) window.__strokes.splice(0, 2000); window.__strokes.push(`${this.strokeStyle}|${this.lineWidth}`); return f.apply(this, a); };
};
await phase('tabs-toast-select', async (page, context, local) => {
  // a toast from the previous level is not carried into the next one
  await T(page, () => window.__teach.startLevel(1)); await sleep(100);
  await page.keyboard.down('KeyD'); await sleep(200); await page.keyboard.up('KeyD'); await page.keyboard.press('KeyR');
  check(await T(page, () => window.__teach.toast) === 'TAKE 1 RECORDED', 'commit toast');
  await page.keyboard.press('Escape'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter');
  check(await screen(page) === 'select', 'pause LEVEL SELECT'); await page.keyboard.press('Enter');
  check(await T(page, () => window.__teach.sim.def.name === 'BOOT SEQUENCE' && window.__teach.toast === ''), `stale toast on the next level: "${await T(page, () => window.__teach.toast)}"`);
  // keyboard cursor on a locked card is still drawn (it used to vanish)
  await T(page, () => window.__teach.startLevel(-1)); await frames(page, 2);
  await page.keyboard.press('ArrowRight'); await T(page, () => { window.__strokes.length = 0; }); await frames(page, 2);
  check(await T(page, () => window.__strokes.includes('rgba(122, 136, 179, 0.8)|2')), 'no cursor outline on the selected locked card');
  await page.keyboard.press('Enter'); check(await screen(page) === 'select', 'a locked card started');
  // two tabs: the second tab's (older) progress must not overwrite the first tab's newer progress
  const p2 = await context.newPage(); watch(p2, local);
  await p2.goto(url); await p2.waitForFunction(() => window.__teach?.screen === 'title');
  await playToDock(page, 'BOOT SEQUENCE'); await playToDock(page, 'HOLD');
  await playToDock(p2, 'BOOT SEQUENCE');
  const stored = await T(page, (key) => JSON.parse(localStorage.getItem(key)), SAVE);
  check(stored.unlocked >= 3 && stored.best.HOLD, `second tab overwrote the first tab's progress: ${JSON.stringify(stored)}`);
  // the first tab picks up the other tab's save (storage event)
  check(await T(page, () => window.__teach.unlocked) >= 3, 'first tab lost its unlock');
  check(await p2.evaluate(() => window.__teach.unlocked) >= 3, 'second tab did not merge the first tab\'s unlocks');
  await p2.close();
}, { init: STROKE_SPY });

await phase('blackout-legacy-tab', async (page, context, local) => {
  const legacy = await context.newPage(); watch(legacy, local);
  await legacy.goto(url);
  const v2 = JSON.stringify({ v: 2, chapter: 'blackout', unlocked: 5,
    best: { INDUCTION: { gears: 2, time: 6, takes: 0 } } });
  const writeOld = (raw) => T(legacy, (s) => localStorage.setItem('teachmode.save.v2', s), raw);
  await writeOld(v2);
  await page.reload();
  check(await T(page, () => window.__teach.unlocked === 5 && window.__teach.best.INDUCTION?.gears === 2), 'tagged v2 migration');
  check(await T(page, () => localStorage.getItem('teachmode.save.v2')) === v2, 'migration changed v2');
  // A 20-room tab only understands original names. It can rewrite v2 even before our next win.
  const original = JSON.stringify({ v: 2, unlocked: 2, best: { 'BOOT SEQUENCE': { gears: 1, time: 9, takes: 0 } } });
  await writeOld(original);
  await page.reload();
  check(await T(page, () => window.__teach.best.INDUCTION?.gears === 2), 'legacy write erased migrated mission');
  await page.keyboard.press('Space'); await toIris(page); await extract(page);
  check(await T(page, () => localStorage.getItem('teachmode.save.v2')) === original, 'campaign wrote to legacy v2');
  await writeOld(JSON.stringify({ v: 2, unlocked: 1, best: {} }));
  await page.reload();
  check(await T(page, () => window.__teach.unlocked === 5 && window.__teach.best.INDUCTION?.gears === 2 &&
    window.__teach.best['BOOT SEQUENCE']?.gears === 3), 'legacy tab erased BLACKOUT progress');
  await legacy.close();
});

await phase('blackout-stale-card', async (page) => {
  await page.keyboard.press('KeyB'); await frames(page);
  // No animation frame between leaving rehearsal, opening the campaign and clicking the old card.
  await T(page, () => {
    const card = window.__teach.buttons.find((b) => b.label === 'CARD 36');
    for (const code of ['Escape', 'KeyL']) {
      for (const type of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(type, { code }));
    }
    document.getElementById('game').dispatchEvent(new MouseEvent('mousedown', {
      clientX: card.x + card.w / 2, clientY: card.y + card.h / 2, button: 0,
    }));
  });
  check(await screen(page) === 'select', 'stale rehearsal card opened locked mission 36');
  await clickLabel(page, 'CARD 1');
  check(await T(page, () => window.__teach.sim.def.name === 'BOOT SEQUENCE'), 'unlocked campaign card did not start');
});

await phase('blackout-encounters', async (page) => {
  const assignments = () => T(page, () => {
    const a = window.__teach, plan = [];
    for (let i = 0; i < a.levelCount; i++) {
      a.startLevel(i);
      if (a.sim.roll !== 1) plan.push([i, a.sim.roll]);
    }
    return plan;
  });
  await page.keyboard.press('Space');
  const plan = await assignments();
  check(plan.length === 4, 'expected four encounters');
  await page.addInitScript(() => { Math.random = () => 0.875; });
  await page.reload();
  check(JSON.stringify(await assignments()) === JSON.stringify(plan), 'encounter missions or targets changed on reload');
  await playToDock(page, 'BOOT SEQUENCE');
  await page.reload();
  check(JSON.stringify(await assignments()) === JSON.stringify(plan), 'saving a win changed the plan');
  await T(page, (key) => {
    const data = JSON.parse(localStorage.getItem(key));
    data.encounters = { HOLD: -1 };
    localStorage.setItem(key, JSON.stringify(data));
  }, SAVE);
  await page.reload();
  const repaired = await T(page, (key) => JSON.parse(localStorage.getItem(key)), SAVE);
  check(Object.keys(repaired.encounters).length === 4 && repaired.best['BOOT SEQUENCE'].gears === 3, 'invalid plan repair');
});

// 7a3. rehearsal opens every mission but must never write progress: not on a win, at the end screen, back on the title,
// or after a reload. The same wins in the campaign must write, which proves the probe works.
await phase('rehearsal-no-save', async (page) => {
  await T(page, () => localStorage.setItem('teachmode.save.v2', JSON.stringify({ v: 2, chapter:'blackout', unlocked: 3, best: { 'BOOT SEQUENCE': { gears: 1, time: 99, takes: 0 } } })));
  await page.reload(); await page.waitForFunction(() => window.__teach?.screen === 'title');
  await spyWrites(page);
  const progress = () => T(page, () => JSON.stringify({ stored: Object.entries({ ...localStorage }).sort(), unlocked: window.__teach.unlocked, best: window.__teach.best }));
  const before = await progress();
  const unchanged = async (when) => {
    const now = await progress(); check(now === before, `rehearsal changed progress ${when}: ${before} -> ${now}`);
    const w = await T(page, () => window.__writes); check(!w.length, `rehearsal wrote ${w.join()} ${when}`);
  };
  const cards = async () => { await frames(page, 2); return (await T(page, () => window.__teach.buttons)).filter((b) => b.label.startsWith('CARD ')).length; };
  const level = () => T(page, () => (window.__teach.screen === 'play' ? window.__teach.sim.def.name : window.__teach.screen));
  const win = async () => { await toIris(page); await extract(page); await wonScreen(page); };

  await page.keyboard.press('KeyB'); check(await screen(page) === 'select', 'B did not open rehearsal');
  check(await cards() === 36, 'rehearsal does not open all 36 missions');
  check((await drawn(page)).some((t) => t.s === 'REHEARSAL   /   NO SAVE'), 'rehearsal header not drawn');
  for (const k of ['ArrowRight', 'ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowLeft', 'Enter']) await page.keyboard.press(k); // 1 2 8 2 1 36
  check(await level() === 'BLACKOUT', `arrows + Enter opened ${await level()}, expected BLACKOUT`);
  check((await drawn(page)).some((t) => t.s.startsWith('PRACTICE   /   ')), 'HUD does not say PRACTICE');
  await win(); await unchanged('after winning BLACKOUT'); // would unlock everything and add a best
  await page.keyboard.press('Enter'); check(await screen(page) === 'end', 'rehearsal finale did not reach the end screen');
  check((await drawn(page)).some((t) => t.s.startsWith('Rehearsal complete.')), 'end screen claims a campaign finish after a rehearsal');
  await unchanged('on the end screen');
  await page.keyboard.press('Enter'); check(await cards() === 36, 'rehearsal ended after the end screen');
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('Enter'); check(await level() === 'BOOT SEQUENCE', '36 -> 1 wrap in rehearsal');
  await win(); await unchanged('after beating a stored best');
  await page.keyboard.press('Escape'); check(await screen(page) === 'select', 'ESC on the rehearsal result');
  await page.keyboard.press('Escape'); check(await screen(page) === 'title', 'ESC from rehearsal to title');
  await unchanged('back on the title');

  // leaving rehearsal restores the campaign locks, by L and by Space, also after entering with the mouse
  await clickLabel(page, 'B  /  REHEARSE ANY MISSION'); check(await cards() === 36, 'REHEARSE button');
  await page.keyboard.press('Escape'); await page.keyboard.press('Space');
  check(await level() === 'HOLD', `Space after rehearsal opened ${await level()}, expected first unbeaten mission`);
  check(!(await drawn(page)).some((t) => t.s.startsWith('PRACTICE')), 'campaign run is still marked PRACTICE');
  await unchanged('after switching to the campaign');
  await page.reload(); await page.waitForFunction(() => window.__teach?.screen === 'title');
  check(await progress() === before, 'rehearsal progress appeared after a reload');

  // positive control: the same win in the campaign is saved
  await spyWrites(page);
  await page.keyboard.press('KeyB'); await page.keyboard.press('Escape'); await page.keyboard.press('KeyL');
  check(await cards() === 3, 'campaign select does not show exactly the 3 unlocked missions');
  for (const k of ['ArrowLeft', 'ArrowLeft', 'Enter']) await page.keyboard.press(k);
  check(await level() === 'BOOT SEQUENCE', 'campaign select did not open mission 1');
  await win();
  const saved = await T(page, (k) => ({ writes: window.__writes.filter((q) => q === k).length, best: JSON.parse(localStorage.getItem(k)).best['BOOT SEQUENCE'] }), SAVE);
  check(saved.writes === 1 && saved.best.gears === 3 && saved.best.time < 99, `campaign win was not saved ${JSON.stringify(saved)}`);
}, { init: TEXT_SPY });

// 7a4. extraction: E off the band breaks the sequence (not the run), a sealed iris ignores E, the finale needs three links
await phase('extraction', async (page) => {
  await T(page, () => window.__teach.startLevel(0)); await frames(page, 2); await toIris(page);
  await page.waitForFunction(() => window.__teach.sim.phase >= 51); // out of the band for the next ~600 ms
  check((await drawn(page)).some((t) => t.s.startsWith('IRIS   1/1')), 'no iris prompt');
  const tick = await T(page, () => window.__teach.sim.lockTick);
  await page.keyboard.press('KeyE'); await frames(page, 3);
  check(await T(page, (n) => { const s = window.__teach.sim; return s.status === 'play' && s.link === 0 && s.lockTick < n; }, tick), 'E off the band did not reset the sequence');
  await extract(page); await wonScreen(page);
  // finale: three cores seal the iris
  await T(page, () => window.__teach.startLevel(window.__teach.levelCount - 1)); await frames(page, 2);
  await toIris(page, false); await sleep(700); await page.keyboard.press('KeyE'); await frames(page, 3);
  check(await T(page, () => { const s = window.__teach.sim; return s.keyCount === 3 && s.sealed && s.lockTick === 0 && s.status === 'play'; }), 'the iris reacted to E with cores missing');
  await toIris(page);
  const presses = await extract(page);
  check(presses >= 3 && await T(page, () => window.__teach.sim.pins) === 3, `finale opened after ${presses} presses, expected 3 links`);
}, { init: TEXT_SPY });

// 7a5. SHIFT dash: bursts and recharges, phases through the violet mesh that kills a walking robot, absent without mesh
await phase('returning-player',async(page)=>{
  await T(page,()=>{const b={time:5,gears:3,takes:1};localStorage.setItem('teachmode.save.v2',JSON.stringify({v:2,unlocked:20,best:{'BOOT SEQUENCE':b,HOLD:b,'FINAL CALIBRATION':b}}));});
  await page.reload();await page.waitForFunction(()=>window.__teach?.screen==='title');
  await page.keyboard.press('Space');
  check(await T(page,()=>window.__teach.unlocked>=33&&window.__teach.sim.def.name==='INDUCTION'),'tutorial skipped or legacy progress lost');
  await toIris(page);await page.waitForFunction(()=>window.__teach.sim.inBand);await page.keyboard.press('ArrowDown');await wonScreen(page);
  await page.reload();await page.waitForFunction(()=>window.__teach?.screen==='title');await page.keyboard.press('Space');
  check(await T(page,()=>window.__teach.sim.def.name==='STEP'&&window.__teach.best.INDUCTION.gears===3),'secondary pulse or save failed');
});

await phase('dash', async (page) => {
  const x = () => T(page, () => window.__teach.sim.p.x);
  const atMesh = () => T(page, () => { window.__teach.sim.p.x = 226; }); // just left of the mesh in column 8
  await T(page, () => window.__teach.startLevel(window.__teach.levelIndexOf('VEIL'))); await sleep(100);
  const x0 = await x();
  await page.keyboard.press('ShiftLeft');
  await page.waitForFunction(() => { const s = window.__teach.sim; return s.dashWait > 0 && !s.dashTicks; }, null, { timeout: 5000 });
  const x1 = await x(); check(x1 > x0 + 60, `SHIFT moved the robot only ${(x1 - x0).toFixed(1)} px`);
  await page.keyboard.press('ShiftLeft'); await sleep(150);
  check(await x() < x1 + 25, 'SHIFT dashed again while recharging');
  await page.keyboard.press('Enter'); await atMesh();
  await page.keyboard.down('ArrowRight');
  await page.waitForFunction(() => window.__teach.sim.status === 'dead', null, { timeout: 5000 });
  await page.keyboard.up('ArrowRight');
  await page.keyboard.press('Enter'); await atMesh(); await page.keyboard.press('ShiftRight'); await sleep(400);
  const r = await T(page, () => ({ status: window.__teach.sim.status, x: window.__teach.sim.p.x }));
  check(r.status === 'play' && r.x > 280, `dash did not phase through the mesh ${JSON.stringify(r)}`);
  await T(page, () => window.__teach.startLevel(window.__teach.levelIndexOf('HOLD'))); await sleep(100);
  const h0 = await x(); await page.keyboard.press('ShiftLeft'); await sleep(200);
  check(await x() === h0, 'SHIFT dashed in a level without the phase kit');
});

// 7a6. rogue: with a breach roll the second take turns on the player; it kills an idle robot, takes two E counters,
// and stays purged across restarts
await phase('rogue', async (page) => {
  const rogue = () => T(page, () => window.__teach.sim.rogue);
  const record = async () => { await page.keyboard.down('ArrowRight'); await sleep(250); await page.keyboard.up('ArrowRight'); await page.keyboard.press('KeyR'); };
  await T(page, () => window.__teach.startLevel(window.__teach.levelIndexOf('RELAY'), 0.18)); await sleep(100);
  await record(); check(await T(page, () => window.__teach.sim.takes.length) === 1 && !(await rogue()), 'breach before the second take');
  await record(); const r = await rogue();
  check(r?.hp === 2 && r.index === 1, `no breach after the second take ${JSON.stringify(r)}`);
  check((await drawn(page)).some((t) => t.s.startsWith('ROGUE   /   TAPE 02')), 'HUD does not name the rogue tape');
  await page.waitForFunction(() => window.__teach.sim.status === 'dead', null, { timeout: 10000 });
  let hits = 0;
  for (; hits < 40; hits++) {
    await page.waitForFunction(() => window.__teach.sim.canParry || window.__teach.sim.purged, null, { timeout: 15000 });
    if (await T(page, () => window.__teach.sim.purged)) break;
    await page.keyboard.press('KeyE'); await frames(page, 3);
  }
  check(await T(page, () => window.__teach.sim.purged) && hits >= 2, `rogue not purged by two counters (${hits} presses)`);
  await page.keyboard.press('Enter'); await frames(page, 3);
  check(!(await rogue()) && await T(page, () => window.__teach.sim.takes.length) === 2, 'a purged rogue came back, or the takes were lost');
  await toIris(page); await extract(page); await wonScreen(page);
  check((await drawn(page)).some((t) => t.s === 'THREAT PURGED'), 'result panel does not credit the purge');
}, { init: TEXT_SPY });

// 7b. (v1.0.2) keyboard layouts: movement stays physical (e.code), letter commands follow the printed key (e.key)
await phase('keyboard-layouts', async (page) => {
  const key = (code, k) => T(page, ([c, kk]) => { for (const type of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(type, { code: c, key: kk, bubbles: true })); }, [code, k]);
  const takes = () => T(page, () => window.__teach.sim.takes.length);
  // title B (rehearsal): printed B on Dvorak (code KeyN), physical KeyB on a Russian layout
  for (const [c, k] of [['KeyN', 'b'], ['KeyB', 'и']]) {
    await key(c, k); check(await screen(page) === 'select', `B (code ${c}, prints ${k}) did not open rehearsal`);
    await key('Escape', 'Escape');
  }
  await key('KeyL', 'l'); // back to the campaign
  // E (extraction): printed E on Colemak sits on KeyK
  await T(page, () => window.__teach.startLevel(0)); await frames(page, 2); await toIris(page);
  await page.waitForFunction(() => window.__teach.sim.inBand); await key('KeyK', 'e'); await frames(page, 3);
  check(await T(page, () => window.__teach.sim.status) === 'won', 'Colemak: the E key (code KeyK) did not pulse');
  const record = async () => { await page.keyboard.down('ArrowRight'); await sleep(250); await page.keyboard.up('ArrowRight'); await key('KeyR', 'r'); };
  await T(page, () => window.__teach.startLevel(window.__teach.levelIndexOf('HOLD'))); await sleep(100);
  await record(); check(await takes() === 1, 'R did not commit');
  await key('KeyY', 'z'); check(await takes() === 0, 'QWERTZ: the Z key (code KeyY) did not undo');
  await record(); check(await takes() === 1, 'R did not commit (2)');
  await key('KeyZ', 'y'); check(await takes() === 0, 'QWERTZ: the physical Z position (code KeyZ, prints y) no longer undoes');
  // AZERTY: the printed Z sits on the physical W (jump) key: it must stay jump (ZQSD movement), not undo
  await record(); await sleep(100);
  const y0 = await T(page, () => window.__teach.sim.p.y);
  await key('KeyW', 'z'); await sleep(120);
  check(await takes() === 1, 'AZERTY: the Z key (code KeyW) undid instead of jumping');
  check(await T(page, () => window.__teach.sim.p.y) < y0 - 1, 'AZERTY: the Z key (code KeyW) did not jump');
  const m0 = (await T(page, () => window.__teach.settings)).musicOn;
  await key('Semicolon', 'm'); check((await T(page, () => window.__teach.settings)).musicOn === !m0, 'AZERTY: the M key (code Semicolon) did not toggle music');
  await key('Semicolon', 'm');
  // Caps Lock / Shift (upper-case key) and a non-Latin layout (Russian: KeyR prints к) still work
  await T(page, () => window.__teach.startLevel(window.__teach.levelIndexOf('HOLD'))); await sleep(100);
  await page.keyboard.down('ArrowRight'); await sleep(250); await page.keyboard.up('ArrowRight');
  await key('KeyR', 'R'); check(await takes() === 1, 'Caps Lock R did not commit');
  await key('KeyZ', 'я'); check(await takes() === 0, 'Russian layout: KeyZ did not undo');
  await key('KeyP', 'з'); check(await screen(page) === 'pause', 'Russian layout: KeyP did not pause');
  await key('Escape', 'Escape');
  await sleep(400);
  const r0 = await T(page, () => ({ t: window.__teach.sim.t, n: window.__teach.sim.attempts })); check(r0.t >= 10, 'run clock is not advancing');
  await key('NumpadEnter', 'Enter');
  check(await T(page, (r) => window.__teach.sim.attempts === r.n + 1 && window.__teach.sim.t < r.t, r0), 'numpad Enter did not restart');
});

// 7c. (v1.0.2) mouse: only the primary button presses buttons; a second click before the next frame hits nothing stale
await phase('mouse-buttons', async (page) => {
  await frames(page, 2);
  const b = (await T(page, () => window.__teach.buttons)).find((q) => q.label === 'SETTINGS');
  await page.mouse.click(b.x + b.w / 2, b.y + b.h / 2, { button: 'right' }); await sleep(100);
  check(await screen(page) === 'title', 'right-click pressed SETTINGS');
  await page.mouse.click(b.x + b.w / 2, b.y + b.h / 2, { button: 'middle' }); await sleep(100);
  check(await screen(page) === 'title', 'middle-click pressed SETTINGS');
  // double-click on NEXT with both presses before the next render (a slow frame): exactly one level forward
  await T(page, (key) => localStorage.setItem(key, JSON.stringify({ v: 3, unlocked: 36, best: {} })), SAVE);
  await page.reload(); await page.waitForFunction(() => window.__teach?.screen === 'title');
  await T(page, () => { window.__teach.startLevel(2); window.__teach.sim.status = 'won'; });
  await page.waitForFunction(() => window.__teach.screen === 'won'); await frames(page, 2);
  const n = (await T(page, () => window.__teach.buttons)).find((q) => q.label === 'NEXT ▶');
  await T(page, (q) => { const cv = document.getElementById('game'); for (let i = 0; i < 2; i++) cv.dispatchEvent(new MouseEvent('mousedown', { clientX: q.x + q.w / 2, clientY: q.y + q.h / 2, button: 0, detail: i + 1, bubbles: true })); }, n);
  check(await T(page, () => window.__teach.sim.def.name) === 'STEP', `double-click on NEXT skipped to ${await T(page, () => window.__teach.sim.def.name)}`);
  // a real double-click on NEXT and on pause LEVEL SELECT also does one thing only
  await T(page, () => { window.__teach.startLevel(2); window.__teach.sim.status = 'won'; });
  await page.waitForFunction(() => window.__teach.screen === 'won'); await frames(page, 2);
  await page.mouse.dblclick(n.x + n.w / 2, n.y + n.h / 2); await sleep(150);
  check(await T(page, () => window.__teach.screen === 'play' && window.__teach.sim.def.name === 'STEP'), 'real double-click on NEXT skipped a level');
  await page.keyboard.press('Escape'); await frames(page, 2);
  const ls = (await T(page, () => window.__teach.buttons)).find((q) => q.label === 'LEVEL SELECT');
  await page.mouse.dblclick(ls.x + ls.w / 2, ls.y + ls.h / 2); await sleep(150);
  check(await screen(page) === 'select', `double-click on LEVEL SELECT ended on ${await screen(page)}`);
  await T(page, () => localStorage.clear());
});

// 7d. (v1.0.2) audio nodes: music off builds no silent notes; one-shot nodes end (no leak over many deaths)
const NODE_SPY = () => {
  window.__nodes = { made: 0, ended: 0 };
  const P = window.AudioContext?.prototype; if (!P) return;
  for (const m of ['createOscillator', 'createBufferSource']) { const o = P[m]; P[m] = function (...a) { const n = o.apply(this, a); window.__nodes.made++; n.addEventListener('ended', () => window.__nodes.ended++); return n; }; }
};
await phase('audio-nodes', async (page) => {
  const made = () => T(page, () => window.__nodes.made);
  await page.keyboard.press('KeyM'); // first gesture creates the AudioContext; music now OFF
  check((await T(page, () => window.__teach.settings)).musicOn === false, 'M did not turn music off');
  await sleep(600); let a = await made(); await sleep(1500);
  const off = (await made()) - a;
  await page.keyboard.press('KeyM'); await sleep(600); a = await made(); await sleep(1500);
  const on = (await made()) - a;
  info['audio nodes per 1.5 s on title, music off / on'] = `${off} / ${on}`;
  check(on > 0, 'music on but no notes scheduled (probe broken?)');
  check(off === 0, `music off still built ${off} audio nodes in 1.5 s`);
  // 20 deaths with sound: every one-shot node ends
  await T(page, () => window.__teach.startLevel(window.__teach.levelIndexOf('LASER LEDGE'))); await sleep(100);
  for (let i = 0; i < 20; i++) { await T(page, () => { const s = window.__teach.sim; s.p.y = s.rows * 32 + 100; }); await sleep(80); await page.keyboard.press('Enter'); }
  await page.keyboard.press('KeyM'); await sleep(2000);
  const n = await T(page, () => window.__nodes);
  check(n.made > 100 && n.made - n.ended < 12, `audio nodes not released: ${JSON.stringify(n)}`);
}, { init: NODE_SPY });

// 7e. (opt-in: QA_FULL=1, plays in real time) all 36 levels in ONE page with sound on, as a player chains them:
// recorded solution -> result screen -> real ENTER -> next level; window resizes and a reload mid-level on the way;
// FINISH -> end -> select. Fails on any console error/warning, failed request, leaked audio node or heap growth.
if (process.env.QA_FULL) await phase('full-playthrough', async (page) => {
  const names = Object.keys(sol); // same order as the campaign: checked below on every ENTER
  check(await T(page, () => window.__teach.levelCount) === names.length, 'levels and recorded solutions differ in number');
  await page.keyboard.press('Space'); // first gesture: sound starts, test 1
  let heap0 = 0;
  for (let i = 0; i < names.length; i++) {
    check(await T(page, () => window.__teach.sim.def.name) === names[i], `expected ${names[i]} after ENTER`);
    if (i === 7) { // reload in the middle of a level: progress kept, PLAY continues at the furthest test
      await sleep(400); await page.reload(); await page.waitForFunction(() => window.__teach?.screen === 'title');
      check(await T(page, () => window.__teach.unlocked) === 8, 'unlock lost on reload');
      await page.keyboard.press('Space');
      check(await T(page, () => window.__teach.sim.def.name) === names[7], 'Space after reload did not continue at test 8');
    }
    if (i === 3 || i === 12) { const [w, h] = i === 3 ? [1600, 900] : [1024, 640]; await page.setViewportSize({ width: w, height: h }); }
    await T(page, ([k, ops]) => window.__teach.play(k, ops, 0), [i, sol[names[i]]]);
    await page.waitForFunction(() => window.__teach.screen === 'won', null, { timeout: 600000, polling: 250 });
    const st = await T(page, () => ({ n: window.__nodes, heap: performance.memory?.usedJSHeapSize ?? 0, c: window.__teach.counts }));
    if (i === 8) heap0 = st.heap;
    check(st.n.made - st.n.ended < 40, `L${i + 1}: ${st.n.made - st.n.ended} audio nodes alive`);
    console.log(`  full-playthrough: L${i + 1} ${names[i]} docked, ${st.n.made - st.n.ended} live audio nodes, heap ${(st.heap / 1e6).toFixed(1)} MB`);
    if (i === names.length - 1) {
      info['full playthrough: heap MB after L9 / L36'] = `${(heap0 / 1e6).toFixed(1)} / ${(st.heap / 1e6).toFixed(1)}`;
      check(st.heap < heap0 + 16e6, `JS heap grew by more than 16 MB over ${names.length - 9} levels`);
    }
    await page.keyboard.press('Enter');
  }
  check(await screen(page) === 'end', 'FINISH did not open the end screen');
  await page.keyboard.press('Escape'); check(await screen(page) === 'select', 'ESC on the end screen');
  const best = await T(page, () => window.__teach.best);
  check(Object.keys(best).length === 36 && Object.values(best).every((b) => b.gears === 3), 'not every level saved with 3 gears');
}, { init: NODE_SPY, vp: { width: 1280, height: 720 }, tries: 3 });

// 7f. (v1.0.2) frame-rate independence: with the CPU throttled and 150 ms main-thread stalls (long frames, dt capped),
// a recorded solution ends on exactly the same tick, docked, as a synchronous replay of the same inputs.
await phase('low-fps', async (page) => {
  const cdp = await page.context().newCDPSession(page);
  for (const name of ['ONE-SHOT', 'PIGGYBACK', 'VEIL']) { // timer, lift + echo, dash + cores
    const idx = await T(page, (n) => window.__teach.levelIndexOf(n), name);
    const want = await T(page, ([k, ops]) => {
      window.__teach.startLevel(k);
      const S = window.__teach.sim.constructor, s = new S(window.__teach.sim.def);
      for (const op of ops) { if (op === 'c') s.commitTake(); else s.step({ left: !!op[0], right: !!op[1], jumpPressed: !!op[2], jumpHeld: !!op[3], pulse:!!op[4],dash:!!op[5] }); }
      return { t: s.t, status: s.status };
    }, [idx, sol[name]]);
    check(want.status === 'won', `${name}: synchronous replay did not dock`);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
    await T(page, () => { window.__stall = setInterval(() => { const e = performance.now() + 150; while (performance.now() < e); }, 400); });
    await T(page, ([k, ops]) => window.__teach.play(k, ops, 0), [idx, sol[name]]);
    await page.waitForFunction(() => window.__teach.sim.status === 'won', null, { timeout: 600000, polling: 500 });
    await T(page, () => clearInterval(window.__stall));
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    const got = await T(page, () => window.__teach.sim.t);
    check(got === want.t, `${name}: docked at tick ${got} under low fps, ${want.t} at full speed`);
    await page.waitForFunction(() => window.__teach.screen === 'won', null, { timeout: 20000 });
  }
});

// 8. full flow: win -> NEXT; last level -> FINISH -> end -> select; best result + unlock persisted
await phase('flow-and-save', async (page) => {
  await playToDock(page, 'HOLD');
  await page.waitForFunction(() => window.__teach.screen === 'won', null, { timeout: 5000 });
  await clickLabel(page, 'NEXT ▶');
  check(await T(page, () => window.__teach.screen === 'play' && window.__teach.sim.def.name === 'INDUCTION'), 'NEXT did not open test 3');
  await playToDock(page, 'BLACKOUT');
  await page.waitForFunction(() => window.__teach.screen === 'won', null, { timeout: 5000 });
  check((await T(page, () => window.__teach.buttons)).some((b) => b.label === 'FINISH ▶'), 'last level has no FINISH button');
  await page.keyboard.press('Enter'); check(await screen(page) === 'end', 'last level -> end screen');
  await clickLabel(page, 'LEVELS'); check(await screen(page) === 'select', 'end LEVELS -> select');
  const best = await T(page, () => window.__teach.best);
  check(best.HOLD?.gears === 3 && best['BLACKOUT']?.gears === 3, `best not recorded ${JSON.stringify(best)}`);
  check(await T(page, () => window.__teach.unlocked) === 36, 'finishing the last level did not keep everything unlocked');
  // a worse run must not lower the best: replay HOLD, but add 30 s to the run clock once the robot is in the iris
  await T(page, ([k, ops]) => new Promise((res, rej) => {
    const a = window.__teach; a.play(k, ops, 0); let n = 0;
    const f = () => { const s = a.sim; if (s.takes.length && s.lockTick > 0) { s.t += 1800; res(); } else if (++n > 3600) rej(new Error('HOLD replay never reached the iris')); else requestAnimationFrame(f); };
    f();
  }), [await T(page, () => window.__teach.levelIndexOf('HOLD')), sol.HOLD]);
  await wonScreen(page);
  check(await T(page, () => window.__teach.sim.t / 60 > window.__teach.sim.def.parTime), 'the slow HOLD run was not slower than par');
  const same = async (when) => { const b = await T(page, () => window.__teach.best.HOLD); check(JSON.stringify(b) === JSON.stringify(best.HOLD), `best HOLD changed ${when}: ${JSON.stringify(b)}`); };
  await same('after a worse run');
  await page.reload(); await page.waitForFunction(() => window.__teach?.screen === 'title');
  const after = await T(page, () => ({ best: window.__teach.best, unlocked: window.__teach.unlocked }));
  check(after.best.HOLD?.gears === 3 && after.unlocked === 36, 'save did not survive reload');
  await same('on reload');
  // Space and the PLAY button do the same thing (first unfinished room even if older saves left gaps)
  await page.keyboard.press('Space');
  const bySpace = await T(page, () => window.__teach.sim?.def.name);
  await T(page, () => window.__teach.startLevel(-1)); await page.keyboard.press('Escape');
  await clickLabel(page, 'PLAY');
  check(await T(page, () => window.__teach.sim?.def.name) === bySpace, 'Space and PLAY start different tests');
  check(bySpace === 'BOOT SEQUENCE', `mission 1 is unbeaten but Space started ${bySpace}`);
  await playToDock(page, 'BOOT SEQUENCE'); await wonScreen(page);
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await page.keyboard.press('Space');
  check(await T(page, () => window.__teach.sim.def.name) === 'INDUCTION', 'Space skipped an unbeaten tutorial');
  await T(page, () => { localStorage.clear(); });
}, { vp: { width: 800, height: 600 }, tries: 5 });

// 9. corrupt / foreign localStorage values (save + settings) never break the game
await phase('corrupt-storage', async (page) => {
  await T(page, (key) => {
    localStorage.setItem(key, JSON.stringify({ v: 3, unlocked: 'lots', best: { HOLD: { gears: '3' }, STEP: null, 'BOOT SEQUENCE': { gears: 2, time: 3, takes: 0 } } }));
    localStorage.setItem('teachmode.settings.v1', JSON.stringify({ volume: 'loud', music: 7, shake: 9, reducedFlash: 'yes', musicOn: 0, extra: { a: 1 } }));
  }, SAVE);
  await page.reload(); await page.waitForFunction(() => window.__teach?.screen === 'title');
  const st = await T(page, () => ({ s: window.__teach.settings, u: window.__teach.unlocked, b: window.__teach.best }));
  check(st.s.volume === 0.8 && st.s.music === 1 && st.s.shake === 1 && st.s.reducedFlash === false && st.s.musicOn === true, `settings not sanitised ${JSON.stringify(st.s)}`);
  check(st.u === 2 && Object.keys(st.b).join() === 'BOOT SEQUENCE', `save not sanitised ${JSON.stringify(st)}`);
  await page.keyboard.press('KeyL'); await page.keyboard.press('Enter'); await sleep(100); // audio starts with these settings
  check(await screen(page) === 'play', 'game did not start after corrupt settings');
  for (const raw of ['null', '"x"', '[]', '{', '1e999']) {
    await T(page, ([k, r]) => { localStorage.setItem(k, r); localStorage.setItem('teachmode.settings.v1', r); }, [SAVE, raw]);
    await page.reload(); await page.waitForFunction(() => window.__teach?.screen === 'title');
    check(await T(page, () => window.__teach.unlocked === 1 && !Object.keys(window.__teach.best).length && window.__teach.settings.volume === 0.8), `stored ${raw} did not fall back to defaults`);
  }
  await T(page, () => localStorage.clear());
});

// 10. localStorage blocked entirely (privacy mode / sandboxed iframe): game runs, wins, no errors
await phase('storage-blocked', async (page) => {
  await page.keyboard.press('Space');
  await playToDock(page, 'BOOT SEQUENCE');
  await page.waitForFunction(() => window.__teach.screen === 'won', null, { timeout: 5000 });
  await page.keyboard.press('KeyM');
}, { init: () => { Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } }); } });

// 11. music toggle (M) and settings persist across reload
await phase('settings-persist', async (page) => {
  await page.keyboard.press('KeyM');
  check((await T(page, () => window.__teach.settings)).musicOn === false, 'M did not turn music off');
  await clickLabel(page, 'SETTINGS'); await clickLabel(page, 'SCREEN SHAKE -'); await clickLabel(page, 'REDUCED FLASHING +');
  await page.reload(); await page.waitForFunction(() => window.__teach?.screen === 'title');
  const s = await T(page, () => window.__teach.settings);
  check(s.musicOn === false && s.shake === 0.5 && s.reducedFlash === true, `settings lost on reload ${JSON.stringify(s)}`);
  await page.keyboard.press('KeyM');
  check((await T(page, () => window.__teach.settings)).musicOn === true, 'M did not turn music back on');
  await T(page, () => localStorage.clear());
});

// 12. offline: only the local server may be contacted; a frame renders well within 30 s
if (!ONLY || 'offline'.includes(ONLY)) {
  const context = await browser.newContext({ viewport: { width: 800, height: 600 }, offline: false });
  const foreign = [];
  await context.route('**/*', (r) => { if (r.request().url().startsWith(ORIGIN)) r.continue(); else { foreign.push(r.request().url()); r.abort(); } });
  const page = await context.newPage(), local = []; watch(page, local);
  const t0 = Date.now();
  try {
    await page.goto(url);
    await page.waitForFunction(() => window.__teach?.screen === 'title', null, { timeout: 30000 });
    await frames(page, 3);
    const lit = await T(page, () => { const c = document.getElementById('game'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 400) if (d[i] + d[i + 1] + d[i + 2] > 60) n++; return n; });
    check(lit > 50, 'canvas looks blank');
    check(!foreign.length, `external requests: ${foreign.join(', ')}`);
    check(!local.length, `console/page errors: ${local.join(' | ')}`);
    info['offline first frame ms'] = Date.now() - t0; passed.push('offline'); console.log('PASS offline');
  } catch (e) { errors.push(`offline: ${String(e).split('\n')[0]}`); console.log(`FAIL offline ${e}`); }
  await context.close();
}

// 13. window sizes: canvas backing store fills the window; every button on every screen is fully on screen
const SIZES = [[1920, 1080], [1366, 768], [2560, 1440], [3440, 1440], [1024, 640], [800, 600], [2560, 1080], [720, 1280],
  [1280, 800], [390, 844], [844, 390], [320, 568], [568, 320]];
await phase('window-sizes', async (page) => {
  const finale = () => T(page, () => window.__teach.startLevel(window.__teach.levelCount - 1));
  const title = async () => { await T(page, () => window.__teach.startLevel(-1)); await page.keyboard.press('Escape'); check(await screen(page) === 'title', 'ESC from select to title'); };
  const cardCount = { select: 1, rehearsal: 36 }; // fresh save: one unlocked card; rehearsal opens all
  const visit = {
    title, rehearsal: async () => { await title(); await page.keyboard.press('KeyB'); },
    select: async () => { await title(); await page.keyboard.press('KeyL'); },
    play: finale,
    pause: async () => { await finale(); await page.keyboard.press('Escape'); },
    settings: async () => { await finale(); await page.keyboard.press('Escape'); await page.keyboard.press('ArrowUp'); await page.keyboard.press('Enter'); check(await screen(page) === 'settings', 'pause SETTINGS via keyboard'); },
    won: async () => { await finale(); await T(page, () => { window.__teach.sim.status = 'won'; }); await page.waitForFunction(() => window.__teach.screen === 'won'); await sleep(900); },
    end: async () => { await page.keyboard.press('Enter'); check(await screen(page) === 'end', 'FINISH did not open the end screen'); },
  };
  for (const [w, h] of SIZES) {
    await page.setViewportSize({ width: w, height: h }); await frames(page, 3);
    const c = await T(page, () => window.__teach.canvas);
    check(c.cw === w && c.ch === h && c.w === Math.round(w * c.dpr) && c.h === Math.round(h * c.dpr), `canvas ${JSON.stringify(c)} does not fill ${w}x${h}`);
    for (const [name, go] of Object.entries(visit)) {
      await go(); await frames(page, 2);
      const bs = await T(page, () => window.__teach.buttons);
      const off = bs.filter((b) => b.x < 0 || b.y < 0 || b.x + b.w > w || b.y + b.h > h);
      check(!off.length, `${w}x${h} ${name}: ${off.length} buttons off screen (${off.map((b) => b.label).join(',')})`);
      const hit = bs.flatMap((a, i) => bs.slice(i + 1).filter((b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0.5 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0.5).map((b) => `${a.label} / ${b.label}`));
      check(!hit.length, `${w}x${h} ${name}: overlapping buttons ${hit.join(', ')}`);
      if (cardCount[name]) { const n = bs.filter((b) => b.label.startsWith('CARD ')).length; check(n === cardCount[name], `${w}x${h} ${name}: ${n} clickable cards, expected ${cardCount[name]}`); }
      if (name === 'play') {
        // level fits between HUD (top 64*ui) and hint lines (bottom 64*ui)
        const v = await T(page, () => { const s = window.__teach.sim; return { W: s.cols * 32, H: s.rows * 32 }; });
        const ui = Math.max(0.7, Math.min(1.8, Math.min(w / 1500, h / 860)));
        const sc = Math.min((w - 24 * ui) / v.W, (h - 128 * ui) / v.H);
        check(sc > 0.3, `${w}x${h}: level scale ${sc.toFixed(2)} is unreadable`);
      }
      if (SHOTS) await page.screenshot({ path: join(SHOTS, `${w}x${h}-${name}.png`) });
    }
  }
}, { vp: { width: 1024, height: 640 } });

// 14. devicePixelRatio change (browser zoom / other monitor) re-sizes the backing store
await phase('dpr-change', async (page) => {
  await T(page, () => window.__teach.startLevel(4)); await frames(page, 2);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1024, height: 640, deviceScaleFactor: 2, mobile: false });
  await frames(page, 3);
  let c = await T(page, () => window.__teach.canvas);
  check(c.dpr === 2 && c.w === 2048 && c.h === 1280, `dpr 2 not applied ${JSON.stringify(c)}`);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1024, height: 640, deviceScaleFactor: 1.5, mobile: false });
  await frames(page, 3);
  c = await T(page, () => window.__teach.canvas);
  check(c.dpr === 1.5 && c.w === 1536, `dpr 1.5 not applied ${JSON.stringify(c)}`);
});

// 15. touch (not required by the jam): taps work like clicks, nothing crashes, nothing stays held
await phase('touch', async (page) => {
  const b = (await T(page, () => window.__teach.buttons)).find((q) => q.label === 'LEVELS');
  await page.touchscreen.tap(b.x + b.w / 2, b.y + b.h / 2); await sleep(150);
  check(await screen(page) === 'select', 'tap on LEVELS');
  const c = (await T(page, () => window.__teach.buttons)).find((q) => q.label === 'CARD 1');
  await page.touchscreen.tap(c.x + c.w / 2, c.y + c.h / 2); await sleep(150);
  check(await screen(page) === 'play', 'tap on card 1');
  await page.touchscreen.tap(300, 300); await sleep(300);
  check((await T(page, () => window.__teach.held)).length === 0, 'touch left a key held');
}, { vp: { width: 720, height: 1280 }, ctx: { hasTouch: true, isMobile: true } });

// 16. long session: particles / debris / recordings stay bounded across many deaths and restarts
await phase('long-session', async (page) => {
  await T(page, () => window.__teach.startLevel(window.__teach.levelIndexOf('LASER LEDGE'))); await sleep(100);
  let maxParts = 0;
  for (let i = 0; i < 25; i++) {
    await T(page, () => { const s = window.__teach.sim; s.p.y = s.rows * 32 + 100; });
    await sleep(120);
    await page.keyboard.press('Enter');
    maxParts = Math.max(maxParts, (await T(page, () => window.__teach.counts)).parts);
  }
  await sleep(1600);
  const c = await T(page, () => ({ ...window.__teach.counts, rec: window.__teach.sim.recX.length }));
  check(c.parts === 0 && c.bits === 0, `particles not freed ${JSON.stringify(c)}`);
  check(maxParts < 400, `particle peak ${maxParts}`);
  // a 100 s idle run: recording is capped at 90 s
  await T(page, () => { const s = window.__teach.sim; for (let k = 0; k < 6000; k++) s.step({ left: false, right: false, jumpPressed: false, jumpHeld: false }); });
  const rec = await T(page, () => window.__teach.sim.recX.length);
  check(rec === 5400, `recording holds ${rec} ticks after 100 s, expected the 5400 cap`);
  info['particle peak over 25 deaths'] = maxParts;
});

// 17. frame time (headless software rendering: indicative only)
for (const [w, h] of [[1920, 1080], [3440, 1440]]) {
  await phase(`frame-time ${w}x${h}`, async (page) => {
    await T(page, () => window.__teach.play(window.__teach.levelIndexOf('BLACKOUT'), [], 0));
    await sleep(500);
    const r = await T(page, () => new Promise((res) => { const ts = []; let p = performance.now(); const f = (n) => { ts.push(n - p); p = n; if (ts.length < 90) requestAnimationFrame(f); else { ts.sort((a, b) => a - b); res({ median: ts[45], p95: ts[85] }); } }; requestAnimationFrame(f); }));
    info[`frame ms ${w}x${h} (median/p95, software GL)`] = `${r.median.toFixed(1)} / ${r.p95.toFixed(1)}`;
  }, { vp: { width: w, height: h } });
}

if (!passed.length && !errors.length) errors.push(`QA_ONLY=${ONLY} matched no phase`);
console.log(JSON.stringify(info, null, 1));
console.log(`${passed.length} passed, ${errors.length} failed`);
if (errors.length) console.log('failures:\n - ' + errors.join('\n - '));
await browser.close(); server.close();
process.exit(errors.length ? 1 : 0);
