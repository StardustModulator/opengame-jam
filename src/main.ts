import { LEVELS } from './levels';
import { Sim, T, BW, BH, type SimEvent } from './sim';
import { C, rr, glow, gear, drawBot, renderTiles } from './draw';
import { initAudio, sfx, toggleMusic, isMusicOn } from './audio';

// ---------- canvas & sizing ----------
const cv = document.getElementById('game') as HTMLCanvasElement;
const ctx = cv.getContext('2d')!;
let dpr = 1, cw = 0, ch = 0;
let view = { s: 1, ox: 0, oy: 0 };
let tileCache: HTMLCanvasElement | null = null;
let tileCacheKey = '';
function resize() {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  cw = window.innerWidth; ch = window.innerHeight;
  cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
  tileCacheKey = '';
}
window.addEventListener('resize', resize);
resize();

// ---------- save ----------
interface Best { gears: number; time: number; takes: number; }
interface Save { unlocked: number; best: Record<number, Best>; }
let save: Save = { unlocked: 1, best: {} };
try { const raw = localStorage.getItem('teachmode.save.v1'); if (raw) save = { ...save, ...JSON.parse(raw) }; } catch { /* storage may be blocked */ }
const persist = () => { try { localStorage.setItem('teachmode.save.v1', JSON.stringify(save)); } catch { /* ignore */ } };

// ---------- input ----------
const held = new Set<string>();
let jumpQueued = false;
type Screen = 'title' | 'select' | 'play' | 'pause' | 'won' | 'end';
let screen: Screen = 'title';
let selIndex = 0, menuIndex = 0;
let mouse = { x: -1, y: -1 };
interface Btn { x: number; y: number; w: number; h: number; act: () => void; }
let buttons: Btn[] = [];

const JUMP = ['Space', 'KeyW', 'ArrowUp'];
window.addEventListener('keydown', (e) => {
  initAudio();
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  held.add(e.code);
  onKey(e.code);
});
window.addEventListener('keyup', (e) => held.delete(e.code));
window.addEventListener('blur', () => held.clear());
cv.addEventListener('mousemove', (e) => { mouse = { x: e.clientX, y: e.clientY }; });
cv.addEventListener('mousedown', (e) => {
  initAudio(); cv.focus();
  for (const b of buttons) if (e.clientX >= b.x && e.clientX <= b.x + b.w && e.clientY >= b.y && e.clientY <= b.y + b.h) { sfx.ui(); b.act(); return; }
  if (screen === 'title') goSelect();
});

function onKey(code: string) {
  if (code === 'KeyM') { toggleMusic(); return; }
  if (screen === 'title') {
    if (code === 'Space' || code === 'Enter') { sfx.boot(); startLevel(Math.min(save.unlocked, LEVELS.length) - 1 >= 0 && !save.best[0] ? 0 : -1); }
    else if (code === 'KeyL' || code === 'Tab') goSelect();
    return;
  }
  if (screen === 'select') {
    const n = LEVELS.length;
    if (code === 'ArrowRight' || code === 'KeyD') selIndex = (selIndex + 1) % n;
    else if (code === 'ArrowLeft' || code === 'KeyA') selIndex = (selIndex + n - 1) % n;
    else if (code === 'ArrowDown' || code === 'KeyS') selIndex = Math.min(n - 1, selIndex + 5);
    else if (code === 'ArrowUp' || code === 'KeyW') selIndex = Math.max(0, selIndex - 5);
    else if (code === 'Enter' || code === 'Space') { if (selIndex < save.unlocked) startLevel(selIndex); else sfx.deny(); return; }
    else if (code === 'Escape') { screen = 'title'; return; }
    else return;
    sfx.ui();
    return;
  }
  if (screen === 'pause') {
    if (code === 'Escape') screen = 'play';
    else if (code === 'ArrowDown' || code === 'KeyS') { menuIndex = (menuIndex + 1) % 4; sfx.ui(); }
    else if (code === 'ArrowUp' || code === 'KeyW') { menuIndex = (menuIndex + 3) % 4; sfx.ui(); }
    else if (code === 'Enter' || code === 'Space') pauseItems()[menuIndex].act();
    return;
  }
  if (screen === 'won') {
    if (code === 'Enter' || code === 'Space') nextLevel();
    else if (code === 'KeyR' || code === 'Backspace') startLevel(levelIndex);
    else if (code === 'Escape') goSelect();
    return;
  }
  if (screen === 'end') { if (code === 'Enter' || code === 'Space' || code === 'Escape') goSelect(); return; }
  if (screen === 'play' && sim) {
    if (JUMP.includes(code)) jumpQueued = true;
    else if (code === 'KeyR') {
      if (sim.commitTake()) { sfx.commit(); flash = 1; shake = Math.max(shake, 4); toast(`TAKE ${sim.takes.length} RECORDED`); }
      else { sfx.deny(); toast(sim.def.tapes === 0 ? 'NO TAPE IN THIS LEVEL' : sim.takes.length >= sim.def.tapes ? 'OUT OF TAPE — Z TO UNDO' : 'MOVE FIRST, THEN RECORD'); }
    } else if (code === 'KeyZ' || code === 'Backspace') { if (sim.undoTake()) { sfx.undo(); toast('TAKE ERASED'); } else sfx.deny(); }
    else if (code === 'Enter') { sim.restart(); sfx.ui(); }
    else if (code === 'Escape' || code === 'KeyP') { screen = 'pause'; menuIndex = 0; }
  }
}

