// Climb gym (v1.73.0, shared/hill.js): the height map, walking, sliding, hold to climb, letting go, ledges, jump and dive,
// the pool and the last rest, camera-relative input, and several real routes to the top.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { HILL, mapFrom, heightAt, slopeAt, makeHill, pathAt, createHill, stepHill, moveFree } from '../shared/hill.js';

const H = 1 / 120, tan = (d) => Math.tan((d * Math.PI) / 180);
// a test world: flat ground at 2 m for z > 0, then a slope of `deg` going up toward -z (yaw 0 looks at it), flat again after `rise` metres
const ramp = (deg, rise = 4) => mapFrom((x, z) => 2 + Math.min(rise, Math.max(0, -z) * tan(deg)));
function gym(map, x = 0, z = 1.5) { const B = createHill(); B.map = map; Object.assign(B.runner, { x, z, y: heightAt(map, x, z), face: 0, rest: { x, z, face: 0 } }); return B; }
function run(B, secs, inp) { const ev = [], f = typeof inp === 'function' ? inp : () => inp; for (let i = 0; i < secs * 120; i++) ev.push(...stepHill(B, H, new Map([[0, f(B.runner, i)]]))); return ev; }
const has = (ev, t) => ev.some((e) => e.type === t), fwd = { mx: 0, my: 1, yaw: 0 };

test('no drawing code in the simulation', () => {
  assert.ok(!/three|document|window|canvas/i.test(readFileSync(new URL('../shared/hill.js', import.meta.url), 'utf8').replace(/\/\/.*$/gm, '')));
});

test('height map: exact on the corners, flat triangles between, same seed = same hill', () => {
  const M = mapFrom((x, z) => 0.5 * x - 0.25 * z); assert.ok(Math.abs(heightAt(M, 1.23, -2.34) - (0.615 + 0.585)) < 1e-5); assert.ok(Math.abs(slopeAt(M, 1, 1).g - Math.hypot(0.5, 0.25)) < 1e-4);
  assert.deepEqual(makeHill(5).h, makeHill(5).h); assert.notDeepEqual(makeHill(5).h, makeHill(6).h);
});

test('every hill: about 10 m, sea all round, a walkable path except at its two gaps, plenty of climbable rock', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const M = makeHill(seed); let top = 0, rock = 0, land = 0;
    for (let x = -15; x <= 15; x += 0.25) for (let z = -15; z <= 15; z += 0.25) { const h = heightAt(M, x, z); top = Math.max(top, h); if (h > 0) { land++; if (slopeAt(M, x, z).g > tan(50)) rock++; } if (Math.hypot(x, z) > 14.9) assert.ok(h < 0, 'sea at the rim'); }
    assert.ok(top > 9 && top < 11); assert.ok(rock / land > 0.3 && rock / land < 0.6);
    for (let u = 0; u <= 1; u += 0.005) { if (HILL.GAPS.some((g) => Math.abs(u - g) < 0.05)) continue; const p = pathAt(u); assert.ok(slopeAt(M, p.x, p.z).g < tan(38), `seed ${seed}: path at ${u.toFixed(2)}`); }
  }
});

test('walk and sprint on the flat at the bridge speeds, stop quickly, turn to face the way you run', () => {
  const B = gym(ramp(0)); run(B, 1, fwd); assert.ok(Math.abs(-B.runner.vz - HILL.WALK_V) < 0.01);
  run(B, 1, { ...fwd, run: true }); assert.ok(Math.abs(-B.runner.vz - HILL.RUN_V) < 0.01);
  run(B, 0.4, {}); assert.ok(Math.hypot(B.runner.vx, B.runner.vz) < 1e-6);
  run(B, 0.6, { mx: 1, my: 0, yaw: 0 }); assert.ok(B.runner.vx > 1.5); assert.ok(Math.abs(B.runner.face + Math.PI / 2) < 0.01, 'faces right');
  run(B, 0.6, { mx: 0, my: 1, yaw: Math.PI / 2 }); assert.ok(B.runner.vx < -1.5, 'forward follows the camera');
});

test('slopes: 30 deg at full speed, 45 deg slower, 60 deg not at all without holding', () => {
  const time = (deg) => { const B = gym(ramp(deg, 3), 0, 0.5); let t = 0; while (B.runner.y < 4.9 && t < 12) { run(B, 0.1, fwd); t += 0.1; } return t; };
  const horiz = (deg) => 3 / tan(deg) / (time(deg) - 0.3);
  assert.ok(horiz(30) > 1.4); assert.ok(horiz(45) < 1.25 && horiz(45) > 0.5);
  const B = gym(ramp(60)); run(B, 5, { ...fwd, run: true }); assert.ok(B.runner.y < 2.5, 'still at the foot'); assert.equal(B.runner.mode, 'ground');
});

