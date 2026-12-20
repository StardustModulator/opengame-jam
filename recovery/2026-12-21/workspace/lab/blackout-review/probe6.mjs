// Check actual requestAnimationFrame pacing during live, moving gameplay (no simulated clock).
import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const target=process.argv[2], count=+(process.env.SAMPLES||150);
const sol=JSON.parse(readFileSync('scripts/solutions.json'));
const b=await chromium.launch({channel:'chrome',args:['--disable-gpu','--disable-dev-shm-usage','--renderer-process-limit=1']});
try {
 const p=await b.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(target ? pathToFileURL(target).href : pathToFileURL(new URL('../dist/index.html',import.meta.url).pathname).href);
 await p.waitForFunction(()=>window.__teach?.screen==='title',null,{timeout:6000});
 const cases=['raw','nativeTiles','noOverlay','noTiles','noBackdrop','noSky','noBlend','allFast'];let failed=[];
 for(const variant of cases){const i=35;
   await p.reload();await p.waitForFunction(()=>window.__teach?.screen==='title');
   console.log(variant);
   await p.evaluate(v=>{ const proto=CanvasRenderingContext2D.prototype,draw=proto.drawImage,fill=proto.fillRect;
    if(v==='noOverlay'||v==='allFast'){const s=document.createElement('style');s.textContent='body::after{display:none}';document.head.appendChild(s)}
    proto.drawImage=function(c,...args){if(this.canvas.id==='game'){
      if(v==='noTiles'&&c.width!==960 || v==='noSky'&&c.width===960)return;
      if((v==='nativeTiles'||v==='allFast')&&c.width!==960)return draw.call(this,c,Math.round(args[0]),Math.round(args[1]));
    }return draw.call(this,c,...args)};
    if(v==='noBackdrop'||v==='allFast')proto.fillRect=function(...args){if(args[2]===1920 || args[2]>1400&&this.canvas.id==='game')this.fillStyle='#0b1330';return fill.apply(this,args)};
    if(v==='noBlend')Object.defineProperty(proto,'globalCompositeOperation',{set(){},get(){return 'source-over'}});
   },variant);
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
 assert.deepEqual(errors,[]);
}finally{await b.close()}
