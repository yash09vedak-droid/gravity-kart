// Dunk Dash course 3, Short climb (v1.76.0): the ring. The course runs round the outside of the pool and rises as you go; the attackers
// stand on a lift in the middle that rises each time the runner reaches a checkpoint (Yash, 22 Dec). Six stages, 10 m up:
//   1 skipping foam boxes (7 small ones, four wobble)  2 bounce pads (5, zigzag)  3 the soapy track (30 m, 6 fixed walls that work as
//   shields; a hit pushes you away from the point where the balloon touched you)  4 the climbing wall  5 the rope swing
//   6 the backward conveyor (24 x 8.4 m, straight) with foam bars riding down it that you jump, then the top.
// v1.83.0 (Yash, 29 Dec): tougher boxes, 5 pads, longer and slipperier soap, fixed narrow walls, the new hit rule, the big conveyor.
// Plan: docs/dunk-dash-plan-short-long.md. Pure simulation (no drawing), seeded, 120 Hz. The free runner is shared/hill.js (moveFree);
// the blocks give its ground heights directly (map.fn). Blocks are boxes turned to follow the ring: centre (cx, cz), heading a (their
// length runs along (cos a, sin a)), half length hu, half width hw.
import { makeRng } from './core.js';
import { BRIDGE, DIFFICULTY } from './bridge.js';
import { HILL, heightAt, newRunner, moveFree, knock } from './hill.js';

const tan = (deg) => Math.tan((deg * Math.PI) / 180), clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp3 = (a, b, t) => a + (b - a) * t;
export const MOUNT = {
  ...HILL, N: 232, CELL: 0.25, SLOPE_E: 0.03, REST_T: 1e9, // a 58 m world; slopes measured over 3 cm (block edges are sharp); no "last flat spot": a fall sends you back to your stage
  H1: 10.6, R: 20, A0: (100 * Math.PI) / 180, WATER: -2, WALL_DEG: 70,                      // the ring: radius of its middle line, where it starts (angle)
  BOUNCE_H: 2.3, BOUNCE_PUSH: 3.2,                                                         // bounce pads: how high above the pad they throw you, push along the ring
  WOBBLE_K: 10, WOBBLE_DAMP: 3, WOBBLE_PUSH: 7, WOBBLE_KICK: 0.12, WOBBLE_MAX: 0.5, WOBBLE_DRIFT: 1.3,
  WALL_H: 1.8, WALL_HU: 0.435, WALLS: 6, SOAP_L: 30,                                       // soapy track: fixed walls (height, half width as the shooters see them, how many), length
  SOAP: 0.14, HIT_SHARE: 0.5, HIT_MIN: 1.2, HIT_MAX: 5, SOAP_IMMUNE: 0.3, HIT_SLOW: 0.55, HIT_SLOW_T: 1.2,                                             // soapy floor: grip left; v1.83.0 a hit is a real collision: this share of the speed at which balloon and runner close in on each other is added to the runner's own speed, square to the touch point (at least, at most m/s); after a hit you run this much slower for this long
  BELT: 1.7,                                                                               // the conveyor ramp runs downhill this fast (walking can't beat it: you have to run)
  BELT_L: 24, BELT_HW: 4.2, BARS: 5, BAR_H: 0.42, BAR_R: 0.2, BAR_PUSH: 2.6, BAR_STUN: 0.35, BAR_COOL: 0.9, // the conveyor's length and half width; foam bars across it: how many, height, half thickness; tripping: push down the ramp, stun, time before the next bar counts
  LIFT_R: 8, LIFT_V: 1.1, LIFT_Y: [0.8, 1.8, 3.6, 6, 6.6, 8.6],                         // the attackers' lift: radius, speed, height at each checkpoint (and at the top)
  GUN_R: 7, GUN_TURN: 0.6, GUN_OFF: [0, -0.55, 0.55, -1.05, 1.05],                       // shooters on the lift: how far out, how fast they walk round (rad/s), where they stand compared with the runner
  ROPE: { L: 4.4, HANG: 1.7, REACH: 0.85, PUMP: 1.4, DAMP: 0.05, IDLE_DAMP: 0.7, SIDE_DAMP: 1.4, SIDE_K: 1.5, MAX: 1.25, LET_GO_VY: 1, HIT_KEEP: 0.67, KICK: 2.2, COOL: 0.5, UP: 6 },
  POOL_HALF: 30, POOL_L: 52, CZ: -26,                                                      // the pool round it (for drawing)
  MUZZLE: 1.5, V_SHOT: BRIDGE.V_SHOT, BALL_GRAV: BRIDGE.BALL_GRAV, BALL_R: BRIDGE.BALL_R, BALL_LIFE: BRIDGE.BALL_LIFE, PITCH_MIN: BRIDGE.PITCH_MIN, PITCH_MAX: 1.45,
  PULL_TIME: 0.7, RELOAD: 0.7, WAIT: [0.3, 1.6], FIRST: 1.2, BREATHE: 0.4,                 // v1.76.0: much more fire; only a short pause after a hit
  STREAK_T: 10, STREAK_CALM: 0.7, HIT_IMMUNE: 1, KICK: 3.2, WET_R: 1.3, WET_T: 4,          // hit again and again: the shooters wait longer; how hard a hit swings the rope
};

