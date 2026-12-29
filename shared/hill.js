// Climb gym (v1.73.0): a free runner on a rocky height-map hill, no attackers. Step 1 of the course 3 redesign
// (docs/council-course3-mountain.md): find out if running and climbing freely feels good before building the course on it.
// Pure simulation (no drawing), seeded, 120 Hz. The bridge / Wrecking Run runner is not used or changed here.
//
// World: x to the right, z toward the viewer (like the screen), y up, the pool water at y = 0, the hill's middle at x = z = 0.
// Angles: yaw a looks along (-sin a, -cos a); its right is (cos a, -sin a).
// Slopes: walk up to SLOW, slower up to STEEP; steeper than that you slide down unless you HOLD against the rock to climb;
// steeper than SMOOTH nothing holds.
import { makeRng } from './core.js';
import { BRIDGE } from './bridge.js';

const tan = (deg) => Math.tan((deg * Math.PI) / 180);
export const HILL = {
  N: 64, CELL: 0.5,                         // the height map: 64 x 64 cells of half a metre
  WALK_V: BRIDGE.WALK_V, RUN_V: BRIDGE.RUN_V, ACC: 18, STOP: 16, AIR_ACC: 6, TURN: 12, TURN_AIR: 5, // speeds as on the bridge; getting going / stopping; steering in the air; turning to face where you run
  JUMP_V: BRIDGE.JUMP_V, GRAV: BRIDGE.GRAV, COYOTE: 0.1, BUFFER: 0.12,                            // a jump still works this long after an edge, or pressed this long before landing
  SLOW: 35, STEEP: 50, SMOOTH: 80, SLOWEST: 0.4, // degrees; walking speed left at STEEP
  CLIMB_V: 1.2, SIDE_V: 1.0, DOWN_V: 1.5,   // climbing along the face (m/s)
  GRAB_DELAY: 0.12, REACH: 0.5, SLIP_STOP: 14, // hold this long in the air before you catch the rock; how close; how fast a slip is caught
  WET_SLIP: 0.75, LOOSE: 0.3,               // v1.74.0 wet rock carries you down this fast while you climb on it; after a hit no grip for this long, and you must press again
  MANTLE_T: 0.28, MANTLE_V: 1.9,            // over the top edge
  SLIDE_MU: 0.25, SLIDE_MAX: 7, SLIDE_STEER: 5, // sliding: friction, top speed, a little steering
  HARD_LAND: 9, STUN: 0.4, SWIM: 1.4, GRACE: 0.8, REST_T: 0.6, REST_SLOPE: 25, // pool: back to the last flat spot you stood on for REST_T
  DIVE_TAP: BRIDGE.DIVE_TAP, DIVE_PUSH: BRIDGE.DIVE_PUSH, DIVE_MAX: BRIDGE.DIVE_MAX, DIVE_VY: BRIDGE.DIVE_VY, SLIDE_TIME: BRIDGE.SLIDE_TIME, SLIDE_FRICTION: BRIDGE.SLIDE_FRICTION, GETUP: BRIDGE.GETUP,
  // the hill: a goat path winds up it (radius and height from bottom to top, turns, half width), broken by gaps you jump
  R0: 11.3, R1: 2.6, H0: 0.6, H1: 9.6, TURNS: 1.35, A0: Math.PI / 2, PATH_W: 0.9, GAPS: [0.36, 0.7], GAP_W: 0.8, GAP_D: 2.4,
  POOL_HALF: 20, POOL_L: 10, CZ: -5, WALK_Y: 1, DECK: 6, // the pool round it (for drawing)
};
const T_SLOW = tan(HILL.SLOW), T_STEEP = tan(HILL.STEEP), T_EASY = tan(42), T_SMOOTH = tan(HILL.SMOOTH);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// ---------- the height map ----------
// map: { n, cell, h: Float32Array((n+1)^2) }, corner (0,0) at (-n*cell/2, -n*cell/2). Each cell is two flat triangles, exactly as drawn.
export function mapFrom(fn, n = HILL.N, cell = HILL.CELL) {
  const h = new Float32Array((n + 1) * (n + 1)), o = (n * cell) / 2;
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) h[j * (n + 1) + i] = fn(i * cell - o, j * cell - o);
  return { n, cell, h };
}
export function heightAt(M, x, z) {
  if (M.fn) return M.fn(x, z); // v1.75.0: a block world gives exact heights (sharp edges, sides you can't stand on)
  const o = M.n / 2, u = clamp(x / M.cell + o, 0, M.n - 1e-6), v = clamp(z / M.cell + o, 0, M.n - 1e-6), i = Math.floor(u), j = Math.floor(v), fx = u - i, fz = v - j, w = M.n + 1, k = j * w + i;
  const b = M.h[k + 1], c = M.h[k + w];
  if (fx + fz <= 1) { const a = M.h[k]; return a + fx * (b - a) + fz * (c - a); }
  const d = M.h[k + w + 1]; return d + (1 - fx) * (c - d) + (1 - fz) * (b - d);
}
// uphill direction and steepness (rise per metre), measured across 2e metres so single small bumps don't count
export function slopeAt(M, x, z, e = M.e || 0.3) { // (v1.75.0: block maps measure over a shorter distance, M.e)
  const gx = (heightAt(M, x + e, z) - heightAt(M, x - e, z)) / (2 * e), gz = (heightAt(M, x, z + e) - heightAt(M, x, z - e)) / (2 * e), g = Math.hypot(gx, gz);
  return { g, ux: g > 1e-6 ? gx / g : 0, uz: g > 1e-6 ? gz / g : 0 };
}
const riseTo = (M, x, z, dx, dz, d) => (heightAt(M, x + dx * d, z + dz * d) - heightAt(M, x, z)) / d;