test('hold against a 65 deg face to climb it, stay put with no input, move sideways, go over the top', () => {
  const B = gym(ramp(65, 4)); const c = { ...fwd, hold: true };
  let ev = run(B, 1.6, (r, i) => ({ ...c, hold: i > 60 })); assert.ok(has(ev, 'jump') || has(ev, 'grab')); assert.equal(B.runner.mode, 'climb');
  const y = B.runner.y; run(B, 1, c); const up = B.runner.y - y; assert.ok(up > 0.9 && up < 1.3, `about ${HILL.CLIMB_V} m/s up the face (${up.toFixed(2)})`);
  const at = B.runner.y; run(B, 1, { hold: true }); assert.ok(Math.abs(B.runner.y - at) < 1e-6, 'hangs on');
  run(B, 1, { hold: true, mx: 1, my: 0, yaw: 0 }); assert.ok(B.runner.x > 0.8, 'right is right'); assert.ok(Math.abs(B.runner.y - at) < 0.05);
  run(B, 0.5, { hold: true, mx: 0, my: -1, yaw: 0 }); assert.ok(B.runner.y < at - 0.4, 'and back down');
  ev = run(B, 5, c); assert.ok(has(ev, 'up')); assert.ok(Math.abs(B.runner.y - 6) < 0.01); assert.equal(B.runner.mode, 'ground');
  run(B, 1, {}); assert.ok(Math.abs(B.runner.y - 6) < 0.01, 'stays up there');
});

test('let go and you slide down; hold again and you catch the rock', () => {
  const B = gym(ramp(65, 9)); run(B, 5, (r, i) => ({ ...fwd, hold: i > 60 })); const y = B.runner.y; assert.ok(y > 4);
  const ev = run(B, 0.45, {}); assert.ok(has(ev, 'letgo')); assert.equal(B.runner.mode, 'slide'); assert.ok(B.runner.y < y - 0.5);
  run(B, 0.6, { hold: true }); assert.equal(B.runner.mode, 'climb'); const c = B.runner.y; run(B, 0.5, { hold: true }); assert.ok(Math.abs(B.runner.y - c) < 1e-6);
  run(B, 3, {}); assert.equal(B.runner.mode, 'ground'); assert.ok(Math.abs(B.runner.y - 2) < 0.05, 'ends at the foot');
});

test('an 84 deg wall gives no hold', () => {
  const B = gym(mapFrom((x, z) => 2 + Math.min(6, Math.max(0, -z) * tan(84.5)))); run(B, 4, (r, i) => ({ ...fwd, hold: i % 240 > 60 })); assert.ok(B.runner.y < 3.2, `at ${B.runner.y.toFixed(2)}`);
});

test('a ledge half way: climb onto it, stand, then climb the next face', () => {
  const t = tan(68), M = mapFrom((x, z) => { const a = -z; return 2 + (a < 0 ? 0 : a < 1 ? a * t : a < 2.5 ? t : t + Math.min(3, (a - 2.5) * t)); }), B = gym(M);
  let ev = []; for (let i = 0; i < 8 && !has(ev, 'up'); i++) ev = run(B, 0.5, (r, k) => ({ ...fwd, hold: i > 0 || k > 30 })); assert.ok(has(ev, 'up'));
  run(B, 1.2, {}); assert.equal(B.runner.mode, 'ground'); assert.ok(Math.abs(B.runner.y - 2 - t) < 0.15, 'standing on the ledge');
  run(B, 7, { ...fwd, hold: true }); assert.ok(B.runner.y > 2 + t + 2.8);
});

test('jump about 0.7 m, a late jump off an edge still works, one jump per press, double tap dives', () => {
  let B = gym(ramp(0)), top = 0; run(B, 1.5, (r) => { top = Math.max(top, r.y); return { hold: true }; }); assert.ok(Math.abs(top - 2 - HILL.JUMP_V ** 2 / (2 * HILL.GRAV)) < 0.03); assert.equal(B.runner.mode, 'ground', 'no bunny hop while held');
  B = gym(mapFrom((x, z) => (z > 0 ? 4 : 0.5))); let left = 0; const ev = run(B, 1.6, (r) => { if (r.mode === 'air') left++; return { ...fwd, run: true, hold: left > 6 }; }); assert.ok(has(ev, 'jump'));
  B = gym(ramp(0), 0, 6); run(B, 0.5, { ...fwd, run: true }); const e2 = run(B, 0.4, (r, i) => ({ ...fwd, run: true, hold: i < 10 || (i > 22 && i < 30) })); assert.ok(has(e2, 'dive')); assert.ok(-B.runner.vz > 4.5);
  run(B, 1.6, {}); assert.equal(B.runner.dive, 0);
});