// ---------- the ring ----------
// lay the stages out along the middle line; s = metres along it from the start
export function makeBlocks(S = MOUNT) {
  const out = [], R = S.R; let s = 0;
  const at = (s0, dr = 0) => { const t = S.A0 + s0 / R; return { x: Math.cos(t) * (R + dr), z: Math.sin(t) * (R + dr), a: t + Math.PI / 2 }; };
  const box = (kind, len, hw, top, more = {}, dr = 0, cp) => { const p = at(s + len / 2, dr); const k = { kind, cx: p.x, cz: p.z, a: p.a, hu: len / 2 + 0.12, hw, top, cp, s0: s, ...more }; out.push(k); s += len; return k; };
  const strip = (kind, len, hw, y0, y1, more = {}, cp) => { const n = Math.max(1, Math.ceil(len / 2.4)), l = len / n; for (let i = 0; i < n; i++) { const a = y0 + ((y1 - y0) * i) / n, b = y0 + ((y1 - y0) * (i + 1)) / n; box(kind, l, hw, Math.max(a, b), a === b ? more : { ...more, slope: { u0: -l / 2, u1: l / 2, y0: a, y1: b } }, 0, cp); } };
  const gap = (len) => { s += len; };
  strip('start', 4, 2, 0.6, 0.6, {}, 0); gap(1.4);
  for (let i = 0; i < 7; i++) { box('box', 1, 0.5, 0.85 + 0.25 * i, i % 2 || i === 4 ? { wobble: { tu: 0, tw: 0, wu: 0, ww: 0 } } : {}, [0.5, -0.5, 0.5, -0.5, 0.4, -0.5, 0][i], 0); if (i < 6) gap(1.5); }
  gap(1.3); strip('plat', 2.5, 1.6, 2.4, 2.4, {}, 1); gap(0.9);
  for (let i = 0; i < 5; i++) { const p = at(s + 0.8, i % 2 ? 0.8 : -0.8); out.push({ kind: 'pad', disc: 0.8, cx: p.x, cz: p.z, a: p.a, hu: 0.8, hw: 0.8, top: 2.8 + 0.35 * i, cp: 1, s0: s }); s += 1.6; gap(i < 4 ? 1.5 : 1.3); }
  const soap0 = s; strip('soap', S.SOAP_L, 1.6, 4.6, 4.6, { soap: true }, 2);
  for (let i = 0; i < S.WALLS; i++) { const p = at(soap0 + 3.2 + 4.7 * i, -1.25); out.push({ kind: 'wall', cx: p.x, cz: p.z, a: p.a, hu: S.WALL_HU, hw: 0.25, top: 4.6 + S.WALL_H, base: 4.6, cp: 2, s0: soap0 }); }
  const wall = 3 / tan(S.WALL_DEG); box('climb', wall, 1.4, 7.6, { slope: { u0: -wall / 2, u1: wall / 2 - 0.15, y0: 4.6, y1: 7.6 } }, 0, 2); out[out.length - 1].hu = wall / 2; // (it tops out just before the ledge's overlap)
  strip('ledge', 3, 1.6, 7.6, 7.6, {}, 3);
  const r0 = s; gap(4.4); const rp = at(r0 + 2.2); const rope = { x: rp.x, y: 7.6 + S.ROPE.UP, z: rp.z, ax: Math.cos(rp.a), az: Math.sin(rp.a) };
  strip('land', 3.2, 1.8, 7.6, 7.6, {}, 4);
  // the conveyor cuts straight across the ring (a chord), with a deck in front of it and the top behind it, all in one line
  const span = 2 * Math.asin(S.BELT_L / 2 / R), t0 = S.A0 + s / R, p0 = at(s), p1 = { x: Math.cos(t0 + span) * R, z: Math.sin(t0 + span) * R }, a = Math.atan2(p1.z - p0.z, p1.x - p0.x), ca = Math.cos(a), sa = Math.sin(a);
  const line = (kind, u0, u1, top, cp, more = {}) => out.push({ kind, cx: p0.x + ca * (u0 + u1) / 2, cz: p0.z + sa * (u0 + u1) / 2, a, hu: (u1 - u0) / 2, hw: S.BELT_HW, top, cp, s0: s, ...more });
  line('land', -1.3, 0.05, 7.6, 4); line('belt', 0, S.BELT_L, 10.6, 4, { belt: true, slope: { u0: -S.BELT_L / 2, u1: S.BELT_L / 2, y0: 7.6, y1: 10.6 } }); line('top', S.BELT_L - 0.05, S.BELT_L + 4, 10.6, 5);
  return { blocks: out, rope, length: s + span * R + 4 };
}
// where foam bar n is on the conveyor now: metres along it from its middle (they ride down and start again at the top)
export function barAt(B, n) { const S = B.cfg, L = S.BELT_L, d = (B.clock * S.BELT + (n * L) / S.BARS) % L; return L / 2 - d; }
// height of one block at (x, z), or -Infinity off it
function blockAt(k, x, z) {
  const dx = x - k.cx, dz = z - k.cz;
  if (k.disc) return dx * dx + dz * dz <= k.disc * k.disc ? k.top : -Infinity;
  const c = Math.cos(k.a), s = Math.sin(k.a), u = dx * c + dz * s, w = -dx * s + dz * c; if (Math.abs(u) > k.hu + 1e-6 || Math.abs(w) > k.hw + 1e-6) return -Infinity;
  if (k.slope) { const q = k.slope; return Math.min(Math.max(q.y0, q.y1), lerp3(q.y0, q.y1, (u - q.u0) / (q.u1 - q.u0))); } // (not cut off at the low end: neighbouring pieces of a ramp meet without a step)
  if (k.wobble) return k.top + Math.tan(k.wobble.tu) * u + Math.tan(k.wobble.tw) * w;
  return k.top;
}
const evalAt = (B, x, z) => { let h = B.cfg.WATER; for (const k of B.blocks) { const y = blockAt(k, x, z); if (y > h) h = y; } return h; };
const onBlock = (k, r) => (r.mode === 'ground' || r.mode === 'slide') && Math.abs(r.y - blockAt(k, r.x, r.z)) < 0.25;
const local = (k, x, z) => { const dx = x - k.cx, dz = z - k.cz, c = Math.cos(k.a), s = Math.sin(k.a); return { u: dx * c + dz * s, w: -dx * s + dz * c }; };
export const faceAlong = (a) => Math.atan2(-Math.cos(a), -Math.sin(a)); // the runner's facing angle for looking along heading a

