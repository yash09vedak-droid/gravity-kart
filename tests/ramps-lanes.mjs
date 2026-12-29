// v1.16: finish ramps and lanes mode (no contact, staggered start). v1.67.6: one curved plough ramp across the road replaces the four kickers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { trackFor, buildTrack, createRace, stepRace, makeKart, stepKart, finishS, laneStarts, FINISH_PAD, LANE_W, LAND_W, TUNE_DEFAULT as T } from '../shared/core.js';
import { TRACKS } from '../shared/tracks.js';
import { RaceRun } from '../server/race.js';
import { Room } from '../server/room.js';

const H = 1 / 120;
// one kart crossing the line at d, straight, at 25 m/s; returns where it comes to rest and how high it flew
function finishAt(d, id = 0, psi = 0) {
  const tr = trackFor(id), k = makeKart(0, tr.fin + 1, d, false, 1), O = {}; k.v = 25; k.psi = psi; k.finished = true;
  let maxH = 0; for (let n = 0; n < 120 * 12; n++) { k.brake = k.s > tr.fin ? 1 : 0; stepKart(k, tr, T, H, O); maxH = Math.max(maxH, k.h); if (k.v < 0.05 && k.h === 0) break; }
  return { d: k.d, s: k.s - tr.fin, maxH, psi: k.psi };
}

test('race tracks keep the finish where it was and add a long run-off; plain tracks are unchanged', () => {
  for (let id = 0; id < TRACKS.length; id++) {
    const plain = buildTrack(id), race = trackFor(id); // v1.49.5: lengths are exact now; the extra run-off point nudges the end by a metre or two
    assert.ok(Math.abs(race.fin - finishS(plain)) <= 3, `${TRACKS[id].name}: finish moved from ${finishS(plain)} to ${race.fin}`);
    assert.ok(race.len - race.fin > 120, 'run-off');
    if (TRACKS[id].snow) { assert.equal(race.ramps.length, 0, 'snow tracks have no finish ramp'); continue; }
    assert.equal(race.ramps.length, 1); assert.equal(race.ramps[0].w, race.halfW, 'the ramp spans the road'); assert.equal(plain.ramps.length, 0);
  }
  assert.equal(finishS(buildTrack(0)), buildTrack(0).len - FINISH_PAD);
});

test('the middle of the ramp throws you highest and straight; its side faces throw you lower and outwards', () => {
  const tr = trackFor(0), w = tr.ramps[0].w, mid = finishAt(0), L = finishAt(-0.85 * w), R = finishAt(0.85 * w);
  assert.ok(mid.maxH > 2.5 && mid.maxH < 5, `middle flew ${mid.maxH.toFixed(2)} m`);
  assert.ok(L.maxH < mid.maxH - 1 && R.maxH < mid.maxH - 1, `sides lower: ${L.maxH.toFixed(2)}, ${R.maxH.toFixed(2)}`);
  assert.ok(R.d > mid.d + 6 && L.d < mid.d - 6, `sides throw outwards: ${L.d.toFixed(1)}, ${mid.d.toFixed(1)}, ${R.d.toFixed(1)}`);
  assert.ok(Math.abs(mid.d) < 6, `middle flies about straight: ${mid.d.toFixed(1)}`);
  for (const r of [mid, L, R]) assert.ok(Math.abs(r.d) <= LAND_W && r.s < tr.len - tr.fin, 'lands in the landing area');
});

test('come in at an angle and you fly off at that angle: no kart misses the ramp', () => {
  const right = finishAt(0, 0, 0.2), left = finishAt(0, 0, -0.2), mid = finishAt(0);
  assert.ok(right.d > mid.d + 8 && left.d < mid.d - 8, `angled: ${left.d.toFixed(1)}, ${mid.d.toFixed(1)}, ${right.d.toFixed(1)}`);
  assert.ok(right.maxH > 1.5 && left.maxH > 1.5, 'both still fly');
});

