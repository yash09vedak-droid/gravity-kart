// v1.50: no more 3x / 5x / 10x buttons. The long maps are their own designed routes with their own names, and every map is one fixed length.
import test from 'node:test';
import assert from 'node:assert/strict';
import { trackFor, createRace, stepRace, TUNE_DEFAULT as T } from '../shared/core.js';
import { TRACKS, lengthsOf, minSeparation } from '../shared/tracks.js';
import { trackSummary, byLength, statLine, countTurns } from '../shared/trackstats.js';
import { RaceRun } from '../server/race.js';
import { Room } from '../server/room.js';

const NAMED = { 7: ['Switchback Ridge', 4000], 8: ['Grand Descent', 7000], 9: ['Sheer Drop', 5000], 10: ['Free Fall', 8000], 11: ['Terminal Velocity', 12000], 12: ['Misty Pass', 1917], 13: ['Endless Slope', 10000], 14: ['Endless Plunge', 10000], 15: ['Cliff Run', 8000], 16: ['Ski Flying', 5539] };

test('every map has one length, and the long ones are their own named routes', () => {
  assert.equal(TRACKS.length, 17);
  for (let id = 0; id < TRACKS.length; id++) assert.deepEqual(lengthsOf(id), [1], `${TRACKS[id].name} has one length`);
  assert.equal(new Set(TRACKS.map((t) => t.name)).size, TRACKS.length, 'every map has its own name');
  assert.equal(trackFor(1, { length: 5 }), trackFor(1), 'an old saved length changes nothing');
  const es = trackFor(13); assert.equal(es.jumps.length, 0, 'Endless Slope has no jumps'); assert.ok(es.grade.slice(0, es.fin).every((g) => Math.abs(g - 0.09) < 1e-6), 'one constant slope all the way');
  const ep = trackFor(14); assert.ok(Math.abs(ep.py[0] - ep.py[ep.fin] - 2000) < 3, 'Endless Plunge drops 2,000 m'); assert.equal(ep.jumps.length, 0);
  const cr = trackFor(15); assert.ok(Math.abs(cr.py[0] - cr.py[cr.fin] - 4000) < 5, 'Cliff Run drops 4,000 m');
  for (const [id, [name, metres]] of Object.entries(NAMED)) {
    assert.equal(TRACKS[id].name, name); const tr = trackFor(+id);
    assert.ok(Math.abs(tr.fin - metres) <= 2, `${name} is ${tr.fin | 0} m, wanted ${metres}`);
  }
  assert.ok(trackFor(0).fin > 1100 && trackFor(0).fin < 1300, 'Hillside keeps its 1,184 m');
});

test('the long routes keep clear of themselves, never go flat and have jumps', () => {
  for (const id of [7, 8, 9, 10, 11]) {
    const tr = trackFor(id); assert.ok(minSeparation(TRACKS[id].ctrl) >= 26, `${TRACKS[id].name} comes too close to itself`);
    assert.ok(tr.jumps.length >= 6, `${TRACKS[id].name} has ${tr.jumps.length} jumps`);
    let flat = 0; for (let i = 60; i < tr.fin; i++) if (tr.grade[i] < 0.02 && !tr.jumps.some((j) => Math.abs(i - j) < 12)) flat++;
    assert.ok(flat < tr.fin * 0.1, `${TRACKS[id].name} has long flat stretches (${flat} m)`);
  }
  const mp = trackFor(12); assert.equal(mp.jumps.length, 0, 'Misty Pass is smooth'); assert.ok(mp.bridge && mp.scenery.length > 8, 'Misty Pass carries its bridge and props');
  for (const [kind] of mp.scenery) assert.ok(['tree', 'post', 'sign', 'diamond', 'planter'].includes(kind), kind);
  for (const [s0, s1] of mp.bridge) assert.ok(s0 > 0 && s1 < mp.fin, 'the bridge is on the race road');
});

test('map facts for the buttons: length, turns, drop', () => {
  assert.deepEqual(byLength().map((id) => trackSummary(id).metres), byLength().map((id) => trackSummary(id).metres).sort((a, b) => a - b), 'listed shortest first');
  assert.equal(trackSummary(3).turns, 0, 'Straight Drop has no turns'); assert.equal(trackSummary(9).turns, 0);
  assert.ok(trackSummary(2).turns >= 10, 'Razor is all turns'); assert.ok(trackSummary(8).turns > trackSummary(7).turns, 'Grand Descent has more turns than Switchback Ridge');
  for (let id = 0; id < TRACKS.length; id++) { const s = trackSummary(id); assert.ok(s.drop > 50 && s.metres > 1000, `${TRACKS[id].name}`); assert.match(statLine(id), /^[\d,]+ m · \d+ turns? · ↓\d+ m$/); }
  assert.equal(statLine(0), '1,184 m · 4 turns · ↓100 m');
  const kap = new Float32Array(300); for (let i = 50; i < 90; i++) kap[i] = 0.03; for (let i = 100; i < 108; i++) kap[i] = -0.03; for (let i = 150; i < 200; i++) kap[i] = 0.002;
  assert.equal(countTurns(kap, 300), 1, 'one 69-degree bend counts; an 14-degree flick and a gentle drift do not');
});

test('the host cannot pick a length any more: the old setting is ignored', () => {
  const host = { id: 1, name: 'H', color: 0, device: 'pc', send() {} }, room = new Room('ABCD'); room.add(host);
  room.setSettings(host, { track: 12, length: 10 }); assert.equal(room.settings.track, 12); assert.equal(room.settings.length, 1);
  room.setSettings(host, { track: 17 }); assert.equal(room.settings.track, 12, 'there are 17 maps (0 to 16)');
  const run = new RaceRun({ players: [host], bots: 1, tune: T, now: () => 0, seed: 1, track: 11, length: 10 }); run.begin(); assert.ok(run.track.fin > 11900 && run.track.fin < 12100); run.stop();
  const lp = new RaceRun({ players: [host], bots: 1, tune: T, now: () => 0, seed: 1, track: 5, lanes: true, narrow: true });
  lp.begin(); assert.equal(lp.lanes, 0, 'launch maps ignore lanes and narrow'); assert.equal(lp.track.halfW, 4.2); lp.stop();
});

test('bots finish every new map', () => {
  for (const id of [7, 8, 9, 10, 11, 12, 13, 14, 15]) {
    const tr = trackFor(id), race = createRace(tr, { ...T, bots: 3 }, 3, { humans: 0, seed: 7 });
    let n = 0; while (!race.karts.every((k) => k.finished) && n < 120 * Math.max(400, tr.fin / 8)) { stepRace(race, tr, T, 1 / 120, new Map()); n++; }
    assert.ok(race.karts.every((k) => k.finished), `${TRACKS[id].name}: not everyone finished`);
  }
});
