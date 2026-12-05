// Headless solvability check: drives the real Sim with scripted plans.
// Run: node --experimental-strip-types scripts/solve.ts
import { Sim, T } from '../src/sim.ts';
import { LEVELS } from '../src/levels.ts';

type Ph =
  | { to: number; jumpWalls?: boolean }                     // walk to world x
  | { wait: number }
  | { waitFrozen: true }
  | { commit: true }
  | { hop: number; rel?: number; hold?: number }            // jump with dir, holding dir for `rel` ticks
  | { mount: 'echo' | 'tile'; minY?: number; maxX?: number; dir?: number } // brute-force a hop landing on an echo / a higher tile
  | { airCommit: (s: Sim) => boolean; dir: number; rel?: number };       // jump and commit mid-air when cond is true

const cx = (col: number) => col * T + (T - 22) / 2;

class Died extends Error {}

function exec(s: Sim, ph: Ph, resolved: Map<Ph, Ph[]>, ctx: { plan: Ph[]; takeStart: number; idx: number }) {
  const step = (l: boolean, r: boolean, jp: boolean, jh: boolean) => {
    s.step({ left: l, right: r, jumpPressed: jp, jumpHeld: jh });
    if (s.status === 'dead') throw new Died(`died x=${s.p.x.toFixed(0)} y=${s.p.y.toFixed(0)}`);
  };
  if (s.status === 'won') return;
  if ('to' in ph) {
    let n = 0;
    while (Math.abs(s.p.x - ph.to) > 6 || Math.abs(s.p.vx) > 0.3 || !s.p.onGround) {
      const dir = Math.sign(ph.to - s.p.x);
      const close = Math.abs(ph.to - s.p.x) < 9;
      const blocked = !!ph.jumpWalls && s.p.onGround && s.solidAt(Math.floor((s.p.x + (dir > 0 ? 26 : -4)) / T), Math.floor((s.p.y + 20) / T));
      const spike = !!ph.jumpWalls && s.p.onGround && s.tileAt(Math.floor((s.p.x + 11 + dir * 30) / T), Math.floor((s.p.y + 20) / T)) === '^';
      step(dir < 0 && !close, dir > 0 && !close, blocked || spike, blocked || spike || !s.p.onGround);
      if (s.status === 'won') return;
      if (++n > 2000) throw new Error(`stuck walking to ${ph.to} at x=${s.p.x.toFixed(0)}`);
    }
  } else if ('wait' in ph) { for (let k = 0; k < ph.wait; k++) step(false, false, false, false); }
  else if ('waitFrozen' in ph) { let n = 0; while (s.takes.some((_, k) => !s.echoPos(k).frozen)) { step(false, false, false, false); if (++n > 5000) throw new Error('never froze'); } }
  else if ('commit' in ph) { if (!s.commitTake()) throw new Error('commit refused'); ctx.takeStart = ctx.idx + 1; }
  else if ('hop' in ph) {
    const rel = ph.rel ?? 999, hold = ph.hold ?? 90;
    step(ph.hop < 0, ph.hop > 0, true, true);
    for (let k = 1; k < hold; k++) { step(ph.hop < 0 && k < rel, ph.hop > 0 && k < rel, false, true); if (s.status === 'won' || (k > 3 && s.p.onGround)) break; }
  } else if ('airCommit' in ph) {
    const rel = ph.rel ?? 999;
    step(ph.dir < 0, ph.dir > 0, true, true);
    for (let k = 1; k < 120; k++) {
      step(ph.dir < 0 && k < rel, ph.dir > 0 && k < rel, false, true);
      if (ph.airCommit(s)) { if (!s.commitTake()) throw new Error('air commit refused'); ctx.takeStart = ctx.idx + 1; return; }
      if (s.p.onGround) throw new Error('landed before air commit');
    }
  } else if ('mount' in ph) {
    if (!resolved.has(ph)) {
      // brute force: replay this take's earlier phases, then try (offset, rel) hops
      const y0 = () => s.p.y;
      for (const dx of [0, -8, 8, -16, 16, -24, 24, -32, 32, -48, 48, -64, 64]) for (const dir of ph.dir ? [ph.dir] : [1, -1]) for (let rel = 2; rel <= 60; rel += 2) {
        try {
          s.restart();
          for (let j = ctx.takeStart; j < ctx.idx; j++) exec(s, ctx.plan[j], resolved, { ...ctx, idx: j });
          const startY = y0();
          const seq: Ph[] = [];
          if (dx) seq.push({ to: s.p.x + dx });
          seq.push({ hop: dir, rel });
          for (const q of seq) exec(s, q, resolved, ctx);
          const ok = s.p.onGround && s.p.y < startY - 4 && (ph.mount === 'echo' ? s.p.groundEcho >= 0 : s.p.groundEcho < 0) && (ph.minY === undefined || s.p.y <= ph.minY);
          if (ok) { resolved.set(ph, seq); s.restart(); for (let j = ctx.takeStart; j < ctx.idx; j++) exec(s, ctx.plan[j], resolved, { ...ctx, idx: j }); for (const q of seq) exec(s, q, resolved, ctx); return; }
        } catch (e) { if (!(e instanceof Died) && !(e as Error).message.startsWith('stuck')) throw e; }
      }
      throw new Error(`no mount found at plan step ${ctx.idx} from x=${s.p.x.toFixed(0)}`);
    }
    for (const q of resolved.get(ph)!) exec(s, q, resolved, ctx);
  }
}