export function createMount({ players = [{}, { isBot: true }, { isBot: true }, { isBot: true }, { isBot: true }], seed = 7, options = {} } = {}) {
  const diff = DIFFICULTY[options.difficulty] ? options.difficulty : 'normal', cfg = { ...MOUNT, L: MOUNT.H1, TIME: 1e9, length: 'mount', difficulty: diff, BOT_SKILL: DIFFICULTY[diff] };
  const B = { kind: 'hill', mount: true, ring: true, cfg, rng: makeRng(seed), players: players.map((q, i) => ({ id: i, score: 0 })), round: 1, rounds: 1, phase: 'play', balls: [], wets: [], ballN: 0, best: null, last: null, runner: null };
  B.cannons = players.slice(1).map((q, i) => ({ id: i + 1, k: i, ang: 0, x: 0, z: 0, y: 0, yaw: 0, pitch: 1, pull: 0, pulling: false, reload: 0, wait: 0, ammo: 6, load: Math.floor(B.rng() * 6) }));
  begin(B); return B;
}
function begin(B) {
  const S = B.cfg, L = makeBlocks(S); B.blocks = L.blocks; B.ra = L.rope; B.map = { fn: (x, z) => evalAt(B, x, z), n: S.N, cell: S.CELL, e: S.SLOPE_E };
  B.lift = { kind: 'lift', disc: S.LIFT_R, cx: 0, cz: 0, a: 0, hu: S.LIFT_R, hw: S.LIFT_R, top: S.LIFT_Y[0] }; B.blocks.push(B.lift);
  B.cps = [0, 1, 2, 3, 4, 5].map((n) => { const k = B.blocks.find((q) => q.cp === n); return { x: k.cx, z: k.cz, face: faceAlong(k.a) }; });
  const top = B.blocks.filter((k) => k.kind === 'top'); B.flag = { x: top[top.length - 1].cx, z: top[top.length - 1].cz };
  B.start = { ...B.cps[0] }; B.rope = { x: B.ra.x, y: B.ra.y - S.ROPE.L, z: B.ra.z, vx: 0, vy: 0, vz: 0, held: false };
  B.runner = newRunner(B); Object.assign(B.runner, { immune: 0, mvx: 0, mvy: 0, mvz: 0, wet: false, grip: undefined, barT: 0, cool: 0, cp: 0, slowT: 0, recent: [] });
  B.t = 0; B.clock = 0; B.hits = B.swims = 0; B.stage = 0; B.going = B.topped = false; B.balls = []; B.wets = []; B.calm = S.FIRST;
  const a0 = Math.atan2(B.runner.z, B.runner.x); for (const c of B.cannons) { c.pulling = false; c.pull = 0; c.reload = 0; c.wait = B.rng() * 1.5; c.ang = a0 + S.GUN_OFF[c.k % S.GUN_OFF.length]; placeGun(B, c); }
}
const placeGun = (B, c) => { c.x = Math.cos(c.ang) * B.cfg.GUN_R; c.z = Math.sin(c.ang) * B.cfg.GUN_R; c.y = B.lift.top; };
export const muzzleOf = (S, c) => ({ x: c.x, y: c.y + S.MUZZLE, z: c.z });
// the angle that carries a balloon d metres out and h metres up: the flat arc if it is allowed, else the high lob; null = out of reach
export function pitchTo(S, d, h) {
  const v2 = S.V_SHOT ** 2, g = S.BALL_GRAV, q = v2 * v2 - g * (g * d * d + 2 * h * v2); if (q < 0) return null;
  const lowA = Math.atan((v2 - Math.sqrt(q)) / (g * d)), high = Math.atan((v2 + Math.sqrt(q)) / (g * d)), a = lowA >= S.PITCH_MIN ? lowA : high; return a <= S.PITCH_MAX ? a : null;
}
export function landingOf(B, b, max = 3) {
  const S = B.cfg; for (let t = 0; t < max; t += 0.03) { const x = b.x + b.vx * t, z = b.z + b.vz * t, y = b.y + b.vy * t - 0.5 * S.BALL_GRAV * t * t; if (y <= 0 || y - S.BALL_R <= heightAt(B.map, x, z)) return { x, y: Math.max(0, y), z, t }; } return null;
}
const wetAt = (B, r) => B.wets.some((w) => Math.hypot(r.x - w.x, (r.y - w.y) * 0.8, r.z - w.z) < w.r);

