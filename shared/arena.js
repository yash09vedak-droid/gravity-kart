// Bumper Sumo: bumper cars on a round platform, each trying to shove the others over the edge. Last car in wins the round;
// first to 2 rounds wins the match. Pure simulation (no drawing), deterministic from a seed, so a server can run it later.
// Coordinates: x, z on the floor (metres, ring centre at 0,0), heading h (radians, 0 = +z), speed along the heading v.
import { makeRng } from './core.js';

export const SUMO = {
  R0: 13,            // ring radius at the start (m)
  R_MIN: 4.5,        // the ring stops shrinking here
  SHRINK_AT: 20,     // seconds into a round before it starts to shrink
  SHRINK_RATE: 0.22, // m of radius lost per second
  CAR_R: 0.95,       // a car is a circle this big (its rubber bumper)
  V_MAX: 7.5, V_REV: 3.5, ACCEL: 9, BRAKE: 14, DRAG: 0.6,
  TURN: 2.8,         // rad/s of steering at walking pace (bumper cars turn even when nearly stopped)
  GRIP: 7,           // how fast sideways sliding dies away (1/s): low = icy, high = on rails
  SLIDE: 0.6, SLIDE_GRIP: 0.12, // after a hit a car skids: for this long its grip drops to this fraction
  BOUNCE: 0.85,      // restitution of the rubber bumpers
  DASH_V: 7, DASH_TIME: 0.35, DASH_COOL: 3, DASH_MASS: 2.2, // a dash: a burst of speed, and you hit twice as hard while it lasts
  EDGE: 0.35,        // a car is out once its centre is this far past the edge
  WIN_ROUNDS: 2, COUNTDOWN: 3, BREAK: 3.5, ROUND_MAX: 90,
};

// Match options (the Bumpy Karts menu): arena size, shrinking ring, rounds to win, bot difficulty, floor
export const ARENA_SIZES = { small: { R0: 9, R_MIN: 3.5 }, medium: { R0: 13, R_MIN: 4.5 }, large: { R0: 17, R_MIN: 5.5 } };
export const DIFFICULTY = { easy: 0.45, normal: 0.75, hard: 1 }; // bot skill: how sharply they aim, how well they time a dash, how soon they notice the edge
export function arenaConfig({ size = 'medium', shrink = true, rounds = 2, difficulty = 'normal', floor = 'normal' } = {}) {
  const z = ARENA_SIZES[size] || ARENA_SIZES.medium;
  return { ...SUMO, ...z, SHRINK_AT: shrink ? SUMO.SHRINK_AT : Infinity, SHRINK_RATE: SUMO.SHRINK_RATE * z.R0 / SUMO.R0, WIN_ROUNDS: Math.max(1, Math.min(3, rounds | 0 || 2)),
    BOT_SKILL: DIFFICULTY[difficulty] ?? DIFFICULTY.normal, GRIP: floor === 'icy' ? 1.8 : SUMO.GRIP, ACCEL: floor === 'icy' ? SUMO.ACCEL * 0.7 : SUMO.ACCEL, ICY: floor === 'icy', size, shrink: !!shrink, difficulty, floor };
}
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export function makeCar(id, isBot, rng) { return { id, isBot, rng, x: 0, z: 0, h: 0, v: 0, vx: 0, vz: 0, steer: 0, out: false, fall: 0, dash: 0, cool: 0, wins: 0, pushes: 0, lastHit: -1, lastHitT: 0, skill: 0.7 + rng() * 0.3, plan: 0, slide: 0 }; }

export function createArena({ humans = 1, bots = 5, seed = 1, options = {} } = {}) {
  const rng = makeRng(seed), cars = [], cfg = arenaConfig(options);
  for (let i = 0; i < bots + humans; i++) cars.push(makeCar(i, i < bots, rng));
  const A = { cfg, cars, rng, round: 0, phase: 'count', t: -cfg.COUNTDOWN, R: cfg.R0, winner: null, champion: null, events: [] };
  resetRound(A); return A;
}
// everyone back in a circle facing the middle
export function resetRound(A) {
  const S = A.cfg; A.round++; A.phase = 'count'; A.t = -S.COUNTDOWN; A.R = S.R0; A.winner = null;
  const n = A.cars.length, r = S.R0 * (n > 6 && S.R0 < 10 ? 0.7 : 0.62), off = A.rng() * Math.PI * 2;
  A.cars.forEach((c, i) => { const a = off + (i / n) * Math.PI * 2; Object.assign(c, { x: Math.sin(a) * r, z: Math.cos(a) * r, h: wrap(a + Math.PI), v: 0, vx: 0, vz: 0, steer: 0, out: false, fall: 0, dash: 0, cool: 0, lastHit: -1, slide: 0 }); });
}
const alive = (A) => A.cars.filter((c) => !c.out);

