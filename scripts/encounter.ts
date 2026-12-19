import assert from 'node:assert/strict';
import { LEVELS, encounters } from '../src/levels.ts';
import { loadBlackout, mergeSave } from '../src/save.ts';
const seen=new Set<number>();
let seed=11;
for(let n=0;n<500;n++){
  const plan=encounters(()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296));
  assert.equal(plan.size,4);
  for(const [i,r] of plan){
    assert(LEVELS[i].parTakes>=2);assert(r>=0&&r<1/3);assert(!plan.has(i+1));seen.add(i);
  }
}
assert.equal(seen.size,LEVELS.filter(l=>l.parTakes>=2).length);
console.log(`500 campaign draws, 4 non-adjacent encounters each, all ${seen.size} eligible missions covered`);

const plan = { STACK: 0, RELAY: 0.1, TOWER: 0.25, BLACKOUT: 0.32 };
const restore = (encounters: unknown) => loadBlackout(LEVELS, JSON.stringify({
  v: 3, unlocked: 5, best: { INDUCTION: { gears: 2, time: 7, takes: 0 } }, encounters,
}))!;
const saved = restore(plan);
assert.deepEqual(saved.encounters, plan);
const other = restore({ STACK: 0.1, RELAY: 0.2, SHAFT: 0.3, 'DEAD DROP': 0.1 });
assert.deepEqual(mergeSave(saved, other).encounters, other.encounters, 'keep one complete stored draw across tabs');
for (const bad of [
  null, [], 'invalid', { STACK: 0 }, { ...plan, SHAFT: 0.2 },
  { ...plan, STACK: -1 }, { ...plan, STACK: 1/3 }, { ...plan, STACK: '0' }, { ...plan, STACK: null },
  ...['UNKNOWN', 'HOLD', 'HIGH TREASON'].map(name => ({ STACK: 0, RELAY: 0.1, TOWER: 0.25, [name]: 0.1 })),
]) {
  const recovered = restore(bad);
  assert.equal(recovered.encounters, undefined, `accepted invalid plan ${JSON.stringify(bad)}`);
  assert.equal(recovered.best.INDUCTION.gears, 2);
  assert.equal(recovered.unlocked, 5);
  assert.deepEqual(mergeSave(saved, recovered).encounters, plan);
  assert.deepEqual(mergeSave(recovered, saved).encounters, plan);
}
console.log('Encounter assignments round-trip, invalid plans discarded without losing progress');
