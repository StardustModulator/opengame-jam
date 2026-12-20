import { chromium } from 'playwright';
import {pathToFileURL} from 'node:url';
import {readFileSync} from 'node:fs';
const browser=await chromium.launch({headless:true,channel:'chrome',args:['--disable-dev-shm-usage','--renderer-process-limit=1']});
try {
 const p=await browser.newPage({viewport:{width:1920,height:1080}});const errors=[];p.on('pageerror',e=>errors.push(String(e)));
 const measure=async name=>{const timing=await p.evaluate(()=>new Promise(resolve=>{const frames=[]; let last=0;function tick(now){ if(last) frames.push(now-last); last=now; if(frames.length<120)requestAnimationFrame(tick);else{const f=frames.slice(10).sort((a,b)=>a-b);resolve([f[55],f[104],1000/f[55]]);}} requestAnimationFrame(tick)}));console.log(name, timing.map(n=>n.toFixed(1)).join(' / '));};
 console.log('Chrome, 1920x1080; median ms / p95 ms / median fps');
 await p.goto('about:blank');await measure('Empty control');
 await p.goto(pathToFileURL('../blackout-review/TEACH-MODE-BLACKOUT-36.html').href);await measure('Title');await p.keyboard.press('Space');await measure('Boot');
 await p.evaluate(ops=>window.__teach.play(35,ops),JSON.parse(readFileSync('scripts/solutions.json')).BLACKOUT);await measure('Blackout live');console.log('page errors',errors.length);if(errors.length)process.exitCode=1;
}finally{await browser.close()}