// The goat path: u = 0 at the beach, 1 at the top. (Below 0 it carries on under water, past 1 it is the rim of the top: that keeps the hill whole.)
export function pathAt(u, S = HILL) {
  const r = u < 1 ? lerp(S.R0, S.R1, u) : S.R1, y = u < 1 ? lerp(S.H0, S.H1, u) : S.H1, a = S.A0 + u * S.TURNS * Math.PI * 2;
  return { r, y, a, x: Math.cos(a) * r, z: Math.sin(a) * r };
}
export function makeHill(seed = 1, S = HILL) {
  const rng = makeRng(seed), G = 32, tab = Array.from({ length: G * G }, () => rng() * 2 - 1);
  const noise = (x, z) => { const i = Math.floor(x), j = Math.floor(z), a = smooth(x - i), b = smooth(z - j), t = (p, q) => tab[(((q % G) + G) % G) * G + (((p % G) + G) % G)]; return lerp(lerp(t(i, j), t(i + 1, j), a), lerp(t(i, j + 1), t(i + 1, j + 1), a), b); };
  const one = 1 / S.TURNS;
  return mapFrom((x, z) => {
    const r = Math.hypot(x, z), a = Math.atan2(z, x);
    // the path crosses this direction once per turn: find the crossings just inside and just outside this point
    let u = (((a - S.A0) / (Math.PI * 2)) % 1 + 1) % 1 * one - 2 * one, out = pathAt(u, S), uo = u, inn = null, ui = u;
    for (; u < 1 + one; u += one) { const p = pathAt(u, S); if (p.r >= r) { out = p; uo = u; } else { inn = p; ui = u; break; } }
    let y, off; // off = metres away from the path's edge (0 on it)
    if (!inn) { y = S.H1; off = 0; } else {
      const f = clamp((out.r - S.PATH_W - r) / Math.max(0.6, out.r - inn.r - 2 * S.PATH_W), 0, 1), k = noise(Math.cos(a) * 2.2 + 9, Math.sin(a) * 2.2 + 9); // k: how this side of the hill is shaped
      const one1 = smooth((f - 0.12) / 0.76), two = 0.5 * smooth(f / 0.38) + 0.5 * smooth((f - 0.62) / 0.38), ledge = smooth(0.5 + k * 1.6); // one tall face, or two with a ledge between
      y = lerp(out.y, inn.y, lerp(lerp(one1, f, 0.35), two, ledge)); off = Math.min(Math.abs(r - out.r), Math.abs(r - inn.r)) - S.PATH_W;
    }
    const rough = smooth(off / 0.9);
    y += noise(x * 0.42, z * 0.42) * 0.55 * rough + noise(x * 1.1 + 5, z * 1.1) * (0.06 + 0.26 * rough);
    for (const g of S.GAPS) for (const [p, uu] of inn ? [[out, uo], [inn, ui]] : [[out, uo]]) { // the gaps in the path
      const along = Math.abs(uu - g) * S.TURNS * Math.PI * 2 * p.r, across = Math.abs(r - p.r);
      if (uu > 0 && uu < 1) y -= S.GAP_D * (1 - smooth((along - S.GAP_W * 0.55) / 0.5)) * (1 - smooth((across - S.PATH_W) / 0.8));
    }
    return Math.max(-2, y);
  }, S.N, S.CELL);
}

