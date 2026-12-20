// Checks src/board.ts on a recording canvas: layout, text fit, focus/hover/lock states, determinism, state hygiene.
import assert from 'node:assert/strict';
import { drawBoard } from '../src/board.ts';

type Box = { x: number; y: number; w: number; h: number };
type Item = { name: string; sector: number; locked: boolean; gears: number; fragment: boolean };
type Word = Box & { s: string; size: number };
const NAMES = [
  'BOOT SEQUENCE', 'HOLD', 'INDUCTION', 'STEP', 'VEIL', 'STACK', 'BELT DRIVE', 'RELAY', 'TIDAL LOCK', 'FREEZE FRAME', 'SHATTER', 'BACKFEED',
  'LASER LEDGE', 'POWER LIFT', 'DEAD DROP', 'ONE-SHOT', 'FOLD', 'DOUBLE TAP', 'PIGGYBACK', 'RUSH HOUR', 'SWITCHBACK', 'UPSWING', 'FLASHPOINT', 'TOWER',
  'HIGH TREASON', 'SHAFT', 'BELTWAY', 'SPLINTER', 'OPEN LOOP', 'CROSSFIRE', 'DRY RUN', 'UNDERTOW', 'FINAL CALIBRATION', 'DOUBLE HELIX', 'EVENT HORIZON', 'BLACKOUT',
];
const SECTORS = ['Assembly', 'Turbines', 'Foundry', 'Abyss', 'Array', 'Eclipse'];
const LOCK_FOCUS = 'rgba(122,136,179,0.8)', AWAY = { x: -1, y: -1 }, EPS = 0.01;
const make = (unlocked = 36, over: Partial<Item> = {}): Item[] =>
  NAMES.map((name, i) => ({ name, sector: Math.floor(i / 6), locked: i >= unlocked, gears: 0, fragment: false, ...over }));
const hit = (a: Box, b: Box) => a.x < b.x + b.w - EPS && b.x < a.x + a.w - EPS && a.y < b.y + b.h - EPS && b.y < a.y + a.h - EPS;
const inside = (a: Box, b: Box) => a.x >= b.x - EPS && a.y >= b.y - EPS && a.x + a.w <= b.x + b.w + EPS && a.y + a.h <= b.y + b.h + EPS;

/** Paints once on a fake context; text is measured with a deliberately wide 0.64em advance. */
function shot(w: number, h: number, items: Item[], selected = 0, hover = AWAY, practice = false) {
  const log: string[] = [], words: Word[] = [], strokes: { style: string; width: number }[] = [];
  const stack: Record<string, unknown>[] = [];
  let state: Record<string, unknown> = { font: '10px x', textAlign: 'start', strokeStyle: '#000', lineWidth: 1, sx: 1 };
  const size = () => Number(/([\d.]+)px/.exec(String(state.font))![1]);
  const wide = (s: string) => s.length * size() * 0.64;
  const ctx = new Proxy({}, {
    set: (_, k, v) => {
      assert(stack.length, `${String(k)} leaks outside save/restore`);
      assert(!/NaN|undefined/.test(String(v)), `${String(k)} = ${String(v)}`);
      state[String(k)] = v; log.push(`${String(k)}=${typeof v === 'object' ? 'paint' : v}`); return true;
    },
    get: (_, key) => (...a: unknown[]) => {
      const k = String(key);
      for (const v of a) if (typeof v === 'number') assert(Number.isFinite(v), `${k} got ${v}`);
      log.push(`${k}(${a.join()})`);
      if (k === 'measureText') return { width: wide(String(a[0])) };
      if (k.startsWith('create')) return { addColorStop: (o: number, c: string) => { assert(o >= 0 && o <= 1); log.push(`stop ${o} ${c}`); } };
      if (k === 'save') stack.push({ ...state });
      if (k === 'restore') { assert(stack.length, 'restore without save'); state = stack.pop()!; }
      if (k === 'arc') assert(Number(a[2]) >= 0, 'negative radius');
      if (k === 'scale') state.sx = Number(state.sx) * Number(a[0]);
      if (k === 'stroke') strokes.push({ style: String(state.strokeStyle), width: Number(state.lineWidth) * Number(state.sx) });
      if (k === 'fillText') {
        const s = String(a[0]), full = wide(s), tw = Math.min(full, Number(a[3] ?? Infinity)), at = state.textAlign, px = size();
        assert(tw > full * 0.85, `"${s}" is squashed at ${w}x${h}`);
        assert.equal(state.textBaseline, 'middle');
        words.push({ s, size: px, x: Number(a[1]) - (at === 'center' ? tw / 2 : at === 'right' ? tw : 0), y: Number(a[2]) - px * 0.4, w: tw, h: px * 0.8 });
      }
    },
  }) as CanvasRenderingContext2D;
  const rects = drawBoard(ctx, w, h, items, selected, hover, practice);
  assert.equal(stack.length, 0, 'unbalanced save/restore');
  return { rects, words, strokes, log: log.join('\n') };
}