// ---------- the rope (swings along the ring at the gap) ----------
function stepRopeEnd(B, dt, pump) {
  const S = B.cfg, R = S.ROPE, A = B.ra, p = B.rope; p.vy -= S.GRAV * dt;
  if (pump) { p.vx += pump * R.PUMP * A.ax * dt; p.vz += pump * R.PUMP * A.az * dt; }
  const keep = Math.exp(-(p.held ? R.DAMP : R.IDLE_DAMP) * dt - (A.y - p.y < R.L * Math.cos(R.MAX) ? 6 * dt : 0)); /* above MAX the swing is braked */ p.vx *= keep; p.vy *= keep; p.vz *= keep;
  const nx = -A.az, nz = A.ax, vn = p.vx * nx + p.vz * nz, on = (p.x - A.x) * nx + (p.z - A.z) * nz, dv = vn * (1 - Math.exp(-R.SIDE_DAMP * dt)) + on * R.SIDE_K * dt; p.vx -= nx * dv; p.vz -= nz * dv; // a sideways wobble settles in a few swings
  p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
  const ux = p.x - A.x, uy = p.y - A.y, uz = p.z - A.z, l = Math.hypot(ux, uy, uz) || 1; p.x = A.x + (ux / l) * R.L; p.y = A.y + (uy / l) * R.L; p.z = A.z + (uz / l) * R.L;
  const out = (p.vx * ux + p.vy * uy + p.vz * uz) / l; p.vx -= (ux / l) * out; p.vy -= (uy / l) * out; p.vz -= (uz / l) * out;
}
export const ropeAlong = (B) => (B.rope.x - B.ra.x) * B.ra.ax + (B.rope.z - B.ra.z) * B.ra.az; // how far forward of the frame the rope end is
const ropeAngle = (B) => Math.acos(clamp((B.ra.y - B.rope.y) / B.cfg.ROPE.L, -1, 1));
function ride(B, r, inp, dt, ev) {
  const S = B.cfg, R = S.ROPE, A = B.ra, p = B.rope, press = !!inp.hold && !r.held; r.held = !!inp.hold;
  const mx = +inp.mx || 0, my = +inp.my || 0, yaw = +inp.yaw || 0, wx = -Math.sin(yaw) * my + Math.cos(yaw) * mx, wz = -Math.cos(yaw) * my - Math.sin(yaw) * mx, wl = Math.hypot(wx, wz), along = wl > 0.2 ? (wx * A.ax + wz * A.az) / wl : 0;
  const dir = Math.abs(along) > 0.3 ? Math.sign(along) : 0, va = p.vx * A.ax + p.vz * A.az; // forward and back along the swing
  const pump = dir && (dir * va > 0 || Math.abs(va) < 0.4) && ropeAngle(B) < R.MAX ? dir : 0; // like a real swing: push the way you are already going
  stepRopeEnd(B, dt, pump);
  r.x = p.x; r.y = p.y - R.HANG; r.z = p.z; r.vx = p.vx; r.vy = p.vy; r.vz = p.vz; r.face = faceAlong(Math.atan2(A.az, A.ax)); r.swing = pump;
  if (press) { letGo(r, R, ev); r.vy += R.LET_GO_VY; ev.push({ type: 'jump' }); return; }
  if (r.y < heightAt(B.map, r.x, r.z) - 0.02) { letGo(r, R, ev); r.y = heightAt(B.map, r.x, r.z); } // feet touch a block: you step off
}
function letGo(r, R, ev) { r.mode = 'air'; r.airT = 0; r.coyote = r.buffer = 0; r.tapT = 9; r.cool = R.COOL; r.swing = 0; ev.push({ type: 'letgo', rope: true }); }
function tryRope(B, r, ev) {
  const R = B.cfg.ROPE, A = B.ra, p = B.rope; if (r.mode !== 'air' || r.dive || r.cool > 0) return;
  const hx = r.x, hy = r.y + R.HANG, hz = r.z, ax = p.x - A.x, ay = p.y - A.y, az = p.z - A.z, t = clamp(((hx - A.x) * ax + (hy - A.y) * ay + (hz - A.z) * az) / (R.L * R.L), 0, 1);
  if (Math.hypot(hx - (A.x + ax * t), hy - (A.y + ay * t), hz - (A.z + az * t)) > R.REACH) return;
  const ux = hx - A.x, uy = hy - A.y, uz = hz - A.z, l = Math.hypot(ux, uy, uz) || 1; Object.assign(p, { x: A.x + (ux / l) * R.L, y: A.y + (uy / l) * R.L, z: A.z + (uz / l) * R.L, vx: r.vx, vy: r.vy, vz: r.vz, held: true });
  stepRopeEnd(B, 0, 0); r.mode = 'rope'; r.dive = 0; r.held = true; ev.push({ type: 'grab', rope: true, slip: 0 });
}

