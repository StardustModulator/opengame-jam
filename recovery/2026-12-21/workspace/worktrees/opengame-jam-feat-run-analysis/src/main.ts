import { drawIris, drawRogue } from './breachArt';
import { sectorScene } from './atmosphere';
import { signal } from './audio';
import { LEVELS, encounters } from './levels';
import { drawBoard } from './board';
import { drawTraces } from './trails';
import { circuits, duetArt, duetMessage, drawMemory, fieldNote, memories, memoryColor, sectorCount, syncMemories, transmissions } from './intel';
import { Sim, T, BW, BH, type SimEvent } from './sim';
import { C, rr, glow, gear, drawBot, renderTiles } from './draw';
import { initAudio, sfx, toggleMusic, isMusicOn, applyVolumes, setHostMuted, sfxTimerTick, sfxButton, sfxShatter } from './audio';
import { settings, saveSettings } from './settings';
import { loadBlackout, loadSave, mergeSave, SAVE_KEY, SAVE_KEY_V2, SAVE_KEY_V1, type Best, type Save } from './save';
import { BODY, FACE, FONTS, STRONG, label, resetType, unit, wrap } from './type';
import { boardLayout, endLayout, listLayout, menuScale, titleLayout, wonLayout, type Box } from './menu';
import { emblem, icon, openCredits, reviewArt, type Icon } from './instruments';
import { captureRun, newLog, noteEvents, reviewProgram, reviewText, type Clear, type Run } from './review';
import { showReview, type ReviewAction } from './coach';

// ---------- canvas & sizing ----------
const cv = document.getElementById('game') as HTMLCanvasElement;
const ctx = cv.getContext('2d', {alpha:false})!;
let dpr = 1, cw = 0, ch = 0;
let view = { s: 1, ox: 0, oy: 0 };
let tileCache: HTMLCanvasElement | null = null;
let frontCache: HTMLCanvasElement | null = null;
let tileCacheKey = '';
let lastRawDpr = 0;
function resize() {
  // Bound compositing costs on 4K and ultrawide panels. Input stays in CSS pixels.
  dpr = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(2764800 / Math.max(1,window.innerWidth*window.innerHeight)));
  lastRawDpr = window.devicePixelRatio || 1;
  cw = window.innerWidth; ch = window.innerHeight;
  cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
  tileCacheKey = '';
}
window.addEventListener('resize', resize);
resize();
// Play never waits for a font. When one arrives, drop widths and tile labels measured with the fallback face.
for (const f of FONTS) document.fonts?.load(f).then(() => { resetType(); tileCacheKey = ''; }).catch(() => { /* keep the fallback face */ });

// ---------- save ----------
let save: Save = { v: 3, unlocked: 1, best: {} };
function drawEncounters(): Record<string, number> {
  return Object.fromEntries([...encounters()].map(([i, roll]) => [LEVELS[i].name, roll]));
}
function readSave() {
  const current = loadBlackout(LEVELS, localStorage.getItem(SAVE_KEY));
  if (current) return current;
  const v2 = localStorage.getItem(SAVE_KEY_V2), v1 = localStorage.getItem(SAVE_KEY_V1);
  return v2 || v1 ? loadSave(LEVELS.map(l => l.name), v2, v1) : null;
}
function syncSave() {
  try {
    const stored = readSave();
    if (stored) save = mergeSave(save, stored);
    return stored;
  } catch { return undefined; } // storage may be blocked
}
function persist() {
  save.encounters ??= drawEncounters();
  // Read before writing, so a stale tab keeps the stored draw and any newer scores.
  if (syncSave() === undefined) return;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* keep playing in memory */ }
}
// Snapshot legacy progress before a legacy tab can overwrite it. Fresh profiles stay unwritten until play.
if (syncSave() && !save.encounters) persist();
window.addEventListener('storage', e => { if (e.key === SAVE_KEY) syncSave(); });
const bestOf = (i: number) => save.best[LEVELS[i].name];

// ---------- input ----------
const held = new Set<string>();
let jumpQueued = false, pulseQueued = false, dashQueued = false;
let rehearsal = false;
const sectors = ['ASSEMBLY','TURBINES','FOUNDRY','ABYSS','ARRAY','ECLIPSE'];
let rehearsalRolls: Record<string, number> | undefined;
syncMemories();
window.addEventListener('storage',e=>{if(e.key==='teachmode.memories.v1')syncMemories();});
function scanning() {return screen==='play' && held.has('KeyH') && sim?.status==='play' && !playback;}
function rehearse() { rehearsal=true; screen='select'; selIndex=0; }
type Screen = 'title' | 'select' | 'play' | 'pause' | 'won' | 'review' | 'end' | 'settings';
let settingsBack: Screen = 'title';
let setIndex = 0;
let screen: Screen = 'title';
let selIndex = 0, menuIndex = 0;
let mouse = { x: -1, y: -1 };
interface Btn { x: number; y: number; w: number; h: number; act: () => void; label?: string; }
let buttons: Btn[] = [];
let renderedMenu = '';
// Escape then L can switch maps before the next frame, with both screens named 'select'.
const activeMenu = () => screen === 'select' && rehearsal ? 'rehearsal' : screen;

const JUMP = ['Space', 'KeyW', 'ArrowUp'];
// Space/arrows would scroll a host page; Tab would move focus off the canvas (keys then stop reaching the game);
// Backspace is undo and must never navigate.
const NO_DEFAULT = ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'Backspace'];
const releaseAll = () => { held.clear(); pulseQueued = dashQueued = jumpQueued = false; };
// Movement/jump stay physical (e.code: the WASD position on every layout). The letter commands R, Z, M, P, L, E, B, C
// follow the printed key, so "Z undo" works on QWERTZ (Z is KeyY there) and "M music" on AZERTY (M is Semicolon).
// A layout whose letters are not Latin (e.key 'к') falls back to e.code.
const MOVE_CODES = ['KeyW', 'KeyA', 'KeyS', 'KeyD'];
function commandCode(code: string, key: string) {
  if (code === 'NumpadEnter') return 'Enter';
  const k = key.length === 1 ? key.toLowerCase() : '';
  return k && 'rzmplebc'.includes(k) && !MOVE_CODES.includes(code) ? `Key${k.toUpperCase()}` : code;
}
window.addEventListener('keydown', (e) => {
  // browser/OS shortcuts (Ctrl+R, Cmd+W, Alt+Tab...) are not game input; on macOS the letter's keyup never
  // arrives while Cmd is held, so holding it would leave the robot running
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (screen === 'review') return; // the dialog has its own native Tab, scroll, Enter and Escape
  initAudio();
  if (NO_DEFAULT.includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  held.add(e.code);
  onKey(commandCode(e.code, e.key ?? ''));
});
window.addEventListener('keyup', (e) => { held.delete(e.code); if (e.key === 'Meta' || e.key === 'OS') releaseAll(); });
window.addEventListener('blur', releaseAll);
document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); });
cv.addEventListener('mousemove', (e) => { mouse = { x: e.clientX, y: e.clientY }; });
cv.addEventListener('mousedown', (e) => {
  initAudio(); cv.focus();
  if (e.button !== 0) return; // right/middle click opens the context menu / autoscroll, it must not press buttons
  // the button list is rebuilt each frame: after a click or key changed the screen, it belongs to the old screen
  // until the next render (a fast double-click on NEXT used to skip a level at low frame rates)
  if (renderedMenu !== activeMenu()) return;
  for (const b of buttons) if (e.clientX >= b.x && e.clientX <= b.x + b.w && e.clientY >= b.y && e.clientY <= b.y + b.h) { sfx.ui(); b.act(); return; }
  if (screen === 'title') goSelect();
});

function onKey(code: string) {
  if (code === 'KeyM') { toggleMusic(); return; }
  if (screen === 'title') {
    if (code === 'Space' || code === 'Enter') playFromTitle();
    else if (code === 'KeyB') rehearse();
    else if (code === 'KeyL' || code === 'Tab') goSelect();
    return;
  }
  if (screen === 'select') {
    const n = LEVELS.length;
    if (code === 'ArrowRight' || code === 'KeyD') selIndex = (selIndex + 1) % n;
    else if (code === 'ArrowLeft' || code === 'KeyA') selIndex = (selIndex + n - 1) % n;
    else if (code === 'ArrowDown' || code === 'KeyS') selIndex = Math.min(n - 1, selIndex + SELECT_COLS);
    else if (code === 'ArrowUp' || code === 'KeyW') selIndex = Math.max(0, selIndex - SELECT_COLS);
    else if (code === 'Enter' || code === 'Space') { if (rehearsal || selIndex < save.unlocked) startLevel(selIndex); else sfx.deny(); return; }
    else if (code === 'Escape') { screen = 'title'; return; }
    else return;
    sfx.ui();
    return;
  }
  if (screen === 'settings') {
    const items = settingItems(); const n = items.length;
    if (code === 'Escape') { screen = settingsBack; saveSettings(); }
    else if (code === 'ArrowDown' || code === 'KeyS') { setIndex = (setIndex + 1) % n; sfx.ui(); }
    else if (code === 'ArrowUp' || code === 'KeyW') { setIndex = (setIndex + n - 1) % n; sfx.ui(); }
    else if (code === 'ArrowLeft' || code === 'KeyA') { items[setIndex].adj(-1); sfx.ui(); }
    else if (code === 'ArrowRight' || code === 'KeyD' || code === 'Enter' || code === 'Space') { items[setIndex].adj(1); sfx.ui(); }
    return;
  }
  if (screen === 'pause') {
    const n = pauseItems().length;
    if (code === 'Escape' || code === 'KeyP') screen = 'play';
    else if (code === 'ArrowDown' || code === 'KeyS') { menuIndex = (menuIndex + 1) % n; sfx.ui(); }
    else if (code === 'ArrowUp' || code === 'KeyW') { menuIndex = (menuIndex + n - 1) % n; sfx.ui(); }
    else if (code === 'Enter' || code === 'Space') pauseItems()[menuIndex].act();
    return;
  }
  if (screen === 'won') {
    if (code === 'Enter' || code === 'Space') nextLevel();
    else if (code === 'KeyR' || code === 'Backspace') startLevel(levelIndex);
    else if (code === 'KeyC') openReview();
    else if (code === 'Escape') goSelect();
    return;
  }
  if (screen === 'end') { if (code === 'Enter' || code === 'Space' || code === 'Escape') goSelect(); return; }
  if (screen === 'play' && sim) {
    if(scanning() && code!=='Escape' && code!=='KeyP') {
      pulseQueued=dashQueued=jumpQueued=false; return;
    }
    if (code === 'KeyE'||code==='ArrowDown') pulseQueued = true;
    else if (code === 'ShiftLeft' || code === 'ShiftRight') dashQueued=true;
    else if (JUMP.includes(code)) jumpQueued = true;
    else if (code === 'KeyR') {
      if (sim.status !== 'play') return;
      // a take that never left the spawn point is a useless echo that still spends tape (a first-time player
      // pressing R while reading the HOLD hint); refuse it without using tape. No recorded solution does this.
      if (sim.canCommit() && !leftSpawn(sim)) { sfx.deny(); toast('MOVE FIRST, THEN RECORD'); return; }
      if (sim.commitTake()) { sfx.commit(); flash = 1; shake = Math.max(shake, 4); toast(`TAKE ${sim.takes.length} RECORDED`); }
      else { sfx.deny(); toast(sim.def.tapes === 0 ? 'NO TAPE IN THIS LEVEL' : sim.takes.length >= sim.def.tapes ? 'OUT OF TAPE — Z TO UNDO' : 'MOVE FIRST, THEN RECORD'); }
    } else if (code === 'KeyZ' || code === 'Backspace') {
      if (sim.status === 'won') return; // docked: the result screen is coming, Z/ENTER must not cancel it
      if (sim.undoTake()) { sfx.undo(); toast('TAKE ERASED'); } else sfx.deny();
    } else if (code === 'Enter') { if (sim.status !== 'won') { sim.restart(); sfx.ui(); } }
    else if (code === 'Escape' || code === 'KeyP') { screen = 'pause'; menuIndex = 0; }
  }
}

