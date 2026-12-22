// Short climb (v1.74.0, shared/mount.js): the rock face and its ways up, smooth bands, wet rock, being hit and catching the rock again,
// the slingshot bots, and how a whole run under fire goes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MOUNT, ROUTES, createMount, stepMount, makeFace, pitchTo, landingOf } from '../shared/mount.js';
import { heightAt } from '../shared/hill.js';

const H = 1 / 120, bots = (n) => Array.from({ length: n + 1 }, (_, i) => ({ isBot: i > 0 }));
const step = (B, inp, n = 1) => { const ev = []; for (let i = 0; i < n; i++) ev.push(...stepMount(B, H, new Map([[0, typeof inp === 'function' ? inp(B.runner, i) : inp]]))); return ev; };
const quiet = () => { const B = createMount({ players: bots(1) }); B.cannons = []; return B; };
const put = (B, x, z) => Object.assign(B.runner, { x, z, y: heightAt(B.map, x, z), vx: 0, vy: 0, vz: 0, mode: 'ground', face: 0 });
const throwAt = (B, dy = 0.7) => { const r = B.runner; B.balls.push({ n: ++B.ballN, by: 1, x: r.x, y: r.y + dy, z: r.z + 1, vx: 0, vy: 0, vz: -20, age: 0, col: 0 }); };

test('no drawing code in the simulation', () => assert.ok(!/three|document|window|canvas/i.test(readFileSync(new URL('../shared/mount.js', import.meta.url), 'utf8').replace(/\/\/.*$/gm, ''))));

test('the face: beach, two ledges, the camp 10 m up, pool on both sides; same seed = same face', () => {
  const M = makeFace(3); for (const [z, y] of [[7, 0.75], [2.4, 3], [-0.8, 6.8], [-5, 10.6]]) assert.ok(Math.abs(heightAt(M, -3, z) - y) < 0.3, `z ${z}: ${heightAt(M, -3, z).toFixed(2)}`);
  assert.ok(heightAt(M, 15, 0) < 0 && heightAt(M, -15, 0) < 0); assert.deepEqual(makeFace(3).h, makeFace(3).h);
});

test('smooth bands hold nobody: only the grooves and the ramp go up', () => {
  for (const [z0, chutes, top, low] of [[2.6, MOUNT.CHUTES2, 6.3, true], [-0.7, MOUNT.CHUTES3, 10, false]]) for (let x = -11.5; x <= 11.5; x += 0.5) {
    if (chutes.some((c) => Math.abs(x - c) < MOUNT.CHUTE_W + 0.9) || (low && x > 4.4)) continue;
    for (const jump of [false, true]) { const B = quiet(); put(B, x, z0); step(B, (r, i) => ({ mx: 0, my: 1, yaw: 0, run: true, hold: jump ? i % 90 > 6 : i > 4 }), 500); assert.ok(B.runner.y < top, `up a smooth wall at x ${x}`); }
  }
});

test('a hit on the rock: you lose your grip, pressing again catches you 1-4 m lower; holding on without pressing does not', () => {
  const climb = () => { const B = quiet(); put(B, -6, 2.4); step(B, (r, i) => ({ mx: 0, my: 1, yaw: 0, hold: i > 5 }), 300); assert.equal(B.runner.mode, 'climb'); return B; };
  let B = climb(); const y = B.runner.y; throwAt(B); const ev = step(B, { hold: true, my: 0 }, 12); assert.ok(ev.some((e) => e.type === 'hit' && e.climbing)); assert.equal(B.runner.mode, 'slide'); assert.equal(B.hits, 1);
  step(B, {}, 40); step(B, { hold: true }, 60); assert.equal(B.runner.mode, 'climb'); assert.ok(y - B.runner.y > 0.4 && y - B.runner.y < 4, `lost ${(y - B.runner.y).toFixed(1)} m`);
  B = climb(); throwAt(B); step(B, { hold: true }, 240); assert.equal(B.runner.mode, 'ground'); assert.ok(B.runner.y < 3.4);
  B = climb(); throwAt(B); step(B, { hold: true }, 12); throwAt(B); step(B, {}, 20); assert.equal(B.hits, 1, 'no second hit straight away');
});

test('wet rock slips: slower up, sliding down if you wait, dry again after a few seconds', () => {
  const rate = (wet, my) => { const B = quiet(); put(B, -6, 2.4); step(B, (r, i) => ({ mx: 0, my: 1, yaw: 0, hold: i > 5 }), 260); const r = B.runner; if (wet) B.wets.push({ x: r.x, y: r.y, z: r.z, r: 3, t: 9, n: 1 }); const y = r.y; step(B, { mx: 0, my, yaw: 0, hold: true }, 60); return (B.runner.y - y) * 2; };
  assert.ok(rate(false, 1) > 0.9); assert.ok(rate(true, 1) > 0.1 && rate(true, 1) < 0.6); assert.ok(rate(true, 0) < -0.4); assert.ok(Math.abs(rate(false, 0)) < 1e-6);
  const B = quiet(); B.balls.push({ n: 1, by: 1, x: -3, y: 5, z: -4, vx: 0, vy: 0, vz: 0, age: 0, col: 0 }); B.balls[0].z = 2.4; const ev = step(B, {}, 90); assert.ok(ev.some((e) => e.type === 'pop' && e.on === 'rock')); assert.equal(B.wets.length, 1); step(B, {}, 520); assert.equal(B.wets.length, 0);
});