for (const [w, h] of [[800, 450], [1024, 576], [1280, 720], [1366, 768], [1920, 1080], [1280, 800], [1024, 768]]) {
  const s = Math.min(w / 1280, h / 720), area = { x: 0, y: 0, w, h: h - 84 * s };
  for (const unlocked of [1, 20, 36]) for (const practice of [false, true]) {
    const items = make(unlocked, { gears: 3, fragment: true }), { rects, words, log } = shot(w, h, items, 3, AWAY, practice);
    assert.equal(rects.length, 36);
    rects.forEach((r, i) => {
      assert(r.w > 0 && r.h > 0 && inside(r, area), `card ${i} leaves the board at ${w}x${h}`);
      rects.forEach((q, j) => assert(i === j || !hit(r, q), `cards ${i} and ${j} overlap`));
      if (i % 6) assert(Math.abs(r.y - rects[i - 1].y) < EPS && r.x > rects[i - 1].x, 'columns run left to right');
      if (i > 5) assert(Math.abs(r.x - rects[i - 6].x) < EPS && r.y > rects[i - 6].y, 'rows run top to bottom');
      const own = words.filter((t) => hit(t, r));
      assert(own.every((t) => inside(t, r)), `text spills from card ${i} at ${w}x${h}`);
      const said = own.map((t) => t.s).join(' ');
      assert(said.includes(NAMES[i]), `${NAMES[i]} unreadable: "${said}"`);
      assert(said.includes(String(i + 1).padStart(2, '0')), 'mission number shown');
      const locked = items[i].locked && !practice;
      assert.equal(said.includes('CLEAR'), locked, 'only locked cards carry the hint');
      if (locked) assert(said.includes(`CLEAR ${String(i).padStart(2, '0')}`), 'hint names the mission to clear');
    });
    words.forEach((a, i) => {
      assert(inside(a, area), `"${a.s}" enters the BACK strip or leaves the canvas at ${w}x${h}`);
      assert(a.size >= 9, `"${a.s}" is ${a.size}px at ${w}x${h}`);
      words.forEach((b, j) => assert(j <= i || !hit(a, b), `"${a.s}" collides with "${b.s}" at ${w}x${h}`));
    });
    SECTORS.forEach((name, row) => {
      const label = words.find((t) => t.s === name);
      assert(label && label.y > rects[row * 6].y && label.y + label.h < rects[row * 6].y + rects[row * 6].h, `${name} labels row ${row}`);
      assert(label.x + label.w <= rects[row * 6].x, `${name} sits left of its row`);
    });
    const sum = words.find((t) => t.s === '108 / 108')!, icon = Number(/fillStyle=#ffc35a\nfillText\(108 \/ 108.*\nbeginPath\(\)\nmoveTo\(([\d.]+)/.exec(log)![1]);
    assert(icon < sum.x, `header gear touches the total at ${w}x${h}`);
    const title = practice ? 'REHEARSAL   /   NO SAVE' : 'MISSION SELECT';
    assert.equal(words.filter((t) => /MISSION SELECT|REHEARSAL/.test(t.s)).map((t) => t.s).join(), title);
  }
}

const view = (items: Item[], sel = 0, hover = AWAY) => shot(1280, 720, items, sel, hover);
const count = (log: string, part: string) => log.split(part).length - 1;
const base = view(make()), spot = base.rects[8], over = { x: spot.x + 5, y: spot.y + 5 };
assert.equal(view(make()).log, base.log, 'same input, same picture');
assert.deepEqual(view(make(), 8, over).rects, base.rects, 'focus never moves a card');

const focus = (sel: number, hover = AWAY) => view(make(6), sel, hover).strokes.filter((t) => t.style === LOCK_FOCUS);
assert.deepEqual(focus(8), [{ style: LOCK_FOCUS, width: 2 }], 'locked focus stroke');
assert.equal(focus(2).length, 0, 'locked focus stroke only when a locked card is selected');
assert.equal(focus(2, over).length, 0, 'hovering a locked card is not focus');
const looks = [view(make()), view(make(), 8), view(make(), 0, over), view(make(), 8, over)].map((v) => v.log);
assert.equal(new Set(looks).size, 4, 'idle, focus, hover and both look different');
assert.notEqual(view(make(6), 0, over).log, view(make(6)).log, 'hover reads on locked cards');

for (let g = 1; g <= 3; g++) assert.equal(count(view(make(36, { gears: g })).log, 'fillStyle=#ffc35a'), count(base.log, 'fillStyle=#ffc35a') + 36 * g, `${g} gears lit`);
assert(!base.log.includes('#9ff5ff'), 'no diamond before recovery');
assert(view(make(36, { fragment: true })).log.includes('#9ff5ff'), 'recovered diamond shown');
const items = make(9), before = JSON.stringify(items);
view(items); assert.equal(JSON.stringify(items), before, 'items are not mutated');
console.log('board: 7 sizes, bounds, overlap, text fit, locks, focus, hover, gears, diamond and determinism passed');
