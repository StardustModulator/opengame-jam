// Checks src/menu.ts: every menu fits, nothing overlaps and targets stay touchable from small phones to ultrawide.
import assert from 'node:assert/strict';
import { boardLayout, endLayout, listLayout, menuScale, titleLayout, wonLayout, type Box } from '../src/menu.ts';

const SIZES = [[320, 568], [390, 844], [568, 320], [667, 375], [844, 390], [720, 1280], [800, 600], [1024, 640], [1280, 800], [1920, 1080], [3440, 1440]];
const EPS = 0.01;
const hit = (a: Box, b: Box) => a.x < b.x + b.w - EPS && b.x < a.x + a.w - EPS && a.y < b.y + b.h - EPS && b.y < a.y + a.h - EPS;

for (const [w, h] of SIZES) {
  const u = menuScale(w, h), at = `${w}x${h}`;
  const inside = (b: Box, name: string, out: Box = { x: 0, y: 0, w, h }) =>
    assert(b.w > 0 && b.h > 0 && b.x >= out.x - EPS && b.y >= out.y - EPS && b.x + b.w <= out.x + out.w + EPS && b.y + b.h <= out.y + out.h + EPS, `${name} leaves its space at ${at}: ${JSON.stringify(b)}`);
  const targets = (boxes: Box[], name: string, out?: Box) => boxes.forEach((b, i) => {
    inside(b, `${name} ${i}`, out);
    assert(b.h >= 44 && b.w >= 44, `${name} ${i} is too small to touch at ${at}`);
    boxes.slice(i + 1).forEach((c) => assert(!hit(b, c), `${name} targets overlap at ${at}`));
  });
  const line = (y: number, size: number, top: number, bottom: number, name: string) => assert(y - size / 2 >= top - EPS && y + size / 2 <= bottom + EPS, `${name} is cut off at ${at}`);

  const t = titleLayout(w, h, u);
  targets([t.play, t.levels, t.settings, t.rehearse, t.credits], 'title');
  line(t.kickY, t.kick, 0, t.nameY - t.name / 2, 'kicker');
  line(t.nameY, t.name, t.kickY + t.kick / 2, t.tagY - t.tag / 2, 'name');
  line(t.tagY, t.tag, t.nameY + t.name / 2, t.play.y, 'tagline');
  line(t.hintY, t.hint, Math.max(t.levels.y + t.levels.h, t.rehearse.y + t.rehearse.h), h, 'title hint');
  if (t.scene) assert(t.floor - 61 * t.scene >= t.tagY + t.tag / 2 - EPS && t.floor + 14 * t.scene <= t.play.y + EPS, `the parade collides at ${at}`);

  for (const [n, width, hint] of [[4, 380, false], [5, 640, true]] as const) {
    const l = listLayout(w, h, u, n, width, hint);
    inside(l.panel, 'panel'); targets(l.items, 'list', l.panel);
    line(l.titleY, l.title, l.panel.y, l.items[0].y, 'list title');
    if (hint) line(l.hintY, l.hint, l.items[n - 1].y + l.items[n - 1].h, l.panel.y + l.panel.h, 'list hint');
  }

  const r = wonLayout(w, h, u);
  inside(r.panel, 'result panel'); targets([r.retry, r.next, r.review], 'result', r.panel);
  line(r.titleY, r.title, r.panel.y, r.gearY - r.gear, 'result title');
  r.lines.forEach((y, i) => line(y, 12, i ? r.lines[i - 1] : r.gearY + r.gear, r.retry.y, `result line ${i}`));
  line(r.hintY, r.hint, r.review.y + r.review.h, r.panel.y + r.panel.h, 'result hint');

  const e = endLayout(w, h, u);
  targets([e.levels, e.credits], 'end'); line(e.hintY, e.hint, e.levels.y + e.levels.h, h, 'end hint');

  const b = boardLayout(w, h);
  targets([b.back], 'board'); assert(b.h > 0 && b.h - 84 * Math.min(w / 1280, b.h / 720) <= b.back.y + EPS, `cards reach BACK at ${at}`);
}
console.log(`menus: ${SIZES.length} sizes, bounds, overlap, reading order and 44px targets passed`);
