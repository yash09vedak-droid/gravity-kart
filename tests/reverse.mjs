// v1.42.0: a gravity kart can turn all the way round, and gravity rolls it backwards down the hill (real physics, no heading limit)
import test from 'node:test';
import assert from 'node:assert/strict';
import { trackFor, makeKart, stepKart, TUNE_DEFAULT, wrapAngle } from '../shared/core.js';
const tr = trackFor(0), tune = { ...TUNE_DEFAULT }, DT = 1 / 120, o = {};
const kart = (s, psi = 0, v = 0) => { const k = makeKart(0, s, 0, false, 1); k.psi = psi; k.v = v; return k; };
const run = (k, sec, ctl = () => {}) => { for (let t = 0; t < sec; t += DT) { ctl(k, t); stepKart(k, tr, tune, DT, o); } return k; };
test('turned to face uphill, it rolls backwards down the hill', () => {
  const k = run(kart(120, Math.PI), 4);
  assert.ok(k.v < -1, 'rolling backwards: v=' + k.v.toFixed(2)); assert.ok(k.s > 121, 'moved down the road: s=' + k.s.toFixed(1));
});
test('the brake holds a kart that faces uphill', () => {
  const k = run(kart(120, Math.PI), 3, (q) => { q.brake = 1; });
  assert.equal(k.v, 0); assert.ok(Math.abs(k.s - 120) < 0.01);
});
test('a moving kart can steer all the way round (no heading limit)', () => {
  let maxPsi = 0;
  const k = kart(150, 0, 5); k.d = -3; run(k, 4, (q) => { q.steer = 1; maxPsi = Math.max(maxPsi, Math.abs(q.psi)); }); // full lock at rolling speed: a U-turn across the road
  assert.ok(maxPsi > 2.5, 'turned past 143 degrees: ' + maxPsi.toFixed(2));
});
test('rolling backwards, the steering turns the other way', () => {
  const a = run(kart(120, Math.PI, -4), 0.5, (q) => { q.steer = 0.5; });
  const b = run(kart(120, 0, 4), 0.5, (q) => { q.steer = 0.5; });
  assert.ok(Math.sign(wrapAngle(a.psi - Math.PI)) === -Math.sign(b.psi), `${a.psi} vs ${b.psi}`);
});
test('a normal downhill run never goes negative', () => {
  let minV = 9; run(kart(40, 0, 3.5), 10, (q) => { minV = Math.min(minV, q.v); });
  assert.ok(minV >= 0);
});
test('heading stays inside -pi..pi', () => { for (const a of [0, 3.5, -3.5, 7, -10]) { const w = wrapAngle(a); assert.ok(w >= -Math.PI && w < Math.PI); assert.ok(Math.abs(Math.sin(w) - Math.sin(a)) < 1e-9); } });
