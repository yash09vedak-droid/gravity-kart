// Bridge Basket Blast: one runner crosses a narrow girder bridge over a pool; everyone else fires water balloons from slingshots
// on the pool walkway. Shooters aim left/right (yaw) and up/down (pitch), draw the band all the way and let go: always full power.
// Pure simulation (no drawing), deterministic from a seed, so a server can run it later for online rooms.
// Coordinates: s = metres along the bridge from the start (finish at s = L), x = metres sideways (0 = centre line,
// + = the runner's right), y = metres up (the pool water is 0, the bridge deck is at DECK). The client maps s to world -z.
// (Internally the shooters are still called "cannons"; the sim is the same for any launcher.)
import { makeRng } from './core.js';

export const BRIDGE = {
  L: 60, W: 1.4, DECK: 6, TIME: 45, CHECK: 20,   // bridge length and width, deck height, time to cross, checkpoint spacing
  RUN_V: 3.4, WALK_V: 1.6, BACK_V: 1.2, ACCEL: 9, DECEL: 14, AIR_CONTROL: 0.35, // the runner moves only on input: run, walk or step back; speeding up, slowing down, how much you can change speed in the air
  FREE_ACC: 16,                                 // running any way you push (Wrecking Run): getting going
  STRAFE: 2.4, STRAFE_ACC: 16, STRAFE_STOP: 20, STRAFE_AIR: 6, // sideways: top speed, how fast you get going, how fast you stop, and (less) in the air
  DIVE_TAP: 0.35, DIVE_PUSH: 2.2, DIVE_MAX: 5.8, DIVE_VY: 1.2,  // dive: second jump press within this time (in the air), forward push, top speed, a little lift
  SLIDE_TIME: 0.5, SLIDE_FRICTION: 5, GETUP: 0.35, DIVE_TOP: 0.45,  // then a belly slide, getting up (no control), and how low you are while diving/sliding
  JUMP_V: 4.4, GRAV: 14,                        // jump take-off speed and gravity (runner and balls)
  R_RAD: 0.32, R_LOW: 0.25, R_HIGH: 1.05,       // the runner is a capsule: radius, bottom and top of its spine above the feet
  EDGE: 0.08,                                   // you fall once your middle is this far past the edge
  FALL_TIME: 1.6, GRACE: 1.0,                   // time in the pool before restarting at the checkpoint; balloons pass through you for a moment after
  BALL_R: 0.24, BALL_GRAV: 20, BALL_LIFE: 4,    // water balloon: 80% of the old basketball (0.3); falls a bit faster than people; it bursts on anything it touches
  PULL_TIME: 0.6, RELOAD: 0.9,                  // slingshot: seconds to draw the band all the way (letting go earlier cancels), time to pick the next balloon from the tub and load it
  BALLOON_COLORS: 6,                            // the tub holds balloons of this many colours; each shot loads a random one (seeded, so every screen agrees)
  V_SHOT: 24, PITCH_MIN: 0.6, PITCH_MAX: 1.4,   // every shot is full power (m/s); aim angle limits (rad): no flat shots (min ~34 deg), so close targets need a slow lob
  SHOVE: 4.6, SHOVE_DECAY: 4, STAGGER: 0.35,    // a hit: sideways speed added (dies away at SHOVE_DECAY per second), forward run stalls for STAGGER s
  KO_CREDIT: 3,                                 // a fall within this many seconds of a hit counts as that gunner's knock-off
  PLAT_FIRST: 8, PLAT_GAP: 7, PLAT_X: 13, WALK_Y: 1.0, MUZZLE_Y: 2.5, // slingshot spots on the pool walkway: first one, spacing, distance out to the side, walkway height, pouch height
  POOL_HALF: 11,                                // the pool: water (y = 0) between x = -11 and 11; the walkway (WALK_Y) beyond
  MOVE_TIME: 1.5, RANGE: 25,                    // (old leapfrog move time, unused since v1.56); furthest a shooter can aim along the bridge from its spot
  TUB: 6, MARK: 2,                              // v1.56: balloons in each slingshot's tub; range marker on the deck this far past the slingshot: once the runner crosses it, move on
  TUBE_UNDER: -1.4, TUBE_V: 45, TUBE_IN: 0.15, TUBE_MAX: 0.7,  // tube slides (v1.56.1: through the pool): depth under the water, slide speed (m/s), time to jump in; v1.67.7: faster, and never longer than TUBE_MAX s however far
  INTRO: 2, COUNTDOWN: 3, END: 3,               // seconds: "X is running!", 3-2-1, round result
  PTS_FINISH: 10, PTS_HIT: 1, PTS_KO: 3,
};
export const LENGTHS = { short: { L: 60, TIME: 45 }, long: { L: 100, TIME: 70 } };
export const DIFFICULTY = { easy: 0.45, normal: 0.75, hard: 1 };
export function bridgeConfig({ length = 'short', difficulty = 'normal' } = {}) {
  const z = LENGTHS[length] || LENGTHS.short;
  return { ...BRIDGE, ...z, BOT_SKILL: DIFFICULTY[difficulty] ?? DIFFICULTY.normal, length: LENGTHS[length] ? length : 'short', difficulty: DIFFICULTY[difficulty] ? difficulty : 'normal' };
}

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const wantSpeed = (S, fwd, run) => (fwd > 0 ? fwd * (run ? S.RUN_V : S.WALK_V) : fwd * S.BACK_V);
// where cannon platform k stands: alternating left (-) and right (+)
export const platform = (S, k) => ({ s: S.PLAT_FIRST + k * S.PLAT_GAP, x: (k % 2 ? 1 : -1) * S.PLAT_X });
export const platformCount = (S) => Math.floor((S.L + 6 - S.PLAT_FIRST) / S.PLAT_GAP) + 1; // the last ones stand past the finish gate
export const muzzle = (S, c) => ({ s: c.s, x: c.x - Math.sign(c.x) * 0.5, y: S.MUZZLE_Y });

