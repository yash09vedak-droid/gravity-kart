// Climb: course 3 of the Hexagon Gauntlet (Dunk Dash). One runner climbs a stack of foam towers from the 6 m start pad
// to the 22 m top platform, grabbing ledges GTA San Andreas style (hold Space = hold on), then swings on a rope across
// an 8 m gap to the landing pad. Everyone else throws stones from foam towers in the pool. v1.71.0, design in the
// Project doc claude/course3-climb-swing.md.
// Pure simulation (no drawing), seeded, 120 Hz. Same coordinates as shared/bridge.js: s = metres along the course,
// x = sideways (+ = the runner's right), y = up (pool water at 0).
import { makeRng } from './core.js';
import { BRIDGE, DIFFICULTY, wantSpeed } from './bridge.js';

export const CLIMB = {
  ...BRIDGE,
  L: 38, TIME: 90, DECK: 6, POOL_HALF: 14, // progress is measured to the landing pad (s = 38); the time limit
  STEP: 0.3, HEIGHT: 1.37,                  // walk up anything this high without jumping; the runner is this tall (feet to the top of the head)
  REACH: 1.7, GRAB_UP: 0.15, GRAB_GAP: 0.3, // hands above the feet; how far above the hands a ledge can still be caught; how close (m) to the wall
  GRAB_DELAY: 0.12,                         // in the air at least this long before you catch anything (so a quick tap of jump is just a jump)
  MANTLE: 1.0,                              // a ledge less than this above the feet: a quick climb over, no hanging
  HANG_DROP: 1.7, PULL_T: 0.55, MANTLE_T: 0.3, SHIMMY: 1.2, // hanging: feet this far under the hands; time to pull up; to mantle; sideways speed along an edge
  DROP_PUSH: 0.8, REGRAB: 0.35,             // letting go: a little push off the wall; no catching the same edge again for this long
  HARD_LAND: 9, LAND_STAGGER: 0.5,          // landing faster than this (m/s down) knocks the wind out of you for a moment
  SWIM: 1.4,                                // in the pool before you are back on the last rest ledge
  // the rope: anchor high above the gap, rope length, how close the hands must be, shortest grip, pump strength (rad/s^2), damping, highest swing
  ROPE_S: 31.5, ROPE_Y: 29, ROPE_LEN: 6.5, ROPE_X: 0, ROPE_GRAB: 0.5, ROPE_MIN: 2.5, PUMP: 1.3, ROPE_DAMP: 0.05, ROPE_MAX: 1.25, ROPE_REGRAB: 0.6, ROPE_FREE_DAMP: 0.5,
  HAND_FWD: 0.25,                           // the hands reach this far in front of the body (rope grab)
  // stones: radius, throw speed (always full power), gravity, life; wind-up and reload; bucket size; aim limits (rad: a little below flat to steep)
  STONE_R: 0.13, STONE_V: 16.5, STONE_GRAV: 14, STONE_LIFE: 4, PULL_TIME: 0.45, RELOAD: 0.8, TUB: 6, PITCH_MIN: -0.35, PITCH_MAX: 1.25,
  // a hit this high on the runner is a head hit; dizzy time; a second head hit within this many seconds knocks you off; no hit at all for this long after a hit.
  // v1.71.1 (Yash: hit and stunned all the time): dizzy 1.6 -> 1.0 s, head-hit gap 6 -> 4 s, the no-hit time is new
  HEAD_Y: 0.9, DIZZY: 1.0, HEAD_GAP: 4, HIT_IMMUNE: 1.2,
  KNOCK_VS: 2.6, KNOCK_VY: 3, KNOCK_VX: 1.5, ROPE_SHAKE: 0.4,
  // the throwers' towers in the pool and the rope lift between them
  TOWER_X: 11, TOWER_HALF: 1.0,   /* v1.71.1: towers 11 m out (were 7.5 m), stones a bit faster to reach */ ARM_Y: 1.6, LIFT_IN: 0.15, LIFT_V: 14, LIFT_MAX: 1.2, MARK: 2,
  PTS_FINISH: 10, PTS_HIT: 1, PTS_KO: 3,
};

