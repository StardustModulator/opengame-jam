// Run: node scripts/check-trails.ts. Draws tape traces from real Sims into a recording canvas proxy.
import assert from 'node:assert/strict';
import { Sim, BW, BH, MAX_REC, type Input, type Take } from '../src/sim.ts';
import { drawTraces } from '../src/trails.ts';

type Pt = [number, number];
type Stroke = { subs: Pt[][]; arcs: number[][]; color: string; alpha: number; width: number };

function record(s: Sim, reduce = false) {
  const calls: unknown[][] = [], strokes: Stroke[] = [], rects: { x: number; y: number; color: string; alpha: number }[] = [];
  const initial: Record<string, unknown> = { fillStyle: '#000000', strokeStyle: '#000000', lineWidth: 1, globalAlpha: 1, lineCap: 'butt', globalCompositeOperation: 'source-over' };
  let state = { ...initial }, subs: Pt[][] = [], arcs: number[][] = [];
  const stack: Record<string, unknown>[] = [];
  const ctx = new Proxy({}, {
    set(_, key, v) {
      const k = String(key);
      assert.ok(stack.length, `${k} set outside save/restore`);
      assert.ok(k in initial, `unexpected canvas property ${k}`);
      if (k.endsWith('Style')) assert.match(v, /^#[0-9a-f]{6}$/i);
      if (k === 'globalAlpha') assert.ok(v >= 0 && v <= 1, `alpha ${v}`);
      state[k] = v; calls.push([k, v]); return true;
    },
    get(_, key) {
      const k = String(key);
      if (k in state) return state[k];
      assert.ok(/^(save|restore|beginPath|moveTo|lineTo|arc|stroke|strokeRect|fillRect)$/.test(k), `unexpected canvas call ${k}`);
      return (...a: number[]) => {
        for (const n of a) assert.ok(Number.isFinite(n), `${k} got ${n}`);
        calls.push([k, ...a]);
        if (k === 'save') stack.push({ ...state });
        if (k === 'restore') state = stack.pop()!;
        if (k === 'beginPath') { subs = []; arcs = []; }
        if (k === 'moveTo') subs.push([[a[0], a[1]]]);
        if (k === 'lineTo') subs.at(-1)!.push([a[0], a[1]]);
        if (k === 'arc') { assert.ok(a[2] > 0); arcs.push(a); }
        if (k === 'stroke') strokes.push({ subs, arcs, color: state.strokeStyle as string, alpha: state.globalAlpha as number, width: state.lineWidth as number });
        if (/Rect$/.test(k)) rects.push({ x: a[0], y: a[1], color: String(k[0] === 'f' ? state.fillStyle : state.strokeStyle), alpha: state.globalAlpha as number });
      };
    },
  }) as unknown as CanvasRenderingContext2D;
  const before = JSON.stringify(s);
  drawTraces(ctx, s, reduce);
  assert.equal(JSON.stringify(s), before, 'game state changed');
  assert.equal(stack.length, 0, 'unbalanced save/restore');
  assert.deepEqual(state, initial, 'canvas state leaked');
  const core = strokes.filter(o => o.width <= 3); // every shape is a faint halo plus a thin core
  const dashes = core.filter(o => !o.arcs.length && o.subs.length === 1);
  return { calls, strokes, rects, dashes, cross: core.filter(o => o.subs.length === 4), rings: core.filter(o => o.arcs.length) };
}

const rgb = (c: string) => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const amber = (c: string) => { const [r, g, b] = rgb(c); return r > g && g > b; };
const cyan = (c: string) => { const [r, g, b] = rgb(c); return b > r && g > r; };
const corrupt = (c: string) => { const [r, g, b] = rgb(c); return g < r && g < b; };

const row = (c: string) => '#' + c.repeat(28) + '#';
const map = Array.from({ length: 17 }, (_, y) => (y === 0 || y > 14 ? row('#') : row('.')));
map[14] = '#..S................^^^.....E#';
const FLOOR = 15 * 32;
const make = (tapes = 3) => new Sim({ name: 't', hint: '', tapes, parTakes: 1, parTime: 9, map } as ConstructorParameters<typeof Sim>[0]);
const take = (len: number, at: (i: number) => Pt): Take => ({ len, xs: Float32Array.from({ length: len }, (_, i) => at(i)[0]), ys: Float32Array.from({ length: len }, (_, i) => at(i)[1]) });
const idle: Input = { left: false, right: false, jumpHeld: false, jumpPressed: false };
const runner = (len: number) => take(len, i => [100 + (i % 200) * 3.4, 300]);
const at = (t: number, ...takes: Take[]) => { const s = make(); s.takes = takes; s.t = t; return s; };

// Wall clock and randomness are off limits.
const now = Date.now, random = Math.random, perf = performance.now;
Date.now = Math.random = performance.now = () => { throw new Error('nondeterministic source used'); };
try {
  // Empty tape, grounded: silent.
  assert.equal(record(make()).strokes.length, 0);

  // Route: amber, local, dotted, fading with temporal distance.
  let r = record(at(80, runner(190)));
  const hx = 100 + 80 * 3.4 + BW / 2;
  assert.ok(r.dashes.length >= 8 && r.dashes.length <= 40, `${r.dashes.length} dashes`);
  assert.ok(r.dashes.every(d => amber(d.color)));
  const xs = r.dashes.flatMap(d => d.subs[0].map(p => p[0]));
  assert.ok(Math.max(...xs) > hx + 120 && Math.max(...xs) <= hx + 300, 'shows local future only');
  assert.ok(Math.min(...xs) < hx - 20 && Math.min(...xs) >= hx - 100, 'shows short history');
  assert.ok(r.dashes.every(d => Math.abs(d.subs[0][1][0] - d.subs[0][0][0]) < 12), 'dotted, not a line');
  assert.ok(r.dashes.at(-1)!.alpha < Math.max(...r.dashes.map(d => d.alpha)) / 2, 'fades out');
  assert.equal(r.cross.length, 0, 'endpoint is not upcoming yet');

  // Time invariance: the same tick always draws the same; dots stay put in the world as t advances.
  assert.deepEqual(r.calls, record(at(80, runner(190))).calls);
  const dots = (t: number) => new Set(record(at(t, runner(190))).dashes.map(d => d.subs[0][0][0].toFixed(2)));
  const a = dots(80), b = dots(81);
  assert.ok([...a].filter(x => b.has(x)).length >= a.size - 1, 'dots crawl between ticks');

  // Bounded work: identical reads and calls for a short and a maximum-length tape.
  const cost = (len: number) => {
    let reads = 0;
    const tk = runner(len);
    const spy = (f: Float32Array) => new Proxy(f, { get(o, k) { if (typeof k === 'string' && /^\d+$/.test(k)) reads++; const v = Reflect.get(o, k, o); return typeof v === 'function' ? v.bind(o) : v; } });
    const s = at(80, { len, xs: spy(tk.xs), ys: spy(tk.ys) });
    const json = JSON.stringify; JSON.stringify = (() => '') as typeof json; // do not count the state snapshot
    try { return { calls: record(s).calls.length, reads }; } finally { JSON.stringify = json; }
  };
  assert.deepEqual(cost(200), cost(MAX_REC));
  assert.ok(cost(MAX_REC).reads < 250, `${cost(MAX_REC).reads} reads`);
  assert.ok(record(at(80, ...Array.from({ length: 5 }, () => runner(120)))).calls.length < 1200);

  // Distance guard: a teleport leaves a gap whatever its phase against the sampling grid.
  for (let cut = 70; cut < 84; cut++) {
    const s = at(70, take(200, i => (i < cut ? [60 + i * 3, 300] : [700 + (i - cut) * 3, 120])));
    const d = record(s).dashes;
    assert.ok(d.every(o => Math.hypot(o.subs[0][1][0] - o.subs[0][0][0], o.subs[0][1][1] - o.subs[0][0][1]) < 48), `bridged teleport at ${cut}`);
    assert.ok(d.some(o => o.subs[0][0][0] > 690), 'far side still drawn');
  }
  assert.equal(record(at(80, take(200, () => [200, 300]))).dashes.length, 0, 'a waiting echo has no route to draw');

  // Endpoint crosshair: centred on the final body, only while upcoming.
  r = record(at(80, runner(110)));
  assert.equal(r.cross.length, 1);
  const pts = r.cross[0].subs.flat(), mid = (k: 0 | 1) => (Math.min(...pts.map(p => p[k])) + Math.max(...pts.map(p => p[k]))) / 2;
  assert.ok(Math.abs(mid(0) - (100 + 109 * 3.4 + BW / 2)) < 0.01 && Math.abs(mid(1) - (300 + BH / 2)) < 0.01);

  // Arrival: a brief, growing, fading double ring replaces the crosshair.
  const bloom = (t: number, reduce = false) => record(at(t, runner(110)), reduce);
  assert.equal(bloom(108).rings.length, 0);
  assert.equal(bloom(113).rings.length, 2); assert.equal(bloom(113).cross.length, 0);
  assert.ok(bloom(120).rings[0].arcs[0][2] > bloom(113).rings[0].arcs[0][2]);
  assert.ok(bloom(120).rings[0].alpha < bloom(113).rings[0].alpha);
  assert.equal(bloom(109 + 40).strokes.length, 0, 'bloom is brief');
  assert.equal(bloom(120, true).rings[0].arcs[0][2], bloom(113, true).rings[0].arcs[0][2], 'reduced: rings do not move');

  // Corruption recolours only the infected tape, and dims it.
  for (const t of [80, 112]) {
    const s = at(t, runner(110), take(110, i => [100 + i * 3.4, 200]));
    s.rogue = { index: 0, x: 0, y: 0, hp: 2, delay: 9, armedAt: 99 };
    const all = record(s).strokes, low = (o: Stroke) => (o.subs[0]?.[0][1] ?? o.arcs[0][1]) > 260;
    assert.ok(all.some(low) && all.filter(low).every(o => corrupt(o.color)));
    assert.ok(all.some(o => !low(o)) && all.filter(o => !low(o)).every(o => amber(o.color)));
    assert.ok(Math.max(...all.filter(low).map(o => o.alpha)) < Math.max(...all.filter(o => !low(o)).map(o => o.alpha)));
  }

  // Cyan afterimage: real run, then dash. Off when idle, reduced, dead; never smeared across a portal.
  const s = make(0); s.phaseKit = true;
  for (let i = 0; i < 20; i++) s.step({ ...idle, right: true });
  assert.equal(record(s).rects.length, 0);
  s.step({ ...idle, right: true, dash: true });
  for (let i = 0; i < 5; i++) s.step({ ...idle, right: true });
  const ghosts = record(s).rects;
  assert.ok(ghosts.length >= 2 && ghosts.every(g => cyan(g.color) && g.x < s.p.x && g.alpha < 0.5));
  assert.equal(record(s, true).calls.length, record(make(0), true).calls.length, 'reduced: no afterimage');
  s.status = 'dead'; assert.equal(record(s).rects.length, 0); s.status = 'play';
  s.p.x += 400; assert.equal(record(s).rects.length, 0, 'afterimage bridged a teleport');
  s.p.x -= 400; s.dashTicks = 0; s.spring = 20; assert.ok(record(s).rects.length, 'launch leaves an afterimage');

  // Mid-air R preview: a lip at the exact step height, a floor tick, dim when the step is out of jump reach.
  const lipAlpha = (j: Sim, reduce = false) => {
    const o = record(j, reduce).strokes.filter(q => q.subs.some(u => u.every(p => p[1] === j.p.y)));
    return o.length ? o[0].alpha : 0;
  };
  const tick = (j: Sim) => record(j).strokes.some(q => q.subs.some(u => u[0][1] === FLOOR));
  const j = make(1);
  j.step(idle); assert.equal(lipAlpha(j), 0, 'grounded: no preview');
  j.step({ ...idle, jumpHeld: true, jumpPressed: true });
  for (let i = 0; i < 3; i++) j.step({ ...idle, jumpHeld: true });
  const near = lipAlpha(j);
  assert.ok(near > 0 && tick(j) && FLOOR - j.p.y < 80); assert.ok(lipAlpha(j, true) > 0, 'reduced keeps functional cue');
  for (let i = 0; i < 12; i++) j.step({ ...idle, jumpHeld: true });
  assert.ok(FLOOR - j.p.y > 86 && lipAlpha(j) < near, 'too high to climb reads dimmer');
  const gap = make(1); gap.p.x = 21 * 32 + 5; gap.p.y = 380; gap.p.onGround = false; gap.recX.push(1); gap.recY.push(1);
  assert.ok(lipAlpha(gap) > 0 && !tick(gap), 'spikes are not a landing');
  gap.takes = [take(2, () => [0, 0])]; assert.equal(lipAlpha(gap), 0, 'no tape left, no preview');

  // The reach rule matches the physics: an echo 80 px up can be stood on, one at 90 px cannot.
  for (const [rise, ok] of [[80, true], [90, false]] as const) {
    const c = make(1); c.takes = [take(2, () => [c.spawn.x, FLOOR - rise])];
    c.step({ ...idle, jumpHeld: true, jumpPressed: true });
    for (let i = 0; i < 60 && !c.p.onGround; i++) c.step({ ...idle, jumpHeld: true });
    assert.equal(c.p.groundEcho === 0, ok, `${rise}px step`);
  }
} finally { Date.now = now; Math.random = random; performance.now = perf; }
console.log(`trails: all checks passed (max tape: ${record(at(80, runner(MAX_REC))).calls.length} canvas calls)`);
