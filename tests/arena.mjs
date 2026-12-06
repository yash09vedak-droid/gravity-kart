// Bumper Sumo (v1.28): driving, bumper collisions, pushing out, the shrinking ring and the best-of-3 match.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SUMO, createArena, stepArena, arenaConfig } from '../shared/arena.js';

const H = 1 / 120, play = (A) => { while (A.phase === 'count') stepArena(A, H, new Map()); };
test('start: everyone in a circle inside the ring, facing the middle', () => {
  const A = createArena({ humans: 1, bots: 7, seed: 1 });
  assert.equal(A.cars.length, 8); assert.equal(A.phase, 'count');
  for (const c of A.cars) { assert.ok(Math.hypot(c.x, c.z) < SUMO.R0 - 2); const toMid = Math.atan2(-c.x, -c.z); assert.ok(Math.abs(Math.atan2(Math.sin(toMid - c.h), Math.cos(toMid - c.h))) < 1e-6); }
});
test('driving: throttle builds speed to the top speed; steering turns; dash adds speed then cools down', () => {
  const A = createArena({ humans: 2, bots: 0, seed: 1 }); play(A); const me = A.cars[0], inp = new Map([[0, { throttle: 1 }]]);
  for (let i = 0; i < 120; i++) stepArena(A, H, inp); assert.ok(me.v > 5 && me.v <= SUMO.V_MAX + 1e-9);
  const h0 = me.h; inp.set(0, { throttle: 1, steer: 1 }); for (let i = 0; i < 30; i++) stepArena(A, H, inp); assert.ok(me.h !== h0);
  const v0 = me.v; inp.set(0, { throttle: 1, dash: true }); stepArena(A, H, inp); assert.ok(me.v > v0 + 3 && me.cool > 0);
  const v1 = me.v; stepArena(A, H, inp); assert.ok(me.v <= v1 + 0.2, 'no second dash while cooling');
});
test('bumpers: a head-on hit bounces both back; a dashing car shoves a parked one away', () => {
  const A = createArena({ humans: 2, bots: 0, seed: 1 }); play(A); const [a, b] = A.cars;
  Object.assign(a, { x: -1.5, z: 0, h: Math.PI / 2, v: 0, vx: 0, vz: 0 }); Object.assign(b, { x: 1.5, z: 0, h: -Math.PI / 2, v: 0, vx: 0, vz: 0 });
  const inp = new Map([[a.id, { throttle: 1, dash: true }], [b.id, {}]]); let bumped = false;
  for (let i = 0; i < 60; i++) { bumped = stepArena(A, H, inp).some((e) => e.type === 'bump') || bumped; inp.set(a.id, { throttle: 1 }); }
  assert.ok(bumped); assert.ok(b.x > 3, `parked car shoved to x=${b.x.toFixed(2)}`);
  assert.ok(Math.hypot(b.x - a.x, b.z - a.z) >= SUMO.CAR_R * 2 - 0.05, 'never overlapping');
});
test('pushed past the edge = out, and the shover gets the credit', () => {
  const A = createArena({ humans: 2, bots: 0, seed: 1 }); play(A); const [a, b] = A.cars;
  Object.assign(b, { x: SUMO.R0 - 1.2, z: 0, vx: 0, vz: 0, v: 0, h: 0 }); Object.assign(a, { x: SUMO.R0 - 4.5, z: 0, h: Math.PI / 2, v: 0, vx: 0, vz: 0 });
  const inp = new Map([[a.id, { throttle: 1, dash: true }]]); let out = null;
  for (let i = 0; i < 240 && !out; i++) { out = stepArena(A, H, inp).find((e) => e.type === 'out'); inp.set(a.id, { throttle: 1 }); }
  assert.ok(out && out.id === b.id && out.by === a.id); assert.equal(a.pushes, 1);
});
test('the ring shrinks after a while, down to its minimum', () => {
  const A = createArena({ humans: 2, bots: 0, seed: 1 }); play(A); // two parked cars: the round runs on
  for (let t = 0; t < SUMO.SHRINK_AT - 1; t += H) stepArena(A, H, new Map()); assert.equal(A.R, SUMO.R0);
  for (let t = 0; t < 120 && A.phase === 'play'; t += H) stepArena(A, H, new Map());
  assert.ok(A.R < SUMO.R0);
});
test('bots alone play a full best-of-3: someone wins 2 rounds, rounds reset, nobody wins more than 2', () => {
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const A = createArena({ humans: 0, bots: 6, seed }); let ends = 0, t = 0;
    while (A.phase !== 'done' && t < 600) { ends += stepArena(A, H, new Map()).filter((e) => e.type === 'roundEnd').length; t += H; }
    assert.equal(A.phase, 'done', `seed ${seed}: match finished in ${t.toFixed(0)} s`);
    assert.ok(A.champion !== null && A.cars[A.champion].wins === SUMO.WIN_ROUNDS);
    assert.ok(A.cars.filter((c) => c.out).every((c) => c.fall > 1), 'losers keep falling during the break');
    assert.ok(ends >= 2 && ends <= 7, `${ends} rounds`); assert.ok(A.cars.every((c) => c.wins <= 2));
    const pushes = A.cars.reduce((s, c) => s + c.pushes, 0); assert.ok(pushes > 0, 'bots really push each other out');
  }
});
test('car number 0 winning the match still ends it', () => {
  const A = createArena({ humans: 0, bots: 2, seed: 1 }); A.cars[0].wins = SUMO.WIN_ROUNDS - 1; while (A.phase === 'count') stepArena(A, H, new Map());
  A.cars[1].x = SUMO.R0 + 1; let t = 0; while (A.phase !== 'done' && t < 20) { stepArena(A, H, new Map()); t += H; }
  assert.equal(A.champion, 0); assert.equal(A.phase, 'done');
});
test('steering: D / right arrow (steer +1) turns the car to the driver\'s right', () => {
  const A = createArena({ humans: 2, bots: 0, seed: 1 }); play(A); const c = A.cars[0];
  Object.assign(c, { x: 0, z: 0, h: 0, v: 0, vx: 0, vz: 0 }); // facing +z; the driver's right is -x (y up)
  const inp = new Map([[0, { throttle: 1, steer: 1 }]]); for (let i = 0; i < 90; i++) stepArena(A, H, inp);
  assert.ok(c.x < -0.3, `right turn went to x=${c.x.toFixed(2)}`);
  Object.assign(c, { x: 0, z: 0, h: 0, v: 0, vx: 0, vz: 0 }); inp.set(0, { throttle: 1, steer: -1 }); for (let i = 0; i < 90; i++) stepArena(A, H, inp);
  assert.ok(c.x > 0.3, 'left turn goes to +x');
});
test('options: arena size, shrinking off, rounds to win, icy floor, difficulty', () => {
  const small = createArena({ humans: 2, bots: 6, seed: 1, options: { size: 'small' } });
  assert.equal(small.cfg.R0, 9); assert.ok(small.cars.every((c) => Math.hypot(c.x, c.z) < 9 - 1.5));
  for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) assert.ok(Math.hypot(small.cars[i].x - small.cars[j].x, small.cars[i].z - small.cars[j].z) > SUMO.CAR_R * 2, 'nobody starts overlapping in a small arena');
  assert.equal(createArena({ options: { size: 'large' } }).cfg.R0, 17);
  const still = createArena({ humans: 2, bots: 0, seed: 1, options: { shrink: false } }); play(still);
  for (let t = 0; t < 60; t += H) stepArena(still, H, new Map()); assert.equal(still.R, still.cfg.R0, 'no shrinking');
  const one = createArena({ humans: 0, bots: 4, seed: 2, options: { rounds: 1 } }); let t = 0, rounds = 0;
  while (one.phase !== 'done' && t < 200) { rounds += stepArena(one, H, new Map()).filter((e) => e.type === 'roundEnd').length; t += H; }
  assert.equal(rounds, 1); assert.equal(one.cars[one.champion].wins, 1);
  assert.ok(arenaConfig({ floor: 'icy' }).GRIP < SUMO.GRIP / 2); assert.ok(arenaConfig({ difficulty: 'easy' }).BOT_SKILL < arenaConfig({ difficulty: 'hard' }).BOT_SKILL);
});
test('icy floor: a car keeps sliding the old way after a hard turn', () => {
  const slide = (floor) => { const A = createArena({ humans: 2, bots: 0, seed: 1, options: { floor } }); play(A); const c = A.cars[0];
    Object.assign(c, { x: 0, z: 0, h: 0, v: 7, vx: 0, vz: 7 }); c.h = Math.PI / 2; for (let i = 0; i < 12; i++) stepArena(A, H, new Map([[0, { throttle: 1 }]])); return c.vz; };
  assert.ok(slide('icy') > slide('normal') * 1.5, 'more of the old velocity left on ice');
});
test('every difficulty and size still finishes a bot match', () => {
  for (const difficulty of ['easy', 'hard']) for (const size of ['small', 'large']) {
    const A = createArena({ humans: 0, bots: 5, seed: 4, options: { difficulty, size } }); let t = 0;
    while (A.phase !== 'done' && t < 900) { stepArena(A, H, new Map()); t += H; }
    assert.equal(A.phase, 'done', `${difficulty} ${size}: ${t.toFixed(0)} s`);
  }
});
