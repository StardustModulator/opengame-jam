// Post-run review. Reads a finished Sim, never writes to it, and turns the run into an OpenUI Lang program.
// Deterministic: no model, network, clock or randomness. Type-only imports keep it loadable by plain node.
import type { LevelDef } from './levels';
import type { Sim } from './sim';

export type Cause = 'spike' | 'laser' | 'fall' | 'rogue';
export interface Fault { cause: Cause; x: number; y: number; t: number }
/** Everything that happened on a mission between opening it and the clear. */
export interface RunLog { faults: Fault[]; irisMisses: number; counterMisses: number }
/** An earlier clear of the same mission in this session. */
export interface Clear { time: number; takes: number; faults: number }
export interface Run extends Clear, Omit<RunLog, 'faults'> {
  def: LevelDef; mission: number; total: number; practice: boolean; before: Clear | null;
  gears: number; causes: Fault[]; exit: { x: number; y: number; w: number; h: number };
  xs: number[]; ys: number[]; // final run, one point per tick, capped by the sim at 90 s
}
export interface Stop { at: number; ticks: number; x: number; y: number }
export interface Step { title: string; evidence: string; action: string; goal: string; weight: number; mark?: [number, number] }

const BW = 22, BH = 28, JUMP = 24; // body size, and px per tick that only a fold can cover
const secs = (v: number) => `${v.toFixed(2)}s`;
const many = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;

export const newLog = (): RunLog => ({ faults: [], irisMisses: 0, counterMisses: 0 });

/** Call once per tick, after the sim has stepped. */
export function noteEvents(log: RunLog, s: Sim) {
  for (const e of s.events) {
    if (e.k === 'die') log.faults.push({ cause: e.cause, x: e.x, y: e.y, t: s.t });
    else if (e.k === 'signal' && e.kind === 'miss') { if (s.rogue) log.counterMisses++; else log.irisMisses++; }
  }
}

export function captureRun(s: Sim, log: RunLog, meta: { mission: number; total: number; practice: boolean; gears: number; before: Clear | null }): Run {
  return {
    ...meta, def: s.def, time: s.t / 60, takes: s.takes.length, faults: log.faults.length,
    causes: log.faults.map((f) => ({ ...f })), irisMisses: log.irisMisses, counterMisses: log.counterMisses,
    exit: { ...s.exit }, xs: [...s.recX], ys: [...s.recY],
  };
}

/** Splits the final run into moving, standing still and lining up the iris. The four parts add up to the run time. */
export function pace(r: Run) {
  const n = r.xs.length - 1, e = r.exit;
  const atExit = (i: number) => r.xs[i] < e.x + e.w && r.xs[i] + BW > e.x && r.ys[i] < e.y + e.h && r.ys[i] + BH > e.y;
  let from = n;
  while (from > 0 && atExit(from - 1)) from--;
  const stops: Stop[] = [];
  let start = 0;
  for (let i = 1; i <= from + 1; i++) {
    if (i <= from && Math.hypot(r.xs[i] - r.xs[i - 1], r.ys[i] - r.ys[i - 1]) < 0.05) continue;
    const ticks = Math.min(i - 1, from) - start;
    if (ticks >= 20) stops.push({ at: start / 60, ticks, x: r.xs[start] + BW / 2, y: r.ys[start] + BH / 2 });
    start = i;
  }
  const still = stops.reduce((a, b) => a + b.ticks, 0) / 60, iris = (n - from) / 60;
  return { still, iris, moving: n / 60 - still - iris, unrecorded: Math.max(0, r.time - n / 60), stops };
}

const FAULTS: Record<Cause, { many: string; one: string; action: string }> = {
  spike: { one: 'spikes', many: 'spikes', action: 'Hold jump for full height and keep steering until you land.' },
  laser: { one: 'a beam or mesh', many: 'beams or mesh', action: 'Hold H before you move and trace which pad cuts the beam. Cross shutters on green. Dash through violet mesh.' },
  fall: { one: 'a fall', many: 'falls', action: 'Jump before the edge, and do not stop on glass.' },
  rogue: { one: 'a rogue echo', many: 'rogue echoes', action: 'Keep away while it is red. Tap E when the ring turns cyan.' },
};