// has the robot been anywhere but the spawn point during this attempt?
function leftSpawn(s: Sim) {
  const { x, y } = s.spawn;
  for (let k = 0; k < s.recX.length; k++) if (s.recX[k] !== x || s.recY[k] !== y) return true;
  return false;
}

// ---------- game state ----------
let sim: Sim | null = null;
type Op = number[] | 'c';
let playback: { ops: Op[]; i: number } | null = null;
let levelIndex = 0;
let deathFlash = 0;
let time = 0, shake = 0, flash = 0, levelIntro = 0, wonTimer = 0, winDelay = 0;
let toastText = '', toastT = 0, timerTicks = 0;
let lastResult: Best & { newBest: boolean } = { gears: 0, time: 0, takes: 0, newBest: false };
const toast = (s: string) => { toastText = s; toastT = 1.6; };

// ---------- run review (after a clear; reads the finished run, saves nothing) ----------
const reviewDialog = document.getElementById('review') as HTMLDialogElement;
const lastClears = new Map<string, Clear>(); // this session only, for "your last clear"
let runLog = newLog(), lastRun: Run | null = null, reviewFailed = false;
function openReview() {
  if (!lastRun) return;
  releaseAll();
  try {
    showReview(reviewDialog, { program: reviewProgram(lastRun), text: reviewText(lastRun), art: reviewArt(), onAction: leaveReview });
    screen = 'review';
  } catch { reviewFailed = true; if (reviewDialog.open) reviewDialog.close(); } // the result panel stays usable
}
function leaveReview(action: ReviewAction) {
  if (screen !== 'review') return;
  if (action === 'retry') startLevel(levelIndex); else if (action === 'next') nextLevel(); else screen = 'won';
  reviewDialog.close(); cv.focus();
}
reviewDialog.addEventListener('close', () => { if (screen === 'review' && !reviewDialog.open) { screen = 'won'; cv.focus(); } }); // Escape

interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string; grav: number; }
const parts: Particle[] = [];
function burst(x: number, y: number, n: number, color: string, speed: number, grav = 0.15, size = 2.5, up = false) {
  for (let i = 0; i < n; i++) {
    const a = up ? -Math.PI / 2 + (Math.random() - 0.5) * 2.2 : Math.random() * Math.PI * 2;
    const v = speed * (0.4 + Math.random() * 0.8);
    const life = 0.35 + Math.random() * 0.5;
    parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, size: size * (0.5 + Math.random()), color, grav });
  }
}

function ring(x: number, y: number, color: string) {
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    parts.push({ x, y, vx: Math.cos(a) * 2.6, vy: Math.sin(a) * 2.6, life: 0.45, max: 0.45, size: 2.4, color, grav: 0 });
  }
}

function startLevel(i: number, roll?: number) {
  if (i < 0) { goSelect(); return; }
  if (!rehearsal && !save.encounters) persist();
  const rolls = save.encounters ?? (rehearsalRolls ??= drawEncounters());
  playback = null; bits.length = 0;
  runLog = newLog(); lastRun = null; reviewFailed = false;
  levelIndex = i; sim = new Sim(LEVELS[i], roll ?? rolls[LEVELS[i].name] ?? 1);
  screen = 'play'; levelIntro = 2.2; tileCacheKey = ''; parts.length = 0;
  toastT = 0; // a toast from the previous level (TAKE 1 RECORDED, OUT OF TAPE) does not belong to this one
  pulseQueued = dashQueued = jumpQueued = false;
}
// Resume at the first unbeaten mission, including tutorials added between old levels.
function nextMission() {
  const next=LEVELS.findIndex((_,i)=>i<save.unlocked && !bestOf(i));
  return next<0 ? save.unlocked-1 : next;
}
function playFromTitle() { rehearsal=false; sfx.boot(); startLevel(nextMission()); }
function goSelect() { if(screen==='title') rehearsal=false; screen = 'select'; selIndex = rehearsal ? levelIndex : Math.min(save.unlocked - 1, LEVELS.length - 1); }
let endingAt=0;
function nextLevel() {
  if (levelIndex + 1 < LEVELS.length) startLevel(levelIndex + 1);
  else { endingAt=time; screen='end'; }
}
function pauseItems(): { label: string; icon?: Icon; act: () => void }[] {
  return [
    { label: 'RESUME', icon: 'play', act: () => { screen = 'play'; } },
    { label: 'RESTART LEVEL', icon: 'rotate-ccw', act: () => startLevel(levelIndex) },
    { label: 'LEVEL SELECT', icon: 'route', act: () => goSelect() },
    { label: 'SETTINGS', act: () => openSettings('pause') },
  ];
}
function openSettings(from: Screen) { settingsBack = from; setIndex = 0; screen = 'settings'; }
const pct = (v: number) => `${Math.round(v * 100)}%`;
function settingItems() {
  const step = (k: 'volume' | 'music', d: number) => { settings[k] = Math.round(Math.max(0, Math.min(1, settings[k] + d * 0.1)) * 10) / 10; applyVolumes(); saveSettings(); };
  return [
    { label: 'VOLUME', value: pct(settings.volume), adj: (d: number) => step('volume', d) },
    { label: 'MUSIC', value: isMusicOn() ? pct(settings.music) : 'OFF', adj: (d: number) => { if (!isMusicOn()) toggleMusic(); step('music', d); } },
    { label: 'SCREEN SHAKE', value: ['OFF', 'LOW', 'FULL'][Math.round(settings.shake * 2)], adj: (d: number) => { settings.shake = ((Math.round(settings.shake * 2) + d + 3) % 3) / 2; saveSettings(); } },
    { label: 'REDUCED FLASHING', value: settings.reducedFlash ? 'ON' : 'OFF', adj: () => { settings.reducedFlash = !settings.reducedFlash; saveSettings(); } },
    { label: 'BACK', value: '', adj: () => { screen = settingsBack; saveSettings(); } },
  ];
}

function handleEvents(evs: SimEvent[]) {
  for (const e of evs) {
    switch (e.k) {
      case 'jump': sfx.jump(); burst(e.x, e.y, 6, '#9fb0d9', 1.6, 0.05, 2, true); break;
      case 'land': sfx.land(e.v); burst(e.x, e.y, Math.round(e.v), '#9fb0d9', 1.4, 0.04, 2, true); if (e.v > 8) shake = Math.max(shake, 2); break;
      case 'die':
        toast(e.cause==='spike'?'SPIKES   /   HOLD JUMP FOR HEIGHT':e.cause==='fall'?'FALL   /   YOUR TAPES REMAIN':e.cause==='rogue'?'ROGUE   /   TAP E ON CYAN':'BEAM   /   CHECK THE CIRCUIT WITH H');
        sfx.die(); sfxShatter(); shake = 9; spawnDebris(e.x, e.y); if (!settings.reducedFlash) deathFlash = 1; burst(e.x, e.y, 34, e.cause === 'laser' ? C.magenta : '#ffd1e0', 4.5, 0.18, 3); burst(e.x, e.y, 14, C.cyan, 3, 0.25, 2); break;
      case 'timer': sfxButton(); ring(e.x, e.y, C.ch[e.ch]); break;
      case 'plate': sfx.plate(e.on); burst(e.x, e.y, 6, C.white, 1.2, 0.05, 1.5, true); break;
      case 'door': sfx.door(e.open); break;
      case 'freeze': break;
      case 'signal': {
        signal(e.kind);
        const red = e.kind==='breach' || e.kind==='miss';
        ring(e.x,e.y,red?'#ff405f':C.cyan);
        if(e.kind==='parry') {shake=4;burst(e.x,e.y,22,C.cyan,3);}
        if(e.kind==='breach') {shake=6;toastT=0;}
        break;
      }
      case 'win': onWin(e.x, e.y); break;
    }
  }
}

function onWin(x: number, y: number) {
  if (!sim) return;
  sfx.win(); burst(x, y, 50, C.green, 4, 0.08, 3, true); shake = 4;
  const secs = sim.t / 60, takes = sim.takes.length;
  const gears = 1 + (takes <= sim.def.parTakes ? 1 : 0) + (secs <= sim.def.parTime ? 1 : 0);
  const prev = bestOf(levelIndex);
  const newBest = !prev || gears > prev.gears || (gears === prev.gears && secs < prev.time);
  if (!rehearsal && newBest) save.best[LEVELS[levelIndex].name] = { gears: Math.max(gears, prev?.gears ?? 0), time: prev ? Math.min(prev.time, secs) : secs, takes: prev ? Math.min(prev.takes, takes) : takes };
  if(!rehearsal && sim.hasMemory)syncMemories(sim.def.name);
  if (!rehearsal) { save.unlocked = Math.max(save.unlocked, Math.min(LEVELS.length, levelIndex + 2)); persist(); }
  lastResult = { gears, time: secs, takes, newBest };
  lastRun = captureRun(sim, runLog, { mission: levelIndex + 1, total: LEVELS.length, practice: rehearsal, gears, before: lastClears.get(sim.def.name) ?? null });
  lastClears.set(sim.def.name, { time: secs, takes, faults: lastRun.faults });
  wonTimer = 0;
  winDelay = 0.7;
}

