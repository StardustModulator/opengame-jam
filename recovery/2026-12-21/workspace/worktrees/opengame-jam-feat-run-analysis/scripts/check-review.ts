// Checks the run review without a browser: fault trail, OpenUI program, first render, fallback and offline sources.
// Runs are real Sim replays (see fault-run.ts). Clicks, keys, focus and reset are covered by review-browser.mjs.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createParser } from '@openuidev/react-lang';
import { Sim } from '../src/sim.ts';
import { LEVELS } from '../src/levels.ts';
import { captureRun, FAULT_LIMIT, faultTrail, newLog, noteEvents, reviewProgram, reviewText, type Run } from '../src/review.ts';
import { library, moveFault, ReviewSurface } from '../src/coach.ts';
import { faultOps, inputs, MISSION } from './fault-run.ts';

function play(count: number): Run {
  const s = new Sim(LEVELS[MISSION]), log = newLog();
  for (const op of faultOps(count)) {
    if (op === 'c') s.commitTake(); else s.step(inputs(op));
    noteEvents(log, s);
  }
  assert.equal(s.status, 'won', `the run with ${count} faults clears`);
  return captureRun(s, log, { mission: MISSION + 1, total: LEVELS.length, practice: false, gears: 3, before: null });
}
const ART = { emblem: 'emblem.png', credits: 'CREDITS.txt' };
const render = (program: string, text: string[] = []) => renderToStaticMarkup(createElement(ReviewSurface, { program, text, art: ART, onAction: () => {} }));
const parser = createParser(library.toJSONSchema(), 'Review');
const crosses = (html: string) => html.match(/class="fault( selected)?"/g)?.length ?? 0;

for (const count of [0, 1, 3, FAULT_LIMIT, FAULT_LIMIT + 1, 55]) {
  const run = play(count), before = JSON.stringify(run), trail = faultTrail(run), shown = Math.min(count, FAULT_LIMIT);
  assert.equal(run.causes.length, count, 'every simulated death is logged once');
  assert.equal(trail.total, count);
  assert.equal(trail.shown.length, shown, `only the last ${FAULT_LIMIT} are inspectable`);
  trail.shown.forEach((f, i) => {
    const raw = run.causes[count - shown + i];
    assert.equal(f.n, count - shown + i + 1, 'a clipped fault keeps its number in the whole mission');
    assert.equal(f.cause, 'Beam or mesh');
    assert.equal(f.when, `${(raw.t / 60).toFixed(2)}s into its attempt`);
    assert.equal(f.where, `Column ${Math.floor(raw.x / 32) + 1}, row ${Math.floor(raw.y / 32) + 1}`);
    assert.deepEqual([f.x, f.y], [Math.round(raw.x), Math.round(raw.y)], 'the highlight is the recorded position');
  });

  const program = reviewProgram(run), parsed = parser.parse(program);
  assert.deepEqual(parsed.meta.errors, [], `the ${count}-fault program matches the component library`);
  assert.equal(JSON.stringify(run), before, 'a review never changes the run');
  assert.equal(reviewProgram(run), program, 'the same run gives the same review');

  const html = render(program, reviewText(run));
  assert.equal(crosses(html), shown);
  assert.equal(html.match(/class="fault selected"/g)?.length ?? 0, count ? 1 : 0, 'one highlighted fault');
  assert.equal(html.includes('data-fault-nav'), count > 1, 'previous and next only exist when there is somewhere to go');
  assert.equal(html.includes('No faults on this mission'), count === 0);
  assert.equal(html.includes(`Showing the last ${FAULT_LIMIT} of ${count} faults`), count > FAULT_LIMIT, 'clipping is stated');
  if (count) {
    const last = trail.shown.at(-1)!;
    for (const part of [`Fault ${count} of ${count}`, last.cause, last.when, last.where]) assert(html.includes(part), `the review opens on the latest fault: ${part}`);
    assert(html.includes(`Selected: fault ${count} of ${count}`), 'the map names the selection');
    assert.match(html, /role="status"/, 'a new selection is announced');
  }
  if (count > 1) {
    assert.match(html, /<button[^>]*aria-disabled="false"[^>]*data-fault-nav="previous"[^>]*>.*?Previous fault<\/button>/);
    assert.match(html, /<button[^>]*aria-disabled="true"[^>]*data-fault-nav="next"[^>]*>.*?Next fault<\/button>/);
  }
  assert(html.includes('href="CREDITS.txt"') && html.includes('FreeGameAssets') && html.includes('Lucide'), 'credits are linked and name the artists');
  assert(html.includes('src="emblem.png"'), 'the staged artwork is in the header');
  for (const action of ['retry', 'next', 'close']) assert(html.includes(`data-action="${action}"`), action);
  if (count === FAULT_LIMIT + 1) assert(html.includes('Fault 1 is counted in Results but not shown here.'));
  if (count === 55) assert(html.includes('Faults 1 to 15 are counted in Results but not shown here.'));
}