// players: [{ isBot }] in seat order. Runner order is a seeded shuffle; everyone runs once.
export function createBridge({ players = [{ isBot: false }, { isBot: true }, { isBot: true }], seed = 1, options = {} } = {}) {
  const S = bridgeConfig(options), rng = makeRng(seed);
  const P = players.map((p, i) => ({ id: i, isBot: !!p.isBot, score: 0, hits: 0, kos: 0, run: null, skill: 0.75 + rng() * 0.25 }));
  const order = P.map((p) => p.id);
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  const B = { cfg: S, rng, players: P, order, round: 0, rounds: P.length, phase: 'intro', t: 0, runner: null, cannons: [], balls: [], nextBall: 1, champion: null, tick: 0 };
  startRound(B); return B;
}

export function startRound(B) {
  const S = B.cfg; B.round++; B.phase = 'intro'; B.t = -(S.INTRO + S.COUNTDOWN); B.balls = [];
  const rid = B.order[B.round - 1];
  B.runner = { id: rid, s: 0, x: 0, y: S.DECK, vs: 0, vy: 0, kx: 0, air: false, stagger: 0, fall: 0, grace: 0, falls: 0, hits: 0, best: 0, cp: 0, lastBy: -1, lastHitT: -99, jumpHeld: false, lastPress: -9, vx: 0, dive: 0, diveT: 0, fwd: 0, run: false, done: false, finishT: 0, steer: 0, think: 0, plan: null };
  B.cannons = B.players.filter((p) => p.id !== rid).map((p, k) => {
    const pl = platform(S, k);
    const c = { id: p.id, k, s: pl.s, x: pl.x, y: S.WALK_Y, from: null, move: 0, moveTot: 0, route: null, ammo: S.TUB, go: false, jumpWas: false, goT: 0, reload: 0.4 + k * 0.15, yaw: 0, pitch: 1.0, think: 0, err: [0, 0], pull: 0, pulling: false, high: false, load: Math.floor(B.rng() * S.BALLOON_COLORS) };
    aimAtPoint(S, c, Math.max(0, pl.s - 6), 0); return c;
  });
}

