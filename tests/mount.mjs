// Short climb tier (v1.75.0, shared/mount.js): foam blocks over the pool. Block heights and sheer sides, the jump blocks, the bounce pad,
// the wobbly block, cover that topples, the climbing wall, the rope swing (pumping, hits, over-swinging), checkpoints, being pushed the way
// the balloon flies, and whole runs under fire on every bot skill.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MOUNT, createMount, stepMount, makeBlocks, pitchTo, landingOf } from '../shared/mount.js';
import { heightAt } from '../shared/hill.js';

const H = 1 / 120, R = MOUNT.ROPE, bots = (n) => Array.from({ length: n + 1 }, (_, i) => ({ isBot: i > 0 }));
const step = (B, inp, n = 1) => { const ev = []; for (let i = 0; i < n; i++) ev.push(...stepMount(B, H, new Map([[0, typeof inp === 'function' ? inp(B.runner, i) : inp]]))); return ev; };
const quiet = () => createMount({ players: bots(0) });
const put = (B, x, z, extra = {}) => Object.assign(B.runner, { x, z, y: heightAt(B.map, x, z), vx: 0, vy: 0, vz: 0, mode: 'ground', face: -Math.PI / 2, ...extra });
const has = (ev, t) => ev.some((e) => e.type === t);
const toward = (r, x, z, more = {}) => ({ mx: 0, my: 1, yaw: Math.atan2(-(x - r.x), -(z - r.z)), run: true, ...more });
const hang = (B, x) => { Object.assign(B.rope, { x, y: R.y - Math.sqrt(R.L ** 2 - (x - R.x) ** 2), z: R.z, vx: 0, vy: 0, vz: 0, held: true }); Object.assign(B.runner, { mode: 'rope', held: true, x: B.rope.x, y: B.rope.y - R.HANG, z: R.z }); };

// a runner that plays the whole tier: hops the blocks, bounces, goes round the cover, climbs, swings, runs up the ramp
export function autoRun({ n = 0, diff = 'normal', seed = 1, release = 2.4, maxT = 150 } = {}) {
  const B = createMount({ players: bots(n), seed, options: { difficulty: diff } }); let jumpT = -99, loose = 0;
  for (let tick = 0; tick < maxT * 120 && !B.topped; tick++) {
    const r = B.runner; let inp = {};
    if (r.mode === 'rope') { const p = B.rope; inp = p.x > R.x + release && p.vx > 0.3 && Math.abs(p.z - R.z) < 0.6 ? { hold: !r.held } : { mx: 0, my: Math.abs(p.vx) < 0.4 ? 1 : Math.sign(p.vx), yaw: -Math.PI / 2, hold: true }; }
    else if (r.mode === 'climb' || r.mode === 'mantle') { inp = { mx: 0, my: 1, yaw: -Math.PI / 2, hold: true }; if (r.loose !== undefined) { loose += H; inp.hold = loose > 0.45 && Math.floor(loose * 8) % 2 === 0; } }
    else {
      loose = 0; const y = r.y;
      const t = y < 3 ? (r.x < -12.2 ? [-11.75, -0.25] : r.x < -9.3 ? [-8.95, 0.55] : [-6.15, -0.25]) : y < 7 ? (r.x < 4.6 ? (Math.abs(r.z - 1.1) > 0.3 && r.x < -1 ? [-2, 1.1] : [4.8, 1.1]) : [6.4, 0.5]) : r.x < 12.6 && y < 9.5 && r.z > -4.9 ? [13.5, R.z] : [16.3, -7];
      inp = toward(r, t[0], t[1]); const d = Math.hypot(t[0] - r.x, t[1] - r.z) || 1;
      if (r.mode === 'ground' && heightAt(B.map, r.x + ((t[0] - r.x) / d) * 0.45, r.z + ((t[1] - r.z) / d) * 0.45) < r.y - 0.6 && tick - jumpT > 30) { inp.hold = true; jumpT = tick; }
      if (y > 3 && y < 7 && r.x > 5.4) inp.hold = true;
    }
    stepMount(B, H, new Map([[0, inp]]));
  }
  return B;
}

