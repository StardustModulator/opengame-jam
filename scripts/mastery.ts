// Independent all-room acceptance check for optional memory paths.
import {LEVELS} from '../src/levels.ts';
import {Sim} from '../src/sim.ts';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
const sol=JSON.parse(readFileSync(new URL('./solutions.json',import.meta.url),'utf8'));
assert.equal(LEVELS.length,36);
for(const L of LEVELS) {
  assert(L.memory,`${L.name}: missing memory challenge`);
  const [x,y]=L.memory;
  assert.equal(L.map[y]?.[x],'.',`${L.name}: memory on device ${x},${y}`);
  assert.notEqual(new Sim(L).hasMemory,true);
}
const idle={left:false,right:false,jumpHeld:false,jumpPressed:false};
const ledge = new Sim(LEVELS[0]);
ledge.takes.push({xs:Float32Array.from([69,645]),ys:Float32Array.from([452,200]),len:2});
Object.assign(ledge.p,{x:69,y:424,groundEcho:0,onGround:true});
ledge.step(idle);
assert(ledge.p.x < 120, 'rider must detach at a fold');
const vault = new Sim({...LEVELS[1],memory:[3,14]});
for(let i=0;i<20;i++) vault.step({...idle,right:true});
assert(vault.hasMemory);vault.restart();assert(!vault.hasMemory);
for(let i=0;i<20;i++) vault.step({...idle,right:true});
assert(vault.commitTake());assert(vault.hasMemory);vault.restart();assert(vault.hasMemory);
assert(vault.undoTake());assert(!vault.hasMemory);

function trace(L: (typeof LEVELS)[number],at=-1,hold=20,record=false) {
  const s=new Sim(L),options=[], near=[]; let i=0;
  for(const a of sol[L.name]) {
    if(a==='c'){s.commitTake();continue;}
    const [x,y]=L.memory!,dx=(x+.5)*32-s.p.x-11,dy=(y+.5)*32-s.p.y-14;
    if(record && s.p.onGround && !a[2] && Math.abs(dx)<140 && Math.abs(dy)<112) options.push([i,Math.abs(Math.abs(dx)-68)]);
    if(record) near.push([Math.round(Math.hypot(dx,dy)),Math.floor((s.p.x+11)/32),Math.floor((s.p.y+14)/32)]);
    s.step({left:!!a[0],right:!!a[1],jumpPressed:!!a[2]||at===i,jumpHeld:!!a[3]||(at>=0&&i>=at&&i<at+hold),pulse:!!a[4],dash:!!a[5]});
    i++;
  }
  return {ok:s.status==='won'&&s.hasMemory&&s.t<=L.parTime*60&&s.takes.length<=L.parTakes,candidates:options.sort((a,b)=>a[1]-b[1]).map(a=>a[0]),nearest:near.sort((a,b)=>a[0]-b[0])[0]};
}

const results=[];
for(const [i,L] of LEVELS.entries()){
  const r=trace(L,-1,20,true);
  const jump=r.ok?-1:r.candidates.find(n=>trace(L,n).ok);
  assert.notEqual(jump,undefined, `${L.name}: no memory path; nearest ${r.nearest}`);
  results.push({mission:i+1,name:L.name,memory:L.memory,par:L.parTime,extraJump:jump});
}
const detours=results.filter(r=>r.extraJump!==-1).length;
assert(detours>=30,'most memories should reward leaving the normal solution');
if(process.env.AUDIT) writeFileSync(process.env.AUDIT,JSON.stringify(results,null,2));
console.log(`${results.length} 3-gear memory routes, ${detours} require a detour from the reference inputs. Tape retention, undo and fold detachment passed.`);