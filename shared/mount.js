// Dunk Dash course 3, Short climb (v1.75.0): one 10 m tier of the climb, built from foam blocks over the pool (Yash, 22 Dec: "jumps,
// stones to hide behind, ramps like the bridge and Wrecking Run, loads of chaos"). The Long climb will stack three tiers (30 m).
// Plan: docs/dunk-dash-plan-short-long.md. Pure simulation (no drawing), seeded, 120 Hz. The free runner is shared/hill.js (moveFree);
// the blocks give its ground heights directly (map.fn), and they change while you play (a wobbly block tips, cover topples).
// World: the course runs along +x and rises; the front shooters are at +z, two more at the ends (side hits, from behind and ahead).
//   beach -> three jump blocks over the water (the 2nd wobbles, the 3rd has the bounce pad) -> the terrace with cover walls and stones
//   -> the climbing wall -> the ledge -> rope swing over the water -> the landing -> the striped ramp -> the camp flag.
import { makeRng } from './core.js';
import { BRIDGE, DIFFICULTY } from './bridge.js';
import { HILL, heightAt, newRunner, moveFree, knock } from './hill.js';

const tan = (deg) => Math.tan((deg * Math.PI) / 180), clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp3 = (a, b, t) => a + (b - a) * t;
export const MOUNT = {
  ...HILL, N: 184, CELL: 0.25, SLOPE_E: 0.03, REST_T: 1e9, // a 46 m world; slopes measured over 3 cm (block edges are sharp); no "last flat spot": you go back to the section you were on
  H1: 10.6, BEACH: 0.6, TERRACE: 4.6, LEDGE: 7.6, CAMP: 10.6, WATER: -2, WALL_DEG: 70, COVER_H: 1.7,
  PAD: { x: -6.15, z: -0.25, r: 0.62 }, BOUNCE_H: 4.2, BOUNCE_PUSH: 3.4, // the bounce pad: how high it throws you, and a push toward the terrace
  WOBBLE_K: 10, WOBBLE_DAMP: 3, WOBBLE_PUSH: 7, WOBBLE_KICK: 0.12, WOBBLE_MAX: 0.5, WOBBLE_DRIFT: 1.3, // the wobbly block: spring back, damping, your weight, a landing kick, most tilt (rad), how fast it slides you to its low side
  TOPPLE_HITS: 3,                                                    // balloon bursts before a cover wall falls over
  ROPE: { x: 12.1, y: 13.6, z: 3.2, L: 4.4, HANG: 1.7, REACH: 0.85, PUMP: 1.4, DAMP: 0.05, IDLE_DAMP: 0.7, SIDE_DAMP: 1.4, SIDE_K: 1.5, MAX: 1.25, LET_GO_VY: 1, HIT_KEEP: 0.67, KICK: 2.2, COOL: 0.5 },
  FLAG: { x: 16.3, z: -7 },
  GUNS: [[2, 1.5, 14], [22, 4, -1], [-8, 1.5, 14], [-22, 3, 1], [12, 1.5, 14]], // rock stacks (x, top, z): front first, then the ends; filled in this order
  POOL_HALF: 24, POOL_L: 40, CZ: -20,                                  // the pool round it (for drawing)
  MUZZLE: 1.5, V_SHOT: BRIDGE.V_SHOT, BALL_GRAV: BRIDGE.BALL_GRAV, BALL_R: BRIDGE.BALL_R, BALL_LIFE: BRIDGE.BALL_LIFE, PITCH_MIN: BRIDGE.PITCH_MIN, PITCH_MAX: 1.45,
  PULL_TIME: 0.8, RELOAD: 0.9, WAIT: [0.6, 3.0], FIRST: 2.5, BREATHE: 2.2, // draw, load, a pause between shots; no shots for the first seconds; after a hit everyone gives the runner a moment
  STREAK_T: 10, STREAK_CALM: 0.7, HIT_IMMUNE: 1.2, KICK: 2.4, WET_R: 1.3, WET_T: 4, // no second hit for this long; push (the way the balloon was flying); a burst wets the blocks this wide for this long
};

