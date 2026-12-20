// Painted sector backdrops in fixed 960x544 space. Pure function of (sector, tick): no state, no randomness.
type Ctx = CanvasRenderingContext2D;
type Palette = { sky: [string, string, string]; far: string; mid: string; near: string; glow: string; drift: [number, number] };
type Scene = (c: Ctx, p: Palette, t: number) => void;

const W = 960, H = 544, TAU = Math.PI * 2;
const wrap = (v: number, m: number) => ((v % m) + m) % m;
const hash = (i: number) => wrap(Math.sin(i * 127.1 + 11.7) * 43758.5453, 1);

const PALETTES: Palette[] = [
  { sky: ['#0a0f1d', '#171c30', '#30262c'], far: '#1c2338', mid: '#141a2b', near: '#0b0f1b', glow: '#d98a4a', drift: [0.15, 0.25] },
  { sky: ['#06120f', '#0d2624', '#1b3a36'], far: '#14302f', mid: '#0e2324', near: '#071415', glow: '#4fb8a0', drift: [0.5, -0.05] },
  { sky: ['#140f1d', '#2d1b29', '#51302b'], far: '#38232d', mid: '#251822', near: '#130d15', glow: '#d0643c', drift: [0.3, -0.3] },
  { sky: ['#04182a', '#06233a', '#03101d'], far: '#0a2c42', mid: '#082133', near: '#04111d', glow: '#4aa3c8', drift: [0.05, -0.45] },
  { sky: ['#080a1c', '#181638', '#35284c'], far: '#231f42', mid: '#181631', near: '#0c0b1c', glow: '#9a86d8', drift: [-0.2, 0.04] },
  { sky: ['#0a0508', '#210b14', '#421720'], far: '#2c111a', mid: '#1c0a11', near: '#0d0508', glow: '#e0583c', drift: [0.12, -0.7] },
];

function poly(c: Ctx, fill: string, ...pts: number[]) {
  c.fillStyle = fill; c.beginPath(); c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.closePath(); c.fill();
}
function box(c: Ctx, fill: string, x: number, y: number, w: number, h: number) { c.fillStyle = fill; c.fillRect(x, y, w, h); }
function disc(c: Ctx, fill: string, x: number, y: number, r: number) { c.fillStyle = fill; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
function ring(c: Ctx, color: string, x: number, y: number, r: number, width: number) {
  c.strokeStyle = color; c.lineWidth = width; c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke();
}
function line(c: Ctx, color: string, width: number, ...pts: number[]) {
  c.strokeStyle = color; c.lineWidth = width; c.beginPath(); c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.stroke();
}
function halo(c: Ctx, color: string, x: number, y: number, r: number, alpha = '40') {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color + alpha); g.addColorStop(1, color + '00');
  c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
}
/** Run `draw` with its origin moved to (x, y). */
function at(c: Ctx, x: number, y: number, rot: number, draw: () => void) { c.save(); c.translate(x, y); c.rotate(rot); draw(); c.restore(); }
/** Slow camera sway; nearer layers get a larger depth. */
const sway = (t: number, depth: number) => Math.sin(t * 0.004) * depth;

