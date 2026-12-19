// Regression: show each memory in the final scene. Only a restored save reunites SERVO and its echo.
import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const sol=JSON.parse(readFileSync(new URL('./solutions.json',import.meta.url)));
const [game,out]=process.argv.slice(2);
const b=await chromium.launch({channel:'chrome',args:['--disable-gpu','--disable-dev-shm-usage']});
try {
 const p=await b.newPage({viewport:{width:1024,height:640}}), errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>{
   let now=0,q=[]; window.requestAnimationFrame=f=>q.push(f);
   const store=CanvasRenderingContext2D.prototype.fillText;
   CanvasRenderingContext2D.prototype.fillText=function(t,...a){window.words?.push(t);return store.call(this,t,...a)};
   window.advance=(n=1)=>{while(n--){window.words=[];const batch=q;q=[];now+=83.334;batch.forEach(f=>f(now))}};
 });
 for(const [count,final] of [[18,false],[36,true]]){
   await p.goto(pathToFileURL(game).href);
   await p.evaluate(keys=>localStorage.setItem('teachmode.memories.v1',JSON.stringify(keys)),Object.keys(sol).slice(-count));
   await p.reload();await p.evaluate(ops=>{advance(2);window.__teach.play(35,ops,1);advance(Math.ceil(ops.length/5)+22)},sol.BLACKOUT);
   assert.equal(await p.evaluate(()=>window.__teach.screen),'won');
   await p.keyboard.press('Enter');await p.evaluate(()=>advance(45));
   const state=await p.evaluate(()=>({words:window.words,lights:(()=>{
      const canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d');
      const rect=ctx.getImageData(0,0,canvas.width,Math.floor(canvas.height*.25)).data;
      let n=0;for(let i=0;i<rect.length;i+=4)if(rect[i]>170&&rect[i+1]>100&&rect[i+2]>160)n++;return n;
   })()}));
   assert(state.words.includes(final?'ALL ECHOES HOME':'BLACKOUT ENDED'));
   assert(state.lights>100,`Upper quarter of ending is empty: ${state.lights} bright pixels`);
   if(out)await p.screenshot({path:`${out}/ending-${count}.png`});
   assert(state.words.some(w=>w.includes(final?'Nobody gets left':'Restore every memory')));
   await p.keyboard.press('Enter');assert.equal(await p.evaluate(()=>window.__teach.screen),'select');
 }
 assert.deepEqual(errors,[]);console.log('Partial and complete endings: lit scenes, correct dialogue, return to the map.');
}finally{await b.close()}
