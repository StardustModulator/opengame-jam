import type { LevelDef } from './levels';

export interface Best { gears: number; time: number; takes: number; }
export interface Save { v: 3; unlocked: number; best: Record<string, Best>; encounters?: Record<string, number>; }
// Older tabs drop unknown missions when writing v2. Both legacy keys are read-only here.
export const SAVE_KEY = 'teachmode.save.v3', SAVE_KEY_V2 = 'teachmode.save.v2', SAVE_KEY_V1 = 'teachmode.save.v1';
// level order of the v0.9 (18-level) build, used to migrate v1 saves
const V1_ORDER = ['BOOT SEQUENCE', 'HOLD', 'STEP', 'STACK', 'RELAY', 'BELT DRIVE', 'FREEZE FRAME', 'LASER LEDGE', 'POWER LIFT', 'TOWER',
  'ONE-SHOT', 'PIGGYBACK', 'OPEN LOOP', 'BELTWAY', 'DOUBLE TAP', 'SHAFT', 'RUSH HOUR', 'FINAL CALIBRATION'];
// v2 stored a name-keyed score but an index-keyed unlock cursor. Carry both across reordering.
const ORIGINAL = ["BOOT SEQUENCE", "HOLD", "STEP", "STACK", "BELT DRIVE", "RELAY", "FREEZE FRAME", "LASER LEDGE", "POWER LIFT", "ONE-SHOT", "DOUBLE TAP", "PIGGYBACK", "RUSH HOUR", "UPSWING", "TOWER", "SHAFT", "BELTWAY", "OPEN LOOP", "DRY RUN", "FINAL CALIBRATION"];
const validBest = (b: unknown): b is Best => !!b && typeof b === 'object' && [1, 2, 3].includes((b as Best).gears) && Number.isFinite((b as Best).time) && (b as Best).time>=0 && Number.isSafeInteger((b as Best).takes) && (b as Best).takes>=0;
function parse(raw: string | null) {
  try {
    const data = raw && JSON.parse(raw);
    return data && typeof data === 'object' && !Array.isArray(data) ? data : null;
  } catch { return null; }
}

function progress(names: string[], data: { best?: unknown; unlocked?: number } | null, version: 1 | 2 | 3): Save {
  const levelNo = (name: string) => names.indexOf(name);
  const out: Save = { v: 3, unlocked: 1, best: {} };
  const unlocked = data?.unlocked ?? 1;
  if (version === 1) {
    const count = Math.max(1, Math.min(V1_ORDER.length, Number(unlocked) || 1));
    for (const n of V1_ORDER.slice(0, count)) out.unlocked = Math.max(out.unlocked, levelNo(n) + 1);
  } else if (Number.isFinite(unlocked)) {
    out.unlocked = unlocked;
    if (version === 2 && unlocked > 0 && unlocked <= ORIGINAL.length) {
      for (const n of ORIGINAL.slice(0, unlocked)) out.unlocked = Math.max(out.unlocked, levelNo(n) + 1);
    }
  }
  for (const [k, b] of Object.entries(data?.best ?? {})) {
    const name = version === 1 ? V1_ORDER[+k] : k;
    if (levelNo(name) < 0 || !validBest(b)) continue;
    out.best[name] = b;
    out.unlocked = Math.max(out.unlocked, levelNo(name) + 2);
  }
  out.unlocked = Math.max(1, Math.min(names.length, Math.floor(out.unlocked)));
  return out;
}

/** Migrate the legacy keys. Chapter-tagged v2 already used the BLACKOUT order. */
export function loadSave(names: string[], raw2: string | null, raw1: string | null): Save {
  const v2 = parse(raw2);
  return v2 ? progress(names, v2, v2.chapter === 'blackout' ? 3 : 2) : progress(names, parse(raw1), 1);
}

/** A corrupt assignment invalidates the entire draw, independently of scores and unlocks. */
function validEncounters(levels: LevelDef[], plan: unknown): plan is Record<string, number> {
  if (!plan || typeof plan !== 'object' || Array.isArray(plan) || Object.keys(plan).length !== 4) return false;
  const seen = new Set<number>();
  for (const [name, roll] of Object.entries(plan)) {
    const i = levels.findIndex(l => l.name === name);
    if (i < 0 || levels[i].parTakes < 2 || seen.has(i-1) || seen.has(i+1)) return false;
    if (!Number.isFinite(roll) || roll < 0 || roll >= 1/3) return false;
    seen.add(i);
  }
  return true;
}

export function loadBlackout(levels: LevelDef[], raw: string | null): Save | null {
  const data = parse(raw);
  if (data?.v !== 3) return null;
  const out = progress(levels.map(l => l.name), data, 3);
  if (validEncounters(levels, data.encounters)) out.encounters = data.encounters;
  return out;
}

/** Pure: combine two saves of the same player (two tabs), keeping the best of each. Never loses progress. */
export function mergeSave(a: Save, b: Save): Save {
  const best: Record<string, Best> = { ...a.best };
  for (const [k, v] of Object.entries(b.best)) {
    const p = best[k];
    best[k] = p ? { gears: Math.max(p.gears, v.gears), time: Math.min(p.time, v.time), takes: Math.min(p.takes, v.takes) } : v;
  }
  // The stored draw wins if two tabs started a new game independently. Never union plans.
  const encounters = b.encounters ?? a.encounters;
  return { v: 3, unlocked: Math.max(a.unlocked, b.unlocked), best, ...(encounters && { encounters }) };
}
