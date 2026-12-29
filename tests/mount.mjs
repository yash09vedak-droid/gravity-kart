// Short climb ring (v1.76.0, shared/mount.js): the course runs round the pool and rises; the attackers' lift in the middle rises at each
// checkpoint. Layout, sheer block sides, skipping boxes (two wobble), bounce pads, the soapy track (fixed walls that shield you; v1.83.0 a hit is
// a real collision: away from the touch point, added to the runner's own speed), the climbing wall,
// the rope swing along the ring, the wide conveyor with bars to jump, checkpoints and the lift, and whole runs under fire.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MOUNT, createMount, stepMount, pitchTo, landingOf, ropeAlong, barAt, pushDir } from '../shared/mount.js';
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
  const path = B.blocks.filter((k) => !['wall', 'lift'].includes(k.kind)).flatMap((k) => k.belt ? Array.from({ length: 12 }, (_, i) => ({ k, ...on(k, -10 + 2 * i) })) : [{ k, ...on(k, 0, k.soap ? inner : 0) }]), belt = kinds(B, 'belt')[0], tall = (p) => heightAt(B.map, p.x, p.z); let idx = 1, jumpT = -99, loose = 0;
  for (let tick = 0; tick < maxT * 120 && !B.topped; tick++) {
    const r = B.runner; let inp = {};
    while (idx < path.length - 1 && Math.hypot(path[idx].x - r.x, path[idx].z - r.z) < 0.9 && Math.abs(r.y - tall(path[idx])) < 1.2) idx++;
    if (r.mode === 'ground' && tick % 30 === 0) { let best = -1, bd = 9; path.forEach((p, j) => { const d = Math.hypot(p.x - r.x, p.z - r.z); if (d < bd && Math.abs(r.y - heightAt(B.map, p.x, p.z)) < 0.6) { bd = d; best = j; } }); if (best >= 0 && bd < 2.6) idx = Math.min(path.length - 1, best + 1); }
    const t = path[idx];
    if (r.mode === 'rope') { const p = B.rope, a = ropeAlong(B), va = p.vx * B.ra.ax + p.vz * B.ra.az; inp = a > release && va > 0.3 ? { hold: !r.held } : { mx: 0, my: Math.abs(va) < 0.4 ? 1 : Math.sign(va), yaw: Math.atan2(-B.ra.ax, -B.ra.az), hold: true }; }
    else if (r.mode === 'climb' || r.mode === 'mantle') { inp = { mx: 0, my: 1, yaw: yawAlong(kinds(B, 'climb')[0].a), hold: true }; if (r.loose !== undefined) { loose += H; inp.hold = loose > 0.45 && Math.floor(loose * 8) % 2 === 0; } }
    else {
      loose = 0; const dx = t.x - r.x, dz = t.z - r.z, d = Math.hypot(dx, dz) || 1; inp = toward(r, t.x, t.z);
      if (r.mode === 'ground' && heightAt(B.map, r.x + (dx / d) * 0.35, r.z + (dz / d) * 0.35) < r.y - 0.6 && tick - jumpT > 30) { inp.hold = true; jumpT = tick; }
      if ((t.k.kind === 'ledge' || t.k.kind === 'climb') && r.y < 6 && d < 2.4) inp.hold = true;
      if (r.mode === 'ground' && B.stage >= 4 && r.y > 7.55 && tick - jumpT > 30) { const u = (r.x - belt.cx) * Math.cos(belt.a) + (r.z - belt.cz) * Math.sin(belt.a); for (let q = 0; q < MOUNT.BARS; q++) { const g = barAt(B, q) - u; if (g > 0 && g < 1.45 && Math.abs(u) < belt.hu + 0.5) { inp.hold = true; jumpT = tick; } } } // jump the bars
    }
    stepMount(B, H, new Map([[0, inp]]));
  }
  return B;
}

