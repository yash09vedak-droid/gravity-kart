// v1.44.0: on a launch map the outside of every corner is a real curved ramp. A kart that slides onto it rides up it with its own speed
// and leaves at the lip; nothing pushes it.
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

test('no brake at speed: rides up the ramp, leaves over the lip, lands outside the road and loses time', () => {
  const { tr, race, k, c0 } = setup(); const r = drive(tr, race, k, c0, 26, 0);
  assert.ok(r.first, 'went over the lip'); assert.ok(r.maxH > 5, `flew ${r.maxH.toFixed(1)} m high`);
  assert.ok(k.falls >= 1 && k.launched >= 1);
});

test('the ramp is a surface: the kart is never inside it, and the sideways speed it brings sets how high it climbs', () => {
  const { tr, race, k, c0 } = setup(); Object.assign(k, { s: c0 + 20, d: 2.0, psi: 0.3, v: 12 });
  let maxH = 0, side = Math.sign(tr.edge[c0 + 20]) || 1; k.d = side * 2.0; k.psi = side * 0.3;
  for (let i = 0; i < 120 * 2 && !k.over; i++) { stepRace(race, tr, T, H, new Map([[k.id, { steer: 0, brake: 0, tuck: 0 }]])); maxH = Math.max(maxH, k.h); }
  assert.ok(maxH > 0.1 && maxH < 3, `a gentle slide climbs ${maxH.toFixed(2)} m`);
  assert.equal(k.launched || 0, 0, 'a gentle slide comes back down onto the road');
  const fast = setup(); Object.assign(fast.k, { s: c0 + 20, d: side * 2.0, psi: side * 0.7, v: 22 }); let maxF = 0;
  for (let i = 0; i < 120 * 2 && !fast.k.over; i++) { stepRace(fast.race, fast.tr, T, H, new Map([[fast.k.id, { steer: 0, brake: 0, tuck: 0 }]])); maxF = Math.max(maxF, fast.k.h); }
  assert.ok(maxF > maxH * 1.4, `a harder hit climbs further (${maxF.toFixed(1)} m vs ${maxH.toFixed(1)} m)`);
});

test('braking in time carries the corner; braking late rides up less and falls sooner', () => {
  const a = setup(), safe = drive(a.tr, a.race, a.k, a.c0, 26, 70); assert.equal(a.k.launched || 0, 0, 'braked early: no launch'); assert.ok(safe.maxH < 0.5);
  const b = setup(), late = drive(b.tr, b.race, b.k, b.c0, 26, 30); assert.ok(late.first, 'braked late: over the lip');
  const c = setup(), none = drive(c.tr, c.race, c.k, c.c0, 26, 0); assert.ok(late.maxH < none.maxH * 0.7, `late brake ${late.maxH.toFixed(1)} m vs no brake ${none.maxH.toFixed(1)} m`);
});

test('after the landing the kart is put back on the road well inside the ramp, so it is not thrown again at once', () => {
  const { tr, race, k, c0 } = setup(); const sd = Math.sign(tr.edge[c0 + 10]) || 1; Object.assign(k, { s: c0 + 10, d: sd * 3.2, psi: sd * 0.9, v: 22 });
  let n = 0; while (!(k.fallen > 0) && n++ < 120 * 12) stepRace(race, tr, T, H, new Map([[k.id, { steer: 0, brake: 0, tuck: 0 }]]));
  assert.ok(k.fallen > 0 && k.out === 1, 'landed outside');
  let t = 0; while (k.fallen > 0 && t < 5) { stepRace(race, tr, T, H, new Map()); t += H; }
  assert.ok(Math.abs(t - OFF_TIME) < 0.15); assert.ok(Math.abs(k.d) <= tr.halfW - 2.5 + 1e-3, `back at d=${k.d.toFixed(2)}`);
  const launched = k.launched; for (let i = 0; i < 120; i++) stepRace(race, tr, T, H, new Map([[k.id, { steer: 0, brake: 1, tuck: 0 }]]));
  assert.equal(k.launched, launched, 'not launched again');
});
