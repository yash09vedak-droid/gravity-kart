// What a map is like, worked out from the track itself (pure data, no rendering): used on the map buttons and in the lobby.
// metres: the race distance (start to the finish line); turns: separate bends of at least 35 degrees (a bend that swings straight into
// the opposite way counts as two); drop: height lost start to line; steepest: the steepest grade over 20 m, in percent; minR: tightest bend.
import { trackFor } from './core.js';
import { TRACKS } from './tracks.js';

const MIN_K = 0.008, MIN_ANGLE = 35 * Math.PI / 180, JOIN = 12; // curvature that counts as "in a bend", least turn that counts, metres of straight that do not end a bend
export function countTurns(kap, fin) {
  let turns = 0, run = null;
  const close = () => { if (run && run.a >= MIN_ANGLE) turns++; run = null; };
  for (let i = 0; i < fin; i++) {
    const k = kap[i];
    if (Math.abs(k) >= MIN_K) {
      if (run && Math.sign(k) !== run.sign) close();
      if (!run) run = { sign: Math.sign(k), a: 0, gap: 0 };
      run.a += Math.abs(k); run.gap = 0; // one sample per metre
    } else if (run && ++run.gap > JOIN) close();
  }
  close(); return turns;
}
const cache = new Map();
export function trackSummary(id) {
  if (cache.has(id)) return cache.get(id);
  const tr = trackFor(id), fin = tr.fin; let mk = 0, steepest = 0;
  for (let i = 0; i < fin; i++) { mk = Math.max(mk, Math.abs(tr.kap[i])); }
  for (let i = 20; i < fin; i++) steepest = Math.max(steepest, (tr.py[i - 20] - tr.py[i]) / 20);
  const r = { metres: Math.round(fin), turns: countTurns(tr.kap, fin), drop: Math.round(tr.py[0] - tr.py[fin]), steepest: Math.round(steepest * 100), minR: mk > 1e-6 ? 1 / mk : Infinity, jumps: tr.jumps.length };
  cache.set(id, r); return r;
}
export const byLength = () => TRACKS.map((_, id) => id).sort((a, b) => trackSummary(a).metres - trackSummary(b).metres || a - b); // the picker lists the maps shortest first
export const lengthText = (m) => `${m.toLocaleString('en-US')} m`;
export const statLine = (id) => { const s = trackSummary(id); return `${lengthText(s.metres)} · ${s.turns} ${s.turns === 1 ? 'turn' : 'turns'} · ↓${s.drop} m`; };
