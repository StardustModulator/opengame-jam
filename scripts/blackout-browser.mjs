import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { serve } from './serve.mjs';
const sol=JSON.parse(readFileSync(new URL('./solutions.json',import.meta.url)));
const port=+(process.env.BLACKOUT_PORT||4587), server=serve(port);
const browser=await chromium.launch({channel:'chrome', args:['--disable-gpu']});
const page=await browser.newPage({viewport:{width:1366,height:768}});
const errors=[];
page.on('pageerror',e=>errors.push(String(e)));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
const key = k=>page.keyboard.press(k);
const frame = n=>page.evaluate(n=>window.fast(n),n);
const shot = async name=>{ if(process.env.SHOTS) await page.screenshot({path:`${process.env.SHOTS}/${name}.png`}); };
try {
  await page.addInitScript(()=>{
    let queue=[], now=0;
    window.requestAnimationFrame=fn=>queue.push(fn);
    window.fast=(n=1,step=1000/60)=>{ if(!now)now=performance.now();while(n--){ now+=step; const list=queue;queue=[];list.forEach(f=>f(now)); }};
  });
  await page.goto(process.env.GAME||`http://127.0.0.1:${port}/`);await frame(4);
  assert.equal(await page.evaluate(()=>window.__teach.levelCount),36);
  await shot('title');await key('b');await frame(2);
  assert.equal(await page.evaluate(()=>window.__teach.screen),'select','B opens rehearsal');
  assert.equal(await page.evaluate(()=>window.__teach.buttons.filter(b=>b.label.startsWith('CARD')).length),36);
  await shot('rehearsal');await key('ArrowLeft');await key('Enter');await frame(2);
  assert.equal(await page.evaluate(()=>window.__teach.sim.def.name),'BLACKOUT');
  await key('Escape');await key('ArrowDown');await key('ArrowDown');await key('Enter');await key('Escape');await frame(2);
  await key('Space');await frame(4);await page.keyboard.down('d');await frame(34);await page.keyboard.up('d');await frame(2);
  assert(await page.evaluate(()=>window.__teach.sim.p.x>100));
  await page.evaluate(()=>{const s=window.__teach.sim;s.p.x=s.exit.x+8;s.p.vx=0});
  await frame(32);await shot('iris');await key('e');await frame(2);
  assert.equal(await page.evaluate(()=>window.__teach.sim.status),'won','E aligns on the visible band');
  await frame(55);await shot('captured');
  await page.evaluate(()=>window.__teach.startLevel(4));await frame(3);await key('Shift');await frame(2);
  assert(await page.evaluate(()=>window.__teach.sim.dashTicks>0),'shift bursts');
  await page.evaluate(()=>window.__teach.startLevel(7,0.18));
  for(const n of [29,28]) {await page.keyboard.down('d');await frame(n);await page.keyboard.up('d');await key('r');await frame(2);}
  assert(await page.evaluate(()=>window.__teach.sim.rogue?.index===1));
  await frame(76);await shot('rogue');await key('e');await frame(2);
  assert.equal(await page.evaluate(()=>window.__teach.sim.rogue.hp),1);
  for (let k=0;k<80;k++) {
    await frame(1);
    if (await page.evaluate(()=>window.__teach.sim.canParry)) break;
  }
  assert(await page.evaluate(()=>window.__teach.sim.canParry),'counter window 2');
  await key('e');await frame(2);
  assert(await page.evaluate(()=>window.__teach.sim.purged));
  console.log('Real keys: rehearsal, move, record, extraction, dash and rogue passed');
  const entries=Object.entries(sol); assert.equal(entries.length,36);
  await page.setViewportSize({width:800,height:480});
  for(let i=0;i<entries.length;i++) {
    const [name,ops]=entries[i];
    if(process.env.ANIMATED) await page.evaluate(([i,ops])=>window.__teach.play(i,ops),[i,ops]);
    const result=process.env.ANIMATED ? await page.evaluate(ops=>{const a=window.__teach;let t=0;while(a.playing&&t++<ops+20)window.fast(1,99.9);return [a.sim.def.name,a.sim.status,a.best[a.sim.def.name]?.gears];},ops.length) : await page.evaluate(([i,ops])=>{
      const a=window.__teach;
      a.startLevel(i,1);
      const s=a.sim;
      for (const op of ops) {
        if(op==='c'){ if(!s.commitTake())throw Error(s.def.name+': invalid commit'); }
        else s.step({left:!!op[0],right:!!op[1],jumpPressed:!!op[2],jumpHeld:!!op[3],pulse:!!op[4],dash:!!op[5]});
      }
      window.fast(1);
      return [s.def.name,s.status,1+Number(s.takes.length<=s.def.parTakes)+Number(s.t/60<=s.def.parTime)];
    },[i,ops]);
    assert.deepEqual(result,[name,'won',3],`room ${i+1}: ${result}`);
    if(i%6===5) console.log('Cleared',i+1);
  }
  if(process.env.SHOTS){
    await page.setViewportSize({width:1366,height:768});
    await page.evaluate(()=>window.fast(3));
    for(const k of process.env.ALL_SHOTS?Array.from({length:36},(_,i)=>i+1):[3,8,15,21,23,34,35,36]) {
      await page.evaluate(k=>{ window.__teach.play(k-1,[]);window.fast(3); },k);
      await shot('mission-'+String(k).padStart(2,'0'));
      const t=await page.evaluate(()=>window.__teach.sim.t);
      await page.keyboard.down('h');await frame(6);
      assert.equal(await page.evaluate(()=>window.__teach.sim.t),t,`scanner pause ${k}`);
      if([2,9,26,36].includes(k))await shot('scan-'+k);
      await page.keyboard.up('h');await frame(2);
      assert(await page.evaluate(t=>window.__teach.sim.t>t,t),`resume ${k}`);
    }
  }
  assert.deepEqual(errors,[]);console.log('36/36 in production, no page or console errors');
} finally {await browser.close();server.close()}