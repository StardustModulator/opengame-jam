import type { LevelDef } from './levels';

export const T = 32;            // tile size in world px
export const BW = 22, BH = 28;  // robot body size
export const MAX_REC = 60 * 90; // 90 s per take

// Movement tuning (per 60 Hz tick)
const ACC_G = 0.75, ACC_A = 0.5, FRICTION = 0.72, MAX_VX = 3.4;
const GRAV = 0.5, JUMP_V = 9.3, CUT_MULT = 2.4, MAX_VY = 11;
const COYOTE = 6, BUFFER = 7;

export interface Input { left: boolean; right: boolean; jumpHeld: boolean; jumpPressed: boolean; pulse?: boolean; dash?: boolean; }
export interface Rect { x: number; y: number; w: number; h: number; }
export interface Plate extends Rect { ch: number; pressed: boolean; tx: number; ty: number; timer: boolean; }
export interface Lift { x: number; y: number; w: number; h: number; px: number; py: number; x0: number; y0: number; x1: number; y1: number; u: number; ch: number; period: number; speed: number; }
export interface Door { tx: number; ty: number; ch: number; open: number; solid: boolean; }
export interface Laser { tx: number; ty: number; ch: number; on: boolean; vertical: boolean; }
export interface Take { tone?: boolean; memory?: boolean; xs: Float32Array; ys: Float32Array; len: number; }

export type SimEvent =
  | { k: 'signal'; kind: 'breach'|'parry'|'core'|'link'|'miss'; x: number; y: number }
  | { k: 'jump'; x: number; y: number }
  | { k: 'land'; x: number; y: number; v: number }
  | { k: 'die'; x: number; y: number; cause: 'spike' | 'laser' | 'fall' | 'rogue' }
  | { k: 'plate'; on: boolean; x: number; y: number }
  | { k: 'timer'; ch: number; x: number; y: number }
  | { k: 'door'; open: boolean; ch: number }
  | { k: 'freeze'; x: number; y: number }
  | { k: 'win'; x: number; y: number };

const overlap = (a: Rect, b: Rect) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

export class Player {
  x = 0; y = 0; vx = 0; vy = 0; facing = 1;
  onGround = false; groundEcho = -1; groundLift = -1; coyote = 0; buffer = 0;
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
  lifts: Lift[] = [];
  channels = [false, false];
  timers = [0, 0];
  takes: Take[] = [];
  hasMemory = false;
  recX: number[] = []; recY: number[] = [];
  p = new Player();
  t = 0;                // tick of current attempt
  status: 'play' | 'dead' | 'won' = 'play';
  deadTimer = 0;
  events: SimEvent[] = [];
  attempts = 1;
  totalTicks = 0;

