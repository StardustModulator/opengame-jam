import { settings, saveSettings } from './settings';
// All sound is synthesised at runtime with WebAudio — no audio files.
let ctx: AudioContext | null = null;
let master: GainNode, sfxBus: GainNode, musicBus: GainNode;
let noiseBuf: AudioBuffer;
let nextNoteTime = 0, step = 0, musicTimer = 0;

let audioFailed = false;
/** Called from user gestures only. Never throws: a broken audio stack must not take keyboard input down with it. */
export function initAudio() {
  try { initAudioUnsafe(); } catch { audioFailed = true; if (musicTimer) clearInterval(musicTimer); ctx?.close().catch(() => { /* ignore */ }); ctx = null; }
}
function initAudioUnsafe() {
  if (audioFailed) return;
  if (ctx) { if (ctx.state === 'suspended' && !document.hidden) ctx.resume().catch(() => { /* needs a gesture */ }); return; }
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = settings.volume;
  const comp = ctx.createDynamicsCompressor();
  master.connect(comp); comp.connect(ctx.destination);
  sfxBus = ctx.createGain(); sfxBus.gain.value = 0.55; sfxBus.connect(master);
  musicBus = ctx.createGain(); musicBus.gain.value = settings.musicOn ? 0.26 * settings.music : 0; musicBus.connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.6, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  nextNoteTime = ctx.currentTime + 0.1;
  musicTimer = window.setInterval(scheduleMusic, 50);
}
// background tab: silence the game (and stop the scheduler from piling up notes); resume on return
document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) { if (ctx.state === 'running') ctx.suspend().catch(() => { /* ignore */ }); }
  else if (ctx.state === 'suspended') ctx.resume().catch(() => { /* needs a gesture */ });
});

export function toggleMusic() {
  settings.musicOn = !settings.musicOn;
  applyVolumes(); saveSettings();
  return settings.musicOn;
}
export const isMusicOn = () => settings.musicOn;

function tone(freq: number, dur: number, type: OscillatorType, vol: number, slideTo?: number, delay = 0, bus?: AudioNode) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(bus ?? sfxBus);
  o.start(t); o.stop(t + dur + 0.02);
}

function noise(dur: number, vol: number, freq: number, q = 1, delay = 0, type: BiquadFilterType = 'bandpass') {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const s = ctx.createBufferSource(); s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(sfxBus);
  s.start(t); s.stop(t + dur + 0.02);
}

export const sfx = {
  jump() { tone(330, 0.12, 'square', 0.12, 660); },
  land(v: number) { noise(0.09, Math.min(0.35, v / 30), 220, 1.2); tone(110, 0.08, 'sine', 0.2, 60); },
  step() { noise(0.03, 0.05, 1800, 2); },
  commit() {
    noise(0.05, 0.3, 3000, 3);
    tone(220, 0.25, 'sawtooth', 0.08, 880, 0.03);
    tone(880, 0.18, 'triangle', 0.12, 1320, 0.2);
  },
  undo() { tone(660, 0.2, 'triangle', 0.12, 220); },
  freeze() { tone(1760, 0.3, 'sine', 0.06, 1200); },
  plate(on: boolean) { tone(on ? 520 : 390, 0.07, 'square', 0.08); noise(0.05, 0.12, 900, 4); },
  door(open: boolean) { tone(open ? 90 : 140, 0.35, 'sawtooth', 0.07, open ? 160 : 70); noise(0.3, 0.05, 400, 6); },
  die() { noise(0.4, 0.5, 600, 0.8); tone(200, 0.4, 'square', 0.12, 40); },
  win() { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.35, 'triangle', 0.13, undefined, i * 0.07)); },
  ui() { tone(880, 0.05, 'square', 0.06); },
  deny() { tone(150, 0.15, 'square', 0.1, 110); },
  boot() { [220, 330, 440, 660].forEach((f, i) => tone(f, 0.25, 'sine', 0.1, undefined, i * 0.09)); },
};

// ---- procedural music: A minor, 104 bpm, bass + arp + soft hats ----
const BPM = 104, SPB = 60 / BPM / 4; // 16th notes
const ROOTS = [57, 53, 48, 55]; // A, F, C, G (midi)
const ARP = [0, 7, 12, 15, 12, 7, 3, 7];
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

function scheduleMusic() {
  if (!ctx) return;
  // a throttled timer (background tab, busy main thread) must not fire every missed note at once
  if (nextNoteTime < ctx.currentTime) nextNoteTime = ctx.currentTime + 0.05;
  // music off: do not build ~10 silent audio nodes a second (the bus gain is 0); the loop resumes where it stopped
  if (!settings.musicOn || settings.music <= 0) return;
  while (nextNoteTime < ctx.currentTime + 0.25) {
    const bar = Math.floor(step / 16) % 4, s = step % 16;
    const root = ROOTS[bar];
    const at = nextNoteTime - ctx.currentTime;
    if (s % 4 === 0) tone(mtof(root - 24), SPB * 3.5, 'triangle', 0.5, undefined, at, musicBus);
    if (s % 2 === 0) {
      const iv = ARP[(s / 2) % 8] + (bar === 0 || bar === 1 ? 0 : 0);
      const third = bar === 2 || bar === 3 ? (iv === 3 ? 4 : iv === 15 ? 16 : iv) : iv;
      tone(mtof(root + third), SPB * 1.6, 'square', 0.09, undefined, at, musicBus);
    }
    if (s % 4 === 2) hat(at);
    step++;
    nextNoteTime += SPB;
  }
}
function hat(delay: number) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const s = ctx.createBufferSource(); s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000;
  const g = ctx.createGain(); g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
  s.connect(f); f.connect(g); g.connect(musicBus); s.start(t); s.stop(t + 0.07);
}
export function stopMusicTimer() { if (musicTimer) clearInterval(musicTimer); }

let hostMuted = false;
export function setHostMuted(m: boolean) { hostMuted = m; applyVolumes(); }
export function applyVolumes() {
  if (!ctx) return;
  master.gain.setTargetAtTime(hostMuted ? 0 : settings.volume, ctx.currentTime, 0.05);
  musicBus.gain.setTargetAtTime(settings.musicOn ? 0.26 * settings.music : 0, ctx.currentTime, 0.1);
}
export function sfxTimerTick() { tone(1200, 0.04, 'square', 0.05); }
export function sfxButton() { tone(700, 0.06, 'square', 0.1); tone(1050, 0.12, 'triangle', 0.1, undefined, 0.06); }
export function sfxShatter() { noise(0.6, 0.35, 2500, 0.7, 0.05, 'highpass'); [880, 660, 440].forEach((f, i) => tone(f, 0.12, 'square', 0.05, f * 0.7, 0.05 + i * 0.05)); }
