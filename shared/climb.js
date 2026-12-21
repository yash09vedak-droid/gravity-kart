// Climb: course 3 of the Hexagon Gauntlet (Dunk Dash). v1.72.0 "Lighthouse Siege" (council 21 Dec, Project doc
// claude/council-course3-redesign.md). The runner climbs a spiral of foam blocks round a hollow lighthouse in the pool,
// grabbing ledges GTA San Andreas style (hold Space = hold on), then swings on a rope off the top to the landing pad.
// Everyone else is INSIDE the lighthouse: they run up its stairs to balconies, pick up stones from a pile shared by everyone
// on that balcony (10 each), carry one at a time and throw. The lighthouse itself blocks stones, so a balcony only sees part
// of the route. Pure simulation (no drawing), seeded, 120 Hz.
//
// Two coordinate systems:
// - The runner and the blocks use COURSE coordinates like the other courses: s = metres along the route, x = across it
//   (+ = the runner's right = away from the lighthouse), y = up (pool water at 0). The route is bent round the lighthouse:
//   wrap() turns (s, x, y) into the world; past S_EXIT (the top platform) the route runs straight on (rope and landing pad).
// - Throwers, stones and the lighthouse use WORLD coordinates [X, Y, Z] with the lighthouse centre at X = Z = 0.
import { makeRng } from './core.js';
import { BRIDGE, DIFFICULTY, wantSpeed } from './bridge.js';

export const CLIMB = {
  ...BRIDGE,
  L: 60, TIME: 120, DECK: 6,                // progress is measured to the landing pad (s = 60); the time limit
  R_PATH: 12.5, THETA0: 0, S_EXIT: 51,      // the route's middle line circles the lighthouse at 12.5 m; straight on after the top platform (s 51)
  STEP: 0.3, HEIGHT: 1.37,                  // walk up anything this high without jumping; the runner is this tall (feet to the top of the head)
  REACH: 1.7, GRAB_UP: 0.15, GRAB_GAP: 0.3, // hands above the feet; how far above the hands a ledge can still be caught; how close (m) to the wall
  GRAB_DELAY: 0.12,                         // in the air at least this long before you catch anything (so a quick tap of jump is just a jump)
  MANTLE: 1.0,                              // a ledge less than this above the feet: a quick climb over, no hanging
  HANG_DROP: 1.7, PULL_T: 0.55, MANTLE_T: 0.3, SHIMMY: 1.2, // hanging: feet this far under the hands; time to pull up; to mantle; sideways speed along an edge
  DROP_PUSH: 0.8, REGRAB: 0.35,             // letting go: a little push off the wall; no catching the same edge again for this long
  HARD_LAND: 9, LAND_STAGGER: 0.5,          // landing faster than this (m/s down) knocks the wind out of you for a moment
  SWIM: 1.4,                                // in the pool before you are back on the last rest ledge
  // the rope (course coordinates, on the straight part): anchor, length, how close the hands must be, shortest grip, pump (rad/s^2), damping, highest swing
  ROPE_S: 53.5, ROPE_Y: 29, ROPE_LEN: 6.5, ROPE_X: 0, ROPE_GRAB: 0.5, ROPE_MIN: 2.5, PUMP: 1.3, ROPE_DAMP: 0.05, ROPE_MAX: 1.25, ROPE_REGRAB: 0.6, ROPE_FREE_DAMP: 0.5,
  HAND_FWD: 0.25,                           // the hands reach this far in front of the body (rope grab)
  // stones: radius, throw speed (always full power), gravity, life; wind-up and reload; aim limits (rad: a little below flat to steep)
  STONE_R: 0.13, STONE_V: 16.5, STONE_GRAV: 14, STONE_LIFE: 4, PULL_TIME: 0.45, RELOAD: 0.8, PITCH_MIN: -0.5, PITCH_MAX: 1.25,
  // a hit this high on the runner is a head hit; dizzy time; a second head hit within this many seconds knocks you off; no hit at all for this long after a hit (v1.71.1)
  HEAD_Y: 0.9, DIZZY: 1.0, HEAD_GAP: 4, HIT_IMMUNE: 1.2,
  KNOCK_VS: 2.6, KNOCK_VY: 3, KNOCK_VX: 1.5, ROPE_SHAKE: 0.4,
  // the lighthouse: wall radius, height that blocks stones; inside stairs (a helix) from the floor at STAIR_Y0, rising STAIR_RISE per metre walked, at STAIR_V
  LH_R: 3.5, LH_TOP: 28, STAIR_Y0: 3, STAIR_RISE: 0.35, STAIR_V: 3.2, STAIR_R: 2.3, DOOR: 0.9,
  BALC_R: 4.15, HAND_R: 4.5, ARM_Y: 1.5,    // where a thrower stands on a balcony, and where the stone leaves the hand
  PILE: 10, PILE_TOP: 6, PICK_T: 0.8,       // stones per balcony (shared), on the top gallery; time to pick one up (you carry one)
  // the world round the course (for drawing): the pool and where the lighthouse stands in it
  POOL_HALF: 24, POOL_L: 54, CZ: -27,
  PTS_FINISH: 10, PTS_HIT: 1, PTS_KO: 3,
};

// The route, in climbing order: [s0, s1, x0, x1, top, kind]. Blocks are thick foam slabs on poles (bottom = top - 1.2; beams 0.4).
// kind: start, block, beam (narrow), rest (rest ledge: checkpoint), top (top platform: checkpoint), pad (landing pad: the finish).
export const BLOCKS = [
  [-4, 1.5, -2, 2, 6, 'start'],
  [1.5, 3.5, -1.5, 1.5, 7.6, 'block'],
  [3.5, 5.5, -1.5, 1.5, 9.2, 'block'],
  [7.0, 9.0, -1.4, 1.4, 10.2, 'block'],   // across a gap: jump and hold on
  [9.0, 11.0, -1.8, 0.6, 11.8, 'block'],  // to the inside
  [11.0, 13.0, -0.4, 1.8, 12.2, 'block'], // to the outside
  [13.0, 17.0, 0.5, 1.5, 12.2, 'beam'],   // a narrow beam (a hit can knock you off)
  [17.0, 20.0, -1.5, 1.5, 12.6, 'rest'],
  [20.8, 22.2, -0.5, 0.5, 13.0, 'block'], // stepping pillars: hop, hop, hop
  [23.0, 24.4, -0.3, 0.7, 13.4, 'block'],
  [25.2, 26.6, -0.6, 0.4, 13.8, 'block'],
  [27.4, 29.4, -1.5, 1.5, 15.4, 'block'], // a gap and a step: jump and hold on
  [29.4, 31.4, -1.5, 1.5, 17.2, 'block'],
  [33.0, 34.8, -1.4, 1.4, 18.2, 'block'], // across a gap: jump and hold on
  [34.8, 36.6, -1.5, 0.5, 19.6, 'block'],
  [36.6, 40.6, -1.2, -0.2, 19.6, 'beam'], // a narrow beam on the inside
  [40.6, 43.4, -1.5, 1.5, 20.0, 'rest'],
  [43.4, 45.4, -1.5, 1.5, 20.8, 'block'],
  [45.4, 51.0, -2, 2, 22.4, 'top'],
  [59.0, 65.0, -3, 3, 20.4, 'pad'],
].map(([s0, s1, x0, x1, top, kind], i) => ({ i, s0, s1, x0, x1, top, kind, y0: top - (kind === 'beam' ? 0.4 : 1.2) }));
export const PAD = BLOCKS.length - 1, TOP = PAD - 1;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export function climbConfig({ difficulty = 'normal' } = {}) {
  const d = DIFFICULTY[difficulty] ? difficulty : 'normal';
  return { ...CLIMB, BOT_SKILL: DIFFICULTY[d], difficulty: d, length: 'climb' };
}

