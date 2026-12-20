// Tape traces: where each echo is about to go, where it will freeze, and what an R press would leave behind.
// Drawn in world space underneath the characters. Pure function of the sim tick: no clock, no randomness.
import type { Sim, Take } from './sim';

// Type-only import keeps this loadable by plain node; check-trails.ts verifies these against the sim.
const T = 32, BW = 22, BH = 28, CX = BW / 2, CY = BH / 2;
const PAST = 18, AHEAD = 72; // ticks of route shown behind and in front of the echo
const STEP = 6, DASH = 2;    // one 2-tick dash every 6 ticks, so longer dashes mean a faster echo
const BLOOM = 26;            // ticks the arrival rings last
const JUMP = 24;             // px per tick: faster than any carried dash or spring, shorter than a tile hop
const REACH = 80;            // tallest step a standing jump climbs
const AMBER = '#ffb547', VIOLET = '#8a4fd0', DIM_RED = '#b03a5c', CYAN = '#4ff3ff';

type Ctx = CanvasRenderingContext2D;

/** Luminous stroke: a wide faint halo under a thin core. */
function glowStroke(ctx: Ctx, color: string, alpha: number, width: number) {
  ctx.strokeStyle = color;
  ctx.globalAlpha = alpha * 0.25; ctx.lineWidth = width + 4; ctx.stroke();
  ctx.globalAlpha = alpha; ctx.lineWidth = width; ctx.stroke();
}

/** Dots sit on absolute tape ticks, so they stay put while the echo runs over them. */
function route(ctx: Ctx, tk: Take, t: number, color: string, gain: number, past: number) {
  const to = Math.min(tk.len - 1, t + AHEAD);
  for (let k = Math.max(0, Math.ceil((t - past) / STEP) * STEP); k + DASH <= to; k += STEP) {
    const x = tk.xs[k], y = tk.ys[k], mx = tk.xs[k + 1], my = tk.ys[k + 1], ex = tk.xs[k + DASH], ey = tk.ys[k + DASH];
    if (Math.hypot(mx - x, my - y) > JUMP || Math.hypot(ex - mx, ey - my) > JUMP) continue; // teleport
    if (Math.hypot(ex - x, ey - y) < 1) continue; // waiting in place
    const fade = k < t ? 0.35 * (1 - (t - k) / (past + 1)) : 0.7 * (1 - (k - t) / (AHEAD + 1));
    ctx.beginPath(); ctx.moveTo(x + CX, y + CY); ctx.lineTo(ex + CX, ey + CY);
    glowStroke(ctx, color, fade * gain, 2);
  }
}

/** The arms close in on the exact freeze point as the tape runs out. */
function crosshair(ctx: Ctx, x: number, y: number, left: number, color: string, gain: number, reduce: boolean) {
  const far = left / AHEAD, r = reduce ? 5 : 4 + 7 * far;
  ctx.beginPath();
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    ctx.moveTo(x + dx * r, y + dy * r); ctx.lineTo(x + dx * (r + 7), y + dy * (r + 7));
  }
  glowStroke(ctx, color, (0.85 - 0.5 * far) * gain, 1.5);
}

function bloom(ctx: Ctx, x: number, y: number, age: number, color: string, gain: number, reduce: boolean) {
  const u = age / BLOOM, ease = reduce ? 0.5 : 1 - (1 - u) ** 2;
  for (const [base, grow] of [[14, 20], [9, 12]]) {
    ctx.beginPath(); ctx.arc(x, y, base + grow * ease, 0, Math.PI * 2);
    glowStroke(ctx, color, 0.6 * (1 - u) * gain, 1.5);
  }
}

/** Cyan afterimages along the player's own recent path while a dash or spring launch is live. */
function afterimage(ctx: Ctx, s: Sim) {
  const power = Math.min(1, Math.max(s.dashTicks / 12, s.spring / 30));
  if (power <= 0) return;
  const n = s.recX.length - 1;
  let x = s.p.x, y = s.p.y;
  ctx.fillStyle = CYAN;
  for (let back = 0; back <= 9 && back <= n; back++) {
    const rx = s.recX[n - back], ry = s.recY[n - back];
    if (Math.hypot(rx - x, ry - y) > JUMP) return; // came through a portal
    x = rx; y = ry;
    if (back % 3 || Math.hypot(x - s.p.x, y - s.p.y) < 4) continue;
    ctx.globalAlpha = 0.3 * power * (1 - back / 12);
    ctx.fillRect(x + 3, y + 6, BW - 6, BH - 8);
  }
}

/** Top of whatever the player would land on straight below; Infinity over spikes or a pit. */
function landing(s: Sim): number {
  const { x, y } = s.p, feet = y + BH;
  let top = Infinity, hazard = Infinity;
  for (let tx = Math.floor((x + 0.01) / T); tx <= Math.floor((x + BW - 0.01) / T); tx++) {
    for (let ty = Math.ceil(feet / T); ty < s.rows; ty++) {
      const c = s.tileAt(tx, ty);
      if (c === '^') { hazard = Math.min(hazard, ty * T); break; }
      if (c === '=' || s.solidAt(tx, ty)) { top = Math.min(top, ty * T); break; }
    }
  }
  for (let i = 0; i < s.takes.length; i++) {
    const e = s.echoPos(i);
    if (e.y >= feet && x + BW > e.x + 2 && x < e.x + BW - 2) top = Math.min(top, e.y);
  }
  for (const l of s.lifts) if (l.y >= feet && x + BW > l.x + 1 && x < l.x + l.w - 1) top = Math.min(top, l.y);
  return top < hazard ? top : Infinity;
}

/** Airborne with tape to spare: mark the step R would leave. Bright = climbable from the surface below. */
function stepPreview(ctx: Ctx, s: Sim) {
  if (s.p.onGround || !s.canCommit()) return;
  const { x, y } = s.p, floor = landing(s);
  ctx.beginPath(); ctx.moveTo(x - 4, y); ctx.lineTo(x + BW + 4, y);
  if (floor < Infinity) { ctx.moveTo(x + CX - 5, floor); ctx.lineTo(x + CX + 5, floor); }
  glowStroke(ctx, AMBER, floor === Infinity ? 0.45 : floor - y <= REACH ? 0.7 : 0.2, 1.5);
}

/** Call in world coordinates before the characters. `reduce` keeps the functional cues and drops the motion. */
export function drawTraces(ctx: CanvasRenderingContext2D, s: Sim, reduce: boolean): void {
  if (s.status === 'won') return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  for (let i = 0; i < s.takes.length; i++) {
    const tk = s.takes[i], end = tk.len - 1, left = end - s.t;
    if (left <= -BLOOM) continue;
    const bad = s.rogue?.index === i, gain = bad ? 0.6 : 1, mark = bad ? DIM_RED : AMBER;
    route(ctx, tk, s.t, bad ? VIOLET : AMBER, gain, reduce ? 0 : PAST);
    const x = tk.xs[end] + CX, y = tk.ys[end] + CY;
    if (left <= 0) bloom(ctx, x, y, -left, mark, gain, reduce);
    else if (left <= AHEAD) crosshair(ctx, x, y, left, mark, gain, reduce);
  }
  if (s.status === 'play') {
    if (!reduce) afterimage(ctx, s);
    stepPreview(ctx, s);
  }
  ctx.restore();
}
