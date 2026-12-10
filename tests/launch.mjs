// v1.44.0: on a launch map the curved ramp on the outside of a corner throws a kart that slides onto it
import test from 'node:test';
import assert from 'node:assert/strict';
import { trackFor, createRace, stepRace, TUNE_DEFAULT as T, OFF_TIME } from '../shared/core.js';

const H = 1 / 120;
function setup(id = 5) {
  const tr = trackFor(id), race = createRace(tr, T, 0, { humans: 1, seed: 2, shuffle: false });
  race.time = 1; race.started = true; const k = race.karts[0];
  let c0 = 0; for (let i = 160; i < tr.n; i++) if (Math.abs(tr.kap[i]) > 0.012) { c0 = i; break; }
  return { tr, race, k, c0 };
}
function drive(tr, race, k, c0, v0, brakeAt) {
  Object.assign(k, { s: 150, d: 0, psi: 0, v: v0 });
  let maxH = 0, first = null;
  for (let i = 0; i < 120 * 30 && k.s < c0 + 120; i++) {
    const kp = tr.kap[Math.round(k.s)], steer = Math.abs(kp) > 0.01 ? -Math.sign(kp) : 0;
    const brake = brakeAt && k.s > c0 - brakeAt && k.s < c0 + 30 ? 1 : 0;
    stepRace(race, tr, T, H, new Map([[k.id, { steer, brake, tuck: 0 }]]));
    maxH = Math.max(maxH, k.h); if (k.launched && first === null) first = { t: i * H, v: k.v, d: k.d };
  }
  return { maxH, first };
}

test('the launch maps have a ramp on the outer edge of every corner and none on the inner edge', () => {
  for (const id of [5, 6]) {
    const tr = trackFor(id); assert.ok(tr.launch && tr.edge);
    let corners = 0;
    for (let i = 2; i < tr.n - 2; i++) {
      if (Math.abs(tr.kap[i]) > 0.02) { assert.equal(tr.edge[i], -Math.sign(tr.kap[i]), `outer side at ${i}`); corners++; }
    }
    assert.ok(corners > 300);
  }
  assert.equal(trackFor(0).edge, null); assert.equal(trackFor(0).launch, false);
});

test('no brake at speed: thrown high and far, lands outside the road and loses time', () => {
  const { tr, race, k, c0 } = setup(); const r = drive(tr, race, k, c0, 26, 0);
  assert.ok(r.first, 'was launched'); assert.ok(r.maxH > 10, `flew ${r.maxH.toFixed(1)} m high`);
  assert.ok(k.falls >= 1 && k.launched >= 1);
});

test('braking in time carries the corner with no launch; braking late gives a low hop', () => {
  const a = setup(), safe = drive(a.tr, a.race, a.k, a.c0, 26, 70); assert.equal(a.k.launched || 0, 0, 'braked early: no launch');
  const b = setup(), late = drive(b.tr, b.race, b.k, b.c0, 26, 40); assert.ok(late.first, 'braked late: launched');
  const c = setup(), none = drive(c.tr, c.race, c.k, c.c0, 26, 0); assert.ok(late.maxH < none.maxH * 0.6, `late brake ${late.maxH.toFixed(1)} m vs no brake ${none.maxH.toFixed(1)} m`);
});

test('after the landing the kart is put back on the road well inside the ramp, so it is not thrown again at once', () => {
  const { tr, race, k, c0 } = setup(); Object.assign(k, { s: c0 + 10, d: 3.2, psi: 0.1, v: 22 });
  let n = 0; while (!(k.fallen > 0) && n++ < 120 * 12) stepRace(race, tr, T, H, new Map([[k.id, { steer: 0, brake: 0, tuck: 0 }]]));
  assert.ok(k.fallen > 0 && k.out === 1, 'landed outside');
  let t = 0; while (k.fallen > 0 && t < 5) { stepRace(race, tr, T, H, new Map()); t += H; }
  assert.ok(Math.abs(t - OFF_TIME) < 0.15); assert.ok(Math.abs(k.d) <= tr.halfW - 2.3 + 1e-6, `back at d=${k.d.toFixed(2)}`);
  const launched = k.launched; for (let i = 0; i < 120; i++) stepRace(race, tr, T, H, new Map([[k.id, { steer: 0, brake: 1, tuck: 0 }]]));
  assert.equal(k.launched, launched, 'not launched again');
});
