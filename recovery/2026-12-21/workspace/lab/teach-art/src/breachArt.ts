// Breach artwork: the extraction iris and the rogue echo. Pure canvas, deterministic in t (60 Hz ticks).
type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const INK = '#05060b', PLATE = '#141a26', STEEL = '#2b3547', EDGE = '#56647d';
const SCARLET = '#ff2b45', MINT = '#8dffd0', ICE = '#f2ffff', CYAN = '#5ff4ff';

const noise = (n: number) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

/** Trace flat [x, y, x, y, ...] points as a path. */
function trace(c: Ctx, pts: number[], dx = 0) {
  c.beginPath();
  for (let i = 0; i < pts.length; i += 2) if (i) c.lineTo(pts[i] + dx, pts[i + 1]); else c.moveTo(pts[i] + dx, pts[i + 1]);
}
function poly(c: Ctx, pts: number[], fill: string, rim = '', width = 1, dx = 0) {
  trace(c, pts, dx); c.closePath(); c.fillStyle = fill; c.fill();
  if (rim) { c.strokeStyle = rim; c.lineWidth = width; c.stroke(); }
}
function wire(c: Ctx, pts: number[], color: string, width: number) {
  trace(c, pts); c.strokeStyle = color; c.lineWidth = width; c.stroke();
}
function ring(c: Ctx, x: number, y: number, r: number, a0: number, a1: number, color: string, width: number) {
  c.beginPath(); c.arc(x, y, r, a0, a1); c.strokeStyle = color; c.lineWidth = width; c.stroke();
}
function bloom(c: Ctx, x: number, y: number, r: number, inner: string, outer: string) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, inner); g.addColorStop(0.35, outer); g.addColorStop(1, outer + '00');
  c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
}

/** Extraction reactor. (x, y) is the centre of the 32px tile above the floor. */
export function drawIris(c: Ctx, x: number, y: number, progress: number, locked: boolean, t: number) {
  const p = progress > 0 ? Math.min(progress, 1) : 0, hot = locked ? SCARLET : MINT;
  const pulse = 0.5 + Math.sin(t * (locked ? 0.07 : 0.12)) * 0.5;
  c.save();
  c.translate(x, y - 9); // vault centre: floor is +25, mast tip is -34
  c.lineJoin = 'miter'; c.lineCap = 'butt';
  // extraction mast, hydraulic buttresses, plinth
  poly(c, [-10, -20, -7, -31, -3, -34, 3, -34, 7, -31, 10, -20], PLATE, EDGE);
  c.fillStyle = hot; c.fillRect(-4, -31, 8, 1.5);
  for (const s of [-1, 1]) {
    poly(c, [s * 27, 25, s * 27, 13, s * 23, -4, s * 17, -8, s * 13, 25], PLATE, STEEL);
    wire(c, [s * 24.5, 22, s * 24.5, 12, s * 21, -2], EDGE, 1.5);
  }
  // twelve armoured segments, each with its own charge arc
  const seg = TAU / 12;
  c.fillStyle = INK; c.beginPath(); c.arc(0, 0, 24.5, 0, TAU); c.fill();
  for (let i = 0; i < 12; i++) {
    const a = i * seg - TAU / 4 + 0.05, span = seg - 0.1, fill = Math.max(0, Math.min(1, p * 12 - i));
    ring(c, 0, 0, 22.5, a, a + span, i % 3 ? STEEL : EDGE, 3.5);
    ring(c, 0, 0, 18.5, a, a + span, '#1c2230', 2.5);
    if (fill > 0) {
      c.globalAlpha = 0.3; ring(c, 0, 0, 18.5, a, a + span * fill, hot, 5.5);
      c.globalAlpha = 1; ring(c, 0, 0, 18.5, a, a + span * fill, hot, 2.5);
    }
  }
  // throat: a red ember behind shut blades, or a white well drawing light inward
  bloom(c, 0, 0, 16, locked ? '#ff8a7a' : ICE, hot);
  if (!locked) for (let i = 0; i < 3; i++) {
    const k = (t * 0.012 + i / 3) % 1;
    c.globalAlpha = k; ring(c, 0, 0, 13 * (1 - k), t * 0.04 + i, t * 0.04 + i + 4.4, ICE, 1.2);
  }
  c.globalAlpha = 1;
  // eight spiral blades tile the gap between the ring and the aperture
  const gap = locked ? 1.5 + p * 2 : 10.5 + pulse, twist = gap * 0.08, step = TAU / 8;
  for (let i = 0; i < 8; i++) {
    const a = i * step + twist, b = a + step, q = 1.1;
    poly(c, [Math.cos(a) * 16.5, Math.sin(a) * 16.5, Math.cos(b) * 16.5, Math.sin(b) * 16.5,
      Math.cos(b + q) * gap, Math.sin(b + q) * gap, Math.cos(a + q) * gap, Math.sin(a + q) * gap],
    i % 2 ? '#1a2231' : '#222c3d', locked ? '#5c2430' : '#5f8a86', 0.8);
  }
  if (locked) { // deadbolt jaws: the lock reads by shape as well as colour
    for (const s of [-1, 1]) poly(c, [s * 17, -5, s * 7, -5, s * 3, 0, s * 7, 5, s * 17, 5], STEEL, EDGE);
    c.globalAlpha = 0.55 + pulse * 0.45; c.fillStyle = SCARLET;
    c.fillRect(-14, -0.75, 7, 1.5); c.fillRect(7, -0.75, 7, 1.5); c.fillRect(-1, -4, 2, 8);
    c.globalAlpha = 1;
  }
  poly(c, [-27, 25, -23, 19, 23, 19, 27, 25], PLATE, EDGE);
  for (let i = -2; i <= 2; i++) poly(c, [i * 8 - 3, 23.5, i * 8 - 1, 20.5, i * 8 + 3, 20.5, i * 8 + 1, 23.5], i / 4 + 0.5 < p ? hot : STEEL);
  if (!locked) { c.globalAlpha = 0.2 + pulse * 0.12; poly(c, [-7, 10, 7, 10, 17, 25, -17, 25], ICE); }
  c.restore();
}