// ---------- game state ----------
let sim: Sim | null = null;
let levelIndex = 0;
let time = 0, shake = 0, flash = 0, levelIntro = 0, wonTimer = 0;
let toastText = '', toastT = 0;
let lastResult: Best & { newBest: boolean } = { gears: 0, time: 0, takes: 0, newBest: false };
const toast = (s: string) => { toastText = s; toastT = 1.6; };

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

function startLevel(i: number) {
  if (i < 0) { goSelect(); return; }
  levelIndex = i; sim = new Sim(LEVELS[i]);
  screen = 'play'; levelIntro = 2.2; tileCacheKey = ''; parts.length = 0;
  jumpQueued = false;
}
function goSelect() { screen = 'select'; selIndex = Math.min(save.unlocked - 1, LEVELS.length - 1); }
function nextLevel() { if (levelIndex + 1 < LEVELS.length) startLevel(levelIndex + 1); else screen = 'end'; }
function pauseItems() {
  return [
    { label: 'RESUME', act: () => { screen = 'play'; } },
    { label: 'RESTART LEVEL', act: () => startLevel(levelIndex) },
    { label: 'LEVEL SELECT', act: () => goSelect() },
    { label: `MUSIC: ${isMusicOn() ? 'ON' : 'OFF'}`, act: () => { toggleMusic(); } },
  ];
}

function handleEvents(evs: SimEvent[]) {
  for (const e of evs) {
    switch (e.k) {
      case 'jump': sfx.jump(); burst(e.x, e.y, 6, '#9fb0d9', 1.6, 0.05, 2, true); break;
      case 'land': sfx.land(e.v); burst(e.x, e.y, Math.round(e.v), '#9fb0d9', 1.4, 0.04, 2, true); if (e.v > 8) shake = Math.max(shake, 2); break;
      case 'die': sfx.die(); shake = 9; burst(e.x, e.y, 34, e.cause === 'laser' ? C.magenta : '#ffd1e0', 4.5, 0.18, 3); burst(e.x, e.y, 14, C.cyan, 3, 0.25, 2); break;
      case 'plate': sfx.plate(e.on); burst(e.x, e.y, 6, C.white, 1.2, 0.05, 1.5, true); break;
      case 'door': sfx.door(e.open); break;
      case 'freeze': break;
      case 'win': onWin(e.x, e.y); break;
    }
  }
}