// The course, in climbing order: [s0, s1, x0, x1, top, kind]. Every block is a solid foam tower from the water up to its top.
// kind: start, block, rest (a rest ledge: checkpoint), top (top platform: checkpoint), pad (landing pad: the finish).
export const BLOCKS = [
  [-4, 1.5, -2, 2, 6, 'start'],
  [1.5, 3.5, -1.6, 1.6, 7.6, 'block'],
  [3.5, 5.5, -1.6, 1.6, 9.4, 'block'],
  [6.7, 8.5, -1.4, 1.4, 10.6, 'block'],   // across a gap over the pool
  [8.5, 10.3, -3.0, 0.2, 12.2, 'block'],  // off to the left
  [10.3, 12.6, -3.0, 1.2, 12.6, 'rest'],
  [12.6, 14.4, -0.4, 2.6, 14.4, 'block'], // off to the right
  [14.4, 16.2, -0.4, 2.6, 16.4, 'block'], // the tallest step
  [17.4, 19.2, -1.5, 1.5, 17.6, 'block'], // across the second gap
  [19.2, 21.4, -2.5, 2.5, 19.4, 'rest'],
  [21.4, 23.2, -1.8, 1.8, 21.0, 'block'],
  [23.2, 29.0, -2.2, 2.2, 22.4, 'top'],
  [37.0, 43.0, -3.0, 3.0, 20.4, 'pad'],
].map(([s0, s1, x0, x1, top, kind], i) => ({ i, s0, s1, x0, x1, top, kind }));
export const PAD = BLOCKS.length - 1, TOP = PAD - 1;
// the throwers' towers: [s, side, platform height]; each a little higher than the last, alternating sides
export const SPOTS = [[1, -1, 5], [4, 1, 7], [7.5, -1, 9], [11, 1, 11], [14.5, -1, 13], [18, 1, 15], [21.5, -1, 17], [25, 1, 19], [29, -1, 19], [33, 1, 18]];
export const spot = (S, k) => { const [s, side, y] = SPOTS[k]; return { k, s, x: side * S.TOWER_X, y, side }; };
export const hand = (S, c) => ({ s: c.s, x: c.x - Math.sign(c.x) * 0.4, y: c.y + S.ARM_Y });
export const ropeTip = (S, th, l = S.ROPE_LEN) => ({ s: S.ROPE_S + l * Math.sin(th), y: S.ROPE_Y - l * Math.cos(th) });

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export function climbConfig({ difficulty = 'normal' } = {}) {
  const d = DIFFICULTY[difficulty] ? difficulty : 'normal';
  return { ...CLIMB, BOT_SKILL: DIFFICULTY[d], difficulty: d, length: 'climb' };
}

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
    if (b.top <= r.y + lift || (r.air && y0 >= b.top - 1e-6) || r.y + S.HEIGHT <= 0) continue;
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
  const P = players.map((p, i) => ({ id: i, isBot: !!p.isBot, score: 0, hits: 0, kos: 0, run: null, skill: 0.75 + rng() * 0.25 }));
  const order = P.map((p) => p.id);
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  const B = { kind: 'climb', cfg: S, rng, players: P, order, round: 0, rounds: P.length, phase: 'intro', t: 0, runner: null, throwers: [], stones: [], nextStone: 1,
    rope: { th: 0, om: 0, held: false }, cannons: [], balls: [], champion: null, tick: 0 };
  startRound(B); return B;
}
function freshRunner(S, id) {
  return { id, s: 0, x: 0, y: S.DECK, vs: 0, vx: 0, vy: 0, kx: 0, ks: 0, air: false, mode: 'ground', stagger: 0, fall: 0, grace: 0, falls: 0, hits: 0, heads: 0, best: 0, cp: 0,
    lastBy: -1, lastHitT: -99, lastHeadT: -99, leaveT: -99, dizzy: 0, immune: 0, jumpHeld: false, lastPress: -9, prevPress: -9, dive: 0, diveT: 0, dived: false,
    hangB: -1, ledge: 0, face: 0, pullT: 0, pullTot: 0, regrab: 0, noGrab: -1, ropeRegrab: 0, l: 0, th: 0, om: 0,
    fwd: 0, steer: 0, run: false, done: false, finishT: 0, wet: false, think: 0, plan: null, wait: 0 };
}
export function startRound(B) {
  const S = B.cfg; B.round++; B.phase = 'intro'; B.t = -(S.INTRO + S.COUNTDOWN); B.stones = []; B.rope = { th: 0, om: 0, held: false };
  const rid = B.order[B.round - 1];
  B.runner = freshRunner(S, rid);
  B.throwers = B.players.filter((p) => p.id !== rid).map((p, k) => {
    const sp = spot(S, k);
    const c = { id: p.id, k, s: sp.s, x: sp.x, y: sp.y, ammo: S.TUB, go: false, goT: 0, reload: 0.4 + k * 0.15, yaw: 0, pitch: 0.5, pulling: false, pull: 0, jumpWas: false,
      move: 0, moveTot: 0, route: null, think: 0, err: [0, 0], high: false };
    aimAt(S, c, B.runner.s + 2, 0, S.DECK + 1); return c;
  });
}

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
    for (const c of B.throwers) c.ammo = S.TUB; // the runner starts again: full buckets
    return;
  }
  r.best = Math.max(r.best, Math.min(r.s, S.L));
  if (!r.air) {
    const on = supportAt(S, r.s, r.x, r.y), ci = on ? CHECKS.indexOf(on.i) : -1;
    if (ci > r.cp) { r.cp = ci; ev.push({ type: 'checkpoint', s: r.s }); }
    if (on && on.kind === 'pad') { r.done = true; r.finishT = B.t; r.best = S.L; ev.push({ type: 'finish', t: B.t }); }
  }
}