// ---------- update ----------
const DT = 1 / 60;
let acc = 0, last = performance.now();
function frame(now: number) {
  // devicePixelRatio can change without a resize event (window dragged to another monitor)
  if ((window.devicePixelRatio || 1) !== lastRawDpr || window.innerWidth !== cw || window.innerHeight !== ch) resize();
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  acc += dt; time += dt;
  while (acc >= DT) { tick(); acc -= DT; }
  render();
  requestAnimationFrame(frame);
}
function tick() {
  if(scanning()) return;
  if (screen === 'play' && sim) {
    const inp = {
      left: held.has('ArrowLeft') || held.has('KeyA'), right: held.has('ArrowRight') || held.has('KeyD'),
      jumpHeld: JUMP.some((k) => held.has(k)), jumpPressed: jumpQueued, pulse:pulseQueued, dash:dashQueued,
    };
    pulseQueued = dashQueued = jumpQueued = false;
    // the LEVEL n card fades out as soon as the player starts moving (draw only: the run clock is unchanged)
    if (levelIntro > 0.3 && (inp.left || inp.right || inp.jumpPressed)) levelIntro = 0.3;
    if (playback) {
      while (playback.i < playback.ops.length && playback.ops[playback.i] === 'c') { playback.i++; if (sim.commitTake()) { sfx.commit(); flash = 1; shake = Math.max(shake, 4); toast(`TAKE ${sim.takes.length} RECORDED`); } }
      const op = playback.ops[playback.i++];
      if (Array.isArray(op)) { inp.left = !!op[0]; inp.right = !!op[1]; inp.jumpPressed = !!op[2]; inp.jumpHeld = !!op[3]; inp.pulse=!!op[4]; inp.dash=!!op[5]; }
      if (playback.i >= playback.ops.length) playback = null;
    }
    const prevWalk = sim.p.walk;
    const hadMemory=sim.hasMemory, wasSynced=sim.synced;
    sim.step(inp);
    if(!wasSynced && sim.synced)toast('DUET   /   IN SYNC');
    if(!hadMemory && sim.hasMemory) {
      burst(sim.p.x+11,sim.p.y+14,18,memoryColor,2);
      toast('◆ MEMORY   /   EXTRACT TO SAVE');
    }
    if (sim.p.onGround && Math.floor(sim.p.walk / Math.PI) !== Math.floor(prevWalk / Math.PI)) sfx.step();
    noteEvents(runLog, sim);
    handleEvents(sim.events);
    if (sim.status === 'play') for (let i = 0; i < sim.takes.length; i++) {
      if (sim.t === sim.takes[i].len - 1) {
        sfx.freeze();
      }
    }
    if (levelIntro > 0) levelIntro -= DT;
    if (sim.status === 'won' && (winDelay -= DT) <= 0) screen = 'won';
  }
  if (screen === 'won') wonTimer += DT;
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]; p.x += p.vx; p.y += p.vy; p.vy += p.grav; p.vx *= 0.97; p.life -= DT;
    if (p.life <= 0) parts.splice(i, 1);
  }
  shake *= 0.85; flash *= 0.88; deathFlash *= 0.85;
  updateDebris();
  // timers are frozen while dead/docked: ticking only in 'play' avoids a 60 Hz buzz on the frozen value
  if (screen === 'play' && sim && sim.status === 'play') for (let c = 0; c < 2; c++) { const tm = sim.timers[c]; if (tm > 0 && tm < 60 && tm % 10 === 0) { sfxTimerTick(); timerTicks++; } }
  if (toastT > 0) toastT -= DT;
}

// ---------- render ----------
const SELECT_COLS = 6;
let selectRects: { x: number; y: number; w: number; h: number }[] = [];
// Ultraviolet accents for menus. In play, cyan, amber and violet keep their gameplay meanings.
const UV = { pale: '#e7e7ff', soft: '#cecbff', line: '#997eff', on: 'rgba(130,84,238,0.42)', off: 'rgba(28,17,54,0.88)', edge: 'rgba(153,126,255,0.5)', panel: 'rgba(19,10,38,0.96)' };
const SAND = { light: '#f9f5ee', text: '#eadeca', dim: '#decdb1' }; // Dune neutrals for menu text
let ui = 1;
// hint and key-legend text never drops below a readable pixel size on small windows (ui bottoms out at 0.7)
const small = (size: number, min = 11) => Math.max(min, size * ui);

function background() {
  // Gameplay only exposes the outer rim. Avoid rasterizing a full-window
  // gradient under an opaque level. Keep the animated blueprint lines.
  if (screen==='play') ctx.fillStyle='#0a1128';
  else {
    const g=ctx.createLinearGradient(0,0,0,ch);
    g.addColorStop(0,'#29094a');g.addColorStop(1,C.bg0);
    ctx.fillStyle=g;
  }
  ctx.fillRect(0,0,cw,ch);
  // blueprint grid, slow drift
  const step = 40 * ui, off = (time * 6) % step;
  ctx.strokeStyle = C.grid; ctx.lineWidth = 1; ctx.beginPath();
  for (let x = -step + off; x < cw; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, ch); }
  for (let y = -step + off * 0.5; y < ch; y += step) { ctx.moveTo(0, y); ctx.lineTo(cw, y); }
  ctx.stroke();
  // giant gears
  ctx.fillStyle = 'rgba(79,243,255,0.035)';
  gear(ctx, cw * 0.08, ch * 0.85, 220 * ui, 14, time * 0.05); ctx.fill('evenodd');
  gear(ctx, cw * 0.93, ch * 0.18, 170 * ui, 12, -time * 0.065); ctx.fill('evenodd');
  ctx.fillStyle = 'rgba(255,181,71,0.025)';
  gear(ctx, cw * 0.82, ch * 0.92, 120 * ui, 10, time * 0.09); ctx.fill('evenodd');
}

function render() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ui = menuScale(cw, ch);
  buttons = []; renderedMenu = activeMenu();
  if(screen!=='title' && screen!=='select')background();
  if ((screen === 'play' || screen === 'pause' || screen === 'won' || screen === 'review') && sim) renderLevel(sim);
  if (screen === 'title') renderTitle();
  else if (screen === 'select') renderSelect();
  else if (screen === 'pause') renderPause();
  else if (screen === 'won') renderWon();
  else if (screen === 'end') renderEnd();
  else if (screen === 'settings') { if (settingsBack === 'pause' && sim) renderLevel(sim); renderSettings(); }
  // The fixed CRT overlay lives in CSS instead of painting the full screen each frame.
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (deathFlash > 0.02) { ctx.fillStyle = `rgba(255,61,127,${deathFlash * 0.18})`; ctx.fillRect(0, 0, cw, ch); }
  if (flash > 0.02 && !settings.reducedFlash) { ctx.fillStyle = `rgba(255,190,110,${flash * 0.35})`; ctx.fillRect(0, 0, cw, ch); }
  const cursor = buttons.some((b) => mouse.x >= b.x && mouse.x <= b.x + b.w && mouse.y >= b.y && mouse.y <= b.y + b.h) ? 'pointer' : 'default';
  if (cv.style.cursor !== cursor) cv.style.cursor = cursor;
}

// Window-centred lines always fit the window; other callers pass the room they have.
function text(s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'left', max = align === 'center' && x === cw / 2 ? cw - 22 : Infinity, face = FACE) {
  ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillStyle = color;
  return label(ctx, s, x, y, size, max, face);
}
/** Roboto: sentences, key hints and numbers. Names, titles and button captions stay in Dune Rise. */
const body = (s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'left', max?: number, face = BODY) => text(s, x, y, size, color, align, max, face);
/** Up to `lines` centred rows around y, for sentences that a narrow window has to break. */
function para(s: string, y: number, size: number, color: string, max: number, lines = 2) {
  const rows = wrap(ctx, s, size, max, lines, BODY);
  rows.forEach((row, i) => body(row, cw / 2, y + (i - (rows.length - 1) / 2) * size * 1.35, size, color, 'center', max));
}
interface Look {
  icon?: Icon; after?: boolean; // the icon sits left of the caption, or after it when it points onwards
  emblem?: boolean;             // the mission artwork instead of an icon
  primary?: boolean; quiet?: boolean;
  list?: boolean;               // captions share a left edge, with or without an icon
  detail?: string;              // a second, smaller line
  id?: string;                  // what __teach.buttons calls it, when that differs from the caption
}
function button(caption: string, { x, y, w, h }: Box, act: () => void, active = false, look: Look = {}) {
  const hover = mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
  const on = hover || active, mid = y + h / 2, edge = Math.max(12, 16 * ui), size = small(16, 13), color = on || look.primary ? '#ffffff' : SAND.text;
  rr(ctx, x, y, w, h, 8 * ui);
  if (look.primary) {
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, hover ? '#7043d8' : '#8254ee'); g.addColorStop(1, hover ? '#3b126e' : '#512296');
    ctx.fillStyle = g; ctx.fill();
  } else if (!look.quiet || on) { ctx.fillStyle = on ? UV.on : UV.off; ctx.fill(); }
  if (!look.quiet || on) { ctx.strokeStyle = on ? UV.pale : UV.edge; ctx.lineWidth = 1.5; ctx.stroke(); }
  buttons.push({ x, y, w, h, act, label: look.id ?? caption });

  const mark = look.emblem ? Math.min(h - 8, 52 * ui + 8) : look.icon || look.list ? size * 1.3 : 0, gap = mark ? size * 0.65 : 0;
  const room = w - edge * 2 - mark - gap;
  const left = look.list || look.detail ? x + edge : x + (w - Math.min(unit(ctx, caption) * size, room) - mark - gap) / 2;
  const at = look.after ? left : left + mark + gap;
  if (look.detail) {
    text(caption, at, mid - size * 0.55, size * 1.15, color, 'left', room);
    body(look.detail, at, mid + size * 0.85, small(14, 12), SAND.light, 'left', room - size * 2);
    icon(ctx, 'play', x + w - edge - size * 0.65, mid, size * 1.3, color);
  } else text(caption, at, mid + 1, size, color, 'left', room);
  if (look.emblem) emblem(ctx, left + mark / 2, mid, mark);
  else if (look.icon) icon(ctx, look.icon, look.after ? left + Math.min(unit(ctx, caption) * size, room) + gap + mark / 2 : left + mark / 2, mid, mark, color);
}