const HULL = [3, 12, 0, 3, 5, 6, 8, -3, 11, 2, 19, 1, 25, 8, 21, 12, 17, 12, 20, 18, 14, 22, 6, 20, 2, 16];

/** Hostile echo stalking right. (x, y) is the top left of its 22x28 body; flip the context to face left. */
export function drawRogue(c: Ctx, x: number, y: number, t: number, vulnerable: boolean) {
  const hot = vulnerable ? CYAN : SCARLET, rim = vulnerable ? '#2b7f90' : '#8f1c30';
  const gait = t * 0.16, sway = Math.sin(gait), frame = Math.floor(t / 7);
  const limb = (pts: number[]) => { wire(c, pts, rim, 4.5); wire(c, pts, INK, 3); };
  c.save();
  c.translate(x, y);
  c.lineJoin = 'miter'; c.lineCap = 'butt'; c.miterLimit = 3;
  // reverse-jointed legs: one talon is always planted
  for (const i of [0, 1]) {
    const s = Math.sin(gait + i * Math.PI), fx = 6 + i * 8 + Math.cos(gait + i * Math.PI) * 4, fy = 28 - Math.max(0, s) * 4;
    limb([8 + i * 6, 18, 4 + i * 7 + s, 23, fx, fy - 2]);
    poly(c, [fx - 3, fy, fx - 1, fy - 3.5, fx + 2, fy - 3, fx + 6, fy], INK, rim, 0.8);
  }
  // trailing arm and a reaching blade, both still wearing snapped shackles
  const reach = sway * 1.5;
  limb([5, 11, -2, 16 - reach, 0, 22 - reach]);
  limb([16, 13, 23, 17 + reach, 26, 13 + reach]);
  poly(c, [24, 15 + reach, 25, 9 + reach, 30, 5 + reach, 28, 14 + reach], INK, hot, 0.9);
  for (const [wx, wy, n] of [[-1, 17 - reach, 2], [22, 16 + reach, 3]]) {
    c.fillStyle = EDGE; c.fillRect(wx - 2.5, wy - 1.5, 5, 3);
    for (let i = 1; i <= n; i++) ring(c, wx + Math.sin(gait - i * 0.7) * i * 0.7, wy + i * 2.6, 1.2, i, i + (i === n ? 3.6 : TAU), EDGE, 0.9);
  }
  // body, split ghosts, then torn scan bands
  const slip = 1 + noise(frame) * 1.5;
  c.globalAlpha = 0.45; poly(c, HULL, hot, '', 1, -slip); poly(c, HULL, rim, '', 1, slip); c.globalAlpha = 1;
  poly(c, HULL, INK, rim, 1.2);
  for (let i = 0; i < 3; i++) {
    const n = frame * 3 + i, shift = (noise(n) - 0.5) * 9;
    c.save(); c.beginPath(); c.rect(-6, noise(n + 0.3) * 20, 38, 1.5 + noise(n + 0.6) * 2); c.clip();
    poly(c, HULL, i ? INK : hot, hot, 1, shift); c.restore();
  }
  // sheared collar strap and armour creases
  wire(c, [4, 14, 9, 16, 8, 18], EDGE, 1.8); wire(c, [13, 15, 18, 16], EDGE, 1.8); wire(c, [6, 8, 12, 5, 18, 3], STEEL, 1);
  // eye: white-hot slit in a raked socket, with a thin piercing flare
  bloom(c, 18, 7, 6.5, hot, hot);
  poly(c, [12, 5, 23, 7, 18, 10, 14, 8.5], hot);
  poly(c, [16, 6.7, 21, 7.2, 18, 8.6], '#fff4f0');
  c.globalAlpha = 0.6 + sway * 0.25; c.fillStyle = hot; c.fillRect(9, 6.9, 22, 0.8); c.globalAlpha = 1;
  if (vulnerable) {
    for (let i = 0; i < 5; i++) { // shield shards drift off a broken circle
      const a = i * TAU / 5 + t * 0.015, d = 0.5 + noise(i) + Math.sin(t * 0.08 + i) * 0.4, span = 0.45 + noise(i + 9) * 0.4;
      c.globalAlpha = 0.25; ring(c, 11 + Math.cos(a) * d, 11.5 + Math.sin(a) * d, 14, a - span, a + span, CYAN, 4);
      c.globalAlpha = 1; ring(c, 11 + Math.cos(a) * d, 11.5 + Math.sin(a) * d, 14, a - span, a + span, CYAN, 1.3);
    }
    const k = 1 + Math.sin(t * 0.14); // reticle breathes around the exposed core
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      const rx = 11 + sx * (17 - k), ry = 11.5 + sy * (15 - k);
      wire(c, [rx - sx * 5, ry, rx, ry, rx, ry - sy * 5], ICE, 1.2);
    }
    ring(c, 11, 15, 3.5, 0, TAU, ICE, 1);
    for (const s of [-1, 1]) { wire(c, [11 + s * 2, 15, 11 + s * 6, 15], ICE, 1); wire(c, [11, 15 + s * 2, 11, 15 + s * 6], ICE, 1); }
  }
  c.restore();
}