test('in a full race the finishers spread out over the landing area and nobody hits the end of the run-off', () => {
  const tr = trackFor(0), race = createRace(tr, T, 7, { humans: 0, seed: 4, shuffle: true });
  let t = 0; while (t < 200 && !(race.karts.every((k) => k.finished) && race.karts.every((k) => k.v < 0.2))) { stepRace(race, tr, T, H, new Map()); t += H; }
  assert.ok(race.karts.every((k) => k.finished));
  const ds = race.karts.map((k) => k.d); assert.ok(Math.max(...ds) - Math.min(...ds) > 8, `spread ${ds.map((d) => d.toFixed(0))}`);
  assert.ok(race.karts.every((k) => k.s < tr.len - 2), 'stopped before the end');
});

test('lanes: the road fits a 2.4 m lane per racer; the staggered starts make every lane equally long', () => {
  for (const id of [0, 2, 4]) {
    const tr = trackFor(id, { lanes: 6 }); assert.equal(tr.halfW, 3 * LANE_W); assert.equal(tr.lanes, 6);
    const L = laneStarts(tr, 6), len = L.map((l) => { let a = 0; for (let i = Math.round(l.s); i < Math.round(tr.fin); i++) a += 1 - tr.kap[i] * l.c; return a; });
    assert.ok(Math.max(...len) - Math.min(...len) < 2, `${TRACKS[id].name}: lane lengths ${len.map((x) => x.toFixed(0))}`);
  }
});

test('lanes: no bumps, no slipstream, nobody leaves their lane, everyone finishes', () => {
  const tr = trackFor(0, { lanes: 8 }), race = createRace(tr, T, 8, { humans: 0, seed: 3, shuffle: true, lanes: true });
  assert.equal(new Set(race.karts.map((k) => k.laneC)).size, 8);
  let t = 0, slip = 0, bump = 0, out = 0;
  while (t < 200 && !race.karts.every((k) => k.finished)) {
    stepRace(race, tr, T, H, new Map()); t += H;
    for (const k of race.karts) { slip += k.slip; bump += k.bump; if (k.s < tr.fin && Math.abs(k.d - k.laneC) > LANE_W / 2 - 0.55 + 1e-6) out++; }
  }
  assert.ok(race.karts.every((k) => k.finished)); assert.equal(slip, 0); assert.equal(bump, 0); assert.equal(out, 0);
});

test('lanes: identical racers finish close together whatever their lane', () => {
  const tr = trackFor(0, { lanes: 6 }), race = createRace(tr, T, 6, { humans: 0, seed: 3, lanes: true });
  for (const k of race.karts) { k.skill = 0.95; k.noMistake = true; }
  let t = 0; while (t < 200 && !race.karts.every((k) => k.finished)) { stepRace(race, tr, T, H, new Map()); t += H; }
  const ft = race.karts.map((k) => k.finishTime); assert.ok(Math.max(...ft) - Math.min(...ft) < 3, `times ${ft.map((x) => x.toFixed(1))}`);
});

test('lanes online: the host turns it on, balloons and oil are off, every client gets its lane', () => {
  const host = { id: 1, name: 'H', color: 0, device: 'pc', send() {} };
  const room = new Room('ABCD'); room.add(host); room.setSettings(host, { lanes: true, mode: 'balloon' });
  assert.equal(room.settings.lanes, true);
  let start; host.send = (m) => { const e = JSON.parse(m); if (e.t === 'start') start = e; };
  const run = new RaceRun({ players: [host], bots: 3, tune: T, now: () => 0, seed: 2, lanes: true, mode: 'balloon' });
  run.begin();
  assert.equal(run.mode, 'basic'); assert.equal(start.lanes, 4); assert.equal(run.track.halfW, 2 * LANE_W);
  for (const r of start.karts) assert.equal(r.lane, run.race.karts[r.id].laneC);
  run.stop();
});

