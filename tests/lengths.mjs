// v1.44.0: longer versions are their own designed routes (no stitched copies); two launch maps; the host picks a length the track has.
import test from 'node:test';
import assert from 'node:assert/strict';
import { trackFor, createRace, stepRace, TUNE_DEFAULT as T } from '../shared/core.js';
import { TRACKS, lengthsOf, defFor, minSeparation } from '../shared/tracks.js';
import { RaceRun } from '../server/race.js';
import { Room } from '../server/room.js';

test('which tracks have which lengths', () => {
  assert.deepEqual(lengthsOf(0), [1, 3, 5]); assert.deepEqual(lengthsOf(3), [1, 5, 10]);
  for (const id of [1, 2, 4, 5, 6]) assert.deepEqual(lengthsOf(id), [1]);
  assert.equal(TRACKS[5].launch, true); assert.equal(TRACKS[6].launch, true);
  assert.equal(trackFor(1, { length: 5 }), trackFor(1), 'a length the track does not have is the normal one');
});

test('designed versions are about the right length, keep clear of themselves and never go flat', () => {
  const want = { '0|3': [3400, 4400], '0|5': [5800, 7500], '3|5': [8700, 9100], '3|10': [17500, 18200] };
  for (const [key, [lo, hi]] of Object.entries(want)) {
    const [id, L] = key.split('|').map(Number), tr = trackFor(id, { length: L });
    assert.ok(tr.fin > lo && tr.fin < hi, `${TRACKS[id].name} ${L}x is ${tr.fin | 0} m`);
    assert.ok(minSeparation(defFor(id, L).ctrl) >= 26, `${TRACKS[id].name} ${L}x comes too close to itself`);
    assert.ok(tr.jumps.length >= 8, `${TRACKS[id].name} ${L}x has ${tr.jumps.length} jumps`);
    let flat = 0; for (let i = 60; i < tr.fin; i++) if (tr.grade[i] < 0.02 && !tr.jumps.some((j) => Math.abs(i - j) < 12)) flat++;
    assert.ok(flat < tr.fin * 0.1, `${TRACKS[id].name} ${L}x has long flat stretches (${flat} m)`);
  }
  for (const id of [5, 6]) { const tr = trackFor(id); assert.ok(minSeparation(TRACKS[id].ctrl) >= 26); assert.equal(tr.jumps.length, 0, 'launch maps have no jumps'); }
});

test('the host picks the length; it falls back when the track does not have it', () => {
  const host = { id: 1, name: 'H', color: 0, device: 'pc', send() {} };
  const room = new Room('ABCD'); room.add(host);
  room.setSettings(host, { track: 3, length: 10 }); assert.equal(room.settings.length, 10);
  room.setSettings(host, { length: 7 }); assert.equal(room.settings.length, 10, 'only 1, 3, 5 or 10');
  room.setSettings(host, { track: 1 }); assert.equal(room.settings.length, 1, 'Long Haul has only its normal length');
  room.setSettings(host, { track: 0, length: 3 }); assert.equal(room.settings.length, 3);
  room.setSettings(host, { track: 5 }); assert.equal(room.settings.length, 1);
  let start; host.send = (m) => { const e = JSON.parse(m); if (e.t === 'start') start = e; };
  const run = new RaceRun({ players: [host], bots: 1, tune: T, now: () => 0, seed: 1, track: 3, length: 10 });
  run.begin(); assert.equal(start.length, 10); assert.ok(run.track.len > 17000); run.stop();
  const lp = new RaceRun({ players: [host], bots: 1, tune: T, now: () => 0, seed: 1, track: 5, lanes: true, narrow: true });
  lp.begin(); assert.equal(lp.lanes, 0, 'launch maps ignore lanes and narrow'); assert.equal(lp.track.halfW, 4.2); lp.stop();
});

test('bots finish every designed version', () => {
  for (const [id, L] of [[0, 3], [3, 5], [5, 1], [6, 1]]) {
    const tr = trackFor(id, { length: L }), race = createRace(tr, { ...T, bots: 3 }, 3, { humans: 0, seed: 7 });
    let n = 0; while (!race.karts.every((k) => k.finished) && n < 120 * 400) { stepRace(race, tr, T, 1 / 120, new Map()); n++; }
    assert.ok(race.karts.every((k) => k.finished), `${TRACKS[id].name} ${L}x: not everyone finished in 400 s`);
  }
});
