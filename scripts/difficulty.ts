// Automated playtest / difficulty analysis from the recorded solutions.
// Run: node --experimental-strip-types scripts/difficulty.ts [--md docs/PLAYTEST.md] [--seeds 120]
//
// For every level it replays scripts/solutions.json through the real Sim and measures:
//  - takes used vs tape budget, final-run time, total solution time (all takes)
//  - actions: key presses (left/right/jump rising edges) + commits
//  - mechanics: how many distinct element types the level combines
//  - jitter robustness: every input boundary (key down/up, jump press, commit) is shifted by a
//    random integer in [-J, J] ticks, J = 1, 2, 3, many seeds; % of runs that still dock
//  - input windows: each boundary alone is shifted until the run stops docking; the width of
//    the window (ticks) is how precise a human must be there. Jumps with a window < 8 ticks
//    (~130 ms) count as "precise jumps"; any input with a window < 8 counts as "tight".
//  - par slack: par time minus the solver's final-run time
// and combines them into a difficulty score (see SCORE below).
import { readFileSync, writeFileSync } from 'node:fs';
import { Sim } from '../src/sim.ts';
import { LEVELS, type LevelDef } from '../src/levels.ts';

type Tuple = number[];
type Op = Tuple | 'c';
const arg = (k: string, d: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const sol: Record<string, Op[]> = JSON.parse(readFileSync(arg('--sol', new URL('./solutions.json', import.meta.url).pathname), 'utf8'));
const SEEDS = +arg('--seeds', '120');
const MD = arg('--md', '');
const ONLY = process.env.ONLY?.split(',');

// ---- solution as runs of identical inputs, per take segment ----
interface Run { k: Tuple; n: number; }
interface Seg { runs: Run[]; commit: boolean; }
function segments(ops: Op[]): Seg[] {
  const segs: Seg[] = [{ runs: [], commit: false }];
  for (const o of ops) {
    const seg = segs[segs.length - 1];
    if (o === 'c') { seg.commit = true; segs.push({ runs: [], commit: false }); continue; }
    const last = seg.runs[seg.runs.length - 1];
    if (last && last.k.join() === o.join()) last.n++; else seg.runs.push({ k: [...o] as Tuple, n: 1 });
  }
  return segs;
}
const isPulse = (r: Run) => (r.k[2] === 1 || r.k[4] === 1 || r.k[5] === 1) && r.n === 1;

/** Rebuild an op stream from segments, with per-boundary shifts. shifts[s][b] moves the END of run b in segment s. */
function build(segs: Seg[], shift: (s: number, b: number) => number): Op[] | null {
  const out: Op[] = [];
  for (let s = 0; s < segs.length; s++) {
    const runs = segs[s].runs; const ends: number[] = [];
    let acc = 0;
    for (let b = 0; b < runs.length; b++) {
      acc += runs[b].n;
      const last = b === runs.length - 1;
      // the final run of the final segment is the walk into the dock: its end is not an input
      let e = acc + (last && !segs[s].commit ? 0 : shift(s, b));
      const prev = b ? ends[b - 1] : 0;
      if (isPulse(runs[b])) e = prev + 1;           // a jump press stays a single-tick press
      if (e < prev + 1) e = prev + 1;
      ends.push(e);
    }
    let t = 0;
    for (let b = 0; b < runs.length; b++) {
      const k = runs[b].k;
      while (t < ends[b]) { out.push(t === (b ? ends[b - 1] : 0) ? k : [k[0], k[1], 0, k[3]]); t++; }
    }
    if (segs[s].commit) out.push('c');
  }
  return out;
}

/** Replay ops; after they run out keep walking with the last horizontal input for 4 s. */
function docks(L: LevelDef, ops: Op[]): { won: boolean; sim: Sim } {
  const s = new Sim(L);
  let last: Tuple = [0, 1, 0, 0];
  for (const o of ops) {
    if (o === 'c') { s.commitTake(); continue; }
    s.step({ left: !!o[0], right: !!o[1], jumpPressed: !!o[2], jumpHeld: !!o[3], pulse:!!o[4], dash:!!o[5] }); last = o;
    if (s.status === 'won') return { won: true, sim: s };
    if (s.status === 'dead') return { won: false, sim: s };
  }
  for (let k = 0; k < 240 && s.status === 'play'; k++) s.step({ left: !!last[0], right: !!last[1], jumpPressed: false, jumpHeld: false });
  return { won: s.status === 'won', sim: s };
}

// deterministic PRNG
function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function mechanics(L: LevelDef) {
  const m = L.map.join('');
  const has = (re: RegExp) => re.test(m);
  const list: string[] = ['iris'];
  for(const c of '1!%~@|+') if(m.includes(c))list.push(c);
  if (has(/[ab]/)) list.push('plate');
  if (has(/[cd]/)) list.push('timer');
  if (has(/[AB]/)) list.push('door');
  if (has(/[XY]/)) list.push('laser');
  if (has(/\^/)) list.push('spikes');
  if (has(/[<>]/)) list.push('belt');
  if (has(/=/)) list.push('oneway');
  if (L.lifts?.length) list.push(L.lifts.some((l) => l.ch !== undefined) ? 'powered lift' : 'lift');
  return list;
}

interface Row {
  i: number; name: string; tapes: number; takes: number; final: number; total: number; actions: number;
  mech: number; jit: number[]; jitFinal: number; tight: number; preciseJumps: number; jumps: number; minWin: number;
  par: number; slack: number; score: number; ok: boolean;
}

function analyse(i: number): Row {
  const L = LEVELS[i]; const ops = sol[L.name] ?? [];
  const base = docks(L, ops);
  const segs = segments(ops);
  // actions: rising edges of left/right/jump + commits
  let actions = 0, prev: Tuple = [0, 0, 0, 0];
  for (const o of ops) { if (o === 'c') { actions++; prev = [0, 0, 0, 0]; continue; } for (const k of [0, 1, 2, 4, 5]) if (o[k] && !prev[k]) actions++; prev = o; }
  const total = ops.filter((o) => o !== 'c').length / 60;
  // jitter robustness
  const jit = [1, 2, 3].map((J) => {
    let ok = 0;
    for (let seed = 0; seed < SEEDS; seed++) {
      const r = rng(seed * 7919 + J * 104729 + i);
      const o = build(segs, () => Math.round(r() * 2 * J) - J);
      if (o && docks(L, o).won) ok++;
    }
    return ok / SEEDS;
  });
  // final run only (takes recorded exactly, then a human executes the last run with ±2 ticks of noise)
  let okF = 0;
  for (let seed = 0; seed < SEEDS; seed++) {
    const r = rng(seed * 31337 + i);
    const o = build(segs, (ss) => (ss === segs.length - 1 ? Math.round(r() * 4) - 2 : 0));
    if (o && docks(L, o).won) okF++;
  }
  const jitFinal = okF / SEEDS;
  // per-boundary windows
  let tight = 0, preciseJumps = 0, jumps = 0, minWin = 99;
  segs.forEach((sg, s) => sg.runs.forEach((run, b) => {
    const last = b === sg.runs.length - 1;
    if (last && !sg.commit) return;
    const pulse = isPulse(run);
    // a pulse is moved by shifting the end of the run before it (the pulse follows)
    const tb = pulse ? b - 1 : b;
    if (tb < 0) return;
    if (run.k[2]) jumps++;
    if (!pulse && b + 1 < sg.runs.length && isPulse(sg.runs[b + 1])) return; // counted with its pulse
    let lo = 0, hi = 0;
    const tryShift = (d: number) => { const o = build(segs, (ss, bb) => (ss === s && bb === tb ? d : 0)); return !!o && docks(L, o).won; };
    while (hi < 30 && tryShift(hi + 1)) hi++;
    while (lo > -30 && tryShift(lo - 1)) lo--;
    const win = hi - lo + 1;
    if (win < 8) { tight++; if (run.k[2]) preciseJumps++; }
    if (process.env.DEBUG && win < 8) console.log(`  ${L.name} seg${s} run${b} ${run.k.join('')}x${run.n} window ${lo}..${hi}`);
    minWin = Math.min(minWin, win);
  }));
  const final = base.sim.t / 60;
  const mech = mechanics(L).length;
  const precision = 1 - (jit[0] + jit[1] + jit[2]) / 3;
  // SCORE: concept load (takes, mechanics), execution (precision, tight inputs, actions), length
  const score = 1.2 * base.sim.takes.length + 0.6 * mech + 0.05 * actions + 0.08 * total + 6 * precision + 0.6 * tight;
  if (process.env.DEBUG) console.log(`  ${L.name} parts takes ${(1.2 * base.sim.takes.length).toFixed(1)} mech ${(0.6 * mech).toFixed(1)} act ${(0.05 * actions).toFixed(1)} len ${(0.08 * total).toFixed(1)} prec ${(6 * precision).toFixed(1)} tight ${(0.6 * tight).toFixed(1)}`);
  return {
    i, name: L.name, tapes: L.tapes, takes: base.sim.takes.length, final, total, actions, mech, jit, jitFinal, tight, preciseJumps, jumps,
    minWin, par: L.parTime, slack: L.parTime - final, score, ok: base.won,
  };
}

const rows: Row[] = [];
for (let i = 0; i < LEVELS.length; i++) if (!ONLY || ONLY.includes(LEVELS[i].name)) rows.push(analyse(i));

// spikes: score > 1.35x the rolling average of the previous 3 levels
const spikes: string[] = [];
rows.forEach((r, k) => {
  if (k < 3 || ONLY) return;
  const avg = (rows[k - 1].score + rows[k - 2].score + rows[k - 3].score) / 3;
  (r as Row & { ratio?: number }).ratio = r.score / avg;
  // ratio rule from the brief, plus a 1.5-point floor so the tiny early scores do not flag the normal ramp
  if (r.score > 1.35 * avg && r.score - avg > 1.5) spikes.push(`L${r.i + 1} ${r.name} (${(r.score / avg).toFixed(2)}x)`);
});
const pctS = (v: number) => `${Math.round(v * 100)}%`;
const head = '| # | Level | Takes/Tapes | Final s | Par s (slack) | Total s | Actions | Mech | Jitter ±1/±2/±3 dock | Final-run ±2 | Tight inputs | Precise jumps | Min window | Score | vs prev3 |';
const sep = '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|';
const lines = rows.map((r) => {
  const ratio = (r as Row & { ratio?: number }).ratio;
  return `| ${r.i + 1} | ${r.name}${r.ok ? '' : ' (NOT DOCKED)'} | ${r.takes}/${r.tapes} | ${r.final.toFixed(2)} | ${r.par} (${r.slack >= 0 ? '+' : ''}${r.slack.toFixed(2)}) | ${r.total.toFixed(1)} | ${r.actions} | ${r.mech} | ${r.jit.map(pctS).join(' / ')} | ${pctS(r.jitFinal)} | ${r.tight} | ${r.preciseJumps}/${r.jumps} | ${r.minWin >= 61 ? '≥61' : r.minWin} | **${r.score.toFixed(1)}** | ${ratio ? ratio.toFixed(2) + 'x' : '–'} |`;
});
const table = [head, sep, ...lines].join('\n');
const hardest = rows.reduce((a, b) => (b.score > a.score ? b : a), rows[0]);
const summary = [
  `spikes (>1.35x prev-3 average and >1.5 pts above it): ${spikes.length ? spikes.join(', ') : 'none'}`,
  `hardest: L${hardest.i + 1} ${hardest.name} (${hardest.score.toFixed(1)})`,
  `not docked: ${rows.filter((r) => !r.ok).map((r) => r.name).join(', ') || 'none'}`,
];
if (MD) {
  writeFileSync(MD, table + '\n\n' + summary.map((s) => `- ${s}`).join('\n') + '\n');
  console.log(`wrote ${MD}`);
}
console.log(rows.map((r) => `L${String(r.i + 1).padStart(2)} ${r.name.padEnd(18)} score ${r.score.toFixed(1).padStart(5)}  jit ${r.jit.map(pctS).join('/')} fin ${pctS(r.jitFinal)}  tight ${r.tight}  minWin ${r.minWin}  slack ${r.slack.toFixed(2)}`).join('\n'));
console.log(summary.join('\n'));
process.exit(rows.every((r) => r.ok) ? 0 : 1);