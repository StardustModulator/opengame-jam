// Shared by check-review.ts and review-browser.mjs: inputs for a real run that dies `count` times, then clears.
// Nothing is injected. The faults come from the simulation when the robot walks into VEIL's mesh.
import { readFileSync } from 'node:fs';
import { Sim } from '../src/sim.ts';
import { LEVELS } from '../src/levels.ts';

export type Op = number[] | 'c';
export const MISSION = LEVELS.findIndex((l) => l.name === 'VEIL');
export const inputs = (op: number[]) => ({ left: !!op[0], right: !!op[1], jumpPressed: !!op[2], jumpHeld: !!op[3], pulse: !!op[4], dash: !!op[5] });
const solution: Op[] = JSON.parse(readFileSync(new URL('./solutions.json', import.meta.url), 'utf8')).VEIL;

export function faultOps(count: number): Op[] {
  const s = new Sim(LEVELS[MISSION]), ops: Op[] = [];
  const press = (op: number[]) => { ops.push(op); s.step(inputs(op)); };
  for (let k = 0; k < count; k++) {
    for (let i = 0; i < (k % 5) * 6; i++) press([0, 0, 0, 0, 0, 0]); // a different delay gives each fault its own time
    for (let i = 0; s.status === 'play' && i < 600; i++) press([0, 1, 0, 0, 0, 0]);
    if (s.status !== 'dead') throw Error('walking into the mesh no longer faults: pick another mission');
    for (let i = 0; s.status === 'dead' && i < 600; i++) press([0, 0, 0, 0, 0, 0]);
  }
  return [...ops, ...solution];
}
