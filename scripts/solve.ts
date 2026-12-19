// Headless solvability check: drives the real Sim with scripted plans.
// Run: node --experimental-strip-types scripts/solve.ts
import { Sim, T } from '../src/sim.ts';
import { LEVELS } from '../src/levels.ts';

type Ph =
  | { coil:true } | { dash:number } | { through:number }
  | { to: number; jumpWalls?: boolean }                     // walk to world x
  | { wait: number }
  | { waitFrozen: true }
  | { commit: true }
  | { hop: number; rel?: number; hold?: number }            // jump with dir, holding dir for `rel` ticks
  | { mount: 'echo' | 'tile'; minY?: number; maxX?: number; dir?: number; dxs?: number[] } // brute-force a hop landing on an echo / a higher tile
  | { airCommit: (s: Sim) => boolean; dir: number; rel?: number }
  | { until: (s: Sim) => boolean; max?: number };       // jump and commit mid-air when cond is true

const cx = (col: number) => col * T + (T - 22) / 2;

class Died extends Error {}

function exec(s: Sim, ph: Ph, resolved: Map<Ph, Ph[]>, ctx: { plan: Ph[]; takeStart: number; idx: number }) {
  const step = (l: boolean, r: boolean, jp: boolean, jh: boolean) => {
    s.step({ left: l, right: r, jumpPressed: jp, jumpHeld: jh });
    if (s.status === 'dead') throw new Died(`died x=${s.p.x.toFixed(0)} y=${s.p.y.toFixed(0)}`);
  };
  if (s.status === 'won') return;
  if ('coil' in ph) { for(let k=0;k<100&&!s.spring;k++) step(true,false,false,false); }
  else if ('dash' in ph) {
    s.step({left:ph.dash<0,right:ph.dash>0,jumpHeld:false,jumpPressed:false,dash:true});
    for(let k=1;k<12;k++) step(ph.dash<0,ph.dash>0,false,false);
  } else if ('through' in ph) {
    for(let k=0;k<500;k++) {
      step(ph.through<0,ph.through>0,false,false);
      if (s.portalLatch) return;
    }
    throw new Error('no portal reached');
  } else if ('to' in ph) {
    let n = 0;
    while (true) {
      const onBelt = s.p.onGround && ['<', '>'].includes(s.tileAt(Math.floor((s.p.x + 11) / T), Math.floor((s.p.y + 29) / T)));
      if (Math.abs(s.p.x - ph.to) <= 6 && s.p.onGround && (onBelt || Math.abs(s.p.vx) < 0.3)) break;
      const dir = Math.sign(ph.to - s.p.x);
      const fy = Math.floor((s.p.y + 29) / T); const belt = s.p.onGround && ['<', '>'].includes(s.tileAt(Math.floor((s.p.x + 11) / T), fy));
      const close = Math.abs(ph.to - s.p.x) < (belt ? 2 : 9);
      const blocked = !!ph.jumpWalls && s.p.onGround && s.solidAt(Math.floor((s.p.x + (dir > 0 ? 26 : -4)) / T), Math.floor((s.p.y + 20) / T));
      const spike = !!ph.jumpWalls && s.p.onGround && s.tileAt(Math.floor((s.p.x + 11 + dir * 30) / T), Math.floor((s.p.y + 20) / T)) === '^';
      step(dir < 0 && !close, dir > 0 && !close, blocked || spike, blocked || spike || !s.p.onGround);
      if (s.status === 'won' || (s.lockTick && Math.abs(ph.to-s.exit.x-9)<10)) return;
      if (++n > 2000) throw new Error(`stuck walking to ${ph.to} at x=${s.p.x.toFixed(0)}`);
    }
  } else if ('wait' in ph) { for (let k = 0; k < ph.wait; k++) step(false, false, false, false); }
  else if ('until' in ph) { let n = 0; while (!ph.until(s)) { step(false, false, false, false); if (++n > (ph.max ?? 3000)) throw new Error('until timed out'); } }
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
      // For each (offset, dir) scan every release tick; keep the middle of the longest run of
      // working values so the recorded hop is the most forgiving one, not a knife-edge.
      const attempt = (dx: number, dir: number, rel: number): (Ph[] & { off?: number }) | null => {
        try {
          s.restart();
          for (let j = ctx.takeStart; j < ctx.idx; j++) exec(s, ctx.plan[j], resolved, { ...ctx, idx: j });
          const startY = y0();
          const seq: Ph[] = [];
          if (dx) seq.push({ to: s.p.x + dx });
          seq.push({ hop: dir, rel });
          for (const q of seq) exec(s, q, resolved, ctx);
          const ok = s.p.onGround && s.p.y < startY - 4 && (ph.mount === 'echo' ? s.p.groundEcho >= 0 : s.p.groundEcho < 0) && (ph.minY === undefined || s.p.y <= ph.minY);
          if (!ok) return null;
          // distance from the middle of what we landed on (lifts / echoes); ledges have no middle
          const mid = s.p.groundLift >= 0 ? s.lifts[s.p.groundLift].x + s.lifts[s.p.groundLift].w / 2 - 11 : s.p.groundEcho >= 0 ? s.echoPos(s.p.groundEcho).x : null;
          return Object.assign(seq, { off: mid === null ? 0 : Math.abs(s.p.x - mid) });
        } catch (e) { if (!(e instanceof Died) && !(e as Error).message.startsWith('stuck')) throw e; return null; }
      };
      let pick: { dx: number; dir: number; rel: number; len: number; off: number } | null = null;
      for (const dx of ph.dxs ?? [0, -8, 8, -16, 16, -24, 24, -32, 32, -48, 48, -64, 64]) {
       for (const dir of ph.dir !== undefined ? [ph.dir] : [0, 1, -1]) {
        let best: number[] = [], cur: number[] = [];
        const off = new Map<number, number>();
        for (let rel = 2; rel <= (dir ? 60 : 2); rel += 2) {
          const a = attempt(dx, dir, rel);
          if (a) { off.set(rel, a.off ?? 0); cur.push(rel); if (cur.length > best.length) best = [...cur]; } else cur = [];
        }
        if (best.length) {
          // middle of the widest working range, unless another release lands nearer the middle of a lift / echo
          let rel = best[Math.floor((best.length - 1) / 2)];
          for (const r of best) if (off.get(r)! < off.get(rel)! - 4) rel = r;
          const o = off.get(rel)!;
          if (!pick || o < pick.off - 4) pick = { dx, dir, rel, len: best.length, off: o };
        }
       }
       if (pick) break;
      }
      if (pick) {
        const seq = attempt(pick.dx, pick.dir, pick.rel)!;
        resolved.set(ph, seq); s.restart(); for (let j = ctx.takeStart; j < ctx.idx; j++) exec(s, ctx.plan[j], resolved, { ...ctx, idx: j }); for (const q of seq) exec(s, q, resolved, ctx); return;
      }
      throw new Error(`no mount found at plan step ${ctx.idx} from x=${s.p.x.toFixed(0)}`);
    }
    for (const q of resolved.get(ph)!) exec(s, q, resolved, ctx);
  }
}

