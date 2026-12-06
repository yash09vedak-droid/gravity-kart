// Power-ups mode and the bouncing balloons (v1.27).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRace, stepRace, trackFor, makeKart, finishS, TUNE_DEFAULT as T } from '../shared/core.js';
import { startBalloons, stepBalloons, foldD, BALLOON_R } from '../shared/balloons.js';
import { POWERS, makePads, startPowers, stepPowers, packPowers, SHIELD_TIME } from '../shared/powers.js';
import { RaceRun } from '../server/race.js';

const H = 1 / 120, P = (id) => POWERS.findIndex((p) => p.id === id);

test('foldD bounces a free path between the walls', () => {
  assert.equal(foldD(1, 4), 1); assert.equal(foldD(5, 4), 3); assert.equal(foldD(-6, 4), -2); assert.ok(Math.abs(foldD(13, 4) - -3) < 1e-9);
});
test('Straight Drop: a balloon thrown at the wall bounces, stays on the road and flies on to the finish line', () => {
  const tr = trackFor(3), race = createRace(tr, T, 0, { humans: 1, seed: 1 }); startBalloons(race);
  race.balloons.push({ id: 1, owner: 0, s: 50, d: 0, vs: 40, vd: 9, age: 0 });
  const w = tr.halfW - BALLOON_R; let bounces = 0, lastVd = 9, maxD = 0, t = 0;
  while (race.balloons.length && t < 120) { stepBalloons(race, tr, H, new Map()); t += H; const b = race.balloons[0]; if (!b) break; if (Math.sign(b.vd) !== Math.sign(lastVd)) bounces++; lastVd = b.vd; maxD = Math.max(maxD, Math.abs(b.d)); if (b.s > finishS(tr) - 1) break; }
  assert.ok(bounces >= 3, `bounces ${bounces}`); assert.ok(maxD <= w + 1e-9, `max |d| ${maxD}`);
  const b = race.balloons[0]; assert.ok(b && b.s > finishS(tr) - 2, 'still flying near the finish');
  for (let i = 0; i < 60; i++) stepBalloons(race, tr, H, new Map()); assert.equal(race.balloons.length, 0, 'gone past the finish');
});
test('a bouncing balloon hits a kart that gets in its way', () => {
  const tr = trackFor(3), race = createRace(tr, T, 0, { humans: 2, seed: 1 }), [a, q] = race.karts; startBalloons(race);
  Object.assign(q, { s: 200, d: 2, v: 0 }); race.balloons.push({ id: 1, owner: a.id, s: 100, d: 0, vs: 40, vd: 8, age: 0 });
  let hit = false; for (let i = 0; i < 600 && !hit; i++) hit = stepBalloons(race, tr, H, new Map()).some((e) => e.type === 'hit' && e.id === q.id);
  assert.ok(hit);
});
test('pads: rows across the road, the same on every machine, inside the road', () => {
  const tr = trackFor(0), a = makePads(tr), b = makePads(trackFor(0));
  assert.deepEqual(a, b); assert.equal(a.length, 15, 'five rows of three');
  const rows = [...new Set(a.map((p) => p.s))]; assert.equal(rows.length, 5); assert.ok(rows[4] - rows[0] > finishS(tr) * 0.75, 'spread over the whole track');
  assert.equal(new Set(makePads(trackFor(0, { length: 10 })).map((p) => p.s)).size, 5, 'five rows on a 10x track too');
  for (const s of new Set(a.map((p) => p.s))) assert.equal(new Set(a.filter((p) => p.s === s).map((p) => p.kind)).size, 3, 'three different powers in a row');
  assert.ok(POWERS.every((p) => /^#[0-9a-f]{6}$/.test(p.color)) && new Set(POWERS.map((p) => p.color)).size === POWERS.length, 'each power its own colour'); assert.ok(a.every((p) => Math.abs(p.d) < tr.halfW && p.kind >= 0 && p.kind < POWERS.length));
});
function setup(n = 2) { const tr = trackFor(3), race = createRace(tr, T, 0, { humans: n, seed: 2 }); race.time = 5; race.started = true; startPowers(race, tr); return { tr, race, K: race.karts }; }
const press = (id, aim = 0) => new Map([[id, { throw: 1, aim }]]);
test('drive over a pad to hold its power; one at a time; the pad comes back later', () => {
  const { tr, race, K } = setup(); const pd = race.pads[0], k = K[0]; Object.assign(k, { s: pd.s, d: pd.d });
  const ev = stepPowers(race, tr, H, new Map()); assert.equal(k.power, pd.kind); assert.ok(ev.some((e) => e.type === 'pick'));
  const other = race.pads[1]; Object.assign(k, { s: other.s, d: other.d }); stepPowers(race, tr, H, new Map()); assert.equal(k.power, pd.kind, 'still the first one');
  assert.ok(packPowers(race).pt.includes(pd.id)); for (let i = 0; i < 6 * 120; i++) stepPowers(race, tr, H, new Map()); assert.ok(!packPowers(race).pt.includes(pd.id));
});
test('seeker homes in on the racer ahead even off to the side', () => {
  const { tr, race, K } = setup(); const [k, q] = K; Object.assign(k, { s: 100, d: -2.5, v: 15, power: P('seeker') }); Object.assign(q, { s: 135, d: 2.8, v: 15 });
  let hit = false; stepPowers(race, tr, H, press(k.id)); for (let i = 0; i < 4 * 120 && !hit; i++) { q.s += q.v * H; hit = stepPowers(race, tr, H, new Map()).some((e) => e.type === 'hit' && e.id === q.id); }
  assert.ok(hit);
});
test('shield blocks one hit; shockwave knocks back close karts; tailwind boosts', () => {
  const { tr, race, K } = setup(3); const [k, q, r] = K;
  Object.assign(k, { s: 100, d: 0, power: P('shock') }); Object.assign(q, { s: 103, d: 1.5, v: 15, psi: 0, shieldT: SHIELD_TIME }); Object.assign(r, { s: 97, d: -1.5, v: 15, psi: 0 });
  const ev = stepPowers(race, tr, H, press(k.id));
  assert.ok(ev.some((e) => e.type === 'block' && e.id === q.id)); assert.equal(q.shieldT, 0); assert.ok(r.daze > 0 && r.psi < 0, 'pushed away');
  k.power = P('tailwind'); race.held.clear(); stepPowers(race, tr, H, press(k.id)); assert.ok(k.boostT > 0);
});
test('zap drops domes ahead of the leader that slow whoever drives in', () => {
  const { tr, race, K } = setup(); const [k, L] = K; Object.assign(k, { s: 100, d: 0, power: P('zap') }); Object.assign(L, { s: 300, d: 0, v: 20 });
  stepPowers(race, tr, H, press(k.id)); assert.equal(race.zaps.length, 3); assert.ok(race.zaps.every((z) => z.s > 300));
  const z = race.zaps[0]; for (let i = 0; i < 120; i++) stepPowers(race, tr, H, new Map());
  Object.assign(L, { s: z.s, d: z.d }); const v0 = L.v; const ev = stepPowers(race, tr, H, new Map());
  assert.ok(ev.some((e) => e.type === 'zapped' && e.id === L.id)); assert.ok(L.v < v0);
});
test('a full online race in powers mode: bots pick up and use powers, everyone finishes', () => {
  const sent = []; const c = { id: 1, name: 'A', color: 0, send: (s) => sent.push(JSON.parse(s)) };
  let now = 0; const run = new RaceRun({ players: [c], bots: 5, tune: T, now: () => now, seed: 3, mode: 'powers', track: 0 });
  assert.equal(run.mode, 'powers');
  for (let i = 0; i < 160 * 120 && !run.done; i++) run.step();
  const ev = sent.filter((m) => m.t === 'ev'), snaps = sent.filter((m) => m.t === 'snap');
  assert.ok(ev.filter((e) => e.type === 'pick').length > 5, 'pickups'); assert.ok(ev.filter((e) => e.type === 'use').length > 3, 'uses');
  assert.ok(snaps.some((s) => Array.isArray(s.pw) && Array.isArray(s.pt) && Array.isArray(s.z)));
});