// ---------- the runner ----------
export function createHill({ players = [{}], seed = 7 } = {}) {
  const cfg = { ...HILL, L: HILL.H1, TIME: 1e9, length: 'hill', difficulty: 'normal' }, map = makeHill(seed, cfg), p = pathAt(0.012, cfg);
  const B = { kind: 'hill', cfg, map, players: players.map((q, i) => ({ id: i, score: 0 })), round: 1, rounds: 1, phase: 'play', cannons: [], balls: [], t: 0, going: false, topped: false, best: null, last: null, start: { x: p.x, z: p.z, face: 0 }, runner: null };
  B.start.face = Math.atan2(p.x, p.z); // looking at the hill
  B.runner = newRunner(B); return B;
}
export function newRunner(B) {
  const q = B.start; return { id: 0, x: q.x, z: q.z, y: heightAt(B.map, q.x, q.z), vx: 0, vy: 0, vz: 0, face: q.face, mode: 'ground', airT: 0, coyote: 0, buffer: 0, tapT: 9, held: false, dive: 0, diveT: 0, stun: 0, slip: 0, climbed: 0, swim: 0, grace: 0, flatT: 0, rest: { x: q.x, z: q.z, face: q.face }, s: 0, up: 0, side: 0, fall: 0, done: false };
}
// inp: { mx: right, my: forward (-1..1), yaw: camera heading, run, hold (Space / JUMP held), reset }
export function stepHill(B, dt, inputs = new Map()) {
  const ev = [], r = B.runner, i = inputs.get(r.id) || {};
  if (i.reset && !B.resetHeld) { B.runner = newRunner(B); B.t = 0; B.going = B.topped = false; B.resetHeld = true; return [{ type: 'reset' }]; }
  B.resetHeld = !!i.reset;
  if (!B.going && (i.mx || i.my || i.hold)) B.going = true;
  if (B.going && !B.topped) B.t += dt;
  moveFree(B.map, r, i, dt, ev, B.cfg);
  if (!B.topped && r.mode === 'ground' && r.y > B.cfg.H1 - 0.7 && Math.hypot(r.x, r.z) < B.cfg.R1 - 0.4) { B.topped = true; B.last = B.t; const best = B.best === null || B.t < B.best; if (best) B.best = B.t; ev.push({ type: 'top', t: B.t, best }); }
  return ev;
}
export function moveFree(M, r, inp, dt, ev, S = HILL) {
  const press = !!inp.hold && !r.held; r.held = !!inp.hold; const hold = grip(r, !!inp.hold, press, dt); r.tapT += dt; r.grace = Math.max(0, r.grace - dt); r.stun = Math.max(0, r.stun - dt);
  r.buffer = press ? S.BUFFER : Math.max(0, r.buffer - dt); r.up = r.side = 0;
  if (r.mode === 'swim') { r.swim -= dt; if (r.swim <= 0) { const q = r.rest; Object.assign(r, { x: q.x, z: q.z, y: heightAt(M, q.x, q.z), face: q.face, vx: 0, vy: 0, vz: 0, mode: 'ground', grace: S.GRACE, fall: 0, dive: 0, stun: 0, slip: 0, flatT: 0 }); ev.push({ type: 'respawn' }); } return; }
  // what the player wants, turned from camera directions into the world
  let mx = +inp.mx || 0, my = +inp.my || 0; const ml = Math.hypot(mx, my); if (ml > 1) { mx /= ml; my /= ml; }
  if (r.stun > 0 || r.dive >= 2) mx = my = 0;
  const yaw = +inp.yaw || 0, sy = Math.sin(yaw), cy = Math.cos(yaw), push = Math.min(1, ml) > 0.05 && (mx || my), wx = -sy * my + cy * mx, wz = -cy * my - sy * mx, wl = Math.hypot(wx, wz) || 1, dx = push ? wx / wl : 0, dz = push ? wz / wl : 0;
  const V = push ? (inp.run ? S.RUN_V : S.WALK_V) * (r.slowT > 0 ? S.HIT_SLOW || 1 : 1) : 0; // (v1.76.0: slower for a moment after a hit)
  r.push = V; // the speed the legs are trying for (drawing)
  const turn = (a, rate) => { r.face = wrapPi(r.face + clamp(wrapPi(a - r.face), -rate * dt, rate * dt)); };
  const fx = -Math.sin(r.face), fz = -Math.cos(r.face);
  r.coyote = r.mode === 'ground' ? S.COYOTE : Math.max(0, r.coyote - dt);
  if (r.mode === 'ground') {
    if (r.dive === 2) { r.diveT -= dt; if (r.diveT <= 0) { r.dive = 3; r.diveT = S.GETUP; } } else if (r.dive === 3) { r.diveT -= dt; if (r.diveT <= 0) r.dive = 0; }
    if (r.buffer > 0 && r.stun <= 0 && !r.dive) return jump(r, S, ev);
    // hold and push against steep rock: start climbing
    if (hold && push && !r.dive && riseTo(M, r.x, r.z, dx, dz, 0.55) > T_STEEP && !sheer(M, r.x, r.z, dx, dz)) { const g = slopeAt(M, r.x + dx * 0.35, r.z + dz * 0.35); if (g.ux * dx + g.uz * dz > 0.5 && g.g > T_STEEP) { for (let d = 0; d <= 0.5; d += 0.02) if (slopeAt(M, r.x + dx * d, r.z + dz * d).g > T_STEEP) { r.x += dx * (d + 0.02); r.z += dz * (d + 0.02); r.y = heightAt(M, r.x, r.z); break; } return grab(r, 0, ev); } } // (v1.75.0: step onto the face)
    // walk or run; slower up a slope
    const up = push ? Math.max(0, riseTo(M, r.x, r.z, dx, dz, 0.35)) : 0, k = up <= T_SLOW ? 1 : lerp(1, S.SLOWEST, clamp((Math.atan(up) - Math.atan(T_SLOW)) / (Math.atan(T_STEEP) - Math.atan(T_SLOW)), 0, 1));
    const tx = dx * V * k, tz = dz * V * k, ex = tx - r.vx, ez = tz - r.vz, el = Math.hypot(ex, ez), acc = (r.dive === 2 ? S.SLIDE_FRICTION : push ? S.ACC : S.STOP) * (r.wet ? r.grip ?? 0.22 : 1) * dt, f = el > acc ? acc / el : 1;
    r.vx += ex * f; r.vz += ez * f; if (push) turn(Math.atan2(-dx, -dz), S.TURN);
    wall(M, r, 0.55, T_STEEP); // too steep to walk up: slide along the foot of it
    const nx = r.x + r.vx * dt, nz = r.z + r.vz * dt, h = heightAt(M, nx, nz), hop = Math.hypot(nx - r.x, nz - r.z);
    if (h < r.y - hop * tan(58) - 0.004) { r.vy = 0; r.x = nx; r.z = nz; r.mode = 'air'; r.airT = 0; return; } // over an edge
    r.vy = dt > 0 ? (h - r.y) / dt : 0; r.x = nx; r.z = nz; r.y = h;
    if (h < -0.5) return splash(r, S, ev);
    const g = slopeAt(M, r.x, r.z);
    if (drop(M, r, g, M.fn ? 0.3 : 0.1) > T_STEEP && !(M.fn && g.g > T_SMOOTH)) { /* v1.75.0: at a block's sheer edge you just stand */ r.mode = 'slide'; r.vy = Math.min(0, r.vy); r.dive = r.dive === 2 ? 2 : 0; ev.push({ type: 'slide' }); return; }
    // a flat spot you stand on for a moment is where you come back to after a swim
    if (g.g < tan(S.REST_SLOPE) && r.y > 0.25 && !r.dive) { r.flatT += dt; if (r.flatT > S.REST_T) { r.rest = { x: r.x, z: r.z, face: r.face }; r.flatT = 0; } } else r.flatT = 0;
    return;
  }
  if (r.mode === 'slide') {
    if (r.buffer > 0 && r.coyote > 0 && r.stun <= 0 && !r.dive) return jump(r, S, ev); // just over the edge: still a jump
    const g = slopeAt(M, r.x, r.z);
    if (M.fn && g.g > T_SMOOTH) { r.mode = 'air'; r.airT = 0; return; } // v1.75.0: off the edge of a block: fall, don't slide down its side
    if (hold && g.g < T_SMOOTH) return grab(r, Math.hypot(r.vx, r.vy, r.vz), ev);
    if (drop(M, r, g) < T_EASY) { r.mode = 'ground'; r.flatT = 0; if (r.dive === 2) r.diveT = 0.1; return; }
    const c2 = 1 / (1 + g.g * g.g), a = S.GRAV * Math.max(0, g.g * c2 - S.SLIDE_MU * c2); // gravity along the face minus friction, as horizontal acceleration
    r.vx += (-g.ux * a + dx * S.SLIDE_STEER * (push ? 1 : 0)) * dt; r.vz += (-g.uz * a + dz * S.SLIDE_STEER * (push ? 1 : 0)) * dt;
    const up = r.vx * g.ux + r.vz * g.uz; if (up > 0) { r.vx -= g.ux * up * Math.min(1, 12 * dt); r.vz -= g.uz * up * Math.min(1, 12 * dt); } // you can't steer up it
    const vy = r.vx * g.ux * g.g + r.vz * g.uz * g.g, sp = Math.hypot(r.vx, r.vz, vy); if (sp > S.SLIDE_MAX) { r.vx *= S.SLIDE_MAX / sp; r.vz *= S.SLIDE_MAX / sp; }
    const nx = r.x + r.vx * dt, nz = r.z + r.vz * dt, h = heightAt(M, nx, nz), free = r.y + (r.vy - S.GRAV * dt) * dt; r.x = nx; r.z = nz;
    if (h < free - 0.002) { r.vy -= S.GRAV * dt; r.y = free; r.mode = 'air'; r.airT = 0; return; } // the rock falls away faster than you do
    r.vy = Math.max(-S.SLIDE_MAX, Math.min(0, (h - r.y) / dt)); r.y = h; turn(Math.atan2(g.ux, g.uz), 4); // facing downhill
    if (h < -0.5) splash(r, S, ev);
    return;
  }
  if (r.mode === 'climb') {
    const g = slopeAt(M, r.x, r.z); turn(Math.atan2(-g.ux, -g.uz), 10); r.airT = 0;
    if (!hold) { r.mode = 'slide'; r.vx = r.vz = r.vy = 0; ev.push({ type: 'letgo' }); return; }
    // on the face: forward = up it, sideways = along it
    if (r.slip > 0) { r.slip = Math.max(0, r.slip - S.SLIP_STOP * dt); my = Math.min(0, my); }
    const vu = (my > 0 ? my * S.CLIMB_V : my * S.DOWN_V - r.slip) - (r.wet ? S.WET_SLIP : 0), vs = mx * S.SIDE_V, v = Math.hypot(vu, vs), y0 = r.y;
    if (v > 1e-4) {
      const ax = (g.ux * vu - g.uz * vs) / v, az = (g.uz * vu + g.ux * vs) / v, ahead = riseTo(M, r.x, r.z, ax, az, 0.35);
      const nxt = slopeAt(M, r.x + ax * 0.12, r.z + az * 0.12); // (v1.74.0: nor sideways or up onto smooth rock)
      if (ahead > T_SMOOTH || (vu > -0.01 && nxt.g > T_SMOOTH && nxt.g > g.g)) { r.vx = r.vy = r.vz = 0; r.smooth = 0.4; } else { const s = riseTo(M, r.x, r.z, ax, az, 0.08), d = (v * dt) / Math.hypot(1, s); r.x += ax * d; r.z += az * d; r.y = heightAt(M, r.x, r.z); r.up = vu; r.side = vs; }
    }
    r.smooth = Math.max(0, (r.smooth || 0) - dt); r.vy = (r.y - y0) / dt; r.climbed += Math.max(0, r.y - y0);
    if (r.y < -0.5) return splash(r, S, ev);
    const over = riseTo(M, r.x, r.z, g.ux, g.uz, 0.35);
    if (over < tan(40) && vu >= 0) { r.mode = 'mantle'; r.mantle = S.MANTLE_T; r.vx = g.ux * S.MANTLE_V; r.vz = g.uz * S.MANTLE_V; if (r.climbed > 0.6) ev.push({ type: 'up' }); return; } // the edge: up and over
    if (vu < 0 && drop(M, r, g) < T_EASY) { r.mode = 'ground'; r.vx = r.vz = 0; r.flatT = 0; } // stepped down onto the foot of the rock
    return;
  }
  if (r.mode === 'mantle') {
    r.mantle -= dt; if (riseTo(M, r.x, r.z, r.vx / S.MANTLE_V, r.vz / S.MANTLE_V, 0.4) < T_STEEP) { r.x += r.vx * dt; r.z += r.vz * dt; }
    r.y = Math.max(r.y - 3 * dt, heightAt(M, r.x, r.z)); r.vy = 0;
    if (r.mantle <= 0) { r.mode = 'ground'; r.vx *= 0.5; r.vz *= 0.5; r.y = heightAt(M, r.x, r.z); r.flatT = 0; }
    return;
  }
  // in the air
  r.airT += dt;
  if (r.buffer > 0 && r.coyote > 0 && r.stun <= 0) return jump(r, S, ev);
  if (press && !r.dive && r.tapT < S.DIVE_TAP) { // double tap: dive the way you face
    const sp = Math.min(S.DIVE_MAX, Math.max(0, r.vx * fx + r.vz * fz) + S.DIVE_PUSH); r.vx = fx * sp; r.vz = fz * sp; r.vy = S.DIVE_VY; r.dive = 1; r.buffer = 0; ev.push({ type: 'dive' });
  }
  if (push && !r.dive) { const ex = dx * V - r.vx, ez = dz * V - r.vz, el = Math.hypot(ex, ez), a = S.AIR_ACC * dt, f = el > a ? a / el : 1; r.vx += ex * f; r.vz += ez * f; turn(Math.atan2(-dx, -dz), S.TURN_AIR); }
  // hold in the air, facing the rock: catch it
  if (hold && !r.dive && r.airT > S.GRAB_DELAY) for (let d = 0; d <= S.REACH; d += 0.05) {
    const px = r.x + fx * d, pz = r.z + fz * d; if (heightAt(M, px, pz) < r.y) continue;
    const g = slopeAt(M, px, pz); if (g.g > T_STEEP && g.g < T_SMOOTH && g.ux * fx + g.uz * fz > 0.3) { const sp = Math.max(0, -r.vy); r.x = px; r.z = pz; r.y = heightAt(M, px, pz); return grab(r, sp * 0.7, ev); } break;
  }
  r.vy -= S.GRAV * dt; wall(M, r, 0.3, 1.9);
  const lim = (M.n * M.cell) / 2 - 0.1, px = r.x, pz = r.z, py = r.y; r.x = clamp(r.x + r.vx * dt, -lim, lim); r.z = clamp(r.z + r.vz * dt, -lim, lim); r.y += r.vy * dt;
  let h = heightAt(M, r.x, r.z);
  if (h > py + 0.35) { r.x = px; r.z = pz; r.vx = r.vz = 0; h = heightAt(M, r.x, r.z); } // v1.75.0: flew into the side of a block: stop there, don't pop up on top
  if (r.y <= -0.35 && h < -0.5) return splash(r, S, ev);
  if (r.y > h) return;
  const g = slopeAt(M, r.x, r.z);
  if (drop(M, r, g) > T_STEEP && !(M.fn && g.g > T_SMOOTH)) { // came down on steep rock: catch it if holding, else slide
    r.y = h; if (hold && !r.dive && g.g < T_SMOOTH) return grab(r, Math.max(0, -r.vy) * 0.7, ev);
    const m = Math.hypot(1, g.g), nx = (-g.ux * g.g) / m, ny = 1 / m, nz = (-g.uz * g.g) / m, vn = r.vx * nx + r.vy * ny + r.vz * nz; if (vn < 0) { r.vx -= nx * vn; r.vy -= ny * vn; r.vz -= nz * vn; } // keep only the speed along the face
    r.mode = 'slide'; r.dive = r.dive ? 2 : 0; r.diveT = S.SLIDE_TIME; ev.push({ type: 'slide' }); return;
  }
  const hit = -r.vy; r.y = h; r.vy = 0; r.mode = 'ground'; r.flatT = 0;
  if (r.dive === 1) { r.dive = 2; r.diveT = S.SLIDE_TIME; ev.push({ type: 'belly' }); } else if (hit > S.HARD_LAND) { r.stun = S.STUN; r.vx *= 0.3; r.vz *= 0.3; ev.push({ type: 'thud' }); } else ev.push({ type: 'land', v: hit });
}
// v1.74.0: a balloon knocks your grip loose (r.loose seconds): pressing again (also a little early) catches the rock once that is over
function grip(r, hold, press, dt) {
  if (r.loose === undefined) return hold;
  if (r.mode === 'ground' && r.loose <= 0) { r.loose = undefined; return hold; } // back on your feet: no need to press again
  if (press) r.again = true; r.loose -= dt; if (r.loose > 0 || !r.again) return false;
  r.loose = undefined; return hold;
}
export function knock(r, kx, kz, S = HILL) {
  if (r.mode === 'climb' || r.mode === 'mantle') { r.mode = 'slide'; r.vx = kx * 0.3; r.vz = kz * 0.3; r.vy = 0; r.slip = 0; } else { r.vx += kx; r.vz += kz; if (r.mode === 'ground') r.stun = S.STUN; }
  r.loose = S.LOOSE; r.again = false; r.coyote = r.buffer = 0;
}
// v1.75.0: is the rock just ahead a sheer face (a block's side, steeper than SMOOTH)? Nothing holds there.
function sheer(M, x, z, dx, dz) { for (let d = 0.05; d < 0.6; d += 0.05) if ((heightAt(M, x + dx * (d + 0.08), z + dz * (d + 0.08)) - heightAt(M, x + dx * d, z + dz * d)) / 0.08 > T_SMOOTH) return true; return false; }
// how steeply the rock falls away just below you (0 at the foot of a cliff: you stand there, you don't slide)
const drop = (M, r, g, d = M.fn ? 0.3 : 0.22) => (g.g < 0.3 ? 0 : -riseTo(M, r.x, r.z, -g.ux, -g.uz, d));
// moving into rock steeper than t: take away the part of the speed that goes up it
function wall(M, r, d, t) {
  for (let n = 0; n < 2; n++) {
    const sp = Math.hypot(r.vx, r.vz); if (sp < 1e-4) return;
    const x = r.vx / sp, z = r.vz / sp; if ((heightAt(M, r.x + x * d, r.z + z * d) - r.y) / d <= t) return;
    const g = slopeAt(M, r.x + x * d * 0.7, r.z + z * d * 0.7), into = r.vx * g.ux + r.vz * g.uz;
    if (g.g < 0.3 || into <= 0 || n === 1) { r.vx = r.vz = 0; return; }
    r.vx -= g.ux * into * 1.001; r.vz -= g.uz * into * 1.001;
  }
}
function jump(r, S, ev) { r.vy = S.JUMP_V; r.mode = 'air'; r.airT = 0; r.coyote = r.buffer = 0; r.tapT = 0; r.flatT = 0; ev.push({ type: 'jump' }); }
function grab(r, slip, ev) { r.mode = 'climb'; r.slip = Math.min(5, slip); r.coyote = 0; r.vx = r.vy = r.vz = 0; r.dive = 0; r.climbed = 0; r.smooth = 0; ev.push({ type: 'grab', slip }); }
function splash(r, S, ev) { r.mode = 'swim'; r.swim = S.SWIM; r.dive = 0; r.vx = r.vy = r.vz = 0; r.y = -0.5; ev.push({ type: 'splash', x: r.x, z: r.z }); }