type Op = number[] | 'c';
export const solutions: Record<string, Op[]> = {};
function run(i: number, plan: Ph[]) {
  const s = new Sim(LEVELS[i]);
  // record the exact inputs of the successful path (restarts rewind the log to the last commit)
  const log: Op[] = []; let mark = 0;
  const st = s.step.bind(s), rs = s.restart.bind(s), cm = s.commitTake.bind(s);
  s.step = (inp) => { const op = [+inp.left, +inp.right, +inp.jumpPressed, +inp.jumpHeld];
    if (inp.pulse || inp.dash) op.push(Number(!!inp.pulse),Number(!!inp.dash));
    log.push(op); st(inp); };
  let committing = false;
  s.restart = (c = true) => { if (!committing) log.length = mark; rs(c); };
  s.commitTake = () => { committing = true; const ok = cm(); committing = false; if (ok) { log.push('c'); mark = log.length; } return ok; };
  solutions[LEVELS[i].name] = log;
  const resolved = new Map<Ph, Ph[]>();
  const ctx = { plan, takeStart: 0, idx: 0 };
  for (ctx.idx = 0; ctx.idx < plan.length && s.status !== 'won'; ctx.idx++) exec(s, plan[ctx.idx], resolved, ctx);
  let n = 0;
  while (s.status === 'play' && n++ < 600) s.step({ left: false, right: !s.lockTick && s.p.x < s.exit.x + 6, jumpPressed: false, jumpHeld: false, pulse:s.inBand && s.phase===s.center });
  return s;
}

