// Plays every signal and the win cue into a mock WebAudio graph, then checks routing, loudness, envelopes and mute.
// Run: node scripts/check-mix.ts
import { registerHooks } from 'node:module';

type Ev = { v: number; t: number; ramp: boolean };
class Param {
  value = 0; evs: Ev[] = [];
  setValueAtTime(v: number, t: number) { this.evs.push({ v, t, ramp: false }); }
  exponentialRampToValueAtTime(v: number, t: number) { this.evs.push({ v, t, ramp: true }); }
  setTargetAtTime(v: number) { this.value = v; }
  at(t: number) {
    let cur = this.value, from = 0;
    for (const e of this.evs) {
      if (e.t > t) return e.ramp ? cur * (e.v / cur) ** ((t - from) / (e.t - from)) : cur;
      cur = e.v; from = e.t;
    }
    return cur;
  }
}
class Node {
  kind: string; out: Node[] = []; type = ''; buffer: unknown = null; start_ = NaN; stop_ = NaN;
  gain = new Param(); frequency = new Param(); Q = new Param(); detune = new Param();
  constructor(kind: string) { this.kind = kind; }
  connect(n: Node) { this.out.push(n); return n; }
  start(t: number) { this.start_ = t; }
  stop(t: number) { this.stop_ = t; }
}
let nodes: Node[] = [], timers = 0;
const add = (kind: string) => { const n = new Node(kind); nodes.push(n); return n; };
class MockContext {
  currentTime = 10; sampleRate = 8000; state = 'running'; destination = new Node('out');
  createGain() { return add('gain'); }
  createOscillator() { return add('osc'); }
  createBufferSource() { return add('noise'); }
  createBiquadFilter() { return add('filter'); }
  createDynamicsCompressor() { return add('comp'); }
  createBuffer(_c: number, len: number) { const d = new Float32Array(len); return { getChannelData: () => d }; }
}
const timer = () => ++timers;
const define = (k: string, value: unknown) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
define('window', { AudioContext: MockContext, setInterval: timer, setTimeout: timer });
define('document', { hidden: false, addEventListener() { /* unused */ } });
define('localStorage', { getItem: () => null, setItem() { /* unused */ } });
// the game's imports have no extension (vite resolves them); do the same for node
registerHooks({ resolve: (s, c, next) => next(s.startsWith('./') && !s.endsWith('.ts') ? `${s}.ts` : s, c) });

const audio = await import('../src/audio.ts');
const { settings } = await import('../src/settings.ts');
let bad = 0;
const check = (ok: boolean, m: string) => { if (!ok) { bad++; console.log(`BAD  ${m}`); } };
const KINDS = ['breach', 'parry', 'link', 'core', 'miss'] as const;

check(typeof audio.signal === 'function', 'signal() is not exported');
const cues: [string, () => void][] = [...KINDS.map((k): [string, () => void] => [k, () => audio.signal(k)]), ['win', () => audio.sfx.win()]];
if (!bad) {
  for (const [name, play] of cues) { play(); check(nodes.length === 0, `${name}: built nodes before init`); }

  audio.setHostMuted(true); audio.initAudio();
  const [master, sfxBus] = nodes.filter((n) => n.kind === 'gain');
  check(master.gain.value === 0, 'a host mute that arrives before init is lost');
  audio.setHostMuted(false);
  check(master.gain.value === settings.volume, 'unmute does not restore the volume setting');
  const baseTimers = timers, realTimeout = globalThis.setTimeout, realInterval = globalThis.setInterval;
  define('setTimeout', timer); define('setInterval', timer);

  const seen = new Set<string>();
  for (const [name, play] of cues) {
    nodes = []; play();
    const src = nodes.filter((n) => n.kind === 'osc' || n.kind === 'noise');
    check(src.length >= 2 && src.length <= 16, `${name}: ${src.length} voices`);
    const voices = src.map((s) => {
      let n = s; while (n.kind !== 'gain' && n.out[0]) n = n.out[0];
      check(n.out.length === 1 && n.out[0] === sfxBus, `${name}: a voice bypasses the sfx bus`);
      check(s.start_ >= 10 && s.stop_ > s.start_ && s.stop_ <= 13, `${name}: voice runs ${s.start_}..${s.stop_}`);
      check(n.gain.at(s.stop_) <= 0.001, `${name}: voice is cut off while audible`);
      return { s, env: n.gain, attack: n.gain.evs[1]?.ramp && n.gain.evs[1].v > n.gain.evs[0].v ? n.gain.evs[1].t - n.gain.evs[0].t : 0 };
    });
    for (const n of nodes) for (const p of [n.gain, n.frequency]) p.evs.forEach((e, i) =>
      check(Number.isFinite(e.v) && e.v > 0 && (i === 0 || e.t > p.evs[i - 1].t), `${name}: invalid automation`));
    let peak = 0;
    for (let t = 10; t < 13; t += 0.002) peak = Math.max(peak, voices.reduce((a, v) => a + (t >= v.s.start_ && t < v.s.stop_ ? v.env.at(t) : 0), 0));
    check(peak > 0.05 && peak <= 0.6, `${name}: worst-case peak ${peak.toFixed(2)} is outside 0.05..0.6`);
    seen.add(JSON.stringify(src.map((s) => [s.kind, s.type, s.start_, s.frequency.evs])));
    if (name === 'win') {
      const locks = [...new Set(voices.filter((v) => v.s.kind === 'noise').map((v) => v.s.start_))];
      const bloom = voices.filter((v) => v.attack >= 0.2);
      check(locks.length >= 3, `win: ${locks.length} servo locks, want 3`);
      check(bloom.length >= 4 && bloom.every((v) => v.s.start_ >= Math.max(...locks) && v.s.stop_ - v.s.start_ >= 1), 'win: no slow chord blooming after the last lock');
    }
    console.log(`     ${name}: ${src.length} voices, peak ${peak.toFixed(2)}, ${(Math.max(...src.map((s) => s.stop_)) - 10).toFixed(2)}s`);
  }
  check(seen.size === cues.length, 'two cues sound identical');
  check(timers === baseTimers, 'a cue started a timer');
  define('setTimeout', realTimeout); define('setInterval', realInterval);
}
console.log(bad ? `FAIL: ${bad} problem(s)` : 'OK   mix checks passed');
process.exitCode = bad ? 1 : 0;
