// v1.21: a kart that leaves the ground high enough flies over the barrier, lands outside the road and is put back on it, losing time.
import test from 'node:test';
import assert from 'node:assert/strict';
import { trackFor, createRace, stepRace, TUNE_DEFAULT as T, OFF_TIME, WALL_TOP, HALF_W, packKart, unpackKart } from '../shared/core.js';

const H = 1 / 120;
function setup(id = 0) {
  const tr = trackFor(id); const race = createRace(tr, T, 0, { humans: 1, seed: 2, shuffle: false });
  race.time = 1; race.started = true; const k = race.karts[0];
  return { tr, race, k, run(n) { for (let i = 0; i < n; i++) stepRace(race, tr, T, H, new Map()); } };
}
const launch = (k, o) => Object.assign(k, { s: 300, d: 2, psi: 0.45, v: 24, h: 1.6, vy: 3, ...o });

test('flying high over the road edge: no invisible wall, the kart lands outside and falls off', () => {
  const { tr, k, run } = setup(); launch(k, {});
  const wl = (tr.halfW || HALF_W) - 0.55; let maxD = 0, wentOver = false;
  for (let i = 0; i < 120 * 4 && !(k.fallen > 0); i++) { run(1); maxD = Math.max(maxD, k.d); if (k.d > wl && k.h > WALL_TOP) wentOver = true; }
  assert.ok(wentOver, 'crossed the barrier line while flying');
  assert.ok(maxD > wl + 0.3, `kept going past the wall (d=${maxD.toFixed(2)}, wall at ${wl.toFixed(2)})`);
  assert.ok(k.fallen > 0 && k.out === 1, 'down and out');
  assert.equal(k.falls, 1);
  assert.equal(packKart(k)[12] & 64, 64, 'the off-road flag travels in snapshots');
  assert.equal(unpackKart(packKart(k), { }).out, 1);
});

test('after the fall the kart is back on the road, slow, with the time lost', () => {
  const { tr, k, run } = setup(); launch(k, {});
  while (!(k.fallen > 0)) run(1);
  const s0 = k.s; let t = 0;
  while (k.fallen > 0 && t < 5) { run(1); t += H; }
  assert.ok(Math.abs(t - OFF_TIME) < 0.1, `lost ${t.toFixed(2)} s`);
  assert.ok(Math.abs(k.d) <= (tr.halfW || HALF_W) - 0.9, 'back on the road');
  run(2); assert.ok(k.v < 3 && k.ghost > 0 && k.out === 0, `restarts slowly (${k.v.toFixed(2)} m/s), ghosted, flag cleared`);
  assert.ok(k.s >= s0 && k.s - s0 < 40, 'where it left (it slid a little)');
});

test('on the ground the barrier still holds: same speed and angle, a bounce and no fall', () => {
  const { tr, k, run } = setup(); launch(k, { h: 0, vy: 0 });
  const wl = (tr.halfW || HALF_W) - 0.55; let maxD = 0;
  run(120 * 3); maxD = Math.max(maxD, k.d);
  assert.ok(k.fallen === 0 && k.falls === 0 && k.out === 0);
  assert.ok(Math.abs(k.d) <= wl + 1e-6, 'never past the wall');
});

test('a low hop (below barrier height) does not clear the wall', () => {
  const { tr, k, run } = setup(); launch(k, { h: 0.2, vy: 0.5, d: (tr.halfW || HALF_W) - 0.9 });
  run(120 * 2); assert.ok(k.falls === 0 && Math.abs(k.d) <= (tr.halfW || HALF_W) - 0.55 + 1e-6);
});

test('lane mode: dividers hold even in the air', () => {
  const tr = trackFor(0, { lanes: 4 }); const race = createRace(tr, T, 3, { humans: 1, seed: 2, lanes: true }); race.time = 1; race.started = true;
  const k = race.karts[3]; Object.assign(k, { s: 300, psi: 0.5, v: 24, h: 1.6, vy: 3 }); k.d = k.laneC;
  for (let i = 0; i < 240; i++) stepRace(race, tr, T, H, new Map());
  assert.equal(k.falls, 0); assert.ok(Math.abs(k.d - k.laneC) <= k.laneW / 2);
});