// ---------- tube slides (v1.56.1: through the pool) ----------
// A chain of see-through tubes zig-zags through the pool: from each slingshot's tube mouth, over the pool edge, down under the water and
// diagonally across to the next slingshot on the other side, passing under the bridge between two piers (piers stand at s = 0, 10, 20 ...,
// footings leave too little room under them). A trip of several spots follows the chain through the spots in between. Points are [s, x, y].
export const PIER_GAP = 10, PIER_CLEAR = 2;           // bridge piers every 10 m; the tube passes at least 2 m from one
export function spotNodes(S, k) {                      // the mouth beside slingshot k, the bend over the pool edge, the bottom under water
  const p = platform(S, k), a = Math.sign(p.x) || 1, s = p.s - 1.3;
  return { M: [s, a * (S.POOL_HALF + 0.9), S.WALK_Y + 0.3], O: [s, a * (S.POOL_HALF - 0.3), S.WALK_Y + 0.2], D: [s, a * (S.POOL_HALF - 0.6), S.TUBE_UNDER] };
}
export function tubeCross(S, k) {                     // where the tube from spot k to spot k+1 passes under the bridge (x = 0)
  const a = spotNodes(S, k).D[0], b = spotNodes(S, k + 1).D[0]; let c = (a + b) / 2;
  const d = c - PIER_GAP * Math.round(c / PIER_GAP); if (Math.abs(d) < PIER_CLEAR) c += (d < 0 ? -1 : 1) * (PIER_CLEAR - Math.abs(d)) + (d === 0 ? PIER_CLEAR : 0);
  return Math.min(b - 0.5, Math.max(a + 0.5, c));
}
export function tubeRoute(S, k, j, from = null) {     // spot k to spot j (j > k); from = where the shooter stands (default: spot k)
  // v1.67.7 (Yash: too much time lost in the tubes): straight to the free spot. Down into the pool, across under the bridge once if the
  // spot is on the other side (between two piers), up at the new spot. No more zig-zag through every spot in between.
  const f = from || platform(S, k), t = platform(S, j), n0 = spotNodes(S, k), n1 = spotNodes(S, j);
  const pts = [[f.s, f.x, S.WALK_Y], n0.M, n0.O, n0.D];
  if (Math.sign(n0.D[1]) !== Math.sign(n1.D[1])) pts.push([j === k + 1 ? tubeCross(S, k) : tubeCross(S, Math.floor((k + j) / 2)), 0, S.TUBE_UNDER]);
  pts.push(n1.D, n1.O, n1.M, [t.s, t.x, S.WALK_Y]); return pts;
}
export const tubeTime = (S, pts) => S.TUBE_IN + Math.min(S.TUBE_MAX, routeLength(pts) / S.TUBE_V);
export const routeLength = (pts) => pts.reduce((L, p, i) => (i ? L + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1], p[2] - pts[i - 1][2]) : 0), 0);
export function alongRoute(pts, d) {
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1], q = pts[i], l = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
    if (d <= l || i === pts.length - 1) { const k = l > 0 ? clamp(d / l, 0, 1) : 1; return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k]; }
    d -= l;
  }
  return pts[pts.length - 1];
}
// First come, first served: the nearest spot ahead of mine that nobody holds or has booked and that will still be in front of the runner when I get there.
export function freeSpot(B, c) {
  const S = B.cfg, n = platformCount(S), r = B.runner;
  for (let k = c.k + 1; k < n; k++) {
    const to = platform(S, k), T = tubeTime(S, tubeRoute(S, c.k, k, c)); // still in front of the runner when you get there
    if (to.s > r.s + S.MARK + Math.max(r.vs, S.RUN_V) * T && !B.cannons.some((o) => o !== c && o.k === k)) return k;
  }
  return -1;
}
function boardTube(B, c, ev) {
  const S = B.cfg, k = freeSpot(B, c);
  if (k < 0) { if (!(c.fullAt > B.t - 1)) { c.fullAt = B.t; ev.push({ type: 'tubeFull', id: c.id }); } return false; }
  const to = platform(S, k); c.from = { s: c.s, x: c.x }; c.route = tubeRoute(S, c.k, k, c.from); c.k = k;
  c.moveTot = c.move = tubeTime(S, c.route); c.routeL = routeLength(c.route); c.pulling = false; c.pull = 0; c.go = false; c.goT = 0;
  ev.push({ type: 'hop', id: c.id, k }); return true;
}

// ---------- water balloons ----------
// Aim: yaw = direction on the ground (0 = toward the finish, + = toward the runner's right), pitch = angle above flat.
export function aimAtPoint(S, c, ts, tx) { const m = muzzle(S, c); c.yaw = Math.atan2(tx - m.x, ts - m.s); }
// Always full power, along the aim.
export function launchSling(B, c) {
  const S = B.cfg, m = muzzle(S, c), p = clamp(c.pitch, S.PITCH_MIN, S.PITCH_MAX), vh = S.V_SHOT * Math.cos(p);
  const ball = { n: B.nextBall++, by: c.id, col: c.load ?? 0, s: m.s, x: m.x, y: m.y, vs: Math.cos(c.yaw) * vh, vx: Math.sin(c.yaw) * vh, vy: S.V_SHOT * Math.sin(p), age: 0, hit: false, dead: false };
  B.balls.push(ball); return ball;
}
// The aim angle that lands on the deck at flat distance d: the low arc (fast) or the high lob (slow). null if out of reach or outside the angle limits.
export function pitchFor(S, d, high = false) {
  const v2 = S.V_SHOT * S.V_SHOT, g = S.BALL_GRAV, y = S.DECK + S.BALL_R - S.MUZZLE_Y, disc = v2 * v2 - g * (g * d * d + 2 * y * v2);
  if (disc < 0) return null;
  const a = Math.atan((v2 + (high ? 1 : -1) * Math.sqrt(disc)) / (g * d));
  return a < S.PITCH_MIN - 1e-9 || a > S.PITCH_MAX + 1e-9 ? null : a;
}
export const flightTime = (S, d, pitch) => d / (S.V_SHOT * Math.cos(pitch));
// Where a balloon will come down onto the deck height, or null if it misses the bridge (used by bots and tests; no warning ring is shown).
export function landing(S, b) {
  const y0 = b.y - (S.DECK + S.BALL_R), disc = b.vy * b.vy + 2 * S.BALL_GRAV * y0; if (disc < 0) return null;
  const t = (b.vy + Math.sqrt(disc)) / S.BALL_GRAV, s = b.s + b.vs * t, x = b.x + b.vx * t;
  if (Math.abs(x) > S.W / 2 + 0.05 || s < -1 || s > S.L + 2) return null;
  return { s, x, t };
}
function stepBall(B, b, dt, ev) {
  const S = B.cfg; b.age += dt;
  b.vy -= S.BALL_GRAV * dt; b.s += b.vs * dt; b.x += b.vx * dt; b.y += b.vy * dt;
  const onDeck = Math.abs(b.x) <= S.W / 2 + 0.05 && b.s >= -1 && b.s <= S.L + 2;
  if (onDeck && b.vy < 0 && b.y <= S.DECK + S.BALL_R && b.y > S.DECK - 0.4) { b.dead = true; ev.push({ type: 'pop', n: b.n, by: b.by, col: b.col, s: b.s, x: b.x, y: S.DECK, on: 'deck' }); return; }
  const water = Math.abs(b.x) < S.POOL_HALF, floor = (water ? 0 : S.WALK_Y) + S.BALL_R * 0.5;
  if (b.y <= floor && b.vy < 0) { b.dead = true; ev.push({ type: 'pop', n: b.n, by: b.by, col: b.col, s: b.s, x: b.x, y: floor - S.BALL_R * 0.5, on: water ? 'water' : 'ground' }); return; }
  if (b.age > S.BALL_LIFE) b.dead = true;
}
// distance from the ball centre to the runner's spine
function ballGap(S, r, b) {
  const low = r.dive === 1 || r.dive === 2, yy = clamp(b.y, r.y + (low ? 0.15 : S.R_LOW), r.y + (low ? S.DIVE_TOP : S.R_HIGH)); // diving/sliding: lying low
  return Math.hypot(b.s - r.s, b.x - r.x, b.y - yy);
}

