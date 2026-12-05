import type { LevelDef } from './levels';

export const T = 32;            // tile size in world px
export const BW = 22, BH = 28;  // robot body size
export const MAX_REC = 60 * 90; // 90 s per take

// Movement tuning (per 60 Hz tick)
const ACC_G = 0.75, ACC_A = 0.5, FRICTION = 0.72, MAX_VX = 3.4;
const GRAV = 0.5, JUMP_V = 9.3, CUT_MULT = 2.4, MAX_VY = 11;
const COYOTE = 6, BUFFER = 7;

export interface Input { left: boolean; right: boolean; jumpHeld: boolean; jumpPressed: boolean; }
export interface Rect { x: number; y: number; w: number; h: number; }
export interface Plate extends Rect { ch: number; pressed: boolean; tx: number; ty: number; }
export interface Door { tx: number; ty: number; ch: number; open: number; solid: boolean; }
export interface Laser { tx: number; ty: number; ch: number; on: boolean; vertical: boolean; }
export interface Take { xs: Float32Array; ys: Float32Array; len: number; }

export type SimEvent =
  | { k: 'jump'; x: number; y: number }
  | { k: 'land'; x: number; y: number; v: number }
  | { k: 'die'; x: number; y: number; cause: 'spike' | 'laser' | 'fall' }
  | { k: 'plate'; on: boolean; x: number; y: number }
  | { k: 'door'; open: boolean; ch: number }
  | { k: 'freeze'; x: number; y: number }
  | { k: 'win'; x: number; y: number };

const overlap = (a: Rect, b: Rect) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

export class Player {
  x = 0; y = 0; vx = 0; vy = 0; facing = 1;
  onGround = false; groundEcho = -1; coyote = 0; buffer = 0;
  squash = 0; // + = stretched tall, - = squashed
  walk = 0;
}

export class Sim {
  readonly def: LevelDef;
  readonly cols: number; readonly rows: number;
  readonly grid: string[][];
  spawn = { x: 0, y: 0 };
  exit: Rect = { x: 0, y: 0, w: 0, h: 0 };
  plates: Plate[] = [];
  doors: Door[] = [];
  lasers: Laser[] = [];
  spikes: Rect[] = [];
  channels = [false, false];
  takes: Take[] = [];
  recX: number[] = []; recY: number[] = [];
  p = new Player();
  t = 0;                // tick of current attempt
  status: 'play' | 'dead' | 'won' = 'play';
  deadTimer = 0;
  events: SimEvent[] = [];
  attempts = 1;
  totalTicks = 0;

  constructor(def: LevelDef) {
    this.def = def;
    this.rows = def.map.length; this.cols = def.map[0].length;
    this.grid = def.map.map((r) => r.split(''));
    for (let ty = 0; ty < this.rows; ty++) for (let tx = 0; tx < this.cols; tx++) {
      const c = this.grid[ty][tx];
      const x = tx * T, y = ty * T;
      if (c === 'S') this.spawn = { x: x + (T - BW) / 2, y: y + T - BH };
      else if (c === 'E') this.exit = { x: x - 4, y: y + 4, w: T + 8, h: T - 4 };
      else if (c === '^') this.spikes.push({ x: x + 3, y: y + T * 0.55, w: T - 6, h: T * 0.45 });
      else if (c === 'a' || c === 'b') this.plates.push({ x: x + 3, y: y + T - 7, w: T - 6, h: 7, ch: c === 'a' ? 0 : 1, pressed: false, tx, ty });
      else if (c === 'A' || c === 'B') this.doors.push({ tx, ty, ch: c === 'A' ? 0 : 1, open: 0, solid: true });
      else if (c === 'X' || c === 'Y') {
        const ch = c === 'X' ? 0 : 1;
        const vertical = (this.grid[ty - 1]?.[tx] === c) || (this.grid[ty + 1]?.[tx] === c);
        this.lasers.push({ tx, ty, ch, on: true, vertical });
      }
    }
    this.restart(false);
  }

  /** Start a fresh attempt from t = 0 (echoes rewind too). */
  restart(countAttempt = true) {
    const p = this.p;
    p.x = this.spawn.x; p.y = this.spawn.y; p.vx = 0; p.vy = 0; p.facing = 1;
    p.onGround = true; p.groundEcho = -1; p.coyote = 0; p.buffer = 0; p.squash = 0;
    this.t = 0; this.status = 'play'; this.deadTimer = 0;
    this.recX = [p.x]; this.recY = [p.y];
    if (countAttempt) this.attempts++;
    this.updateChannels(true);
  }

  canCommit() { return this.status === 'play' && this.takes.length < this.def.tapes && this.recX.length > 1; }