// the blocks. kind: what it is (for drawing); top: height of its flat top; slope: { axis, from, to, at0, at1 } for the climbing wall and the ramp
export function makeBlocks(S = MOUNT) {
  const T = S.TERRACE, L = S.LEDGE, C = S.CAMP, wall = (L - T) / tan(S.WALL_DEG);
  const b = (kind, x0, x1, z0, z1, top, more = {}) => ({ kind, x0, x1, z0, z1, top, ...more });
  return [
    b('beach', -19.5, -14, -4, 4, S.BEACH),
    b('jump', -12.5, -11, -1, 0.5, 1.0), b('jump', -9.7, -8.2, -0.2, 1.3, 1.4, { wobble: { tx: 0, tz: 0, wx: 0, wz: 0 } }), b('jump', -6.9, -5.4, -1, 0.5, 1.8, { pad: true }),
    b('terrace', -4, 6 + wall, -5, 5, T),
    b('cover', -2.5, -0.3, 2, 2.7, T + S.COVER_H, { hits: 0 }), b('cover', 1.2, 1.9, -1.5, 0.7, T + S.COVER_H, { hits: 0 }), b('cover', 2.8, 5, 1.6, 2.3, T + S.COVER_H, { hits: 0 }), b('cover', -1.2, 1, -4.2, -3.5, T + S.COVER_H, { hits: 0 }),
    b('stone', -1, 0.2, -2.5, -1.3, T + 1), b('stone', 3.4, 4.4, -0.8, 0.2, T + 1.1), b('stone', -3.3, -2.5, -1, -0.2, T + 0.9),
    b('climb', 6, 6 + wall, -3, 3, L, { slope: { axis: 'x', a: 6, b: 6 + wall, ya: T, yb: L } }),
    b('ledge', 6 + wall, 10.2, -5, 5, L),
    b('land', 14.6, 18.6, 1, 5.5, L),
    b('ramp', 14.6, 18, -5, 1, C, { slope: { axis: 'z', a: 1, b: -5, ya: L, yb: C } }),
    b('camp', 13, 19.5, -9, -5, C),
  ];
}
// height of one block at (x, z), or -Infinity off it
function blockAt(k, x, z) {
  const e = 1e-6; if (x < k.x0 - e || x > k.x1 + e || z < k.z0 - e || z > k.z1 + e) return -Infinity;
  if (k.slope) { const q = k.slope, u = q.axis === 'x' ? x : z; return lerp3(q.ya, q.yb, clamp((u - q.a) / (q.b - q.a), 0, 1)); }
  if (k.wobble) { const cx = (k.x0 + k.x1) / 2, cz = (k.z0 + k.z1) / 2; return k.top + Math.tan(k.wobble.tx) * (x - cx) + Math.tan(k.wobble.tz) * (z - cz); }
  return k.top;
}
const evalAt = (B, x, z) => { let h = B.cfg.WATER; for (const k of B.blocks) { const y = blockAt(k, x, z); if (y > h) h = y; } return h; };
const inside = (k, x, z, m = 0) => x > k.x0 - m && x < k.x1 + m && z > k.z0 - m && z < k.z1 + m;
// where a fall into the pool sends you back to: the start of the section you last stood on
const CHECKPOINTS = (S) => [
  { kinds: ['beach', 'jump'], x: -16.5, z: 0, face: -Math.PI / 2 },
  { kinds: ['terrace', 'cover', 'stone', 'climb'], x: -3, z: 0, face: -Math.PI / 2 },
  { kinds: ['ledge'], x: 8.4, z: 1.5, face: -Math.PI / 2 },
  { kinds: ['land', 'ramp'], x: 16.3, z: 3.6, face: 0 },
];