/** Up to three next steps, most useful first. Each one quotes what it was based on. */
export function plan(r: Run): Step[] {
  const out: Step[] = [], p = pace(r), { parTime, parTakes } = r.def;
  const longest = p.stops.reduce<Stop | null>((a, b) => (!a || b.ticks > a.ticks ? b : a), null);
  const stopText = longest ? `The longest stop was ${secs(longest.ticks / 60)}, starting ${secs(longest.at)} into the run.` : '';

  if (r.causes.length) {
    // the 96 px neighbourhood that caught the player most often; the latest fault wins a tie
    let spot = r.causes[0], hits = 0;
    for (const f of r.causes) {
      const near = r.causes.filter((g) => g.cause === f.cause && Math.hypot(g.x - f.x, g.y - f.y) < 96).length;
      if (near >= hits) { hits = near; spot = f; }
    }
    const f = FAULTS[spot.cause];
    out.push({
      title: 'Clear the trouble spot', weight: hits >= 3 ? 4 : 1.5, mark: [spot.x, spot.y],
      evidence: r.causes.length === 1 ? `Your one fault was ${f.one}, ${secs(spot.t / 60)} into that attempt.`
        : `${hits} of ${r.causes.length} faults ${hits === 1 ? `was ${f.one}` : `were ${f.many}`} at this spot. The last came ${secs(spot.t / 60)} into its attempt.`,
      action: f.action, goal: 'Pass this spot without a fault.',
    });
  }
  if (r.takes > parTakes) out.push({
    title: 'Save a tape', weight: 3,
    evidence: `You used ${many(r.takes, 'tape')}. The economy gear allows ${parTakes}.`,
    action: 'Give every tape one job before you press R: hold a pad, make a step or play a note. Press Z to take back a tape with no job.',
    goal: `Finish with ${many(parTakes, 'tape')}${parTakes ? ' or fewer' : ''}.`,
  });
  if (r.time > parTime) {
    const over = `You finished ${secs(r.time - parTime)} over the speed gear.`, goal = `Finish in ${secs(parTime)} or less.`;
    if (longest && longest.ticks / 60 >= p.iris - 1.5) out.push({
      title: 'Shorten the longest stop', weight: 2, mark: [longest.x, longest.y], evidence: `${over} ${stopText}`,
      action: 'If you were waiting for an echo, record that echo with a shorter delay. If not, keep moving through here.', goal,
    });
    else if (p.iris > 2.5) out.push({
      title: 'Open the iris faster', weight: 2, evidence: `${over} The iris took ${secs(p.iris)}.`,
      action: 'Stop on the iris and watch the white needle. Tap E as it enters the green band.', goal,
    });
    else out.push({
      title: 'Find a shorter line', weight: 2, evidence: `${over} You were moving for ${secs(p.moving)}.`,
      action: 'Hold the direction key through landings, and look for a detour on the route map.', goal,
    });
  }
  if (r.irisMisses) out.push({
    title: 'Time the iris', weight: 1.2,
    evidence: `${many(r.irisMisses, 'pulse')} missed the green band on this mission.`,
    action: 'Watch the white needle, not the robot. One miss resets every link.', goal: 'Open the iris without a miss.',
  });
  if (r.counterMisses) out.push({
    title: 'Wait for cyan', weight: 1.1,
    evidence: `${many(r.counterMisses, 'counter')} missed the rogue echo.`,
    action: 'Let it come inside the ring, then tap E when it turns cyan.', goal: 'Land both counters first time.',
  });
  if (!out.length) out.push({
    title: 'Beat your own time', weight: 0, mark: longest ? [longest.x, longest.y] : undefined,
    evidence: `All three gears and no faults. ${stopText || `You never stood still before the iris, which took ${secs(p.iris)}.`}`,
    action: longest ? 'See if a shorter delay on the echo lets you leave this spot sooner.' : 'Look for a detour on the route map, then line up the iris sooner.',
    goal: `Finish under ${secs(r.time)}.`,
  });
  return out.sort((a, b) => b.weight - a.weight).slice(0, 3);
}

/** The map and its inspector show this many faults, counted back from the clear. Results always counts them all. */
export const FAULT_LIMIT = 40;
const CAUSES: Record<Cause, string> = { spike: 'Spikes', laser: 'Beam or mesh', fall: 'Fall', rogue: 'Rogue echo' };
/** One fault as recorded. `n` is its place in the whole mission, so clipping never renumbers it. */
export interface FaultNote { n: number; cause: string; when: string; where: string; x: number; y: number }
export function faultTrail(r: Run): { total: number; shown: FaultNote[] } {
  const total = r.causes.length, from = Math.max(0, total - FAULT_LIMIT), rows = r.def.map.length, cols = r.def.map[0].length;
  const tile = (v: number, max: number) => Math.max(1, Math.min(max, Math.floor(v / 32) + 1));
  return { total, shown: r.causes.slice(from).map((f, i) => {
    const column = tile(f.x, cols);
    return {
      n: from + i + 1, cause: CAUSES[f.cause], when: `${secs(f.t / 60)} into its attempt`,
      // a fall is logged at the bottom edge of the room, which is not a row
      where: f.cause === 'fall' ? `Below the room, column ${column}` : `Column ${column}, row ${tile(f.y, rows)}`,
      x: Math.round(f.x), y: Math.round(f.y),
    };
  }) };
}

