// Airborne karts: the road can push a kart up but never pull it down, so a sharp crest at speed throws it into the air.
import test from 'node:test';
import assert from 'node:assert/strict';
import { straight } from './lib/helpers.js';
import { trackFor, buildTrack, makeKart, stepKart, packKart, unpackKart, createRace, stepRace, AIR_H, TUNE_DEFAULT as T } from '../shared/core.js';

const H = 1 / 120, O = {};
// a straight that is nearly flat until 145 m, then drops at 10%: a sharp crest (what Straight Drop had before v1.17 smoothed it)
function crest() { const tr = straight(0.005), g = tr.grade; for (let i = 145; i < 220; i++) g[i] = 0.1; tr.py[0] = 60; for (let i = 1; i < tr.n; i++) tr.py[i] = tr.py[i - 1] - g[i - 1]; return tr; }
function launch(v, steer = 0) {
  const tr = crest(), k = makeKart(0, 120, 0, false, 1); k.v = v; k.tuck = 1; // a straight with one sharp crest at 145 m
  let maxH = 0, airT = 0, psiAtTakeoff = null, psiMax = 0;
  for (let i = 0; i < 120 * 3 && k.s < 205; i++) { // the next crest is at 220 m
    stepKart(k, tr, T, H, O);
    if (k.h > AIR_H) { airT += H; if (psiAtTakeoff === null) { psiAtTakeoff = k.psi; k.steer = steer; } psiMax = Math.max(psiMax, Math.abs(k.psi - psiAtTakeoff)); } // steer only once airborne
    maxH = Math.max(maxH, k.h);
  }
  return { maxH, airT, psiMax, k };
}

test('a fast kart leaves the road at a sharp crest and comes back down', () => {
  const r = launch(36); // 130 km/h
  assert.ok(r.maxH > 0.2, `flew ${r.maxH.toFixed(2)} m high`);
  assert.ok(r.airT > 0.2, `in the air for ${r.airT.toFixed(2)} s`);
  assert.equal(r.k.h, 0, 'landed again');
});

test('a slow kart rolls over the same crest without leaving the road', () => {
  const r = launch(14); // 50 km/h
  assert.ok(r.maxH < AIR_H, `stayed down (${r.maxH.toFixed(3)} m)`);
});

test('steering does nothing while flying', () => {
  const r = launch(36, 1.5);
  assert.ok(r.psiMax < 0.01, `heading changed by ${r.psiMax.toFixed(3)} rad in the air`);
});

test('rolling through dips adds no speed: with no flights, the old track speeds are unchanged', () => {
  const tr = buildTrack(0), race = createRace(tr, T, 0, { humans: 1, seed: 3 }), k = race.karts[0], inputs = new Map(); // plain profile, no jumps
  let maxH = 0, t = 0;
  while (!k.finished && t < 200) { inputs.set(0, { steer: 0, brake: 0, tuck: 1, assist: true }); stepRace(race, tr, T, H, inputs); maxH = Math.max(maxH, k.h); t += H; }
  assert.ok(maxH < AIR_H, 'Hillside has no crest sharp enough to fly');
  assert.ok(k.maxV * 3.6 < 140, `top speed ${(k.maxV * 3.6).toFixed(0)} km/h`);
});

test('height and vertical speed travel in snapshots; old snapshots read as on the road', () => {
  const k = makeKart(2, 150, 0.5, false, 1); k.h = 0.42; k.vy = -1.25;
  const out = unpackKart(JSON.parse(JSON.stringify(packKart(k))), makeKart(0, 0, 0, false, 1));
  assert.equal(out.h, 0.42); assert.equal(out.vy, -1.25);
  const old = packKart(k).slice(0, 16), o2 = unpackKart(old, makeKart(0, 0, 0, false, 1));
  assert.equal(o2.h, 0); assert.equal(o2.vy, 0);
});