function onWin(x: number, y: number) {
  if (!sim) return;
  sfx.win(); burst(x, y, 50, C.green, 4, 0.08, 3, true); shake = 4;
  const secs = sim.t / 60, takes = sim.takes.length;
  const gears = 1 + (takes <= sim.def.parTakes ? 1 : 0) + (secs <= sim.def.parTime ? 1 : 0);
  const prev = save.best[levelIndex];
  const newBest = !prev || gears > prev.gears || (gears === prev.gears && secs < prev.time);
  if (newBest) save.best[levelIndex] = { gears: Math.max(gears, prev?.gears ?? 0), time: prev ? Math.min(prev.time, secs) : secs, takes: prev ? Math.min(prev.takes, takes) : takes };
  save.unlocked = Math.max(save.unlocked, Math.min(LEVELS.length, levelIndex + 2));
  persist();
  lastResult = { gears, time: secs, takes, newBest };
  wonTimer = 0;
  setTimeout(() => { if (sim?.status === 'won' && screen === 'play') screen = 'won'; }, 700);
}

// ---------- update ----------
const DT = 1 / 60;
let acc = 0, last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  acc += dt; time += dt;
  while (acc >= DT) { tick(); acc -= DT; }
  render();
  requestAnimationFrame(frame);
}
function tick() {
  if (screen === 'play' && sim) {
    const inp = {
      left: held.has('ArrowLeft') || held.has('KeyA'), right: held.has('ArrowRight') || held.has('KeyD'),
      jumpHeld: JUMP.some((k) => held.has(k)), jumpPressed: jumpQueued,
    };
    jumpQueued = false;
    const prevWalk = sim.p.walk;
    sim.step(inp);
    if (sim.p.onGround && Math.floor(sim.p.walk / Math.PI) !== Math.floor(prevWalk / Math.PI)) sfx.step();
    handleEvents(sim.events);
    if (sim.status === 'play') for (let i = 0; i < sim.takes.length; i++) {
      if (sim.t === sim.takes[i].len - 1) {
        const e = sim.echoPos(i);
        sfx.freeze(); ring(e.x + BW / 2, e.y + BH / 2, C.amber);
      }
    }
    if (levelIntro > 0) levelIntro -= DT;
  }
  if (screen === 'won') wonTimer += DT;
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]; p.x += p.vx; p.y += p.vy; p.vy += p.grav; p.vx *= 0.97; p.life -= DT;
    if (p.life <= 0) parts.splice(i, 1);
  }
  shake *= 0.85; flash *= 0.88; if (toastT > 0) toastT -= DT;
}

// ---------- render ----------
const MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';
const SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
let ui = 1;

function background() {
  const g = ctx.createLinearGradient(0, 0, 0, ch);
  g.addColorStop(0, '#0b1330'); g.addColorStop(1, C.bg0);
  ctx.fillStyle = g; ctx.fillRect(0, 0, cw, ch);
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
  ui = Math.max(0.7, Math.min(1.8, Math.min(cw / 1500, ch / 860)));
  buttons = [];
  background();
  if ((screen === 'play' || screen === 'pause' || screen === 'won') && sim) renderLevel(sim);
  if (screen === 'title') renderTitle();
  else if (screen === 'select') renderSelect();
  else if (screen === 'pause') renderPause();
  else if (screen === 'won') renderWon();
  else if (screen === 'end') renderEnd();
  // vignette + scanlines over everything
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const v = ctx.createRadialGradient(cw / 2, ch / 2, Math.min(cw, ch) * 0.35, cw / 2, ch / 2, Math.max(cw, ch) * 0.75);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, cw, ch);
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  for (let y = 0; y < ch; y += 3) ctx.fillRect(0, y, cw, 1);
  if (flash > 0.02) { ctx.fillStyle = `rgba(255,190,110,${flash * 0.35})`; ctx.fillRect(0, 0, cw, ch); }
}

