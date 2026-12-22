// Dunk Dash course 3, Short climb (v1.74.0): zone 1 of the mountain, under fire. The free runner of the Climb gym (shared/hill.js) goes up a
// wide 10 m rock face to the camp while bots on rock stacks in the pool fire water balloons from slingshots. Plan:
// docs/dunk-dash-plan-short-long.md. Pure simulation (no drawing), seeded, 120 Hz. World as in hill.js; the face looks toward +z, at the stacks.
// The face: beach, a rough step you can climb anywhere, ledge 1, a smooth band (only its chutes and a ramp go up), ledge 2, another band, the camp.
import { makeRng } from './core.js';
import { BRIDGE, DIFFICULTY } from './bridge.js';
import { HILL, mapFrom, heightAt, newRunner, moveFree, knock } from './hill.js';

export const MOUNT = {
  ...HILL, H1: 10.6, L1: 3, L2: 6.8, HALF_W: 12.5,
  FOOT1: 5.2, FOOT2: 1.6, FOOT3: -1.6, BACK: -8.5, // where each step starts (z), and the back edge
  CHUTES2: [-6, 1.5], CHUTES3: [-10, 6], CHUTE_W: 1.5, CHUTE_D: 1.7, RAMP: [5, 12], RAMP_D: 1.7, // the ways up the smooth bands: x of each chute (half width, depth); the walkable ramp
  ROCKS: [[-3.5, 3.4, 1.4], [3.6, 3.5, 1.5], [9, 3.4, 1.3], [-8, 0.6, 1.5], [-2, 0.5, 1.4], [8.8, 0.5, 1.4], [-6.5, 7.6, 1.4], [5, 7.8, 1.5]], // boulders to hide behind: x, z, height
  FLAG: { x: 0, z: -5.2 },
  // slingshots: the bridge's balloons (same speed, gravity and arc limits) from rock stacks about 12 m off the face
  GUN_Z: 17.5, GUN_Y: 1.5, MUZZLE: 1.5, GUN_X: 10, V_SHOT: BRIDGE.V_SHOT, BALL_GRAV: BRIDGE.BALL_GRAV, BALL_R: BRIDGE.BALL_R, BALL_LIFE: BRIDGE.BALL_LIFE, PITCH_MIN: BRIDGE.PITCH_MIN, PITCH_MAX: 1.45,
  PULL_TIME: 0.8, RELOAD: 0.9, WAIT: [0.6, 3.0], FIRST: 2.5, BREATHE: 2.2, // draw, load, a pause between shots; no shots for the first seconds; after a hit everyone gives the runner a moment
  HIT_IMMUNE: 1.2, KICK: 2.4, WET_R: 1.3, WET_T: 4, // no second hit for this long; push; a burst balloon wets the rock this wide for this long
};
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export function makeFace(seed = 1, S = MOUNT) {
  const rng = makeRng(seed), p = Array.from({ length: 6 }, () => rng() * 6.28);
  const wave = (x) => 0.45 * Math.sin(x * 0.5 + p[0]) + 0.3 * Math.sin(x * 1.1 + p[1]), rough = (x, z) => Math.sin(x * 2.3 + p[2]) * Math.sin(z * 2.9 + p[3]) + 0.6 * Math.sin(x * 4.1 + p[4]) * Math.sin(z * 3.7 + p[5]);
  return mapFrom((x, z) => {
    const w = wave(x), side = Math.abs(x) - (S.HALF_W + w * 0.6);
    if (side > 0 && z < S.FOOT1 + 2) return -2; // the ends of the face: straight into the pool
    const f1 = S.FOOT1 + w, f2 = S.FOOT2, f3 = S.FOOT3, n = rough(x, z);
    if (z > f1) { const beach = 0.75 + Math.min(0, (9.2 - z) * 0.9) - Math.max(0, Math.abs(x) - 10) * 0.6 + n * 0.05; return Math.max(-2, beach); } // the beach, down into the water
    if (z < S.BACK) return Math.max(-2, S.H1 - (S.BACK - z) * 6);
    // a smooth band: one cell from the lower ledge to the upper one; a chute is a rough groove cut back into it
    const band = (foot, lo, hi, chutes) => { if (z > foot) return lo; for (const c of chutes) if (Math.abs(x - c) <= S.CHUTE_W && z > foot - S.CHUTE_D) return lo + clamp((foot - z) / S.CHUTE_D, 0, 1) * (hi - lo) + n * 0.16; return hi; };
    let y;
    if (z > f2 || (z > f2 - S.RAMP_D && x > S.RAMP[0])) {
      y = 0.75 + clamp((f1 - z) / 1.25, 0, 1) * (S.L1 - 0.75) + n * (z > f1 - 1.25 ? 0.2 : 0.05);
      if (z <= f2) y = S.L1 + clamp((x - S.RAMP[0]) / (S.RAMP[1] - 0.6 - S.RAMP[0]), 0, 1) * (S.L2 - S.L1) + n * 0.04; // the ramp
    } else if (z > f3) y = band(f2, S.L1, S.L2, S.CHUTES2) + (z < f2 - S.CHUTE_D ? n * 0.05 : 0);
    else y = band(f3, S.L2, S.H1, S.CHUTES3) + (z < f3 - S.CHUTE_D ? n * 0.05 : 0);
    for (const [bx, bz, bh] of S.ROCKS) { const d = Math.hypot((x - bx) * 0.9, z - bz); if (d < 0.8) y += bh * (1 - (d / 0.8) ** 3) * (bz > S.FOOT1 ? 1 : 1); }
    return y;
  }, S.N, S.CELL);
}
// ways to the camp, as points to walk or climb to (used by the balance runs and, later, the bot runner)
export const ROUTES = [
  [[-6, 6], [-6, 3], [-6, -0.8], [-10, -0.6], [-10, -4], [0, -5.2]],
  [[1.5, 6], [1.5, 3], [1.5, -0.8], [6, -0.6], [6, -4], [0, -5.2]],
  [[6, 6], [6, 2.6], [6, 0.8], [11.4, 0.8], [11.2, -0.6], [6, -0.7], [6, -4], [0, -5.2]],
];