/** Flat [x, y, x, y, ...] polylines through the body centre, broken where the robot folded through space. */
export function route(r: Run): number[][] {
  const n = r.xs.length, every = Math.max(3, Math.ceil(n / 300)), out: number[][] = [];
  const at = (i: number) => [Math.round(r.xs[i] + BW / 2), Math.round(r.ys[i] + BH / 2)];
  let line: number[] = [];
  for (let i = 0; i < n; i++) {
    const cut = i > 0 && Math.hypot(r.xs[i] - r.xs[i - 1], r.ys[i] - r.ys[i - 1]) > JUMP;
    if (cut) { line.push(...at(i - 1)); out.push(line); line = []; }
    if (cut || i % every === 0 || i === n - 1) line.push(...at(i));
  }
  out.push(line);
  return out.filter((l) => l.length >= 4);
}

const verdict = (r: Run) => {
  const gears = `${r.gears} of 3 gears.`;
  if (!r.before) return `Cleared in ${secs(r.time)}. ${gears}`;
  const d = r.time - r.before.time;
  return `Cleared in ${secs(r.time)}, ${Math.abs(d) < 0.005 ? 'level with' : `${secs(Math.abs(d))} ${d < 0 ? 'faster' : 'slower'} than`} your last clear. ${gears}`;
};
const heading = (r: Run) => `Mission ${r.mission} of ${r.total}${r.practice ? ', rehearsal' : ''}`;

/** OpenUI Lang, root first. Every value is JSON-encoded, which is a subset of the language's literals. */
export function reviewProgram(r: Run): string {
  const lines: string[] = [];
  const call = (id: string, type: string, ...args: unknown[]) => { lines.push(`${id} = ${type}(${args.map((a) => JSON.stringify(a)).join(', ')})`); };
  const p = pace(r), steps = plan(r), b = r.before, last = r.mission === r.total;
  const marks: number[][] = [], ids = steps.map((_, i) => `step${i + 1}`);
  steps.forEach((s, i) => { if (s.mark) marks.push([i + 1, Math.round(s.mark[0]), Math.round(s.mark[1])]); });

  lines.push(`root = Review(${[r.def.name, heading(r), verdict(r)].map((s) => JSON.stringify(s)).join(', ')}, [map, steps, scores, pace, choices])`);
  const { total, shown } = faultTrail(r);
  lines.push(`map = RouteMap(${JSON.stringify(r.def.map)}, ${JSON.stringify(route(r))}, [${shown.map((f) => `fault${f.n}`).join(', ')}], ${JSON.stringify(marks)}, ${total})`);
  for (const f of shown) call(`fault${f.n}`, 'Fault', f.n, f.cause, f.when, f.where, f.x, f.y);
  lines.push(`steps = NextSteps([${ids.join(', ')}])`);
  steps.forEach((s, i) => call(ids[i], 'NextStep', i + 1, s.title, s.evidence, s.action, s.goal, !!s.mark));
  lines.push('scores = Scores([time, tapes, faults])');
  call('time', 'Score', 'Time', secs(r.time), b ? secs(b.time) : 'None yet', secs(r.def.parTime), r.time <= r.def.parTime);
  call('tapes', 'Score', 'Tapes', String(r.takes), b ? String(b.takes) : 'None yet', String(r.def.parTakes), r.takes <= r.def.parTakes);
  call('faults', 'Score', 'Faults', String(r.faults), b ? String(b.faults) : 'None yet', '0', !r.faults);
  call('pace', 'Pace', ...[p.moving, p.still, p.iris, p.unrecorded].map((v) => +Math.max(0, v).toFixed(2)));
  lines.push('choices = Choices([retry, next, back])');
  call('retry', 'Choice', 'Try again', 'retry', true);
  call('next', 'Choice', last ? 'Finish' : 'Next mission', 'next', false);
  call('back', 'Choice', 'Close review', 'close', false);
  return lines.join('\n');
}

/** The same advice as plain sentences, for when the program cannot be rendered. */
export const reviewText = (r: Run): string[] => {
  const { total, shown } = faultTrail(r), last = shown.at(-1);
  return [
    `${r.def.name}. ${heading(r)}. ${verdict(r)}`,
    ...plan(r).map((s, i) => `${i + 1}. ${s.title}. ${s.evidence} ${s.action} ${s.goal}`),
    last ? `Latest of ${many(total, 'fault')}: ${last.cause}, ${last.when}. ${last.where}.` : 'No faults on this mission.',
  ];
};