function run(i: number, plan: Ph[]) {
  const s = new Sim(LEVELS[i]);
  const resolved = new Map<Ph, Ph[]>();
  const ctx = { plan, takeStart: 0, idx: 0 };
  for (ctx.idx = 0; ctx.idx < plan.length && s.status !== 'won'; ctx.idx++) exec(s, plan[ctx.idx], resolved, ctx);
  let n = 0;
  while (s.status === 'play' && n++ < 600) s.step({ left: false, right: s.p.x < s.exit.x + 6, jumpPressed: false, jumpHeld: false });
  return s;
}

const F = { waitFrozen: true } as const;
const plans: Ph[][] = [
  [{ to: cx(27), jumpWalls: true }],
  [{ to: cx(5) }, { commit: true }, { to: cx(27) }],
  [{ to: cx(13) }, { commit: true }, F, { to: cx(11) }, { mount: 'echo' }, { mount: 'tile' }, { to: cx(26) }],
  [{ to: cx(14) }, { commit: true }, F, { to: cx(12) }, { mount: 'echo' }, { commit: true }, F, { to: cx(12) }, { mount: 'echo' }, { mount: 'tile' }, { to: cx(27) }],
  [{ to: cx(4) }, { commit: true }, { to: cx(13), jumpWalls: true }, { commit: true }, { to: cx(26), jumpWalls: true }],
  [{ to: cx(8) }, { airCommit: (s) => s.p.vy > 0 && s.p.y > 340, dir: 1 }, F, { to: cx(7) }, { mount: 'echo', dir: 1 }, { hop: 1 }, { to: cx(22) }],
  [{ to: cx(3) }, { commit: true }, F, { mount: 'echo', dir: 1 }, { mount: 'tile', dir: 1 }, { to: cx(5) }, { commit: true }, F, { mount: 'echo', dir: 1 }, { mount: 'tile', dir: 1 }, { to: cx(26), jumpWalls: true }],
  [{ to: cx(18) }, { airCommit: (s) => s.p.vy < 0 && s.p.y + 28 < 15 * T - 52, dir: 0 }, F, { to: cx(16) }, { mount: 'echo', dir: 1 },
   { airCommit: (s) => s.p.vy < 0 && s.p.y + 28 < 15 * T - 52 - 28 - 52, dir: 0 }, F, { to: cx(16) }, { mount: 'echo', dir: 1 }, { mount: 'echo', dir: 1 }, { mount: 'tile', dir: 1 }, { to: cx(24) }],
  [{ to: cx(3) }, { commit: true }, { to: cx(11) }, { airCommit: (s) => s.p.vy > 0 && s.p.y + 28 > 15 * T - 34, dir: 1 }, F, { to: cx(10) }, { mount: 'echo', dir: 1 }, { hop: 1 }, { to: cx(25) }],
  [{ to: cx(4) }, { commit: true }, { to: cx(9) }, { commit: true }, F, { to: cx(8) }, { mount: 'echo', dir: 1 }, { mount: 'tile', dir: 1 }, { to: cx(11) }, { commit: true },
   F, { to: cx(21), jumpWalls: true }, { airCommit: (s) => s.p.vy < 0 && s.p.y + 28 < 15 * T - 50, dir: 0 }, F, { to: cx(8) }, { mount: 'echo', dir: 1 }, { mount: 'tile', dir: 1 }, { to: cx(19), jumpWalls: true }, { mount: 'echo', dir: 1 }, { mount: 'tile', dir: 1 }, { to: cx(26) }],
];

let fails = 0;
for (let i = 0; i < LEVELS.length; i++) {
  try {
    const s = run(i, plans[i]);
    const ok = s.status === 'won';
    console.log(`${ok ? 'PASS' : 'FAIL'} L${i + 1} ${LEVELS[i].name}: takes=${s.takes.length}/${LEVELS[i].tapes} finalRun=${(s.t / 60).toFixed(2)}s`);
    if (!ok) fails++;
  } catch (e) { console.log(`FAIL L${i + 1} ${LEVELS[i].name}: ${(e as Error).message}`); fails++; }
}
process.exit(fails ? 1 : 0);
