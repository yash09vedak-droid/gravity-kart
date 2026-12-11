// v1.48.0: glitch-free driving, part 2: eased hairpins, soft wall contact, taller barrier along jump landings.
import test from 'node:test';
import assert from 'node:assert/strict';
import { trackFor, createRace, stepRace, TUNE_DEFAULT as T, WALL_TOP, JUMP_WALL, wallTopAt } from '../shared/core.js';
import { TRACKS, defFor, minSeparation, easeLen } from '../shared/tracks.js';

const H = 1 / 120;
const setup = (id, L = 1) => { const tr = trackFor(id, { length: L }), race = createRace(tr, T, 0, { humans: 1, seed: 2, shuffle: false }); race.time = 1; race.started = true; return { tr, race, k: race.karts[0], run(n) { for (let i = 0; i < n; i++) stepRace(race, tr, T, H, new Map()); } }; };

test('eased hairpins: the long Hillside routes keep clear of themselves and stay about the planned length', () => {
  for (const [L, lo, hi] of [[3, 3400, 4400], [5, 5800, 7500]]) {
    const tr = trackFor(0, { length: L });
    assert.ok(tr.fin > lo && tr.fin < hi, `${L}x is ${tr.fin | 0} m`);
    assert.ok(minSeparation(defFor(0, L).ctrl) >= 26);
  }
  assert.equal(easeLen(180, 18), 18, 'a spiral is never longer than the radius'); assert.ok(easeLen(180, 40) <= 28);
});

test('barrier height: low everywhere except along the landing of a jump; launch maps keep theirs', () => {
  const tr = trackFor(3); const j = tr.jumps[1];
  assert.equal(wallTopAt(tr, j - 100), WALL_TOP); assert.equal(wallTopAt(tr, j + 60), JUMP_WALL); assert.equal(wallTopAt(tr, j + 200), WALL_TOP);
  const mid = wallTopAt(tr, j - 14); assert.ok(mid > WALL_TOP && mid < JUMP_WALL, 'eases in');
  const lp = trackFor(5); assert.equal(wallTopAt(lp, 400), WALL_TOP); assert.equal(lp.jumps.length, 0);
});

test('a kart that flies wide before a jump meets the taller wall instead of going over it', () => {
  const { tr, k, run } = setup(3, 1); const j = tr.jumps[2];
  Object.assign(k, { s: j - 30, d: 1.8, psi: 0.06, v: 38, h: 0 });
  for (let i = 0; i < 120 * 6 && !(k.fallen > 0) && k.s < j + 200; i++) run(1);
  assert.equal(k.out, 0, 'did not leave the road'); assert.equal(k.falls, 0);
  assert.ok(Math.abs(k.d) <= (tr.halfW || 4.2) + 0.01);
});

test('wall contact is spread over several ticks: no sudden jump in speed or heading', () => {
  for (const psi of [0.3, 0.6, 1.0]) {
    const { tr, k, run } = setup(1, 1); Object.assign(k, { s: 200, d: (tr.halfW || 4.2) - 0.5, psi, v: 20, h: 0 });
    const v0 = k.v; let pv = k.v, pp = k.psi, maxDv = 0, maxDp = 0;
    for (let i = 0; i < 120; i++) { run(1); maxDv = Math.max(maxDv, pv - k.v); maxDp = Math.max(maxDp, Math.abs(k.psi - pp)); pv = k.v; pp = k.psi; }
    assert.ok(maxDv < 2.6, `psi ${psi}: one tick took ${maxDv.toFixed(2)} m/s`); assert.ok(maxDp < 0.3, `psi ${psi}: one tick turned ${maxDp.toFixed(2)} rad`);
    assert.ok(k.v > v0 * 0.55, `psi ${psi}: kept most of its speed`); assert.ok(k.psi < 0.1, 'left the wall pointing along the road');
  }
});
