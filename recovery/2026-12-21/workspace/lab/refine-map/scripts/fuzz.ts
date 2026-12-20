// Random-input fuzz of the real Sim (v1.0.1 QA). Run: npm run fuzz
// Drives every level with random moves/jumps/commits/undos/restarts, sometimes starting from a prefix of the
// recorded solution so deep states (echo stacks, lifts, timers) are covered. Fails if the robot ever ends a tick
// inside a solid tile (e.g. carried into a wall by an echo), or if positions go non-finite.
import { readFileSync } from 'node:fs';
import { Sim, T, BW, BH } from '../src/sim.ts';
import { LEVELS } from '../src/levels.ts';
const sol = JSON.parse(readFileSync(new URL('./solutions.json', import.meta.url), 'utf8'));
const RUNS = +(process.env.FUZZ_RUNS ?? 30), STEPS = 3000;
let seed = +(process.env.FUZZ_SEED ?? 12345);
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const problems = new Map<string, string>();
const note = (k: string, d: string) => { if (!problems.has(k)) problems.set(k, d); };
function embedded(s: Sim) {
  const p = s.p;
  for (let ty = Math.floor((p.y + 1) / T); ty <= Math.floor((p.y + BH - 1) / T); ty++)
    for (let tx = Math.floor((p.x + 1) / T); tx <= Math.floor((p.x + BW - 1) / T); tx++) {
      const c = s.tileAt(tx, ty);
      if (c === '#' || c === '<' || c === '>' || (c==='%' && s.solidAt(tx,ty))) return `'${c}' at ${tx},${ty}`;
      // a door may close on the robot standing in it (it stays open for it), so only a solid door counts
      if ((c === 'A' || c === 'B') && s.solidAt(tx, ty)) return `door at ${tx},${ty}`;
    }
  return '';
}
let steps = 0;
for (const [li, L] of LEVELS.entries()) {
  for (let run = 0; run < RUNS; run++) {
    const s = new Sim(L, rnd());
    const ops = sol[L.name] ?? []; const pre = run % 2 ? Math.floor(rnd() * ops.length) : 0;
    for (let i = 0; i < pre; i++) { const op = ops[i]; if (op === 'c') s.commitTake(); else s.step({ left: !!op[0], right: !!op[1], jumpPressed: !!op[2], jumpHeld: !!op[3], pulse:!!op[4], dash:!!op[5] }); }
    let l = false, r = false, j = false, prev = '';
    for (let k = 0; k < STEPS; k++, steps++) {
      if (rnd() < 0.08) { l = rnd() < 0.4; r = !l && rnd() < 0.6; }
      if (rnd() < 0.1) j = !j;
      const x = rnd();
      const act = x < 0.004 ? 'commit' : x < 0.006 ? 'undo' : x < 0.007 ? 'restart' : '';
      if (act === 'commit') s.commitTake(); else if (act === 'undo') s.undoTake(); else if (act === 'restart') s.restart();
      s.step({ left: l, right: r, jumpPressed: j && rnd() < 0.3, jumpHeld: j, dash:rnd()<.025, pulse:rnd()<.04 });
      const where = `t=${s.t} p=${s.p.x.toFixed(1)},${s.p.y.toFixed(1)} echo=${s.p.groundEcho} lift=${s.p.groundLift}`;
      if (!Number.isFinite(s.p.x) || !Number.isFinite(s.p.y)) note(`L${li + 1} ${L.name}: non-finite position`, where);
      if (s.status === 'play') { const e = embedded(s); if (e) note(`L${li + 1} ${L.name}: robot inside ${e}`, `${where} (before: ${prev})`); }
      prev = where;
    }
  }
}
for (const [k, d] of problems) console.log(`BAD  ${k} — ${d}`);
console.log(problems.size ? `${problems.size} problem(s)` : `fuzz: ${steps} random ticks over ${LEVELS.length} levels, robot never inside a solid`);
process.exit(problems.size ? 1 : 0);