// ---------- course <-> world ----------
// the route's direction (f) and its right-hand side (n, away from the lighthouse) at s, as [X, Z]
export function frameAt(S, s) {
  const th = S.THETA0 + Math.min(s, S.S_EXIT) / S.R_PATH;
  return { th, f: [Math.cos(th), -Math.sin(th)], n: [Math.sin(th), Math.cos(th)] };
}
export function wrap(S, s, x, y) { // course (s, x, y) -> world [X, Y, Z]
  const { th, f, n } = frameAt(S, s), rr = S.R_PATH + x, k = Math.max(0, s - S.S_EXIT);
  return [rr * Math.sin(th) + f[0] * k, y, rr * Math.cos(th) + f[1] * k];
}
const TURN = (S) => 2 * Math.PI * S.R_PATH;
// world (X, Z) -> the course points it can be: on the bent part and on the straight part; [[s, x], ...]
export function toCourse(S, X, Z) {
  const out = [], th = Math.atan2(X, Z), T = TURN(S);
  let s = (((th - S.THETA0) * S.R_PATH) % T + T) % T; if (s > S.S_EXIT && s > T - 6) s -= T;
  if (s <= S.S_EXIT) out.push([s, Math.hypot(X, Z) - S.R_PATH]);
  const e = frameAt(S, S.S_EXIT), ex = S.R_PATH * Math.sin(e.th), ez = S.R_PATH * Math.cos(e.th), d = (X - ex) * e.f[0] + (Z - ez) * e.f[1];
  if (d >= 0) out.push([S.S_EXIT + d, (X - ex) * e.n[0] + (Z - ez) * e.n[1]]);
  return out;
}

// ---------- the lighthouse: stairs and balconies ----------
export const stairU = (S, y) => (y - S.STAIR_Y0) / S.STAIR_RISE; // metres of stairs to reach height y
export const U_TOP = (S) => stairU(S, 24.5);
// five balconies, each facing the stretch of route at about its height, plus the top gallery facing the rope and the pad
export function balconies(S) {
  const out = [8.5, 11.5, 14.5, 17.5, 20.5].map((h, k) => {
    const b = BLOCKS.find((q) => q.top >= h - 1.5) || BLOCKS[TOP], s = (b.s0 + b.s1) / 2;
    return { k, h, phi: frameAt(S, s).th, u: stairU(S, h), pile: S.PILE, top: false };
  });
  const p = wrap(S, (BLOCKS[TOP].s1 + BLOCKS[PAD].s0) / 2, 0, 0);
  out.push({ k: 5, h: 24.5, phi: Math.atan2(p[0], p[2]), u: U_TOP(S), pile: S.PILE_TOP, top: true });
  return out;
}
export const standAt = (S, b) => [S.BALC_R * Math.sin(b.phi), b.h, S.BALC_R * Math.cos(b.phi)];
export function handAt(S, b) { return [S.HAND_R * Math.sin(b.phi), b.h + S.ARM_Y, S.HAND_R * Math.cos(b.phi)]; }
export function stairPos(S, u) { const a = u / S.STAIR_R; return [S.STAIR_R * Math.sin(a), S.STAIR_Y0 + u * S.STAIR_RISE, S.STAIR_R * Math.cos(a)]; }
// does the straight line between two world points pass the lighthouse wall? (seen from above; the wall is taller than any balcony)
export function clearView(S, a, b) {
  const dx = b[0] - a[0], dz = b[2] - a[2], L2 = dx * dx + dz * dz, t = L2 > 0 ? clamp(-(a[0] * dx + a[2] * dz) / L2, 0, 1) : 0;
  return Math.hypot(a[0] + dx * t, a[2] + dz * t) > S.LH_R + 0.25;
}
export const ropeTip = (S, th, l = S.ROPE_LEN) => ({ s: S.ROPE_S + l * Math.sin(th), y: S.ROPE_Y - l * Math.cos(th) });