test('aim: the chosen angle really lands there; the shadow shows where', () => {
  for (const [d, h] of [[9, -1], [12, 3], [15, 6], [17, 7]]) { const a = pitchTo(MOUNT, d, h); assert.ok(a >= MOUNT.PITCH_MIN && a <= MOUNT.PITCH_MAX); const t = d / (MOUNT.V_SHOT * Math.cos(a)); assert.ok(Math.abs(MOUNT.V_SHOT * Math.sin(a) * t - 0.5 * MOUNT.BALL_GRAV * t * t - h) < 1e-6); }
  assert.equal(pitchTo(MOUNT, 30, 5), null);
  const B = createMount({ players: bots(4), seed: 5 }); let checked = 0; const said = new Map();
  for (let i = 0; i < 40 * 120; i++) { for (const b of B.balls) if (!said.has(b.n)) said.set(b.n, landingOf(B, b)); const live = new Map(B.balls.map((b) => [b.n, b])); const ev = step(B, { mx: i < 20 ? 1 : 0 }); if (ev.some((e) => e.type === 'hit')) said.clear(); for (const e of ev) if (e.type === 'pop' && e.on === 'rock') for (const [n, b] of live) if (b.dead && said.get(n)) { const q = said.get(n); assert.ok(Math.hypot(q.x - e.x, q.z - e.z) < 1.2); checked++; } }
  assert.ok(checked > 3);
});

// a runner that follows a route, reacts to a hit after `react` seconds, and starts again from the ledge it fell to
export function runBot({ diff = 'normal', route = 0, seed = 1, n = 4, run = true, react = 0.5 }) {
  const B = createMount({ players: bots(n), seed, options: { difficulty: diff } }), R = ROUTES[route]; let k = 0, loose = 0;
  for (let i = 0; i < 180 * 120 && !B.topped; i++) {
    const r = B.runner; while (k < R.length - 1 && Math.hypot(R[k][0] - r.x, R[k][1] - r.z) < 0.7) k++;
    if (i % 60 === 0 && r.mode === 'ground') { const lvl = [2, 6, 10].filter((y) => r.y > y).length; const at = R.findIndex(([x, z]) => heightAt(B.map, x, z) > [-9, 2, 6, 10][lvl]); if (k > at) { let best = at; for (let q = at; q < R.length; q++) if (heightAt(B.map, ...R[q]) < r.y + 0.7) best = q; k = Math.min(k, best + 1); } }
    const [x, z] = R[Math.min(k, R.length - 1)], dx = x - r.x, dz = z - r.z, d = Math.hypot(dx, dz) || 1; let hold = heightAt(B.map, r.x + (dx / d) * 0.55, r.z + (dz / d) * 0.55) > r.y + 0.6 || r.mode !== 'ground';
    if (r.loose !== undefined) { loose += H; hold = loose > react; } else loose = 0;
    step(B, { mx: r.mode === 'climb' ? Math.max(-1, Math.min(1, dx)) : 0, my: 1, yaw: Math.atan2(-dx, -dz), run, hold });
  }
  return B;
}
test('a whole run under fire: every route reaches the camp, on every bot skill; a few hits, never hopeless', () => {
  const rows = [];
  for (const diff of ['easy', 'normal', 'hard']) for (const run of [true, false]) {
    let t = 0, h = 0, c = 0; for (let route = 0; route < 3; route++) for (let seed = 1; seed <= 6; seed++) { const B = runBot({ diff, route, seed, run, react: run ? 0.4 : 0.8 }); assert.ok(B.topped, `${diff} route ${route} seed ${seed} run ${run}: ${B.runner.mode} at ${B.runner.x.toFixed(1)} ${B.runner.y.toFixed(1)} ${B.runner.z.toFixed(1)}`); t += B.last; h += B.hits; c++; }
    rows.push(`${diff} ${run ? 'quick' : 'slow'}: ${(t / c).toFixed(0)} s, ${(h / c).toFixed(1)} hits`); assert.ok(h / c < 6);
  }
  console.log(rows.join(' | '));
});
test('same seed and input = same run; restart clears the hits, balloons and wet rock', () => {
  const go = () => JSON.stringify({ ...runBot({ seed: 9 }), map: 0, rng: 0 }); assert.equal(go(), go());
  const B = createMount({ players: bots(5) }); step(B, { my: 1, yaw: 0, hold: true }, 1500); assert.ok(B.ballN > 0); step(B, { reset: true }); assert.equal(B.hits + B.balls.length + B.wets.length, 0); assert.equal(B.t, 0);
});
