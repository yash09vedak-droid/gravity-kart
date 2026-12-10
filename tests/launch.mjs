// v1.46: on a launch map the outside of every corner is a bobsleigh wall: a quarter circle that goes on straight up.
// A kart that runs wide rides up it on its own speed and around the corner, settles where the bend and gravity balance, and comes
// back down at the exit. Only a kart that brings more sideways energy than the wall is tall goes over the top. Nothing pushes it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { trackFor, createRace, stepRace, wallAt, RAMP_R, RAMP_WALL, TUNE_DEFAULT as T, OFF_TIME, AIR_H } from '../shared/core.js';

const H = 1 / 120;
function setup(id = 5) {
  const tr = trackFor(id), race = createRace(tr, T, 0, { humans: 1, seed: 2, shuffle: false });
  race.time = 1; race.started = true; const k = race.karts[0];
  let c0 = 0; for (let i = 160; i < tr.n; i++) if (Math.abs(tr.kap[i]) > 0.012) { c0 = i; break; }
  let c1 = c0; while (Math.abs(tr.kap[c1]) > 0.012) c1++;
  return { tr, race, k, c0, c1 };
}
// v0 m/s, from 60 m before the first corner, no steering (or steering into the bend), braking for `brakeAt` metres before it
function run(v0, { brakeAt = 0, steer = false, wallBrake = false } = {}) {
  const S = setup(), { tr, race, k, c0, c1 } = S; Object.assign(k, { s: c0 - 60, d: 0, psi: 0, v: v0 });
  let maxH = 0, onWall = 0, vWallIn = null, vWallOut = null, wallAir = 0;
  for (let i = 0; i < 120 * 20 && k.s < c1 + 60; i++) {
    const kp = tr.kap[Math.round(k.s)] || 0, st = steer && Math.abs(kp) > 0.01 ? Math.sign(kp) : 0;
    const br = (brakeAt && k.s > c0 - brakeAt && k.s < c0) || (wallBrake && k.wall) ? 1 : 0;
    stepRace(race, tr, T, H, new Map([[k.id, { steer: st, brake: br, tuck: 0 }]]));
    maxH = Math.max(maxH, k.h);
    if (k.wall) { onWall += H; if (k.h > AIR_H) wallAir++; if (vWallIn === null) vWallIn = k.v; vWallOut = k.v; }
  }
  return { ...S, maxH, onWall, vWallIn, vWallOut, wallAir };
}

test('the launch maps have a wall on the outer edge of every corner and none on the inner edge', () => {
  for (const id of [5, 6]) {
    const tr = trackFor(id); assert.ok(tr.launch && tr.edge);
    let corners = 0;
    for (let i = 2; i < tr.n - 2; i++) if (Math.abs(tr.kap[i]) > 0.02) { assert.equal(tr.edge[i], -Math.sign(tr.kap[i]), `outer side at ${i}`); corners++; }
    assert.ok(corners > 300);
  }
  assert.equal(trackFor(0).edge, null); assert.equal(trackFor(0).launch, false);
  const tr = trackFor(5), mid = tr.edge.findIndex((e, i) => e && tr.edgeK[i] > 0.999), side = tr.edge[mid], o = {};
  wallAt(tr, mid, side * (tr.halfW - RAMP_R), o); assert.equal(o.fh, 0, 'flush with the road where it starts');
  wallAt(tr, mid, side * tr.halfW, o); assert.ok(Math.abs(o.fh - RAMP_R) < 1e-6 && o.sin === 1, 'vertical at the edge');
  assert.ok(Math.abs(o.top - (RAMP_R + RAMP_WALL)) < 1e-6);
});

test('like a bobsleigh: at a sensible speed the kart rides up the wall, round the corner, and back down with no fall', () => {
  const r = run(19);
  assert.equal(r.k.falls, 0); assert.equal(r.k.launched || 0, 0);
  assert.ok(r.onWall > 1.5, `on the wall for ${r.onWall.toFixed(1)} s`);
  assert.ok(r.maxH > 1.5 && r.maxH < RAMP_R + RAMP_WALL, `rode ${r.maxH.toFixed(2)} m up the wall`);
  assert.ok(r.wallAir > 60, 'well up the wall, yet riding it, not flying');
  assert.ok(r.k.h === 0 && Math.abs(r.k.d) < r.tr.halfW, 'back on the road after the corner');
});

test('the faster it goes, the higher it rides; the wheels work on the wall (the brake slows it there)', () => {
  const a = run(15), b = run(19);
  assert.ok(b.maxH > a.maxH + 0.3, `${a.maxH.toFixed(2)} m at 54 km/h, ${b.maxH.toFixed(2)} m at 68 km/h`);
  const c = run(19, { wallBrake: true });
  assert.ok(c.vWallOut < b.vWallOut - 2, `braking on the wall: ${c.vWallOut.toFixed(1)} vs ${b.vWallOut.toFixed(1)} m/s`);
});

test('flat out into the corner it goes over the top and falls; braking in time keeps it on the wall', () => {
  const fast = run(30); assert.ok(fast.k.launched >= 1 && fast.k.falls >= 1, 'over the top');
  const late = run(30, { brakeAt: 40 }); assert.equal(late.k.falls, 0, 'braked 40 m before: rides the wall');
  const early = run(30, { brakeAt: 60 }); assert.equal(early.k.falls, 0); assert.ok(early.maxH < late.maxH, 'braked earlier: rides lower');
  const steer = run(28, { steer: true }); assert.equal(steer.k.falls, 0, 'steering into the bend at 100 km/h: the wall holds the rest');
});

test('after landing outside, the kart is put back on the flat floor inside the wall, so it is not on the wall at once', () => {
  const { tr, race, k, c0 } = setup(); const sd = Math.sign(tr.edge[c0 + 10]) || 1;
  Object.assign(k, { s: c0 - 60, d: 0, psi: 0, v: 30 });
  let n = 0; while (!(k.fallen > 0) && n++ < 120 * 12) stepRace(race, tr, T, H, new Map([[k.id, { steer: 0, brake: 0, tuck: 0 }]]));
  assert.ok(k.fallen > 0 && k.out === 1, 'landed outside');
  let t = 0; while (k.fallen > 0 && t < 5) { stepRace(race, tr, T, H, new Map()); t += H; }
  assert.ok(Math.abs(t - OFF_TIME) < 0.15); assert.ok(Math.abs(k.d) <= tr.halfW - RAMP_R + 1e-3, `back at d=${k.d.toFixed(2)}`);
  void sd;
});