// ---------- the blocks ----------
const inRect = (b, s, x, m) => s >= b.s0 - m && s <= b.s1 + m && x >= b.x0 - m && x <= b.x1 + m;
// the block you stand on: the highest top under your middle that is no higher than a step above your feet
export function supportAt(S, s, x, y) {
  let best = null;
  for (const b of BLOCKS) if (b.top <= y + S.STEP && inRect(b, s, x, S.EDGE) && (!best || b.top > best.top)) best = b;
  return best;
}
export function blockUnder(S, s, x) { let best = null; for (const b of BLOCKS) if (inRect(b, s, x, 0) && (!best || b.top > best.top)) best = b; return best; }
// keep the runner (a vertical capsule) out of any block taller than they can step onto
function pushOut(S, r, y0 = r.y) { // y0: where the feet were before this step (a block you come down onto is a floor, not a wall)
  const lift = r.air ? 0.02 : S.STEP;
  for (const b of BLOCKS) {
    if (b.top <= r.y + lift || (r.air && y0 >= b.top - 1e-6) || b.y0 >= r.y + S.HEIGHT) continue; // (v1.72: blocks are slabs; one above your head is not in the way)
    const cs = clamp(r.s, b.s0, b.s1), cx = clamp(r.x, b.x0, b.x1), ds = r.s - cs, dx = r.x - cx, d = Math.hypot(ds, dx);
    if (d >= S.R_RAD) continue;
    if (d > 1e-6) {
      const ns = ds / d, nx = dx / d, k = S.R_RAD - d; r.s += ns * k; r.x += nx * k;
      const into = r.vs * ns + r.vx * nx; if (into < 0) { r.vs -= into * ns; r.vx -= into * nx; }
      const ki = r.ks * ns + r.kx * nx; if (ki < 0) { r.ks -= ki * ns; r.kx -= ki * nx; }
    } else { // the middle got inside: out the shortest way
      const o = [[b.s0 - S.R_RAD - r.s, 's'], [b.s1 + S.R_RAD - r.s, 's'], [b.x0 - S.R_RAD - r.x, 'x'], [b.x1 + S.R_RAD - r.x, 'x']].sort((a, c) => Math.abs(a[0]) - Math.abs(c[0]))[0];
      if (o[1] === 's') { r.s += o[0]; r.vs = 0; r.ks = 0; } else { r.x += o[0]; r.vx = 0; r.kx = 0; }
    }
  }
}
// an edge you can catch now: the front edge of a block (facing back down the course) near your hands
function ledgeInReach(S, r) {
  let best = null;
  for (const b of BLOCKS) {
    if (b.kind === 'start' || (r.regrab > 0 && b.i === r.noGrab)) continue;
    const gap = b.s0 - (r.s + S.R_RAD); if (gap < -0.08 || gap > S.GRAB_GAP) continue;
    if (r.x < b.x0 + 0.15 || r.x > b.x1 - 0.15) continue;
    const feet = r.y, hands = r.y + S.REACH; if (b.top < feet - 0.05 || b.top > hands + S.GRAB_UP) continue;
    if (!best || Math.abs(b.top - hands) < Math.abs(best.top - hands)) best = b;
  }
  return best;
}

// ---------- the match ----------
export function createClimb({ players = [{ isBot: false }, { isBot: true }, { isBot: true }], seed = 1, options = {} } = {}) {
  const S = climbConfig(options), rng = makeRng(seed);
  const P = players.map((p, i) => ({ id: i, isBot: !!p.isBot, score: 0, hits: 0, kos: 0, throws: 0, run: null, skill: 0.75 + rng() * 0.25 }));
  const order = P.map((p) => p.id);
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  const B = { kind: 'climb', cfg: S, rng, players: P, order, round: 0, rounds: P.length, phase: 'intro', t: 0, runner: null, throwers: [], stones: [], nextStone: 1,
    rope: { th: 0, om: 0, held: false }, balc: balconies(S), cannons: [], balls: [], champion: null, tick: 0 };
  startRound(B); return B;
}
function freshRunner(S, id) {
  return { id, s: 0, x: 0, y: S.DECK, vs: 0, vx: 0, vy: 0, kx: 0, ks: 0, air: false, mode: 'ground', stagger: 0, fall: 0, grace: 0, falls: 0, hits: 0, heads: 0, best: 0, cp: 0,
    lastBy: -1, lastHitT: -99, lastHeadT: -99, leaveT: -99, dizzy: 0, immune: 0, jumpHeld: false, lastPress: -9, prevPress: -9, dive: 0, diveT: 0, dived: false,
    hangB: -1, ledge: 0, face: 0, pullT: 0, pullTot: 0, regrab: 0, noGrab: -1, ropeRegrab: 0, l: 0, th: 0, om: 0,
    fwd: 0, steer: 0, run: false, done: false, finishT: 0, wet: false, think: 0, plan: null, wait: 0 };
}
export function refillPiles(B) { for (const b of B.balc) b.pile = b.top ? B.cfg.PILE_TOP : B.cfg.PILE; }
export function startRound(B) {
  const S = B.cfg; B.round++; B.phase = 'intro'; B.t = -(S.INTRO + S.COUNTDOWN); B.stones = []; B.rope = { th: 0, om: 0, held: false }; refillPiles(B);
  const rid = B.order[B.round - 1];
  B.runner = freshRunner(S, rid);
  B.throwers = B.players.filter((p) => p.id !== rid).map((p, k) => { // everyone starts on one of the three lowest balconies, a stone in hand
    const bal = B.balc[k % 3], c = { id: p.id, u: bal.u, at: bal.k, out: true, carry: true, pickT: 0, reload: 0.4 + k * 0.15, yaw: 0, pitch: 0.4, pulling: false, pull: 0,
      flying: false, misses: 0, dir: 0, from: -1, think: 0, err: [0, 0], high: false, target: bal.k, retarget: 0 };
    const h = handAt(S, bal), rp = wrap(S, 3, 0, S.DECK + 1); aimWorld(S, c, h, rp); return c;
  });
}
export const throwerPos = (S, B, c) => (c.out && c.at >= 0 ? standAt(S, B.balc[c.at]) : stairPos(S, c.u));
export const runnerWorld = (S, r, up = 0) => wrap(S, r.s, r.x, r.y + up);

