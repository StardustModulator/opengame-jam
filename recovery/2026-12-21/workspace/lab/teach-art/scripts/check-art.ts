// Smoke test for src/breachArt.ts on a recording canvas: bounds, state hygiene, determinism, visible states.
import assert from 'node:assert/strict';
import { drawIris, drawRogue } from '../src/breachArt.ts';

type Op = [string, ...unknown[]];
const POINTS: Record<string, number> = { moveTo: 1, lineTo: 1, quadraticCurveTo: 2, bezierCurveTo: 3 };

/** Runs a painter on a fake context that supports translate only, so every extent is exact. */
function record(paint: (c: CanvasRenderingContext2D) => void) {
  const ops: Op[] = [], box = { l: Infinity, t: Infinity, r: -Infinity, b: -Infinity };
  const stack: number[][] = [], sweep: Record<string, number> = {}, props: Record<string, unknown> = {};
  let ox = 0, oy = 0, arcs = 0;
  const reach = (x: number, y: number, r = 0) => {
    box.l = Math.min(box.l, ox + x - r); box.r = Math.max(box.r, ox + x + r);
    box.t = Math.min(box.t, oy + y - r); box.b = Math.max(box.b, oy + y + r);
  };
  const call = (name: string, a: number[]) => {
    for (const v of a) if (typeof v === 'number') assert(Number.isFinite(v), `${name} got ${v}`);
    ops.push([name, ...a]);
    if (name === 'save') stack.push([ox, oy]);
    else if (name === 'restore') { assert(stack.length, 'restore without save'); [ox, oy] = stack.pop()!; }
    else assert(stack.length, `${name} outside save/restore`);
    if (name === 'translate') { ox += a[0]; oy += a[1]; }
    else if (name === 'beginPath') arcs = 0;
    else if (name === 'arc') { assert(a[2] >= 0, 'negative radius'); arcs += Math.abs(a[4] - a[3]); reach(a[0], a[1], a[2]); }
    else if (name === 'fillRect' || name === 'rect') { reach(a[0], a[1]); reach(a[0] + a[2], a[1] + a[3]); }
    else if (POINTS[name]) for (let i = 0; i < POINTS[name] * 2; i += 2) reach(a[i], a[i + 1]);
    else if (name === 'stroke') { const k = String(props.strokeStyle); sweep[k] = (sweep[k] ?? 0) + arcs; }
    else if (name.startsWith('create')) return { addColorStop: (o: number, col: string) => ops.push(['stop', o, col]) };
    else assert(['save', 'restore', 'closePath', 'fill', 'clip'].includes(name), `unsupported canvas call ${name}`);
  };
  paint(new Proxy(props, {
    get: (_, k) => (...a: number[]) => call(String(k), a),
    set: (o, k, v) => { assert(stack.length, `${String(k)} leaks`); o[String(k)] = v; ops.push(['set', k, v]); return true; },
  }) as unknown as CanvasRenderingContext2D);
  assert.equal(stack.length, 0, 'unbalanced save/restore');
  return { box, sweep, log: JSON.stringify(ops) };
}

const iris = (p: number, locked: boolean, t = 0) => record((c) => drawIris(c, 200, 300, p, locked, t));
const rogue = (t: number, weak: boolean) => record((c) => drawRogue(c, 200, 300, t, weak));
const rgb = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
const has = (log: string, test: (r: number, g: number, b: number) => boolean) =>
  (log.match(/#[0-9a-f]{6}/g) ?? []).some((h) => { const [r, g, b] = rgb(h); return test(r, g, b); });
const scarlet = (r: number, g: number, b: number) => r > 220 && g < 80 && b < 100;
const mint = (r: number, g: number, b: number) => g > 230 && r < 190 && b > 150 && b < g;
const ice = (r: number, g: number, b: number) => r > 220 && g > 240 && b > 240;
const cyan = (r: number, g: number, b: number) => r < 130 && g > 220 && b > 240;

for (let t = 0; t < 600; t += 7) {
  for (const locked of [true, false]) for (const p of [0, 0.37, 1]) {
    const { box } = iris(p, locked, t);
    assert(box.l >= 172 && box.r <= 228, `iris width ${box.l}..${box.r}`);
    assert(box.t >= 257 && box.t <= 259 && box.b === 316, `iris height ${box.t}..${box.b}`);
  }
  for (const weak of [true, false]) {
    const { box } = rogue(t, weak);
    assert(box.l >= 190 && box.r <= 232 && box.t >= 292, `rogue reach ${JSON.stringify(box)}`);
    assert.equal(box.b, 328, 'rogue stands on the floor');
  }
}

for (const locked of [true, false]) {
  const lit = (p: number) => Object.entries(iris(p, locked).sweep)
    .reduce((n, [k, v]) => n + (k[0] === '#' && (locked ? scarlet : mint)(...(rgb(k) as [number, number, number])) ? v : 0), 0);
  const arc = [0, 0.1, 0.25, 0.5, 0.9, 1].map(lit);
  for (let i = 1; i < arc.length; i++) assert(arc[i] > arc[i - 1], `progress must light more arc: ${arc}`);
  assert.equal(iris(-3, locked).log, iris(0, locked).log, 'progress clamps low');
  assert.equal(iris(9, locked).log, iris(1, locked).log, 'progress clamps high');
}
assert(has(iris(1, true).log, scarlet) && !has(iris(1, true).log, mint), 'locked is red only');
assert(has(iris(1, false).log, mint) && has(iris(1, false).log, ice) && !has(iris(1, false).log, scarlet), 'open is ice and mint');
assert(has(rogue(0, false).log, scarlet) && !has(rogue(0, false).log, cyan), 'hostile eye is scarlet');
assert(has(rogue(0, true).log, cyan), 'weak phase is cyan');

for (const shot of [(t: number) => iris(0.5, true, t), (t: number) => iris(1, false, t), (t: number) => rogue(t, false), (t: number) => rogue(t, true)]) {
  assert.equal(shot(40).log, shot(40).log, 'same tick, same picture');
  assert.notEqual(shot(40).log, shot(55).log, 'art animates');
}
console.log('breach art: bounds, state, progress, palette and animation checks passed');