// All hazard timing comes from simulation ticks; the visible gap is the real safe interval.
function renderDevices(s:Sim) {
  ctx.save();
  const t=s.t, cycle=t%144;
  for (const d of s.devices) {
    const {x,y,kind}=d, cx=x+16, cy=y+16;
    if(+kind>0) {
      if (+kind<=s.keys) continue;
      const active=+kind===s.keys+1, col=active?'#ffe595':'#9d96b6';
      ctx.save();ctx.translate(cx,cy+Math.sin(t*.06)*2);ctx.rotate(Math.PI/4);
      ctx.fillStyle='#121222';ctx.fillRect(-10,-10,20,20);ctx.strokeStyle=col;ctx.lineWidth=active?2:1;ctx.strokeRect(-10,-10,20,20);
      if(active) {ctx.rotate(t*.012);ctx.strokeStyle='#ffd67466';ctx.strokeRect(-13,-13,26,26);}
      ctx.restore();text(kind,cx,cy+Math.sin(t*.06)*2,14,col,'center');
    } else if(kind==='!') {
      ctx.fillStyle='#4e3821';ctx.fillRect(x,y+26,32,6);
      ctx.strokeStyle='#ffbf54';ctx.lineWidth=3;
      for(let i=0;i<3;i++){const h=y+28-i*8-(t/5)%6;ctx.beginPath();ctx.moveTo(x+5,h);ctx.lineTo(cx,h-6);ctx.lineTo(x+27,h);ctx.stroke();}
    } else if(kind==='@') {
      ctx.save();ctx.translate(cx,cy-6);ctx.scale(.65,1);ctx.fillStyle='#251448';ctx.beginPath();ctx.arc(0,0,21,0,Math.PI*2);ctx.fill();
      for(let i=0;i<4;i++) {const a=t*.055+i*1.57;ctx.strokeStyle=i%2?'#c69aff':'#e9d6ff';ctx.lineWidth=3;ctx.beginPath();ctx.arc(0,0,21,a,a+1.3);ctx.stroke();}
      ctx.restore();text('∞',cx,cy-5,18,'#decaff','center');
    } else if(kind==='%') {
      const ticks=(s.glass.get(`${x/T}:${y/T}`)??Infinity)-t;
      if(ticks<=0)continue;
      ctx.fillStyle=ticks<26?'#ea8064':'#8ee4fc';ctx.fillRect(x,y,31,3);
      ctx.fillStyle='#65d1fa35';ctx.fillRect(x,y+3,31,14);
      ctx.strokeStyle=ticks<26?'#ffc589':'#59cee5';ctx.lineWidth=1;
      ctx.beginPath();ctx.moveTo(x+5,y);ctx.lineTo(x+15,y+16);ctx.lineTo(x+23,y+3);ctx.stroke();
    } else if(kind==='+') {
      ctx.strokeStyle='#80ebff';ctx.lineWidth=2;ctx.beginPath();ctx.arc(cx,cy,11+Math.sin(t*.1),0,Math.PI*2);ctx.stroke();
      text('+',cx,cy+1,18,'#b8fcff','center');
    } else {
      const mesh=kind==='~', on=mesh||s.fluxOn;
      const col=mesh?'#dc95ff':on?'#ff7644':cycle>125?'#ffcc72':'#62dfbc';
      ctx.fillStyle=col;ctx.globalAlpha=on?.16:.06;ctx.fillRect(cx-9,y,18,32);ctx.globalAlpha=1;
      if(on)ctx.fillRect(cx-1.5,y,3,32);
      for(let i=0;i<2;i++) {
        const h=y+((t*.5+16*i)%32);ctx.fillRect(cx-6,h,12,1);
        if(mesh) {ctx.strokeStyle='#e8bdff';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(cx-4,y+i*16);ctx.lineTo(cx+4,y+i*16+8);ctx.lineTo(cx-4,y+i*16+16);ctx.stroke();}
      }
      if(!mesh && s.tileAt(x/T,y/T-1)!=='|') {
        ctx.fillStyle='#101527';ctx.fillRect(cx-28,y+4,56,16);
        text(on?'WAIT':cycle>125?'CLOSE':'GO',cx,y+12,11,col,'center',52);
        ctx.fillStyle=col;ctx.fillRect(cx-28,y+20,56*(on?(80-cycle)/80:(144-cycle)/64),2);
      }
    }
  }
  ctx.restore();
}
function drawThreat(s:Sim) {
  const r=s.rogue;
  if(!r)return;
  const weak=s.canParry, color=weak?'#72fbff':'#ff5472';
  ctx.save();
  ctx.strokeStyle=weak?'#82f8ff99':'#ff547244';ctx.lineWidth=1.5;
  ctx.setLineDash([4,6]);ctx.beginPath();ctx.arc(s.p.x+11,s.p.y+14,110,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);
  const anchor=s.echoPos(r.index);ctx.beginPath();ctx.moveTo(anchor.x+11,anchor.y+14);ctx.lineTo(r.x+11,r.y+14);ctx.stroke();
  ctx.save();if(s.p.x<r.x){ctx.translate(2*r.x+22,0);ctx.scale(-1,1);}
  drawRogue(ctx,r.x,r.y,settings.reducedFlash?s.t/6:s.t,weak);ctx.restore();
  text(weak?'[ E ]':`T${r.index+1}  ×${r.hp}`, r.x+11,r.y-14,13,color,'center');ctx.restore();
}
function lockHud(s:Sim) {
  const x=cw/2, y=view.oy+view.s*86;
  if(s.status!=='play')return;
  ctx.save();ctx.translate(x,y);ctx.scale(ui,ui);
  const r=s.rogue;
  if(r || s.lockTick>0) {
    ctx.fillStyle='#070c17f5';ctx.strokeStyle=r?'#da4164':'#45b7b1';ctx.lineWidth=1.5;
    rr(ctx,-227,-31,454,62,7);ctx.fill();ctx.stroke();
    if(r){
      text(`ROGUE   /   TAPE 0${r.index+1}   /   ${r.hp} ${r.hp===1?'HIT':'HITS'} LEFT`,0,-12,15,'#ff6d7f','center',434);
      text(s.canParry?'E   /   COUNTER NOW':r.delay?(r.hp===1?'ONE LEFT   /   WAIT FOR CYAN':'WAIT FOR CYAN   /   E ON EACH OPENING'):'DRAW IT INTO THE RING     /     E ON CYAN',0,11,14,s.canParry?C.cyan:C.white,'center',434);
    } else {
      const scale=5.9;
      text(`IRIS   ${s.link+1}/${s.pins}    /    ${s.cooldown?'MISSED   /   RESET':s.inBand?'TAP  E  NOW':'E OR ↓ IN THE GREEN BAND'}`,0,-12,16,s.cooldown?'#ff8c85':s.inBand?C.green:C.white,'center',434);
      ctx.fillStyle='#324555';ctx.fillRect(-33*scale,6,66*scale,11);
      ctx.fillStyle=s.inBand?'#51e4b5':'#23816b';ctx.fillRect((s.center-s.tolerance-33)*scale,4,2*s.tolerance*scale,15);
      ctx.fillStyle='#ffffff';ctx.fillRect((s.phase-33)*scale-2,0,4,23);
    }
  }
  ctx.restore();
}

// The distant layer moves slowly. Render it at its authored resolution; game physics,
// actors, pads, counters and the iris stay live on every display frame.
const sky=document.createElement('canvas');sky.width=960;sky.height=544;
const skyCtx=sky.getContext('2d',{alpha:false})!;
let skyId=-1, skyTick=-1;
function scenery(k:number,x:number,y:number,w:number,h:number){
  const frame=Math.floor(time*(settings.reducedFlash?6:15));
  if(k!==skyId||frame!==skyTick){
    sectorScene(skyCtx,k,time*60);skyId=k;skyTick=frame;
  }
  ctx.drawImage(sky,x,y,w,h);
}
// Instruction projectors are scenery, not platforms. They withdraw once the player acts.
function projector(s:Sim){
  if(levelIntro>.3||scanning()||s.lockTick||s.rogue||s.status!=='play')return;
  const phase=settings.reducedFlash?.55:(s.t%168)/168;
  const px=s.p.x;
  const a=levelIndex===0&&px<510, b=levelIndex===1&&s.takes.length===0;
  const step=(levelIndex===3||levelIndex===5)&&s.takes.length===0;
  const dash=levelIndex===4&&px<243;
  if(!a&&!b&&!step&&!dash)return;
  const cx=a?474:b?237:step?220:457,cy=186;
  ctx.save();ctx.translate(cx,cy);
  ctx.globalAlpha=.92;
  const tone=a?C.cyan:b||step?C.amber:'#da98ff';
  const beam=ctx.createLinearGradient(0,-45,0,67);beam.addColorStop(0,tone+'00');beam.addColorStop(1,tone+'23');
  ctx.fillStyle=beam;ctx.beginPath();ctx.moveTo(-147,-48);ctx.lineTo(147,-48);ctx.lineTo(78,64);ctx.lineTo(-78,64);ctx.fill();
  ctx.strokeStyle=tone;ctx.lineWidth=1;
  for(const d of [-1,1]){ctx.beginPath();ctx.moveTo(d*110,62);ctx.lineTo(d*133,62);ctx.lineTo(d*133,52);ctx.stroke();}
  const caption=a?'HOLD  SPACE   /   JUMP':b?'STAND ON BLUE   /   R':step?'R   /   MAKE A STEP':'SHIFT   /   PHASE';
  text(caption,0,-37,14,tone,'center',270);
  const u=Math.min(1,phase*1.55);
  const bot=(x:number,y:number,isEcho=false)=>drawBot(ctx,x,y,1,phase*14,0,time,isEcho?{kind:'frozen'}:{kind:'player'},y<28);
  ctx.fillStyle='#8eb5e673';ctx.fillRect(-111,31,222,2);
  if(a){
    ctx.fillStyle='#d8a7fa';ctx.fillRect(-13,16,26,15);
    ctx.beginPath();ctx.moveTo(-83,11);ctx.quadraticCurveTo(0,-57,83,11);ctx.setLineDash([3,5]);ctx.stroke();ctx.setLineDash([]);
    bot(-83+166*u,30-39*4*u*(1-u));
  }else if(b||step){
    ctx.fillStyle=b?'#5b8cff':'#80ade2';
    if(b)ctx.fillRect(-24,28,31,4);else ctx.fillRect(48,-17,42,49);
    if(phase<.42)bot(-90+80*phase/.42,28);
    else{
      bot(-10,28,true);
      const k=Math.min(1,(phase-.42)/.51);
      bot(-90+k*(b?180:80),step?28-k*28-Math.sin(k*Math.PI)*23:28);
    }
  }else{
    ctx.fillStyle=tone;for(let j=-18;j<=29;j+=7)ctx.fillRect(-1,j,3,4);
    const k=Math.max(0,Math.min(1,(phase-.27)*4));
    for(let j=4;j>0;j--){ctx.fillStyle='#8cefff60';ctx.fillRect(-67+146*k-j*8,10,10,13);}
    bot(-61+146*k,28);
  }
  text(a?'◆   OPTIONAL MEMORY':b?'YOUR ECHO HOLDS THE PAD':step?'JUMP ON YOUR ECHO':'DASH THROUGH VIOLET',0,52,11,a?memoryColor:tone,'center',230);
  ctx.restore();
}