const F = { waitFrozen: true } as const;
const go = (col:number):Ph => ({to:cx(col), jumpWalls:true});
const record:Ph = {commit:true}, warp:Ph={through:1};
const gate:Ph = {until:s=>s.t%144===78};
const dash:Ph={dash:1}, back:Ph={dash:-1};
const plans: Record<string, Ph[]> = {
  'INDUCTION':[go(27)],
  'VEIL':[go(7),dash,go(20),dash,go(27)],
  'TIDAL LOCK':[go(4),{hop:0},record,go(10),gate,go(19),gate,go(26)],
  'SHATTER':[go(4),record,go(27)],
  'BACKFEED':[go(18),{hop:0},go(21),record,go(19),go(4),go(27)],
  'DEAD DROP':[go(3),record,go(16),record,go(27)],
  'FOLD':[go(4),record,warp,go(4)],
  'SWITCHBACK':[go(26),go(10)],
  'FLASHPOINT':[go(5),{hop:0},go(3),record,go(9),dash,go(13),dash,go(22),gate,go(27)],
  'HIGH TREASON':[go(4),record,warp,go(21),{hop:0},go(19),record,warp,go(2)],
  'SPLINTER':[go(3),record,go(7),{hop:1},go(19),record,go(27)],
  'CROSSFIRE':[go(4),record,go(8),gate,go(12),{hop:0},go(13),record,go(8),gate,go(18),dash,go(27)],
  'UNDERTOW':[go(4),record,warp,go(20),gate,go(5),go(10)],
  'DOUBLE HELIX':[go(4),record,warp,go(23),{hop:0},go(21),record,warp,go(16),back,go(12),back,go(2)],
  'EVENT HORIZON':[go(4),record,go(6),{hop:0},go(16),record,{wait:42},go(21.25),dash,go(27)],
  'BLACKOUT':[go(4),record,warp,go(24),{hop:0},go(22),record,warp,go(18),gate,go(11),back,go(7),back,{coil:true},go(16)],
  'BOOT SEQUENCE': [{ to: cx(27), jumpWalls: true }],
  'HOLD': [{ to: cx(5) }, { commit: true }, { to: cx(27) }],
  'STEP': [{ to: cx(13) }, { commit: true }, F, { to: cx(11) }, { mount: 'echo' }, { mount: 'tile' }, { to: cx(26) }],
  'STACK': [{ to: cx(14) }, { commit: true }, F, { to: cx(12) }, { mount: 'echo' }, { commit: true }, F, { to: cx(12) }, { mount: 'echo' }, { mount: 'tile' }, { to: cx(26) }],
  'RELAY': [{ to: cx(4) }, { commit: true }, { to: cx(13), jumpWalls: true }, { commit: true }, { to: cx(26), jumpWalls: true }],
  'FREEZE FRAME': [{ to: cx(8) }, { airCommit: (s) => s.p.vy > 0 && s.p.y > 340, dir: 1 }, F, { to: cx(7) }, { mount: 'echo', dir: 1 }, { hop: 1 }, { to: cx(22) }],
  'LASER LEDGE': [{ to: cx(3) }, { commit: true }, F, { mount: 'echo', dir: 1 }, { mount: 'tile', dir: 1 }, { to: cx(5) }, { commit: true }, F, { mount: 'echo', dir: 1 }, { mount: 'tile', dir: 1 }, { to: cx(26), jumpWalls: true }],
  'TOWER': [{ to: cx(18) }, { airCommit: (s) => s.p.vy < 0 && s.p.y + 28 < 15 * T - 26, dir: 0 }, F, { to: cx(18) }, { mount: 'echo' },
   { airCommit: (s) => s.p.vy < 0 && s.p.y + 28 < 15 * T - 26 - 28 - 26, dir: 0 }, F, { to: cx(18) }, { mount: 'echo' }, { mount: 'echo' }, { mount: 'tile', dir: 1 }, { to: cx(24) }],
  'OPEN LOOP': [{ to: cx(3) }, { commit: true }, { to: cx(11) }, { airCommit: (s) => s.p.vy > 0 && s.p.y + 28 > 15 * T - 34, dir: 1 }, F, { to: cx(10) }, { mount: 'echo', dir: 1 }, { hop: 1 }, { to: cx(25) }],
  'FINAL CALIBRATION': [{ to: cx(4) }, { commit: true }, { to: cx(9) }, { commit: true }, F, { to: cx(8) }, { mount: 'echo', dir: 1 }, { mount: 'tile', dir: 1 }, { to: cx(11) }, { commit: true },
   F, { to: cx(21), jumpWalls: true }, { commit: true }, F, { to: cx(8) }, { mount: 'echo', dir: 1 }, { mount: 'tile', dir: 1 }, { to: cx(19), jumpWalls: true }, { mount: 'echo', dir: 1 }, { mount: 'tile', dir: 1 }, { to: cx(26) }],
  'DRY RUN': [{ to: cx(4) }, { commit: true }, { to: cx(12) }, { commit: true }, F, { to: cx(11) }, { mount: 'echo', dir: 1 }, { mount: 'tile', dir: 1 }, { to: cx(14) }, { commit: true }, F, { to: cx(11) }, { mount: 'echo', dir: 1 }, { mount: 'tile', dir: 1 }, { to: cx(25) }],
  'BELT DRIVE': [{ to: cx(9), jumpWalls: true }, { commit: true }, { to: cx(27), jumpWalls: true }],
  'POWER LIFT': [{ wait: 150 }, { to: cx(10) }, { commit: true }, { to: cx(17) }, { mount: 'tile', dir: 1 }, { until: (s) => s.lifts[0].u >= 0.999 }, { hop: 1, rel: 30 }, { to: cx(26) }],
  'ONE-SHOT': [{ wait: 140 }, go(7), {hop:0}, go(2), { commit: true }, { to: cx(24) }, { until: (s) => s.channels[0] }, { to: cx(27) }],
  'PIGGYBACK': [{ to: cx(17) }, { until: (s) => s.lifts[0].u < 0.02 }, { mount: 'tile', dir: 1 }, { until: (s) => s.lifts[0].u > 0.99 }, { commit: true }, { to: cx(17) }, { until: (s) => s.t > 200 && s.lifts[0].u < 0.02 }, { mount: 'tile', dir: 1 }, { until: (s) => s.lifts[0].u > 0.97 }, { mount: 'echo', dir: 0 }, { mount: 'tile', dir: 1 }, { to: cx(26) }],
  'BELTWAY': [{ to: cx(14), jumpWalls: true }, { commit: true }, { to: cx(16), jumpWalls: true }, { commit: true }, F, { to: cx(14), jumpWalls: true }, { mount: 'echo', dir: 1 }, { mount: 'tile', dir: 1 }, F, { to: cx(27), jumpWalls: true }],
  'DOUBLE TAP': [go(2),record,go(17),{hop:0},go(19), { until: (s) => s.channels[0] && s.channels[1] }, { to: cx(27) }],
  'UPSWING': [{ to: cx(17) }, { airCommit: (s) => s.p.vy < 0 && s.p.y + 28 < 15 * T - 36, dir: 0 }, F, { to: cx(17) }, { mount: 'echo' }, { mount: 'tile', dir: 1 }, { to: cx(25) }],
  'SHAFT': [{ to: cx(3) }, { commit: true }, { to: cx(17) }, { until: (s) => s.lifts[0].u < 0.02 }, { mount: 'tile', dir: 1 }, { until: (s) => s.lifts[0].u > 0.985 }, { airCommit: (s) => s.p.vy < 0 && s.p.y + 28 < 10 * T - 22, dir: 0 }, { to: cx(17) }, { until: (s) => s.t > 300 && s.lifts[0].u < 0.02 }, { mount: 'tile', dir: 1 }, { until: (s) => s.lifts[0].u > 0.97 }, { mount: 'echo' }, { mount: 'tile', dir: 1 }, { to: cx(26) }],
  'RUSH HOUR': [{ wait: 240 }, { to: cx(3) }, { commit: true }, { to: cx(21), jumpWalls: true }, { until: (s) => s.channels[0] }, { to: cx(27) }],
};