// ---------- runner ----------
function runnerCanBeHit(r) { return r.fall <= 0 && !r.done && r.grace <= 0; }
// v1.83.0: the middle and the half width of the path at s. A straight bridge has its middle at 0; Wrecking Run gives cfg.ZIG, the corners [s, x] of a zigzag.
export function midAt(S, s) {
  const Z = S.ZIG; if (!Z || s <= Z[0][0]) return 0;
  for (let i = 1; i < Z.length; i++) if (s <= Z[i][0]) { const a = Z[i - 1], b = Z[i]; return a[1] + ((b[1] - a[1]) * (s - a[0])) / (b[0] - a[0]); }
  return 0;
}
export const halfAt = (S) => (S.W / 2) * (S.ZIG_K || 1); // (measured straight across; on a slanting stretch the path itself is still W wide)
// v1.84.0 Wrecking Run: the runner runs any way you push, like in the Short climb. inp { free, ms, mx (the way to run: + = toward the finish, + = right), run, jump }.
// A dive goes the way you are running.
function moveFreely(S, r, inp, press, dt, ev, now) {
  let ms = clamp(+inp.ms || 0, -1, 1), mx = clamp(+inp.mx || 0, -1, 1); const l = Math.hypot(ms, mx); if (l > 1) { ms /= l; mx /= l; } const push = l > 0.05 && !(r.stagger > 0), V = inp.run ? S.RUN_V : S.WALK_V, sp = Math.hypot(r.vs, r.vx);
  const slow = (a) => { const k = Math.max(0, sp - a * dt) / (sp || 1); r.vs *= k; r.vx *= k; };
  r.fwd = push ? Math.sign(ms) : 0; r.steer = 0;
  if (r.dive === 0) {
    const es = (push ? (ms / l) * Math.min(1, l) * V : 0) - r.vs, ex = (push ? (mx / l) * Math.min(1, l) * V : 0) - r.vx, el = Math.hypot(es, ex), a = (push ? S.FREE_ACC : S.STRAFE_STOP) * (r.air ? S.AIR_CONTROL : 1) * dt, f = el > a ? a / el : 1; r.vs += es * f; r.vx += ex * f;
    if (press && !r.air) { r.vy = S.JUMP_V; r.air = true; r.lastPress = now; ev.push({ type: 'jump' }); }
    else if (press && r.air && now - r.lastPress <= S.DIVE_TAP) {
      const [ds, dx] = push ? [ms / l, mx / l] : sp > 0.3 ? [r.vs / sp, r.vx / sp] : [1, 0], v = clamp(sp + S.DIVE_PUSH, 0, S.DIVE_MAX); r.dive = 1; r.vs = ds * v; r.vx = dx * v; r.vy = Math.max(r.vy, 0) * 0.3 + S.DIVE_VY; ev.push({ type: 'dive' });
    }
  } else if (r.dive === 2) { slow(S.SLIDE_FRICTION); r.diveT -= dt; if (r.diveT <= 0) { r.dive = 3; r.diveT = S.GETUP; ev.push({ type: 'getup' }); } }
  else if (r.dive === 3) { r.vs *= Math.exp(-10 * dt); r.vx *= Math.exp(-10 * dt); r.diveT -= dt; if (r.diveT <= 0) r.dive = 0; }
}
const offPath = (S, r, more = 0) => Math.abs(r.x - midAt(S, r.s)) > halfAt(S) + S.EDGE + more;
export function moveRunner(B, r, inp, dt, ev) {
  const S = B.cfg;
  if (r.done) return;
  if (r.fall > 0) { // tumbling into the pool (splash, sink, bob up), then back at the checkpoint
    r.vy -= S.GRAV * dt; r.y += r.vy * dt; r.x += r.kx * dt; r.s += r.vs * 0.3 * dt;
    if (r.y < 0) {
      if (!r.wet) { r.wet = true; ev.push({ type: 'splash', s: r.s, x: r.x, v: Math.abs(r.vy) }); }
      r.vy += (-r.y * 30 + S.GRAV) * dt; r.vy *= Math.exp(-5 * dt); r.kx *= Math.exp(-5 * dt); r.vs *= Math.exp(-5 * dt); // water: drag and float
    }
    r.fall -= dt;
    if (r.fall <= 0) {
      r.fall = 0; r.s = r.cp; r.x = 0; r.y = S.DECK; r.vs = 0; r.vy = 0; r.kx = 0; r.vx = 0; r.dive = 0; r.air = false; r.stagger = 0; r.grace = S.GRACE; r.wet = false;
      ev.push({ type: 'respawn', s: r.s });
    }
    return;
  }
  if (r.grace > 0) r.grace -= dt;
  const steer = clamp(+inp.steer || 0, -1, 1), fwd = clamp(+inp.fwd || 0, -1, 1);
  r.steer = steer; r.fwd = fwd; r.run = !!inp.run;
  const press = !!inp.jump && !r.jumpHeld; r.jumpHeld = !!inp.jump; // one jump per press: holding the key does not bounce
  if (r.stagger > 0) r.stagger -= dt;
  if (inp.free) moveFreely(S, r, inp, press, dt, ev, B.t);
  else if (r.dive === 0) {
    // forward and back with momentum: quicker to slow down than to speed up, and little control in the air
    const want = r.stagger > 0 ? 0 : wantSpeed(S, fwd, inp.run), speedingUp = Math.abs(want) > Math.abs(r.vs) && (Math.sign(want) === Math.sign(r.vs) || r.vs === 0);
    const acc = (speedingUp ? S.ACCEL : S.DECEL) * (r.air ? S.AIR_CONTROL : 1);
    r.vs += clamp(want - r.vs, -acc * dt, acc * dt);
    if (press && !r.air) { r.vy = S.JUMP_V; r.air = true; r.lastPress = B.t; ev.push({ type: 'jump' }); }
    else if (press && r.air && B.t - r.lastPress <= S.DIVE_TAP) { // double tap: dive forward
      r.dive = 1; r.vs = clamp(Math.max(r.vs, 0) + S.DIVE_PUSH, 0, S.DIVE_MAX); r.vy = Math.max(r.vy, 0) * 0.3 + S.DIVE_VY; ev.push({ type: 'dive' });
    }
  } else if (r.dive === 2) { // belly slide
    r.vs = Math.max(0, r.vs - S.SLIDE_FRICTION * dt); r.diveT -= dt;
    if (r.diveT <= 0) { r.dive = 3; r.diveT = S.GETUP; ev.push({ type: 'getup' }); }
  } else if (r.dive === 3) { // getting up
    r.vs *= Math.exp(-10 * dt); r.diveT -= dt; if (r.diveT <= 0) r.dive = 0;
  }
  // sideways with momentum (much less while diving or sliding, none while getting up)
  const sideK = r.dive === 3 ? 0 : r.dive ? 0.3 : 1, tv = steer * S.STRAFE * sideK;
  const sa = r.air ? S.STRAFE_AIR : steer === 0 ? S.STRAFE_STOP : S.STRAFE_ACC;
  if (!inp.free) r.vx += clamp(tv - r.vx, -sa * dt, sa * dt);
  if (r.air) { r.vy -= S.GRAV * dt; r.y += r.vy * dt; if (r.y <= S.DECK && !(S.ZIG && offPath(S, r))) { const hard = -r.vy; r.y = S.DECK; r.vy = 0; r.air = false;
    if (r.dive === 1) { r.dive = 2; r.diveT = S.SLIDE_TIME; ev.push({ type: 'slide' }); } else ev.push({ type: 'land', hard }); } }
  r.x += (r.vx + r.kx) * dt;
  r.kx *= Math.exp(-S.SHOVE_DECAY * dt);
  r.s = Math.max(-1, r.s + r.vs * dt);
  r.best = Math.max(r.best, Math.min(r.s, S.L));
  const cp = Math.min(Math.floor(r.s / S.CHECK) * S.CHECK, S.L - S.CHECK / 2);
  if (cp > r.cp) { r.cp = cp; ev.push({ type: 'checkpoint', s: cp }); }
  if (r.s >= S.L && !(S.ZIG && offPath(S, r, 0.4))) { r.s = S.L; r.done = true; r.finishT = B.t; ev.push({ type: 'finish', t: B.t }); return; }
  const off = r.x - midAt(S, r.s), hw = halfAt(S);
  if (S.ZIG) { // v1.85.0: in the air you are free: cut a corner of the zigzag with a jump. Only coming down (or walking) off the path is a fall.
    if (offPath(S, r) && (!r.air || r.y <= S.DECK)) { r.fall = S.FALL_TIME; r.falls++; r.kx += r.vx; if (!r.air && Math.abs(r.kx) < 0.6) r.kx = Math.sign(off) * 0.6; if (!r.air) r.vy = 0; r.flyVs = r.vs * 0.7; r.vx = 0; r.air = false; r.dive = 0; ev.push({ type: 'fall', by: -1, s: r.s, x: r.x }); }
  } else if (Math.abs(off) > hw + S.EDGE && !(r.air && r.y > S.DECK + 0.3 && Math.abs(off) < hw + 0.4)) { // off the edge (a jump only saves you if you land back on)
    r.fall = S.FALL_TIME; r.falls++; r.vy = r.air ? r.vy : 0; r.air = false; r.kx = Math.sign(off) * Math.max(1.5, Math.abs(r.kx + r.vx)); r.vx = 0; r.dive = 0;
    let by = -1;
    if (B.t - r.lastHitT <= S.KO_CREDIT && r.lastBy >= 0) { by = r.lastBy; const g = B.players[by]; g.kos++; g.score += S.PTS_KO; }
    ev.push({ type: 'fall', by, s: r.s, x: r.x });
  }
}

