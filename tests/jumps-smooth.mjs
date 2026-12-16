// v1.45: every slope change is smooth (no kinks), jumps are real rollers, and the flight is a plain throw (no caps, no kicks).
import test from 'node:test';
import assert from 'node:assert/strict';
import { trackFor, makeKart, stepKart, AIR_H, JUMP_V, TUNE_DEFAULT as T , sample } from '../shared/core.js';
import { TRACKS, lengthsOf } from '../shared/tracks.js';

const H = 1 / 120, G = 9.81;
const each = (fn) => { for (let id = 0; id < TRACKS.length; id++) for (const L of lengthsOf(id)) fn(trackFor(id, { length: L }), `${TRACKS[id].name} ${L}x`); };

test('the road never kinks: the slope changes by at most 4% per metre anywhere on the course, and never runs uphill', () => {
  each((tr, name) => {
    for (let i = 1; i < tr.fin; i++) {
      assert.ok(Math.abs(tr.grade[i] - tr.grade[i - 1]) <= 0.04, `${name}: slope jumps by ${(tr.grade[i] - tr.grade[i - 1]).toFixed(3)} at ${i} m`);
      assert.ok(tr.grade[i] >= 0, `${name}: uphill at ${i} m`);
    }
  });
});

test('a kart below the take-off speed rolls over a jump; above it, it flies further the faster it goes', () => {
  const tr = trackFor(3), j = tr.jumps[0];
  const run = (v) => { const k = makeKart(0, j - 40, 0, false, 1), O = {}; k.v = v; k.tuck = 1; let maxH = 0, air = 0, t0 = null, t1 = null;
    for (let n = 0; n < 6 * 120 && k.s < j + 90; n++) { const h0 = k.h; stepKart(k, tr, T, H, O); k.v = v; maxH = Math.max(maxH, k.h);
      if (k.h > AIR_H) { air += H; if (t0 === null) t0 = k.s; } else if (h0 > AIR_H && t1 === null) t1 = k.s; }
    return { maxH, air, dist: t0 !== null && t1 !== null ? t1 - t0 : 0 }; };
  assert.ok(run(JUMP_V * 0.85).maxH < AIR_H, 'just below the take-off speed: stays on the road');
  const a = run(22), b = run(28), c = run(33);
  assert.ok(a.air > 0.2 && b.air > a.air && c.air > b.air, `air ${a.air.toFixed(2)} / ${b.air.toFixed(2)} / ${c.air.toFixed(2)} s`);
  assert.ok(c.dist > b.dist && b.dist > a.dist, `flew ${a.dist.toFixed(0)} / ${b.dist.toFixed(0)} / ${c.dist.toFixed(0)} m`);
});

test('in the air the kart is a thrown body: it keeps its speed (only air drag), its heading, and falls at g', () => {
  const tr = trackFor(3), j = tr.jumps[0], k = makeKart(0, j - 30, 0, false, 1), O = {}, O2 = {}; k.v = 30; k.tuck = 1;
  let vy0 = null, t = 0, v0 = null, psi0 = null;
  for (let n = 0; n < 6 * 120 && k.s < j + 80; n++) {
    stepKart(k, tr, T, H, O);
    if (k.h > 0.2) {
      if (vy0 === null) { vy0 = k.vy; v0 = k.v; psi0 = k.psi; t = 0; } else t += H;
      if (t > 0.3) { assert.ok(Math.abs(k.vy - (vy0 - G * t)) < 0.05, 'falls at g'); assert.ok(k.v <= v0 && v0 - k.v < 1.0, 'only drag slows it'); assert.equal(k.psi, psi0); break; }
    }
  }
  assert.ok(vy0 !== null, 'it flew');
});

test('landing on the downslope turns the fall into speed along the road instead of losing it', () => {
  const tr = trackFor(3), j = tr.jumps[0], k = makeKart(0, j - 30, 0, false, 1), O = {}, O2 = {}; k.v = 30; k.tuck = 1;
  let before = null, after = null, flew = false;
  for (let n = 0; n < 6 * 120 && k.s < j + 90; n++) { const h0 = k.h, v = k.v; if (k.fly) { sample(tr, k.s + Math.max(8, k.v * 0.6), O2); k.tuck = k.att + k.attV * 0.35 + Math.atan(O2.grade) > 0 ? 1 : 0; } stepKart(k, tr, T, H, O); /* v1.66: fly level (a crooked landing now costs speed on its own) */ if (k.h > AIR_H) flew = true; if (flew && h0 > 0 && k.h === 0 && before === null) { before = v; after = k.v; } }
  assert.ok(before !== null && after >= before - 0.05, `landed at ${before?.toFixed(2)} -> ${after?.toFixed(2)} m/s`);
});