  link = 0;
  lockTick = 0;
  cooldown = 0;
  get pins() { return this.def.security ?? 2; }
  get center() { return [36, 23, 44][this.link] ?? 36; }
  get tolerance() { return [0, 14, 11, 9][this.pins]; }
  get phase() { return this.lockTick % 66; }
  get inBand() { return this.lockTick > 0 && Math.abs(this.phase - this.center) <= this.tolerance; }
  readonly roll: number;
  rogue: { index:number; x:number; y:number; hp:number; delay:number; armedAt:number } | null = null;
  purged = false;
  dashTicks = 0;
  dashWait = 0;
  dashDir = 1;
  phaseKit = false;
  glass = new Map<string, number>();
  get fluxOn() { return this.t % 144 < 80; }
  keys = 0;
  keyCount = 0;
  devices: (Rect & { kind:string })[] = [];
  portalLatch = false;
  spring = 0;
  recordingTone=false;
  synced=false;
  echoUntil=-1;
  liveUntil=-1;
  get sealed() { return !!this.rogue || this.keys < this.keyCount || (!!this.def.duet && !this.synced); }
  private duetTick() {
    if(!this.def.duet)return;
    const [a,b,x,y,window]=this.def.duet;
    const touches=(p:{x:number;y:number},u:number,v:number)=>
      Math.abs(p.x+BW/2-(u+.5)*T)<24 && Math.abs(p.y+BH/2-(v+.5)*T)<26;
    // Touching amber only marks the recording. It cannot complete its own duet.
    if(this.recX.length<MAX_REC && touches(this.p,a,b))this.recordingTone=true;
    if(this.synced)return;
    if(this.takes.some((take,i)=>take.tone && touches(this.echoPos(i),a,b)))this.echoUntil=this.t+window;
    if(touches(this.p,x,y))this.liveUntil=this.t+window;
    if(this.echoUntil>=this.t && this.liveUntil>=this.t){
      this.synced=true;this.signal('link',(x+.5)*T,(y+.5)*T);
    }
  }
  private devicesAt(p: Player) {
    let inGate = false;
    if (p.onGround) {
      const ty=Math.floor((p.y+BH+1)/T);
      for (const tx of [Math.floor((p.x+1)/T),Math.floor((p.x+BW-1)/T)]) {
        const id=`${tx}:${ty}`;
        if (this.tileAt(tx,ty)==='%' && !this.glass.has(id)) this.glass.set(id,this.t+26);
      }
    }
    const body = {x:p.x+2,y:p.y+2,w:BW-4,h:BH-2};
    for (const d of this.devices) {
      if (!overlap(body,d)) continue;
      if ((d.kind==='~' && !this.dashTicks) || (d.kind==='|' && this.fluxOn)) {
        if (overlap(body,{...d,x:d.x+12,w:8})) return this.die('laser');
      }
      if (d.kind==='+' && this.dashWait && this.dashTicks<7) this.dashWait=0;
      if (+d.kind === this.keys+1) { this.keys++; this.signal('core',d.x+16,d.y+16); }
      if (d.kind==='!' && p.onGround && p.y+BH>d.y+24) {
        p.vy=-14.5; p.onGround=false; p.coyote=0; p.groundEcho=p.groundLift=-1;
        this.spring=30; this.signal('link');
      }
      if (d.kind==='@') {
        inGate=true;
        const dst = this.devices.find(o => o.kind==='@' && d!==o);
        if (!this.portalLatch && dst) {
          p.x=dst.x+5; p.y=dst.y+4; p.vy=0; p.groundEcho=p.groundLift=-1;
          p.onGround=false; p.coyote=0; this.signal('core');
        }
      }
    }
    this.portalLatch=inGate;
  }
  get canParry() {
    const r = this.rogue;
    return !!r && !r.delay && !this.cooldown && Math.hypot(this.p.x-r.x, this.p.y-r.y) <= 110;
  }
  // The rogue detaches from its tape. The recorded trajectory stays as a solid wireframe:
  // changing plate timing or removing a step here could make a puzzle impossible.
  private hunt(pulse: boolean) {
    const r = this.rogue;
    if (!r) return;
    if (this.t === 1) this.signal('breach');
    if (r.delay) {
      if (r.hp === 2) { const pos = this.echoPos(r.index); r.x=pos.x; r.y=pos.y; }
      if (--r.delay) return;
    }
    const dx=this.p.x-r.x, dy=this.p.y-r.y, dist=Math.hypot(dx,dy);
    const a=dist ? dx/dist : 1, b=dist ? dy/dist : 0;
    if (pulse && !this.cooldown) {
      if (this.canParry) {
        this.signal('parry', r.x+11, r.y+14); this.cooldown=16;
        if (--r.hp === 0) { this.rogue = null; this.purged=true; return; }
        r.delay=24; r.armedAt=this.t+48;
        r.x = Math.max(32,Math.min((this.cols-1)*T-BW, r.x-a*95));
        r.y = Math.max(32, Math.min((this.rows-2)*T-BH, r.y-b*75-42));
      } else { this.cooldown=20; this.signal('miss'); }
    } else if (dist<15 && this.t>=r.armedAt) this.die('rogue');
    else if (dist>14 || this.t>=r.armedAt) { r.x+=a*3.55; r.y+=b*3.55; }
  }
  private signal(kind: 'breach'|'parry'|'core'|'link'|'miss', x=this.p.x+BW/2,y=this.p.y+BH/2) {
    this.events.push({k:'signal',kind,x,y});
  }
  constructor(def: LevelDef, roll = 1) {
    this.roll = roll;
    this.def = def;
    this.rows = def.map.length; this.cols = def.map[0].length;
    this.grid = def.map.map((r) => r.split(''));
    for (let ty = 0; ty < this.rows; ty++) for (let tx = 0; tx < this.cols; tx++) {
      const c = this.grid[ty][tx];
      const x = tx * T, y = ty * T;
      if (c==='~' || c==='+') this.phaseKit=true;
      if ('123!@~|%+'.includes(c)) { this.devices.push({kind:c, x,y,w:T,h:T}); if (+c>0) this.keyCount++; }
      if (c === 'S') this.spawn = { x: x + (T - BW) / 2, y: y + T - BH };
      else if (c === 'E') this.exit = { x: x - 4, y: y + 4, w: T + 8, h: T - 4 };
      else if (c === '^') this.spikes.push({ x: x + 3, y: y + T * 0.55, w: T - 6, h: T * 0.45 });
      else if (c === 'a' || c === 'b') this.plates.push({ x: x + 3, y: y + T - 7, w: T - 6, h: 7, ch: c === 'a' ? 0 : 1, pressed: false, tx, ty, timer: false });
      else if (c === 'c' || c === 'd') this.plates.push({ x: x + 6, y: y + T - 7, w: T - 12, h: 7, ch: c === 'c' ? 0 : 1, pressed: false, tx, ty, timer: true });
      else if (c === 'A' || c === 'B') this.doors.push({ tx, ty, ch: c === 'A' ? 0 : 1, open: 0, solid: true });
      else if (c === 'X' || c === 'Y') {
        const ch = c === 'X' ? 0 : 1;
        const vertical = (this.grid[ty - 1]?.[tx] === c) || (this.grid[ty + 1]?.[tx] === c);
        this.lasers.push({ tx, ty, ch, on: true, vertical });
      }
    }
    for (const L of def.lifts ?? []) {
      const w = (L.w ?? 2) * T, x0 = L.x * T, y0 = L.y * T, x1 = (L.toX ?? L.x) * T, y1 = L.toY * T;
      this.lifts.push({ x: x0, y: y0, w, h: 10, px: x0, py: y0, x0, y0, x1, y1, u: 0, ch: L.ch ?? -1, period: L.period ?? 240, speed: L.speed ?? 1.2 });
    }
    this.restart(false);
  }