test('no drawing code in the simulation', () => assert.ok(!/three|document|window|canvas/i.test(readFileSync(new URL('../shared/mount.js', import.meta.url), 'utf8').replace(/\/\/.*$/gm, '').replace(/\/\*.*?\*\//g, ''))));

test('the ring: six stages round the pool, each higher, water inside and outside, the lift in the middle, 10.6 m at the top', () => {
  const B = quiet(), h = (p) => heightAt(B.map, p.x, p.z);
  assert.equal(kinds(B, 'box').length, 7); assert.equal(kinds(B, 'box').filter((k) => k.wobble).length, 4); assert.equal(kinds(B, 'pad').length, 5); assert.equal(kinds(B, 'wall').length, 6);
  const side = kinds(B, 'pad').map((k) => Math.sign(Math.hypot(k.cx, k.cz) - MOUNT.R)); for (let i = 1; i < 5; i++) assert.equal(side[i], -side[i - 1], 'pads zigzag');
  const wall = kinds(B, 'wall')[0], soap = kinds(B, 'soap'); assert.ok(Math.abs(wall.hu * 2 - 2.6 / 3) < 0.01 && Math.abs(wall.top - wall.base - 1.8) < 1e-9, 'a third as wide, as tall as before'); assert.ok(soap.length * 2 * (soap[0].hu - 0.12) > 29.9, '30 m of soap');
  const belt = kinds(B, 'belt')[0]; assert.ok(belt.hu * 2 === 24 && belt.hw * 2 === 8.4, 'three times as long and as wide');
  const order = ['start', 'box', 'plat', 'pad', 'soap', 'climb', 'ledge', 'land', 'belt', 'top'], seen = [];
  for (const k of B.blocks) if (order.includes(k.kind) && seen[seen.length - 1] !== k.kind) seen.push(k.kind); assert.deepEqual(seen, order);
  const tops = B.blocks.filter((k) => order.includes(k.kind)).map((k) => k.top); for (let i = 1; i < tops.length; i++) assert.ok(tops[i] >= tops[i - 1] - 1e-9, 'never goes down');
  assert.ok(Math.abs(tops[tops.length - 1] - 10.6) < 1e-9);
  for (const k of B.blocks.filter((q) => order.includes(q.kind) && q.hw < 3)) { const r = Math.hypot(k.cx, k.cz); assert.ok(Math.abs(r - MOUNT.R) < 0.85, `${k.kind} on the ring`); }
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
  const B = quiet(), [b0, b1] = kinds(B, 'box'); put(B, on(b0, 0.2, 0)); step(B, (r) => toward(r, b1.cx, b1.cz, { hold: r.mode === 'ground' && r.y < b0.top + 0.05 && Math.hypot(r.x - b0.cx, r.z - b0.cz) > 0.35 }), 150); assert.ok(Math.abs(B.runner.y - b1.top) < 0.3 && B.swims === 0, `on box 2: ${B.runner.y}`);
  const C = quiet(), k = kinds(C, 'box')[1]; put(C, on(k, -0.4, 0)); step(C, {}, 60); assert.ok(k.wobble.tu > 0.05 && heightAt(C.map, on(k, -0.5).x, on(k, -0.5).z) < k.top - 0.03);
  put(C, C.cps[0]); step(C, {}, 360); assert.ok(Math.abs(k.wobble.tu) < 0.02);
});

test('bounce pads throw you up to the next one, and the last onto the soapy track', () => {
  const B = quiet(), pads = kinds(B, 'pad'), s = kinds(B, 'soap')[0]; put(B, on(pads[0], -0.3, 0)); let ev = [];
  for (const target of [...pads.slice(1), s]) for (let i = 0; i < 160; i++) { const e = step(B, (r) => toward(r, target.cx, target.cz)); ev.push(...e); if (i > 5 && e.some((q) => q.type === 'land')) break; }
  assert.equal(ev.filter((e) => e.type === 'bounce').length, 5); assert.ok(Math.abs(B.runner.y - 4.6) < 0.01, `ended at ${B.runner.y}`);
});

test('soapy walls never fall: any number of balloons burst on them, and the runner behind one is safe', () => {
  const B = quiet(), w = kinds(B, 'wall')[1], p = on(w, 0, 0), before = JSON.stringify(w); let n = 0; put(B, on(w, 0, -0.75)); const hits = B.hits;
  for (let i = 0; i < 6; i++) { shoot(B, p, 5.4, 'middle', 18, 1.2); n += step(B, {}, 20).filter((e) => e.type === 'block').length; } assert.equal(n, 6); assert.equal(JSON.stringify(w), before); assert.equal(B.hits, hits, 'shielded');
});

// one balloon at a runner on the soap. from = where the balloon comes from (along, across), off = how far off centre it passes, v0 = the runner's speed along the track
function smack({ along = 0, across = 0, off = 0, v0 = 3.4, speed = 6.5 }) {
  const B = quiet(), k = kinds(B, 'soap')[4], c = Math.cos(k.a), s = Math.sin(k.a), r = B.runner; put(B, on(k)); r.vx = c * v0; r.vz = s * v0; r.held = false;
  const l = Math.hypot(along, across), da = -along / l, dw = -across / l, u0 = (along / l) * 0.75 + -dw * off, w0 = (across / l) * 0.75 + da * off; // starts just clear of the runner
  B.balls.push({ n: 1, by: 0, x: r.x + c * u0 - s * w0, z: r.z + s * u0 + c * w0, y: r.y + 0.7, vx: (da * speed) * c - (dw * speed) * s, vz: (da * speed) * s + (dw * speed) * c, vy: 0, age: 0, col: 0 });
  let hit = null; for (let i = 0; i < 40 && !hit; i++) hit = step(B, {}).find((e) => e.type === 'hit'); assert.ok(hit); return { u: r.vx * c + r.vz * s, w: -r.vx * s + r.vz * c, kx: hit.kx * c + hit.kz * s, kw: -hit.kx * s + hit.kz * c };
}
test('v1.83.0 the hit rule: square to the touch point, added to the runner\'s own momentum', () => {
  const side = smack({ across: 1 }); assert.ok(side.w < -2.5 && side.u > 2.5, `from the side: sideways ${side.w.toFixed(1)}, still going ${side.u.toFixed(1)}`); // flies off diagonally
  const front = smack({ along: 1 }); assert.ok(front.u < 0 && front.u > -2.5 && Math.abs(front.w) < 0.3, `from the front: ${front.u.toFixed(1)}`); // stopped dead, slides back a little
  const back = smack({ along: -1 }); assert.ok(back.u > 3.5, `from behind: ${back.u.toFixed(1)}`);
  const corner = smack({ across: 1, off: 0.25, v0: 0 }); assert.ok(corner.kx < -0.3 !== corner.kx > 0.3 && corner.kw < -0.3, 'off centre: the push follows the touch point, not the flight'); const other = smack({ across: 1, off: -0.25, v0: 0 }); assert.ok(corner.kx * other.kx < 0);
  assert.ok(Math.abs(smack({ across: 1, speed: 9, v0: 0 }).w) > Math.abs(smack({ across: 1, speed: 5, v0: 0 }).w) + 1, 'a faster balloon pushes harder');
  const d = pushDir({ x: 0.3, y: 1, z: 0.4, vx: -5, vy: 0, vz: 0 }, { x: 0, z: 0, vx: 0, vz: 0 }, 1, 0.5); assert.ok(Math.abs(d.kx + 0.6) < 1e-6 && Math.abs(d.kz + 0.8) < 1e-6);
});

test('soap: slow to get going and to stop; a balloon passes over a dive', () => {
  const B = quiet(), k = kinds(B, 'soap')[1], r = B.runner; put(B, on(k)); step(B, () => ({ mx: 0, my: 1, yaw: yawAlong(k.a), run: true }), 60); const v = Math.hypot(r.vx, r.vz); assert.ok(v > 0.8 && v < 1.6, `after half a second ${v.toFixed(2)} m/s`);
  const go = (dive) => { const B = quiet(), q = kinds(B, 'soap')[4], r = B.runner; put(B, on(q), { dive: dive ? 2 : 0, diveT: 1 }); shoot(B, r, r.y + 1.15, 'middle', 9, 0.8); return has(step(B, {}, 25), 'hit'); }; assert.ok(go(false)); assert.ok(!go(true));
});

test('conveyor: walking loses, running wins, standing carries you back; the bars ride down with it: jump them or trip', () => {
  const B = quiet(), k = kinds(B, 'belt')[0]; const go = (run) => { B.clock = 0; B.runner.barT = 9; put(B, on(k)); const y = B.runner.y; step(B, () => ({ mx: 0, my: 1, yaw: yawAlong(k.a), run }), 120); return B.runner.y - y; };
  assert.ok(go(false) < 0, 'walking'); assert.ok(go(true) > 0.15, 'running'); B.runner.barT = 9; put(B, on(k)); const y = B.runner.y; step(B, {}, 120); assert.ok(B.runner.y < y - 0.18, 'standing');
  const u0 = barAt(B, 0); step(B, {}, 60); const moved = u0 - barAt(B, 0); assert.ok(Math.abs(moved - MOUNT.BELT / 2) < 1e-6 || moved < -20, 'they move with the belt');
  const near = Array.from({ length: MOUNT.BARS }, (_, n) => barAt(B, n)).find((u) => Math.abs(u) < 5); const run = (jumpAt) => { const C = quiet(); C.clock = B.clock; put(C, on(k, near - 2.6)); return step(C, (r) => { const u = (r.x - k.cx) * Math.cos(k.a) + (r.z - k.cz) * Math.sin(k.a), g = Math.min(...Array.from({ length: MOUNT.BARS }, (_, n) => barAt(C, n) - u).filter((v) => v > -0.2)); return { mx: 0, my: 1, yaw: yawAlong(k.a), run: true, hold: g < jumpAt && g > 0 }; }, 120); };
  const trip = run(-1), good = run(1.4), early = run(3); assert.ok(has(trip, 'bar')); assert.ok(!has(good, 'bar'), 'jumped it'); assert.ok(early);
});

test('reaching a checkpoint raises the attackers\' lift; a fall sends you back to the start of that stage', () => {
  const B = quiet(); put(B, on(kinds(B, 'ledge')[1])); const ev = step(B, {}, 700); assert.ok(has(ev, 'checkpoint')); assert.equal(B.stage, 3); assert.ok(Math.abs(B.lift.top - MOUNT.LIFT_Y[3]) < 1e-6);
  step(B, (r) => toward(r, 0, 0), 300); assert.ok(B.swims >= 1); step(B, {}, 200); assert.ok(Math.hypot(B.runner.x - B.cps[3].x, B.runner.z - B.cps[3].z) < 0.01 && B.runner.mode === 'ground');
});

test('a balloon that hits you square pushes you the way it was flying', () => {
  for (const from of ['middle', 'along']) { const B = quiet(), k = kinds(B, 'plat')[0]; put(B, on(k, 0, 0)); const r = B.runner, x = r.x, z = r.z; shoot(B, r, r.y + 0.7, from); const ev = step(B, {}, 20); assert.ok(has(ev, 'hit')); const b = ev.find((e) => e.type === 'hit'); assert.ok(((r.x - x) * b.kx + (r.z - z) * b.kz) > 0.15, from); }
});

test('rope: grab it from the ledge, pump with the swing, keep hold when hit, let go well', () => {
  let B = quiet(); const L = kinds(B, 'ledge'); put(B, on(L[L.length - 1], 0.6, 0)); let ev = step(B, (r, i) => ({ mx: 0, my: 1, yaw: Math.atan2(-B.ra.ax, -B.ra.az), run: true, hold: i === 14 }), 120); assert.ok(ev.some((e) => e.type === 'grab' && e.rope), 'caught the rope'); assert.equal(B.runner.mode, 'rope');
  const swing = (pump) => { const B = quiet(); hang(B, -0.8); let most = 0; step(B, () => { most = Math.max(most, ropeAlong(B)); const va = B.rope.vx * B.ra.ax + B.rope.vz * B.ra.az; return { mx: 0, my: pump ? (Math.abs(va) < 0.4 ? 1 : Math.sign(va)) : 0, yaw: Math.atan2(-B.ra.ax, -B.ra.az), hold: true }; }, 600); return most; };
  assert.ok(swing(true) > swing(false) + 1.2);
  B = quiet(); hang(B, 0); B.rope.vx = B.ra.ax * 4; B.rope.vz = B.ra.az * 4; shoot(B, B.runner, B.runner.y + 0.7); ev = step(B, { hold: true }, 8); assert.ok(ev.some((e) => e.type === 'hit' && e.rope) && B.runner.mode === 'rope');
  let side = 0; const nx = -B.ra.az, nz = B.ra.ax; step(B, () => { side = Math.max(side, Math.abs((B.rope.x - B.ra.x) * nx + (B.rope.z - B.ra.z) * nz)); return { hold: true }; }, 120); assert.ok(side > 0.3); step(B, { hold: true }, 480); assert.ok(Math.abs((B.rope.x - B.ra.x) * nx + (B.rope.z - B.ra.z) * nz) < 0.2, 'settled');
  const land = (pumps) => { const B = quiet(); hang(B, -0.6); let swung = 0, last = 0;
    for (let i = 0; i < 4000 && B.runner.mode === 'rope'; i++) { const va = B.rope.vx * B.ra.ax + B.rope.vz * B.ra.az; if (Math.sign(va) !== last && va) { last = Math.sign(va); swung++; } const go = swung >= pumps * 2 && ropeAlong(B) > 2.2 && va > 0; step(B, go ? { hold: !B.runner.held } : { mx: 0, my: swung < pumps * 2 ? (Math.abs(va) < 0.4 ? 1 : Math.sign(va)) : 0, yaw: Math.atan2(-B.ra.ax, -B.ra.az), hold: true }); }
    const ev = step(B, {}, 400); return { splash: has(ev, 'splash'), y: B.runner.y };
  };
  const good = land(2); assert.ok(!good.splash && Math.abs(good.y - 7.6) < 0.5, JSON.stringify(good));
});

test('aim: the chosen angle lands there; balloons burst where landingOf says', () => {
  for (const [d, h] of [[9, -1], [11, 3], [12, 6]]) { const a = pitchTo(MOUNT, d, h); const t = d / (MOUNT.V_SHOT * Math.cos(a)); assert.ok(Math.abs(MOUNT.V_SHOT * Math.sin(a) * t - 0.5 * MOUNT.BALL_GRAV * t * t - h) < 1e-6); }
  const B = quiet(), k = kinds(B, 'plat')[0]; B.balls.push({ n: 1, by: 0, x: k.cx * 0.5, y: 9, z: k.cz * 0.5, vx: k.cx * 0.6, vy: 2, vz: k.cz * 0.6, age: 0, col: 0 }); const q = landingOf(B, B.balls[0]); const ev = step(B, {}, 200); const pop = ev.find((e) => e.type === 'pop'); assert.ok(Math.hypot(pop.x - q.x, pop.z - q.z) < 0.4);
});

test('whole runs under fire: every bot skill; everyone gets round, nobody is pinned', () => {
  const rows = [];
  for (const [diff, n] of [['easy', 4], ['normal', 4], ['hard', 4], ['hard', 5]]) {
    let t = 0, h = 0, most = 0; for (let seed = 1; seed <= 6; seed++) { const B = autoRun({ diff, n, seed }); assert.ok(B.topped, `${diff} ${n} seed ${seed}: ${B.runner.mode} ${B.runner.x.toFixed(1)} ${B.runner.y.toFixed(1)} ${B.runner.z.toFixed(1)}`); t += B.last; h += B.hits; most = Math.max(most, B.hits); }
    rows.push(`${diff} x${n}: ${(t / 6).toFixed(0)} s, ${(h / 6).toFixed(1)} hits (most ${most})`); assert.ok(most < 30);
  }
  console.log(rows.join(' | '));
});

test('same seed and input = same run; restart puts everything back', () => {
  const go = () => { const B = autoRun({ n: 4, seed: 9 }); return JSON.stringify([B.runner, B.rope, B.hits, B.blocks, B.lift]); }; assert.equal(go(), go());
  const B = createMount({ players: bots(5) }); step(B, { my: 1, yaw: 1, run: true }, 1500); B.stage = 3; step(B, { reset: true });
  assert.equal(B.hits + B.balls.length + B.wets.length + B.stage, 0); assert.equal(B.t, 0); assert.equal(B.lift.top, MOUNT.LIFT_Y[0]);
});