export function createMount({ players = [{}, { isBot: true }, { isBot: true }, { isBot: true }, { isBot: true }], seed = 7, options = {} } = {}) {
  const diff = DIFFICULTY[options.difficulty] ? options.difficulty : 'normal', cfg = { ...MOUNT, L: MOUNT.H1, TIME: 1e9, length: 'mount', difficulty: diff, BOT_SKILL: DIFFICULTY[diff] };
  const B = { kind: 'hill', mount: true, cfg, rng: makeRng(seed), flag: cfg.FLAG, players: players.map((q, i) => ({ id: i, score: 0 })), round: 1, rounds: 1, phase: 'play', balls: [], wets: [], ballN: 0, best: null, last: null, start: { x: -16.5, z: 0, face: -Math.PI / 2 }, runner: null };
  B.cannons = players.slice(1).map((q, i) => { const [x, y, z] = cfg.GUNS[i % cfg.GUNS.length]; return { id: i + 1, k: i, x: x + Math.floor(i / cfg.GUNS.length) * 3, z, y, yaw: 0, pitch: 1, pull: 0, pulling: false, reload: 0, wait: 0, ammo: 6, load: Math.floor(B.rng() * 6) }; });
  begin(B); return B;
}
function begin(B) {
  const S = B.cfg; B.blocks = makeBlocks(S); B.map = { fn: (x, z) => evalAt(B, x, z), n: S.N, cell: S.CELL, e: S.SLOPE_E }; B.cps = CHECKPOINTS(S);
  const R = S.ROPE; B.rope = { x: R.x, y: R.y - R.L, z: R.z, vx: 0, vy: 0, vz: 0, held: false };
  B.runner = newRunner(B); Object.assign(B.runner, { immune: 0, mvx: 0, mvy: 0, mvz: 0, wet: false, cool: 0, cp: 0 }); B.t = 0; B.hits = B.falls = B.swims = 0; B.going = B.topped = false; B.runner.recent = []; B.balls = []; B.wets = []; B.calm = S.FIRST;
  for (const c of B.cannons) { c.pulling = false; c.pull = 0; c.reload = 0; c.wait = B.rng() * 2; }
}
export const muzzleOf = (S, c) => ({ x: c.x, y: c.y + S.MUZZLE, z: c.z });
// the angle that carries a balloon d metres out and h metres up: the flat arc if it is allowed, else the high lob; null = out of reach
export function pitchTo(S, d, h) {
  const v2 = S.V_SHOT ** 2, g = S.BALL_GRAV, q = v2 * v2 - g * (g * d * d + 2 * h * v2); if (q < 0) return null;
  const lowA = Math.atan((v2 - Math.sqrt(q)) / (g * d)), high = Math.atan((v2 + Math.sqrt(q)) / (g * d)), a = lowA >= S.PITCH_MIN ? lowA : high; return a <= S.PITCH_MAX ? a : null;
}
// where and when a balloon will burst (for the shadow and ring on the blocks)
export function landingOf(B, b, max = 3) {
  const S = B.cfg; for (let t = 0; t < max; t += 0.03) { const x = b.x + b.vx * t, z = b.z + b.vz * t, y = b.y + b.vy * t - 0.5 * S.BALL_GRAV * t * t; if (y <= 0 || y - S.BALL_R <= heightAt(B.map, x, z)) return { x, y: Math.max(0, y), z, t }; } return null;
}
const wetAt = (B, r) => B.wets.some((w) => Math.hypot(r.x - w.x, (r.y - w.y) * 0.8, r.z - w.z) < w.r);
const onBlock = (B, k, r) => (r.mode === 'ground' || r.mode === 'slide') && inside(k, r.x, r.z) && Math.abs(r.y - blockAt(k, r.x, r.z)) < 0.25;

