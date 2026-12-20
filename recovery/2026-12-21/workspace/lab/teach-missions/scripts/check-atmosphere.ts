// Run: node scripts/check-atmosphere.ts. Draws every sector into a recording canvas proxy.
import assert from 'node:assert/strict';
import { sectorScene } from '../src/atmosphere.ts';

const W = 960, H = 544;
type Grad = { stops: string[] };
type Paint = string | Grad;
type Op = { name: string; args: unknown[]; paint?: Paint; alpha: number };

/** Perceived brightness x opacity of a #rrggbb / #rrggbbaa colour. */
function weight(color: string): number {
  assert.match(color, /^#([0-9a-f]{6}|[0-9a-f]{8})$/i, `colour must be plain hex: ${color}`);
  const n = (i: number) => parseInt(color.slice(i, i + 2), 16) / 255;
  return (0.2126 * n(1) + 0.7152 * n(3) + 0.0722 * n(5)) * (color.length === 9 ? n(7) : 1);
}

function record(sector: number, t: number) {
  const ops: Op[] = [], stack: Record<string, unknown>[] = [];
  const initial = { fillStyle: '#000000', strokeStyle: '#000000', lineWidth: 1, globalAlpha: 1, lineCap: 'butt', lineJoin: 'miter', globalCompositeOperation: 'source-over' };
  let state: Record<string, unknown> = { ...initial };
  const ctx = new Proxy({}, {
    set(_, key, value) {
      assert.ok(stack.length > 0, `${String(key)} set outside save/restore`);
      assert.ok(String(key) in initial, `unexpected canvas property ${String(key)}`);
      if (typeof value === 'number') assert.ok(Number.isFinite(value), `${String(key)} not finite`);
      state[String(key)] = value; return true;
    },
    get(_, key) {
      const name = String(key);
      if (name in state) return state[name];
      return (...args: unknown[]) => {
        for (const a of args) if (typeof a === 'number') assert.ok(Number.isFinite(a), `${name} got ${a}`);
        if (name === 'arc') assert.ok((args[2] as number) >= 0, 'negative radius');
        const paint = /^fill/.test(name) ? state.fillStyle : /^stroke/.test(name) ? state.strokeStyle : undefined;
        ops.push({ name, args, paint: paint as Paint, alpha: state.globalAlpha as number });
        if (name === 'save') stack.push({ ...state });
        if (name === 'restore') { assert.ok(stack.length, 'restore without save'); state = stack.pop()!; }
        if (/Gradient$/.test(name)) {
          const g: Grad & { addColorStop(o: number, c: string): void } = {
            stops: [], addColorStop(o, color) { assert.ok(o >= 0 && o <= 1); weight(color); this.stops.push(color); },
          };
          return g;
        }
      };
    },
  }) as unknown as CanvasRenderingContext2D;
  sectorScene(ctx, sector, t);
  assert.equal(stack.length, 0, 'unbalanced save/restore');
  assert.deepEqual(state, initial, 'canvas state leaked');
  return ops;
}

const key = (ops: Op[]) => JSON.stringify(ops);
const shape = (ops: Op[]) => ops.map(o => o.name).join();
const random = Math.random;
Math.random = () => { throw new Error('Math.random used while drawing'); };
const silhouettes = new Set<string>(), palettes = new Set<string>();
try {
  for (let sector = 0; sector < 6; sector++) {
    const ops = record(sector, 120), where = `sector ${sector}`;
    const first = ops.find(o => /^(fill|stroke)/.test(o.name))!;
    assert.equal(first.name, 'fillRect', `${where}: backdrop must come first`);
    const [x, y, w, h] = first.args as number[];
    assert.ok(x <= 0 && y <= 0 && x + w >= W && y + h >= H, `${where}: backdrop must cover the scene`);
    const sky = first.paint as Grad;
    assert.ok(sky.stops?.length >= 3, `${where}: backdrop needs a layered gradient`);
    assert.ok(sky.stops.every(s => s.length === 7), `${where}: backdrop must be opaque`);
    palettes.add(sky.stops.join()); silhouettes.add(shape(ops));

    for (const o of ops) if (o.paint) {
      const bright = Math.max(...(typeof o.paint === 'string' ? [o.paint] : o.paint.stops).map(weight)) * o.alpha;
      assert.ok(bright < 0.4, `${where}: ${o.name} too bright (${bright.toFixed(2)})`);
    }
    assert.ok(!ops.some(o => /text|image|filter/i.test(o.name)), `${where}: no text or images`);
    assert.ok(ops.length > 60 && ops.length < 1200, `${where}: ${ops.length} canvas calls`);
    assert.ok(ops.filter(o => /Gradient$/.test(o.name)).length <= 12, `${where}: too many gradients`);
    assert.equal(key(ops), key(record(sector, 120)), `${where}: not deterministic`);
    assert.notEqual(key(ops), key(record(sector, 180)), `${where}: not animated`);
    for (const t of [0, 0.5, 9999, 5_000_000]) record(sector, t);
    console.log(`ok ${where}: ${ops.length} canvas calls`);
  }
  assert.equal(palettes.size, 6, 'palettes must be distinct');
  assert.equal(silhouettes.size, 6, 'silhouettes must be distinct');
  for (const bad of [-1, 6, 2.5]) record(bad, 0); // stray sectors still paint a safe scene
} finally { Math.random = random; }
console.log('atmosphere: all checks passed');
