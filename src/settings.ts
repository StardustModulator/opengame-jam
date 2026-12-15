// Player settings, saved in localStorage.
export interface Settings { volume: number; music: number; shake: number; reducedFlash: boolean; musicOn: boolean; }
const KEY = 'teachmode.settings.v1';
export const settings: Settings = { volume: 0.8, music: 0.6, shake: 1, reducedFlash: false, musicOn: true };
const unit = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.max(0, Math.min(1, v)) * 10) / 10 : d);
/** Pure: keep only valid fields of a stored settings object (corrupt or foreign values fall back to defaults). */
export function cleanSettings(o: unknown, base: Settings = settings): Settings {
  const r = (o && typeof o === 'object' ? o : {}) as Record<string, unknown>;
  return {
    volume: unit(r.volume, base.volume),
    music: unit(r.music, base.music),
    shake: [0, 0.5, 1].includes(r.shake as number) ? (r.shake as number) : base.shake,
    reducedFlash: typeof r.reducedFlash === 'boolean' ? r.reducedFlash : base.reducedFlash,
    musicOn: typeof r.musicOn === 'boolean' ? r.musicOn : base.musicOn,
  };
}
try { const raw = localStorage.getItem(KEY); if (raw) Object.assign(settings, cleanSettings(JSON.parse(raw))); } catch { /* storage blocked or corrupt */ }
export function saveSettings() { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* ignore */ } }
