import assert from 'node:assert/strict';
import {LEVELS} from '../src/levels.ts';
import {loadBlackout,loadSave,mergeSave,SAVE_KEY,SAVE_KEY_V1,SAVE_KEY_V2} from '../src/save.ts';
const names=LEVELS.map(l=>l.name);
const prior=["BOOT SEQUENCE", "HOLD", "STEP", "STACK", "BELT DRIVE", "RELAY", "FREEZE FRAME", "LASER LEDGE", "POWER LIFT", "ONE-SHOT", "DOUBLE TAP", "PIGGYBACK", "RUSH HOUR", "UPSWING", "TOWER", "SHAFT", "BELTWAY", "OPEN LOOP", "DRY RUN", "FINAL CALIBRATION"];
const best={gears:3,takes:1,time:4};
assert.notEqual(SAVE_KEY,SAVE_KEY_V1);
assert.notEqual(SAVE_KEY,SAVE_KEY_V2);
assert.equal(loadBlackout(LEVELS,'{invalid'),null);
for(let n=1;n<=prior.length;n++){
 const old={v:2,unlocked:n,best:Object.fromEntries(prior.slice(0,n-1).map(k=>[k,best]))};
 const upgraded=loadSave(names,JSON.stringify(old),null);
 for(const k of prior.slice(0,n))assert(names.indexOf(k)<upgraded.unlocked,`${k} lost on update`);
 assert.equal(Object.keys(upgraded.best).length,n-1);
}
for(let n=1;n<=names.length;n++){
 const current={v:2,chapter:'blackout',unlocked:n,best:{}};
 const restored=loadSave(names,JSON.stringify(current),null);
 assert.equal(restored.unlocked,n);assert.deepEqual(mergeSave(restored,restored),restored);
 assert.equal(restored.v,3);
 assert.deepEqual(loadBlackout(LEVELS,JSON.stringify(restored)),restored);
}
console.log('All 20 legacy and 36 current unlock positions retained');
