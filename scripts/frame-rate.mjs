// Check actual requestAnimationFrame pacing during live, moving gameplay (no simulated clock).
import {chromium} from 'playwright';
import {readFileSync,statSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const target=process.argv[2], samples=process.env.SAMPLES??'150', count=Number(samples);
function fail(message){
 console.error(message+'\nUsage: [SAMPLES=60..150] node scripts/frame-rate.mjs <portable.html>');
 process.exit(2);
}
if(!target)fail('Missing portable HTML file (create one with scripts/portable.mjs).');
if(!statSync(target,{throwIfNoEntry:false})?.isFile())fail(`Portable HTML file not found: ${target}`);
if(!/^\d+$/.test(samples)||count<60||count>150)fail(`SAMPLES must be an integer from 60 to 150, got "${samples}".`);
const sol=JSON.parse(readFileSync(new URL('./solutions.json',import.meta.url)));
const b=await chromium.launch({channel:'chrome',args:['--disable-gpu','--disable-dev-shm-usage','--renderer-process-limit=1']});
try {
 const p=await b.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(pathToFileURL(target).href);
 await p.waitForFunction(()=>window.__teach?.screen==='title',null,{timeout:6000});
 const cases=process.env.QUICK?[35]:[0,11,32,35];let failed=[];
 for(const i of cases){
  const ops=sol[Object.keys(sol)[i]];
  const data=await p.evaluate(async([i,ops,count])=>{
   const a=window.__teach; a.play(i,ops,0);const sim=a.sim;
   const ts=[];const positions=new Set();let prev=0;
   await new Promise(resolve=>{function frame(t){if(prev)ts.push(t-prev);prev=t;positions.add(Math.round(sim.p.x)+','+Math.round(sim.p.y)); if(ts.length<count+12)requestAnimationFrame(frame);else resolve()}requestAnimationFrame(frame)});
   const f=ts.slice(12).sort((a,b)=>a-b);const avg=1000*f.length/f.reduce((s,n)=>s+n,0);
   return {level:sim.def.name,median:1000/f[Math.floor(f.length/2)],avg,p95ms:f[Math.floor(f.length*.95)],ticks:sim.t,positions:positions.size,screen:a.screen,canvas:a.canvas};
  },[i,ops,count]);
  console.log(JSON.stringify(data,(_k,v)=>typeof v==='number'?+v.toFixed(2):v));
  assert(data.canvas.cw===1920&&data.canvas.ch===1080&&data.positions>5&&data.screen==='play');
  if(data.median<45||data.avg<45)failed.push(data.level);
 }
 assert.deepEqual(errors,[]);assert.deepEqual(failed,[],'Below 45 FPS median or mean');
}finally{await b.close()}