/** Unfinished robots ride two overhead conveyors past furnace windows. */
const assembly: Scene = (c, p, t) => {
  for (let i = 0; i < 6; i++) {
    const x = 20 + i * 165 + sway(t, 4);
    box(c, p.far, x, 150, 112, 270); box(c, p.glow + '16', x + 8, 158, 96, 254);
    box(c, p.mid, x + 53, 150, 6, 270); box(c, p.mid, x, 270, 112, 6);
  }
  halo(c, p.glow, 700, 430, 330);
  [[p.far, 70, 0.8, 0.25, 170], [p.mid, 28, 1.35, 0.5, 240]].forEach(([fill, rail, s, speed, gap], row) => {
    const f = fill as string, y = rail as number, k = s as number, span = (gap as number) * 7;
    box(c, f, 0, y, W, 12 * k);
    for (let i = 0; i < 7; i++) {
      const x = wrap(i * (gap as number) + t * (speed as number), span) - 120;
      at(c, x, y, Math.sin(t * 0.02 + i * 1.7 + row) * 0.035, () => {
        box(c, f, -3 * k, 0, 6 * k, 62 * k); box(c, f, -34 * k, 60 * k, 68 * k, 7 * k);
        box(c, f, -17 * k, 72 * k, 34 * k, 24 * k); poly(c, f, -30 * k, 100 * k, 30 * k, 100 * k, 20 * k, 154 * k, -20 * k, 154 * k);
        box(c, f, -42 * k, 102 * k, 9 * k, (i % 3 ? 52 : 24) * k); if (i % 2) box(c, f, 33 * k, 102 * k, 9 * k, 46 * k);
        box(c, p.glow + '66', -9 * k, 81 * k, 18 * k, 3 * k);
      });
    }
  });
  for (let i = 0; i < 3; i++) { // welding arms
    const x = 130 + i * 350 + sway(t, 12), bend = Math.sin(t * 0.015 + i * 2) * 26;
    line(c, p.near, 24, x, H, x - 34, 430, x + 48 + bend, 372); line(c, p.near, 9, x + 48 + bend, 372, x + 74 + bend, 408);
    disc(c, p.near, x - 34, 430, 21);
    if (Math.sin(t * 0.05 + i * 2.4) > 0.55) halo(c, p.glow, x + 74 + bend, 410, 46, '70');
  }
};

/** Three colossal bladed rotors breathing in a flooded-green hall. */
const turbines: Scene = (c, p, t) => {
  for (let i = 0; i < 9; i++) box(c, p.far, i * 120 - 20 + sway(t, 4), 0, 26, H);
  const rotor = (x: number, y: number, r: number, blades: number, spin: number, fill: string, back: string) => {
    halo(c, p.glow, x, y, r * 1.45, '30'); disc(c, back, x, y, r); ring(c, fill, x, y, r, r * 0.13);
    at(c, x, y, spin, () => {
      c.fillStyle = fill; c.beginPath();
      for (let i = 0; i < blades; i++) {
        const a = i / blades * TAU, q = (da: number, d: number): [number, number] => [Math.cos(a + da) * r * d, Math.sin(a + da) * r * d];
        c.moveTo(...q(0, 0.15)); c.quadraticCurveTo(...q(0.1, 0.6), ...q(0.42, 0.9)); c.lineTo(...q(0.68, 0.88)); c.quadraticCurveTo(...q(0.42, 0.5), ...q(0.5, 0.15));
      }
      c.fill();
    });
    disc(c, p.near, x, y, r * 0.2); ring(c, p.glow + '55', x, y, r * 0.13, 2);
    for (let i = 0; i < 12; i++) disc(c, p.near, x + Math.cos(i / 12 * TAU) * r, y + Math.sin(i / 12 * TAU) * r, r * 0.025);
  };
  rotor(470 + sway(t, 6), 150, 95, 7, -t * 0.012, p.far, p.sky[0]);
  rotor(180 + sway(t, 10), 300, 160, 9, t * 0.007, p.mid, p.sky[0]);
  rotor(735 + sway(t, 16), 290, 225, 11, -t * 0.004, p.mid, p.sky[0]);
  box(c, p.near, 0, 462, W, 12); box(c, p.near, 0, 428, W, 4);
  for (let i = 0; i < 17; i++) box(c, p.near, i * 60 + sway(t, 20), 428, 4, 40);
  for (const x of [60, 420, 900]) box(c, p.near, x + sway(t, 20), 470, 30, 80);
};