export function createMount({ players = [{}, { isBot: true }, { isBot: true }, { isBot: true }, { isBot: true }], seed = 7, options = {} } = {}) {
  const diff = DIFFICULTY[options.difficulty] ? options.difficulty : 'normal', cfg = { ...MOUNT, L: MOUNT.H1, TIME: 1e9, length: 'mount', difficulty: diff, BOT_SKILL: DIFFICULTY[diff] }, map = makeFace(3, cfg), rng = makeRng(seed);
  const guns = players.map((q, i) => ({ id: i })).slice(1), n = guns.length;
  const B = { kind: 'hill', mount: true, cfg, map, rng, flag: cfg.FLAG, players: players.map((q, i) => ({ id: i, score: 0 })), round: 1, rounds: 1, phase: 'play', balls: [], wets: [], ballN: 0, best: null, last: null, start: { x: 0, z: 8, face: 0 }, runner: null };
  B.cannons = guns.map((g, i) => ({ id: g.id, k: i, x: n > 1 ? -cfg.GUN_X + (2 * cfg.GUN_X * i) / (n - 1) : 0, z: cfg.GUN_Z, y: cfg.GUN_Y, yaw: 0, pitch: 1, pull: 0, pulling: false, reload: 0, wait: 0, move: 0, ammo: 6, load: Math.floor(rng() * 6), go: false }));
  begin(B); return B;
}
function begin(B) {
  B.runner = newRunner(B); Object.assign(B.runner, { immune: 0, mvx: 0, mvy: 0, mvz: 0, wet: false }); B.t = 0; B.hits = B.falls = B.swims = 0; B.going = B.topped = false; B.balls = []; B.wets = []; B.calm = B.cfg.FIRST;
  for (const c of B.cannons) { c.pulling = false; c.pull = 0; c.reload = 0; c.wait = B.rng() * 2; }
}
export const muzzleOf = (S, c) => ({ x: c.x, y: c.y + S.MUZZLE, z: c.z });
// the angle that carries a balloon d metres out and h metres up: the flat arc if it is allowed, else the high lob; null = out of reach
export function pitchTo(S, d, h) {
  const v2 = S.V_SHOT ** 2, g = S.BALL_GRAV, q = v2 * v2 - g * (g * d * d + 2 * h * v2); if (q < 0) return null;
  const lowA = Math.atan((v2 - Math.sqrt(q)) / (g * d)), high = Math.atan((v2 + Math.sqrt(q)) / (g * d)), a = lowA >= S.PITCH_MIN ? lowA : high; return a <= S.PITCH_MAX ? a : null;
}
// where and when a balloon will burst on the rock (for the shadow on the rock and the bots)
export function landingOf(B, b, max = 3) {
  const S = B.cfg; for (let t = 0; t < max; t += 0.03) { const x = b.x + b.vx * t, z = b.z + b.vz * t, y = b.y + b.vy * t - 0.5 * S.BALL_GRAV * t * t; if (y <= 0 || y - S.BALL_R <= heightAt(B.map, x, z)) return { x, y: Math.max(0, y), z, t }; } return null;
}
const wetAt = (B, r) => B.wets.some((w) => Math.hypot(r.x - w.x, (r.y - w.y) * 0.8, r.z - w.z) < w.r);