// the rope: a pendulum that always swings (rope end x, y, z and its speed); held: the runner hangs on it
function stepRopeEnd(B, dt, pump) {
  const S = B.cfg, R = S.ROPE, p = B.rope; p.vy -= S.GRAV * dt;
  if (pump) p.vx += pump * R.PUMP * dt;
  const keep = Math.exp(-(p.held ? R.DAMP : R.IDLE_DAMP) * dt - (R.y - p.y < R.L * Math.cos(R.MAX) ? 6 * dt : 0)); /* above MAX the swing is braked: no loops over the top */ p.vx *= keep; p.vy *= keep; p.vz = p.vz * keep * Math.exp(-R.SIDE_DAMP * dt) - (p.z - R.z) * R.SIDE_K * dt; // a sideways wobble settles in a few swings (you steer back into line)
  p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
  const ux = p.x - R.x, uy = p.y - R.y, uz = p.z - R.z, l = Math.hypot(ux, uy, uz) || 1; p.x = R.x + (ux / l) * R.L; p.y = R.y + (uy / l) * R.L; p.z = R.z + (uz / l) * R.L;
  const out = (p.vx * ux + p.vy * uy + p.vz * uz) / l; p.vx -= (ux / l) * out; p.vy -= (uy / l) * out; p.vz -= (uz / l) * out; // a rope: no speed along it
}
const ropeAngle = (B) => { const R = B.cfg.ROPE, p = B.rope; return Math.acos(clamp((R.y - p.y) / R.L, -1, 1)); };
function ride(B, r, inp, dt, ev) {
  const S = B.cfg, R = S.ROPE, p = B.rope, press = !!inp.hold && !r.held; r.held = !!inp.hold; r.immune = Math.max(0, r.immune);
  let mx = +inp.mx || 0, my = +inp.my || 0; const yaw = +inp.yaw || 0, wx = -Math.sin(yaw) * my + Math.cos(yaw) * mx, wl = Math.hypot(wx, -Math.cos(yaw) * my - Math.sin(yaw) * mx);
  const dir = wl > 0.2 ? Math.sign(wx) * Math.min(1, Math.abs(wx) / wl) : 0; // forward and back along the swing (the course runs along x)
  const pump = dir && (dir * p.vx > 0 || Math.abs(p.vx) < 0.4) && ropeAngle(B) < R.MAX ? dir : 0; // like a real swing: push the way you are already going
  stepRopeEnd(B, dt, pump);
  r.x = p.x; r.y = p.y - R.HANG; r.z = p.z; r.vx = p.vx; r.vy = p.vy; r.vz = p.vz; r.face = -Math.PI / 2; r.swing = pump;
  if (press) { letGo(r, R, ev); r.vy += R.LET_GO_VY; ev.push({ type: 'jump' }); return; }
  if (r.y < heightAt(B.map, r.x, r.z) - 0.02) { letGo(r, R, ev); r.y = heightAt(B.map, r.x, r.z); } // feet touch a block: you step off
}
function letGo(r, R, ev) { r.mode = 'air'; r.airT = 0; r.coyote = r.buffer = 0; r.tapT = 9; r.cool = R.COOL; r.swing = 0; ev.push({ type: 'letgo', rope: true }); }
function tryRope(B, r, ev) {
  const R = B.cfg.ROPE, p = B.rope; if (r.mode !== 'air' || r.dive || r.cool > 0) return;
  const hx = r.x, hy = r.y + R.HANG, hz = r.z, ax = p.x - R.x, ay = p.y - R.y, az = p.z - R.z, t = clamp(((hx - R.x) * ax + (hy - R.y) * ay + (hz - R.z) * az) / (R.L * R.L), 0, 1);
  if (Math.hypot(hx - (R.x + ax * t), hy - (R.y + ay * t), hz - (R.z + az * t)) > R.REACH) return;
  const ux = hx - R.x, uy = hy - R.y, uz = hz - R.z, l = Math.hypot(ux, uy, uz) || 1; Object.assign(p, { x: R.x + (ux / l) * R.L, y: R.y + (uy / l) * R.L, z: R.z + (uz / l) * R.L, vx: r.vx, vy: r.vy, vz: r.vz, held: true });
  stepRopeEnd(B, 0, 0); r.mode = 'rope'; r.dive = 0; r.held = true; ev.push({ type: 'grab', rope: true, slip: 0 });
}

