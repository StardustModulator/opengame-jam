// Replays scripts/solutions.json through a fresh Sim; every level must end docked.
import { readFileSync } from 'node:fs';
import { Sim } from '../src/sim.ts';
import { LEVELS } from '../src/levels.ts';
const sol = JSON.parse(readFileSync(new URL('./solutions.json', import.meta.url), 'utf8'));
let bad = 0;
LEVELS.forEach((L, i) => {
  const s = new Sim(L); const ops = sol[L.name] ?? [];
  for (const op of ops) { if (op === 'c') s.commitTake(); else s.step({ left: !!op[0], right: !!op[1], jumpPressed: !!op[2], jumpHeld: !!op[3] }); }
  const ok = s.status === 'won';
  if (!ok) bad++;
  console.log(`${ok ? 'OK  ' : 'BAD '} L${i + 1} ${L.name}: ${ops.length} ops, takes ${s.takes.length}, final ${(s.t / 60).toFixed(2)}s`);
});
process.exit(bad ? 1 : 0);
