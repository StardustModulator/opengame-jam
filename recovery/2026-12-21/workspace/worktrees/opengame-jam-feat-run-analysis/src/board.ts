// Sector board: the 6x6 mission select as one console. Pure function of its arguments: no state, clock or randomness.
type Ctx = CanvasRenderingContext2D;
type Item = { name: string; sector: number; locked: boolean; gears: number; fragment: boolean };
type Rect = { x: number; y: number; w: number; h: number };
const TAU = Math.PI * 2, FACE = '"Dune Rise", sans-serif', BODY = 'Roboto, sans-serif'; // same faces as type.ts; no imports, so plain node can load this file
const WHITE = '#f2f6ff', DIM = '#8d9ac4', AMBER = '#ffc35a', DIAMOND = '#e5abff';
const SECTORS = ['Assembly', 'Turbines', 'Foundry', 'Abyss', 'Array', 'Eclipse'];
const ACCENTS = ['#f0cf6a', '#4fe3b0', '#ff8148', '#4db2ff', '#b596ff', '#ff5f8f'];

function line(c: Ctx, ...p: number[]) {
  c.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
}
function ring(c: Ctx, x: number, y: number, r: number, a = 0, b = TAU) {
  c.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); c.arc(x, y, r, a, b);
}
function gear(c: Ctx, x: number, y: number, r: number) {
  c.beginPath();
  for (let i = 0; i < 28; i++) {
    const a = (i + 0.5) / 28 * TAU, q = i % 4 < 2 ? r : r * 0.72;
    if (i) c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); else c.moveTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  c.closePath(); ring(c, x, y, r * 0.32); c.fill('evenodd');
}
function diamond(c: Ctx, x: number, y: number, r: number) {
  c.fillStyle = DIAMOND; c.beginPath(); line(c, x, y - r, x + r * 0.75, y, x, y + r, x - r * 0.75, y); c.closePath(); c.fill();
  c.fillStyle = WHITE; c.beginPath(); line(c, x, y - r, x, y, x - r * 0.75, y); c.closePath(); c.fill();
}
/** Panel outline with the top-right and bottom-left corners cut. */
function plate(c: Ctx, { x, y, w, h }: Rect, cut: number, inset = 0) {
  const l = x + inset, t = y + inset, r = x + w - inset, b = y + h - inset;
  c.beginPath(); line(c, l, t, r - cut, t, r, t + cut, r, b, l + cut, b, l, b - cut); c.closePath();
}

// Sector emblems, each a path inside the unit circle.
const EMBLEMS: ((c: Ctx) => void)[] = [
  (c) => { // Assembly: interlocked cube in a hex frame
    for (const r of [1, 0.56]) { line(c, 0, -r, r * 0.87, -r / 2, r * 0.87, r / 2, 0, r, -r * 0.87, r / 2, -r * 0.87, -r / 2); c.closePath(); }
    line(c, -0.49, -0.28, 0, 0, 0.49, -0.28); line(c, 0, 0, 0, 0.56);
  },
  (c) => { // Turbines: swept blades around a hub
    ring(c, 0, 0, 1); ring(c, 0, 0, 0.2);
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * TAU, p = (r: number, d: number): [number, number] => [Math.cos(a + d) * r, Math.sin(a + d) * r];
      c.moveTo(...p(0.2, 0)); c.quadraticCurveTo(...p(0.62, -0.35), ...p(0.86, 0.25)); c.quadraticCurveTo(...p(0.6, 0.45), ...p(0.2, 0.7));
    }
  },
  (c) => { // Foundry: flame over a crucible
    line(c, -0.8, 0.2, 0.8, 0.2, 0.5, 0.95, -0.5, 0.95); c.closePath();
    c.moveTo(0, -1); c.bezierCurveTo(0.2, -0.6, 0.62, -0.4, 0.4, 0.2); c.lineTo(-0.4, 0.2); c.bezierCurveTo(-0.6, -0.2, -0.1, -0.4, 0, -1);
    line(c, -1, 0.2, -0.8, 0.2); line(c, 0.8, 0.2, 1, 0.2);
  },
  (c) => { // Abyss: swells above a sounding arrow
    for (const [y, r] of [[-0.6, 0.78], [-0.2, 0.94]]) { c.moveTo(-r, y); c.bezierCurveTo(-r / 2, y - 0.42, -r / 4, y + 0.42, 0, y); c.bezierCurveTo(r / 4, y - 0.42, r / 2, y + 0.42, r, y); }
    line(c, -0.66, 0.2, 0, 0.56, 0.66, 0.2); line(c, -0.36, 0.58, 0, 0.95, 0.36, 0.58);
  },
  (c) => { // Array: dish mast with signal arcs
    ring(c, 0, -0.2, 0.15);
    for (const r of [0.45, 0.78]) { ring(c, 0, -0.2, r, -0.75, 0.75); ring(c, 0, -0.2, r, Math.PI - 0.75, Math.PI + 0.75); }
    line(c, 0, -0.05, -0.42, 0.9, 0.42, 0.9); c.closePath(); line(c, -0.22, 0.45, 0.22, 0.45);
  },
  (c) => { // Eclipse: occluded disc and corona
    ring(c, 0, 0, 0.62); ring(c, 0.16, -0.1, 0.43);
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, r = i % 3 ? 0.86 : 1; line(c, Math.cos(a) * 0.74, Math.sin(a) * 0.74, Math.cos(a) * r, Math.sin(a) * r); }
  },
];
function emblem(c: Ctx, k: number, x: number, y: number, r: number, alpha: number) {
  c.save(); c.translate(x, y); c.scale(r, r); c.beginPath(); EMBLEMS[k](c);
  c.strokeStyle = c.fillStyle = ACCENTS[k]; c.lineWidth = 0.1; c.lineJoin = c.lineCap = 'round';
  c.globalAlpha = alpha * 0.2; c.fill('evenodd'); c.globalAlpha = alpha; c.stroke(); c.restore();
}