test('a long fall knocks the wind out of you for a moment; the pool brings you back to the last flat spot', () => {
  let B = gym(ramp(0)); Object.assign(B.runner, { y: 6, mode: 'air' }); assert.ok(has(run(B, 1, {}), 'thud'));
  B = gym(mapFrom((x, z) => (z > 0 ? 3 : -2)), 0, 4); run(B, 1, {}); const ev = run(B, 4, { ...fwd, run: true }); assert.ok(has(ev, 'splash') && has(ev, 'respawn')); assert.ok(B.runner.rest.y === undefined && B.runner.rest.z > 0);
  run(B, 2, {}); assert.ok(Math.abs(B.runner.y - 3) < 0.01);
});

// a simple climber: walks to the next point, holds when there is steep rock, looks where it goes
const steer = (r, x, z) => ({ mx: 0, my: 1, yaw: Math.atan2(-(x - r.x), -(z - r.z)), run: true });
test('two kinds of route on every hill: straight up the rock from any side, and round the path jumping its gaps', () => {
  const times = [];
  for (let seed = 1; seed <= 4; seed++) {
    for (let k = 0; k < 8; k++) { // straight up
      const B = createHill({ seed }), a = (k / 8) * Math.PI * 2; let rr = 13; while (heightAt(B.map, Math.cos(a) * rr, Math.sin(a) * rr) < 0) rr -= 0.1;
      Object.assign(B.runner, { x: Math.cos(a) * rr, z: Math.sin(a) * rr, y: 0 }); B.runner.y = heightAt(B.map, B.runner.x, B.runner.z);
      for (let i = 0; i < 60 && !B.topped; i++) run(B, 1, (r, n) => ({ ...steer(r, 0, 0), hold: n > 4 })); assert.ok(B.topped, `seed ${seed} side ${k}: y ${B.runner.y.toFixed(1)} ${B.runner.mode}`); times.push(B.last);
    }
    const B = createHill({ seed }); let u = 0.03, held = 0; // round the path
    for (let i = 0; i < 90 * 120 && !B.topped; i++) {
      const r = B.runner; let p = pathAt(Math.min(1, u)); while (u < 1.02 && Math.hypot(p.x - r.x, p.z - r.z) < 1.1) { u += 0.004; p = pathAt(Math.min(1, u)); }
      const t = u >= 1.02 ? { x: 0, z: 0 } : p, d = Math.hypot(t.x - r.x, t.z - r.z) || 1, dx = (t.x - r.x) / d, dz = (t.z - r.z) / d;
      const gap = heightAt(B.map, r.x + dx * 0.5, r.z + dz * 0.5) < r.y - 0.45, wall = heightAt(B.map, r.x + dx * 0.55, r.z + dz * 0.55) > r.y + 0.6; held = gap || wall || r.mode !== 'ground' ? held + 1 : 0;
      stepHill(B, H, new Map([[0, { ...steer(r, t.x, t.z), hold: held > 0 }]]));
    }
    assert.ok(B.topped, `seed ${seed}: the path leads to the top (u ${u.toFixed(2)}, y ${B.runner.y.toFixed(1)}, ${B.runner.mode})`); times.push(-B.last);
  }
  console.log('straight up', times.filter((t) => t > 0).map((t) => t.toFixed(0)).join(' '), '| path', times.filter((t) => t < 0).map((t) => (-t).toFixed(0)).join(' '));
});

test('10 minutes of random input: never under the ground, never stuck in a state, never NaN; and it replays exactly', () => {
  const go = (seed) => { const B = createHill({ seed }); let q = seed * 7919, inp = {}, quiet = 0; const rnd = () => ((q = (q * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 100 * 120; i++) {
      if (i % 20 === 0) inp = { mx: Math.round(rnd() * 2 - 1), my: Math.round(rnd() * 2.6 - 1), yaw: rnd() * 6.28, run: rnd() < 0.6, hold: rnd() < 0.55 }; const r = B.runner; stepHill(B, H, new Map([[0, inp]]));
      assert.ok(Number.isFinite(r.x + r.y + r.z + r.vx + r.vy + r.vz)); if (r.mode !== 'swim') assert.ok(r.y > heightAt(B.map, r.x, r.z) - 1e-6, `${r.mode} under the ground`);
      assert.ok(Math.abs(r.x) < 16 && Math.abs(r.z) < 16); quiet = r.mode === 'air' ? quiet + 1 : 0; assert.ok(quiet < 360, 'falls end');
    } return JSON.stringify(B.runner); };
  for (let s = 1; s <= 6; s++) go(s); assert.equal(go(3), go(3));
});