/** Cooling towers exhale into a rust-coloured dusk. */
const stacks: Scene = (c, p, t) => {
  halo(c, p.glow, 640, 400, 380, '48'); disc(c, p.glow + '38', 640, 335, 62);
  const tower = (x: number, base: number, w: number, h: number, fill: string, seed: number) => {
    for (let i = 0; i < 9; i++) {
      const life = wrap(i / 9 + t * 0.0009 + seed, 1);
      c.globalAlpha = 0.5 * Math.sin(life * Math.PI);
      disc(c, p.far, x + life * life * 130 + Math.sin(i * 2 + t * 0.006) * 8, base - h - life * 190, w * (0.24 + life * 0.42));
    }
    c.globalAlpha = 1; c.fillStyle = fill; c.beginPath(); c.moveTo(x - w * 0.5, base);
    c.quadraticCurveTo(x - w * 0.2, base - h * 0.62, x - w * 0.33, base - h); c.lineTo(x + w * 0.33, base - h);
    c.quadraticCurveTo(x + w * 0.2, base - h * 0.62, x + w * 0.5, base); c.closePath(); c.fill();
    box(c, p.near, x - w * 0.34, base - h, w * 0.68, 5);
    c.globalAlpha = 0.35 + 0.35 * Math.sin(t * 0.035 + seed * 9); disc(c, p.glow, x, base - h + 14, 3); c.globalAlpha = 1;
  };
  for (let i = 0; i < 4; i++) tower(110 + i * 235 + sway(t, 4), 480, 120, 170 + hash(i) * 50, p.far, i * 0.23);
  tower(255 + sway(t, 10), 520, 230, 330, p.mid, 0.4); tower(815 + sway(t, 10), 520, 260, 375, p.mid, 0.7);
  for (let i = 0; i < 3; i++) { // pylons and slack wires
    const x = 40 + i * 420 + sway(t, 18);
    line(c, p.near, 5, x - 28, H, x, 300, x + 28, H); line(c, p.near, 4, x - 42, 345, x + 42, 345); line(c, p.near, 3, x - 18, 460, x + 12, 400);
    c.lineWidth = 2; c.beginPath(); c.moveTo(x + 42, 345); c.quadraticCurveTo(x + 210, 425, x + 378, 345); c.stroke();
  }
};

/** A ribbed glass research tunnel; something vast swims outside. */
const tunnel: Scene = (c, p, t) => {
  for (let i = 0; i < 5; i++) {
    const x = 90 + i * 200 + Math.sin(t * 0.005 + i) * 24;
    poly(c, p.glow + '0c', x, 0, x + 50, 0, x - 70, H, x - 210, H);
  }
  at(c, wrap(t * 0.35, 1700) - 370, 175 + Math.sin(t * 0.008) * 18, Math.sin(t * 0.008 + 1) * 0.04, () => {
    const tail = Math.sin(t * 0.03) * 24;
    c.fillStyle = p.far; c.beginPath(); c.moveTo(210, 4); c.quadraticCurveTo(110, -78, -70, -30); c.quadraticCurveTo(-160, -10, -230, tail);
    c.lineTo(-290, tail - 36); c.lineTo(-268, tail + 6); c.lineTo(-292, tail + 42); c.lineTo(-226, tail + 12);
    c.quadraticCurveTo(-60, 66, 110, 46); c.quadraticCurveTo(190, 40, 210, 4); c.fill();
    poly(c, p.mid, 60, 38, 10, 98, 104, 44); disc(c, p.glow + '88', 158, 2, 3);
  });
  const cx = 480 + sway(t, 8), cy = 300;
  halo(c, p.glow, cx, cy, 210, '38');
  poly(c, p.mid, cx - 34, cy + 22, cx + 34, cy + 22, W + 60, H + 30, -60, H + 30);
  for (let i = -3; i <= 3; i++) line(c, p.far, 2, cx + i * 10, cy + 22, cx + i * 190, H + 20);
  for (let i = 0; i < 7; i++) { // ribs, with a service light pulsing towards us
    const r = 40 * 1.55 ** i, pulse = Math.max(0, Math.sin(t * 0.03 - i * 0.8));
    ring(c, i > 4 ? p.near : p.mid, cx, cy, r, 4 + r * 0.07);
    c.globalAlpha = 0.12 + pulse * 0.4; ring(c, p.glow, cx, cy, r * 0.96, 1.5); c.globalAlpha = 1;
  }
  for (let i = 0; i < 12; i++) { // kelp against the glass
    const x = (i < 6 ? i * 34 : W - (i - 6) * 34) + sway(t, 14), h = 90 + hash(i) * 150, lean = Math.sin(t * 0.012 + i) * 26;
    c.strokeStyle = p.near; c.lineWidth = 9; c.beginPath(); c.moveTo(x, H); c.quadraticCurveTo(x - lean, H - h * 0.5, x + lean, H - h); c.stroke();
  }
};

