// Player settings, saved in localStorage.
export interface Settings { volume: number; music: number; shake: number; reducedFlash: boolean; }
const KEY = 'teachmode.settings.v1';
export const settings: Settings = { volume: 0.8, music: 0.6, shake: 1, reducedFlash: false };
try { const raw = localStorage.getItem(KEY); if (raw) Object.assign(settings, JSON.parse(raw)); } catch { /* storage blocked */ }
export function saveSettings() { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* ignore */ } }