test('no drawing code in the simulation', () => assert.ok(!/three|document|window|canvas/i.test(readFileSync(new URL('../shared/mount.js', import.meta.url), 'utf8').replace(/\/\/.*$/gm, ''))));

test('the tier: beach, three jump blocks over water, terrace, climbing wall, ledge, landing, ramp, camp; 10.6 m up', () => {
  const B = quiet(), h = (x, z) => heightAt(B.map, x, z);
  for (const [x, z, y] of [[-16, 0, 0.6], [-11.75, -0.25, 1], [-8.95, 0.55, 1.4], [-6.15, -0.25, 1.8], [0, 0, 4.6], [8.5, 0, 7.6], [16, 3, 7.6], [16, -2, 9.1], [16, -7, 10.6]]) assert.ok(Math.abs(h(x, z) - y) < 0.01, `${x},${z}: ${h(x, z)}`);
  for (const [x, z] of [[-13.2, 0], [-10.4, 0], [-4.7, 0], [12.4, 3], [12, -3]]) assert.ok(h(x, z) < -1, `water at ${x},${z}`);
  assert.ok(Math.abs(h(6.5, 0) - (4.6 + 0.5 * Math.tan((70 * Math.PI) / 180))) < 0.01, 'the climbing wall is a 70 deg slope');
  assert.equal(makeBlocks().filter((k) => k.kind === 'cover').length, 4);
});

test('block sides are sheer: no holding on to them, walking or jumping; the climbing wall holds', () => {
  for (const [x, z, face] of [[-1.4, 3.2, 0], [0.5, -0.4, -Math.PI / 2], [6.6, 4, -Math.PI / 2], [-4.4, 0, -Math.PI / 2]]) {
    const B = quiet(); put(B, x, z); if (x === -4.4) Object.assign(B.runner, { y: 4.2, mode: 'air', vy: 0 }); const y0 = B.runner.y;
    step(B, (r, i) => ({ mx: 0, my: 1, yaw: face, hold: i % 60 > 5 }), 360); assert.notEqual(B.runner.mode, 'climb'); assert.ok(B.runner.y < y0 + 0.75, `up a sheer side at ${x},${z}`);
  }
  const B = quiet(); put(B, 5.5, 0); const ev = step(B, { mx: 0, my: 1, yaw: -Math.PI / 2, hold: true }, 400); assert.ok(has(ev, 'grab') && has(ev, 'up')); assert.ok(Math.abs(B.runner.y - 7.6) < 0.01, 'climbed onto the ledge');
});

test('jump blocks: each is one jump from the last; miss and you swim back to the beach', () => {
  let B = quiet(); put(B, -16, -0.2); step(B, (r) => toward(r, -11.75, -0.25, { hold: r.x > -14.3 && r.x < -13.8 && r.mode === 'ground' }), 160); assert.ok(Math.abs(B.runner.y - 1) < 0.01, 'on block 1');
  B = quiet(); put(B, -14.3, -0.2); step(B, (r) => (B.swims ? {} : toward(r, -11.75, -0.25, { run: false })), 400); assert.equal(B.runner.mode !== 'swim' ? B.swims : 1, 1, 'walked off into the water');
  step(B, {}, 200); assert.ok(Math.abs(B.runner.x + 16.5) < 0.01 && B.runner.mode === 'ground', 'back on the beach');
});

test('bounce pad: stepping on it throws you up onto the terrace', () => {
  const B = quiet(); put(B, -6.7, -0.25); const ev = step(B, (r) => toward(r, 0, 0), 240); assert.ok(has(ev, 'bounce')); assert.ok(Math.abs(B.runner.y - 4.6) < 0.01, `landed at ${B.runner.y}`);
});