// ---------- a step of the match ----------
export function stepMount(B, dt, inputs = new Map()) {
  const ev = [], S = B.cfg, r = B.runner, i = inputs.get(r.id) || {};
  if (i.reset && !B.resetHeld) { begin(B); B.resetHeld = true; return [{ type: 'reset' }]; }
  B.resetHeld = !!i.reset; if (!B.going && (i.mx || i.my || i.hold)) B.going = true; if (B.going && !B.topped) B.t += dt; B.clock += dt;
  const ox = r.x, oy = r.y, oz = r.z; r.immune = Math.max(0, r.immune - dt); r.cool = Math.max(0, r.cool - dt); r.slowT = Math.max(0, r.slowT - dt);
  const soapy = B.blocks.some((k) => k.soap && onBlock(k, r)); r.grip = soapy ? S.SOAP : undefined; r.barT = Math.max(0, r.barT - dt); r.wet = soapy || (B.wets.length > 0 && wetAt(B, r)); r.soap = soapy;
  if (r.mode === 'rope') ride(B, r, i, dt, ev); else { B.rope.held = false; stepRopeEnd(B, dt, 0); moveFree(B.map, r, i, dt, ev, S); tryRope(B, r, ev); }
  let belted = false;
  for (const k of B.blocks) {
    // bounce pads: step on one and it throws you up and along the ring
    if (k.kind === 'pad' && r.mode === 'ground' && onBlock(k, r)) { r.mode = 'air'; r.airT = 0; r.vy = Math.sqrt(2 * S.GRAV * S.BOUNCE_H); const along = r.vx * Math.cos(k.a) + r.vz * Math.sin(k.a); r.vx = Math.cos(k.a) * Math.max(along, S.BOUNCE_PUSH); r.vz = Math.sin(k.a) * Math.max(along, S.BOUNCE_PUSH); r.dive = 0; r.tapT = 9; r.coyote = 0; ev.push({ type: 'bounce', k: B.blocks.indexOf(k) }); }
    // the conveyor ramp carries you back down
    if (k.belt && !belted && (r.mode === 'ground' || r.mode === 'slide') && onBlock(k, r)) { belted = true; /* once, even where two pieces overlap */ r.x -= Math.cos(k.a) * S.BELT * dt; r.z -= Math.sin(k.a) * S.BELT * dt; if (r.mode === 'ground') r.y = Math.max(r.y - 0.05, heightAt(B.map, r.x, r.z)); }
    // wobbly boxes tip under your weight and spring back; standing on one slides you to its low side
    if (k.wobble) {
      const w = k.wobble, on = onBlock(k, r), q = local(k, r.x, r.z);
      if (on && ev.some((e) => e.type === 'land' || e.type === 'belly' || e.type === 'thud')) { w.wu -= q.u * S.WOBBLE_KICK * 60; w.ww -= q.w * S.WOBBLE_KICK * 60; }
      w.wu += (-S.WOBBLE_K * w.tu - S.WOBBLE_DAMP * w.wu - (on ? S.WOBBLE_PUSH * q.u : 0)) * dt; w.ww += (-S.WOBBLE_K * w.tw - S.WOBBLE_DAMP * w.ww - (on ? S.WOBBLE_PUSH * q.w : 0)) * dt;
      w.tu = clamp(w.tu + w.wu * dt, -S.WOBBLE_MAX, S.WOBBLE_MAX); w.tw = clamp(w.tw + w.ww * dt, -S.WOBBLE_MAX, S.WOBBLE_MAX); if (Math.abs(w.tu) === S.WOBBLE_MAX) w.wu = 0; if (Math.abs(w.tw) === S.WOBBLE_MAX) w.ww = 0;
      if (on) { const du = -Math.sin(w.tu) * S.WOBBLE_DRIFT * dt, dw = -Math.sin(w.tw) * S.WOBBLE_DRIFT * dt, c = Math.cos(k.a), s = Math.sin(k.a); r.x += du * c - dw * s; r.z += du * s + dw * c; if (r.mode === 'ground') r.y = heightAt(B.map, r.x, r.z); }
    }
  }
  bars(B, r, ev);
  const k6 = Math.min(1, dt * 6); r.mvx += ((r.x - ox) / dt - r.mvx) * k6; r.mvy += ((r.y - oy) / dt - r.mvy) * k6; r.mvz += ((r.z - oz) / dt - r.mvz) * k6;
  for (const e of ev) if (e.type === 'splash') B.swims++;
  // checkpoints: the stage you stand on is where a fall sends you back to; reaching a new one raises the attackers' lift
  if (r.mode === 'ground') for (const k of B.blocks) if (k.cp !== undefined && k.cp !== r.cp && onBlock(k, r) && k.kind !== 'wall') { r.cp = k.cp; const c = B.cps[k.cp]; r.rest = { x: c.x, z: c.z, face: c.face }; if (k.cp > B.stage) { B.stage = k.cp; ev.push({ type: 'checkpoint', n: k.cp }); } break; }
  if (!B.topped && r.mode === 'ground' && B.blocks.some((k) => k.kind === 'top' && onBlock(k, r))) { B.topped = true; B.stage = 5; B.last = B.t; const best = B.best === null || B.t < B.best; if (best) B.best = B.t; ev.push({ type: 'top', t: B.t, best, hits: B.hits }); }
  // the lift rides up to the height for the stage reached
  const want = S.LIFT_Y[Math.min(B.stage, S.LIFT_Y.length - 1)]; B.lift.top = B.lift.top < want ? Math.min(want, B.lift.top + S.LIFT_V * dt) : B.lift.top;
  for (const w of B.wets) w.t -= dt; B.wets = B.wets.filter((w) => w.t > 0);
  if (B.going) B.calm = Math.max(0, B.calm - dt);
  for (const c of B.cannons) stepGun(B, c, dt, ev);
  // the balloons
  const half = (S.N * S.CELL) / 2;
  for (const b of B.balls) {
    b.age += dt; b.vy -= S.BALL_GRAV * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    if (r.immune <= 0 && r.mode !== 'swim' && r.grace <= 0 && !B.topped) { // a capsule round the buddy
      const low = r.dive === 1 || r.dive === 2, cy = clamp(b.y, r.y + (low ? 0.15 : BRIDGE.R_LOW), r.y + (low ? BRIDGE.DIVE_TOP : BRIDGE.R_HIGH)), /* v1.83.0: diving keeps you low: a balloon can pass over you */ d = Math.hypot(b.x - r.x, b.y - cy, b.z - r.z);
      if (d < BRIDGE.R_RAD + S.BALL_R) {
        b.dead = true; r.immune = r.soap ? S.SOAP_IMMUNE : S.HIT_IMMUNE; B.hits++; // (on soap a quick second hit counts: it puts you in the pool) B.players[b.by].score += 1; r.slowT = S.HIT_SLOW_T;
        r.recent = r.recent.filter((t) => B.clock - t < S.STREAK_T).concat(B.clock); B.calm = Math.max(B.calm, S.BREATHE * lerp3(1.6, 0.8, S.BOT_SKILL) * (1 + S.STREAK_CALM * 2 * (r.recent.length - 1))); // hit again and again: the shooters wait longer
        const { kx, kz } = pushDir(b, r, cy, BRIDGE.R_RAD + S.BALL_R), was = r.mode; // v1.83.0: pushed away from the touch point
        if (was === 'rope') { const p = B.rope, R = S.ROPE; p.vx = p.vx * R.HIT_KEEP + kx * R.KICK; p.vz = p.vz * R.HIT_KEEP + kz * R.KICK; }
        else { // momentum: your own speed stays, the push is added to it, so from the side you fly off diagonally and from the front you stop dead or slide back
          const J = clamp(S.HIT_SHARE * ((b.vx - r.vx) * kx + (b.vz - r.vz) * kz), S.HIT_MIN, S.HIT_MAX); knock(r, kx * J, kz * J, S); if (r.soap) r.stun = 0; // (on soap you skid instead of stopping)
        }
        ev.push({ type: 'hit', by: b.by, x: b.x, y: b.y, z: b.z, col: b.col, side: kx >= 0 ? 1 : -1, kx, kz, climbing: was === 'climb' || was === 'mantle', rope: was === 'rope' }); continue;
      }
    }
    const h = heightAt(B.map, b.x, b.z);
    if (b.y - S.BALL_R <= h && h > 0 && Math.abs(b.x) < half && Math.abs(b.z) < half) {
      b.dead = true; ev.push({ type: 'pop', x: b.x, y: b.y, z: b.z, col: b.col, on: 'rock' });
      const wall = B.blocks.find((q) => q.kind === 'wall' && blockAt(q, b.x, b.z) > -Infinity && b.y < q.top + 0.4);
      if (wall) ev.push({ type: 'block', k: B.blocks.indexOf(wall) }); /* the wall is a shield: it never falls */ else B.wets.push({ x: b.x, y: Math.max(b.y, h - 1), z: b.z, r: S.WET_R, t: S.WET_T, n: b.n });
    } else if (b.y <= 0 || b.age > S.BALL_LIFE) { b.dead = true; ev.push({ type: 'pop', x: b.x, y: 0, z: b.z, col: b.col, on: 'water' }); }
  }
  B.balls = B.balls.filter((b) => !b.dead);
  return ev;
}
// v1.83.0 (Yash's drawing): the push runs from the point where the balloon touched the runner through the runner's middle, square to the
// tangent there. (The balloon is first moved back to the moment it touched: it covers 20 cm in one step.)
export function pushDir(b, r, cy, reach) {
  const dx = b.x - r.x, dy = b.y - cy, dz = b.z - r.z, vx = b.vx - r.vx, vy = b.vy, vz = b.vz - r.vz, A = vx * vx + vy * vy + vz * vz, H = dx * vx + dy * vy + dz * vz, C = dx * dx + dy * dy + dz * dz - reach * reach, D = H * H - A * C;
  const t = A > 0 && D > 0 ? Math.min(0.05, Math.max(0, (H + Math.sqrt(D)) / A)) : 0, nx = -(dx - vx * t), nz = -(dz - vz * t), l = Math.hypot(nx, nz); if (l > 0.05) return { kx: nx / l, kz: nz / l };
  const hl = Math.hypot(b.vx, b.vz) || 1; return { kx: b.vx / hl, kz: b.vz / hl }; // straight down on the head: the way it flew
}
// the foam bars on the conveyor: jump them, or one trips you and carries you down a bit
function bars(B, r, ev) {
  const S = B.cfg; if (r.barT > 0 || (r.mode !== 'ground' && r.mode !== 'slide' && r.mode !== 'air')) return;
  const k = B.blocks.find((q) => q.belt), q = local(k, r.x, r.z); if (Math.abs(q.u) > k.hu || Math.abs(q.w) > k.hw || r.y - blockAt(k, r.x, r.z) > S.BAR_H) return;
  for (let n = 0; n < S.BARS; n++) {
    const d = q.u - barAt(B, n); if (Math.abs(d) > S.BAR_R + 0.25) continue; const c = Math.cos(k.a), s = Math.sin(k.a);
    r.vx = -c * S.BAR_PUSH; r.vz = -s * S.BAR_PUSH; if (r.mode === 'air') r.vy = Math.min(r.vy, 0); else r.stun = S.BAR_STUN; r.dive = 0; r.buffer = r.coyote = 0; r.barT = S.BAR_COOL; ev.push({ type: 'bar', n }); return;
  }
}
// a bot shooter on the lift: walks round to its spot beside the runner, loads, waits, draws the band, lets go a little ahead of where the runner is going;
// if a wall hides the runner it keeps the band drawn for a moment, waiting for them to come out
function stepGun(B, c, dt, ev) {
  const S = B.cfg, r = B.runner; c.reload = Math.max(0, c.reload - dt);
  const ra = Math.atan2(r.z, r.x), wantA = ra + S.GUN_OFF[c.k % S.GUN_OFF.length], d = Math.atan2(Math.sin(wantA - c.ang), Math.cos(wantA - c.ang)); c.ang += clamp(d, -S.GUN_TURN * dt, S.GUN_TURN * dt); placeGun(B, c);
  if (!B.going || B.topped || r.mode === 'swim') { c.pulling = false; c.pull = 0; return; }
  if (!c.pulling) {
    if (c.reload > 0) return; c.wait -= dt; if (c.wait > 0 || B.calm > 0) return;
    const sg = lerp3(1.6, 0.35, S.BOT_SKILL), g = () => (B.rng() + B.rng() + B.rng() - 1.5) * 1.6; c.pulling = true; c.pull = 0; c.err = [g() * sg, g() * sg * 0.7, g() * sg]; c.lead = lerp3(0.2, 1, S.BOT_SKILL) * (0.8 + 0.25 * B.rng());
  }
  c.pull = Math.min(1, c.pull + dt / S.PULL_TIME);
  const m = muzzleOf(S, c); let T = 1, a = null, tx = r.x, ty = r.y, tz = r.z;
  for (let n = 0; n < 3; n++) {
    tx = r.x + c.err[0] + r.mvx * T * c.lead; ty = r.y + 0.6 + c.err[1] + r.mvy * T * c.lead; tz = r.z + c.err[2] + r.mvz * T * c.lead;
    const dd = Math.hypot(tx - m.x, tz - m.z); a = pitchTo(S, dd, ty - m.y); if (a === null) break; T = dd / (S.V_SHOT * Math.cos(a));
  }
  c.yaw = Math.atan2(tx - m.x, -(tz - m.z)); if (a !== null) c.pitch = a;
  if (c.pull < 1) { c.hideT = 0; return; } if (hiddenBy(B, m, r) && c.hideT < 1.2) { c.hideT += dt; return; }
  c.pulling = false; c.pull = 0; c.reload = S.RELOAD; c.wait = lerp3(S.WAIT[0], S.WAIT[1], B.rng()) * lerp3(1.5, 0.8, S.BOT_SKILL) * (0.3 + 0.17 * B.cannons.length); if (a === null) return;
  const vh = S.V_SHOT * Math.cos(c.pitch), col = c.load; c.load = Math.floor(B.rng() * 6);
  B.balls.push({ n: ++B.ballN, by: c.id, x: m.x, y: m.y, z: m.z, vx: Math.sin(c.yaw) * vh, vy: S.V_SHOT * Math.sin(c.pitch), vz: -Math.cos(c.yaw) * vh, age: 0, col }); ev.push({ type: 'fire', id: c.id, next: c.load, x: m.x, y: m.y, z: m.z });
}
// a standing wall between the shooter and the runner's chest, if any
function hiddenBy(B, m, r) {
  for (const q of B.blocks) if (q.kind === 'wall') for (let t = 0.5; t < 1; t += 0.025) { const x = m.x + (r.x - m.x) * t, z = m.z + (r.z - m.z) * t, y = m.y + (r.y + 0.7 - m.y) * t; if (blockAt(q, x, z) > y) return q; }
  return null;
}