// ---------- stones ----------
export function aimAt(S, c, ts, tx, ty, high = false) { // turn and tilt toward a point (yaw always; pitch if it is in reach)
  const h = hand(S, c), d = Math.hypot(ts - h.s, tx - h.x); c.yaw = Math.atan2(tx - h.x, ts - h.s);
  const p = pitchTo(S, d, ty - h.y, high) ?? pitchTo(S, d, ty - h.y, !high); if (p !== null) c.pitch = p; return p;
}
// the throw angle that reaches flat distance d and height dy (above the hand): low fast arc or high lob; null if out of reach or outside the limits
export function pitchTo(S, d, dy, high = false) {
  const v2 = S.STONE_V * S.STONE_V, g = S.STONE_GRAV, disc = v2 * v2 - g * (g * d * d + 2 * dy * v2);
  if (disc < 0 || d < 0.1) return null;
  const a = Math.atan((v2 + (high ? 1 : -1) * Math.sqrt(disc)) / (g * d));
  return a < S.PITCH_MIN - 1e-9 || a > S.PITCH_MAX + 1e-9 ? null : a;
}
export const stoneTime = (S, d, pitch) => d / (S.STONE_V * Math.cos(pitch));
function throwStone(B, c) {
  const S = B.cfg, h = hand(S, c), p = clamp(c.pitch, S.PITCH_MIN, S.PITCH_MAX), vh = S.STONE_V * Math.cos(p);
  const st = { n: B.nextStone++, by: c.id, s: h.s, x: h.x, y: h.y, vs: Math.cos(c.yaw) * vh, vx: Math.sin(c.yaw) * vh, vy: S.STONE_V * Math.sin(p), age: 0, dead: false, spin: B.rng() };
  B.stones.push(st); return st;
}
function stepStone(B, st, dt, ev) {
  const S = B.cfg; st.age += dt; st.vy -= S.STONE_GRAV * dt; st.s += st.vs * dt; st.x += st.vx * dt; st.y += st.vy * dt;
  for (const b of BLOCKS) if (inRect(b, st.s, st.x, S.STONE_R * 0.5) && st.y < b.top + S.STONE_R * 0.5) { st.dead = true; ev.push({ type: 'thunk', n: st.n, s: st.s, x: st.x, y: Math.min(st.y, b.top) }); return; }
  if (st.y < 0) { st.dead = true; ev.push({ type: 'plop', n: st.n, s: st.s, x: st.x }); return; }
  if (st.age > S.STONE_LIFE) st.dead = true;
}
// the stone against the runner's capsule: null, 'body' or 'head'
function stoneHit(S, r, st) {
  const low = r.dive === 1 || r.dive === 2, top = low ? S.DIVE_TOP : S.R_HIGH, yy = clamp(st.y, r.y + (low ? 0.15 : S.R_LOW), r.y + top);
  if (Math.hypot(st.s - r.s, st.x - r.x, st.y - yy) > S.STONE_R + S.R_RAD) return null;
  return !low && st.y >= r.y + S.HEAD_Y ? 'head' : 'body';
}
function hitRunner(B, r, st, where, ev) {
  const S = B.cfg; r.hits++; r.lastBy = st.by; r.lastHitT = B.t; r.immune = S.HIT_IMMUNE;
  const g = B.players[st.by]; g.hits++; g.score += S.PTS_HIT;
  const side = Math.abs(st.vx) > 0.4 ? Math.sign(st.vx) : Math.sign(r.x - st.x) || 1;
  let knock = false;
  if (where === 'head') { knock = r.dizzy > 0 || B.t - r.lastHeadT <= S.HEAD_GAP; r.heads++; r.lastHeadT = B.t; r.dizzy = S.DIZZY; }
  ev.push({ type: 'hit', by: st.by, n: st.n, s: st.s, x: st.x, y: st.y, head: where === 'head', knock });
  if (r.mode === 'hang') { if (where === 'body' || knock) { r.pullT = 0; dropOff(B, r, ev, 1.2); } return; }
  if (r.mode === 'rope') { if (knock) letGoRope(B, r, ev); else r.om += (st.vs > 0 ? 1 : -1) * S.ROPE_SHAKE / r.l; return; }
  if (knock) { if (!r.air) toAir(B, r); r.vy = S.KNOCK_VY; r.ks = -S.KNOCK_VS; r.kx = side * S.KNOCK_VX; r.dive = 0; ev.push({ type: 'knock' }); }
  else { r.stagger = S.STAGGER; r.kx += side * S.SHOVE * 0.6; }
}