  commitTake(): boolean {
    if (!this.canCommit()) return false;
    const len = this.recX.length;
    this.takes.push({ xs: Float32Array.from(this.recX), ys: Float32Array.from(this.recY), len });
    const fx = this.recX[len - 1], fy = this.recY[len - 1];
    this.restart();
    this.events.push({ k: 'freeze', x: fx + BW / 2, y: fy + BH / 2 });
    return true;
  }

  undoTake(): boolean {
    if (!this.takes.length) return false;
    this.takes.pop();
    this.restart();
    return true;
  }

  echoPos(i: number, t = this.t) {
    const tk = this.takes[i];
    const f = Math.min(t, tk.len - 1);
    return { x: tk.xs[f], y: tk.ys[f], frozen: t >= tk.len - 1, f };
  }

  tileAt(tx: number, ty: number) {
    if (tx < 0 || tx >= this.cols || ty < 0) return '#';
    if (ty >= this.rows) return '.';
    return this.grid[ty][tx];
  }

  solidAt(tx: number, ty: number): boolean {
    const c = this.tileAt(tx, ty);
    if (c === '#') return true;
    if (c === 'A' || c === 'B') {
      const d = this.doors.find((d) => d.tx === tx && d.ty === ty);
      return !!d && d.solid;
    }
    return false;
  }

  private bodies(): Rect[] {
    const out: Rect[] = [];
    if (this.status !== 'dead') out.push({ x: this.p.x, y: this.p.y, w: BW, h: BH });
    for (let i = 0; i < this.takes.length; i++) { const e = this.echoPos(i); out.push({ x: e.x, y: e.y, w: BW, h: BH }); }
    return out;
  }

  private updateChannels(silent = false) {
    const bodies = this.bodies();
    const ch = [false, false];
    for (const pl of this.plates) {
      const zone = { x: pl.x, y: pl.y - 3, w: pl.w, h: pl.h + 3 };
      const pressed = bodies.some((b) => overlap(b, zone));
      if (pressed !== pl.pressed && !silent) this.events.push({ k: 'plate', on: pressed, x: pl.x + pl.w / 2, y: pl.y });
      pl.pressed = pressed;
      if (pressed) ch[pl.ch] = true;
    }
    for (let c = 0; c < 2; c++) {
      if (ch[c] !== this.channels[c] && !silent && this.doors.some((d) => d.ch === c)) this.events.push({ k: 'door', open: ch[c], ch: c });
    }
    this.channels = ch;
    const pr = { x: this.p.x, y: this.p.y, w: BW, h: BH };
    for (const d of this.doors) {
      const want = !ch[d.ch];
      // a closing door never crushes the robot standing in it
      if (want && !d.solid && overlap(pr, { x: d.tx * T, y: d.ty * T, w: T, h: T })) d.solid = false;
      else d.solid = want;
      if (silent) d.open = d.solid ? 0 : 1;
    }
    for (const l of this.lasers) l.on = !ch[l.ch];
  }

  step(inp: Input) {
    this.events.length = 0;
    this.totalTicks++;
    for (const d of this.doors) d.open += ((d.solid ? 0 : 1) - d.open) * 0.25;
    if (this.status === 'dead') {
      if (--this.deadTimer <= 0) this.restart();
      return;
    }
    if (this.status === 'won') return;

    const p = this.p;
    this.t++;
    // ride the echo we stand on
    if (p.groundEcho >= 0 && p.groundEcho < this.takes.length) {
      const a = this.echoPos(p.groundEcho, this.t - 1), b = this.echoPos(p.groundEcho, this.t);
      p.x += b.x - a.x; p.y += b.y - a.y;
    }
    this.updateChannels();

    // horizontal input
    const dir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    if (dir) { p.vx += dir * (p.onGround ? ACC_G : ACC_A); p.facing = dir; }
    else if (p.onGround) p.vx *= FRICTION; else p.vx *= 0.94;
    p.vx = Math.max(-MAX_VX, Math.min(MAX_VX, p.vx));
    if (Math.abs(p.vx) < 0.05) p.vx = 0;

    // jump with coyote time + buffer
    if (inp.jumpPressed) p.buffer = BUFFER; else if (p.buffer > 0) p.buffer--;
    if (p.onGround) p.coyote = COYOTE; else if (p.coyote > 0) p.coyote--;
    if (p.buffer > 0 && p.coyote > 0) {
      p.vy = -JUMP_V; p.buffer = 0; p.coyote = 0; p.onGround = false; p.groundEcho = -1;
      p.squash = 0.35;
      this.events.push({ k: 'jump', x: p.x + BW / 2, y: p.y + BH });
    }
    p.vy += GRAV * (p.vy < 0 && !inp.jumpHeld ? CUT_MULT : 1);
    if (p.vy > MAX_VY) p.vy = MAX_VY;

    // move X
    p.x += p.vx;
    this.collideX();
    // move Y
    const prevBottom = p.y + BH;
    const fallV = p.vy;
    p.y += p.vy;
    const wasGround = p.onGround;
    p.onGround = false; p.groundEcho = -1;
    this.collideY(prevBottom);
    if (p.onGround && !wasGround && fallV > 2) {
      p.squash = -Math.min(0.45, fallV / 22);
      this.events.push({ k: 'land', x: p.x + BW / 2, y: p.y + BH, v: fallV });
    }
    p.squash *= 0.8;
    p.walk += p.onGround ? Math.abs(p.vx) * 0.09 : 0;

    // hazards
    const pr = { x: p.x + 2, y: p.y + 2, w: BW - 4, h: BH - 2 };
    if (this.spikes.some((s) => overlap(pr, s))) return this.die('spike');
    for (const l of this.lasers) {
      if (!l.on) continue;
      const lr = l.vertical ? { x: l.tx * T + 11, y: l.ty * T, w: 10, h: T } : { x: l.tx * T, y: l.ty * T + 11, w: T, h: 10 };
      if (overlap(pr, lr)) return this.die('laser');
    }
    if (p.y > this.rows * T + 40) return this.die('fall');

    // record
    if (this.recX.length < MAX_REC) { this.recX.push(p.x); this.recY.push(p.y); }

    // dock
    if (p.onGround && overlap({ x: p.x, y: p.y, w: BW, h: BH }, this.exit)) {
      this.status = 'won';
      this.events.push({ k: 'win', x: this.exit.x + this.exit.w / 2, y: this.exit.y + this.exit.h });
    }
  }

