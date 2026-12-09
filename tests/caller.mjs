import test from 'node:test';
import assert from 'node:assert/strict';
import { createCaller, stepCaller, CALLER } from '../shared/caller.js';
const HW = 4.2, DT = 1 / 120;
// karts start with the 3.5 m/s push from createRace/stepRace and gain a little speed; seed 1 = he runs to the +d wall
function run(seed, lanes, until = 8) {
  const c = createCaller(seed, HW); const ks = lanes.map(([s, d], id) => ({ id, s, d, v: 3.5, h: 0 })); const log = [];
  for (let t = 0; t < until; t += DT) {
    ks.forEach((k) => { k.v = 3.5 + 0.4 * t; k.s += k.v * DT; });
    const h = stepCaller(c, t, DT, ks); if (h.length) log.push({ t, id: h[0].id });
  }
  return { c, log };
}
const GRID = [[32, -1.7], [32, 1.7], [27.5, -1.7], [27.5, 1.7], [23, -1.7], [23, 1.7]];
test('the grid racing straight in its start lanes misses him', () => {
  const { c, log } = run(1, GRID); assert.equal(log.length, 0); assert.equal(c.mode, 'safe'); assert.ok(c.d > HW);
});
test('a kart that swerves to his inside throws him over the wall', () => {
  const { c, log } = run(1, [[32, -1.7], [32, 2.3], [27.5, -1.7], [27.5, 1.7]]);
  assert.equal(log.length, 1); assert.equal(log[0].id, 1); assert.equal(c.mode, 'safe'); assert.ok(c.d > HW, 'outside: d=' + c.d.toFixed(2));
});
test('a kart on his outside throws him back onto the road, and a kart behind hits him again', () => {
  const { c, log } = run(1, [[32, -1.7], [32, 3.3], [27.5, -1.7], [27.5, 1.7]]);
  assert.ok(log.length >= 2, JSON.stringify(log)); assert.equal(log[0].id, 1); assert.notEqual(log[1].id, 1);
});
test('after landing on the road he gets up and escapes over the nearest wall', () => {
  const { c, log } = run(1, [[32, 3.95], [27.5, 0.5], [27.5, -1.0], [23, 1.0]]);
  assert.equal(log.length, 1); assert.equal(c.mode, 'safe'); assert.ok(c.d < -HW, 'went to the near (-d) wall: d=' + c.d.toFixed(2));
});
test('no hits before GO, and the same inputs give the same result', () => {
  const c = createCaller(5, HW); assert.deepEqual(stepCaller(c, -1, DT, [{ id: 0, s: CALLER.s, d: 0, v: 5, h: 0 }]), []);
  const a = run(1, [[32, 3.3], [27.5, -1.7]]), b = run(1, [[32, 3.3], [27.5, -1.7]]);
  assert.deepEqual([a.c.s, a.c.d, a.log], [b.c.s, b.c.d, b.log]);
});