// ---------- the throwers' towers and lift ----------
export function freeTower(B, c) { // the nearest tower after mine that nobody holds and that is still ahead of the runner
  const S = B.cfg, r = B.runner;
  for (let k = c.k + 1; k < SPOTS.length; k++) { const sp = spot(S, k); if (sp.s > r.s + S.MARK && !B.throwers.some((o) => o !== c && o.k === k)) return k; }
  return -1;
}
export const liftTime = (S, a, b) => S.LIFT_IN + Math.min(S.LIFT_MAX, Math.hypot(b.s - a.s, b.x - a.x, b.y - a.y) / S.LIFT_V);
function rideLift(B, c, ev) {
  const S = B.cfg, k = freeTower(B, c);
  if (k < 0) { if (!(c.fullAt > B.t - 1)) { c.fullAt = B.t; ev.push({ type: 'tubeFull', id: c.id }); } return false; }
  const to = spot(S, k); c.route = [{ s: c.s, x: c.x, y: c.y }, { s: to.s, x: to.x, y: to.y }]; c.k = k; c.moveTot = c.move = liftTime(S, c.route[0], c.route[1]);
  c.pulling = false; c.pull = 0; c.go = false; c.goT = 0; ev.push({ type: 'hop', id: c.id, k }); return true;
}