// The bot brain: pick the car easiest to shove out (near the edge, near me), come at it from the middle's side, dash when lined up.
function botInput(A, c) {
  const R = A.R, me = Math.hypot(c.x, c.z), sk = A.cfg.BOT_SKILL * c.skill;
  if (me > R - (1.2 + 1.4 * sk)) { // too close to the edge: head back toward the middle
    const want = Math.atan2(-c.x, -c.z); return { throttle: 1, steer: Math.max(-1, Math.min(1, -wrap(want - c.h) * 2)), dash: false };
  }
  let best = null, bestScore = -Infinity;
  for (const q of A.cars) {
    if (q === c || q.out) continue;
    const d = Math.hypot(q.x - c.x, q.z - c.z), edge = Math.hypot(q.x, q.z) / R;
    const score = edge * 6 - d * 0.35 + (q.lastHit === c.id ? -1 : 0) + (c.plan === q.id ? 1.5 : 0);
    if (score > bestScore) { bestScore = score; best = q; }
  }
  if (!best) return { throttle: 0, steer: 0, dash: false };
  c.plan = best.id;
  const qd = Math.hypot(best.x, best.z) || 1, ox = best.x / qd, oz = best.z / qd; // outward from the centre through the target
  const d = Math.hypot(best.x - c.x, best.z - c.z), lead = Math.min(1, d / 6);
  const tx = best.x - ox * 1.6 * lead + best.vx * 0.25, tz = best.z - oz * 1.6 * lead + best.vz * 0.25; // a point just inside it, then straight through it
  const want = Math.atan2(tx - c.x, tz - c.z), err = wrap(want - c.h);
  const lined = Math.abs(err) < 0.12 + 0.3 * (1 - sk) && d < 5.5 && c.cool <= 0 && c.rng() < 0.08 * sk;
  const wobble = (1 - sk) * Math.sin(A.t * 1.7 + c.id * 2.3) * 0.6; // easier bots weave and aim loosely
  return { throttle: Math.abs(err) > 1.9 ? -0.4 : 1, steer: Math.max(-1, Math.min(1, -err * (1.2 + 1.4 * sk) + wobble)), dash: lined };
}

// One car's motor, steering and grip for one tick (no collisions, no edge). Returns true when a dash starts.
// The server and the online client both use this, so a predicted car moves exactly like the real one.
export function driveCar(c, S, dt, inp, live) {
  const th = Math.max(-1, Math.min(1, inp.throttle || 0)), st = Math.max(-1, Math.min(1, inp.steer || 0));
  c.cool = Math.max(0, c.cool - dt); c.dash = Math.max(0, c.dash - dt);
  let dashed = false;
  if (inp.dash && c.cool <= 0 && live) { c.dash = S.DASH_TIME; c.cool = S.DASH_COOL; c.v = Math.min(S.V_MAX + S.DASH_V, Math.max(c.v, 0) + S.DASH_V); dashed = true; }
  // motor: speed along the heading
  const top = c.dash > 0 ? S.V_MAX + S.DASH_V : S.V_MAX;
  if (th > 0) c.v += (c.v < 0 ? S.BRAKE : S.ACCEL) * th * dt; else if (th < 0) c.v += (c.v > 0 ? S.BRAKE : S.ACCEL) * th * dt;
  else c.v -= Math.sign(c.v) * Math.min(Math.abs(c.v), S.DRAG * 3 * dt);
  c.v = Math.max(-S.V_REV, Math.min(top, c.v - c.v * S.DRAG * 0.15 * dt));
  c.steer += (st - c.steer) * Math.min(1, dt * 10);
  // steer +1 is a right turn: seen from above with +z ahead, the driver's right is toward -x
  c.h = wrap(c.h - c.steer * S.TURN * dt * (c.v >= 0 ? 1 : -1) * (0.55 + 0.45 * Math.min(1, Math.abs(c.v) / 4)));
  // velocity: blend toward the heading (grip); a shove leaves you sliding sideways for a moment
  c.slide = Math.max(0, c.slide - dt);
  const fx = Math.sin(c.h), fz = Math.cos(c.h), g = Math.min(1, S.GRIP * (c.slide > 0 ? S.SLIDE_GRIP : 1) * dt);
  c.vx += (fx * c.v - c.vx) * g; c.vz += (fz * c.v - c.vz) * g;
  c.x += c.vx * dt; c.z += c.vz * dt;
  return dashed;
}

