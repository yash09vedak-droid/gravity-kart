// v1.19: every track (except Hillside 3x) can be raced 5x or 10x as long.
import test from 'node:test';
import assert from 'node:assert/strict';
import { trackFor } from '../shared/core.js';
import { TRACKS, longer, minSeparation } from '../shared/tracks.js';
import { RaceRun } from '../server/race.js';
import { Room } from '../server/room.js';
import { TUNE_DEFAULT as T } from '../shared/core.js';

test('5x and 10x tracks are about that much longer, never come near themselves, and keep jumps coming', () => {
  for (let id = 0; id < TRACKS.length; id++) {
    const one = trackFor(id);
    for (const L of [5, 10]) {
      const tr = trackFor(id, { length: L });
      if (TRACKS[id].noLength) { assert.equal(tr, one, `${TRACKS[id].name} has no long version`); continue; }
      const ratio = tr.fin / one.fin;
      assert.ok(ratio > L * 0.85 && ratio < L * 1.35, `${TRACKS[id].name} ${L}x: ${ratio.toFixed(2)}x as long`);
      assert.ok(minSeparation(longer(TRACKS[id].ctrl, L)) >= 26, `${TRACKS[id].name} ${L}x comes too close to itself`);
      assert.ok(tr.jumps.length >= 1 && tr.jumps.length <= 3, `${TRACKS[id].name} ${L}x: ${tr.jumps.length} jumps (three per race at any length)`);
      for (let i = 0; i < tr.n; i++) assert.ok(tr.grade[i] > 0 || tr.jumps.some((j) => i >= j - 8 && i < j), 'always downhill apart from jump ramps');
    }
  }
});

test('the host picks the length; the server gives long races more time', () => {
  const host = { id: 1, name: 'H', color: 0, device: 'pc', send() {} };
  const room = new Room('ABCD'); room.add(host);
  room.setSettings(host, { length: 10 }); assert.equal(room.settings.length, 10);
  room.setSettings(host, { length: 7 }); assert.equal(room.settings.length, 10, 'only 1, 5 or 10');
  let start; host.send = (m) => { const e = JSON.parse(m); if (e.t === 'start') start = e; };
  const run = new RaceRun({ players: [host], bots: 1, tune: T, now: () => 0, seed: 1, track: 1, length: 10 });
  run.begin(); assert.equal(start.length, 10); assert.ok(run.track.len > 25000); run.stop();
});
