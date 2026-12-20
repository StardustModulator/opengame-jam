// Menu geometry for the canvas screens, in CSS pixels. Pure and import-free, so scripts/check-menu.ts can test it in node.
// `u` is the interface scale. Touch targets never drop below 44px, whatever the scale.
export interface Box { x: number; y: number; w: number; h: number }

export const menuScale = (cw: number, ch: number) => Math.max(0.7, Math.min(1.8, Math.min(cw / 1500, ch / 860)));
const short = (ch: number) => ch < 400; // phones on their side

export function titleLayout(cw: number, ch: number, u: number) {
  const gap = Math.max(8, 12 * u), main = Math.max(52, 66 * u), row = Math.max(44, 50 * u), foot = Math.max(34, 44 * u);
  const w = Math.min(cw - 24, Math.max(520, 640 * u)), x = (cw - w) / 2, stacked = w < 500;
  const block = main + gap + row + (stacked ? gap + row : 0);
  const top = Math.min(ch * 0.7, ch - foot - block - 4), y = top + main + gap;
  const half = stacked ? (w - gap) / 2 : (w - gap * 2) * 0.24;
  const rehearse = stacked ? { x, y: y + row + gap, w, h: row } : { x: x + (half + gap) * 2, y, w: w - (half + gap) * 2, h: row };

  // Above the buttons: kicker, name, tagline, then the robot parade when there is room for it.
  const kick = Math.max(12, 16 * u), tag = Math.max(15, 21 * u), name = Math.min(104 * u, (cw - 32) / 9.2), pad = Math.max(8, name * 0.32);
  const head = kick + name + tag + pad * 2, fit = Math.min(2.4 * u, (cw / 2 - 12) / 110, (top - head - 24) / 95);
  const scene = fit >= 0.9 ? fit : 0, free = Math.max(0, top - head - scene * 95), lead = free * (scene ? 0.45 : 0.5);
  const nameY = lead + kick + pad + name / 2, cw2 = Math.max(88, 104 * u);
  return {
    play: { x, y: top, w, h: main }, levels: { x, y, w: half, h: row }, settings: { x: x + half + gap, y, w: half, h: row }, rehearse,
    credits: { x: cw - 12 - cw2, y: 8, w: cw2, h: 44 },
    kick, kickY: lead + kick / 2, name, nameY, tag, tagY: nameY + name / 2 + pad + tag / 2,
    scene, floor: top - free * 0.2 - 14 * scene, // scale of the parade (0 hides it) and the y of its belt
    hint: Math.max(12, 14 * u), hintY: top + block + foot / 2,
  };
}

/** A centred panel with a title, `n` rows and an optional hint line: pause and settings. */
export function listLayout(cw: number, ch: number, u: number, n: number, width: number, hinted: boolean) {
  const tight = short(ch), pad = tight ? 8 : Math.max(18, 26 * u), gap = tight ? 4 : Math.max(8, 12 * u);
  const row = Math.max(44, 48 * u), title = Math.max(22, 30 * u), hint = Math.max(12, 14 * u);
  const w = Math.min(cw - 24, Math.max(300, width * u)), list = n * row + (n - 1) * gap;
  const h = pad * 2 + title + gap * 1.5 + list + (hinted ? gap + hint : 0), x = (cw - w) / 2, y = (ch - h) / 2;
  const top = y + pad + title + gap * 1.5;
  return {
    panel: { x, y, w, h }, title, titleY: y + pad + title / 2,
    items: Array.from({ length: n }, (_, i): Box => ({ x: x + pad, y: top + i * (row + gap), w: w - pad * 2, h: row })),
    hint, hintY: top + list + gap + hint / 2,
  };
}

/** The result panel: title, gears, four lines of results, Retry and Next, Review run, then the key line. */
export function wonLayout(cw: number, ch: number, u: number) {
  const tight = short(ch), pad = tight ? 8 : Math.max(16, 26 * u), gap = tight ? 6 : Math.max(8, 13 * u);
  const title = Math.max(22, 34 * u), gear = Math.max(12, 24 * u), step = Math.max(15, 23 * u), row = Math.max(44, 50 * u), hint = Math.max(12, 13 * u);
  const w = Math.min(cw - 24, Math.max(420, 640 * u));
  const h = pad * 2 + title + gear * 2 + step * 4 + row * 2 + hint + gap * 5, x = (cw - w) / 2, y = (ch - h) / 2;
  const gears = y + pad + title + gap, text = gears + gear * 2 + gap, buttons = text + step * 4 + gap, half = (w - pad * 2 - gap) / 2;
  const review = buttons + row + gap;
  return {
    panel: { x, y, w, h }, inner: w - pad * 2, title, titleY: y + pad + title / 2, gear, gearY: gears + gear,
    lines: [0, 1, 2, 3].map((i) => text + step * (i + 0.5)),
    retry: { x: x + pad, y: buttons, w: half, h: row }, next: { x: x + pad + half + gap, y: buttons, w: half, h: row },
    review: { x: x + pad, y: review, w: w - pad * 2, h: row }, hint, hintY: review + row + gap / 2 + hint / 2 + pad / 4,
  };
}

export function endLayout(cw: number, ch: number, u: number) {
  const gap = Math.max(8, 14 * u), w = Math.min(Math.max(150, 210 * u), (cw - 24 - gap) / 2), h = Math.max(44, 50 * u), y = ch * 0.7, hint = Math.max(12, 13 * u);
  return { levels: { x: cw / 2 - w - gap / 2, y, w, h }, credits: { x: cw / 2 + gap / 2, y, w, h }, hint, hintY: y + h + gap + hint / 2 };
}

/** Level select: the board keeps 84 scaled px free for BACK. Small screens need more, so the board gets a shorter canvas. */
export function boardLayout(cw: number, ch: number) {
  const s = Math.min(cw / 1280, ch / 720), foot = Math.max(84 * s, 56), w = Math.max(104, 180 * s), h = Math.max(44, 44 * s);
  return { s, h: ch - (foot - 84 * s), back: { x: (cw - w) / 2, y: ch - foot + (foot - h) / 2, w, h }, footY: ch - foot / 2 };
}
