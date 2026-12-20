// v1.15: random grid, drag-race start on Straight Drop, jumps on every track, narrow roads.
import test from 'node:test';
import assert from 'node:assert/strict';
import { trackFor, buildTrack, createRace, stepRace, makeKart, stepKart, HALF_W, NARROW_W, AIR_H, TUNE_DEFAULT as T } from '../shared/core.js';
import { TRACKS } from '../shared/tracks.js';
import { RaceRun } from '../server/race.js';
import { Room } from '../server/room.js';

const H = 1 / 120;
const slots = (race) => race.karts.map((k) => `${k.s}/${k.d.toFixed(2)}`);

test('random grid: the human is not always at the back, same seed gives the same grid, bot skills unchanged', () => {
  const tr = trackFor(0), backs = new Set();
  for (let seed = 1; seed <= 20; seed++) {
    const r = createRace(tr, T, 7, { humans: 1, seed, shuffle: true }), me = r.karts[7];
    backs.add(me.s === Math.max(...r.karts.map((k) => k.s)) ? 'front' : me.s === Math.min(...r.karts.map((k) => k.s)) ? 'back' : 'middle');
    assert.equal(new Set(slots(r)).size, 8, 'every kart has its own slot');
    assert.deepEqual(slots(createRace(tr, T, 7, { humans: 1, seed, shuffle: true })), slots(r), 'same seed, same grid');
    assert.deepEqual(r.karts.map((k) => k.skill), createRace(tr, T, 7, { humans: 1, seed }).karts.map((k) => k.skill));
  }
  assert.equal(backs.size, 3, `the player starts at the front, middle and back across races (${[...backs]})`);
});

test('without shuffle the grid is the old one (parity with v1.2 is kept)', () => {
  const r = createRace(buildTrack(), T, 3, { humans: 1, seed: 4 });
  assert.deepEqual(r.karts.map((k) => [k.s, k.d]), [[32, -1.7], [32, 1.7], [27.5, -1.7], [27.5, 1.7]]);
});

test('the server shuffles the grid and tells the clients each slot', () => {
  const seen = new Set();
  for (let seed = 1; seed <= 12; seed++) {
    const run = new RaceRun({ players: [{ id: 1, name: 'P', color: 0, send() {} }], bots: 7, tune: T, now: () => 0, seed });
    const me = run.roster.find((r) => !r.bot);
    assert.equal(me.s, run.race.karts[me.id].s); assert.equal(me.d, run.race.karts[me.id].d);
    seen.add(me.s);
  }
  assert.ok(seen.size >= 3, `player started from ${seen.size} different rows`);
});

test('Straight Drop starts four abreast, like a drag race; a narrow road fits two', () => {
  const r = createRace(trackFor(3), T, 7, { humans: 1, seed: 2, shuffle: true });
  const rows = new Map(); for (const k of r.karts) rows.set(k.s, (rows.get(k.s) || 0) + 1);
  assert.deepEqual([...rows.values()], [4, 4]);
  assert.deepEqual([...new Set(r.karts.map((k) => k.d))].sort((a, b) => a - b), [-3, -1, 1, 3]);
  const n = createRace(trackFor(3, true), T, 7, { humans: 1, seed: 2, shuffle: true });
  for (const k of n.karts) assert.ok(Math.abs(k.d) <= NARROW_W - 0.9 + 1e-9, `narrow grid d ${k.d}`);
});

test('every track with jumps has 1-3 on straights; a kart at race speed flies over each and lands', () => {
  for (let id = 0; id < TRACKS.length; id++) {
    if (TRACKS[id].launch || TRACKS[id].jumps === 0) continue; // launch maps have a curved ramp at every corner instead; Razor is too slow for jumps
    const tr = trackFor(id);
    assert.ok(tr.jumps.length >= 1 && tr.jumps.length <= Math.max(3, Math.ceil(tr.len / 400)), `${TRACKS[id].name}: ${tr.jumps.length} jumps`);
    for (const j of tr.jumps) {
      for (let i = j - 12; i <= j + 40; i++) assert.ok(Math.abs(tr.kap[i]) <= 0.012, `${TRACKS[id].name}: jump at ${j} is on a bend`);
      const k = makeKart(0, j - 30, 0, false, 1), O = {}; k.v = 22; k.tuck = 1; k.assist = true; let maxH = 0; // assist keeps it on the road through a gentle bend
      for (let n = 0; n < 4 * 120 && k.s < j + 60; n++) { stepKart(k, tr, T, H, O); maxH = Math.max(maxH, k.h); }
      assert.ok(maxH > 0.2 && maxH < 3, `${TRACKS[id].name}: ${maxH.toFixed(2)} m over the jump at ${j}`);
      assert.equal(k.h, 0, 'landed');
    }
  }
});

test('a slow kart only hops; the plain profile (buildTrack) has no jumps', () => {
  const tr = trackFor(0), j = tr.jumps[0], k = makeKart(0, j - 20, 0, false, 1), O = {}; k.v = 6; let maxH = 0;
  for (let n = 0; n < 4 * 120 && k.s < j + 30; n++) { stepKart(k, tr, T, H, O); maxH = Math.max(maxH, k.h); }
  assert.ok(maxH < 0.25, `${maxH.toFixed(2)} m at 22 km/h`);
  assert.deepEqual(buildTrack(0).jumps, []);
});

test('narrow road: walls are closer, bots still finish every track', () => {
  for (let id = 0; id < TRACKS.length; id++) {
    if (TRACKS[id].launch || TRACKS[id].snow) { assert.equal(trackFor(id, true).halfW, TRACKS[id].halfW || HALF_W, 'launch and snow maps keep their own road'); continue; }
    const tr = trackFor(id, true); assert.equal(tr.halfW, NARROW_W); assert.notEqual(tr, trackFor(id));
    const race = createRace(tr, T, 7, { humans: 1, seed: 7, shuffle: true }), inputs = new Map();
    let t = 0, maxD = 0;
    while (t < Math.max(260, tr.len / 9) && !race.karts.filter((k) => k.isBot).every((k) => k.finished)) { inputs.set(7, { steer: 0, brake: 0, tuck: 1, assist: true }); stepRace(race, tr, T, H, inputs); t += H; for (const k of race.karts) if (k.s < tr.fin && !k.over && !(k.fallen > 0)) maxD = Math.max(maxD, Math.abs(k.d)); } // past the line they may fly off the ramps; a kart flying over the wall is not on the road any more
    assert.ok(race.karts.filter((k) => k.isBot).every((k) => k.finished), `${TRACKS[id].name}: bots finished`);
    assert.ok(maxD <= NARROW_W - 0.55 + 0.01, // a bump can nudge a kart a hair past the wall line (under 1 mm seen): fine
      `${TRACKS[id].name}: kart at ${maxD.toFixed(2)} m from the centre`);
  }
  assert.equal(trackFor(0).halfW, HALF_W);
});

test('the host can pick a narrow road; it reaches the race', () => {
  const host = { id: 1, name: 'H', color: 0, device: 'pc', send() {} };
  const room = new Room('ABCD'); room.add(host);
  room.setSettings(host, { narrow: true, track: 2 });
  assert.equal(room.settings.narrow, true);
  room.setSettings(host, { narrow: 'yes' }); assert.equal(room.settings.narrow, true, 'junk ignored');
  const run = new RaceRun({ players: [host], bots: 1, tune: T, now: () => 0, seed: 1, track: 2, narrow: room.settings.narrow });
  assert.equal(run.track.halfW, NARROW_W);
});