  private moveLifts() {
    for (const l of this.lifts) {
      l.px = l.x; l.py = l.y;
      if (l.ch >= 0) {
        const dist = Math.hypot(l.x1 - l.x0, l.y1 - l.y0) || 1;
        l.u = Math.max(0, Math.min(1, l.u + (this.channels[l.ch] ? 1 : -1) * l.speed / dist));
      } else l.u = 0.5 - 0.5 * Math.cos((this.t / l.period) * Math.PI * 2);
      l.x = l.x0 + (l.x1 - l.x0) * l.u; l.y = l.y0 + (l.y1 - l.y0) * l.u;
    }
  }

  /** Start a fresh attempt from t = 0 (echoes rewind too). */
  restart(countAttempt = true) {
    this.synced=this.recordingTone=false; this.echoUntil=this.liveUntil=-1;
    this.hasMemory = this.takes.some(t => t.memory);
    const p = this.p;
    p.x = this.spawn.x; p.y = this.spawn.y; p.vx = 0; p.vy = 0; p.facing = 1;
    p.onGround = true; p.groundEcho = -1; p.groundLift = -1; p.coyote = 0; p.buffer = 0; p.squash = 0;
    this.dashTicks=this.dashWait=0; this.glass.clear();
    this.keys=this.spring=0; this.portalLatch=false;
    this.link = this.lockTick = this.cooldown = 0;
    this.rogue = this.takes.length >= 2 && this.roll < 1/3 && !this.purged
      ? { index: Math.floor(this.roll * 6), x:p.x, y:p.y, hp:2, delay:72, armedAt:106 } : null;
    this.t = 0; this.timers = [0, 0];
    for (const l of this.lifts) { l.u = 0; l.x = l.px = l.x0; l.y = l.py = l.y0; }
    for (const pl of this.plates) pl.pressed = false; this.status = 'play'; this.deadTimer = 0;
    this.recX = [p.x]; this.recY = [p.y];
    if (countAttempt) this.attempts++;
    this.updateChannels(true);
  }

  canCommit() { return this.status === 'play' && this.takes.length < this.def.tapes && this.recX.length > 1; }

