// Canvas type in Dune Rise. The face is very wide, so every label can shrink, wrap or (last resort) condense to fit.
type Ctx = CanvasRenderingContext2D;
/** Characters the face lacks fall back one by one to sans-serif, so no symbol or unit is ever dropped. */
export const FACE = '"Dune Rise", sans-serif';

const units = new Map<string, number>();
/** Widths measured before the font arrived belong to the fallback face. */
export const resetType = () => units.clear();

/** Width of `s` at 1px. Leaves the context font changed. */
export function unit(c: Ctx, s: string): number {
  let w = units.get(s);
  if (w === undefined) {
    if (units.size > 600) units.clear(); // the run clock makes a new string every tick
    c.font = `100px ${FACE}`; w = c.measureText(s).width / 100;
    units.set(s, w);
  }
  return w;
}

/** Draw `s`, shrinking it to `max`. Below 11px it condenses instead of shrinking further. Returns the drawn width. */
export function label(c: Ctx, s: string, x: number, y: number, size: number, max = Infinity): number {
  const u = unit(c, s);
  const px = u * size <= max ? size : Math.max(Math.min(size, 11), max / u);
  c.font = `${px.toFixed(2)}px ${FACE}`;
  if (u * px > max + 0.5) { c.fillText(s, x, y, max); return max; }
  c.fillText(s, x, y);
  return u * px;
}

/** Greedy wrap at `size`; whatever does not fit in `lines` stays on the last line for label() to shrink. */
export function wrap(c: Ctx, s: string, size: number, max: number, lines = 2): string[] {
  const out: string[] = [];
  let row = '';
  for (const word of s.split(' ')) {
    const next = row ? `${row} ${word}` : word;
    if (row && out.length < lines - 1 && unit(c, next) * size > max) { out.push(row); row = word; }
    else row = next;
  }
  return [...out, row];
}