/** A listening array tracks a ringed world across violet ridges. */
const dishes: Scene = (c, p, t) => {
  for (let i = 0; i < 60; i++) {
    c.globalAlpha = 0.25 + 0.2 * Math.sin(t * 0.02 + i * 2.1);
    box(c, p.glow, wrap(hash(i) * W - t * 0.02, W), hash(i + 99) * 320, 2, 2);
  }
  c.globalAlpha = 1; halo(c, p.glow, 245, 140, 210, '30'); disc(c, p.far, 245, 140, 74);
  at(c, 245, 140, -0.35, () => { c.scale(1, 0.2); ring(c, p.glow + '50', 0, 0, 122, 7); ring(c, p.glow + '28', 0, 0, 142, 12); });
  const ridge = (fill: string, y: number, seed: number, depth: number) => {
    const pts = [-40, H, -40, y];
    for (let i = 0; i <= 10; i++) pts.push(i * 104 - 40 + sway(t, depth), y - hash(i + seed) * 85);
    poly(c, fill, ...pts, W + 60, y, W + 60, H);
  };
  const dish = (x: number, y: number, s: number, fill: string, phase: number) => {
    poly(c, fill, x - 9 * s, y, x + 9 * s, y, x + 30 * s, y + 150 * s, x - 30 * s, y + 150 * s);
    at(c, x, y, -0.45 + Math.sin(t * 0.0035 + phase) * 0.3, () => {
      c.fillStyle = fill; c.beginPath(); c.moveTo(-80 * s, -34 * s); c.quadraticCurveTo(0, 62 * s, 80 * s, -34 * s); c.closePath(); c.fill();
      line(c, p.glow + '48', 2, -80 * s, -34 * s, 80 * s, -34 * s);
      line(c, fill, 3 * s, -48 * s, -34 * s, 0, -92 * s, 48 * s, -34 * s); disc(c, fill, 0, -92 * s, 7 * s);
      const ping = wrap(t * 0.006 + phase, 1);
      c.globalAlpha = (1 - ping) * 0.3; ring(c, p.glow, 0, -92 * s, (8 + ping * 46) * s, 1.5); c.globalAlpha = 1;
    });
  };
  ridge(p.far, 400, 3, 4);
  for (let i = 0; i < 4; i++) dish(400 + i * 150 + sway(t, 6), 350 - hash(i) * 20, 0.45, p.far, i * 0.6);
  ridge(p.mid, 470, 31, 9); dish(140 + sway(t, 12), 385, 1, p.mid, 1.2);
  dish(730 + sway(t, 18), 335, 1.6, p.near, 0.2); ridge(p.near, 545, 57, 20);
};

