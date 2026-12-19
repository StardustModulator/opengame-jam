// v2 keys best results by level NAME (v1 keyed by index, which broke when levels were reordered/added).
export interface Best { gears: number; time: number; takes: number; }
export interface Save { v: 2; unlocked: number; best: Record<string, Best>; }
export const SAVE_KEY = 'teachmode.save.v2', SAVE_KEY_V1 = 'teachmode.save.v1';
// level order of the v0.9 (18-level) build, used to migrate v1 saves
const V1_ORDER = ['BOOT SEQUENCE', 'HOLD', 'STEP', 'STACK', 'RELAY', 'BELT DRIVE', 'FREEZE FRAME', 'LASER LEDGE', 'POWER LIFT', 'TOWER',
  'ONE-SHOT', 'PIGGYBACK', 'OPEN LOOP', 'BELTWAY', 'DOUBLE TAP', 'SHAFT', 'RUSH HOUR', 'FINAL CALIBRATION'];
// v2 stored a name-keyed score but an index-keyed unlock cursor. Carry both across reordering.
const ORIGINAL = ["BOOT SEQUENCE", "HOLD", "STEP", "STACK", "BELT DRIVE", "RELAY", "FREEZE FRAME", "LASER LEDGE", "POWER LIFT", "ONE-SHOT", "DOUBLE TAP", "PIGGYBACK", "RUSH HOUR", "UPSWING", "TOWER", "SHAFT", "BELTWAY", "OPEN LOOP", "DRY RUN", "FINAL CALIBRATION"];
const validBest = (b: unknown): b is Best => !!b && typeof b === 'object' && [1, 2, 3].includes((b as Best).gears) && Number.isFinite((b as Best).time) && (b as Best).time>=0 && Number.isSafeInteger((b as Best).takes) && (b as Best).takes>=0;
/** `names` = current level order. Pure (no DOM) so scripts/replay-check.ts can test it. */
export function loadSave(names: string[], raw2: string | null, raw1: string | null): Save {
  const levelNo = (name: string) => names.indexOf(name);
  const out: Save = { v: 2, unlocked: 1, best: {} };
  try {
    if (raw2) {
      const o = JSON.parse(raw2);
      for (const [k, b] of Object.entries(o?.best ?? {})) if (levelNo(k) >= 0 && validBest(b)) out.best[k] = b;
      if (Number.isFinite(o?.unlocked)) {
        out.unlocked = o.unlocked;
        if (o.chapter !== 'blackout' && o.unlocked>0 && o.unlocked<=ORIGINAL.length) {
          for(const n of ORIGINAL.slice(0,o.unlocked)) out.unlocked=Math.max(out.unlocked,levelNo(n)+1);
        }
      }
    } else if (raw1) {
      const o = JSON.parse(raw1);
      for (const [k, b] of Object.entries(o?.best ?? {})) { const n = V1_ORDER[+k]; if (n && levelNo(n) >= 0 && validBest(b)) out.best[n] = b; }
      // keep every level the old save had unlocked reachable (unlock is a prefix of the new order)
      const oldUnlocked = Math.max(1, Math.min(V1_ORDER.length, Number(o?.unlocked) || 1));
      for (const n of V1_ORDER.slice(0, oldUnlocked)) out.unlocked = Math.max(out.unlocked, levelNo(n) + 1);
    }
  } catch { /* corrupt save: start fresh */ }
  for (const k of Object.keys(out.best)) out.unlocked = Math.max(out.unlocked, levelNo(k) + 2);
  out.unlocked = Math.max(1, Math.min(names.length, Math.floor(out.unlocked)));
  return out;
}
/** Pure: combine two saves of the same player (two tabs), keeping the best of each. Never loses progress. */
export function mergeSave(a: Save, b: Save): Save {
  const best: Record<string, Best> = { ...a.best };
  for (const [k, v] of Object.entries(b.best)) {
    const p = best[k];
    best[k] = p ? { gears: Math.max(p.gears, v.gears), time: Math.min(p.time, v.time), takes: Math.min(p.takes, v.takes) } : v;
  }
  return { v: 2, unlocked: Math.max(a.unlocked, b.unlocked), best };
}