// ---------- bots ----------
// Bot shooter: pick where the runner will be when the balloon arrives, choose the arc (fast low one when allowed, else a lob),
// turn and tilt to it (with an error that shrinks with skill), draw the band all the way and let go.
function botGunner(B, c) {
  const S = B.cfg, r = B.runner, p = B.players[c.id], sk = S.BOT_SKILL * p.skill, hold = { yaw: c.yaw, pitch: c.pitch };
  if (c.move > 0 || r.fall > 0 || r.done || B.phase !== 'play') return hold;
  if (c.go && !c.pulling && freeSpot(B, c) >= 0) return { ...hold, jump: c.goT > 0.25 + 0.6 * (1 - sk) && !c.jumpWas }; // told to move on: jump into the tube after a moment (if every spot ahead is taken, keep shooting)
  if (c.ammo <= 0) return hold;
  if (c.reload > 0 && !c.pulling) { c.think = 0; return hold; }
  if (!c.pulling) {
    if (c.think === 0) { c.think = 0.2 + B.rng() * (1.2 - 0.8 * sk); c.err = [(B.rng() - 0.5) * 2, (B.rng() - 0.5) * 2]; c.high = B.rng() < 0.25; }
    c.think -= 1 / 120; if (c.think > 0) return hold;
  }
  const m = muzzle(S, c), draw = c.pulling ? (1 - c.pull) * S.PULL_TIME : S.PULL_TIME; let ts = r.s + 1, tx = r.x, pitch = null;
  for (let i = 0; i < 3; i++) { // lead: where will the runner be after the draw and the flight?
    const d = Math.hypot(ts - m.s, tx - m.x); pitch = pitchFor(S, d, c.high) ?? pitchFor(S, d, !c.high); if (pitch === null) break;
    const T = flightTime(S, d, pitch); ts = r.s + r.vs * (T + draw) * (0.55 + 0.45 * sk); tx = r.x + r.vx * T * 0.4 * sk;
  }
  if (pitch === null) { c.think = 0.3; return hold; } // out of reach: wait
  const yaw = Math.atan2(tx - m.x, ts - m.s) + c.err[1] * (0.006 + 0.03 * (1 - sk)), pit = clamp(pitch + c.err[0] * (0.004 + 0.035 * (1 - sk)), S.PITCH_MIN, S.PITCH_MAX);
  const pull = !c.pulling || c.pull < 1; if (!pull) c.think = 0;
  return { yaw, pitch: pit, pull };
}
// Bot runner: try a handful of moves for the next second against where every ball will go; pick the safest that still makes progress.
const PLANS = [];
for (const steer of [-1, -0.5, 0, 0.5, 1]) for (const [fwd, run] of [[1, true], [1, false], [0, false]]) for (const jump of [false, true]) PLANS.push({ steer, fwd, run, jump });
function botRunner(B, r) {
  const S = B.cfg, sk = S.BOT_SKILL * B.players[r.id].skill;
  if (r.think > 0 && r.plan) { r.think -= 1 / 120; const p = r.plan; return { steer: p.steer, fwd: p.fwd, run: p.run, jump: p.jump }; }
  r.think = 0.12 + 0.18 * (1 - sk); // how often the bot re-thinks: about a human reaction time
  // like a person with no landing rings: notice a balloon only after a moment, and misjudge where it comes down (a steady guess per balloon)
  const miss = 0.5 + 1.0 * (1 - sk), react = 0.3 + 0.2 * (1 - sk);
  const balls = B.balls.filter((b) => !b.dead && !b.hit && b.age > react).map((b) => {
    const h = Math.sin(b.n * 12.9898 + r.id * 78.233) * 43758.5453, u = (h - Math.floor(h)) * 2 - 1, w = ((h * 7.13) - Math.floor(h * 7.13)) * 2 - 1;
    const T = Math.max(0.3, 2 * b.vy / S.BALL_GRAV); return { ...b, vs: b.vs + (u * miss) / T, vx: b.vx + (w * miss * 0.6) / T };
  });
  let best = null, bestCost = Infinity, safeWalk = null, safeCost = Infinity; const dt = 1 / 30, steps = 30;
  for (const p of PLANS) {
    let hurt = false;
    if (p.jump && r.air) continue;
    if (r.dive) return { steer: 0, fwd: 0, run: false, jump: false }; // let the slide play out
    let s = r.s, x = r.x, y = r.y, vy = p.jump ? S.JUMP_V : r.vy, vs = r.vs, vx = r.vx, kx = r.kx, air = r.air || p.jump, cost = 0;
    const bs = balls.map((b) => ({ ...b }));
    for (let i = 0; i < steps; i++) {
      const hold = i < 12; // the plan holds for 0.4 s, then we go straight on
      const want = r.stagger > i * dt ? 0 : hold ? wantSpeed(S, p.fwd, p.run) : S.RUN_V;
      const acc = (Math.abs(want) > Math.abs(vs) ? S.ACCEL : S.DECEL) * (air ? S.AIR_CONTROL : 1); vs += clamp(want - vs, -acc * dt, acc * dt); s += vs * dt;
      const st = hold ? p.steer : clamp(-x * 2, -1, 1);
      const sa = air ? S.STRAFE_AIR : st === 0 ? S.STRAFE_STOP : S.STRAFE_ACC; vx += clamp(st * S.STRAFE - vx, -sa * dt, sa * dt);
      x += (vx + kx) * dt; kx *= Math.exp(-S.SHOVE_DECAY * dt);
      if (air) { vy -= S.GRAV * dt; y += vy * dt; if (y <= S.DECK) { y = S.DECK; vy = 0; air = false; } }
      if (Math.abs(x) > S.W / 2 + S.EDGE * 0.5) { cost += 200 - i; hurt = true; break; }
      cost += Math.max(0, Math.abs(x) - S.W / 2 + 0.3) * 8 * dt; // stay off the very edge
      for (const b of bs) {
        if (b.dead) continue; stepBall(B, b, dt, []);
        const yy = clamp(b.y, y + S.R_LOW, y + S.R_HIGH), g = Math.hypot(b.s - s, b.x - x, b.y - yy);
        if (g < S.BALL_R + S.R_RAD + 0.15 * sk) { cost += 60 - i; b.dead = true; hurt = true; }
      }
    }
    cost -= (s - r.s) * 2; // progress is good
    if (p.jump) cost += 12; // jumping steers worse: only when it saves a hit
    if (cost < bestCost && (!p.jump || !hurt)) { bestCost = cost; best = p; } // a jump that still gets hit is never worth it
    if (!p.jump && cost < safeCost) { safeCost = cost; safeWalk = p; }
  }
  if (!best) best = safeWalk;
  if (best.jump && (safeCost < 30 || B.rng() > 0.15 + 0.3 * sk)) best = safeWalk; // jump only when every move on foot gets hit, and not every time (people don't)
  if (B.rng() > 0.55 + 0.45 * sk) best = { ...best, steer: clamp(best.steer + (B.rng() - 0.5), -1, 1) }; // easy bots fumble now and then
  r.plan = best; return { steer: best.steer, fwd: best.fwd, run: best.run, jump: best.jump };
}