/** Totality: a black sun hangs over the cracked reactor core. */
const eclipse: Scene = (c, p, t) => {
  const x = 480 + sway(t, 3), y = 185;
  halo(c, p.glow, x, y, 350, '60');
  at(c, x, y, t * 0.0008, () => {
    for (let i = 0; i < 18; i++) {
      const a = i / 18 * TAU, d = 175 + hash(i) * 110 + Math.sin(t * 0.012 + i * 1.9) * 16;
      poly(c, p.glow + '18', Math.cos(a - 0.1) * 100, Math.sin(a - 0.1) * 100, Math.cos(a) * d, Math.sin(a) * d, Math.cos(a + 0.1) * 100, Math.sin(a + 0.1) * 100);
    }
  });
  disc(c, p.sky[0], x, y, 112); ring(c, p.glow + '90', x, y, 113, 2.5);
  for (let i = 0; i < 14; i++) { // skyline of snapped containment ribs
    const bx = i * 76 - 20 + sway(t, 7), h = 60 + hash(i + 5) * 120;
    poly(c, p.far, bx, H, bx + 6, H - h, bx + 22, H - h - 26, bx + 34, H - h + 18, bx + 46, H);
  }
  const kx = 480 + sway(t, 12), ky = 480, beat = 0.5 + 0.5 * Math.sin(t * 0.025);
  halo(c, p.glow, kx, ky, 250, '48');
  poly(c, p.mid, kx - 190, H, kx - 168, 430, kx - 96, 366, kx - 22, 350, kx - 48, 408, kx - 6, 452, kx - 30, H);
  poly(c, p.mid, kx + 190, H, kx + 172, 424, kx + 110, 372, kx + 40, 362, kx + 18, 412, kx + 44, 460, kx + 8, H);
  c.globalAlpha = 0.25 + beat * 0.35; line(c, p.glow, 3, kx - 22, 350, kx - 48, 408, kx - 6, 452, kx - 30, H); line(c, p.glow, 3, kx + 40, 362, kx + 18, 412, kx + 44, 460, kx + 8, H); c.globalAlpha = 1;
  for (let i = 0; i < 11; i++) { // debris held aloft by the core
    const s = 7 + hash(i) * 17, fx = kx + (i - 5) * 62, fy = 320 - hash(i + 40) * 90 + Math.sin(t * 0.01 + i * 1.3) * 12;
    at(c, fx, fy, t * 0.003 * (i % 2 ? 1 : -1) + i, () => poly(c, p.near, -s, -s * 0.4, s * 0.2, -s, s, s * 0.1, -s * 0.1, s * 0.8));
  }
  for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
    const px = 480 + side * (300 + i * 95) + sway(t, 20), top = 330 - i * 70;
    poly(c, p.near, px - 24, H, px - 18, top + 30, px - side * 34, top, px + 18, top + 12, px + 24, H);
  }
};

const SCENES: Scene[] = [assembly, turbines, stacks, tunnel, dishes, eclipse];

/** Paint sector 0..5 (stray values are clamped) behind tiles and entities; `t` is in 60 Hz ticks. */
export function sectorScene(c: CanvasRenderingContext2D, sector: number, t: number): void {
  const s = Math.max(0, Math.min(SCENES.length - 1, Math.floor(sector) || 0)), p = PALETTES[s];
  c.save(); c.globalAlpha = 1; c.lineCap = 'round'; c.lineJoin = 'round';
  const sky = c.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, p.sky[0]); sky.addColorStop(0.55, p.sky[1]); sky.addColorStop(1, p.sky[2]);
  c.fillStyle = sky; c.fillRect(0, 0, W, H);
  c.beginPath(); c.rect(0, 0, W, H); c.clip();
  SCENES[s](c, p, t);
  for (let i = 0; i < 44; i++) { // dust, bubbles or embers; larger motes drift faster
    const depth = 0.4 + hash(i + 200), size = 1 + depth * 1.6;
    c.globalAlpha = 0.16 + 0.14 * Math.sin(t * 0.03 + i);
    box(c, p.glow, wrap(hash(i) * W + t * p.drift[0] * depth + Math.sin(t * 0.01 + i) * 9, W + 8) - 4, wrap(hash(i + 70) * H + t * p.drift[1] * depth, H + 8) - 4, size, size);
  }
  c.globalAlpha = 1;
  const haze = c.createLinearGradient(0, 0, 0, H); // settle contrast so gameplay stays legible
  haze.addColorStop(0, p.near + '88'); haze.addColorStop(0.45, p.near + '22'); haze.addColorStop(1, p.near + '77');
  c.fillStyle = haze; c.fillRect(0, 0, W, H);
  c.restore();
}