  commitTake(): boolean {
    if (!this.canCommit()) return false;
    const len = this.recX.length;
    this.takes.push({ tone:this.recordingTone, memory:this.hasMemory, xs: Float32Array.from(this.recX), ys: Float32Array.from(this.recY), len });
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
    if (c === '%') return this.t < (this.glass.get(`${tx}:${ty}`) ?? Infinity);
    if (c === '#' || c === '>' || c === '<') return true;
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
      if (pl.timer) {
        // one-shot button: a fresh press starts the channel timer
        if (pressed && !pl.pressed && !silent) { this.timers[pl.ch] = this.def.timer ?? 150; this.events.push({ k: 'timer', ch: pl.ch, x: pl.x + pl.w / 2, y: pl.y }); }
      } else if (pressed) ch[pl.ch] = true;
      pl.pressed = pressed;
    }
    for (let c = 0; c < 2; c++) if (this.timers[c] > 0) ch[c] = true;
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
    for (let c = 0; c < 2; c++) if (this.timers[c] > 0) this.timers[c]--;
    this.moveLifts();
    // ride the echo or lift we stand on
    if (p.groundEcho >= 0 && p.groundEcho < this.takes.length) {
      const a = this.echoPos(p.groundEcho, this.t - 1), b = this.echoPos(p.groundEcho, this.t);
      // the rider is carried, but never into a wall (the echo's own path is wall-free, the rider's need not be)
      const dx = b.x - a.x;
      // A fold is discontinuous. Do not pull a rider through intervening walls.
      if (Math.abs(dx)>T || Math.abs(b.y-a.y)>T) p.groundEcho=-1;
      else {
        p.x += dx; p.y += b.y - a.y;
        if (dx) this.collideX(dx);
      }
      // an echo rising under a ceiling slides through the rider instead of pushing it into the ceiling
      const ceil = this.ceilingAt(p.y);
      if (ceil !== null) { p.y = ceil; p.groundEcho = -1; }
    } else if (p.groundLift >= 0) {
      const l = this.lifts[p.groundLift];
      p.x += l.x - l.px; p.y = l.y - BH;
    } else if (p.onGround) {
      // conveyor belts under the feet
      const fy = Math.floor((p.y + BH + 1) / T);
      let push = 0;
      for (const fx of [Math.floor((p.x + 2) / T), Math.floor((p.x + BW - 2) / T)]) {
        const c = this.tileAt(fx, fy);
        if (c === '>') push = 1.5; else if (c === '<') push = -1.5;
      }
      if (push) { p.x += push; this.collideX(push); }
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
      p.vy = -JUMP_V; p.buffer = 0; p.coyote = 0; p.onGround = false; p.groundEcho = -1; p.groundLift = -1;
      p.squash = 0.35;
      this.events.push({ k: 'jump', x: p.x + BW / 2, y: p.y + BH });
    }
    if (this.spring) this.spring--;
    p.vy += GRAV * (p.vy < 0 && !inp.jumpHeld && !this.spring ? CUT_MULT : 1);
    if (p.vy > MAX_VY) p.vy = MAX_VY;

    if (this.dashWait) this.dashWait--;
    if (this.dashTicks) this.dashTicks--;
    if (this.phaseKit && inp.dash && !this.dashWait && !this.dashTicks) {
      this.dashDir=dir || p.facing; this.dashTicks=12; this.dashWait=51;
      this.signal('link');
    }
    if (this.dashTicks) { p.vx=this.dashDir*7; p.vy=0; }
    // move X
    p.x += p.vx;
    this.collideX();
    // move Y
    const prevBottom = p.y + BH;
    const fallV = p.vy;
    p.y += p.vy;
    const wasGround = p.onGround;
    p.onGround = false; p.groundEcho = -1; p.groundLift = -1;
    this.collideY(prevBottom);
    if (p.onGround && !wasGround && fallV > 2) {
      p.squash = -Math.min(0.45, fallV / 22);
      this.events.push({ k: 'land', x: p.x + BW / 2, y: p.y + BH, v: fallV });
    }
    p.squash *= 0.8;
    p.walk += p.onGround ? Math.abs(p.vx) * 0.09 : 0;

    this.devicesAt(p);
    if (this.deadTimer) return;
    // hazards
    const pr = { x: p.x + 2, y: p.y + 2, w: BW - 4, h: BH - 2 };
    if (this.spikes.some((s) => overlap(pr, s))) return this.die('spike');
    for (const l of this.lasers) {
      if (!l.on) continue;
      const lr = l.vertical ? { x: l.tx * T + 11, y: l.ty * T, w: 10, h: T } : { x: l.tx * T, y: l.ty * T + 11, w: T, h: 10 };
      if (overlap(pr, lr)) return this.die('laser');
    }
    if (p.y > this.rows * T + 40) return this.die('fall');