// ---------- the step ----------
// inputs: Map id -> runner { fwd -1..1 (back..forward), run (else walk), steer -1..1, jump (double tap in the air = dive) }
//                 or shooter { yaw, pitch, pull } (or aim: [s, x] to turn toward a point). Returns events.
export function stepBridge(B, dt, inputs = new Map()) {
  const S = B.cfg, ev = []; B.tick++;
  if (B.phase === 'done') return ev;
  B.t += dt;
  if (B.phase === 'intro' && B.t >= -S.COUNTDOWN) { B.phase = 'count'; ev.push({ type: 'count' }); }
  if (B.phase === 'count' && B.t >= 0) { B.phase = 'play'; ev.push({ type: 'go' }); }
  const r = B.runner;
  if (B.phase === 'end') {
    for (const b of B.balls) stepBall(B, b, dt, ev); B.balls = B.balls.filter((b) => !b.dead);
    if (r.fall > 0) moveRunner(B, r, {}, dt, ev);
    if (B.t >= B.endAt) {
      if (B.round >= B.rounds) { B.phase = 'done'; const top = Math.max(...B.players.map((p) => p.score)); B.champion = B.players.find((p) => p.score === top).id; ev.push({ type: 'done', champion: B.champion }); }
      else { startRound(B); ev.push({ type: 'round', round: B.round, runner: B.runner.id }); }
    }
    return ev;
  }
  // slingshots (v1.56): each spot has a tub of TUB balloons. Once the runner crosses your range marker (or your tub is empty) you are told to
  // move on: press jump to dive into the tube slide, which takes you to the nearest free spot ahead (first come, first served) and a full tub.
  for (const c of B.cannons) {
    if (c.move > 0) {
      c.move -= dt; const slide = c.moveTot - S.TUBE_IN, d = Math.max(0, slide - Math.max(0, c.move)) / slide * c.routeL, [ps, px, py] = alongRoute(c.route, d);
      c.s = ps; c.x = px; c.y = py;
      if (c.move <= 0) { const to = platform(S, c.k); c.move = 0; c.s = to.s; c.x = to.x; c.y = S.WALK_Y; c.from = null; c.route = null; c.ammo = S.TUB; c.reload = Math.min(c.reload, 0.3); aimAtPoint(S, c, Math.max(r.s + 3, c.s - 6), 0); ev.push({ type: 'arrive', id: c.id, k: c.k }); } // face the bridge again
      continue;
    }
    const passed = B.phase === 'play' && r.fall <= 0 && r.s > c.s + S.MARK, go = B.phase === 'play' && (passed || c.ammo <= 0);
    if (go && !c.go) ev.push({ type: 'moveUp', id: c.id, why: passed ? 'passed' : 'empty' });
    c.go = go; c.goT = go ? c.goT + dt : 0;
    if (c.reload > 0) c.reload -= dt;
    let inp = inputs.get(c.id);
    if (B.players[c.id].isBot) inp = botGunner(B, c);
    if (!inp) inp = {};
    const press = !!inp.jump && !c.jumpWas; c.jumpWas = !!inp.jump;
    if (c.go && press && boardTube(B, c, ev)) continue;
    if (Number.isFinite(inp.yaw)) c.yaw = Math.atan2(Math.sin(inp.yaw), Math.cos(inp.yaw));
    if (Number.isFinite(inp.pitch)) c.pitch = clamp(inp.pitch, S.PITCH_MIN, S.PITCH_MAX);
    if (inp.aim) aimAtPoint(S, c, +inp.aim[0] || 0, +inp.aim[1] || 0); // or aim at a point (yaw only)
    // the slingshot: hold to draw the band all the way back, let go to fire at full power (letting go early cancels)
    if (inp.pull && B.phase === 'play' && c.ammo > 0 && (c.pulling || c.reload <= 0)) {
      if (!c.pulling) { c.pulling = true; c.pull = 0; ev.push({ type: 'pull', id: c.id }); }
      c.pull = Math.min(1, c.pull + dt / S.PULL_TIME);
    } else if (c.pulling) {
      c.pulling = false;
      if (c.pull >= 1 && B.phase === 'play') { const b = launchSling(B, c); c.ammo--; c.reload = S.RELOAD; c.load = Math.floor(B.rng() * S.BALLOON_COLORS); ev.push({ type: 'fire', id: c.id, n: b.n, next: c.load, ammo: c.ammo }); } // then pick a random balloon from the tub
      else ev.push({ type: 'unpull', id: c.id });
      c.pull = 0;
    }
  }
  // balls, then the runner, then ball-vs-runner
  for (const b of B.balls) stepBall(B, b, dt, ev);
  if (B.phase === 'play') {
    const rin = B.players[r.id].isBot ? botRunner(B, r) : inputs.get(r.id) || {};
    moveRunner(B, r, rin, dt, ev);
    if (runnerCanBeHit(r)) for (const b of B.balls) {
      if (b.hit || b.dead || ballGap(S, r, b) > S.BALL_R + S.R_RAD) continue;
      b.hit = true; r.hits++; r.lastBy = b.by; r.lastHitT = B.t; r.stagger = S.STAGGER;
      const g = B.players[b.by]; g.hits++; g.score += S.PTS_HIT;
      const side = Math.abs(b.vx) > 0.4 ? Math.sign(b.vx) : (r.x - b.x) !== 0 ? Math.sign(r.x - b.x) : (B.rng() < 0.5 ? -1 : 1);
      r.kx += side * S.SHOVE * (r.air ? 1.25 : 1);
      b.dead = true; // the balloon bursts on the runner
      ev.push({ type: 'hit', by: b.by, n: b.n, col: b.col, s: b.s, x: b.x, y: b.y });
    }
    if (r.done || B.t >= S.TIME) endRound(B, ev);
  }
  B.balls = B.balls.filter((b) => !b.dead);
  return ev;
}

function endRound(B, ev) {
  const S = B.cfg, r = B.runner, p = B.players[r.id];
  const pts = r.done ? S.PTS_FINISH + Math.max(0, Math.floor(S.TIME - r.finishT)) : Math.floor((r.best / S.L) * 10);
  p.score += pts; p.run = { pts, finished: r.done, time: r.done ? r.finishT : S.TIME, best: r.best, falls: r.falls, hits: r.hits };
  B.phase = 'end'; B.endAt = B.t + S.END;
  ev.push({ type: 'roundEnd', runner: r.id, pts, finished: r.done });
}

export function runnerPoints(S, r, t) { return r.done ? S.PTS_FINISH + Math.max(0, Math.floor(S.TIME - r.finishT)) : Math.floor((r.best / S.L) * 10); }
