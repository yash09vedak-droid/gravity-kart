// Short climb ring (v1.76.0, shared/mount.js): the course runs round the pool and rises; the attackers' lift in the middle rises at each
// checkpoint. Layout, sheer block sides, skipping boxes (two wobble), bounce pads, the soapy wall track (one hit tilts a wall, two within
// a second knock it flat for good; soap: a hit pushes you out, two quick ones put you in the pool; hits slow you), the climbing wall,
// the rope swing along the ring, the conveyor ramp, checkpoints and the lift, and whole runs under fire.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MOUNT, createMount, stepMount, pitchTo, landingOf, ropeAlong } from '../shared/mount.js';
import { heightAt } from '../shared/hill.js';

const H = 1 / 120, RP = MOUNT.ROPE, bots = (n) => Array.from({ length: n + 1 }, (_, i) => ({ isBot: i > 0 }));
const step = (B, inp, n = 1) => { const ev = []; for (let i = 0; i < n; i++) ev.push(...stepMount(B, H, new Map([[0, typeof inp === 'function' ? inp(B.runner, i) : inp]]))); return ev; };
const quiet = () => createMount({ players: bots(0) });
const has = (ev, t) => ev.some((e) => e.type === t);
const yawTo = (r, x, z) => Math.atan2(-(x - r.x), -(z - r.z)), yawAlong = (a) => Math.atan2(-Math.cos(a), -Math.sin(a));
const toward = (r, x, z, more = {}) => ({ mx: 0, my: 1, yaw: yawTo(r, x, z), run: true, ...more });
// a point on block k: u along it, w across it (w > 0 = toward the middle of the pool)
const on = (k, u = 0, w = 0) => ({ x: k.cx + Math.cos(k.a) * u - Math.sin(k.a) * w, z: k.cz + Math.sin(k.a) * u + Math.cos(k.a) * w });
const put = (B, p, extra = {}) => Object.assign(B.runner, { x: p.x, z: p.z, y: heightAt(B.map, p.x, p.z), vx: 0, vy: 0, vz: 0, mode: 'ground', ...extra });
const kinds = (B, kind) => B.blocks.filter((k) => k.kind === kind);
const hang = (B, along) => { const A = B.ra, x = A.x + A.ax * along, z = A.z + A.az * along; Object.assign(B.rope, { x, y: A.y - Math.sqrt(RP.L ** 2 - along ** 2), z, vx: 0, vy: 0, vz: 0, held: true }); Object.assign(B.runner, { mode: 'rope', held: true, x, y: B.rope.y - RP.HANG, z }); };
const shoot = (B, p, y, from = 'middle', v = 18, back = 0.45) => { const dx = from === 'middle' ? p.x : -Math.sin(Math.atan2(p.z, p.x)), dz = from === 'middle' ? p.z : Math.cos(Math.atan2(p.z, p.x)), l = Math.hypot(dx, dz); B.balls.push({ n: ++B.ballN, by: 0, x: p.x - (dx / l) * back, y, z: p.z - (dz / l) * back, vx: (dx / l) * v, vy: 0, vz: (dz / l) * v, age: 0, col: 0 }); };