/** Paint the whole board and return its card rects in mission order. The bottom 84 scaled px stay clear for BACK. */
export function drawBoard(ctx: Ctx, w: number, h: number, items: Item[], selected: number, hover: { x: number; y: number }, practice: boolean): Rect[] {
  const c = ctx, s = Math.min(w / 1280, h / 720), pad = 24 * s, rail = 132 * s, gx = 10 * s, gy = 8 * s, top = 80 * s;
  const cw = (w - pad * 2 - rail - gx * 5) / 6, ch = (h - top - 92 * s - gy * 5) / 6, cut = 11 * s;
  const rects = Array.from({ length: 36 }, (_, i): Rect => ({ x: pad + rail + (i % 6) * (cw + gx), y: top + Math.floor(i / 6) * (ch + gy), w: cw, h: ch }));
  const hue = (i: number) => Math.max(0, Math.min(5, Math.floor(items[i]?.sector ?? i / 6)));
  // Dune Rise is wide: shrink to `max`, condense below 9.5px. Small counts and lock hints use Roboto. Returns the drawn width.
  const say = (t: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'left', max = Infinity, face = FACE) => {
    c.font = `${size}px ${face}`;
    const full = c.measureText(t).width, px = full > max ? Math.max(Math.min(size, 9.5), size * max / full) : size, w = full * px / size;
    c.font = `${px}px ${face}`; c.textAlign = align; c.fillStyle = color;
    if (w > max + 0.5) c.fillText(t, x, y, max); else c.fillText(t, x, y);
    return Math.min(w, max);
  };
  c.save(); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.textBaseline = 'middle'; c.lineJoin = 'miter';

  // Backdrop: deep space, a key light in the focused sector's colour, stars, and a lit console deck.
  const focus = rects[selected], lit = ACCENTS[focus ? hue(selected) : 3];
  const sky = c.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#29094a'); sky.addColorStop(0.5, '#130a26'); sky.addColorStop(1, '#07030f');
  c.fillStyle = sky; c.fillRect(0, 0, w, h);
  const key = c.createRadialGradient(w * 0.5, -h * 0.1, 0, w * 0.5, -h * 0.1, w * 0.6);
  key.addColorStop(0, lit + '38'); key.addColorStop(1, lit + '00'); c.fillStyle = key; c.fillRect(0, 0, w, h);
  for (let i = 1; i <= 90; i++) {
    const a = Math.abs(Math.sin(i * 127.1) * 43758.5) % 1, b = Math.abs(Math.sin(i * 311.7) * 24634.6) % 1;
    c.fillStyle = WHITE; c.globalAlpha = 0.08 + a * b * 0.4; c.fillRect(a * w, b * h, (1 + b) * s, (1 + b) * s);
  }
  c.globalAlpha = 1; c.strokeStyle = lit + '88'; c.lineWidth = 1.5 * s; c.beginPath();
  line(c, pad, 68 * s, w / 2 - 270 * s, 68 * s, w / 2 - 256 * s, 62 * s, w / 2 + 256 * s, 62 * s, w / 2 + 270 * s, 68 * s, w - pad, 68 * s); c.stroke();

  // Header: focused sector, title, recovered totals.
  say(practice ? 'REHEARSAL   /   NO SAVE' : 'MISSION SELECT', w / 2, 36 * s, 30 * s, WHITE, 'center', 490 * s);
  const small = Math.max(10, 14 * s), hy = 40 * s;
  if (focus) say(`SECTOR ${hue(selected) + 1}  ${SECTORS[hue(selected)].toUpperCase()}`, pad, hy, small, lit, 'left', w / 2 - 280 * s - pad);
  const total = items.reduce((n, it) => n + it.gears, 0), found = items.filter((it) => it.fragment).length;
  let edge = w - pad - say(`${total} / ${items.length * 3}`, w - pad, hy, small, AMBER, 'right', Infinity, BODY) - small;
  gear(c, edge, hy, 0.57 * small); edge -= 1.6 * small;
  if (found) { edge -= say(`${found}`, edge, hy, small, DIAMOND, 'right', Infinity, BODY) + small; diamond(c, edge, hy, 0.57 * small); }

  // Sector rail: a lit strip behind each row, its emblem and its name.
  SECTORS.forEach((name, k) => {
    const y = rects[k * 6].y, strip = c.createLinearGradient(pad, 0, w - pad, 0);
    strip.addColorStop(0, ACCENTS[k] + '40'); strip.addColorStop(0.16, ACCENTS[k] + '12'); strip.addColorStop(1, ACCENTS[k] + '08');
    c.fillStyle = strip; c.fillRect(pad, y, w - pad * 2, ch);
    c.fillStyle = ACCENTS[k]; c.fillRect(pad, y, 3 * s, ch);
    emblem(c, k, pad + rail / 2, y + ch * 0.38, 21 * s, 1);
    say(name, pad + rail / 2, y + ch * 0.82, Math.max(10, 14 * s), WHITE, 'center', rail - 10 * s);
  });
  if (focus) { // the halo goes under every card so neighbours stay crisp
    c.save(); c.shadowColor = lit; c.shadowBlur = 22 * s; c.fillStyle = '#0a1024'; plate(c, focus, cut); c.fill(); c.restore();
  }

  rects.forEach((r, i) => {
    const it = items[i]; if (!it) return;
    const { x, y } = r, k = hue(i), col = ACCENTS[k], locked = it.locked && !practice, on = i === selected;
    const over = hover.x >= x && hover.x <= x + cw && hover.y >= y && hover.y <= y + ch;
    plate(c, r, cut); c.fillStyle = locked ? '#0a0f1f' : '#0f1833'; c.fill();
    const wash = c.createLinearGradient(x, y, x + cw, y + ch);
    wash.addColorStop(0, col + (locked ? '0c' : on ? '58' : '2a')); wash.addColorStop(1, col + (locked ? '04' : on ? '20' : '08'));
    c.fillStyle = wash; c.fill();
    if (over) { c.fillStyle = 'rgba(242,246,255,0.09)'; c.fill(); }
    c.save(); c.clip(); emblem(c, k, x + cw * 0.84, y + ch * 0.74, ch * 0.46, locked ? 0.07 : 0.16); c.restore();
    plate(c, r, cut, 1);
    c.strokeStyle = on ? (locked ? 'rgba(122,136,179,0.8)' : col) : over ? 'rgba(242,246,255,0.6)' : col + (locked ? '26' : '66');
    c.lineWidth = on ? 2 : 1; c.stroke();
    if (on) { // focus brackets in the two square corners
      const l = x + 5 * s, t = y + 5 * s, e = x + cw - 5 * s, b = y + ch - 5 * s, q = 11 * s;
      c.strokeStyle = WHITE; c.lineWidth = Math.max(1.5, 2 * s); c.beginPath(); line(c, l, t + q, l, t, l + q, t); line(c, e - q, b, e, b, e, b - q); c.stroke();
    }
    const ty = y + ch * 0.29, left = x + 13 * s, right = x + cw - 17 * s;
    const number = say(String(i + 1).padStart(2, '0'), left, ty, 21 * s, locked ? '#66749f' : col);
    if (locked) {
      c.fillStyle = c.strokeStyle = DIM; c.lineWidth = 1.6 * s; c.fillRect(right - 5 * s, ty - 1 * s, 10 * s, 8 * s);
      c.beginPath(); ring(c, right, ty - 1 * s, 3.4 * s, Math.PI, TAU); c.stroke();
      say(i ? `CLEAR ${String(i).padStart(2, '0')}` : 'LOCKED', right - 10 * s, ty + 1 * s, Math.max(9, 11 * s), DIM, 'right', right - 16 * s - left - number, BODY);
    } else {
      for (let g = 0; g < 3; g++) { c.fillStyle = g < it.gears ? AMBER : 'rgba(141,154,196,0.28)'; gear(c, right - (2 - g) * 18 * s, ty, 7.5 * s); }
      if (it.fragment) diamond(c, right - 57 * s, ty, 8 * s);
    }
    const size = Math.max(10, 14 * s), room = cw - 25 * s, tone = locked ? '#94a1ca' : WHITE, ny = y + ch * 0.68;
    c.font = `${size}px ${FACE}`;
    const gap = it.name.lastIndexOf(' '), rows = gap > 0 && c.measureText(it.name).width > room ? [it.name.slice(0, gap), it.name.slice(gap + 1)] : [it.name];
    rows.forEach((t, n) => say(t, left, ny + (n - (rows.length - 1) / 2) * size * 1.08, size, tone, 'left', room));
  });
  c.restore();
  return rects;
}