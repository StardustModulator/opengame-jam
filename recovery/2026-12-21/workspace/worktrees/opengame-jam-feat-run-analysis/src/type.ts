// Canvas type. Dune Rise for names, titles and buttons; Roboto for dense small text and numbers.
// Dune Rise is very wide, so every label can shrink, wrap or (last resort) condense to fit.
type Ctx = CanvasRenderingContext2D;
/** Characters a face lacks fall back one by one to sans-serif, so no symbol or unit is ever dropped. */
export const FACE = '"Dune Rise", sans-serif';
export const BODY = 'Roboto, sans-serif';
export const STRONG = `700|${BODY}`; // the bundled bold cut, never a synthetic one
const font = (px: string, face: string) => (face === STRONG ? `700 ${px}px ${BODY}` : `${px}px ${face}`);
/** One entry per bundled file, for document.fonts.load. */
export const FONTS = [FACE, BODY, STRONG].map((face) => font('16', face));

const units = new Map<string, number>();
/** Widths measured before the fonts arrived belong to the fallback face. */
export const resetType = () => units.clear();

/** Width of `s` at 1px. Leaves the context font changed. */
export function unit(c: Ctx, s: string, face = FACE): number {
  const key = `${face}|${s}`;
  let w = units.get(key);
  if (w === undefined) {
    if (units.size > 600) units.clear(); // the run clock makes a new string every tick
    c.font = font('100', face); w = c.measureText(s).width / 100;
    units.set(key, w);
  }
  return w;
}

/** Draw `s`, shrinking it to `max`. Below 11px it condenses instead of shrinking further. Returns the drawn width. */
export function label(c: Ctx, s: string, x: number, y: number, size: number, max = Infinity, face = FACE): number {
  const u = unit(c, s, face);
  const px = u * size <= max ? size : Math.max(Math.min(size, 11), max / u);
  c.font = font(px.toFixed(2), face);
  if (u * px > max + 0.5) { c.fillText(s, x, y, max); return max; }
  c.fillText(s, x, y);
  return u * px;
}

/** Greedy wrap at `size`; whatever does not fit in `lines` stays on the last line for label() to shrink. */
export function wrap(c: Ctx, s: string, size: number, max: number, lines = 2, face = FACE): string[] {
  const out: string[] = [];
  let row = '';
  for (const word of s.split(' ')) {
    const next = row ? `${row} ${word}` : word;
    if (row && out.length < lines - 1 && unit(c, next, face) * size > max) { out.push(row); row = word; }
    else row = next;
  }
  return [...out, row];
}