function renderLevel(s: Sim) {
  const W = s.cols * T, H = s.rows * T;
  const top = 64 * ui, bottom = 92 * ui; // bottom holds a two-line hint and the key line (view scale only)
  const sc = Math.min((cw - 24 * ui) / W, (ch - top - bottom) / H);
  view = { s: sc, ox: (cw - W * sc) / 2, oy: top + (ch - top - bottom - H * sc) / 2 };
  const key = `${levelIndex}:${sc.toFixed(4)}:${dpr}`;
  if (key !== tileCacheKey) {
    const stencil = `TEST ${String(levelIndex + 1).padStart(2, '0')}`;
    tileCache = renderTiles(s, sc * dpr, stencil, 'back'); frontCache = renderTiles(s, sc * dpr, stencil, 'front'); tileCacheKey = key;
  }
  const sk = shake * settings.shake;
  const shx = (Math.random() - 0.5) * sk, shy = (Math.random() - 0.5) * sk;
  // frame glow behind level
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#122744'; ctx.fillRect(view.ox - 2, view.oy - 2, W * sc + 4, H * sc + 4);
  // Both tile layers already have device-pixel dimensions. Keep those exact
  // texels instead of resampling two full-size images every frame.
  const ix=Math.round((view.ox+shx)*dpr), iy=Math.round((view.oy+shy)*dpr);
  ctx.resetTransform();
  scenery(s.def.sector??0,ix,iy,tileCache!.width,tileCache!.height);
  ctx.drawImage(tileCache!,ix,iy);
  ctx.setTransform(dpr * sc, 0, 0, dpr * sc, dpr * (view.ox + shx), dpr * (view.oy + shy));
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
  ctx.globalAlpha=0.22; midLayer(s, W, H);
  ctx.restore();
  ctx.resetTransform();
  ctx.drawImage(frontCache!,ix,iy);
  ctx.setTransform(dpr * sc, 0, 0, dpr * sc, dpr * (view.ox + shx), dpr * (view.oy + shy));
  dynamicProps(s);

  renderDevices(s);
  const ex = s.exit.x + s.exit.w / 2, ey = s.exit.y + s.exit.h;
  drawIris(ctx,ex,ey-16,s.link/s.pins,s.sealed,s.t);
  text(s.sealed?s.rogue?'BREACH':s.def.duet&&!s.synced?'DUET':`CORE ${s.keys+1}`:'IRIS',ex,ey-68,11,s.sealed?'#ff7469':'#99ffd9','center');

  // plates
  for (const p of s.plates) {
    if (p.timer) continue;
    const col = C.ch[p.ch];
    ctx.fillStyle = '#121a31'; ctx.fillRect(p.x - 2, p.y + 3, p.w + 4, 4);
    ctx.fillStyle = col; ctx.globalAlpha = p.pressed ? 1 : 0.9;
    ctx.fillRect(p.x, p.y + (p.pressed ? 3 : 0), p.w, p.pressed ? 2 : 4); ctx.globalAlpha = 1;
    if(levelIndex===1&&!s.takes.length&&!scanning()) {
      text(p.pressed?'[ R ] RECORD':'STAND HERE',p.x+p.w/2,p.y-56,12,p.pressed?C.cyan:'#9abaff','center');
    }
    // an idle plate gets a soft pulse so it reads against the floor (draw only, same size as before)
    if (!p.pressed) {
      ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillRect(p.x + 1, p.y, p.w - 2, 1);
      ctx.globalCompositeOperation = 'lighter'; glow(ctx, p.x + p.w / 2, p.y + 2, 20, col, 0.35 + 0.15 * Math.sin(time * 3)); ctx.globalCompositeOperation = 'source-over';
    }
    if (p.pressed) { ctx.globalCompositeOperation = 'lighter'; glow(ctx, p.x + p.w / 2, p.y + 4, 22, col, 0.5); ctx.globalCompositeOperation = 'source-over'; }
  }
  // doors
  for (const d of s.doors) {
    const x = d.tx * T, y = d.ty * T, col = C.ch[d.ch];
    const h = T * (1 - d.open);
    if (h > 0.5) {
      ctx.fillStyle = '#1a2040'; ctx.fillRect(x + 4, y, T - 8, h);
      ctx.save(); ctx.beginPath(); ctx.rect(x + 4, y, T - 8, h); ctx.clip();
      ctx.fillStyle = col; ctx.globalAlpha = 0.5;
      for (let i = -T; i < T; i += 10) { ctx.beginPath(); ctx.moveTo(x + 4 + i, y + h); ctx.lineTo(x + 10 + i, y + h); ctx.lineTo(x + 10 + i + T, y + h - T); ctx.lineTo(x + 4 + i + T, y + h - T); ctx.fill(); }
      ctx.restore(); ctx.globalAlpha = 1;
      ctx.fillStyle = col; ctx.fillRect(x + 4, y, 2, h); ctx.fillRect(x + T - 6, y, 2, h);
    }
    ctx.fillStyle = '#2c3a63'; ctx.fillRect(x + 2, y, 2, T); ctx.fillRect(x + T - 4, y, 2, T);
  }
  // lasers
  ctx.globalCompositeOperation = 'lighter';
  for (const l of s.lasers) {
    const x = l.tx * T, y = l.ty * T, col = C.ch[l.ch];
    if (l.on) {
      const fl = settings.reducedFlash ? 0.9 : 0.75 + Math.random() * 0.25;
      ctx.fillStyle = `rgba(255,61,127,${0.35 * fl})`;
      if (l.vertical) { ctx.fillRect(x + 10, y, 12, T); ctx.fillStyle = `rgba(255,220,235,${0.9 * fl})`; ctx.fillRect(x + 14.5, y, 3, T); }
      else { ctx.fillRect(x, y + 10, T, 12); ctx.fillStyle = `rgba(255,220,235,${0.9 * fl})`; ctx.fillRect(x, y + 14.5, T, 3); }
    } else {
      ctx.fillStyle = col; ctx.globalAlpha = 0.25;
      if (l.vertical) for (let yy = 0; yy < T; yy += 8) ctx.fillRect(x + 15, y + yy, 2, 3);
      else for (let xx = 0; xx < T; xx += 8) ctx.fillRect(x + xx, y + 15, 3, 2);
      ctx.globalAlpha = 1;
    }
  }
  ctx.globalCompositeOperation = 'source-over';
  // laser emitters at the beam ends
  for (const l of s.lasers) {
    if (!l.vertical) {
      ctx.fillStyle = l.on ? C.magenta : C.ch[l.ch];
      if (s.tileAt(l.tx - 1, l.ty) === '#') { rr(ctx, l.tx * T, l.ty * T + 6, 5, 20, 2); ctx.fill(); }
      if (s.tileAt(l.tx + 1, l.ty) === '#') { rr(ctx, l.tx * T + T - 5, l.ty * T + 6, 5, 20, 2); ctx.fill(); }
      continue;
    }
    const isTop = s.tileAt(l.tx, l.ty - 1) === '#', isBot = s.tileAt(l.tx, l.ty + 1) === '#';
    ctx.fillStyle = l.on ? C.magenta : C.ch[l.ch];
    if (isTop) { rr(ctx, l.tx * T + 6, l.ty * T, 20, 5, 2); ctx.fill(); }
    if (isBot) { rr(ctx, l.tx * T + 6, l.ty * T + T - 5, 20, 5, 2); ctx.fill(); }
  }

  projector(s);
  duetArt(ctx,s);
  drawMemory(ctx,s,settings.reducedFlash);
  drawTraces(ctx,s,settings.reducedFlash);
  // echoes
  for (let i = 0; i < s.takes.length; i++) {
    const e = s.echoPos(i);
    const pe = s.echoPos(i, Math.max(0, s.t - 1));
    const vx = e.x - pe.x, air = Math.abs(e.y - pe.y) > 0.01;
    if (!e.frozen) { ctx.globalCompositeOperation = 'lighter'; glow(ctx, e.x + BW / 2, e.y + BH / 2, 30, 'rgba(255,181,71,0.5)', 0.5); ctx.globalCompositeOperation = 'source-over'; }
    else { ctx.strokeStyle = 'rgba(255,181,71,0.5)'; ctx.lineWidth = 1; ctx.strokeRect(e.x - 1.5, e.y - 1.5, BW + 3, BH + 3); }
    if (s.rogue?.index===i) {ctx.strokeStyle="#ff5472";ctx.strokeRect(e.x,e.y,BW,BH);continue;}
    drawBot(ctx, e.x + BW / 2, e.y + BH, vx > 0.05 ? 1 : vx < -0.05 ? -1 : 1, e.f * 0.25, 0, time + i, { kind: e.frozen ? 'frozen' : 'echo', label: `T${i + 1}`, alpha: e.frozen ? 1 : 0.9 }, air);
  }

  // player
  const p = s.p;
  if (s.status !== 'dead') {
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, p.x + BW / 2, p.y + 12, 60, 'rgba(79,243,255,0.35)', 0.6);
    ctx.globalCompositeOperation = 'source-over';
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(p.x + BW / 2, p.y + BH, 11, 2.5, 0, 0, Math.PI * 2); ctx.fill();
    const won = s.status === 'won';
    drawBot(ctx, p.x + BW / 2, p.y + BH - (won ? Math.abs(Math.sin(time * 8)) * 4 : 0), p.facing, p.walk, p.squash, time, { kind: 'player' }, !p.onGround);
    if (s.def.tapes > s.takes.length && s.status === 'play' && Math.floor(time * 2) % 2 === 0) {
      ctx.fillStyle = '#ff3b3b'; ctx.beginPath(); ctx.arc(p.x + BW + 4, p.y - 2, 2.5, 0, Math.PI * 2); ctx.fill();
    }
  }
  drawThreat(s);
  if(scanning()) circuits(ctx,s);
  // particles
  ctx.globalCompositeOperation = 'lighter';
  for (const q of parts) { ctx.globalAlpha = Math.max(0, q.life / q.max); ctx.fillStyle = q.color; ctx.fillRect(q.x - q.size / 2, q.y - q.size / 2, q.size, q.size); }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  drawDebris();

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  renderTimeline(s);
  renderHud(s); lockHud(s);
}

