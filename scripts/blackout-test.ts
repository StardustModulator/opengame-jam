import assert from 'node:assert/strict';
import { Sim } from '../src/sim.ts';
import { LEVELS } from '../src/levels.ts';
const fixture = {name:'test',hint:'',parTakes:2,tapes:3,parTime:12,map:['############','#..........#','#..........#','#S.......E.#','############']};
const idle = {left:false,right:false,jumpHeld:false,jumpPressed:false};
const tick = (s:Sim,n:number,keys={}) => { for(let i=0;i<n;i++) s.step({...idle,...keys}); };
const atExit = (s:Sim) => { s.p.x=s.exit.x + 9;s.p.vx=0; };
const signal = (s:Sim) => tick(s,1,{pulse:true});
const s = new Sim(fixture); atExit(s);tick(s,1);
assert.equal(s.status,'play','touching the vault cannot win');
assert.equal(s.link,0);signal(s);assert.equal(s.link,0,'early pulse rejected');
for(let i=0;i<260 && s.status==='play';i++) s.inBand ? signal(s) : tick(s,1);
assert.equal(s.status,'won','aligned pulses extract');
s.restart();assert.equal(s.link,0); assert.equal(s.lockTick,0);
console.log('Vault: walk-in, miss, align, release and restart passed');const breach = (roll:number) => {
 const r=new Sim(fixture, roll);
 for (let i=0;i<2;i++) {tick(r,25,{right:true});assert.equal(r.rogue,null);assert(r.commitTake());}
 return r;
};
assert.equal(breach(.9).rogue,null);
const hunt=breach(.2);assert.equal(hunt.rogue?.index,1);assert.equal(breach(.01).rogue?.index,0);
atExit(hunt);tick(hunt,55);assert.equal(hunt.lockTick,0,'rogue seals uplink');
for(let i=0;i<450 && hunt.rogue;i++) hunt.canParry ? signal(hunt) : tick(hunt,1);
assert.equal(hunt.rogue,null);assert(hunt.purged);assert.equal(hunt.takes.length,2);
hunt.restart();assert.equal(hunt.rogue,null);assert(!hunt.sealed);
const threat=breach(.01);tick(threat,120);assert.equal(threat.status,'dead');
threat.restart();assert(threat.rogue);threat.undoTake();assert(!threat.rogue);
console.log('Threat: rare roll / both targets / seal / counter / death / undo passed');const lane=(row:string) => new Sim({...fixture,map:['############','#..........#','#..........#',row,'############']});
const seq=lane('#S..2..1.E.#');assert.equal(seq.sealed,true,'ordered cores lock exit');
const move = (r:Sim,col:number) => {r.p.x=col*32+5;r.p.vx=0;tick(r,1)};
move(seq,4);assert.equal(seq.keys,0);move(seq,7);assert.equal(seq.keys,1);move(seq,4);assert.equal(seq.sealed,false);
seq.restart();assert.equal(seq.keys,0);
const jump=lane('#S.!.....E.#');move(jump,3);assert(jump.p.vy < -10);
const warp=lane('#S.@...@.E.#');move(warp,3);assert.equal(warp.p.x,7*32+5);tick(warp,4);assert.equal(warp.p.x,7*32+5);
console.log('Relay: ordered keys, rewind, coil, portal pair passed');const shunt=lane('#S..~....E.#');move(shunt,4);assert.equal(shunt.status,'dead','phase mesh is lethal on foot');
shunt.restart();move(shunt,3);tick(shunt,1,{right:true,dash:true});tick(shunt,11,{right:true});assert.equal(shunt.status,'play');assert(shunt.p.x>5*32);
const wave=lane('#S..|....E.#');move(wave,4);assert.equal(wave.status,'dead');wave.restart();tick(wave,89);move(wave,4);assert.equal(wave.status,'play');
const glass=new Sim({...fixture,map:['############','#..........#','#..........#','#S.......E.#','####%%%#####','#..........#','############']});move(glass,5);tick(glass,32);assert(!glass.solidAt(5,4));assert(glass.p.y>100);glass.restart();assert(glass.solidAt(5,4));
console.log('Traversal: phase dash, timed barrier and collapsing glass passed');assert.equal(LEVELS.length,36);assert.equal(new Set(LEVELS.map(l=>l.name)).size,36);
for(const def of LEVELS) {
 assert(def.map.every(row=>row.length===30),def.name);assert.equal(def.map.length,17,def.name);
 for(const tag of ['S','E']) assert.equal(def.map.join('').split(tag).length,2,def.name);
}
console.log('36 unique missions and valid bounds');// Parrying against the world boundary must not lead to an instant second hit.
const edge=breach(.02);tick(edge,74);edge.rogue!.x=edge.p.x-1;edge.rogue!.y=edge.p.y;
signal(edge);assert.equal(edge.rogue?.hp,1);tick(edge,36);assert.equal(edge.status,'play');
assert(edge.canParry);signal(edge);assert.equal(edge.purged,true);
console.log('Point blank second counter remains playable');// Exercise every multi-take solution against both possible traitors. Do not write sim state.
import { readFileSync } from 'node:fs';
const plans = JSON.parse(readFileSync(new URL('./solutions.json',import.meta.url),'utf8'));
let runs=0;
for(const L of LEVELS){
 const ops=plans[L.name];
 if (ops.filter((a:unknown)=>a==='c').length<2)continue;
 for(const salt of [0.01,0.28]) {
  const game = new Sim(L,salt);
  for(const a of ops) {
    if (a==='c') {
      assert(game.commitTake());
      if (game.takes.length===2) {
        assert(game.rogue);
        for(let f=0;f<420&&game.rogue;f++) {
          if (game.canParry) signal(game); else tick(game,1);
          assert.notEqual(game.status,'dead',L.name);
        }
        assert(game.purged,`${L.name} cannot be purged from spawn`);
        game.restart(); // the normal ENTER key, retains clean tapes
      }
    } else game.step({left:!!a[0],right:!!a[1],jumpHeld:!!a[3],jumpPressed:!!a[2],pulse:!!a[4],dash:!!a[5]});
  }
  assert.equal(game.status,'won',L.name);runs++;
 }
}
assert(runs>0);console.log(`${runs} live-sim rogue variants subdued and extracted`);