export function stepMount(B, dt, inputs = new Map()) {
  const ev = [], S = B.cfg, r = B.runner, i = inputs.get(r.id) || {};
  if (i.reset && !B.resetHeld) { begin(B); B.resetHeld = true; return [{ type: 'reset' }]; }
  B.resetHeld = !!i.reset; if (!B.going && (i.mx || i.my || i.hold)) B.going = true; if (B.going && !B.topped) B.t += dt;
  // the runner
  const ox = r.x, oy = r.y, oz = r.z; r.immune = Math.max(0, r.immune - dt); r.wet = B.wets.length > 0 && wetAt(B, r);
  moveFree(B.map, r, i, dt, ev, S);
  const k = Math.min(1, dt * 6); r.mvx += ((r.x - ox) / dt - r.mvx) * k; r.mvy += ((r.y - oy) / dt - r.mvy) * k; r.mvz += ((r.z - oz) / dt - r.mvz) * k; // how it really moves (the bots lead their shots by this)
  for (const e of ev) if (e.type === 'splash') B.swims++;
  if (!B.topped && r.mode === 'ground' && r.y > S.H1 - 0.8 && Math.hypot(r.x - B.flag.x, r.z - B.flag.z) < 1.6) { B.topped = true; B.last = B.t; const best = B.best === null || B.t < B.best; if (best) B.best = B.t; ev.push({ type: 'top', t: B.t, best, hits: B.hits }); }
  for (const w of B.wets) w.t -= dt; B.wets = B.wets.filter((w) => w.t > 0);
  // the slingshots
  if (B.going) B.calm = Math.max(0, B.calm - dt);
  for (const c of B.cannons) stepGun(B, c, dt, ev);
  // the balloons
  for (const b of B.balls) {
    b.age += dt; b.vy -= S.BALL_GRAV * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    if (r.immune <= 0 && r.mode !== 'swim' && r.grace <= 0 && !B.topped) { // a capsule round the buddy
      const cy = clamp(b.y, r.y + S_LOW, r.y + S_HIGH), d = Math.hypot(b.x - r.x, b.y - cy, b.z - r.z);
      if (d < BRIDGE.R_RAD + S.BALL_R) {
        b.dead = true; r.immune = S.HIT_IMMUNE; B.hits++; B.players[b.by].score += 1; B.calm = Math.max(B.calm, S.BREATHE * lerp3(1.6, 0.8, S.BOT_SKILL)); const side = Math.sign(r.x - b.x) || 1, was = r.mode;
        knock(r, side * S.KICK, 0, S); B.wets.push({ x: r.x, y: r.y, z: r.z, r: S.WET_R * 0.8, t: S.WET_T * 0.6, n: b.n }); ev.push({ type: 'hit', by: b.by, x: b.x, y: b.y, z: b.z, col: b.col, side, climbing: was === 'climb' || was === 'mantle' }); continue;
      }
    }
    const h = heightAt(B.map, b.x, b.z);
    if (b.y - S.BALL_R <= h && h > 0 && Math.abs(b.x) < 16 && Math.abs(b.z) < 16) { b.dead = true; B.wets.push({ x: b.x, y: Math.max(b.y, h - 1), z: b.z, r: S.WET_R, t: S.WET_T, n: b.n }); ev.push({ type: 'pop', x: b.x, y: b.y, z: b.z, col: b.col, on: 'rock' }); } else if (b.y <= 0 || b.age > S.BALL_LIFE) { b.dead = true; ev.push({ type: 'pop', x: b.x, y: 0, z: b.z, col: b.col, on: 'water' }); }
  }
  B.balls = B.balls.filter((b) => !b.dead);
  return ev;
}
const S_LOW = BRIDGE.R_LOW, S_HIGH = BRIDGE.R_HIGH;
// a bot shooter: load, wait a little, draw the band while following the runner, let go a little ahead of where it is going
function stepGun(B, c, dt, ev) {
  const S = B.cfg, r = B.runner; c.reload = Math.max(0, c.reload - dt);
  if (!B.going || B.topped || r.mode === 'swim') { c.pulling = false; c.pull = 0; return; }
  if (!c.pulling) {
    if (c.reload > 0) return; c.wait -= dt; if (c.wait > 0 || B.calm > 0) return;
    const sg = lerp3(1.9, 0.4, S.BOT_SKILL), g = () => (B.rng() + B.rng() + B.rng() - 1.5) * 1.6; c.pulling = true; c.pull = 0; c.err = [g() * sg, g() * sg * 0.7]; c.lead = lerp3(0.1, 1, S.BOT_SKILL) * (0.8 + 0.25 * B.rng());
  }
  c.pull = Math.min(1, c.pull + dt / S.PULL_TIME);
  const m = muzzleOf(S, c); let T = 1, a = null, tx = r.x, ty = r.y, tz = r.z;
  for (let n = 0; n < 3; n++) { tx = r.x + c.err[0] + r.mvx * T * c.lead; ty = r.y + 0.6 + c.err[1] + r.mvy * T * c.lead; tz = r.z + r.mvz * T * c.lead; const d = Math.hypot(tx - m.x, tz - m.z); a = pitchTo(S, d, ty - m.y); if (a === null) break; T = d / (S.V_SHOT * Math.cos(a)); }
  c.yaw = Math.atan2(tx - m.x, -(tz - m.z)); if (a !== null) c.pitch = a;
  if (c.pull < 1) return;
  c.pulling = false; c.pull = 0; c.reload = S.RELOAD; c.wait = lerp3(S.WAIT[0], S.WAIT[1], B.rng()) * lerp3(1.5, 0.8, S.BOT_SKILL) * (0.4 + 0.15 * B.cannons.length); if (a === null) return;
  const vh = S.V_SHOT * Math.cos(c.pitch), col = c.load; c.load = Math.floor(B.rng() * 6);
  B.balls.push({ n: ++B.ballN, by: c.id, x: m.x, y: m.y, z: m.z, vx: Math.sin(c.yaw) * vh, vy: S.V_SHOT * Math.sin(c.pitch), vz: -Math.cos(c.yaw) * vh, age: 0, col }); ev.push({ type: 'fire', id: c.id, next: c.load, x: m.x, y: m.y, z: m.z });
}
const lerp3 = (a, b, t) => a + (b - a) * t;
