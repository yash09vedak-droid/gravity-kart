// v1.66: pitch in the air. Tucked the nose drops, upright it rises; landing off parallel to the road costs speed; bots fly level.
import test from 'node:test';
import assert from 'node:assert/strict';
import { trackFor, makeKart, stepKart, sample, createRace, stepRace, packKart, unpackKart, landingLoss, LAND_TOL, LAND_LOSS_MAX, JUMP_KICK, buildTrack, TUNE_DEFAULT as T } from '../shared/core.js';
import { TRACKS } from '../shared/tracks.js';

const H = 1 / 120;
function jump(id, v, pilot) { // fly the first jump of a map at speed v; pilot(k, tr) decides tuck while flying
  const tr = trackFor(id), j = tr.jumps[0], k = makeKart(0, j - 30, 0, false, 1), O = {}; k.v = v; k.assist = true; let flew = false, n0 = k.landN;
  for (let n = 0; n < 900 && k.s < j + 150; n++) { if (k.fly) { flew = true; k.tuck = pilot(k, tr); } else k.tuck = 1; stepKart(k, tr, T, H, O); if (flew && k.landN !== n0) break; }
  return k;
}
const O2 = {};
const level = (k, tr) => { sample(tr, k.s + Math.max(8, k.v * 0.6), O2); return k.att + k.attV * 0.35 + Math.atan(O2.grade) > 0 ? 1 : 0; };

test('landing loss: free within the tolerance, grows with the angle, nose-down a little worse, never more than half', () => {
  assert.equal(landingLoss(0), 0); assert.equal(landingLoss(LAND_TOL * 0.9), 0);
  assert.ok(landingLoss(0.3) > 0.05 && landingLoss(0.3) < landingLoss(0.5));
  assert.ok(landingLoss(-0.3) > landingLoss(0.3), 'nose-down digs in');
  assert.equal(landingLoss(2), LAND_LOSS_MAX); assert.equal(landingLoss(-2), LAND_LOSS_MAX);
});

test('holding tuck through a big jump noses down and loses speed; sitting up noses up and loses speed; flying level loses none', () => {
  for (const id of [0, 1, 7]) {
    const tuck = jump(id, 28, () => 1), up = jump(id, 28, () => 0), lv = jump(id, 28, level);
    assert.ok(tuck.landMis < -0.3 && tuck.landLoss > 0.2, `${TRACKS[id].name}: held tuck ${(tuck.landMis * 57.3).toFixed(0)} deg, -${(tuck.landLoss * 100).toFixed(0)}%`);
    assert.ok(up.landMis > 0.15 && up.landLoss > 0.04, `${TRACKS[id].name}: upright ${(up.landMis * 57.3).toFixed(0)} deg, -${(up.landLoss * 100).toFixed(0)}%`);
    assert.ok(Math.abs(lv.landMis) < LAND_TOL && lv.landLoss === 0, `${TRACKS[id].name}: level ${(lv.landMis * 57.3).toFixed(1)} deg`);
  }
});

test('the kart never flips: pitch stops at about 55 degrees nose-down', () => {
  const k = jump(1, 36, () => 1); assert.ok(k.landMis > -1.4, `${(k.landMis * 57.3).toFixed(0)} deg`);
});

test('jumps launch steeper (twice as high) without changing the road; Straight Drop and the dead-straight maps keep the old launch', () => {
  for (const id of [3, 9, 10, 11]) assert.equal(trackFor(id).jumpKick, 0, `${TRACKS[id].name}`);
  for (const id of [0, 1, 4, 7, 8]) assert.equal(trackFor(id).jumpKick, JUMP_KICK, `${TRACKS[id].name}`);
  const high = (kick) => { const tr = trackFor(1), was = tr.jumpKick; tr.jumpKick = kick; const j = tr.jumps[0], k = makeKart(0, j - 30, 0, false, 1), O = {}; k.v = 28; k.assist = true; let mh = 0;
    for (let n = 0; n < 600 && k.s < j + 90; n++) { if (k.fly) k.tuck = level(k, tr); stepKart(k, tr, T, H, O); mh = Math.max(mh, k.h); } tr.jumpKick = was; return mh; };
  assert.ok(high(JUMP_KICK) > 1.6 * high(0), `${high(JUMP_KICK).toFixed(2)} m vs ${high(0).toFixed(2)} m`);
  assert.equal(trackFor(1).py[200], buildTrack(1, { jumps: true }).py[200], 'the road itself is the same');
});

test('bots fly level: over a whole Switchback Ridge race they lose almost nothing on landings', () => {
  const tr = trackFor(7), race = createRace(tr, { ...T, bots: 5 }, 5, { humans: 0, seed: 11 }); let lost = 0, landings = 0; const seen = new Map();
  for (let t = 0; t < 400 && !race.karts.every((k) => k.finished); t += H) {
    stepRace(race, tr, T, H, new Map());
    for (const k of race.karts) if (k.landN !== (seen.get(k.id) ?? 0)) { seen.set(k.id, k.landN); if (!k.finished) { landings++; lost += k.landLoss; } } /* the finish kickers come after the line */
  }
  assert.ok(landings >= 8, `${landings} landings`); assert.ok(lost / landings < 0.02, `average loss ${(lost / landings * 100).toFixed(1)}%`);
});

test('pitch and flying travel in snapshots; old snapshots read as level and on the road', () => {
  const k = makeKart(1, 200, 0, false, 1); k.h = 1.2; k.fly = 1; k.att = -0.31; k.attV = 0.4;
  const o = unpackKart(JSON.parse(JSON.stringify(packKart(k))), makeKart(0, 0, 0, false, 1));
  assert.equal(o.att, -0.31); assert.equal(o.attV, 0.4); assert.equal(o.fly, 1);
  const old = unpackKart(packKart(k).slice(0, 20), makeKart(0, 0, 0, false, 1)); assert.equal(old.att, 0); assert.equal(old.attV, 0);
});