test('ghost mode: karts drive through each other (no bumps) but still slipstream; off by default', () => {
  const tr = trackFor(0);
  const crash = (ghost) => {
    const race = createRace(tr, T, 0, { humans: 2, seed: 1, ghost }); race.started = true; race.time = 1;
    Object.assign(race.karts[0], { s: 96, d: 0, v: 20, psi: 0 }); Object.assign(race.karts[1], { s: 100, d: 0.3, v: 12, psi: 0 });
    let bump = 0, slip = 0; const idle = { steer: 0, brake: 0, tuck: 0, assist: true };
    for (let n = 0; n < 150; n++) { stepRace(race, tr, T, H, new Map([[0, idle], [1, idle]])); bump += race.karts[0].bump + race.karts[1].bump; slip += race.karts[0].slip; }
    return { bump, slip, passed: race.karts[0].s > race.karts[1].s };
  };
  const solid = crash(false), ghost = crash(true);
  assert.ok(solid.bump > 0, 'normally they bump');
  assert.equal(ghost.bump, 0); assert.ok(ghost.passed, 'the faster kart drives straight through');
  assert.ok(ghost.slip > 0, 'slipstream still works');
});

test('ghost mode online: host setting reaches the race and the clients', () => {
  const host = { id: 1, name: 'H', color: 0, device: 'pc', send() {} };
  const room = new Room('ABCD'); room.add(host); room.setSettings(host, { ghost: true }); assert.equal(room.settings.ghost, true);
  let start; host.send = (m) => { const e = JSON.parse(m); if (e.t === 'start') start = e; };
  const run = new RaceRun({ players: [host], bots: 3, tune: T, now: () => 0, seed: 2, ghost: true });
  run.begin(); assert.equal(start.ghost, true); assert.equal(run.race.ghost, true); run.stop();
});

// v1.82.0: Hillside's jump has a low ramp, because karts get there too slowly for the plain crest
test('Hillside jump: every bot level flies there, lands without losing speed, and the road itself is unchanged', () => {
  const tr = trackFor(0), j = tr.jumps[0], r = tr.kickers[0];
  assert.equal(tr.kickers.length, 1); assert.equal(r.s1, j); assert.equal(r.w, tr.halfW); assert.equal(tr.ramps.length, 1, 'the finish ramp is still the only one in ramps');
  for (let id = 1; id < TRACKS.length; id++) assert.equal(trackFor(id).kickers.length, 0, 'only Hillside');
  for (const skill of [0.4, 0.92]) {
    const tune = { ...T, skill }, race = createRace(tr, tune, 5, { humans: 0, seed: 4 }), air = new Map();
    for (let n = 0; n < 120 * 100 && race.karts.some((k) => k.s < j + 60); n++) { stepRace(race, tr, tune, 1 / 120, new Map()); for (const k of race.karts) if (k.s > r.s0 && k.s < j + 60) air.set(k.id, Math.max(air.get(k.id) || 0, k.h)); }
    for (const k of race.karts) { assert.ok(air.get(k.id) > 0.4 && air.get(k.id) < 2.5, `kart ${k.id} flew ${air.get(k.id).toFixed(2)} m`); assert.ok(k.landLoss <= 0.05); }
  }
});
test('Hillside: a careless landing costs a quarter of the speed at most', () => {
  const tr = trackFor(0), j = tr.jumps[0], k = createRace(tr, T, 0, { humans: 1, seed: 1 }).karts[0], O = {};
  Object.assign(k, { s: j - 12, d: 0, v: 20, psi: 0 }); let lost = 0;
  for (let n = 0; n < 480; n++) { stepKart(k, tr, T, 1 / 120, O); lost = Math.max(lost, k.landLoss); }
  assert.ok(k.landN >= 1); assert.ok(lost > 0.05 && lost <= 0.25, `lost ${lost}`);
});
