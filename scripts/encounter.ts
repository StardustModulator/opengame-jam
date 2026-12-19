import assert from 'node:assert/strict';
import { LEVELS, encounters } from '../src/levels.ts';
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