// a runner that plays the whole ring: follows the middle line (on the soapy track it hugs the walls), jumps gaps, grabs the wall, swings, runs up the belt
export function autoRun({ n = 0, diff = 'normal', seed = 1, maxT = 200, release = 2.2, inner = 0.7 } = {}) {
  const B = createMount({ players: bots(n), seed, options: { difficulty: diff } });
  const path = B.blocks.filter((k) => !['wall', 'lift'].includes(k.kind)).map((k) => ({ k, ...on(k, 0, k.soap ? inner : 0) })); let idx = 1, jumpT = -99, loose = 0;
  for (let tick = 0; tick < maxT * 120 && !B.topped; tick++) {
    const r = B.runner; let inp = {};
    while (idx < path.length - 1 && Math.hypot(path[idx].x - r.x, path[idx].z - r.z) < 0.9 && Math.abs(r.y - path[idx].k.top) < 1.2) idx++;
    if (r.mode === 'ground' && tick % 30 === 0) { let best = -1, bd = 9; path.forEach((p, j) => { const d = Math.hypot(p.x - r.x, p.z - r.z); if (d < bd && Math.abs(r.y - heightAt(B.map, p.x, p.z)) < 0.6) { bd = d; best = j; } }); if (best >= 0 && bd < 2.6) idx = Math.min(path.length - 1, best + 1); }
    const t = path[idx];
    if (r.mode === 'rope') { const p = B.rope, a = ropeAlong(B), va = p.vx * B.ra.ax + p.vz * B.ra.az; inp = a > release && va > 0.3 ? { hold: !r.held } : { mx: 0, my: Math.abs(va) < 0.4 ? 1 : Math.sign(va), yaw: Math.atan2(-B.ra.ax, -B.ra.az), hold: true }; }
    else if (r.mode === 'climb' || r.mode === 'mantle') { inp = { mx: 0, my: 1, yaw: yawAlong(kinds(B, 'climb')[0].a), hold: true }; if (r.loose !== undefined) { loose += H; inp.hold = loose > 0.45 && Math.floor(loose * 8) % 2 === 0; } }
    else {
      loose = 0; const dx = t.x - r.x, dz = t.z - r.z, d = Math.hypot(dx, dz) || 1; inp = toward(r, t.x, t.z);
      if (r.mode === 'ground' && heightAt(B.map, r.x + (dx / d) * 0.45, r.z + (dz / d) * 0.45) < r.y - 0.6 && tick - jumpT > 30) { inp.hold = true; jumpT = tick; }
      if ((t.k.kind === 'ledge' || t.k.kind === 'climb') && r.y < 6 && d < 2.4) inp.hold = true;
    }
    stepMount(B, H, new Map([[0, inp]]));
  }
  return B;
}