test('the wobbly block tips under you (more toward the edge you stand on), moves you to its low side, and springs back', () => {
  const B = quiet(), k = B.blocks.find((q) => q.wobble); put(B, -9.5, 0.55); step(B, {}, 60); assert.ok(k.wobble.tx > 0.1 && heightAt(B.map, -9.6, 0.55) < 1.3, 'stand on the -x side: that side goes down'); const x = B.runner.x; step(B, {}, 60); assert.ok(B.runner.x < x - 0.02, 'slid toward the low side');
  put(B, -16, 0); step(B, {}, 360); assert.ok(Math.abs(k.wobble.tx) < 0.02 && Math.abs(k.wobble.tz) < 0.02, 'level again');
});

test('cover walls stop balloons; three bursts topple one, the way the balloon flew, and it lies lower', () => {
  const B = quiet(), k = B.blocks.find((q) => q.kind === 'cover' && q.x0 === -2.5);
  for (let n = 0; n < 3; n++) { B.balls.push({ n: 100 + n, by: 0, x: -1.4, y: 5.5, z: 6, vx: 0, vy: 0, vz: -15, age: 0, col: 0 }); const ev = step(B, {}, 60); assert.ok(has(ev, 'pop'), 'burst on the wall'); if (n < 2) assert.ok(!k.fallen); }
  assert.ok(k.fallen && k.fallen.sign === -1 && k.fallen.axis === 'z'); assert.ok(Math.abs(heightAt(B.map, -1.4, 1.2) - (4.6 + 0.7)) < 0.01, 'lying toward -z'); assert.ok(heightAt(B.map, -1.4, 2.5) < 4.7, 'gone from where it stood');
});

test('a hit pushes you the way the balloon was flying', () => {
  for (const [vx, vz] of [[0, -18], [18, 0], [-13, -13]]) { const B = quiet(); put(B, 2.6, -3); const r = B.runner; B.balls.push({ n: 1, by: 0, x: r.x - vx * 0.05, y: r.y + 0.7, z: r.z - vz * 0.05, vx, vy: 0, vz, age: 0, col: 0 }); const x = r.x, z = r.z; const ev = step(B, {}, 21); assert.ok(has(ev, 'hit')); const dx = r.x - x, dz = r.z - z; assert.ok((dx * vx + dz * vz) / Math.hypot(vx, vz) > 0.1 && Math.abs(dx * vz - dz * vx) / Math.hypot(vx, vz) < 0.05, `${vx},${vz}`); }
});

test('rope: jump off the ledge to catch it; W/S with the swing makes it go higher', () => {
  let B = quiet(); put(B, 9.6, R.z); const ev = step(B, (r, i) => toward(r, 13.5, R.z, { hold: i === 20 }), 120); assert.ok(ev.some((e) => e.type === 'grab' && e.rope)); assert.equal(B.runner.mode, 'rope');
  const swing = (pump) => { const B = quiet(); hang(B, R.x - 0.8); let most = 0; step(B, (r) => { most = Math.max(most, B.rope.x - R.x); return { mx: 0, my: pump ? (Math.abs(B.rope.vx) < 0.4 ? 1 : Math.sign(B.rope.vx)) : 0, yaw: -Math.PI / 2, hold: true }; }, 600); return most; };
  assert.ok(swing(true) > swing(false) + 1.5);
});

test('rope hits: you keep hold, lose a third of your swing, and a side hit starts a sideways wobble that settles in a few swings', () => {
  const B = quiet(); hang(B, R.x); B.rope.vx = 4; const r = B.runner; B.balls.push({ n: 1, by: 0, x: r.x, y: r.y + 0.6, z: r.z + 1, vx: 0, vy: 0, vz: -20, age: 0, col: 0 });
  const ev = step(B, { hold: true }, 6); assert.ok(ev.some((e) => e.type === 'hit' && e.rope)); assert.equal(r.mode, 'rope'); assert.ok(B.rope.vx < 4 * 0.75 && B.rope.vz < -1.5);
  let side = 0; step(B, () => { side = Math.max(side, Math.abs(B.rope.z - R.z)); return { hold: true }; }, 120); assert.ok(side > 0.4); step(B, { hold: true }, 480); assert.ok(Math.abs(B.rope.z - R.z) < 0.2, 'settled');
});