// ---------- the runner ----------
const CHECKS = BLOCKS.filter((b) => b.kind === 'start' || b.kind === 'rest' || b.kind === 'top').map((b) => b.i); // checkpoints, in order
export const checkpointSpot = (S, cp) => { const b = BLOCKS[CHECKS[cp]]; return { s: b.kind === 'start' ? 0 : b.s0 + 0.8, x: (b.x0 + b.x1) / 2, y: b.top }; };
function toAir(B, r) { r.air = true; r.mode = 'ground'; r.leaveT = B.t; }
function dropOff(B, r, ev, push = B.cfg.DROP_PUSH) { // let go of an edge: fall off the wall
  const S = B.cfg; r.mode = 'ground'; toAir(B, r); r.vy = 0; r.vs = -push; r.vx = 0; r.regrab = S.REGRAB; r.noGrab = r.hangB; r.pullT = 0; r.hangB = -1; ev.push({ type: 'drop' });
}
function letGoRope(B, r, ev) {
  const S = B.cfg, v = r.l * r.om; r.mode = 'ground'; toAir(B, r); r.vs = v * Math.cos(r.th); r.vy = v * Math.sin(r.th); r.vx = 0; r.dive = 0; r.dived = false;
  r.ropeRegrab = S.ROPE_REGRAB; B.rope.held = false; B.rope.th = r.th; B.rope.om = r.om * r.l / S.ROPE_LEN; ev.push({ type: 'unrope', v });
}
function grabLedge(B, r, b, ev) {
  const S = B.cfg, mantle = b.top - r.y < S.MANTLE;
  r.mode = 'hang'; r.air = false; r.vs = r.vx = r.vy = r.kx = r.ks = 0; r.dive = 0; r.dived = false; r.hangB = b.i; r.ledge = b.top; r.face = b.s0;
  r.s = b.s0 - S.R_RAD - 0.02; const under = supportAt(S, r.s, r.x, b.top - S.HANG_DROP); r.y = Math.max(b.top - S.HANG_DROP, under ? under.top : -9);
  r.pullT = r.pullTot = mantle ? S.MANTLE_T : 0; ev.push({ type: 'grab', mantle });
}
function grabRope(B, r, l, ev) {
  const S = B.cfg, th = B.rope.th; r.mode = 'rope'; r.air = false; r.l = l; r.th = th; r.dive = 0; r.dived = false;
  r.om = (r.vs * Math.cos(th) + r.vy * Math.sin(th)) / l; r.vs = r.vx = r.vy = r.kx = r.ks = 0; B.rope.held = true; ev.push({ type: 'rope' });
}
function ropeInReach(S, B, r) {
  if (B.rope.held || r.ropeRegrab > 0 || Math.abs(r.x - S.ROPE_X) > 0.7) return 0;
  const d = [Math.sin(B.rope.th), -Math.cos(B.rope.th)], hs = r.s + S.HAND_FWD - S.ROPE_S, hy = r.y + S.REACH - S.ROPE_Y, u = hs * d[0] + hy * d[1];
  if (u < S.ROPE_MIN || u > S.ROPE_LEN) return 0;
  return Math.hypot(hs - u * d[0], hy - u * d[1]) <= S.ROPE_GRAB ? u : 0;
}
// a hit that comes off a support or a grip: remember who did it for the knock-off points
export function moveClimber(B, r, inp, dt, ev) {
  const S = B.cfg;
  if (r.done) return;
  const held = !!inp.jump, press = held && !r.jumpHeld; r.jumpHeld = held;
  if (press) { r.prevPress = r.lastPress; r.lastPress = B.t; }
  if (r.fall > 0) { // in the pool: bob in the water, then back on the last rest ledge
    r.vy += (-r.y * 30) * dt; r.vy *= Math.exp(-5 * dt); r.y += r.vy * dt; r.vs *= Math.exp(-5 * dt); r.vx *= Math.exp(-5 * dt); r.s += r.vs * dt; r.x += r.vx * dt;
    r.fall -= dt;
    if (r.fall <= 0) {
      const c = checkpointSpot(S, r.cp); Object.assign(r, { fall: 0, s: c.s, x: c.x, y: c.y, vs: 0, vx: 0, vy: 0, kx: 0, ks: 0, air: false, mode: 'ground', dive: 0, dived: false, stagger: 0, dizzy: 0, grace: S.GRACE, wet: false, hangB: -1, pullT: 0 });
      ev.push({ type: 'respawn', s: r.s });
    }
    return;
  }
  for (const k of ['grace', 'stagger', 'dizzy', 'regrab', 'ropeRegrab', 'immune']) if (r[k] > 0) r[k] -= dt;
  const steer = clamp(+inp.steer || 0, -1, 1), fwd = clamp(+inp.fwd || 0, -1, 1), dizzy = r.dizzy > 0;
  r.steer = steer; r.fwd = fwd; r.run = !!inp.run;
  if (r.mode === 'hang') {
    if (r.pullT > 0) { // pulling up (it always finishes once started)
      r.pullT -= dt;
      if (r.pullT <= 0) { const b = BLOCKS[r.hangB]; r.pullT = 0; r.mode = 'ground'; r.air = false; r.s = b.s0 + S.R_RAD + 0.12; r.y = b.top; r.vs = 0; r.hangB = -1; ev.push({ type: 'up' }); }
      return;
    }
    if (!held || fwd < 0) { dropOff(B, r, ev); return; }
    if (fwd > 0 && !dizzy) { r.pullT = r.pullTot = S.PULL_T; ev.push({ type: 'pullup' }); return; }
    const b = BLOCKS[r.hangB]; r.x = clamp(r.x + steer * S.SHIMMY * dt, b.x0 + 0.2, b.x1 - 0.2);
    const under = supportAt(S, r.s, r.x, r.ledge - S.HANG_DROP); r.y = Math.max(r.ledge - S.HANG_DROP, under ? under.top : -9);
    return;
  }
  if (r.mode === 'rope') {
    if (!held) { letGoRope(B, r, ev); return; }
    const pump = dizzy ? 0 : fwd > 0 ? S.PUMP : fwd < 0 ? -S.PUMP : 0;
    r.om += (-(S.GRAV / r.l) * Math.sin(r.th) + pump - S.ROPE_DAMP * r.om) * dt; r.th += r.om * dt;
    if (Math.abs(r.th) > S.ROPE_MAX) { r.th = Math.sign(r.th) * S.ROPE_MAX; r.om = 0; }
    const tip = ropeTip(S, r.th, r.l); r.s = tip.s; r.y = tip.y - S.HANG_DROP; r.x += (S.ROPE_X - r.x) * Math.min(1, dt * 6);
    B.rope.th = r.th; B.rope.om = r.om;
    return;
  }
  // on your feet or in the air: like the bridge (walk, Shift sprint, jump, double tap = dive), but over blocks of different heights
  if (r.dive === 0) {
    const want = r.stagger > 0 ? 0 : wantSpeed(S, fwd, r.run) * (dizzy ? 0.5 : 1), speedingUp = Math.abs(want) > Math.abs(r.vs) && (Math.sign(want) === Math.sign(r.vs) || r.vs === 0);
    const acc = (speedingUp ? S.ACCEL : S.DECEL) * (r.air ? S.AIR_CONTROL : 1);
    const keep = r.air && (fwd === 0 || (fwd > 0 && r.vs > want)); // in the air you keep your momentum (a rope launch is faster than running); only pulling back slows you
    if (!keep) r.vs += clamp(want - r.vs, -acc * dt, acc * dt);
    if (press && !r.air && r.stagger <= 0) { r.vy = S.JUMP_V; toAir(B, r); ev.push({ type: 'jump' }); }
    else if (press && r.air && !r.dived && B.t - r.prevPress <= S.DIVE_TAP && !ledgeInReach(S, r)) { // double tap in the air: dive forward (a ledge in reach is caught instead)
      r.dive = 1; r.dived = true; r.vs = clamp(Math.max(r.vs, 0) + S.DIVE_PUSH, 0, S.DIVE_MAX); r.vy = Math.max(r.vy, 0) * 0.3 + S.DIVE_VY; ev.push({ type: 'dive' });
    }
  } else if (r.dive === 2) { r.vs = Math.max(0, r.vs - S.SLIDE_FRICTION * dt); r.diveT -= dt; if (r.diveT <= 0) { r.dive = 3; r.diveT = S.GETUP; ev.push({ type: 'getup' }); } }
  else if (r.dive === 3) { r.vs *= Math.exp(-10 * dt); r.diveT -= dt; if (r.diveT <= 0) r.dive = 0; }
  const sideK = r.dive === 3 ? 0 : r.dive ? 0.3 : dizzy ? 0.5 : 1, tv = steer * S.STRAFE * sideK, sa = r.air ? S.STRAFE_AIR : steer === 0 ? S.STRAFE_STOP : S.STRAFE_ACC;
  r.vx += clamp(tv - r.vx, -sa * dt, sa * dt);
  const y0 = r.y;
  r.s += (r.vs + r.ks) * dt; r.x += (r.vx + r.kx) * dt; const dk = Math.exp(-S.SHOVE_DECAY * dt); r.kx *= dk; r.ks *= dk;
  if (r.air) { r.vy -= S.GRAV * dt; r.y += r.vy * dt; }
  pushOut(S, r, y0);
  if (r.air) {
    if (r.vy <= 0) { // landing on the highest top you came down onto
      let land = null; for (const b of BLOCKS) if (inRect(b, r.s, r.x, S.EDGE) && y0 >= b.top - 1e-6 && r.y <= b.top && (!land || b.top > land.top)) land = b;
      if (land) {
        const hard = -r.vy; r.y = land.top; r.vy = 0; r.air = false;
        if (r.dive === 1) { r.dive = 2; r.diveT = S.SLIDE_TIME; ev.push({ type: 'slide' }); }
        else if (hard > S.HARD_LAND) { r.stagger = S.LAND_STAGGER; ev.push({ type: 'thud', hard }); } else ev.push({ type: 'land', hard });
      }
    }
  } else {
    const b = supportAt(S, r.s, r.x, r.y);
    if (!b || b.top < r.y - 0.05) { toAir(B, r); r.vy = 0; } else r.y = b.top; // walked off an edge / stepped up
  }
  if (r.air && held && B.t - r.leaveT >= S.GRAB_DELAY) { // hold Space to catch: an edge in front of your hands, or the rope (a quick tap of jump catches nothing)
    const b = ledgeInReach(S, r); if (b) { grabLedge(B, r, b, ev); return; }
    const l = ropeInReach(S, B, r); if (l) { grabRope(B, r, l, ev); return; }
  }
  if (r.air && r.y < 0) { // into the pool
    r.fall = S.SWIM; r.falls++; r.air = false; r.dive = 0; r.vy = Math.max(-3, r.vy * 0.2); r.wet = true;
    let by = -1; if (r.lastBy >= 0 && r.leaveT - r.lastHitT <= S.KO_CREDIT && r.leaveT >= r.lastHitT) { by = r.lastBy; const g = B.players[by]; g.kos++; g.score += S.PTS_KO; }
    ev.push({ type: 'splash', s: r.s, x: r.x, v: 8 }); ev.push({ type: 'fall', by, s: r.s, x: r.x });
    refillPiles(B); // the runner starts again: full stone piles on every balcony
    return;
  }
  r.best = Math.max(r.best, Math.min(r.s, S.L));
  if (!r.air) {
    const on = supportAt(S, r.s, r.x, r.y), ci = on ? CHECKS.indexOf(on.i) : -1;
    if (ci > r.cp) { r.cp = ci; ev.push({ type: 'checkpoint', s: r.s }); }
    if (on && on.kind === 'pad') { r.done = true; r.finishT = B.t; r.best = S.L; ev.push({ type: 'finish', t: B.t }); }
  }
}