  private die(cause: 'spike' | 'laser' | 'fall') {
    this.status = 'dead';
    this.deadTimer = 42;
    this.events.push({ k: 'die', x: this.p.x + BW / 2, y: Math.min(this.p.y + BH / 2, this.rows * T), cause });
    this.updateChannels();
  }

  private collideX() {
    const p = this.p;
    const y0 = Math.floor(p.y / T), y1 = Math.floor((p.y + BH - 0.01) / T);
    if (p.vx > 0) {
      const tx = Math.floor((p.x + BW) / T);
      for (let ty = y0; ty <= y1; ty++) if (this.solidAt(tx, ty)) { p.x = tx * T - BW; p.vx = 0; break; }
    } else if (p.vx < 0) {
      const tx = Math.floor(p.x / T);
      for (let ty = y0; ty <= y1; ty++) if (this.solidAt(tx, ty)) { p.x = (tx + 1) * T; p.vx = 0; break; }
    }
  }

  private collideY(prevBottom: number) {
    const p = this.p;
    const x0 = Math.floor((p.x + 0.01) / T), x1 = Math.floor((p.x + BW - 0.01) / T);
    if (p.vy > 0) {
      const ty = Math.floor((p.y + BH) / T);
      for (let tx = x0; tx <= x1; tx++) {
        const c = this.tileAt(tx, ty);
        const top = ty * T;
        if (this.solidAt(tx, ty) || (c === '=' && prevBottom <= top + 0.01)) {
          p.y = top - BH; p.vy = 0; p.onGround = true; break;
        }
      }
      // echoes are solid from above
      for (let i = 0; i < this.takes.length; i++) {
        const e = this.echoPos(i);
        if (p.x + BW > e.x + 2 && p.x < e.x + BW - 2 && prevBottom <= e.y + 4 && p.y + BH >= e.y) {
          if (!p.onGround || e.y - BH < p.y) { p.y = e.y - BH; p.vy = 0; p.onGround = true; p.groundEcho = i; }
        }
      }
    } else if (p.vy < 0) {
      const ty = Math.floor(p.y / T);
      for (let tx = x0; tx <= x1; tx++) if (this.solidAt(tx, ty)) { p.y = (ty + 1) * T; p.vy = 0; break; }
    } else {
      // resting: probe 1px below so standing still keeps onGround
      const ty = Math.floor((p.y + BH + 1) / T);
      for (let tx = x0; tx <= x1; tx++) {
        const c = this.tileAt(tx, ty);
        if (this.solidAt(tx, ty) || (c === '=' && Math.abs(p.y + BH - ty * T) < 0.5)) { p.onGround = true; break; }
      }
      for (let i = 0; i < this.takes.length && !p.onGround; i++) {
        const e = this.echoPos(i);
        if (p.x + BW > e.x + 2 && p.x < e.x + BW - 2 && Math.abs(p.y + BH - e.y) < 0.5) { p.onGround = true; p.groundEcho = i; }
      }
    }
  }
}
