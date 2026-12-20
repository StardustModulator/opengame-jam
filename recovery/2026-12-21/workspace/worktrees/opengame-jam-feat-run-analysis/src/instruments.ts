// Draws the bundled menu artwork on the canvas. index.html holds the <img> elements, so the Vite build and the portable
// file each resolve one set of URLs. Until an image has decoded (or if it cannot), the menu simply shows its label.
export type Icon = 'play' | 'pause' | 'rotate-ccw' | 'step-forward' | 'route';
const art = (name: string) => document.getElementById(`art-${name}`) as HTMLImageElement | null;
const ready = (img: HTMLImageElement | null): img is HTMLImageElement => !!img?.complete && img.naturalWidth > 0;

const tinted = new Map<string, HTMLCanvasElement>();
/** A Lucide icon centred on (x, y). Its strokes are black in the file, so each colour and size is tinted once. */
export function icon(c: CanvasRenderingContext2D, name: Icon, x: number, y: number, size: number, color: string, flip = false) {
  const img = art(name), px = Math.max(1, Math.round(size * c.getTransform().a));
  if (!ready(img)) return;
  const key = `${name}|${color}|${px}`;
  let tile = tinted.get(key);
  if (!tile) {
    if (tinted.size > 80) tinted.clear(); // window resizes make new sizes
    tile = document.createElement('canvas'); tile.width = tile.height = px;
    const t = tile.getContext('2d')!;
    t.drawImage(img, 0, 0, px, px); t.globalCompositeOperation = 'source-in'; t.fillStyle = color; t.fillRect(0, 0, px, px);
    tinted.set(key, tile);
  }
  c.save(); c.translate(x, y); if (flip) c.scale(-1, 1);
  c.drawImage(tile, -size / 2, -size / 2, size, size); c.restore();
}

/** The Mission Data Symbol (FreeGameAssets, CC0), centred on (x, y). Returns false if it is not available. */
export function emblem(c: CanvasRenderingContext2D, x: number, y: number, size: number) {
  const img = art('emblem');
  if (!ready(img)) return false;
  c.drawImage(img, x - size / 2, y - size / 2, size, size);
  return true;
}

const creditsLink = () => document.getElementById('credits') as HTMLAnchorElement | null;
/** What the review dialog needs: the same artwork and the same credits file. */
export const reviewArt = () => ({ emblem: art('emblem')?.src ?? '', credits: creditsLink()?.href ?? '' });
export const openCredits = () => creditsLink()?.click();