// ---------- stones (world coordinates) ----------
// the throw angle that reaches flat distance d and height dy (above the hand): low fast arc or high lob; null if out of reach or outside the limits
export function pitchTo(S, d, dy, high = false) {
  const v2 = S.STONE_V * S.STONE_V, g = S.STONE_GRAV, disc = v2 * v2 - g * (g * d * d + 2 * dy * v2);
  if (disc < 0 || d < 0.1) return null;
  const a = Math.atan((v2 + (high ? 1 : -1) * Math.sqrt(disc)) / (g * d));
  return a < S.PITCH_MIN - 1e-9 || a > S.PITCH_MAX + 1e-9 ? null : a;
}
export const stoneTime = (S, d, pitch) => d / (S.STONE_V * Math.cos(pitch));
// yaw: the throw goes towards (sin yaw, -cos yaw) in X, Z (the same as the other courses' aim)
export function aimWorld(S, c, h, t, high = false) {
  const dx = t[0] - h[0], dz = t[2] - h[2], d = Math.hypot(dx, dz); c.yaw = Math.atan2(dx, -dz);
  const p = pitchTo(S, d, t[1] - h[1], high) ?? pitchTo(S, d, t[1] - h[1], !high); if (p !== null) c.pitch = p; return p;
}
function throwStone(B, c) {
  const S = B.cfg, h = handAt(S, B.balc[c.at]), p = clamp(c.pitch, S.PITCH_MIN, S.PITCH_MAX), vh = S.STONE_V * Math.cos(p);
  const st = { n: B.nextStone++, by: c.id, p: [...h], v: [Math.sin(c.yaw) * vh, S.STONE_V * Math.sin(p), -Math.cos(c.yaw) * vh], age: 0, dead: false, spin: B.rng() };
  B.stones.push(st); return st;
}
function stoneDies(B, st, type, ev) { // a stone that hit something other than the runner: a miss (for the Butterfingers award later)
  st.dead = true; const c = B.throwers.find((q) => q.id === st.by); if (c) c.misses++; ev.push({ type, n: st.n, by: st.by, X: st.p[0], Y: st.p[1], Z: st.p[2] }); }