export function stepMount(B, dt, inputs = new Map()) {
  const ev = [], S = B.cfg, r = B.runner, i = inputs.get(r.id) || {};
  if (i.reset && !B.resetHeld) { begin(B); B.resetHeld = true; return [{ type: 'reset' }]; }
  B.resetHeld = !!i.reset; if (!B.going && (i.mx || i.my || i.hold)) B.going = true; if (B.going && !B.topped) B.t += dt;
  const ox = r.x, oy = r.y, oz = r.z; r.immune = Math.max(0, r.immune - dt); r.cool = Math.max(0, r.cool - dt); r.wet = B.wets.length > 0 && wetAt(B, r);
  if (r.mode === 'rope') ride(B, r, i, dt, ev); else { B.rope.held = false; stepRopeEnd(B, dt, 0); moveFree(B.map, r, i, dt, ev, S); tryRope(B, r, ev); }
  // the bounce pad
  const pad = S.PAD; if (r.mode === 'ground' && Math.hypot(r.x - pad.x, r.z - pad.z) < pad.r && r.y > 1.5) { r.mode = 'air'; r.airT = 0; r.vy = Math.sqrt(2 * S.GRAV * S.BOUNCE_H); r.vx = Math.max(r.vx, S.BOUNCE_PUSH); r.dive = 0; r.tapT = 9; r.coyote = 0; ev.push({ type: 'bounce' }); }
  // the wobbly block: your weight tips it, it springs back; standing on it slides you toward its low side
  for (const k of B.blocks) if (k.wobble) {
    const w = k.wobble, on = onBlock(B, k, r), cx = (k.x0 + k.x1) / 2, cz = (k.z0 + k.z1) / 2;
    if (on && ev.some((e) => e.type === 'land' || e.type === 'belly' || e.type === 'thud')) { w.wx -= (r.x - cx) * S.WOBBLE_KICK * 60; w.wz -= (r.z - cz) * S.WOBBLE_KICK * 60; }
    w.wx += (-S.WOBBLE_K * w.tx - S.WOBBLE_DAMP * w.wx - (on ? S.WOBBLE_PUSH * (r.x - cx) : 0)) * dt; w.wz += (-S.WOBBLE_K * w.tz - S.WOBBLE_DAMP * w.wz - (on ? S.WOBBLE_PUSH * (r.z - cz) : 0)) * dt;
    w.tx = clamp(w.tx + w.wx * dt, -S.WOBBLE_MAX, S.WOBBLE_MAX); w.tz = clamp(w.tz + w.wz * dt, -S.WOBBLE_MAX, S.WOBBLE_MAX);
    if (Math.abs(w.tx) === S.WOBBLE_MAX) w.wx = 0; if (Math.abs(w.tz) === S.WOBBLE_MAX) w.wz = 0;
    if (on) { r.x -= Math.sin(w.tx) * S.WOBBLE_DRIFT * dt; r.z -= Math.sin(w.tz) * S.WOBBLE_DRIFT * dt; if (r.mode === 'ground') r.y = heightAt(B.map, r.x, r.z); }
  }
  const k = Math.min(1, dt * 6); r.mvx += ((r.x - ox) / dt - r.mvx) * k; r.mvy += ((r.y - oy) / dt - r.mvy) * k; r.mvz += ((r.z - oz) / dt - r.mvz) * k; // how it really moves (the bots lead their shots by this)
  for (const e of ev) if (e.type === 'splash') B.swims++;
  // checkpoints: the section you stand on is where a fall sends you back to
  if (r.mode === 'ground') for (let n = 0; n < B.cps.length; n++) if (B.blocks.some((q) => B.cps[n].kinds.includes(q.kind) && onBlock(B, q, r)) && n !== r.cp) { r.cp = n; const c = B.cps[n]; r.rest = { x: c.x, z: c.z, face: c.face }; }
  const camp = B.blocks.find((q) => q.kind === 'camp');
  if (!B.topped && r.mode === 'ground' && onBlock(B, camp, r)) { B.topped = true; B.last = B.t; const best = B.best === null || B.t < B.best; if (best) B.best = B.t; ev.push({ type: 'top', t: B.t, best, hits: B.hits }); }
  for (const w of B.wets) w.t -= dt; B.wets = B.wets.filter((w) => w.t > 0);
  // the slingshots
  if (B.going) B.calm = Math.max(0, B.calm - dt);
  for (const c of B.cannons) stepGun(B, c, dt, ev);
  // the balloons
  const half = (S.N * S.CELL) / 2;
  for (const b of B.balls) {
    b.age += dt; b.vy -= S.BALL_GRAV * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    if (r.immune <= 0 && r.mode !== 'swim' && r.grace <= 0 && !B.topped) { // a capsule round the buddy
      const cy = clamp(b.y, r.y + S_LOW, r.y + S_HIGH), d = Math.hypot(b.x - r.x, b.y - cy, b.z - r.z);
      if (d < BRIDGE.R_RAD + S.BALL_R) {
        b.dead = true; r.immune = S.HIT_IMMUNE; B.hits++; B.players[b.by].score += 1; r.recent = (r.recent || []).filter((t) => B.t - t < S.STREAK_T).concat(B.t); B.calm = Math.max(B.calm, S.BREATHE * lerp3(1.6, 0.8, S.BOT_SKILL) * (1 + S.STREAK_CALM * (r.recent.length - 1))); // hit again and again: the shooters wait longer, so nobody is pinned down
        const hl = Math.hypot(b.vx, b.vz) || 1, kx = b.vx / hl, kz = b.vz / hl, was = r.mode; // pushed the way the balloon was flying
        if (was === 'rope') { const p = B.rope, R = S.ROPE; p.vx = p.vx * R.HIT_KEEP + kx * R.KICK; p.vz = p.vz * R.HIT_KEEP + kz * R.KICK; } // you keep hold, but lose a third of your swing and wobble sideways
        else { knock(r, kx * S.KICK, kz * S.KICK, S); B.wets.push({ x: r.x, y: r.y, z: r.z, r: S.WET_R * 0.8, t: S.WET_T * 0.6, n: b.n }); }
        ev.push({ type: 'hit', by: b.by, x: b.x, y: b.y, z: b.z, col: b.col, side: kx >= 0 ? 1 : -1, kx, kz, climbing: was === 'climb' || was === 'mantle', rope: was === 'rope' }); continue;
      }
    }
    const h = heightAt(B.map, b.x, b.z);
    if (b.y - S.BALL_R <= h && h > 0 && Math.abs(b.x) < half && Math.abs(b.z) < half) {
      b.dead = true; B.wets.push({ x: b.x, y: Math.max(b.y, h - 1), z: b.z, r: S.WET_R, t: S.WET_T, n: b.n }); ev.push({ type: 'pop', x: b.x, y: b.y, z: b.z, col: b.col, on: 'rock' });
      for (const q of B.blocks) if (q.kind === 'cover' && !q.fallen && inside(q, b.x, b.z, 0.35) && b.y < q.top + 0.4 && ++q.hits >= S.TOPPLE_HITS) topple(B, q, b, ev);
    } else if (b.y <= 0 || b.age > S.BALL_LIFE) { b.dead = true; ev.push({ type: 'pop', x: b.x, y: 0, z: b.z, col: b.col, on: 'water' }); }
  }
  B.balls = B.balls.filter((b) => !b.dead);
  return ev;
}
// a cover wall falls over the way the last balloon was flying, round its bottom edge, and lies there (lower, longer)
function topple(B, q, b, ev) {
  const S = B.cfg, alongX = q.x1 - q.x0 < q.z1 - q.z0, sign = Math.sign(alongX ? b.vx : b.vz) || 1, old = { x0: q.x0, x1: q.x1, z0: q.z0, z1: q.z1 }, thick = alongX ? q.x1 - q.x0 : q.z1 - q.z0;
  if (alongX) { if (sign > 0) { q.x0 = old.x1; q.x1 = old.x1 + S.COVER_H; } else { q.x1 = old.x0; q.x0 = old.x0 - S.COVER_H; } } else if (sign > 0) { q.z0 = old.z1; q.z1 = old.z1 + S.COVER_H; } else { q.z1 = old.z0; q.z0 = old.z0 - S.COVER_H; }
  const T = B.blocks.find((k) => k.kind === 'terrace'); q.x0 = Math.max(q.x0, T.x0); q.x1 = Math.min(q.x1, T.x1); q.z0 = Math.max(q.z0, T.z0); q.z1 = Math.min(q.z1, T.z1);
  q.top = S.TERRACE + thick; q.fallen = { axis: alongX ? 'x' : 'z', sign, old };
  ev.push({ type: 'topple', k: B.blocks.indexOf(q) });
  const r = B.runner; if (r.mode === 'ground' && inside(q, r.x, r.z)) r.y = heightAt(B.map, r.x, r.z);
}
const S_LOW = BRIDGE.R_LOW, S_HIGH = BRIDGE.R_HIGH;
// a bot shooter: load, wait a little, draw the band while following the runner, let go a little ahead of where it is going
function stepGun(B, c, dt, ev) {
  const S = B.cfg, r = B.runner; c.reload = Math.max(0, c.reload - dt);
  if (!B.going || B.topped || r.mode === 'swim') { c.pulling = false; c.pull = 0; return; }
  if (!c.pulling) {
    if (c.reload > 0) return; c.wait -= dt; if (c.wait > 0 || B.calm > 0) return;
    const sg = lerp3(1.9, 0.4, S.BOT_SKILL), g = () => (B.rng() + B.rng() + B.rng() - 1.5) * 1.6; c.pulling = true; c.pull = 0; c.err = [g() * sg, g() * sg * 0.7, g() * sg]; c.lead = lerp3(0.1, 1, S.BOT_SKILL) * (0.8 + 0.25 * B.rng());
  }
  c.pull = Math.min(1, c.pull + dt / S.PULL_TIME);
  const m = muzzleOf(S, c), ex = c.err[0] * Math.abs(r.z - m.z) / 14, ez = c.err[2] * Math.abs(r.x - m.x) / 14; let T = 1, a = null, tx = r.x, ty = r.y, tz = r.z; // aim errors across the line of fire
  for (let n = 0; n < 3; n++) { tx = r.x + ex + r.mvx * T * c.lead; ty = r.y + 0.6 + c.err[1] + r.mvy * T * c.lead; tz = r.z + ez + r.mvz * T * c.lead; const d = Math.hypot(tx - m.x, tz - m.z); a = pitchTo(S, d, ty - m.y); if (a === null) break; T = d / (S.V_SHOT * Math.cos(a)); }
  c.yaw = Math.atan2(tx - m.x, -(tz - m.z)); if (a !== null) c.pitch = a;
  if (c.pull < 1) return;
  c.pulling = false; c.pull = 0; c.reload = S.RELOAD; c.wait = lerp3(S.WAIT[0], S.WAIT[1], B.rng()) * lerp3(1.5, 0.8, S.BOT_SKILL) * (0.4 + 0.15 * B.cannons.length); if (a === null) return;
  const vh = S.V_SHOT * Math.cos(c.pitch), col = c.load; c.load = Math.floor(B.rng() * 6);
  B.balls.push({ n: ++B.ballN, by: c.id, x: m.x, y: m.y, z: m.z, vx: Math.sin(c.yaw) * vh, vy: S.V_SHOT * Math.sin(c.pitch), vz: -Math.cos(c.yaw) * vh, age: 0, col }); ev.push({ type: 'fire', id: c.id, next: c.load, x: m.x, y: m.y, z: m.z });
}
