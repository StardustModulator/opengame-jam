// Replays scripts/solutions.json through a fresh Sim; every level must end docked with 3 gears.
// Then cheap regression checks: no death idling at spawn, Z/ENTER always recover, save migration.
import { readFileSync } from 'node:fs';
import { Sim } from '../src/sim.ts';
import { LEVELS } from '../src/levels.ts';
import { loadSave, mergeSave } from '../src/save.ts';
import { cleanSettings } from '../src/settings.ts';
const sol = JSON.parse(readFileSync(new URL('./solutions.json', import.meta.url), 'utf8'));
let bad = 0;
LEVELS.forEach((L, i) => {
  const s = new Sim(L); const ops = sol[L.name] ?? [];
  for (const op of ops) { if (op === 'c') s.commitTake(); else s.step({ left: !!op[0], right: !!op[1], jumpPressed: !!op[2], jumpHeld: !!op[3], pulse:!!op[4], dash:!!op[5] }); }
  const secs = s.t / 60;
  const ok = s.status === 'won' && s.takes.length <= L.tapes;
  const gears = ok ? 1 + (s.takes.length <= L.parTakes ? 1 : 0) + (secs <= L.parTime ? 1 : 0) : 0;
  if (gears < 3) bad++;
  console.log(`${ok ? 'OK  ' : 'BAD '} L${i + 1} ${L.name}: ${ops.length} ops, takes ${s.takes.length}, final ${secs.toFixed(2)}s (par ${L.parTime}s / ${L.parTakes} takes) gears ${gears}`);
});

// ---- regression checks (cheap) ----
const fail = (m: string) => { console.log(`BAD  ${m}`); bad++; };
const names = LEVELS.map((l) => l.name);
// every level: idle at spawn is safe; with the tape budget used up, Z (undo) and ENTER (restart) always recover,
// from 'play', 'dead' and 'won'
LEVELS.forEach((L, i) => {
  const s = new Sim(L);
  for (let k = 0; k < 120; k++) s.step({ left: false, right: false, jumpPressed: false, jumpHeld: false });
  if (s.status !== 'play') fail(`L${i + 1} ${L.name}: robot is not safe idling at spawn (${s.status})`);
  for (let k = 0; k < L.tapes; k++) { for (let j = 0; j < 20; j++) s.step({ left: false, right: true, jumpPressed: j === 0, jumpHeld: true }); if (!s.commitTake()) fail(`L${i + 1}: commit ${k + 1} refused`); }
  for (let j = 0; j < 20; j++) s.step({ left: false, right: true, jumpPressed: false, jumpHeld: false });
  if (s.canCommit()) fail(`L${i + 1}: commit allowed past the tape budget`);
  s.status = 'dead'; s.restart();
  if (s.status !== 'play' || s.t !== 0) fail(`L${i + 1}: ENTER does not recover from death`);
  s.status = 'won'; s.restart();
  if (s.status !== 'play') fail(`L${i + 1}: ENTER does not recover from a docked sim`);
  if (L.tapes && (!s.undoTake() || s.takes.length !== L.tapes - 1 || s.status !== 'play')) fail(`L${i + 1}: Z does not refund a tape`);
});
// save migration: v1 (index keyed, 18 levels) -> v2 (name keyed)
const v1 = JSON.stringify({ unlocked: 11, best: { 0: { gears: 3, time: 4, takes: 0 }, 9: { gears: 2, time: 12, takes: 2 }, 17: { gears: 1, time: 20, takes: 5 }, 40: { gears: 3, time: 1, takes: 0 } } });
const m = loadSave(names, null, v1);
if (m.best['BOOT SEQUENCE']?.gears !== 3 || m.best['TOWER']?.gears !== 2 || m.best['FINAL CALIBRATION']?.gears !== 1 || Object.keys(m.best).length !== 3) fail('v1 save: best results not migrated by name');
if (m.unlocked !== names.indexOf('FINAL CALIBRATION') + 2) fail(`v1 save: old finale should unlock next mission (${m.unlocked})`);
const m2 = loadSave(names, null, JSON.stringify({ unlocked: 11, best: {} }));
for (const n of ['ONE-SHOT', 'PIGGYBACK', 'TOWER']) if (names.indexOf(n) >= m2.unlocked) fail(`v1 save: ${n} was unlocked before, locked after migration`);
const c = loadSave(names, '{not json', null);
if (c.unlocked !== 1 || Object.keys(c.best).length) fail('corrupt save not reset');
const v2 = loadSave(names, JSON.stringify({ v: 2, unlocked: 999, best: { 'NO SUCH LEVEL': { gears: 3, time: 1, takes: 0 }, HOLD: { gears: 9, time: 1, takes: 0 } } }), null);
if (v2.unlocked !== names.length || Object.keys(v2.best).length) fail('v2 save: bad entries not filtered / unlocked not clamped');
// two tabs: merging never loses an unlock or a better result from either side
const ta = loadSave(names, JSON.stringify({ v: 2, chapter: 'blackout', unlocked: 3, best: { 'BOOT SEQUENCE': { gears: 2, time: 7, takes: 0 }, HOLD: { gears: 3, time: 4, takes: 1 } } }), null);
const tb = loadSave(names, JSON.stringify({ v: 2, unlocked: 2, best: { 'BOOT SEQUENCE': { gears: 3, time: 4.4, takes: 0 } } }), null);
for (const mg of [mergeSave(ta, tb), mergeSave(tb, ta)]) {
  if (mg.unlocked !== 3 || mg.best.HOLD?.gears !== 3 || mg.best['BOOT SEQUENCE']?.gears !== 3 || mg.best['BOOT SEQUENCE']?.time !== 4.4) fail(`save merge lost progress: ${JSON.stringify(mg)}`);
}
if (JSON.stringify(mergeSave(ta, loadSave(names, null, null))) !== JSON.stringify(ta)) fail('merging an empty save changed the save');
// settings: corrupt / foreign values fall back to defaults (a non-finite volume used to break WebAudio)
const D = { volume: 0.8, music: 0.6, shake: 1, reducedFlash: false, musicOn: true };
const cs = cleanSettings({ volume: 'loud', music: 7, shake: 9, reducedFlash: 'yes', musicOn: 0, x: 1 }, D);
if (JSON.stringify(cs) !== JSON.stringify({ volume: 0.8, music: 1, shake: 1, reducedFlash: false, musicOn: true })) fail(`settings not sanitised: ${JSON.stringify(cs)}`);
for (const o of [null, 5, 'x', [], { volume: NaN }, { volume: -3 }]) { const r = cleanSettings(o, D); if (!(r.volume >= 0 && r.volume <= 1) || ![0, 0.5, 1].includes(r.shake)) fail(`settings ${JSON.stringify(o)} -> ${JSON.stringify(r)}`); }
const ok = cleanSettings({ volume: 0.3, music: 0, shake: 0.5, reducedFlash: true, musicOn: false }, D);
if (ok.volume !== 0.3 || ok.music !== 0 || ok.shake !== 0.5 || !ok.reducedFlash || ok.musicOn) fail('valid settings not kept');
console.log(bad ? `${bad} problem(s)` : `all ${LEVELS.length} levels: 3 gears; softlock + save-migration checks passed`);
process.exit(bad ? 1 : 0);