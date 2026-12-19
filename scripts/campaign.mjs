// End-to-end run of the portable game, with synthetic DOM keys and a driven clock.
// No level jumps, direct simulation calls, rigged encounters, writes to save or player state.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const [file,audit,out]=process.argv.slice(2);
if(!file||!audit) throw Error('Usage: node scripts/campaign.mjs GAME.html ROUTES.json [SHOTS]');
const routes=JSON.parse(readFileSync(audit)), sol=JSON.parse(readFileSync(new URL('./solutions.json',import.meta.url)));
assert.equal(routes.length,36);
const browser=await chromium.launch({channel:'chrome',args:['--disable-gpu','--renderer-process-limit=1','--disable-dev-shm-usage']});
try {
 const p=await browser.newPage({viewport:{width:1024,height:640}}),errors=[];
 p.on('pageerror',e=>errors.push(String(e)));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 await p.route(/^https?:/,route=>{errors.push('unexpected external request');return route.abort()});
 await p.addInitScript(()=>{
   let now=1000,q=[];window.requestAnimationFrame=f=>q.push(f);
   window.advance=(ticks=1)=>{while(ticks>0){const d=Math.min(ticks,5);ticks-=d;now+=d*(1000/60+.000001);const list=q;q=[];for(const f of list)f(now)}};
   const down=new Set();
   window.send=(code,on)=>{if(down.has(code)===on)return;on?down.add(code):down.delete(code);window.dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{key:code.startsWith('Key')?code.slice(3):code,code,bubbles:true}));};
   window.tap=code=>{window.send(code,true);window.send(code,false)};
   const paint=CanvasRenderingContext2D.prototype.fillText;
   window.ending=false;
   CanvasRenderingContext2D.prototype.fillText=function(t,...args){if(t==='ALL ECHOES HOME')window.ending=true;return paint.call(this,t,...args)};
 });
 await p.goto(pathToFileURL(file).href);await p.evaluate(()=>advance(10));
 const shot=async n=>{if(out)await p.screenshot({path:`${out}/${n}.png`})};
 await shot('start');await p.keyboard.press('Space');
 let threats=0,duets=0;
 for(const r of routes){
   let tick=0,held=false;
   const ops=sol[r.name].map(a=>{
     if(a==='c'){held=false;return a;}
     const b=a.slice();if(tick===r.extraJump)b[2]=1;
     if(r.extraJump>=0 && tick>=r.extraJump && tick<r.extraJump+20)b[3]=1;
     // A solver can keep jumpHeld true while falling off a ledge without ever
     // pressing jump. Generating a fresh keydown there fires a coyote jump.
     // Release normally, but only start holding on an explicit jump edge.
     held=!!b[3] && (held||!!b[2]);b[3]=Number(held);
     tick++;return b;
   });
   const state=await p.evaluate(([name,ops])=>{
     const a=window.__teach, s=a.sim;
     if(a.screen!=='play'||s.def.name!==name)throw Error(`expected ${name}, got ${s.def.name}/${a.screen}`);
     const release=()=>{for(const k of ['ArrowLeft','ArrowRight','Space'])send(k,false)};
     let i=0;
     while(i<ops.length){
       const op=ops[i++];
       if(op==='c'){
         release();const n=s.takes.length;tap('KeyR');if(n+1!==s.takes.length)throw Error(`${name}: R rejected at ${i}`);
         if(s.rogue){
           for(let j=0;j<420 && s.rogue;j++){if(s.canParry)tap('KeyE');advance();}
           if(!s.purged)throw Error(`${name}: purge failed`);tap('Enter');
         }
         continue;
       }
       send('ArrowLeft',!!op[0]);send('ArrowRight',!!op[1]);
       if(op[2]){send('Space',false);send('Space',true);}
       send('Space',!!op[3]);if(op[4])tap('KeyE');if(op[5])tap('ShiftLeft');
       let n=1;
       while(i<ops.length && n<5){const b=ops[i];if(b==='c'||b[2]||b[4]||b[5]||b[0]!==op[0]||b[1]!==op[1]||b[3]!==op[3])break;i++;n++;}
       advance(n);
       if(s.status==='dead')throw Error(`${name}: death at ${i} x=${s.p.x} y=${s.p.y}`);
     }
     release();advance(88);
     return {screen:a.screen,gears:a.best[name]?.gears,memory:s.hasMemory,purged:s.purged,synced:s.synced,status:s.status,t:s.t};
   },[r.name,ops]);
   if(state.screen!=='won'||state.gears!==3||!state.memory)throw Error(`${r.name} ${JSON.stringify(state)}`);
   threats+=Number(state.purged);duets+=Number(state.synced);
   if(r.mission%6===0){console.log('Campaign clear through',r.mission,r.name);await shot(`sector-${r.mission/6}`);}
   // Resume halfway through. The four breaches must span the same campaign across reloads.
   if(r.mission===18){
     await p.reload();await p.evaluate(()=>advance(10));await p.keyboard.press('Space');
   }else await p.keyboard.press('Enter');
 }
 await p.evaluate(()=>advance(145));await shot('reunited');
 assert(await p.evaluate(()=>window.ending));assert.equal(threats,4);assert.equal(duets,11);
 await p.keyboard.press('Enter');await p.evaluate(()=>advance(10));await shot('map');
 await p.reload();await p.evaluate(()=>advance(10));
 const result=await p.evaluate(()=>({unlocked:window.__teach.unlocked,memories:new Set(JSON.parse(localStorage.getItem('teachmode.memories.v1'))).size,gears:Object.values(window.__teach.best).reduce((n,b)=>n+b.gears,0)}));
 assert.deepEqual(result,{unlocked:36,memories:36,gears:108});assert.deepEqual(errors,[]);
 console.log('Offline campaign: synthetic keyboard + manual clock, secret ending, reload, no errors',result,{threats,duets});
}finally{await browser.close();}
