// The scanner is a paused tactical view; notes are hints, not automated solutions.
import type {Sim} from './sim';
import {LEVELS} from './levels';
const notes: Record<string,string> = {
  "BOOT SEQUENCE": "Violet diamonds are optional. Hold SPACE for height. Release H to run.",
  "HOLD": "Stop on the blue pad before R. On the next pass, let the tape hold it.",
  "INDUCTION": "Keep steering in midair. Only your live body can pick up numbered cores.",
  "STEP": "Park a robot flush against the wall. Land on its head to gain a step.",
  "VEIL": "Build speed, face the mesh, then tap SHIFT. Wait for the dash to recharge.",
  "STACK": "Stack two tapes at the wall. A red echo seals the iris: E twice on cyan.",
  "BELT DRIVE": "Release the movement key early. The belt cannot move a frozen recording.",
  "RELAY": "First tape holds blue. Walk the second through blue and leave it on violet.",
  "TIDAL LOCK": "Jump straight up on the pad. Land, record, then cross blue to the cyan circle.",
  "FREEZE FRAME": "Freeze above the gap on the way down, low enough to reach on your next run.",
  "SHATTER": "Save the pad first. Jump between panes to spend less time on each one.",
  "BACKFEED": "Jump straight up before the far pad. Your replay sings amber while you touch cyan.",
  "LASER LEDGE": "First make a step. Use it to reach the high laser switch on your next tape.",
  "POWER LIFT": "Wait on the ground before stepping on the plate. Record the delayed start.",
  "DEAD DROP": "One tape below, one above. Finish the high route before dropping for core 2.",
  "ONE-SHOT": "Wait, jump above the left note, hit the button and record. Run right to cyan.",
  "FOLD": "The rings link both ways. Move off the far ring before you try to use it again.",
  "DOUBLE TAP": "Record both buttons moving left. On the next run jump straight up in the cyan ring.",
  "PIGGYBACK": "Ride up and leave a floating step. On the next trip jump from it at the top.",
  "RUSH HOUR": "A late timer press buys more time at the gate. Jump into the belt, not against it.",
  "SWITCHBACK": "Follow the first launch right. Turn left after the second launch, above the shelf.",
  "UPSWING": "Watch the amber line above your head. R sets the top of your new step there.",
  "FLASHPOINT": "Jump at amber first. Turn back to record the blue pad. Then dash twice using +.",
  "TOWER": "Freeze one low, then one higher. Keep the second step within jumping distance.",
  "HIGH TREASON": "After blue, jump through amber above the fold and step left to record violet.",
  "SHAFT": "Disable the beam before riding. Build a foothold at the highest safe point.",
  "BELTWAY": "One tape holds the switch beyond the gap. The next is a step at the wall.",
  "SPLINTER": "Jump from the first pane through amber before recording the far pad. Stay light.",
  "OPEN LOOP": "Freeze near the middle of the pit. Too high is as bad as too low.",
  "CROSSFIRE": "Cross on green, jump for amber and record violet. Match cyan before you dash.",
  "DRY RUN": "The door, a foothold, then the laser. Use Z if a tape ends just off the ledge.",
  "UNDERTOW": "Take the far core before the drop. Without the second, the third stays dark.",
  "FINAL CALIBRATION": "Spend one tape per obstacle. Leave enough height for the final climb.",
  "DOUBLE HELIX": "Jump above the far ring, then tape violet. Match cyan before phasing left.",
  "EVENT HORIZON": "Jump just before the coil on tape two. Let that echo reach the switch ahead of you.",
  "BLACKOUT": "Tape two: fold, jump through amber and hold violet. Go left, then launch right."
};
export function fieldNote(name:string) {return notes[name] ?? 'Follow the circuits.';}
export const memoryColor='#e5abff';
const memoryKey='teachmode.memories.v1';
export const memories = new Set<string>();
export function syncMemories(name?:string) {
  if(name) memories.add(name);
  try {
    const data=JSON.parse(localStorage.getItem(memoryKey) || '[]');
    if(Array.isArray(data)) for(const l of LEVELS) if(data.includes(l.name)) memories.add(l.name);
  } catch { /* sandboxed iframe or corrupt save: keep the session */ }
  if(name) try {localStorage.setItem(memoryKey,JSON.stringify([...memories]));} catch { /* offline */ }
}
export const transmissions=[
  '01     “I remember your first step.”',
  '02     “I learned to wait for you.”',
  '03     “You left a copy at every door.”',
  '04     “One of us woke up alone.”',
  '05     “It wasn’t trying to stop you.”',
  '06     “It wanted to come home.”',
];
export function sectorCount(k:number) {
  return LEVELS.filter(l=>l.sector===k && memories.has(l.name)).length;
}
export function drawMemory(c:CanvasRenderingContext2D,s:Sim,still:boolean){
  if(!s.def.memory||s.hasMemory)return;
  const [x,y]=s.def.memory, t=still?0:s.t*.052;
  const saved=memories.has(s.def.name);
  c.save(); c.translate(x*32+16,y*32+16+Math.sin(t)*2);
  c.shadowBlur=11;c.shadowColor='#bc66ff';c.strokeStyle=memoryColor;c.lineWidth=1.5;
  c.beginPath();c.moveTo(0,-13);c.lineTo(9,0);c.lineTo(0,13);c.lineTo(-9,0);c.closePath();
  c.fillStyle=saved?'#402264':'#a04bdb';c.fill();c.stroke();
  if(!saved){c.fillStyle='#fff0ff';c.beginPath();c.moveTo(0,-10);c.lineTo(0,6);c.lineTo(-6,0);c.fill();}
  for(const a of [t,-Math.PI+t]) {c.beginPath();c.arc(0,0,16,a,a+.82);c.stroke();}
  c.restore();
}
export function circuits(c:CanvasRenderingContext2D,s:Sim){
  c.save(); c.fillStyle='#04091866';c.fillRect(0,0,960,544);
  c.lineWidth=2;c.font='bold 13px monospace';c.textAlign='center';c.textBaseline='middle';
  for(const p of s.plates){
    const color=['#8abbff','#ecaaff'][p.ch], x=p.x+p.w/2,y=p.y-12;
    const targets=[...s.doors,...s.lasers].filter(d=>d.ch===p.ch);
    const nodes=targets.filter(d=>!targets.some(o=>o.tx===d.tx&&o.ty===d.ty+1)).map(d=>[d.tx*32+16,d.ty*32+12]);
    for (const lift of s.lifts) if(lift.ch===p.ch) nodes.push([lift.x+lift.w/2,lift.y]);
    c.strokeStyle=color;c.setLineDash([6,5]);
    for (const [dx,dy] of nodes){
      c.beginPath();c.moveTo(x,y);c.lineTo(x,y-40);c.lineTo(dx,y-40);c.lineTo(dx,dy);c.stroke();
    }
    c.setLineDash([]);
    for(const [dx,dy] of [[x,y],...nodes]){
      c.fillStyle='#0d132b';c.fillRect(dx-11,dy-10,22,20);c.strokeRect(dx-11,dy-10,22,20);
      c.fillStyle=color;c.fillText(p.ch?'B':'A',dx,dy);
    }
  }
  c.restore();
}
// Paired tuning forks: the tape plays amber and the live robot plays cyan.
export function duetArt(c:CanvasRenderingContext2D,s:Sim){
  if(!s.def.duet)return;
  const [a,b,x,y,span]=s.def.duet;
  const armed=s.takes.some(t=>t.tone);
  c.save();
  c.font='bold 11px ui-monospace,monospace';c.textBaseline='middle';c.textAlign='center';
  c.strokeStyle=s.synced?'#79fbd788':'#e4f1fe55';c.setLineDash([2,6]);c.lineWidth=1.5;
  c.beginPath(); c.moveTo(a*32+16,b*32+16);
  c.quadraticCurveTo((a+x+1)*16, Math.min(b,y)*32-48,x*32+16,y*32+16);c.stroke();c.setLineDash([]);
  function fork(tx:number,ty:number,tape:boolean,until:number){
    c.save();c.translate(tx*32+16,ty*32+16);
    const active=until>=s.t, col=s.synced?'#7cffe1':tape?'#ffba50':'#5df5ff';
    c.fillStyle='#0a1025df'; c.beginPath();c.arc(0,0,14,0,2*Math.PI);c.fill();
    c.strokeStyle=col;c.lineWidth=1.8;c.lineCap='round';c.stroke();
    if(active&&!s.synced){c.beginPath();c.arc(0,0,18,-Math.PI/2,Math.PI*(2*(until-s.t)/span-.5));c.lineWidth=3;c.stroke();}
    c.beginPath();
    if(s.synced){c.moveTo(-6,0);c.lineTo(-1,5);c.lineTo(7,-5);}
    else for(let i=-2;i<=2;i++){const h=active?3+4*Math.abs(Math.sin(i+s.t/8)):7-2*Math.abs(i);c.moveTo(3*i,h);c.lineTo(3*i,-h);}
    c.stroke();
    const label=s.synced?'SYNC':tape?(armed?'TAPE':s.recordingTone?'GOT IT':'ECHO'):'YOU';
    const below=ty>1&&s.solidAt(tx,ty-1), ly=below?25:-25;
    c.fillStyle='#0a1025f4';c.fillRect(-23,ly-7,46,14);c.fillStyle=col;c.fillText(label,0,ly);c.restore();
  }
  fork(a,b,true,s.echoUntil);fork(x,y,false,s.liveUntil);c.restore();
}
export function duetMessage(s:Sim){
  if(!s.def.duet||s.synced)return '';
  if(!s.takes.some(t=>t.tone)){
    if(s.takes.length===s.def.tapes)return 'NO AMBER ON TAPE   /   Z TO REDO';
    return s.recordingTone?'AMBER CAUGHT   /   END YOUR TAPE ON THE PAD':'RECORD THROUGH AMBER   /   THEN MATCH CYAN';
  }
  if(s.echoUntil>=s.t)return `HIT CYAN   /   ${((s.echoUntil-s.t)/60).toFixed(1)}s`;
  if(s.echoUntil>=0)return 'MISSED THE DUET   /   ENTER TO RESYNC';
  return s.liveUntil>=s.t?'CYAN READY   /   WAIT FOR AMBER':'TAPE ARMED   /   MEET IT AT CYAN';
}