function renderHud(s: Sim) {
  const pad = 22 * ui, y = 34 * ui;
  let left = pad + text(`${String(levelIndex + 1).padStart(2, '0')}`, pad, y, 26 * ui, C.cyan) + 14 * ui;
  left += text(s.def.name, left, y, 20 * ui, C.white, 'left', cw * 0.34) + 14 * ui;
  left += text(s.hasMemory?'◆':memories.has(s.def.name)?'✦':'◇',left,y,17*ui,memoryColor) + 20 * ui;
  // tapes
  const n = s.def.tapes;
  let x = cw - pad;
  body(`${(s.t / 60).toFixed(2)}s`, x, y, 20 * ui, SAND.dim, 'right', 112 * ui, STRONG);
  x -= 124 * ui;
  for (let i = n - 1; i >= 0; i--) {
    const used = i < s.takes.length;
    const w = 30 * ui, h = 20 * ui, bx = x - w, by = y - h / 2;
    rr(ctx, bx, by, w, h, 3 * ui);
    ctx.fillStyle = used ? 'rgba(255,181,71,0.85)' : 'rgba(255,181,71,0.12)'; ctx.fill();
    ctx.strokeStyle = C.amber; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = used ? '#3a2a10' : C.amber;
    ctx.beginPath(); ctx.arc(bx + w * 0.32, y, 3 * ui, 0, Math.PI * 2); ctx.arc(bx + w * 0.68, y, 3 * ui, 0, Math.PI * 2); ctx.fill();
    x -= w + 6 * ui;
  }
  if (n > 0) x -= body('TAPE', x - 6 * ui, y, small(14), C.amber, 'right', undefined, STRONG) + 20 * ui;
  const room = Math.max(40, x - left);
  if (n > s.takes.length && s.status === 'play') {
    const rec = body('REC', x, y, small(14), '#ff5b5b', 'right', room, STRONG);
    if (Math.floor(time * 2) % 2 === 0) { ctx.beginPath(); ctx.arc(x - rec - 9 * ui, y, 4 * ui, 0, Math.PI * 2); ctx.fill(); }
  } else if (n > 0 && s.takes.length >= n) body('OUT OF TAPE · Z undo · ENTER restart', x, y, small(14), SAND.dim, 'right', room);
  // hint / controls
  const hy = ch - 38 * ui, hs = small(17, 14);
  const hint = wrap(ctx, scanning()?fieldNote(s.def.name):s.def.hint, hs, cw - 40 * ui, 2, BODY);
  hint.forEach((row, i) => body(row, cw / 2, hy - 5 * ui - (hint.length - 1 - i) * hs * 1.3, hs, SAND.light, 'center'));
  if(scanning())body('SCAN   /   PAUSED     •     VIOLET MEMORY: RECORD OR CARRY TO EXIT     •     RELEASE H',cw/2,hy+22*ui,small(14,12),memoryColor,'center');
  else body(`${rehearsal?'PRACTICE   /   ':''}${s.phaseKit?(s.dashWait?'SHIFT recharging':'SHIFT dash')+'   ·   ':''}${s.keyCount?`CORES ${s.keys}/${s.keyCount}   ·   `:''}E pulse (or ↓) · R record · Z undo · ENTER rewind · H scan · ESC menu`, cw / 2, hy + 22 * ui, small(14, 12), SAND.dim, 'center');
  const duet=duetMessage(s);
  if (duet && !s.rogue && !scanning() && toastT<=0 && screen==='play') {
    ctx.fillStyle='#080e22ee';const dw=Math.min(cw-16,600*ui);ctx.fillRect(cw/2-dw/2,view.oy+9*ui,dw,26*ui);
    text(duet,cw/2,view.oy+22*ui,small(14),s.echoUntil>=s.t?C.cyan:C.amber,'center',dw-20*ui);
  }
  if (!scanning() && toastT > 0 && (s.status==='dead' || (!s.rogue && !s.lockTick))) {
    ctx.globalAlpha = Math.min(1, toastT * 2);
    text(toastText, cw / 2, view.oy + 30 * ui, 20 * ui, C.amber, 'center');
    ctx.globalAlpha = 1;
  }
  if (!scanning() && levelIntro > 0 && screen === 'play') {
    const a = Math.min(1, levelIntro);
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(5,8,18,0.55)'; ctx.fillRect(0, ch / 2 - 60 * ui, cw, 120 * ui);
    text(`${sectors[Math.floor(levelIndex/6)]}   //   ${levelIndex+1} OF ${LEVELS.length}`, cw / 2, ch / 2 - 22 * ui, 16 * ui, C.cyan, 'center');
    text(s.def.name, cw / 2, ch / 2 + 16 * ui, 44 * ui, C.white, 'center');
    ctx.globalAlpha = 1;
  }
}

function renderTitle() {
  const cx = cw / 2, t = titleLayout(cw, ch, ui), next = nextMission();
  scenery(4,0,0,cw,ch);
  // quiet the backdrop behind the words and buttons; the parade stays in the light between them
  const shade = ctx.createLinearGradient(0, 0, 0, ch);
  shade.addColorStop(0, 'rgba(19,10,38,0.5)'); shade.addColorStop(0.55, 'rgba(19,10,38,0.12)'); shade.addColorStop(1, 'rgba(19,10,38,0.86)');
  ctx.fillStyle = shade; ctx.fillRect(0, 0, cw, ch);
  if (t.scene) titleScene(cx, t.floor, t.scene);
  text('B L A C K O U T    /    3 6    M I S S I O N S', cx, t.kickY, t.kick, UV.soft, 'center', t.kickY < 64 ? cw - 2 * (t.credits.w + 24) : undefined); // beside Credits on short screens
  ctx.save();
  ctx.shadowColor = UV.line; ctx.shadowBlur = 24 * ui;
  text('TEACH MODE', cx, t.nameY, t.name, SAND.light, 'center');
  ctx.restore();
  body('Record a run. Your echo may turn on you.', cx, t.tagY, t.tag, SAND.text, 'center');
  button('PLAY', t.play, playFromTitle, true, { primary: true, emblem: true, detail: `${bestOf(next) ? 'Replay' : 'Next'}: mission ${next + 1} of ${LEVELS.length}, ${LEVELS[next].name}` });
  button('LEVELS', t.levels, goSelect);
  button('SETTINGS', t.settings, () => openSettings('title'));
  button('B  /  REHEARSE ANY MISSION', t.rehearse, rehearse);
  button('CREDITS', t.credits, openCredits, false, { quiet: true });
  body('SPACE  campaign   /   L  levels   /   M  music', cx, t.hintY, t.hint, SAND.dim, 'center');
}