// ---------- bots ----------
// Bot thrower: lead the runner (chest, or the head now and then), with an aim error that shrinks with skill; wind up and let go.
function botThrower(B, c) {
  const S = B.cfg, r = B.runner, sk = S.BOT_SKILL * B.players[c.id].skill, hold = { yaw: c.yaw, pitch: c.pitch };
  if (c.move > 0 || r.fall > 0 || r.done || B.phase !== 'play') return hold;
  if (c.go && !c.pulling && freeTower(B, c) >= 0) return { ...hold, jump: c.goT > 0.25 + 0.6 * (1 - sk) && !c.jumpWas };
  if (c.ammo <= 0) return hold;
  if ((c.reload > 0 || c.flying) && !c.pulling) { c.think = 0; return hold; }
  if (!c.pulling) {
    if (c.think === 0) { c.think = 0.8 + B.rng() * (1.8 - 0.8 * sk); c.err = [(B.rng() - 0.5) * 2, (B.rng() - 0.5) * 2]; c.high = B.rng() < 0.15; c.head = B.rng() < 0.25 + 0.2 * sk; }
    c.think -= 1 / 120; if (c.think > 0) return hold;
  }
  const h = hand(S, c), draw = c.pulling ? (1 - c.pull) * S.PULL_TIME : S.PULL_TIME, ty = r.y + (c.head ? 1.15 : 0.7);
  let ts = r.s, tx = r.x, pitch = null;
  const vs = r.mode === 'rope' ? r.l * r.om * Math.cos(r.th) : r.vs;
  for (let i = 0; i < 3; i++) {
    const d = Math.hypot(ts - h.s, tx - h.x); pitch = pitchTo(S, d, ty - h.y, c.high) ?? pitchTo(S, d, ty - h.y, !c.high); if (pitch === null) break;
    const T = stoneTime(S, d, pitch); ts = r.s + vs * (T + draw) * (0.5 + 0.5 * sk); tx = r.x + r.vx * T * 0.4 * sk;
  }
  if (pitch === null) { c.think = 0.3; return hold; }
  const yaw = Math.atan2(tx - h.x, ts - h.s) + c.err[1] * (0.005 + 0.025 * (1 - sk)), pit = clamp(pitch + c.err[0] * (0.004 + 0.025 * (1 - sk)), S.PITCH_MIN, S.PITCH_MAX); // v1.71.1: a little sharper (the towers are further away)
  const pull = !c.pulling || c.pull < 1; if (!pull) c.think = 0;
  return { yaw, pitch: pit, pull };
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
  const lo = Math.max(nx.x0, on.x0) + 0.45, hi = Math.min(nx.x1, on.x1) - 0.45, tx = lo <= hi ? clamp(r.x, lo, hi) : (nx.x0 + nx.x1) / 2, dx = tx - r.x;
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
//                 or thrower { yaw, pitch, pull (hold to wind up, let go to throw), jump (ride the lift when told to move up) }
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
  for (const c of B.throwers) {
    if (c.move > 0) {
      c.move -= dt; const [a, b] = c.route, u = clamp(1 - Math.max(0, c.move - 0) / (c.moveTot - S.LIFT_IN), 0, 1), e = u * u * (3 - 2 * u);
      c.s = a.s + (b.s - a.s) * e; c.x = a.x + (b.x - a.x) * e; c.y = a.y + (b.y - a.y) * e;
      if (c.move <= 0) { const to = spot(S, c.k); Object.assign(c, { move: 0, s: to.s, x: to.x, y: to.y, route: null, ammo: S.TUB, reload: Math.min(c.reload, 0.3) }); aimAt(S, c, r.s + 2, r.x, r.y + 1); ev.push({ type: 'arrive', id: c.id, k: c.k }); }
      continue;
    }
    const passed = B.phase === 'play' && r.fall <= 0 && r.s > c.s + S.MARK, go = B.phase === 'play' && (passed || c.ammo <= 0);
    if (go && !c.go) ev.push({ type: 'moveUp', id: c.id, why: passed ? 'passed' : 'empty' });
    c.go = go; c.goT = go ? c.goT + dt : 0;
    if (c.reload > 0) c.reload -= dt;
    const inp = (B.players[c.id].isBot ? botThrower(B, c) : inputs.get(c.id)) || {};
    const press = !!inp.jump && !c.jumpWas; c.jumpWas = !!inp.jump;
    if (c.go && press && rideLift(B, c, ev)) continue;
    if (Number.isFinite(inp.yaw)) c.yaw = Math.atan2(Math.sin(inp.yaw), Math.cos(inp.yaw));
    if (Number.isFinite(inp.pitch)) c.pitch = clamp(inp.pitch, S.PITCH_MIN, S.PITCH_MAX);
    const flying = B.stones.some((st) => st.by === c.id); c.flying = flying; // v1.71.1: one stone in the air per thrower
    if (inp.pull && B.phase === 'play' && c.ammo > 0 && (c.pulling || (c.reload <= 0 && !flying))) {
      if (!c.pulling) { c.pulling = true; c.pull = 0; ev.push({ type: 'wind', id: c.id }); }
      c.pull = Math.min(1, c.pull + dt / S.PULL_TIME);
    } else if (c.pulling) {
      c.pulling = false;
      if (c.pull >= 1 && B.phase === 'play') { const st = throwStone(B, c); c.ammo--; c.reload = S.RELOAD; ev.push({ type: 'throw', id: c.id, n: st.n, ammo: c.ammo }); }
      else ev.push({ type: 'unwind', id: c.id });
      c.pull = 0;
    }
  }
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
