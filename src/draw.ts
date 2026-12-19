import { Sim, T, BW, BH } from './sim';

export const C = {
  bg0: '#070b16', bg1: '#0d1530', grid: 'rgba(79,243,255,0.05)',
  steel: '#1d2745', steelHi: '#2c3a63', steelLo: '#121a31', rim: '#5fd8ff',
  cyan: '#4ff3ff', amber: '#ffb547', magenta: '#ff3d7f', green: '#7dff9b',
  white: '#e8f0ff', dim: '#7a88b3',
  ch: ['#5b8cff', '#c56bff'],
};

export function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
}

export function glow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, a: number) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = a; ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); ctx.globalAlpha = 1;
}

export function gear(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, teeth: number, rot: number) {
  ctx.beginPath();
  for (let i = 0; i < teeth * 2; i++) {
    const a0 = rot + (i / (teeth * 2)) * Math.PI * 2, a1 = rot + ((i + 1) / (teeth * 2)) * Math.PI * 2;
    const rad = i % 2 ? r * 0.82 : r;
    ctx.lineTo(x + Math.cos(a0) * rad, y + Math.sin(a0) * rad);
    ctx.lineTo(x + Math.cos(a1) * rad, y + Math.sin(a1) * rad);
  }
  ctx.closePath();
  ctx.moveTo(x + r * 0.35, y); ctx.arc(x, y, r * 0.35, 0, Math.PI * 2, true);
}

export interface BotStyle { kind: 'player' | 'echo' | 'frozen'; label?: string; alpha?: number; }

/** Draw a robot with its feet at (cx, by). */
export function drawBot(ctx: CanvasRenderingContext2D, cx: number, by: number, facing: number, walk: number,
  squash: number, time: number, style: BotStyle, airborne = false) {
  const w = BW * (1 - squash * 0.6), h = BH * (1 + squash);
  const x = cx - w / 2, y = by - h;
  const isP = style.kind === 'player', frozen = style.kind === 'frozen';
  const main = isP ? C.cyan : C.amber;
  ctx.save();
  ctx.globalAlpha = style.alpha ?? 1;
  // legs
  const lg = airborne ? 2 : Math.sin(walk * 2) * 2.2;
  ctx.fillStyle = isP ? '#8a98c4' : frozen ? '#8a6a3a' : 'rgba(255,181,71,0.55)';
  ctx.fillRect(cx - w * 0.32, by - 6 + Math.max(0, lg), 5, 6 - Math.max(0, lg));
  ctx.fillRect(cx + w * 0.32 - 5, by - 6 + Math.max(0, -lg), 5, 6 - Math.max(0, -lg));
  // body
  rr(ctx, x, y + 6, w, h - 11, 6);
  if (isP) {
    const g = ctx.createLinearGradient(x, y, x, by);
    g.addColorStop(0, '#f2f6ff'); g.addColorStop(1, '#9fb0d9');
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = '#2a3560'; ctx.lineWidth = 1.5; ctx.stroke();
  } else if (frozen) {
    ctx.fillStyle = '#5a4526'; ctx.fill();
    ctx.strokeStyle = C.amber; ctx.lineWidth = 1.5; ctx.stroke();
  } else {
    ctx.fillStyle = 'rgba(255,181,71,0.22)'; ctx.fill();
    ctx.strokeStyle = C.amber; ctx.lineWidth = 1.5; ctx.stroke();
    // hologram scanlines
    ctx.save(); ctx.clip();
    ctx.fillStyle = 'rgba(255,200,120,0.25)';
    const off = (time * 20) % 4;
    for (let yy = y + off; yy < by; yy += 4) ctx.fillRect(x, yy, w, 1);
    ctx.restore();
  }
  // visor
  rr(ctx, x + 3, y + 9, w - 6, 11, 4);
  ctx.fillStyle = frozen ? '#2a1f10' : '#0b1226'; ctx.fill();
  // eye
  const blink = isP && (time % 3.7) < 0.08 ? 0.2 : 1;
  const ex = cx + facing * w * 0.16;
  ctx.fillStyle = frozen ? '#a07a40' : main;
  ctx.beginPath(); ctx.ellipse(ex, y + 14.5, 3.2, 3.2 * blink, 0, 0, Math.PI * 2); ctx.fill();
  // chest light
  ctx.fillStyle = frozen ? '#a07a40' : main;
  ctx.fillRect(cx - 4, by - 10, 8, 2);
  // antenna
  const wob = Math.sin(time * 9 + walk) * (airborne ? 3 : 1.2) - facing * Math.min(3, Math.abs(squash) * 8);
  ctx.strokeStyle = isP ? '#8a98c4' : C.amber; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(cx, y + 6); ctx.quadraticCurveTo(cx, y, cx + wob, y - 3); ctx.stroke();
  ctx.fillStyle = frozen ? '#a07a40' : isP ? C.magenta : C.amber;
  ctx.beginPath(); ctx.arc(cx + wob, y - 3, 2.4, 0, Math.PI * 2); ctx.fill();
  if (style.label) {
    ctx.font = 'bold 9px ui-monospace, Menlo, Consolas, monospace';
    ctx.textAlign = 'center'; ctx.fillStyle = frozen ? '#ffd79a' : C.amber;
    ctx.fillText(style.label, cx, y - 9);
  }
  ctx.restore();
}