test('let go: at a good moment you land on the landing; swing too hard and you fly past it into the pool', () => {
  const land = (pumps, at) => { const B = quiet(); hang(B, R.x - 0.6); let swung = 0, lastS = 0;
    for (let i = 0; i < 4000 && B.runner.mode === 'rope'; i++) { const p = B.rope; if (Math.sign(p.vx) !== lastS && p.vx) { lastS = Math.sign(p.vx); swung++; } const go = swung >= pumps * 2 && p.x > R.x + at && p.vx > 0; step(B, go ? { hold: !B.runner.held } : { mx: 0, my: swung < pumps * 2 ? (Math.abs(p.vx) < 0.4 ? 1 : Math.sign(p.vx)) : 0, yaw: -Math.PI / 2, hold: true }); }
    const ev = step(B, {}, 400); return { splash: has(ev, 'splash'), y: B.runner.y, x: B.runner.x };
  };
  const good = land(2, 2.2); assert.ok(!good.splash && Math.abs(good.y - 7.6) < 0.01, JSON.stringify(good));
  const hard = land(4, 2.2); assert.ok(hard.splash, JSON.stringify(hard));
});

test('a fall sends you back to the start of the part you were on', () => {
  const B = quiet(); put(B, 9.5, 0); step(B, {}, 30); assert.equal(B.runner.cp, 2); step(B, (r) => toward(r, 9.5, 9), 400); assert.ok(B.swims >= 1); step(B, {}, 200); assert.ok(Math.abs(B.runner.x - 8.4) < 0.01 && Math.abs(B.runner.y - 7.6) < 0.01);
});

test('aim and shadows: the chosen angle lands there; the warning shows where it bursts', () => {
  for (const [d, h] of [[9, -1], [12, 3], [15, 6], [17, 7]]) { const a = pitchTo(MOUNT, d, h); const t = d / (MOUNT.V_SHOT * Math.cos(a)); assert.ok(Math.abs(MOUNT.V_SHOT * Math.sin(a) * t - 0.5 * MOUNT.BALL_GRAV * t * t - h) < 1e-6); }
  const B = quiet(); B.balls.push({ n: 1, by: 0, x: 0, y: 9, z: 8, vx: 0, vy: 2, vz: -10, age: 0, col: 0 }); const q = landingOf(B, B.balls[0]); const ev = step(B, {}, 200); const pop = ev.find((e) => e.type === 'pop'); assert.ok(Math.hypot(pop.x - q.x, pop.z - q.z) < 0.4);
});

test('whole runs under fire: every bot skill, 4-5 shooters (front and ends); everyone reaches the camp, nobody is pinned down', () => {
  const rows = [];
  for (const [diff, n] of [['easy', 4], ['normal', 4], ['hard', 4], ['hard', 5]]) {
    let t = 0, h = 0, most = 0; for (let seed = 1; seed <= 6; seed++) { const B = autoRun({ diff, n, seed }); assert.ok(B.topped, `${diff} ${n} seed ${seed}: ${B.runner.mode} ${B.runner.x.toFixed(1)} ${B.runner.y.toFixed(1)} ${B.runner.z.toFixed(1)}`); t += B.last; h += B.hits; most = Math.max(most, B.hits); }
    rows.push(`${diff} x${n}: ${(t / 6).toFixed(0)} s, ${(h / 6).toFixed(1)} hits (most ${most})`); assert.ok(most < 12);
  }
  console.log(rows.join(' | '));
});

test('same seed and input = same run; restart puts everything back', () => {
  const go = () => { const B = autoRun({ n: 4, seed: 9 }); return JSON.stringify([B.runner, B.rope, B.hits, B.blocks]); }; assert.equal(go(), go());
  const B = createMount({ players: bots(5) }); step(B, { my: 1, yaw: -Math.PI / 2, run: true }, 1500); B.blocks.find((q) => q.kind === 'cover').fallen = {}; step(B, { reset: true });
  assert.equal(B.hits + B.balls.length + B.wets.length + B.blocks.filter((q) => q.fallen).length, 0); assert.equal(B.t, 0);
});
