// v1.55 Dunk Dash lap: Bridge then Wrecking Run as one timed run per runner.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createLap, stepLap, LAP, lapLimit } from '../shared/lap.js';

const H = 1 / 120;
const run = (L, inputs = () => new Map(), max = 120 * 60 * 12) => { const ev = []; for (let n = 0; L.phase !== 'done' && n < max; n++) ev.push(...stepLap(L, H, inputs())); return ev; };

test('each runner does the bridge, then the corner, then Wrecking Run; everyone runs once', () => {
  const L = createLap({ players: Array.from({ length: 4 }, () => ({ isBot: true })), seed: 3 });
  assert.equal(L.kind, undefined); assert.equal(L.cfg.L, 60); // starts on the bridge
  const ev = run(L);
  assert.equal(L.phase, 'done');
  const ends = ev.filter((e) => e.type === 'roundEnd'); assert.equal(ends.length, 4);
  assert.deepEqual([...new Set(ends.map((e) => e.runner))].sort(), [0, 1, 2, 3]);
  const stages = ev.filter((e) => e.type === 'stage'); assert.ok(stages.length >= 3 && stages.every((s) => s.stage === 1 && s.name === 'Wrecking Run'));
  for (const e of ends.filter((x) => x.finished)) { assert.equal(e.splits.length, 2); assert.ok(Math.abs(e.total - e.splits[0] - e.splits[1]) < 1e-6); assert.equal(e.pts, LAP.PTS_FINISH + Math.max(0, Math.floor((lapLimit() - e.total) / 2))); }
  assert.ok(L.champion !== null);
});

test('the same runner carries on after the corner, and the course switch is quick', () => {
  const L = createLap({ players: [{ isBot: true }, { isBot: true }, { isBot: true }], seed: 9 });
  const rid = L.runner.id; let stage = null;
  for (let n = 0; n < 120 * 60 && !stage; n++) stage = stepLap(L, H).find((e) => e.type === 'stage');
  assert.ok(stage, 'reached the corner'); assert.equal(L.kind, 'wreck'); assert.equal(L.runner.id, rid);
  assert.ok(L.t < 0 && L.t >= -LAP.GO_IN - 1e-9, 'short countdown, no long intro');
  assert.equal(L.attackers.length, 2); assert.ok(L.attackers.every((a) => a.id !== rid));
});

test('a runner who never moves does not reach course 2 and scores 0; attackers keep their points', () => {
  const L = createLap({ players: [{ isBot: false }, { isBot: true }, { isBot: true }], seed: 5 });
  const ev = run(L, () => new Map([[0, { fwd: 0 }]]));
  const mine = ev.find((e) => e.type === 'roundEnd' && e.runner === 0);
  assert.equal(mine.finished, false); assert.equal(mine.splits.length, 1); assert.equal(mine.pts, 0);
  assert.ok(L.players.reduce((a, p) => a + p.score, 0) > 0);
});

test('same seed, same lap', () => {
  const go = () => { const L = createLap({ players: Array.from({ length: 3 }, () => ({ isBot: true })), seed: 21 }); const ev = run(L); return ev.map((e) => e.type).join(',') + L.players.map((p) => p.score).join(','); };
  assert.equal(go(), go());
});