/** Lamp cones, robot arms, belt, and the parade of SERVO and its echoes. */
function titleScene(cx: number, gy: number, sc: number) {
  ctx.save(); ctx.translate(cx, gy); ctx.scale(sc, sc);
  for (const lx of [-150, 0, 150]) {
    const g = ctx.createLinearGradient(0, -200, 0, 0);
    g.addColorStop(0, 'rgba(160,230,255,0.10)'); g.addColorStop(1, 'rgba(160,230,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(lx - 6, -200); ctx.lineTo(lx + 6, -200); ctx.lineTo(lx + 50, 0); ctx.lineTo(lx - 50, 0); ctx.fill();
  }
  for (const side of [-1, 1]) {
    const bx = side * 205, by = 8;
    const a1 = -Math.PI / 2 - side * (0.5 + Math.sin(time * 0.9 + side) * 0.18);
    const a2 = side * (1.6 + Math.sin(time * 1.3 + side * 2) * 0.25);
    const l1 = 70, l2 = 55;
    const ex = bx + Math.cos(a1) * l1, ey = by + Math.sin(a1) * l1;
    const hx = ex + Math.cos(a1 + a2) * l2, hy = ey + Math.sin(a1 + a2) * l2;
    ctx.strokeStyle = '#26345f'; ctx.lineCap = 'round';
    ctx.lineWidth = 12; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(hx, hy); ctx.stroke();
    ctx.fillStyle = '#33437a'; ctx.beginPath(); ctx.arc(bx, by, 10, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(ex, ey, 7, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = C.amber; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(hx - 4, hy); ctx.lineTo(hx - 6, hy + 7); ctx.moveTo(hx + 4, hy); ctx.lineTo(hx + 6, hy + 7); ctx.stroke();
    ctx.fillStyle = C.amber; ctx.globalAlpha = 0.5 + 0.5 * Math.sin(time * 3 + side); ctx.beginPath(); ctx.arc(bx, by, 2.5, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
  }
  // belt
  ctx.fillStyle = '#151c33'; ctx.fillRect(-180, 0, 360, 14);
  ctx.fillStyle = '#2c3a63'; ctx.fillRect(-180, 0, 360, 4);
  ctx.save(); ctx.beginPath(); ctx.rect(-180, 0, 360, 4); ctx.clip();
  ctx.fillStyle = C.amber; ctx.globalAlpha = 0.55;
  const off = (time * 40) % 12;
  for (let k = -186; k < 186; k += 12) { ctx.beginPath(); ctx.moveTo(k + off, 0); ctx.lineTo(k + off + 4, 2); ctx.lineTo(k + off, 4); ctx.lineTo(k + off + 2, 4); ctx.lineTo(k + off + 6, 2); ctx.lineTo(k + off + 2, 0); ctx.fill(); }
  ctx.restore(); ctx.globalAlpha = 1;
  ctx.fillStyle = '#3a4878'; for (let k = -170; k <= 170; k += 24) { ctx.beginPath(); ctx.arc(k, 9, 3, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = 'rgba(95,216,255,0.6)'; ctx.fillRect(-180, 0, 360, 1);
  for (let i = 3; i >= 0; i--) {
    const ph = time * 1.6 - i * 0.55;
    const bx = (1.5-i)*56 + 14*Math.sin(ph);
    const jump = Math.max(0, Math.sin(ph * 2)) * 18;
    const facing = i===0 && Math.sin(time*.85)<-.4 ? -1 : 1;
    if (i === 0) { ctx.globalCompositeOperation = 'lighter'; glow(ctx, bx, -14 - jump, 40, 'rgba(79,243,255,0.4)', 0.7); ctx.globalCompositeOperation = 'source-over'; }
    if(i===2) { drawRogue(ctx,bx-11,-jump-28, time*(settings.reducedFlash?10:60),false); continue; }
    drawBot(ctx, bx, -jump, facing, time * 6, 0, time, i === 0 ? { kind: 'player' } : { kind: 'echo', alpha: 0.9 - i * 0.11, label: `T${i}` }, jump > 0.5);
  }
  ctx.restore();
}

function renderSelect() {
  const b=boardLayout(cw,ch), u=b.s;
  const items = LEVELS.map((L,i)=>({name:L.name,sector:L.sector??0,locked:!rehearsal && i>=save.unlocked,
    gears:bestOf(i)?.gears??0,fragment:memories.has(L.name)}));
  ctx.fillStyle='#07030f';ctx.fillRect(0,0,cw,ch); // the board's lowest colour, for the strip below it on small screens
  selectRects=drawBoard(ctx,cw,b.h,items,selIndex,mouse,rehearsal);
  selectRects.forEach((r,i)=>{
    if(!items[i].locked)buttons.push({...r,act:()=>startLevel(i),label:`CARD ${i+1}`});
  });
  const k=items[selIndex].sector, count=sectorCount(k);
  const side=Math.max(8,26*u), room=b.back.x-side-12, size=Math.max(12,15*u);
  const note=wrap(ctx,count===6?transmissions[k]:`◆ ${count}/6   •   RESTORE TRANSMISSION`,size,room,2,BODY);
  note.forEach((row,i)=>body(row,side,b.footY+(i-(note.length-1)/2)*size*1.25,size,memoryColor,'left',room));
  button('BACK',b.back,()=>{screen='title';});
  if(cw>=560)body('ARROWS   /   ENTER   /   ESC',cw-side,b.footY,size,SAND.dim,'right',room);
}

function panel({ x, y, w, h }: Box) {
  ctx.fillStyle = 'rgba(3,6,14,0.6)'; ctx.fillRect(0, 0, cw, ch);
  rr(ctx, x, y, w, h, 14 * ui); ctx.fillStyle = UV.panel; ctx.fill();
  ctx.strokeStyle = UV.edge; ctx.lineWidth = 1.5; ctx.stroke();
}

function renderPause() {
  const items = pauseItems(), l = listLayout(cw, ch, ui, items.length, 380, false), room = l.items[0].w;
  panel(l.panel);
  const w = Math.min(unit(ctx, 'PAUSED') * l.title, room - l.title * 1.4), left = (cw - w - l.title * 1.4) / 2;
  icon(ctx, 'pause', left + l.title / 2, l.titleY, l.title, UV.line);
  text('PAUSED', left + l.title * 1.4, l.titleY, l.title, SAND.light, 'left', room - l.title * 1.4);
  items.forEach((it, i) => button(it.label, l.items[i], it.act, i === menuIndex, { list: true, icon: it.icon }));
}

function renderWon() {
  const l = wonLayout(cw, ch, ui), inner = l.inner, [legend, timeY, takesY, resultY] = l.lines;
  panel(l.panel);
  const r = lastResult;
  text(sim?.purged?'THREAT PURGED':'IRIS BREACHED', cw / 2, l.titleY, l.title, C.green, 'center', inner);
  for (let k = 0; k < 3; k++) {
    const appear = Math.min(1, Math.max(0, (wonTimer - k * 0.25) * 4));
    if (appear <= 0) continue;
    ctx.save(); ctx.translate(cw / 2 + (k - 1) * l.gear * 2.9, l.gearY); ctx.scale(appear, appear);
    ctx.fillStyle = k < r.gears ? C.amber : 'rgba(122,136,179,0.3)';
    gear(ctx, 0, 0, l.gear, 10, time * (k < r.gears ? 1 : 0)); ctx.fill('evenodd'); ctx.restore();
  }
  // what the gears are for (the time/takes lines below turn amber when their gear is earned)
  body('extraction   /   speed   /   tape economy', cw / 2, legend, small(14, 12), SAND.dim, 'center', inner);
  const d = LEVELS[levelIndex];
  body(`time ${r.time.toFixed(2)}s  (par ${d.parTime}s)`, cw / 2, timeY, small(17, 14), r.time <= d.parTime ? C.amber : SAND.text, 'center', inner, STRONG);
  body(`takes ${r.takes}  (par ${d.parTakes})`, cw / 2, takesY, small(17, 14), r.takes <= d.parTakes ? C.amber : SAND.text, 'center', inner, STRONG);
  const k=d.sector??0, count=sectorCount(k);
  const result = rehearsal ? 'REHEARSAL   /   NOTHING SAVED' : count===6 ? transmissions[k]
    : sim?.hasMemory ? `◆  MEMORY SAVED    /    ${count} OF 6` : memories.has(d.name) ? '◆  MEMORY RECOVERED' : '◇  FIND THE VIOLET MEMORY';
  body(result,cw/2,resultY,small(14,12),memoryColor,'center',inner);
  const last = levelIndex + 1 >= LEVELS.length;
  button(last ? 'FINISH' : 'NEXT', l.next, nextLevel, true, { primary: true, icon: 'step-forward', after: true, id: last ? 'FINISH ▶' : 'NEXT ▶' });
  button('RETRY', l.retry, () => startLevel(levelIndex), false, { icon: 'rotate-ccw' });
  if (reviewFailed) body('Review could not open in this browser.', cw / 2, l.review.y + l.review.h / 2, small(14, 12), SAND.text, 'center', inner);
  else if (lastRun) button('C  /  REVIEW RUN', l.review, openReview, false, { emblem: true });
  body(`ENTER ${last ? 'finish' : 'next'} · R retry · ESC levels`, cw / 2, l.hintY, l.hint, SAND.dim, 'center', inner);
}

// A light for each recovered tape, in mission order. The last one brings the echo back.
function homecoming(reunited: boolean) {
  const t=settings.reducedFlash ? 3 : Math.max(0,time-endingAt);
  const scale=Math.min(cw/620,ch/490,2.8);
  ctx.save(); ctx.translate(cw/2,ch*.226);ctx.scale(scale,scale);
  ctx.lineWidth=1;
  for(let i=0;i<LEVELS.length;i++) {
    const a=Math.PI*(i+.5)/LEVELS.length;
    const x=-224*Math.cos(a), y=-12-73*Math.sin(a);
    const on=memories.has(LEVELS[i].name);
    const h=on?3.5:2;
    if(on)glow(ctx,x,y,11,memoryColor,.29);
    ctx.save();ctx.translate(x,y);ctx.rotate(Math.PI/4);
    ctx.fillStyle=on?memoryColor:'#384765';ctx.fillRect(-h,-h,2*h,2*h);ctx.restore();
  }
  const progress=reunited ? 1-Math.pow(1-Math.min(1,t/1.7),3) : 0;
  const d=16+62*(1-progress),walk=t<1.7&&reunited?t*7:0;
  const bridge=ctx.createLinearGradient(-132,0,132,0);
  bridge.addColorStop(0,'#4ff3ff00');bridge.addColorStop(.4,C.cyan);
  bridge.addColorStop(.6,reunited?C.amber:'#384765');bridge.addColorStop(1,'#ffb54700');
  ctx.fillStyle=bridge;ctx.fillRect(-132,0,264,1.8);
  ctx.scale(1.5,1.5);
  drawBot(ctx,-d,0,1,walk,0,t,{kind:'player'});
  drawBot(ctx,d,0,-1,walk,0,t,{kind:reunited?'echo':'frozen',alpha:reunited?1:.42});
  if(reunited&&t>=1.7){
    ctx.fillStyle=C.cyan;ctx.fillRect(-6,-10,6,2);ctx.fillStyle=C.amber;ctx.fillRect(0,-10,6,2);
    glow(ctx,0,-9,8,C.white,.5);
    ctx.translate(0,-41+Math.sin(t*2));ctx.rotate(Math.PI/4);ctx.fillStyle=memoryColor;ctx.fillRect(-3,-3,6,6);
  }
  ctx.restore();
}
function renderEnd() {
  const total = Object.values(save.best).reduce((a, b) => a + b.gears, 0);
  const reunited=!rehearsal&&memories.size===LEVELS.length, l=endLayout(cw,ch,ui), room=cw-32;
  if(!rehearsal)homecoming(reunited);
  ctx.save(); ctx.shadowColor = C.green; ctx.shadowBlur = 26 * ui;
  text(reunited?'ALL ECHOES HOME':'BLACKOUT ENDED', cw / 2, ch * 0.32, 56 * ui, SAND.light, 'center'); ctx.restore();
  para(`${rehearsal?"Rehearsal complete.":"SERVO restored the grid."} ${total} / ${LEVELS.length * 3} gears.`, ch * 0.42, small(20, 14), C.amber, room);
  if(!rehearsal)para(reunited?'The last echo takes your hand. Nobody gets left on tape.':`◆ ${memories.size} / ${LEVELS.length}   ·   Restore every memory to bring the echoes home.`,ch*.48,small(17,12),memoryColor,room);
  body('Made for OpenGame Game Jam #1 by Shiva Karri', cw / 2, ch * 0.555, small(16, 12), SAND.text, 'center');
  para('World art and sound are procedural. Icons and fonts are listed in Credits.', ch * 0.605, small(14, 12), SAND.dim, room);
  button('LEVELS', l.levels, goSelect, true, { primary: true });
  button('CREDITS', l.credits, openCredits);
  body('ENTER levels', cw / 2, l.hintY, l.hint, SAND.dim, 'center');
}


// ---------- depth layer between back wall and walls ----------
function midLayer(s: Sim, W: number, H: number) {
  const px = (s.p.x - W / 2) * -0.04, py = (s.p.y - H / 2) * -0.03;
  const seed = levelIndex * 97 + 13;
  const r = (k: number) => { const v = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
  ctx.save(); ctx.translate(px, py);
  // far robot arms
  for (let i = 0; i < 3; i++) {
    const bx = W * (0.15 + i * 0.35 + r(i) * 0.1), by = H - T * 1.2;
    const a1 = -1.2 + Math.sin(time * 0.4 + i * 2) * 0.35, a2 = 1.1 + Math.sin(time * 0.55 + i) * 0.5;
    const l1 = T * (3.2 + r(i + 5)), l2 = T * (2.4 + r(i + 9));
    const ex = bx + Math.cos(a1) * l1, ey = by + Math.sin(a1) * l1;
    const hx = ex + Math.cos(a1 + a2) * l2, hy = ey + Math.sin(a1 + a2) * l2;
    ctx.strokeStyle = 'rgba(28,40,78,0.5)'; ctx.lineCap = 'round';
    ctx.lineWidth = 16; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.lineWidth = 11; ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(hx, hy); ctx.stroke();
    ctx.fillStyle = 'rgba(36,50,94,0.6)';
    ctx.beginPath(); ctx.arc(bx, by, 13, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(ex, ey, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(79,243,255,0.25)'; ctx.beginPath(); ctx.arc(hx, hy, 3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(28,40,78,0.55)'; ctx.fillRect(bx - 20, by + 8, 40, 14);
  }
  ctx.restore();
  // dust motes drifting through the lamp light
  ctx.fillStyle = 'rgba(180,230,255,0.25)';
  for (let i = 0; i < 36; i++) {
    const x = ((r(i + 20) * W + time * (6 + r(i) * 8)) % W), y = (r(i + 40) * H + Math.sin(time * 0.7 + i) * 10 + H) % H;
    const sz = 0.8 + r(i + 60) * 1.4;
    ctx.globalAlpha = 0.3 + 0.3 * Math.sin(time + i);
    ctx.fillRect(x + px * 2, y, sz, sz);
  }
  ctx.globalAlpha = 1;
}

// ---------- belts, timer buttons, lifts ----------
function dynamicProps(s: Sim) {
  // conveyor chevrons
  for (let ty = 0; ty < s.rows; ty++) for (let tx = 0; tx < s.cols; tx++) {
    const c = s.grid[ty][tx];
    if (c !== '<' && c !== '>') continue;
    const dir = c === '>' ? 1 : -1, x = tx * T, y = ty * T;
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, T, 6); ctx.clip();
    ctx.fillStyle = '#2c3a63'; ctx.fillRect(x, y, T, 6);
    ctx.fillStyle = C.amber; ctx.globalAlpha = 0.7;
    const off = ((time * 90 * dir) % 16 + 16) % 16;
    for (let k = -16; k < T + 16; k += 16) {
      const cx0 = x + k + off;
      ctx.beginPath();
      if (dir > 0) { ctx.moveTo(cx0, y); ctx.lineTo(cx0 + 5, y + 3); ctx.lineTo(cx0, y + 6); ctx.lineTo(cx0 + 3, y + 6); ctx.lineTo(cx0 + 8, y + 3); ctx.lineTo(cx0 + 3, y); }
      else { ctx.moveTo(cx0 + 8, y); ctx.lineTo(cx0 + 3, y + 3); ctx.lineTo(cx0 + 8, y + 6); ctx.lineTo(cx0 + 5, y + 6); ctx.lineTo(cx0, y + 3); ctx.lineTo(cx0 + 5, y); }
      ctx.fill();
    }
    ctx.restore(); ctx.globalAlpha = 1;
    ctx.fillStyle = C.rim; ctx.globalAlpha = 0.6; ctx.fillRect(x, y, T, 1); ctx.globalAlpha = 1;
  }
  // timer buttons
  const tmax = s.def.timer ?? 150;
  for (const p of s.plates) {
    if (!p.timer) continue;
    const col = C.ch[p.ch], cx0 = p.x + p.w / 2, active = s.timers[p.ch] > 0;
    ctx.fillStyle = '#2c3a63'; rr(ctx, p.x - 3, p.y + 3, p.w + 6, 4, 2); ctx.fill();
    ctx.fillStyle = col; ctx.globalAlpha = p.pressed ? 1 : 0.8;
    ctx.beginPath(); ctx.ellipse(cx0, p.y + (p.pressed ? 4 : 3), p.w / 2, p.pressed ? 2 : 5, 0, Math.PI, 0); ctx.fill(); ctx.globalAlpha = 1;
    // clock face above the button
    ctx.strokeStyle = col; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(cx0, p.y - 12, 6, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx0, p.y - 12); ctx.lineTo(cx0, p.y - 16); ctx.moveTo(cx0, p.y - 12); ctx.lineTo(cx0 + 3, p.y - 12); ctx.stroke();
    if (active) { ctx.globalCompositeOperation = 'lighter'; glow(ctx, cx0, p.y, 24, col, 0.6); ctx.globalCompositeOperation = 'source-over'; }
  }
  // countdown rings over doors of an active timer channel
  for (let c = 0; c < 2; c++) {
    if (s.timers[c] <= 0) continue;
    const cols = new Set<number>(); const tops = new Map<number, number>();
    for (const d of s.doors) if (d.ch === c) { cols.add(d.tx); tops.set(d.tx, Math.max(tops.get(d.tx) ?? -1, d.ty)); }
    for (const tx of cols) {
      const x = tx * T + T / 2, y = (tops.get(tx)! + 1) * T - T * 2.2;
      const f = s.timers[c] / tmax;
      ctx.fillStyle = 'rgba(5,8,18,0.7)'; ctx.beginPath(); ctx.arc(x, y, 11, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = f < 0.35 && Math.floor(time * 8) % 2 ? C.magenta : C.ch[c]; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(x, y, 9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * f); ctx.stroke();
      text((s.timers[c] / 60).toFixed(1), x, y + 0.5, 8, C.white, 'center', 15);
    }
  }
  // lifts
  for (const l of s.lifts) {
    const powered = l.ch < 0 || s.channels[l.ch];
    const col = l.ch < 0 ? C.cyan : C.ch[l.ch];
    ctx.strokeStyle = 'rgba(140,160,210,0.35)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(l.x + 6, l.y); ctx.lineTo(l.x + 6, Math.min(l.y0, l.y1) - 22); ctx.moveTo(l.x + l.w - 6, l.y); ctx.lineTo(l.x + l.w - 6, Math.min(l.y0, l.y1) - 22); ctx.stroke();
    ctx.fillStyle = '#2c3a63'; rr(ctx, l.x, l.y, l.w, l.h, 3); ctx.fill();
    ctx.save(); rr(ctx, l.x, l.y + 3, l.w, l.h - 3, 2); ctx.clip();
    ctx.fillStyle = '#ffb547'; ctx.globalAlpha = 0.55;
    for (let k = -10; k < l.w + 10; k += 10) { ctx.beginPath(); ctx.moveTo(l.x + k, l.y + l.h); ctx.lineTo(l.x + k + 5, l.y + l.h); ctx.lineTo(l.x + k + 10, l.y + 3); ctx.lineTo(l.x + k + 5, l.y + 3); ctx.fill(); }
    ctx.restore(); ctx.globalAlpha = 1;
    ctx.fillStyle = C.rim; ctx.fillRect(l.x, l.y, l.w, 1.5);
    ctx.fillStyle = powered ? col : '#3a4466';
    ctx.fillRect(l.x + l.w / 2 - 6, l.y + l.h - 2, 12, 2);
    if (powered) { ctx.globalCompositeOperation = 'lighter'; glow(ctx, l.x + l.w / 2, l.y + l.h, 26, col, 0.35); ctx.globalCompositeOperation = 'source-over'; }
  }
}

// ---------- death debris: SERVO falls apart ----------
interface Bit { x: number; y: number; vx: number; vy: number; r: number; vr: number; kind: number; life: number; }
const bits: Bit[] = [];
function spawnDebris(x: number, y: number) {
  for (let k = 0; k < 7; k++) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4, v = 3 + Math.random() * 3.5;
    bits.push({ x, y: y - 6, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1.5, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.5, kind: k, life: 1.4 });
  }
  for (let i = 0; i < 10; i++) parts.push({ x, y, vx: (Math.random() - 0.5) * 1.2, vy: -0.4 - Math.random() * 0.8, life: 0.9, max: 0.9, size: 5 + Math.random() * 5, color: 'rgba(120,130,160,0.35)', grav: -0.01 });
}
function updateDebris() {
  for (let i = bits.length - 1; i >= 0; i--) {
    const b = bits[i];
    b.vy += 0.35; b.x += b.vx; b.y += b.vy; b.r += b.vr; b.life -= DT;
    if (sim && sim.solidAt(Math.floor(b.x / T), Math.floor((b.y + 3) / T)) && b.vy > 0) { b.y = Math.floor((b.y + 3) / T) * T - 3; b.vy *= -0.45; b.vx *= 0.7; b.vr *= 0.6; }
    if (b.life <= 0) bits.splice(i, 1);
  }
}
function drawDebris() {
  for (const b of bits) {
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.r); ctx.globalAlpha = Math.min(1, b.life * 2);
    switch (b.kind) {
      case 0: ctx.fillStyle = '#0b1226'; rr(ctx, -8, -5, 16, 10, 3); ctx.fill(); ctx.fillStyle = C.cyan; ctx.beginPath(); ctx.arc(2, 0, 2.5, 0, Math.PI * 2); ctx.fill(); break;
      case 1: ctx.fillStyle = '#c9d5f2'; rr(ctx, -9, -6, 18, 12, 4); ctx.fill(); break;
      case 2: case 3: ctx.fillStyle = '#8a98c4'; ctx.fillRect(-2.5, -3, 5, 6); break;
      case 4: ctx.fillStyle = C.magenta; ctx.beginPath(); ctx.arc(0, 0, 2.6, 0, Math.PI * 2); ctx.fill(); break;
      default: ctx.fillStyle = '#6f7fae'; ctx.beginPath(); ctx.moveTo(-3, -2); ctx.lineTo(3, -3); ctx.lineTo(1, 3); ctx.fill();
    }
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

// ---------- settings screen ----------
function renderSettings() {
  const items = settingItems(), l = listLayout(cw, ch, ui, items.length, 640, true);
  panel(l.panel);
  text('SETTINGS', cw / 2, l.titleY, l.title, SAND.light, 'center', l.items[0].w);
  items.forEach((it, i) => {
    const { x: bx, y: by, w: bw, h: bh } = l.items[i];
    if (!it.value) { button(it.label, l.items[i], () => it.adj(1), i === setIndex); return; }
    const hover = mouse.x >= bx && mouse.x <= bx + bw && mouse.y >= by && mouse.y <= by + bh;
    const on = hover || i === setIndex;
    rr(ctx, bx, by, bw, bh, 8 * ui);
    ctx.fillStyle = on ? UV.on : UV.off; ctx.fill();
    ctx.strokeStyle = on ? UV.pale : UV.edge; ctx.lineWidth = 1.5; ctx.stroke();
    // label on the left, then  < value >  with the split between minus and plus exactly on the value
    const size = small(17, 14), mid = by + bh / 2, pad = Math.max(12, 18 * ui), reach = Math.max(46, 58 * ui), split = bx + bw - pad - reach;
    body(it.label, bx + pad, mid, size, on ? '#ffffff' : SAND.text, 'left', split - reach - bx - pad * 2);
    body(it.value, split, mid, size, C.amber, 'center', reach * 2 - 40, STRONG);
    icon(ctx, 'play', split - reach + 7, mid, 14, on ? '#ffffff' : UV.soft, true);
    icon(ctx, 'play', split + reach - 7, mid, 14, on ? '#ffffff' : UV.soft);
    buttons.push({ x: bx, y: by, w: split - bx, h: bh, act: () => { setIndex = i; it.adj(-1); }, label: `${it.label} -` });
    buttons.push({ x: split, y: by, w: bx + bw - split, h: bh, act: () => { setIndex = i; it.adj(1); }, label: `${it.label} +` });
  });
  body('←/→ change · ↑/↓ select · ESC back', cw / 2, l.hintY, l.hint, SAND.dim, 'center', l.items[0].w);
}

// ---------- take timeline under the HUD ----------
function renderTimeline(s: Sim) {
  if (!s.def.tapes) return;
  const W = s.cols * T * view.s, x0 = view.ox, y0 = view.oy - 12 * ui;
  const maxLen = Math.max(s.t, ...s.takes.map((t) => t.len), 60);
  s.takes.forEach((tk, i) => {
    const yy = y0 - i * 4 * ui;
    ctx.fillStyle = 'rgba(255,181,71,0.18)'; ctx.fillRect(x0, yy, W, 2.5 * ui);
    ctx.fillStyle = C.amber; ctx.fillRect(x0, yy, W * Math.min(s.t, tk.len) / maxLen, 2.5 * ui);
    ctx.fillStyle = '#ffe2b0'; ctx.fillRect(x0 + W * tk.len / maxLen - 1, yy - 1, 2, 4.5 * ui);
  });
  ctx.fillStyle = C.cyan; ctx.fillRect(x0 + W * s.t / maxLen - 1, y0 - Math.max(0, s.takes.length - 1) * 4 * ui - 3, 2, (s.takes.length * 4 + 4) * ui);
}

// ---------- OpenGame host integration (optional; no-op when not hosted) ----------
interface OGLike { init?: () => Promise<unknown>; ready?: () => void; onPause?: (cb: (p: boolean) => void) => void; audio?: { onHostMute?: (cb: (m: boolean) => void) => void }; }
function og(): OGLike | undefined { try { return (window as unknown as { OpenGame?: { og?: OGLike } }).OpenGame?.og; } catch { return undefined; } }
try {
  const o = og();
  o?.init?.()?.catch?.(() => { /* hosted services unavailable */ });
  o?.onPause?.((paused) => { if (paused && screen === 'play') { screen = 'pause'; menuIndex = 0; } });
  o?.audio?.onHostMute?.((m) => setHostMuted(m));
} catch { /* not hosted */ }
requestAnimationFrame(() => requestAnimationFrame(() => { try { og()?.ready?.(); } catch { /* not hosted */ } }));

// test hook for the smoke test (read-only state + level jump)
(window as unknown as Record<string, unknown>).__teach = {
  get screen() { return screen; },
  get sim() { return sim; },
  startLevel,
  play(i: number, ops: Op[], intro = 0) { startLevel(i,1); levelIntro = intro; playback = { ops, i: 0 }; },
  get playing() { return !!playback; },
  get progress() { return playback ? playback.i : 1e9; },
  levelIndexOf(n: string) { return LEVELS.findIndex((l) => l.name === n); },
  get levelCount() { return LEVELS.length; },
  get selectRects() { return selectRects; },
  get unlocked() { return save.unlocked; },
  get held() { return [...held]; },
  get timerTicks() { return timerTicks; },
  get intro() { return levelIntro; },
  get toast() { return toastT > 0 ? toastText : ''; },
  get buttons() { return buttons.map((b) => ({ x: b.x, y: b.y, w: b.w, h: b.h, label: b.label ?? '' })); },
  get settings() { return { ...settings }; },
  get best() { return JSON.parse(JSON.stringify(save.best)); },
  get counts() { return { parts: parts.length, bits: bits.length, takes: sim?.takes.length ?? 0 }; },
  get run() { return lastRun; },
  get canvas() { return { w: cv.width, h: cv.height, cw, ch, dpr }; },
};

requestAnimationFrame((n) => { last = n; frame(n); });