/** Pre-render the static tile layer for a level at the given pixel scale. */
export function renderTiles(sim: Sim, scale: number, label = '', layer: 'back' | 'front' = 'back'): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = Math.ceil(sim.cols * T * scale); cv.height = Math.ceil(sim.rows * T * scale);
  const ctx = cv.getContext('2d')!;
  ctx.scale(scale, scale);
  const W = sim.cols * T, H = sim.rows * T;
  if (layer === 'front') { drawFront(ctx, sim); return cv; }
  // back wall
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#0e16301f'); bg.addColorStop(1, '#0a102230');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(95,216,255,0.06)'; ctx.lineWidth = 1;
  for (let x = 0; x <= W; x += T) { ctx.beginPath(); ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, H); ctx.stroke(); }
  for (let y = 0; y <= H; y += T) { ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(W, y + 0.5); ctx.stroke(); }
  // big faint wall panels
  ctx.strokeStyle = 'rgba(95,216,255,0.05)'; ctx.lineWidth = 2;
  for (let x = 0; x < W; x += T * 6) for (let y = 0; y < H; y += T * 4) { rr(ctx, x + 6, y + 6, T * 6 - 12, T * 4 - 12, 8); ctx.stroke(); }
  // stencilled chamber label
  if (label) {
    ctx.save(); ctx.font = `900 ${T * 3.2}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(95,216,255,0.035)'; ctx.fillText(label, W / 2, H * 0.36); ctx.restore();
  }
  // back-wall machinery: pipes, cables, lamps (drawn before walls so walls cover them)
  const rnd = mulberry(sim.cols * 31 + sim.rows * 7 + label.length * 13 + sim.def.name.length);
  ctx.lineCap = 'round';
  for (let k = 0; k < 2; k++) {
    const py = T * (2.5 + k * 3.2 + rnd() * 1.5);
    ctx.strokeStyle = '#18223f'; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(0, py); ctx.lineTo(W, py); ctx.stroke();
    ctx.strokeStyle = 'rgba(95,216,255,0.08)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, py - 3); ctx.lineTo(W, py - 3); ctx.stroke();
    for (let x = T * 2 + rnd() * T * 3; x < W; x += T * (3 + rnd() * 4)) { ctx.fillStyle = '#222d52'; ctx.fillRect(x - 3, py - 7, 6, 14); }
  }
  for (let k = 0; k < 3; k++) {
    const x = T * (3 + rnd() * (sim.cols - 6));
    ctx.strokeStyle = '#151e3a'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(20,28,55,0.9)'; ctx.lineWidth = 2;
  for (let k = 0; k < 4; k++) {
    const x0 = rnd() * W, x1 = x0 + T * (2 + rnd() * 5), sag = T * (0.6 + rnd() * 1.5), y0 = T * 1.1;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo((x0 + x1) / 2, y0 + sag, x1, y0); ctx.stroke();
  }
  for (let x = T * 3; x < W - T; x += T * 6) {
    const cone = ctx.createLinearGradient(0, T, 0, T * 7);
    cone.addColorStop(0, 'rgba(160,230,255,0.10)'); cone.addColorStop(1, 'rgba(160,230,255,0)');
    ctx.fillStyle = cone; ctx.beginPath(); ctx.moveTo(x - 8, T + 4); ctx.lineTo(x + 8, T + 4); ctx.lineTo(x + T * 1.6, T * 7); ctx.lineTo(x - T * 1.6, T * 7); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#2c3a63'; rr(ctx, x - 10, T, 20, 5, 2); ctx.fill();
    ctx.fillStyle = 'rgba(200,245,255,0.8)'; ctx.fillRect(x - 6, T + 4, 12, 1.5);
  }
  // lift rails
  for (const l of sim.lifts) {
    const x0 = l.x0 + l.w / 2, x1 = l.x1 + l.w / 2;
    ctx.strokeStyle = 'rgba(95,216,255,0.10)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x0 - l.w / 2 + 4, l.y0 + 6); ctx.lineTo(x1 - l.w / 2 + 4, l.y1 - 20); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x0 + l.w / 2 - 4, l.y0 + 6); ctx.lineTo(x1 + l.w / 2 - 4, l.y1 - 20); ctx.stroke();
    ctx.fillStyle = '#2c3a63'; rr(ctx, x1 - 14, l.y1 - 26, 28, 8, 3); ctx.fill();
  }
  return cv;
}
function drawFront(ctx: CanvasRenderingContext2D, sim: Sim) {
  const solid = (tx: number, ty: number) => '#<>'.includes(sim.tileAt(tx, ty));
  for (let ty = 0; ty < sim.rows; ty++) for (let tx = 0; tx < sim.cols; tx++) {
    const c = sim.grid[ty][tx], x = tx * T, y = ty * T;
    if (c === '#') {
      const up = !solid(tx, ty - 1) && ty > 0, dn = !solid(tx, ty + 1) && ty < sim.rows - 1;
      const lf = !solid(tx - 1, ty) && tx > 0, rt = !solid(tx + 1, ty) && tx < sim.cols - 1;
      const exposed = up || dn || lf || rt;
      const g = ctx.createLinearGradient(x, y, x, y + T);
      g.addColorStop(0, exposed ? C.steelHi : '#141d38'); g.addColorStop(1, exposed ? C.steel : '#10182f');
      ctx.fillStyle = g; ctx.fillRect(x, y, T, T);
      if (exposed) {
        ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1; ctx.strokeRect(x + 3.5, y + 3.5, T - 7, T - 7);
        ctx.fillStyle = '#4a5a8c';
        for (const [bx, by] of [[6, 6], [T - 6, 6], [6, T - 6], [T - 6, T - 6]]) { ctx.beginPath(); ctx.arc(x + bx, y + by, 1.4, 0, Math.PI * 2); ctx.fill(); }
      } else if ((tx * 7 + ty * 13) % 5 === 0) {
        ctx.fillStyle = 'rgba(95,216,255,0.04)'; ctx.fillRect(x + 8, y + 8, T - 16, T - 16);
      }
      if (up) { ctx.fillStyle = C.rim; ctx.globalAlpha = 0.85; ctx.fillRect(x, y, T, 2); ctx.globalAlpha = 0.18; ctx.fillRect(x, y + 2, T, 4); ctx.globalAlpha = 1; }
      if (lf) { ctx.fillStyle = 'rgba(95,216,255,0.25)'; ctx.fillRect(x, y, 1.5, T); }
      if (rt) { ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillRect(x + T - 2, y, 2, T); }
      if (dn) { ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(x, y + T - 3, T, 3); }
    } else if (c === '<' || c === '>') {
      ctx.fillStyle = '#151c33'; ctx.fillRect(x, y, T, T);
      ctx.fillStyle = '#232c4d'; ctx.fillRect(x, y + 6, T, T - 6);
      ctx.fillStyle = '#3a4878';
      for (const rx of [8, 24]) { ctx.beginPath(); ctx.arc(x + rx, y + 16, 5, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = '#10162a'; for (const rx of [8, 24]) { ctx.beginPath(); ctx.arc(x + rx, y + 16, 1.6, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillRect(x, y + T - 3, T, 3);
    } else if (c === 'A' || c === 'B') {
      // door housing rails (shutter itself is animated in main)
      const col = c === 'A' ? C.ch[0] : C.ch[1];
      ctx.fillStyle = '#2c3a63'; ctx.fillRect(x + 1, y, 4, T); ctx.fillRect(x + T - 5, y, 4, T);
      ctx.fillStyle = col; ctx.globalAlpha = 0.5; ctx.fillRect(x + 2, y, 1, T); ctx.fillRect(x + T - 3, y, 1, T); ctx.globalAlpha = 1;
      if (sim.tileAt(tx, ty - 1) === '#') { ctx.fillStyle = '#3a4878'; rr(ctx, x - 2, y, T + 4, 7, 2); ctx.fill(); ctx.fillStyle = col; ctx.fillRect(x + 6, y + 5, T - 12, 1.5); }
      if (sim.tileAt(tx, ty + 1) === '#') { ctx.fillStyle = '#3a4878'; ctx.fillRect(x - 2, y + T - 3, T + 4, 3); }
    } else if (c === '^') {
      ctx.fillStyle = '#2a1830'; ctx.fillRect(x, y + T - 5, T, 5);
      for (let i = 0; i < 4; i++) {
        const sx = x + i * 8;
        const g = ctx.createLinearGradient(0, y + T * 0.45, 0, y + T);
        g.addColorStop(0, '#ffd1e0'); g.addColorStop(0.3, C.magenta); g.addColorStop(1, '#5a1030');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.moveTo(sx, y + T - 4); ctx.lineTo(sx + 4, y + T * 0.45); ctx.lineTo(sx + 8, y + T - 4); ctx.fill();
      }
    } else if (c === '=') {
      ctx.fillStyle = C.steelHi; ctx.fillRect(x, y, T, 6);
      ctx.fillStyle = C.rim; ctx.fillRect(x, y, T, 1.5);
    } else if (c === 'S') {
      ctx.fillStyle = '#1b2a4d'; ctx.fillRect(x + 2, y + T - 4, T - 4, 4);
      ctx.fillStyle = 'rgba(79,243,255,0.5)'; ctx.fillRect(x + 4, y + T - 4, T - 8, 1.5);
      ctx.strokeStyle = 'rgba(79,243,255,0.25)'; ctx.setLineDash([3, 3]); ctx.strokeRect(x + 2.5, y + 2.5, T - 5, T - 6); ctx.setLineDash([]);
    }
  }
}

function mulberry(a: number) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