    this.duetTick();
    if (!this.hasMemory && this.def.memory) {
      const [x,y] = this.def.memory, mx = (x+.5)*T, my = (y+.5)*T;
      if (Math.abs(p.x+BW/2-mx)<19 && Math.abs(p.y+BH/2-my)<22) {
        this.hasMemory=true;
        this.signal('core',mx,my);
      }
    }
    // record
    if (this.recX.length < MAX_REC) { this.recX.push(p.x); this.recY.push(p.y); }

    // Enter the iris and align each tumbler. A wrong pulse breaks the sequence, not the run.
    if (this.cooldown) this.cooldown--;
    this.hunt(!!inp.pulse);
    if (this.deadTimer) return;
    if (!p.onGround || !overlap({x:p.x,y:p.y,w:BW,h:BH}, this.exit) || this.sealed) {
      this.link = this.lockTick = 0;
      return;
    }
    if (inp.pulse && !this.cooldown) {
      if (!this.inBand) {
        this.link = this.lockTick = 0; this.cooldown = 18; this.signal('miss');
      } else if (++this.link >= this.pins) {
        this.status = 'won';
        this.events.push({ k: 'win', x: this.exit.x + this.exit.w / 2, y: this.exit.y + this.exit.h });
      } else { this.lockTick = 0; this.signal('link'); }
    }
    this.lockTick++;
  }

  private die(cause: 'spike' | 'laser' | 'fall' | 'rogue') {
    this.status = 'dead';
    this.deadTimer = 42;
    this.events.push({ k: 'die', x: this.p.x + BW / 2, y: Math.min(this.p.y + BH / 2, this.rows * T), cause });
    this.updateChannels();
  }

  /** If the robot's head at height `y` would be inside a solid tile, the y just below that tile; else null. */
  private ceilingAt(y: number): number | null {
    const p = this.p, ty = Math.floor(y / T);
    for (let tx = Math.floor((p.x + 0.01) / T); tx <= Math.floor((p.x + BW - 0.01) / T); tx++) if (this.solidAt(tx, ty)) return (ty + 1) * T;
    return null;
  }

  private collideX(dirOverride = 0) {
    const p = this.p;
    const vx = dirOverride || p.vx;
    const y0 = Math.floor(p.y / T), y1 = Math.floor((p.y + BH - 0.01) / T);
    if (vx > 0) {
      const tx = Math.floor((p.x + BW) / T);
      for (let ty = y0; ty <= y1; ty++) if (this.solidAt(tx, ty)) { p.x = tx * T - BW; if (p.vx > 0) p.vx = 0; break; }
    } else if (vx < 0) {
      const tx = Math.floor(p.x / T);
      for (let ty = y0; ty <= y1; ty++) if (this.solidAt(tx, ty)) { p.x = (tx + 1) * T; if (p.vx < 0) p.vx = 0; break; }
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
        if (p.x + BW > e.x + 2 && p.x < e.x + BW - 2 && prevBottom <= e.y + 4 && p.y + BH >= e.y && this.ceilingAt(e.y - BH) === null) {
          if (!p.onGround || e.y - BH < p.y) { p.y = e.y - BH; p.vy = 0; p.onGround = true; p.groundEcho = i; }
        }
      }
      for (let i = 0; i < this.lifts.length; i++) {
        const l = this.lifts[i];
        if (p.x + BW > l.x + 1 && p.x < l.x + l.w - 1 && prevBottom <= l.y + 4 + Math.max(0, l.y - l.py) && p.y + BH >= l.y) {
          if (!p.onGround || l.y - BH < p.y) { p.y = l.y - BH; p.vy = 0; p.onGround = true; p.groundLift = i; p.groundEcho = -1; }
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
      for (let i = 0; i < this.lifts.length && !p.onGround; i++) {
        const l = this.lifts[i];
        if (p.x + BW > l.x + 1 && p.x < l.x + l.w - 1 && Math.abs(p.y + BH - l.y) < 0.5) { p.onGround = true; p.groundLift = i; }
      }
    }
  }
}