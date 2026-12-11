import test from 'node:test';
import assert from 'node:assert/strict';
import { core, straight, H } from './lib/helpers.js';

const { createRace, stepRace, applyInput, makeKart, packKart, unpackKart, buildTrack, TUNE_DEFAULT: T } = core;
const idle = { steer: 0, brake: 0, tuck: 0, assist: false };

test('every human kart reads its own input', () => {
  const race = createRace(straight(), T, 2, { humans: 2, seed: 5 });
  assert.deepEqual(race.karts.map((k) => k.isBot), [true, true, false, false]);
  const inputs = new Map([[2, { ...idle, steer: -1 }], [3, { ...idle, steer: 1 }]]);
  for (let i = 0; i < 400; i++) stepRace(race, straight(), T, H, inputs);
  assert.ok(race.karts[2].steer < 0 && race.karts[3].steer > 0);
});

test('overtakes are counted per human kart', () => {
  const tr = straight(), race = createRace(tr, T, 0, { humans: 2, seed: 5 });
  const [a, b] = race.karts;
  race.time = 0; race.started = true;
  Object.assign(a, { s: 100, d: -2, v: 10 }); Object.assign(b, { s: 95, d: 2, v: 20 });
  for (let i = 0; i < 240; i++) stepRace(race, tr, T, H, new Map());
  assert.equal(b.overtakes, 1); assert.equal(a.overtakes, 0);
});

test('applyInput matches the steering inside stepRace', () => {
  const tr = straight(), race = createRace(tr, T, 0, { seed: 1 }), local = makeKart(0, 0, 0, false, 1);
  const input = { ...idle, steer: 1 };
  race.time = 0; race.started = true;
  for (let i = 0; i < 200; i++) { stepRace(race, tr, T, H, new Map([[0, input]])); applyInput(local, input, H); }
  assert.equal(local.steer, race.karts[0].steer);
  assert.equal(local.steer, core.STEER_MAX, 'holding full steering ramps past 1 (original feel, restored in v1.47.1)');
  const drift = { ...idle, steer: 1, brake: 1 }, r2 = createRace(tr, T, 0, { seed: 1 }), l2 = makeKart(0, 0, 0, false, 1); r2.time = 0; r2.started = true;
  for (let i = 0; i < 200; i++) { stepRace(r2, tr, T, H, new Map([[0, drift]])); applyInput(l2, drift, H); }
  assert.equal(l2.steer, r2.karts[0].steer); assert.equal(l2.steer, core.STEER_MAX, 'full steering with the brake on: a drift');
});

test('tick counts every step, countdown included', () => {
  const race = createRace(straight(), T, 1, { seed: 1 });
  for (let i = 0; i < 500; i++) stepRace(race, straight(), T, H, new Map());
  assert.equal(race.tick, 500);
});

test('same seed gives the same race', () => {
  const tr = buildTrack();
  const run = (seed) => {
    const race = createRace(tr, T, 7, { seed });
    for (let i = 0; i < 120 * 60; i++) stepRace(race, tr, T, H, new Map());
    return race.karts.map(packKart);
  };
  assert.deepEqual(run(3), run(3));
  assert.notDeepEqual(run(3), run(4));
});

test('packKart / unpackKart round trip through JSON', () => {
  const k = makeKart(3, 512.34567, -1.23456, false, 1);
  Object.assign(k, { psi: -0.123456, v: 21.98765, steer: -1.8, brake: 0.5, tuck: 1, tip: 0.4321, fallen: 0.8, fallSide: -1, ghost: 2.5, slip: 0.2, yaw: -0.77, finished: true, assist: true });
  const out = unpackKart(JSON.parse(JSON.stringify(packKart(k))), makeKart(0, 0, 0, false, 1));
  for (const f of ['id', 'tuck', 'fallSide', 'finished', 'assist']) assert.equal(out[f], k[f], f);
  for (const f of ['s', 'd', 'v', 'brake', 'ghost']) assert.ok(Math.abs(out[f] - k[f]) <= 0.005 + 1e-9, f);
  for (const f of ['psi', 'steer', 'tip', 'fallen', 'slip', 'yaw']) assert.ok(Math.abs(out[f] - k[f]) <= 0.0005 + 1e-9, f);
});