function stepStone(B, st, dt, ev) {
  const S = B.cfg, p = st.p, v = st.v; st.age += dt; v[1] -= S.STONE_GRAV * dt; p[0] += v[0] * dt; p[1] += v[1] * dt; p[2] += v[2] * dt;
  if (Math.hypot(p[0], p[2]) < S.LH_R + S.STONE_R && p[1] < S.LH_TOP) { stoneDies(B, st, 'thunk', ev); return; } // the lighthouse wall: cover
  for (const [s, x] of toCourse(S, p[0], p[2])) for (const b of BLOCKS)
    if (inRect(b, s, x, S.STONE_R * 0.5) && p[1] < b.top + S.STONE_R * 0.5 && p[1] > b.y0 - S.STONE_R) { stoneDies(B, st, 'thunk', ev); return; }
  if (p[1] < 0) { stoneDies(B, st, 'plop', ev); return; }
  if (st.age > S.STONE_LIFE) st.dead = true;
}
// the stone against the runner's capsule: null, 'body' or 'head'
function stoneHit(S, r, st) {
  const low = r.dive === 1 || r.dive === 2, top = low ? S.DIVE_TOP : S.R_HIGH, w = runnerWorld(S, r), yy = clamp(st.p[1], r.y + (low ? 0.15 : S.R_LOW), r.y + top);
  if (Math.hypot(st.p[0] - w[0], st.p[2] - w[2], st.p[1] - yy) > S.STONE_R + S.R_RAD) return null;
  return !low && st.p[1] >= r.y + S.HEAD_Y ? 'head' : 'body';
}
function hitRunner(B, r, st, where, ev) {
  const S = B.cfg; r.hits++; r.lastBy = st.by; r.lastHitT = B.t; r.immune = S.HIT_IMMUNE;
  const g = B.players[st.by]; g.hits++; g.score += S.PTS_HIT;
  const { f, n } = frameAt(S, r.s), vf = st.v[0] * f[0] + st.v[2] * f[1], vn = st.v[0] * n[0] + st.v[2] * n[1]; // the stone's push, in course directions
  const side = Math.abs(vn) > 0.4 ? Math.sign(vn) : 1;
  let knock = false;
  if (where === 'head') { knock = r.dizzy > 0 || B.t - r.lastHeadT <= S.HEAD_GAP; r.heads++; r.lastHeadT = B.t; r.dizzy = S.DIZZY; }
  ev.push({ type: 'hit', by: st.by, n: st.n, X: st.p[0], Y: st.p[1], Z: st.p[2], head: where === 'head', knock });
  if (r.mode === 'hang') { if (where === 'body' || knock) { r.pullT = 0; dropOff(B, r, ev, 1.2); } return; }
  if (r.mode === 'rope') { if (knock) letGoRope(B, r, ev); else r.om += (vf > 0 ? 1 : -1) * S.ROPE_SHAKE / r.l; return; }
  if (knock) { if (!r.air) toAir(B, r); r.vy = S.KNOCK_VY; r.ks = -S.KNOCK_VS; r.kx = side * S.KNOCK_VX; r.dive = 0; ev.push({ type: 'knock' }); }
  else { r.stagger = S.STAGGER; r.kx += side * S.SHOVE * 0.6; }
}

// ---------- the throwers: stairs, balconies, piles ----------
// input { move -1..1 (W/S: up/down the stairs), yaw, pitch, pull (hold to wind up, let go to throw) }
// Standing still at a door = out on that balcony. Out there you pick up a stone from the pile (shared), wind up and throw.
function nearestDoor(S, B, u) { let best = -1, bd = S.DOOR; for (const b of B.balc) { const d = Math.abs(u - b.u); if (d < bd) { bd = d; best = b.k; } } return best; }
function stepThrower(B, c, inp, dt, ev) {
  const S = B.cfg, mv = clamp(+inp.move || 0, -1, 1);
  if (c.reload > 0) c.reload -= dt;
  c.flying = B.stones.some((st) => st.by === c.id); // v1.71.1: one stone in the air per thrower
  if (Math.abs(mv) > 0.2 && !c.pulling) { // on the stairs
    const was = c.out; c.out = false; c.u = clamp(c.u + mv * S.STAIR_V * dt, 0, U_TOP(S)); c.pickT = 0; c.dir = Math.sign(mv);
    if (was) { c.from = c.at; ev.push({ type: 'inside', id: c.id }); } // the door I just left does not catch me again on the way past
  } else if (!c.out && c.dir && !(nearestDoor(S, B, c.u) >= 0 && nearestDoor(S, B, c.u) !== c.from)) { // let go between doors: keep walking to the next door that way (one tap of W = up to the next balcony)
    c.u = clamp(c.u + c.dir * S.STAIR_V * dt, 0, U_TOP(S)); if (c.u <= 0 || c.u >= U_TOP(S)) c.dir = 0;
  }
  const door = nearestDoor(S, B, c.u); c.at = door;
  if (door !== c.from) c.from = -1;
  if (Math.abs(mv) <= 0.2 && door >= 0 && !c.out && !(c.dir && door === c.from)) { c.out = true; c.dir = 0; c.u = B.balc[door].u; ev.push({ type: 'balcony', id: c.id, k: door }); }
  if (door < 0) c.out = false;
  if (Number.isFinite(inp.yaw)) c.yaw = Math.atan2(Math.sin(inp.yaw), Math.cos(inp.yaw));
  if (Number.isFinite(inp.pitch)) c.pitch = clamp(inp.pitch, S.PITCH_MIN, S.PITCH_MAX);
  if (!c.out) { if (c.pulling) { c.pulling = false; c.pull = 0; } return; }
  const bal = B.balc[c.at];
  if (!c.carry) { // pick up a stone from the pile
    if (bal.pile > 0) { c.pickT += dt; if (c.pickT >= S.PICK_T) { c.pickT = 0; c.carry = true; bal.pile--; ev.push({ type: 'pick', id: c.id, k: bal.k, pile: bal.pile }); } }
    else if (!c.emptyAt || B.t - c.emptyAt > 2) { c.emptyAt = B.t; ev.push({ type: 'pileEmpty', id: c.id, k: bal.k }); }
    return;
  }
  if (inp.pull && B.phase === 'play' && (c.pulling || (c.reload <= 0 && !c.flying))) {
    if (!c.pulling) { c.pulling = true; c.pull = 0; ev.push({ type: 'wind', id: c.id }); }
    c.pull = Math.min(1, c.pull + dt / S.PULL_TIME);
  } else if (c.pulling) {
    c.pulling = false;
    if (c.pull >= 1 && B.phase === 'play') { const st = throwStone(B, c); c.carry = false; c.reload = S.RELOAD; B.players[c.id].throws++; ev.push({ type: 'throw', id: c.id, n: st.n, k: bal.k, pile: bal.pile }); }
    else ev.push({ type: 'unwind', id: c.id });
    c.pull = 0;
  }
}

