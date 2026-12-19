import assert from 'node:assert/strict';
import { LEVELS } from '../src/levels.ts';
import { Sim } from '../src/sim.ts';
const idle={left:false,right:false,jumpHeld:false,jumpPressed:false};
const fixture={...LEVELS[1],duet:[2,14,4,14,20] as [number,number,number,number,number]};
function move(s:Sim,x:number,t=1){s.p.x=x*32+5;s.p.y=452;s.p.vx=0;for(let i=0;i<t;i++)s.step(idle);}
const s=new Sim(fixture);
assert(s.sealed,'a duet must seal the exit');
move(s,2);assert(s.recordingTone);move(s,4);assert(!s.synced,'a solo run cannot sing both notes');
move(s,5);s.commitTake();assert(s.takes[0].tone);
move(s,1,24);move(s,4);assert(!s.synced,'expired note');
s.restart();move(s,4);assert(s.synced);assert(!s.sealed);move(s,1,60);assert(s.synced);
s.restart();assert(!s.synced);assert(s.sealed);s.undoTake();move(s,4,23);assert(!s.synced);
const reverse=new Sim(fixture);move(reverse,1,6);move(reverse,2);move(reverse,5);reverse.commitTake();
move(reverse,4);move(reverse,1,10);assert(reverse.synced,'live robot may arrive first');
const pairs=LEVELS.filter(l=>l.duet);assert.equal(pairs.length,11);
for(const l of pairs){const [x,y,u,v,w]=l.duet!;assert(l.tapes>=1);assert(w>=80);assert.equal(l.map[y][x],'.');assert.equal(l.map[v][u],'.');}
console.log(`${pairs.length} duet rooms: solo rejection, recording, expiration, both orders, rewind and undo passed`);