// One tick. inputs: car id -> { throttle -1..1, steer -1..1, dash }. Returns events: bump, dash, out, round, match.
export function stepArena(A, dt, inputs) {
  const ev = [], S = A.cfg; A.t += dt;
  if (A.phase === 'count' && A.t >= 0) { A.phase = 'play'; ev.push({ type: 'go', round: A.round }); }
  if (A.phase === 'break' || A.phase === 'done') for (const c of A.cars) if (c.out) { c.fall += dt; c.x += c.vx * dt; c.z += c.vz * dt; } // the losers keep falling
  if (A.phase === 'break') { if (A.t >= S.BREAK) { if (A.champion !== null) { A.phase = 'done'; } else { resetRound(A); ev.push({ type: 'round', round: A.round }); } } return finish(A, ev); }
  else if (A.phase === 'done') return finish(A, ev);
  if (A.phase === 'play' && A.t > S.SHRINK_AT) A.R = Math.max(S.R_MIN, A.R - S.SHRINK_RATE * dt);
  const live = A.phase === 'play';
  for (const c of A.cars) {
    if (c.out) { c.fall += dt; c.x += c.vx * dt; c.z += c.vz * dt; continue; } // tumbling off the edge
    const inp = live ? (c.isBot ? botInput(A, c) : inputs?.get(c.id) || {}) : {};
    if (driveCar(c, S, dt, inp, live)) ev.push({ type: 'dash', id: c.id });
  }
  // bumper against bumper: equal circles, momentum swapped along the line between them, a dashing car counts heavier
  const C = A.cars.filter((c) => !c.out);
  for (let i = 0; i < C.length; i++) for (let j = i + 1; j < C.length; j++) {
    const a = C[i], b = C[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), min = S.CAR_R * 2;
    if (d >= min || d < 1e-6) continue;
    const nx = dx / d, nz = dz / d, ma = a.dash > 0 ? S.DASH_MASS : 1, mb = b.dash > 0 ? S.DASH_MASS : 1, over = min - d;
    a.x -= nx * over * mb / (ma + mb); a.z -= nz * over * mb / (ma + mb); b.x += nx * over * ma / (ma + mb); b.z += nz * over * ma / (ma + mb);
    const rel = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
    if (rel >= 0) continue; // already moving apart
    const jimp = (-(1 + S.BOUNCE) * rel) / (1 / ma + 1 / mb);
    a.vx -= (jimp / ma) * nx; a.vz -= (jimp / ma) * nz; b.vx += (jimp / mb) * nx; b.vz += (jimp / mb) * nz;
    // the car hit loses its own drive along the hit, so a shove carries it; remember who shoved whom (for the push-out credit)
    // each car's own drive takes on the part of its new velocity that lies along its heading; the rest is a skid
    for (const c of [a, b]) { c.v = Math.max(-S.V_REV, Math.min(S.V_MAX + S.DASH_V, c.vx * Math.sin(c.h) + c.vz * Math.cos(c.h))); }
    const hard = jimp > 2; if (hard) { (ma >= mb ? b : a).slide = S.SLIDE; if (ma === mb) a.slide = b.slide = S.SLIDE * 0.6; }
    a.lastHit = b.id; b.lastHit = a.id; a.lastHitT = b.lastHitT = A.t;
    ev.push({ type: 'bump', a: a.id, b: b.id, power: -rel });
  }
  // over the edge?
  if (live) for (const c of A.cars) {
    if (c.out || Math.hypot(c.x, c.z) < A.R + S.EDGE) continue;
    c.out = true; c.fall = 0; const by = c.lastHit >= 0 && A.t - c.lastHitT < 3 ? c.lastHit : -1;
    if (by >= 0) A.cars[by].pushes++;
    ev.push({ type: 'out', id: c.id, by, left: alive(A).length });
  }
  if (live) {
    const left = alive(A);
    if (left.length <= 1 || A.t >= S.ROUND_MAX) {
      const w = left.length === 1 ? left[0] : left.length > 1 ? left.reduce((p, q) => (Math.hypot(q.x, q.z) < Math.hypot(p.x, p.z) ? q : p)) : null; // time up: closest to the middle wins
      A.winner = w ? w.id : null; if (w) w.wins++;
      A.phase = 'break'; A.t = 0;
      if (w && w.wins >= S.WIN_ROUNDS) A.champion = w.id;
      ev.push({ type: 'roundEnd', round: A.round, winner: A.winner, champion: A.champion });
    }
  }
  return finish(A, ev);
}
function finish(A, ev) { A.events = ev; return ev; }

// ---------- online: what a snapshot carries ----------
// A car as a short array: [id, x, z, h, vx, vz, v, steer, dash, cool, slide, fall, out, wins, pushes]
const r3 = (x) => Math.round(x * 1000) / 1000;
export const packCar = (c) => [c.id, r3(c.x), r3(c.z), r3(c.h), r3(c.vx), r3(c.vz), r3(c.v), r3(c.steer), r3(c.dash), r3(c.cool), r3(c.slide), r3(c.fall), c.out ? 1 : 0, c.wins, c.pushes];
export function unpackCar(a, c) {
  [, c.x, c.z, c.h, c.vx, c.vz, c.v, c.steer, c.dash, c.cool, c.slide, c.fall] = a;
  c.out = a[12] === 1; c.wins = a[13]; c.pushes = a[14]; return c;
}
// The match itself: ring size, phase, clock, round, winners
export const packMatch = (A) => ({ R: r3(A.R), ph: A.phase, t: r3(A.t), rd: A.round, w: A.winner, ch: A.champion });
export function unpackMatch(m, A) { A.R = m.R; A.phase = m.ph; A.t = m.t; A.round = m.rd; A.winner = m.w; A.champion = m.ch; return A; }