let fails = 0;
const only = process.env.ONLY;
for (let i = 0; i < LEVELS.length; i++) {
  if (only && !only.split(",").includes(LEVELS[i].name)) continue;
  try {
    if (!plans[LEVELS[i].name]) throw new Error('no plan');
    const s = run(i, plans[LEVELS[i].name]);
    const ok = s.status === 'won';
    console.log(`${ok ? 'PASS' : 'FAIL'} L${i + 1} ${LEVELS[i].name}: takes=${s.takes.length}/${LEVELS[i].tapes} finalRun=${(s.t / 60).toFixed(2)}s`);
    if (!ok) fails++;
  } catch (e) { console.log(`FAIL L${i + 1} ${LEVELS[i].name}: ${(e as Error).message}`); fails++; }
}
{
  // ONLY=<names> re-solves just those levels and merges them into the saved file
  const { writeFileSync, readFileSync, existsSync } = await import('node:fs');
  const file = new URL('./solutions.json', import.meta.url);
  const prev = only && existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  const merged: Record<string, Op[]> = {};
  for (const L of LEVELS) { const ops = solutions[L.name] ?? prev[L.name]; if (ops) merged[L.name] = ops; }
  if (!fails) writeFileSync(file, JSON.stringify(merged));
}
process.exit(fails ? 1 : 0);