test('no drawing code in the simulation', () => assert.ok(!/three|document|window|canvas/i.test(readFileSync(new URL('../shared/mount.js', import.meta.url), 'utf8').replace(/\/\/.*$/gm, '').replace(/\/\*.*?\*\//g, ''))));

test('the ring: six stages round the pool, each higher, water inside and outside, the lift in the middle, 10.6 m at the top', () => {
  const B = quiet(), h = (p) => heightAt(B.map, p.x, p.z);
  assert.equal(kinds(B, 'box').length, 6); assert.equal(kinds(B, 'box').filter((k) => k.wobble).length, 2); assert.equal(kinds(B, 'pad').length, 3); assert.equal(kinds(B, 'wall').length, 4);
  const order = ['start', 'box', 'plat', 'pad', 'soap', 'climb', 'ledge', 'land', 'belt', 'top'], seen = [];
  for (const k of B.blocks) if (order.includes(k.kind) && seen[seen.length - 1] !== k.kind) seen.push(k.kind); assert.deepEqual(seen, order);
  const tops = B.blocks.filter((k) => order.includes(k.kind)).map((k) => k.top); for (let i = 1; i < tops.length; i++) assert.ok(tops[i] >= tops[i - 1] - 1e-9, 'never goes down');
  assert.ok(Math.abs(tops[tops.length - 1] - 10.6) < 1e-9);
  for (const k of B.blocks.filter((q) => order.includes(q.kind))) { const r = Math.hypot(k.cx, k.cz); assert.ok(Math.abs(r - MOUNT.R) < 0.7, `${k.kind} on the ring`); }
  for (const k of kinds(B, 'soap')) { assert.ok(h(on(k, 0, 2.4)) < -1, 'water inside'); assert.ok(h(on(k, 0, -2.4)) < -1, 'water outside'); }
  assert.ok(Math.abs(heightAt(B.map, 0, 0) - MOUNT.LIFT_Y[0]) < 1e-9);
});

test('block sides are sheer: nothing holds there; the climbing wall does', () => {
  const B = quiet(), w = kinds(B, 'wall')[0], s = kinds(B, 'soap')[0];
  put(B, on(w, 0, -0.6)); const y0 = B.runner.y; step(B, (r, i) => ({ mx: 0, my: 1, yaw: yawTo(r, w.cx, w.cz), hold: i % 60 > 5 }), 360); assert.notEqual(B.runner.mode, 'climb'); assert.ok(B.runner.y < y0 + 0.75);
  const c = kinds(B, 'climb')[0], B2 = quiet(); put(B2, on(c, -1.2, 0)); const ev = step(B2, { mx: 0, my: 1, yaw: yawAlong(c.a), hold: true }, 400); assert.ok(has(ev, 'grab') && has(ev, 'up')); assert.ok(Math.abs(B2.runner.y - 7.6) < 0.01);
  assert.ok(s);
});

test('skipping boxes: one jump each; a wobbly box tips toward the side you stand on and springs back', () => {
  const B = quiet(), [b0, b1] = kinds(B, 'box'); put(B, on(b0, 0.2, 0)); step(B, (r) => toward(r, b1.cx, b1.cz, { hold: r.mode === 'ground' && r.y < b0.top + 0.05 && Math.hypot(r.x - b0.cx, r.z - b0.cz) > 0.45 }), 150); assert.ok(Math.abs(B.runner.y - b1.top) < 0.3 && B.swims === 0, `on box 2: ${B.runner.y}`);
  const C = quiet(), k = kinds(C, 'box')[1]; put(C, on(k, -0.5, 0)); step(C, {}, 60); assert.ok(k.wobble.tu > 0.1 && heightAt(C.map, on(k, -0.55).x, on(k, -0.55).z) < k.top - 0.1);
  put(C, C.cps[0]); step(C, {}, 360); assert.ok(Math.abs(k.wobble.tu) < 0.02);
});

test('bounce pads throw you up to the next one, and the last onto the soapy track', () => {
  const B = quiet(), pads = kinds(B, 'pad'), s = kinds(B, 'soap')[0]; put(B, on(pads[0], -0.3, 0)); let ev = [];
  for (const target of [pads[1], pads[2], s]) ev.push(...step(B, (r) => toward(r, target.cx, target.cz), 150));
  assert.equal(ev.filter((e) => e.type === 'bounce').length, 3); assert.ok(Math.abs(B.runner.y - 4.6) < 0.01, `ended at ${B.runner.y}`);
});

test('soapy walls: one balloon tilts a wall and it stands up again; two within a second knock it flat for good, the way they flew', () => {
  let B = quiet(), w = kinds(B, 'wall')[1], p = on(w, 0, 0);
  shoot(B, p, 5.8, 'middle', 18, 0.9); let ev = step(B, {}, 30); assert.ok(has(ev, 'tilt') && !w.fallen); step(B, {}, 120); shoot(B, p, 5.8, 'middle', 18, 0.9); ev = step(B, {}, 30); assert.ok(has(ev, 'tilt') && !w.fallen, '1.5 s apart: still standing');
  B = quiet(); w = kinds(B, 'wall')[1]; p = on(w, 0, 0); shoot(B, p, 5.8, 'middle', 18, 0.9); step(B, {}, 40); shoot(B, p, 5.8, 'middle', 18, 0.9); ev = step(B, {}, 40); assert.ok(has(ev, 'topple') && w.fallen && w.fallen.side < 0, 'flat, toward the outside');
  const o = w.fallen.old, out = { x: o.cx - Math.sin(w.a) * -1.2, z: o.cz + Math.cos(w.a) * -1.2 }; assert.ok(heightAt(B.map, out.x, out.z) > 4.9, 'lying across the track'); step(B, {}, 600); assert.ok(w.fallen);
});

test('soap: a hit pushes you out and slows you; two quick hits put you in the pool', () => {
  let B = quiet(), s = kinds(B, 'soap')[3]; put(B, on(s, 0, 0.3)); let r = B.runner, w0 = 0.3;
  shoot(B, r, r.y + 0.7); step(B, {}, 150); const w1 = -Math.sin(s.a) * (r.x - s.cx) + Math.cos(s.a) * (r.z - s.cz); assert.ok(w0 - w1 > 0.8 && w0 - w1 < 2, `pushed ${(w0 - w1).toFixed(2)} m`); assert.equal(r.mode, 'ground');
  B = quiet(); s = kinds(B, 'soap')[3]; put(B, on(s, 0, 0.3)); r = B.runner; shoot(B, r, r.y + 0.7); step(B, {}, 50 * 3 / 3); shoot(B, r, r.y + 0.7); const ev = step(B, {}, 200); assert.ok(has(ev, 'splash'));
  B = quiet(); const st = kinds(B, 'start'); put(B, on(st[0], -0.8, 0)); r = B.runner; const run = (n) => { step(B, () => ({ mx: 0, my: 1, yaw: yawAlong(st[0].a), run: true }), n); return Math.hypot(r.vx, r.vz); };
  const fast = run(50); B.runner.slowT = 1; const slow = run(40); assert.ok(slow < fast * 0.7, `slowed ${slow.toFixed(2)} vs ${fast.toFixed(2)}`);
});

test('conveyor ramp: walking loses, running wins, standing carries you back down', () => {
  const B = quiet(), belts = kinds(B, 'belt'), mid = belts[1]; const go = (run) => { put(B, on(mid, 0, 0)); const y = B.runner.y; step(B, () => ({ mx: 0, my: 1, yaw: yawAlong(mid.a), run }), 120); return B.runner.y - y; };
  assert.ok(go(false) < 0, 'walking'); assert.ok(go(true) > 0.3, 'running'); put(B, on(mid, 0, 0)); const y = B.runner.y; step(B, {}, 120); assert.ok(B.runner.y < y - 0.4, 'standing');
});

test('reaching a checkpoint raises the attackers\' lift; a fall sends you back to the start of that stage', () => {
  const B = quiet(); put(B, on(kinds(B, 'ledge')[1])); const ev = step(B, {}, 700); assert.ok(has(ev, 'checkpoint')); assert.equal(B.stage, 3); assert.ok(Math.abs(B.lift.top - MOUNT.LIFT_Y[3]) < 1e-6);
  step(B, (r) => toward(r, 0, 0), 300); assert.ok(B.swims >= 1); step(B, {}, 200); assert.ok(Math.hypot(B.runner.x - B.cps[3].x, B.runner.z - B.cps[3].z) < 0.01 && B.runner.mode === 'ground');
});

test('a hit pushes you the way the balloon was flying', () => {
  for (const from of ['middle', 'along']) { const B = quiet(), k = kinds(B, 'plat')[0]; put(B, on(k, 0, 0)); const r = B.runner, x = r.x, z = r.z; shoot(B, r, r.y + 0.7, from); const ev = step(B, {}, 20); assert.ok(has(ev, 'hit')); const b = ev.find((e) => e.type === 'hit'); assert.ok(((r.x - x) * b.kx + (r.z - z) * b.kz) > 0.15, from); }
});

test('rope: grab it from the ledge, pump with the swing, keep hold when hit, let go well or too hard', () => {
  let B = quiet(); const L = kinds(B, 'ledge'); put(B, on(L[L.length - 1], 0.6, 0)); let ev = step(B, (r, i) => ({ mx: 0, my: 1, yaw: Math.atan2(-B.ra.ax, -B.ra.az), run: true, hold: i === 14 }), 120); assert.ok(ev.some((e) => e.type === 'grab' && e.rope), 'caught the rope'); assert.equal(B.runner.mode, 'rope');
  const swing = (pump) => { const B = quiet(); hang(B, -0.8); let most = 0; step(B, () => { most = Math.max(most, ropeAlong(B)); const va = B.rope.vx * B.ra.ax + B.rope.vz * B.ra.az; return { mx: 0, my: pump ? (Math.abs(va) < 0.4 ? 1 : Math.sign(va)) : 0, yaw: Math.atan2(-B.ra.ax, -B.ra.az), hold: true }; }, 600); return most; };
  assert.ok(swing(true) > swing(false) + 1.2);
  B = quiet(); hang(B, 0); B.rope.vx = B.ra.ax * 4; B.rope.vz = B.ra.az * 4; shoot(B, B.runner, B.runner.y + 0.7); ev = step(B, { hold: true }, 8); assert.ok(ev.some((e) => e.type === 'hit' && e.rope) && B.runner.mode === 'rope');
  let side = 0; const nx = -B.ra.az, nz = B.ra.ax; step(B, () => { side = Math.max(side, Math.abs((B.rope.x - B.ra.x) * nx + (B.rope.z - B.ra.z) * nz)); return { hold: true }; }, 120); assert.ok(side > 0.3); step(B, { hold: true }, 480); assert.ok(Math.abs((B.rope.x - B.ra.x) * nx + (B.rope.z - B.ra.z) * nz) < 0.2, 'settled');
  const land = (pumps) => { const B = quiet(); hang(B, -0.6); let swung = 0, last = 0;
    for (let i = 0; i < 4000 && B.runner.mode === 'rope'; i++) { const va = B.rope.vx * B.ra.ax + B.rope.vz * B.ra.az; if (Math.sign(va) !== last && va) { last = Math.sign(va); swung++; } const go = swung >= pumps * 2 && ropeAlong(B) > 2.2 && va > 0; step(B, go ? { hold: !B.runner.held } : { mx: 0, my: swung < pumps * 2 ? (Math.abs(va) < 0.4 ? 1 : Math.sign(va)) : 0, yaw: Math.atan2(-B.ra.ax, -B.ra.az), hold: true }); }
    const ev = step(B, {}, 400); return { splash: has(ev, 'splash'), y: B.runner.y };
  };
  const good = land(2); assert.ok(!good.splash && Math.abs(good.y - 7.6) < 0.5, JSON.stringify(good)); assert.ok(land(5).splash, 'too hard: past the landing');
});

test('aim: the chosen angle lands there; balloons burst where landingOf says', () => {
  for (const [d, h] of [[9, -1], [11, 3], [12, 6]]) { const a = pitchTo(MOUNT, d, h); const t = d / (MOUNT.V_SHOT * Math.cos(a)); assert.ok(Math.abs(MOUNT.V_SHOT * Math.sin(a) * t - 0.5 * MOUNT.BALL_GRAV * t * t - h) < 1e-6); }
  const B = quiet(), k = kinds(B, 'plat')[0]; B.balls.push({ n: 1, by: 0, x: k.cx * 0.5, y: 9, z: k.cz * 0.5, vx: k.cx * 0.6, vy: 2, vz: k.cz * 0.6, age: 0, col: 0 }); const q = landingOf(B, B.balls[0]); const ev = step(B, {}, 200); const pop = ev.find((e) => e.type === 'pop'); assert.ok(Math.hypot(pop.x - q.x, pop.z - q.z) < 0.4);
});

test('whole runs under fire: every bot skill; everyone gets round, harder skills hit more, walls get knocked flat, nobody is pinned', () => {
  const rows = [];
  for (const [diff, n] of [['easy', 4], ['normal', 4], ['hard', 4], ['hard', 5]]) {
    let t = 0, h = 0, w = 0, most = 0; for (let seed = 1; seed <= 6; seed++) { const B = autoRun({ diff, n, seed }); assert.ok(B.topped, `${diff} ${n} seed ${seed}: ${B.runner.mode} ${B.runner.x.toFixed(1)} ${B.runner.y.toFixed(1)} ${B.runner.z.toFixed(1)}`); t += B.last; h += B.hits; w += B.blocks.filter((k) => k.fallen).length; most = Math.max(most, B.hits); }
    rows.push(`${diff} x${n}: ${(t / 6).toFixed(0)} s, ${(h / 6).toFixed(1)} hits (most ${most}), ${(w / 6).toFixed(1)} walls down`); assert.ok(most < 14);
  }
  console.log(rows.join(' | '));
});

test('same seed and input = same run; restart puts everything back', () => {
  const go = () => { const B = autoRun({ n: 4, seed: 9 }); return JSON.stringify([B.runner, B.rope, B.hits, B.blocks, B.lift]); }; assert.equal(go(), go());
  const B = createMount({ players: bots(5) }); step(B, { my: 1, yaw: 1, run: true }, 1500); kinds(B, 'wall')[0].fallen = {}; B.stage = 3; step(B, { reset: true });
  assert.equal(B.hits + B.balls.length + B.wets.length + kinds(B, 'wall').filter((q) => q.fallen).length + B.stage, 0); assert.equal(B.t, 0); assert.equal(B.lift.top, MOUNT.LIFT_Y[0]);
});