// Every recorded cause has a name. A fall is logged at the bottom edge, so it has a column but no row.
const base = play(1), H = base.def.map.length * 32;
const named = faultTrail({ ...base, causes: (['spike', 'laser', 'fall', 'rogue'] as const).map((cause) => ({ cause, x: 100, y: cause === 'fall' ? H : 50, t: 90 })) });
assert.deepEqual(named.shown.map((f) => f.cause), ['Spikes', 'Beam or mesh', 'Fall', 'Rogue echo']);
assert.deepEqual(named.shown.map((f) => f.where), ['Column 4, row 2', 'Column 4, row 2', 'Below the room, column 4', 'Column 4, row 2']);

// Selection keys clamp at both ends and leave every other key to the dialog.
assert.equal(moveFault(1, 3, 'ArrowLeft'), 0);
assert.equal(moveFault(0, 3, 'ArrowLeft'), 0);
assert.equal(moveFault(1, 3, 'ArrowRight'), 2);
assert.equal(moveFault(2, 3, 'ArrowRight'), 2);
assert.equal(moveFault(1, 3, 'Home'), 0);
assert.equal(moveFault(1, 3, 'End'), 2);
for (const key of ['Tab', 'Escape', 'Enter', ' ', 'ArrowUp', 'ArrowDown']) assert.equal(moveFault(1, 3, key), null, `${key} is not captured`);

// Page sources: everything is local, present, and licensed.
const root = new URL('../', import.meta.url), read = (p: string) => readFileSync(new URL(p, root), 'utf8');
const page = read('index.html');
const refs = [...page.matchAll(/(?:src|href)="([^"]+)"|url\("([^"]+)"\)/g)].map((m) => m[1] ?? m[2]).filter((r) => !r.startsWith('data:'));
for (const ref of refs) {
  assert(!/^(https?:)?\/\//.test(ref), `${ref} is remote`);
  assert(existsSync(new URL(ref === '/src/main.ts' ? 'src/main.ts' : `public/${ref.replace(/^\.?\//, '')}`, root)), `${ref} exists`);
}
for (const name of ['fonts/Dune_Rise.woff2', 'fonts/Roboto-Regular.woff2', 'fonts/Roboto-Bold.woff2', 'instruments/mission-data-symbol.png', 'instruments/CREDITS.txt',
  ...['play', 'pause', 'rotate-ccw', 'step-forward', 'route'].map((n) => `instruments/${n}.svg`)]) assert(refs.some((r) => r.endsWith(name)), `${name} is used by the page`);
assert(page.includes('font-synthesis: none'), 'no faux bold');
assert.match(page, /prefers-reduced-motion/);
assert.match(read('public/fonts/License.txt'), /SIL OPEN FONT LICENSE/i);
assert.match(read('public/fonts/Roboto-LICENSE.txt'), /Apache License/);
console.log('review: real runs with 0, 1, 3, 40, 41 and 55 faults, clipping, parser, first render, keys and local sources passed');