function text(s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'left', font = MONO, weight = 'bold') {
  ctx.font = `${weight} ${Math.round(size)}px ${font}`; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = color; ctx.fillText(s, x, y);
}
function button(label: string, x: number, y: number, w: number, h: number, act: () => void, active = false) {
  const hover = mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
  const on = hover || active;
  rr(ctx, x, y, w, h, 8 * ui);
  ctx.fillStyle = on ? 'rgba(79,243,255,0.16)' : 'rgba(20,30,60,0.75)'; ctx.fill();
  ctx.strokeStyle = on ? C.cyan : 'rgba(79,243,255,0.35)'; ctx.lineWidth = 1.5; ctx.stroke();
  text(label, x + w / 2, y + h / 2 + 1, 16 * ui, on ? C.white : C.dim, 'center');
  buttons.push({ x, y, w, h, act });
}

function renderLevel(s: Sim) {
  const W = s.cols * T, H = s.rows * T;
  const top = 64 * ui, bottom = 64 * ui;
  const sc = Math.min((cw - 24 * ui) / W, (ch - top - bottom) / H);
  view = { s: sc, ox: (cw - W * sc) / 2, oy: top + (ch - top - bottom - H * sc) / 2 };
  const key = `${levelIndex}:${sc.toFixed(4)}:${dpr}`;
  if (key !== tileCacheKey) { tileCache = renderTiles(s, sc * dpr, `TEST ${String(levelIndex + 1).padStart(2, '0')}`); tileCacheKey = key; }
  const shx = (Math.random() - 0.5) * shake, shy = (Math.random() - 0.5) * shake;
  // frame glow behind level
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.save(); ctx.shadowColor = 'rgba(79,243,255,0.25)'; ctx.shadowBlur = 30 * ui;
  ctx.fillStyle = '#05080f'; ctx.fillRect(view.ox - 3, view.oy - 3, W * sc + 6, H * sc + 6); ctx.restore();
  ctx.drawImage(tileCache!, Math.round((view.ox + shx) * dpr) / dpr, Math.round((view.oy + shy) * dpr) / dpr, W * sc, H * sc);
  ctx.setTransform(dpr * sc, 0, 0, dpr * sc, dpr * (view.ox + shx), dpr * (view.oy + shy));

  // exit dock
  const ex = s.exit.x + s.exit.w / 2, ey = s.exit.y + s.exit.h;
  const pulse = 0.6 + Math.sin(time * 4) * 0.25;
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, ex, ey - 10, 46, 'rgba(125,255,155,0.55)', pulse);
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#1c3b2c'; rr(ctx, ex - 18, ey - 6, 36, 6, 2); ctx.fill();
  ctx.fillStyle = C.green; ctx.fillRect(ex - 14, ey - 6, 28, 2);
  for (let i = 0; i < 3; i++) {
    const yy = ey - 8 - ((time * 30 + i * 12) % 36);
    ctx.globalAlpha = 1 - (ey - yy) / 44; ctx.fillRect(ex - 12, yy, 24, 1.5); ctx.globalAlpha = 1;
  }
  ctx.strokeStyle = 'rgba(125,255,155,0.55)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(ex - 18, ey - 4); ctx.lineTo(ex - 18, ey - 40); ctx.quadraticCurveTo(ex, ey - 54, ex + 18, ey - 40); ctx.lineTo(ex + 18, ey - 4); ctx.stroke();
  ctx.font = 'bold 7px ui-monospace, Menlo, monospace'; ctx.textAlign = 'center'; ctx.fillStyle = C.green; ctx.fillText('DOCK', ex, ey - 56);
  ctx.strokeStyle = C.green; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(ex - 6, ey - 30); ctx.lineTo(ex + 2, ey - 38); ctx.lineTo(ex - 1, ey - 32); ctx.lineTo(ex + 6, ey - 40); ctx.stroke();

  // plates
  for (const p of s.plates) {
    const col = C.ch[p.ch];
    ctx.fillStyle = '#121a31'; ctx.fillRect(p.x - 2, p.y + 3, p.w + 4, 4);
    ctx.fillStyle = col; ctx.globalAlpha = p.pressed ? 1 : 0.55;
    ctx.fillRect(p.x, p.y + (p.pressed ? 3 : 0), p.w, p.pressed ? 2 : 4); ctx.globalAlpha = 1;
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
      const fl = 0.75 + Math.random() * 0.25;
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
    if (!l.vertical) continue;
    const isTop = s.tileAt(l.tx, l.ty - 1) === '#', isBot = s.tileAt(l.tx, l.ty + 1) === '#';
    ctx.fillStyle = l.on ? C.magenta : C.ch[l.ch];
    if (isTop) { rr(ctx, l.tx * T + 6, l.ty * T, 20, 5, 2); ctx.fill(); }
    if (isBot) { rr(ctx, l.tx * T + 6, l.ty * T + T - 5, 20, 5, 2); ctx.fill(); }
  }

  // echoes
  for (let i = 0; i < s.takes.length; i++) {
    const e = s.echoPos(i);
    const pe = s.echoPos(i, Math.max(0, s.t - 1));
    const vx = e.x - pe.x, air = Math.abs(e.y - pe.y) > 0.01;
    const tk = s.takes[i];
    // trail of the replay path
    ctx.strokeStyle = 'rgba(255,181,71,0.12)'; ctx.lineWidth = 2; ctx.setLineDash([2, 5]);
    ctx.beginPath();
    for (let f = 0; f < tk.len; f += 4) { const px = tk.xs[f] + BW / 2, py = tk.ys[f] + BH / 2; if (f === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
    ctx.stroke(); ctx.setLineDash([]);
    if (!e.frozen) { ctx.globalCompositeOperation = 'lighter'; glow(ctx, e.x + BW / 2, e.y + BH / 2, 30, 'rgba(255,181,71,0.5)', 0.5); ctx.globalCompositeOperation = 'source-over'; }
    else { ctx.strokeStyle = 'rgba(255,181,71,0.5)'; ctx.lineWidth = 1; ctx.strokeRect(e.x - 1.5, e.y - 1.5, BW + 3, BH + 3); }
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
  // particles
  ctx.globalCompositeOperation = 'lighter';
  for (const q of parts) { ctx.globalAlpha = Math.max(0, q.life / q.max); ctx.fillStyle = q.color; ctx.fillRect(q.x - q.size / 2, q.y - q.size / 2, q.size, q.size); }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  renderHud(s);
}

function renderHud(s: Sim) {
  const pad = 22 * ui, y = 34 * ui;
  text(`${String(levelIndex + 1).padStart(2, '0')}`, pad, y, 26 * ui, C.cyan);
  text(s.def.name, pad + 44 * ui, y, 20 * ui, C.white, 'left', MONO);
  // tapes
  const n = s.def.tapes;
  let x = cw - pad;
  text(`${(s.t / 60).toFixed(2)}s`, x, y, 18 * ui, C.dim, 'right');
  x -= 110 * ui;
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
  if (n > 0) text('TAPE', x - 6 * ui, y, 13 * ui, C.amber, 'right');
  if (n > s.takes.length && s.status === 'play') {
    const blink = Math.floor(time * 2) % 2 === 0;
    text(blink ? '● REC' : '  REC', x - 70 * ui, y, 13 * ui, '#ff5b5b', 'right');
  }
  // hint / controls
  const hy = ch - 38 * ui;
  text(s.def.hint, cw / 2, hy, 15 * ui, C.white, 'center', SANS, '600');
  text('R record take · Z undo · ENTER restart · ESC menu · M music', cw / 2, hy + 22 * ui, 12 * ui, C.dim, 'center');
  if (toastT > 0) {
    ctx.globalAlpha = Math.min(1, toastT * 2);
    text(toastText, cw / 2, view.oy + 30 * ui, 20 * ui, C.amber, 'center');
    ctx.globalAlpha = 1;
  }
  if (levelIntro > 0 && screen === 'play') {
    const a = Math.min(1, levelIntro);
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(5,8,18,0.55)'; ctx.fillRect(0, ch / 2 - 60 * ui, cw, 120 * ui);
    text(`LEVEL ${levelIndex + 1} / ${LEVELS.length}`, cw / 2, ch / 2 - 22 * ui, 16 * ui, C.cyan, 'center');
    text(s.def.name, cw / 2, ch / 2 + 16 * ui, 44 * ui, C.white, 'center', SANS, '800');
    ctx.globalAlpha = 1;
  }
}

function renderTitle() {
  const cx = cw / 2, cy = ch * 0.38;
  ctx.save();
  ctx.shadowColor = C.cyan; ctx.shadowBlur = 30 * ui;
  text('TEACH MODE', cx, cy, 104 * ui, C.white, 'center', SANS, '900');
  ctx.restore();
  text('Record a run. It becomes your teammate.', cx, cy + 74 * ui, 22 * ui, C.amber, 'center', SANS, '600');
  // parade of robot + echoes
  const gy = cy + 190 * ui, sc = 2.4 * ui;
  ctx.save(); ctx.translate(cx, gy); ctx.scale(sc, sc);
  ctx.fillStyle = 'rgba(95,216,255,0.6)'; ctx.fillRect(-160, 0, 320, 1.5);
  for (let i = 3; i >= 0; i--) {
    const ph = time * 1.6 - i * 0.55;
    const bx = Math.sin(ph) * 110;
    const jump = Math.max(0, Math.sin(ph * 2)) * 18;
    const facing = Math.cos(ph) >= 0 ? 1 : -1;
    drawBot(ctx, bx, -jump, facing, time * 6, 0, time, i === 0 ? { kind: 'player' } : { kind: 'echo', alpha: 0.75 - i * 0.18 }, jump > 0.5);
  }
  ctx.restore();
  const by = ch * 0.78, bw = 220 * ui, bh = 48 * ui;
  button('PLAY', cx - bw - 10 * ui, by, bw, bh, () => { sfx.boot(); startLevel(save.best[0] ? Math.min(save.unlocked, LEVELS.length) - 1 : 0); });
  button('LEVELS', cx + 10 * ui, by, bw, bh, goSelect);
  text('SPACE to start · L for levels · M music', cx, by + bh + 30 * ui, 13 * ui, C.dim, 'center');
}

function renderSelect() {
  text('SELECT TEST', cw / 2, 80 * ui, 40 * ui, C.white, 'center', SANS, '800');
  const total = Object.values(save.best).reduce((a, b) => a + b.gears, 0);
  text(`${total} / ${LEVELS.length * 3} gears`, cw / 2, 120 * ui, 16 * ui, C.amber, 'center');
  const cols = 5, w = 190 * ui, h = 130 * ui, gap = 22 * ui;
  const x0 = cw / 2 - (cols * w + (cols - 1) * gap) / 2, y0 = ch / 2 - h - gap / 2 + 20 * ui;
  LEVELS.forEach((L, i) => {
    const x = x0 + (i % cols) * (w + gap), y = y0 + Math.floor(i / cols) * (h + gap);
    const locked = i >= save.unlocked;
    const hover = mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
    const on = (hover || i === selIndex) && !locked;
    rr(ctx, x, y, w, h, 10 * ui);
    ctx.fillStyle = locked ? 'rgba(15,20,40,0.6)' : on ? 'rgba(79,243,255,0.14)' : 'rgba(20,30,60,0.8)'; ctx.fill();
    ctx.strokeStyle = on ? C.cyan : locked ? 'rgba(122,136,179,0.25)' : 'rgba(79,243,255,0.3)'; ctx.lineWidth = on ? 2 : 1.2; ctx.stroke();
    text(String(i + 1).padStart(2, '0'), x + 16 * ui, y + 28 * ui, 28 * ui, locked ? '#3a4466' : C.cyan);
    text(locked ? 'LOCKED' : L.name, x + 16 * ui, y + 66 * ui, 13 * ui, locked ? '#3a4466' : C.white);
    const g = save.best[i]?.gears ?? 0;
    for (let k = 0; k < 3; k++) {
      ctx.fillStyle = k < g ? C.amber : 'rgba(122,136,179,0.25)';
      gear(ctx, x + 26 * ui + k * 30 * ui, y + 102 * ui, 10 * ui, 8, time * (k < g ? 0.8 : 0)); ctx.fill('evenodd');
    }
    if (!locked) buttons.push({ x, y, w, h, act: () => startLevel(i) });
  });
  button('BACK', cw / 2 - 90 * ui, ch - 110 * ui, 180 * ui, 44 * ui, () => { screen = 'title'; });
}

function panel(w: number, h: number) {
  ctx.fillStyle = 'rgba(3,6,14,0.6)'; ctx.fillRect(0, 0, cw, ch);
  const x = cw / 2 - w / 2, y = ch / 2 - h / 2;
  rr(ctx, x, y, w, h, 14 * ui); ctx.fillStyle = 'rgba(12,18,38,0.95)'; ctx.fill();
  ctx.strokeStyle = 'rgba(79,243,255,0.5)'; ctx.lineWidth = 1.5; ctx.stroke();
  return { x, y };
}

function renderPause() {
  const { y } = panel(360 * ui, 340 * ui);
  text('PAUSED', cw / 2, y + 48 * ui, 30 * ui, C.white, 'center', SANS, '800');
  pauseItems().forEach((it, i) => button(it.label, cw / 2 - 130 * ui, y + 90 * ui + i * 58 * ui, 260 * ui, 46 * ui, it.act, i === menuIndex));
}

function renderWon() {
  const { y } = panel(460 * ui, 330 * ui);
  const r = lastResult;
  text('DOCKED', cw / 2, y + 52 * ui, 40 * ui, C.green, 'center', SANS, '900');
  for (let k = 0; k < 3; k++) {
    const appear = Math.min(1, Math.max(0, (wonTimer - k * 0.25) * 4));
    if (appear <= 0) continue;
    ctx.save(); ctx.translate(cw / 2 + (k - 1) * 70 * ui, y + 125 * ui); ctx.scale(appear, appear);
    ctx.fillStyle = k < r.gears ? C.amber : 'rgba(122,136,179,0.3)';
    gear(ctx, 0, 0, 24 * ui, 10, time * (k < r.gears ? 1 : 0)); ctx.fill('evenodd'); ctx.restore();
  }
  const d = LEVELS[levelIndex];
  text(`time ${r.time.toFixed(2)}s  (par ${d.parTime}s)`, cw / 2, y + 180 * ui, 15 * ui, r.time <= d.parTime ? C.amber : C.dim, 'center');
  text(`takes ${r.takes}  (par ${d.parTakes})`, cw / 2, y + 204 * ui, 15 * ui, r.takes <= d.parTakes ? C.amber : C.dim, 'center');
  const bw = 190 * ui;
  button(levelIndex + 1 < LEVELS.length ? 'NEXT ▶' : 'FINISH ▶', cw / 2 + 8 * ui, y + 250 * ui, bw, 48 * ui, nextLevel, true);
  button('RETRY', cw / 2 - bw - 8 * ui, y + 250 * ui, bw, 48 * ui, () => startLevel(levelIndex));
}

function renderEnd() {
  const total = Object.values(save.best).reduce((a, b) => a + b.gears, 0);
  ctx.save(); ctx.shadowColor = C.green; ctx.shadowBlur = 26 * ui;
  text('CALIBRATION COMPLETE', cw / 2, ch * 0.32, 56 * ui, C.white, 'center', SANS, '900'); ctx.restore();
  text(`SERVO learned from ${LEVELS.length} demonstrations. ${total} / ${LEVELS.length * 3} gears.`, cw / 2, ch * 0.42, 20 * ui, C.amber, 'center', SANS, '600');
  text('Made for OpenGame Game Jam #1 by Shiva Karri', cw / 2, ch * 0.55, 16 * ui, C.dim, 'center');
  text('Code, art and sound are procedural and original.', cw / 2, ch * 0.59, 14 * ui, C.dim, 'center');
  button('LEVELS', cw / 2 - 100 * ui, ch * 0.7, 200 * ui, 48 * ui, goSelect, true);
}

// test hook for the smoke test (read-only state + level jump)
(window as unknown as Record<string, unknown>).__teach = {
  get screen() { return screen; },
  get sim() { return sim; },
  startLevel,
};

requestAnimationFrame((n) => { last = n; frame(n); });