// ---------- bots ----------
// Bot thrower: every second or so pick the balcony that sees the runner (and has stones), preferring one at about the
// runner's height and with fewer throwers on it; run up or down the stairs to it; there, lead the runner and throw.
function canHit(S, b, w) { const h = handAt(S, b); return clearView(S, h, w) && pitchTo(S, Math.hypot(w[0] - h[0], w[2] - h[2]), w[1] - h[1]) !== null; }
function pickBalcony(B, c) {
  const S = B.cfg, r = B.runner, w = runnerWorld(S, r, 0.9), ahead = runnerWorld(S, { ...r, s: Math.min(r.s + 4, S.L) }, 0.9);
  let best = c.target, bs = 1e9;
  for (const b of B.balc) {
    const stones = b.pile + (c.carry && c.at === b.k ? 1 : 0); if (stones <= 0 && !(c.carry)) continue;
    const sees = canHit(S, b, w), soon = canHit(S, b, ahead), crowd = B.throwers.filter((o) => o !== c && o.target === b.k).length;
    const sc = (sees ? 0 : soon ? 3 : 12) + Math.abs(b.h - (r.y + 2)) * 0.25 + crowd * 2.5 + Math.abs(b.u - c.u) * 0.04 + (stones <= 0 ? 6 : 0);
    if (sc < bs) { bs = sc; best = b.k; }
  }
  return best;
}
function botThrower(B, c) {
  const S = B.cfg, r = B.runner, sk = S.BOT_SKILL * B.players[c.id].skill, hold = { yaw: c.yaw, pitch: c.pitch, move: 0 };
  if (r.fall > 0 || r.done || B.phase !== 'play') return hold;
  c.retarget -= 1 / 120;
  if (c.retarget <= 0 && !c.pulling) { c.target = pickBalcony(B, c); c.retarget = 0.8 + B.rng() * (1.2 - 0.6 * sk); }
  const tb = B.balc[c.target];
  if (Math.abs(c.u - tb.u) > 0.25 && !c.pulling) return { ...hold, move: Math.sign(tb.u - c.u) };
  if (!c.out || !c.carry) return hold;
  if ((c.reload > 0 || c.flying) && !c.pulling) { c.think = 0; return hold; }
  if (!c.pulling) {
    if (c.think === 0) { c.think = 1.6 + B.rng() * (2.4 - 0.8 * sk); c.err = [(B.rng() - 0.5) * 2, (B.rng() - 0.5) * 2]; c.high = B.rng() < 0.15; c.head = B.rng() < 0.25 + 0.2 * sk; }
    c.think -= 1 / 120; if (c.think > 0) return hold;
  }
  const h = handAt(S, tb), draw = c.pulling ? (1 - c.pull) * S.PULL_TIME : S.PULL_TIME, up = c.head ? 1.15 : 0.7;
  const vs = r.mode === 'rope' ? r.l * r.om * Math.cos(r.th) : r.vs;
  let t = runnerWorld(S, r, up), pitch = null;
  for (let i = 0; i < 3; i++) {
    const d = Math.hypot(t[0] - h[0], t[2] - h[2]); pitch = pitchTo(S, d, t[1] - h[1], c.high) ?? pitchTo(S, d, t[1] - h[1], !c.high); if (pitch === null) break;
    const T = stoneTime(S, d, pitch); t = wrap(S, r.s + vs * (T + draw) * (0.5 + 0.5 * sk), r.x + r.vx * T * 0.4 * sk, r.y + up);
  }
  if (pitch === null || !clearView(S, h, t)) { c.think = 0.3; c.retarget = Math.min(c.retarget, 0.3); return hold; }
  const yaw = Math.atan2(t[0] - h[0], -(t[2] - h[2])) + c.err[1] * (0.03 + 0.05 * (1 - sk)), pit = clamp(pitch + c.err[0] * (0.025 + 0.04 * (1 - sk)), S.PITCH_MIN, S.PITCH_MAX);
  const pull = !c.pulling || c.pull < 1; if (!pull) c.think = 0;
  return { yaw, pitch: pit, pull, move: 0 };
}
// Bot runner: follow the blocks in order. Line up with the next block, then walk up, jump up, or jump and hold on and pull up;
// run up and jump the gaps holding on; on the top platform run at the rope, pump it in time with the swing and let go when the
// landing looks good (a dive if it looks short). Easy bots hesitate and misjudge more.
function nextOf(b) { return b && b.i < PAD ? BLOCKS[b.i + 1] : null; }
function landsOnPad(S, s, y, vs, vy) { // a rough look ahead from a rope release: where the feet come down
  const pad = BLOCKS[PAD];
  for (let t = 0; t < 3; t += 1 / 60) {
    const ss = s + vs * t, yy = y + vy * t - 0.5 * S.GRAV * t * t;
    if (ss >= pad.s0 - S.R_RAD && yy < pad.top) return ss >= pad.s0 + 0.2 ? (ss < pad.s1 - 1 ? 1 : -1) : 0; // 1 on it, -1 too far, 0 short
    if (yy < 0) return 0;
  }
  return 0;
}
function botRunner(B, r) {
  const S = B.cfg, sk = 0.55 + 0.45 * S.BOT_SKILL * B.players[r.id].skill;
  if (r.fall > 0) return {};
  const none = { fwd: 0, steer: 0, run: false, jump: false };
  if (r.mode === 'rope') { // pump with the swing; let go when the landing looks right; ease off if the swing would overshoot the pad
    const v = r.l * r.om, at = landsOnPad(S, r.s, r.y, v * Math.cos(r.th), v * Math.sin(r.th));
    if (r.om > 0 && at === -1) r.tooFar = true; else if (r.om > 0 && at === 0 && r.th > 0.6) r.tooFar = false;
    if (r.om > 0 && at === 1 && r.th > r.letAt) return { ...none, jump: false };
    const dir = r.om >= 0 ? 1 : -1;
    return { ...none, jump: true, fwd: r.dizzy > 0 ? 0 : r.tooFar ? -dir : dir };
  }
  if (r.mode === 'hang') { if (r.pullT > 0) return { ...none, jump: true }; r.wait -= 1 / 120; return { ...none, jump: true, fwd: r.wait > 0 || r.dizzy > 0 ? 0 : 1 }; }
  if (r.air) { // keep holding on in the air (catches edges and the rope); after a short rope swing, dive
    const dive = r.dive === 0 && !r.dived && r.vs > 1 && r.s > S.ROPE_S && landsOnPad(S, r.s, r.y, r.vs, r.vy) === 0 && landsOnPad(S, r.s, r.y, Math.min(S.DIVE_MAX, r.vs + S.DIVE_PUSH), r.vy * 0.3 + S.DIVE_VY) === 1;
    if (dive) { r.diveTap = (r.diveTap || 0) + 1; return { ...none, jump: r.diveTap % 2 === 0 }; } // tap, tap
    return { ...none, jump: true, fwd: 1, run: true };
  }
  const press = (p) => (p.jump && r.jumpHeld && !r.air ? { ...p, jump: false } : p); // a person lets go of Space before pressing it again
  const state = r.mode + r.air + (supportAt(S, r.s, r.x, r.y)?.i ?? -1); if (state !== r.botState) { r.botState = state; r.think = 0; } // a new situation: think again
  if (r.think > 0 && r.plan) { r.think -= 1 / 120; return press(r.plan); }
  r.think = 0.05 + 0.08 * (1 - sk);
  const on = supportAt(S, r.s, r.x, r.y), nx = nextOf(on);
  if (!on || !nx) return press(r.plan = { ...none, fwd: 1 });
  let plan;
  if (nx.kind === 'pad') { // the rope: line up, back up for a run, wait for the rope to hang still, sprint and jump holding on
    const dx = S.ROPE_X - r.x, steer = clamp(dx * 3, -1, 1), edge = on.s1;
    if (r.ropeRun) { plan = { fwd: 1, run: true, steer, jump: r.s > edge - 0.3 }; if (r.s > edge - 0.3) r.ropeRun = false; }
    else if (r.s > edge - 3.5) plan = { fwd: -1, run: false, steer, jump: false };
    else if (Math.abs(B.rope.th) > 0.12 || Math.abs(dx) > 0.2 || B.rope.held) plan = { ...none, steer };
    else { r.ropeRun = true; r.tooFar = false; r.letAt = 0.15 + B.rng() * 0.3 * (1.2 - sk); plan = { fwd: 1, run: true, steer, jump: false }; }
    return press(r.plan = plan);
  }
  // line up with the part of the next block's front that the current block reaches (a little inside it)
  const ox0 = Math.max(nx.x0, on.x0), ox1 = Math.min(nx.x1, on.x1), lo = ox0 + 0.45, hi = ox1 - 0.45, tx = lo <= hi ? clamp(r.x, lo, hi) : (ox0 + ox1) / 2, dx = tx - r.x; // (a narrow beam: its middle)
  const steer = Math.abs(dx) > 0.05 ? clamp(dx * 3, -1, 1) : 0, lined = Math.abs(dx) < 0.25, rise = nx.top - on.top, gap = nx.s0 - on.s1;
  const toFace = (gap > 0.05 ? on.s1 : nx.s0 - S.R_RAD) - r.s;
  if (!lined) plan = { fwd: toFace > 1.2 ? 1 : 0, run: false, steer, jump: false };
  else if (gap > 0.05) plan = { fwd: 1, run: true, steer, jump: toFace < 0.25 }; // run and jump the gap (holding on)
  else if (rise <= S.STEP) plan = { fwd: 1, run: true, steer, jump: false };
  else if (toFace > 0.6) plan = { fwd: 1, run: toFace > 1.5, steer, jump: false };
  else { plan = { fwd: 1, run: false, steer, jump: true }; r.wait = (0.1 + B.rng() * 0.5) * (1.3 - sk); } // at the wall: jump and hold on (then a moment before pulling up)
  if (r.dizzy > 0) plan = { ...plan, fwd: 0, jump: false };
  return press(r.plan = plan);
}

// ---------- the step ----------
// inputs: Map id -> runner { fwd -1..1, run (sprint), steer -1..1, jump (held = hold on; double tap in the air = dive) }
//                 or thrower { move -1..1 (up/down the stairs), yaw, pitch, pull (hold to wind up, let go to throw) }
export function stepClimb(B, dt, inputs = new Map()) {
  const S = B.cfg, ev = []; B.tick++;
  if (B.phase === 'done') return ev;
  B.t += dt;
  if (B.phase === 'intro' && B.t >= -S.COUNTDOWN) { B.phase = 'count'; ev.push({ type: 'count' }); }
  if (B.phase === 'count' && B.t >= 0) { B.phase = 'play'; ev.push({ type: 'go' }); }
  const r = B.runner;
  stepRope(B, dt);
  if (B.phase === 'end') {
    for (const st of B.stones) stepStone(B, st, dt, ev); B.stones = B.stones.filter((x) => !x.dead);
    if (r.fall > 0 || r.air) moveClimber(B, r, {}, dt, ev);
    if (B.t >= B.endAt) {
      if (B.round >= B.rounds) { B.phase = 'done'; const top = Math.max(...B.players.map((p) => p.score)); B.champion = B.players.find((p) => p.score === top).id; ev.push({ type: 'done', champion: B.champion }); }
      else { startRound(B); ev.push({ type: 'round', round: B.round, runner: B.runner.id }); }
    }
    return ev;
  }
  for (const c of B.throwers) stepThrower(B, c, (B.players[c.id].isBot ? botThrower(B, c) : inputs.get(c.id)) || {}, dt, ev);
  for (const st of B.stones) stepStone(B, st, dt, ev);
  if (B.phase === 'play') {
    const rin = B.players[r.id].isBot ? botRunner(B, r) : inputs.get(r.id) || {};
    moveClimber(B, r, rin, dt, ev);
    if (r.fall <= 0 && !r.done && r.grace <= 0 && r.immune <= 0) for (const st of B.stones) { // (stones pass through you for a moment after a hit)
      if (st.dead) continue; const where = stoneHit(S, r, st); if (!where) continue;
      st.dead = true; hitRunner(B, r, st, where, ev); break;
    }
    if (r.done || B.t >= S.TIME) endRound(B, ev);
  }
  B.stones = B.stones.filter((x) => !x.dead);
  return ev;
}
function stepRope(B, dt) { // the rope on its own: swings back and settles
  const S = B.cfg, R = B.rope; if (R.held) return;
  R.om += (-(S.GRAV / S.ROPE_LEN) * Math.sin(R.th) - S.ROPE_FREE_DAMP * R.om) * dt; R.th += R.om * dt;
}
function endRound(B, ev) {
  const S = B.cfg, r = B.runner, p = B.players[r.id], pts = runnerPoints(S, r);
  p.score += pts; p.run = { pts, finished: r.done, time: r.done ? r.finishT : S.TIME, best: r.best, falls: r.falls, hits: r.hits };
  B.phase = 'end'; B.endAt = B.t + S.END;
  ev.push({ type: 'roundEnd', runner: r.id, pts, finished: r.done });
}
export function runnerPoints(S, r) { return r.done ? S.PTS_FINISH + Math.max(0, Math.floor((S.TIME - r.finishT) / 2)) : Math.floor((r.best / S.L) * 10); }
