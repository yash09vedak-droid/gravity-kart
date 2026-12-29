// Wrecking Run: course 2 of the Hexagon Gauntlet (Bridge Basket Blast). One runner crosses a narrow path over the pool.
// Everyone else holds a heavy foam wrecking ball on a rope, pulled out to the side with both hands, and lets go ONCE.
// A used ball is gone (no reload): its attacker runs along their own walkway to the next free ball. Any touch of a
// fast-moving ball knocks the runner off in the direction the ball was going. A push on letting go curves the swing.
// Pure simulation (no drawing), seeded, 120 Hz, so a server can run it later. Same coordinates as shared/bridge.js:
// s = metres along the path, x = sideways (+ = the runner's right), y = up (pool water at 0, the path at DECK).
import { makeRng } from './core.js';
import { BRIDGE, DIFFICULTY, moveRunner, midAt, halfAt } from './bridge.js';

export const WRECK = {
  ...BRIDGE,
  L: 40, TIME: 60, CHECK: 80,          // path length and time limit; a fall restarts you at the start (no checkpoints)
  STATIONS: 8, ST_FIRST: 4, ST_GAP: 5, // ball stations along the path, alternating left and right
  ROPE: 5, HANG: 0.9,                   // rope length; at the bottom of its swing the ball is this high above the path (chest height)
  HOLD_ANGLE: 1.15,                    // held pulled out this far from straight down (rad, about 66 degrees)
  PUSH_MAX: 5,                        // the biggest push along the path on letting go (m/s): it curves the swing
  GRAVITY: 9.81, BALL_RW: 0.7,         // real gravity for the swing; foam ball radius
  DAMP: 0.18,                          // the swing dies down (per second)
  BOUNCE: 0.75,                         // v1.83.0 two balls that meet: how much of their closing speed they bounce apart with
  V_MIN: 1.5,                          // slower than this the ball only nudges you
  LIVE: 9, WINCH: 2,                   // seconds after letting go before the used ball is winched up out of the way, and how long that takes
  POOL_HALF: 18,                       // a big pool: water out to 18 m each side, so anyone who slips lands in it
  // attackers run on narrow foam ramps over the pool, platform to platform along their own side (straight from platform to platform)
  PLAT: 1.3, RAMP_W: 0.9,              // platform half-size; ramp width (v1.83.0: straight ramps)
  ZIG_X: 2.4,                          // v1.83.0 the runner's path zigzags: a corner halfway between two balls, this far out (Yash's scale: 0 = 0 %, 1.2 = 25 %, 2.4 = 50 %, v1.84.0)
  A_COYOTE: 0.12, A_TRIP: 0.4, A_SPRING: 10, TEASES: 6, TEASE_GAP: 1.2, // v1.85.0 a jump still counts this long after the edge; stepping off without jumping keeps only this much speed (you drop into the pool); a high jump back to their own ramp; teases, and the time between two
  A_RUN: 4.0, A_ACC: 14, A_DEC: 18, A_AIR: 0.35, A_JUMP: 4.2, A_EDGE: 0.1, // attackers: top speed (a little faster than the runner), speeding up, stopping, air control, jump, overhang
  A_SWIM: 3.0, A_GRACE: 0.8,           // after a slip: time in the pool before you are back on your last platform
  GRAB: 0.5, REACH: 0.9,               // haul the ball back; how close to the ball's platform centre you must be to grab it
  KNOCK_MAX: 9, KNOCK_MIN_X: 2.5, FLY_TIME: 2.4, // knock-off: top flight speed, least sideways speed, time until you are back at the start
  TAUNT_GAP: 1.0,
  PTS_FINISH: 10, PTS_KO: 3,
};

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const stationSide = (k) => (k % 2 ? 1 : -1);
// where station k is: s along the path, its side, the rope anchor high above the middle of the path, and the held ball
export function station(S, k) {
  const side = stationSide(k), ay = S.DECK + S.HANG + S.ROPE;
  return { k, s: S.ST_FIRST + k * S.ST_GAP, side, ay, hx: side * S.ROPE * Math.sin(S.HOLD_ANGLE), hy: ay - S.ROPE * Math.cos(S.HOLD_ANGLE) };
}
export const ballPos = (S, b) => { const st = station(S, b.k); return { s: st.s + b.p[0], x: b.p[1], y: st.ay + b.p[2] }; };
export const ballSpeed = (b) => Math.hypot(b.v[0], b.v[1], b.v[2]);
function heldBall(S, b) { const st = station(S, b.k); b.p = [0, st.hx, st.hy - st.ay]; b.v = [0, 0, 0]; }

// one step of a ball on a rope: gravity, a little drag, then keep it on the rope (a spherical pendulum)
export function swing(S, b, dt) {
  b.v[2] -= S.GRAVITY * dt; const k = Math.exp(-S.DAMP * dt); b.v[0] *= k; b.v[1] *= k; b.v[2] *= k;
  b.p[0] += b.v[0] * dt; b.p[1] += b.v[1] * dt; b.p[2] += b.v[2] * dt;
  const l = Math.hypot(b.p[0], b.p[1], b.p[2]) || 1, f = S.ROPE / l; b.p[0] *= f; b.p[1] *= f; b.p[2] *= f;
  const n = [b.p[0] / S.ROPE, b.p[1] / S.ROPE, b.p[2] / S.ROPE], vr = b.v[0] * n[0] + b.v[1] * n[1] + b.v[2] * n[2];
  b.v[0] -= vr * n[0]; b.v[1] -= vr * n[1]; b.v[2] -= vr * n[2];
}
function letGo(S, b, aim) { heldBall(S, b); b.v = [clamp(+aim || 0, -1, 1) * S.PUSH_MAX, 0, 0]; b.state = 'swing'; b.t = 0; }
// where (ds along the path from the station, x sideways) and when a ball let go with this aim first crosses the runner's path.
// v1.84.0: it follows the zigzag (before a station the path is on the thrower's side, after it on the far side; every station of one side is the same)
export function crossing(S, aim, k = 0) {
  const q = 2 + (k % 2), b = { k: q, p: [0, 0, 0], v: [0, 0, 0] }; letGo(S, b, aim); const side = stationSide(q), s0 = station(S, q).s, dt = 1 / 120, off = () => (b.p[1] - midAt(S, s0 + b.p[0])) * side;
  for (let t = 0; t < 4; t += dt) { swing(S, b, dt); if (off() <= 0) return { t: t + dt, ds: b.p[0], x: b.p[1] }; }
  return null;
}
const AIMS = [-1, -0.5, 0, 0.5, 1];

export function wreckConfig({ difficulty = 'normal' } = {}) {
  const d = DIFFICULTY[difficulty] ? difficulty : 'normal';
  const S = { ...WRECK, BOT_SKILL: DIFFICULTY[d], difficulty: d, length: 'wreck' };
  // the zigzag: straight to the first ball, a corner halfway between each two balls (first right, then left ...), under each ball the middle
  S.ZIG = [[S.ST_FIRST, 0]]; for (let k = 0; k < S.STATIONS - 1; k++) S.ZIG.push([S.ST_FIRST + (k + 0.5) * S.ST_GAP, k % 2 ? -S.ZIG_X : S.ZIG_X]); S.ZIG.push([S.ST_FIRST + (S.STATIONS - 1) * S.ST_GAP, 0]);
  S.ZIG_K = Math.hypot(1, (2 * S.ZIG_X) / S.ST_GAP);
  S.PLAT_Y = station(S, 0).hy - 1.3; // the attackers' platforms and ramps: just under the held ball
  return S;
}

// players: [{ isBot }] in seat order. Runner order is a seeded shuffle; everyone runs once.
export function createWrecking({ players = [{ isBot: false }, { isBot: true }, { isBot: true }], seed = 1, options = {} } = {}) {
  const S = wreckConfig(options), rng = makeRng(seed);
  const P = players.map((p, i) => ({ id: i, isBot: !!p.isBot, score: 0, hits: 0, kos: 0, run: null, skill: 0.75 + rng() * 0.25 }));
  const order = P.map((p) => p.id);
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  const cross = AIMS.map((a) => ({ aim: a, ...crossing(S, a) }));
  const B = { kind: 'wreck', cfg: S, rng, players: P, order, round: 0, rounds: P.length, phase: 'intro', t: 0, runner: null, attackers: [], wballs: [], cross,
    cannons: [], balls: [], champion: null, tick: 0 };
  startRound(B); return B;
}

export function startRound(B) {
  const S = B.cfg; B.round++; B.phase = 'intro'; B.t = -(S.INTRO + S.COUNTDOWN);
  const rid = B.order[B.round - 1];
  B.runner = { id: rid, s: 0, x: 0, y: S.DECK, vs: 0, vy: 0, kx: 0, air: false, stagger: 0, fall: 0, grace: 0, falls: 0, hits: 0, best: 0, cp: 0, lastBy: -1, lastHitT: -99,
    jumpHeld: false, lastPress: -9, vx: 0, dive: 0, diveT: 0, fwd: 0, run: false, done: false, finishT: 0, steer: 0, flyVs: 0, tauntT: 0, fwdT: 0,
    think: 0, plan: null, mode: 'go', baitT: 0, patience: 0, fake: 0, commitT: 0, stillT: 0 };
  B.wballs = Array.from({ length: S.STATIONS }, (_, k) => { const b = { k, state: 'free', by: -1, t: 0, p: [0, 0, 0], v: [0, 0, 0], aim: 0 }; heldBall(S, b); return b; });
  // attackers alternate sides; each starts on their side's platform chain, holding the first free ball on that side
  B.attackers = B.players.filter((p) => p.id !== rid).map((p, i) => {
    const side = i % 2 ? 1 : -1, a = { id: p.id, side, s: 0, x: 0, y: 0, vs: 0, vx: 0, vy: 0, air: false, face: 0, state: 'walk', t: 0, k: -1, aim: 0, actHeld: false,
      think: 0, err: 0, used: 0, falls: 0, home: null, wob: 0, grace: 0, teaseT: 0, coy: 0, offV: [0, 0] };
    const start = route(S, side)[0]; Object.assign(a, { s: start.s, x: start.x, y: S.PLAT_Y, home: { s: start.s, x: start.x } });
    const b = B.wballs.find((w) => w.state === 'free' && stationSide(w.k) === side);
    if (b) { const pl = platformOf(S, b.k); b.state = 'held'; b.by = a.id; a.k = b.k; a.state = 'hold'; Object.assign(a, { s: pl.s, x: pl.x, home: { s: pl.s, x: pl.x } }); }
    a.face = a.side > 0 ? -Math.PI / 2 : Math.PI / 2; // facing the path
    return a;
  });
}

// ---------- the attackers' ramps ----------
// Each side: a start platform, then one platform per station on that side (beside the held ball), joined by narrow ramps
// (v1.83.0, Yash: straight, no more zigzag). Platforms are squares; ramps are straight strips between two points.
export const platformOf = (S, k) => { const st = station(S, k); return { s: st.s, x: st.hx + st.side * 0.8, k }; };
export function route(S, side) { // the nodes along one side, from the start: { s, x, kind: 'start' | 'plat', k }
  const plats = []; for (let k = 0; k < S.STATIONS; k++) if (stationSide(k) === side) plats.push({ ...platformOf(S, k), kind: 'plat' });
  const nodes = [{ s: plats[0].s - 7, x: plats[0].x, kind: 'start', k: -1 }];
  nodes.push(...plats);
  return nodes;
}
export function walkways(S) { // { pads: [{ s, x, h, kind, k }], strips: [{ a: {s,x}, b: {s,x} }] } for both sides
  if (S._walk) return S._walk;
  const pads = [], strips = [];
  for (const side of [-1, 1]) {
    const nodes = route(S, side);
    for (const n of nodes) pads.push({ s: n.s, x: n.x, h: n.kind === 'start' ? S.PLAT * 1.2 : S.PLAT, kind: n.kind, k: n.k, side });
    for (let i = 1; i < nodes.length; i++) strips.push({ a: nodes[i - 1], b: nodes[i], side });
  }
  return (S._walk = { pads, strips });
}
// is there floor under this point (with a little overhang allowed)? returns the pad you stand on, true for a ramp, or null
export function floorAt(S, s, x) {
  const w = walkways(S), e = S.A_EDGE;
  for (const p of w.pads) if (Math.abs(s - p.s) <= p.h + e && Math.abs(x - p.x) <= p.h + e) return p;
  for (const r of w.strips) {
    const ds = r.b.s - r.a.s, dx = r.b.x - r.a.x, l2 = ds * ds + dx * dx, u = clamp(((s - r.a.s) * ds + (x - r.a.x) * dx) / l2, 0, 1);
    if (Math.hypot(s - (r.a.s + ds * u), x - (r.a.x + dx * u)) <= S.RAMP_W / 2 + e) return true;
  }
  return null;
}

// v1.83.0: is this point over the runner's path?
export const onPath = (S, s, x) => s >= -1 && s <= S.L + 1 && Math.abs(x - midAt(S, s)) <= halfAt(S) + S.A_EDGE;
export const onDeck = (S, a) => a.state === 'walk' && !a.air && a.y < S.PLAT_Y - 1; // standing on the runner's path (nobody is blocked there: people pass through each other)

// ---------- attackers ----------
// input: { ms, mx } = the way to run (sim directions: +s toward the finish, +x to the runner's right; length up to 1),
// act (press) = grab the free ball on this platform / let go of the one you hold / otherwise jump; aim -1..1 = curve while holding;
// tease 1..4 = one of the teases (v1.83.0). From a ramp you can jump down onto the runner's path: easiest at a corner on your side, or with a run-up. Jumping toward your own side there springs you back up.
export function moveAttacker(B, a, inp, dt, ev) { // exported v1.67.8: the online client predicts its own attacker with it
  const S = B.cfg, press = !!inp.act && !a.actHeld; a.actHeld = !!inp.act;
  if (a.grace > 0) a.grace -= dt; a.teaseT = Math.max(0, (a.teaseT || 0) - dt);
  if (inp.tease >= 1 && inp.tease <= S.TEASES && a.teaseT <= 0 && a.state === 'walk') { a.teaseT = S.TEASE_GAP; ev.push({ type: 'tease', id: a.id, n: Math.floor(inp.tease) }); }
  if (a.state === 'swim') { // slipped off: drop into the pool, splash, swim, then back on your last platform
    a.vy -= S.GRAV * dt; a.y += a.vy * dt; a.s += a.vs * dt; a.x += a.vx * dt;
    if (a.y < 0) { if (!a.wet) { a.wet = true; ev.push({ type: 'asplash', id: a.id, s: a.s, x: a.x }); } a.vy += (-a.y * 30 + S.GRAV) * dt; a.vy *= Math.exp(-5 * dt); a.vs *= Math.exp(-5 * dt); a.vx *= Math.exp(-5 * dt); }
    a.t -= dt;
    if (a.t <= 0) { Object.assign(a, { state: 'walk', s: a.home.s, x: a.home.x, y: S.PLAT_Y, vs: 0, vx: 0, vy: 0, air: false, wet: false, grace: S.A_GRACE }); ev.push({ type: 'aback', id: a.id }); }
    return;
  }
  if (a.state === 'grab') { a.t -= dt; if (a.t <= 0) { a.state = 'hold'; a.t = 0; } return; }
  if (a.state === 'hold') {
    a.aim = clamp(+inp.aim || 0, -1, 1); const b = B.wballs[a.k]; b.aim = a.aim;
    if (press && B.phase === 'play') { letGo(S, b, a.aim); a.used++; a.state = 'walk'; a.k = -1; ev.push({ type: 'release', id: a.id, k: b.k, aim: a.aim }); }
    return;
  }
  // walking: run the way you push, with momentum; little control in the air
  let ms = +inp.ms || 0, mx = +inp.mx || 0; const m = Math.hypot(ms, mx); if (m > 1) { ms /= m; mx /= m; }
  const ws = a.leap && a.air ? a.vs : ms * S.A_RUN, wx = a.leap && a.air ? a.vx : mx * S.A_RUN, k = (a.air ? (a.trip ? 0 : S.A_AIR) : 1) * dt;
  const acc = (cur, want) => clamp(want - cur, -(Math.abs(want) > Math.abs(cur) ? S.A_ACC : S.A_DEC) * k, (Math.abs(want) > Math.abs(cur) ? S.A_ACC : S.A_DEC) * k);
  a.vs += acc(a.vs, ws); a.vx += acc(a.vx, wx);
  if (Math.hypot(a.vs, a.vx) > 0.3) a.face = Math.atan2(a.vx, a.vs);
  a.s += a.vs * dt; a.x += a.vx * dt;
  const deck = onDeck(S, a);
  a.coy = Math.max(0, (a.coy || 0) - dt); const late = press && a.air && a.coy > 0; if (late) { a.vs = a.offV[0]; a.vx = a.offV[1]; a.vy = S.A_JUMP; a.coy = 0; a.trip = false; ev.push({ type: 'ajump', id: a.id }); } // pressed just after the edge
  if (press && deck) {
    const back = mx * a.side > 0.3; a.vy = S.A_JUMP; a.leap = a.trip = false; if (back) springBack(S, a); a.air = true; a.hop = !back; ev.push({ type: 'ajump', id: a.id });
  } else if (press && !a.air) {
    const pad = floorAt(S, a.s, a.x), b = pad && pad.kind === 'plat' ? B.wballs[pad.k] : null;
    if (b && b.state === 'free' && Math.hypot(a.s - pad.s, a.x - pad.x) <= S.REACH + 0.5) { // grab it
      b.state = 'held'; b.by = a.id; a.k = b.k; a.state = 'grab'; a.t = S.GRAB; Object.assign(a, { s: pad.s, x: pad.x, vs: 0, vx: 0, face: a.side > 0 ? -Math.PI / 2 : Math.PI / 2 });
      ev.push({ type: 'grab', id: a.id, k: a.k }); return;
    }
    a.vy = S.A_JUMP; a.air = true; a.trip = false; /* v1.85.0 (Yash): a real jump; whether it reaches the bridge is up to you */ ev.push({ type: 'ajump', id: a.id });
  }
  if (a.air) {
    a.vy -= S.GRAV * dt; a.y += a.vy * dt; if (a.hop) stayOn(S, a);
    if (a.y <= S.PLAT_Y && a.vy < 0 && a.y > S.PLAT_Y - 0.25 && floorAt(S, a.s, a.x)) { a.y = S.PLAT_Y; a.vy = 0; a.air = false; if (a.leap) { a.leap = false; a.vx = 0; } }
    else if (a.y <= S.DECK && a.vy < 0) { if (a.y > S.DECK - 0.3 && onPath(S, a.s, a.x)) { a.y = S.DECK; a.vy = 0; a.vx *= 0.3; a.air = a.leap = false; if (!a.hop) ev.push({ type: 'deck', id: a.id }); a.hop = false; } else if (a.y < S.DECK - 0.3) { slip(B, a, ev); return; } } // v1.83.0: past the ramps you fall to the runner's path, or into the pool
  } else if (deck) {
    stayOn(S, a);
  } else {
    const f = floorAt(S, a.s, a.x);
    if (!f) { a.offV = [a.vs, a.vx]; a.coy = S.A_COYOTE; a.vs *= S.A_TRIP; a.vx *= S.A_TRIP; a.vy = 0; a.air = a.trip = true; return; }
    if (f !== true) a.home = { s: f.s, x: f.x }; // the last platform you stood on
  }
}
// attackers never slip off the bridge: they leave it by jumping toward their own side
function stayOn(S, a) { a.s = clamp(a.s, 0, S.L); const m = midAt(S, a.s), h = halfAt(S); if (Math.abs(a.x - m) > h) { a.x = m + Math.sign(a.x - m) * h; a.vx = 0; } }
// the way back: from anywhere on the path to the middle of my own ramp
function springBack(S, a) {
  const nodes = route(S, a.side), T = (S.A_SPRING + Math.sqrt(S.A_SPRING ** 2 - 2 * S.GRAV * (S.PLAT_Y - a.y))) / S.GRAV, to = clamp(a.s + a.vs * T, nodes[0].s, nodes[nodes.length - 1].s);
  a.vy = S.A_SPRING; a.vs = (to - a.s) / T; a.vx = (nodes[0].x - a.x) / T; a.leap = true;
}
function slip(B, a, ev) { a.leap = a.hop = false; a.state = 'swim'; a.t = B.cfg.A_SWIM; a.air = true; a.falls++; a.wet = false; ev.push({ type: 'afall', id: a.id, s: a.s, x: a.x }); }
// where an attacker is (for drawing)
export function attackerSpot(S, a) { return { s: a.s, x: a.x, y: a.y, up: a.state === 'hold' || a.state === 'grab' ? 1 : 0 }; }

// v1.83.0 a bot with no ball left on its side: run along the ramp to a corner of the path near the runner, jump down onto it and tease
function airSteer(S, a) { // in the air: push or brake so that you come down on the path
  if (a.leap) return {}; const h = Math.max(0, a.y - S.DECK), T = (a.vy + Math.sqrt(a.vy * a.vy + 2 * S.GRAV * h)) / S.GRAV, to = clamp(a.s + a.vs * T, 0, S.L);
  return { ms: clamp(a.vs / S.A_RUN, -1, 1), mx: clamp(((midAt(S, to) - a.x) / Math.max(T, 0.1)) / S.A_RUN, -1, 1) };
}
function hopDown(B, a) {
  const S = B.cfg, r = B.runner, tease = a.teaseT <= 0 && B.rng() < 0.004 ? 1 + Math.floor(B.rng() * S.TEASES) : 0, lx = platformOf(S, a.side > 0 ? 1 : 0).x;
  let c = null; for (const [s] of S.ZIG) if (Math.sign(midAt(S, s)) === a.side && s > r.s + 1 && (!c || s < c)) c = s;
  if (c === null || r.fall > 0) return { tease };
  const ds = c - a.s, d = Math.abs(ds); if (Math.abs(a.x - lx) > 0.6 || (d > 0.35 && Math.abs(a.x - lx) > 0.3)) return { ms: 0, mx: clamp((lx - a.x) * 2, -1, 1), tease }; // back to the middle of the ramp first
  if (d > 0.35) return { ms: clamp(ds * 1.2, -1, 1), mx: clamp((lx - a.x) * 2, -0.4, 0.4), tease };
  return { ms: 0, mx: -a.side, act: !a.actHeld && Math.abs(a.x - lx) > S.RAMP_W / 2 }; // (a run-up across the ramp, then jump from its edge)
}
// ... and on the path: keep a few steps in front of the runner, facing them, teasing
function pester(B, a) {
  const S = B.cfg, r = B.runner, want = clamp(r.s + 2.6, 1, S.L - 1), ds = want - a.s, look = clamp(a.s + Math.sign(ds) * 0.4, 0, S.L), mx = clamp((midAt(S, look) - a.x) * 2.5, -1, 1);
  if (Math.abs(ds) < 0.5 && !a.air) a.face = Math.PI; return { ms: Math.abs(ds) < 0.3 ? 0 : clamp(ds, -0.8, 0.8), mx, tease: a.teaseT <= 0 && Math.abs(ds) < 1.2 && B.rng() < 0.01 ? 1 + Math.floor(B.rng() * S.TEASES) : 0 };
}

// Bot attacker: follow the ramps to the nearest free ball on my side that the runner has not passed yet, slowing for the bends
// (easy bots wobble and now and then slip in), grab it, then wait for the runner to commit and let go with the push that meets them.
function botAttacker(B, a) {
  const S = B.cfg, r = B.runner, sk = S.BOT_SKILL * B.players[a.id].skill;
  if (a.state === 'walk') {
    if (r.done) return {};
    if (a.air || onDeck(S, a)) return onDeck(S, a) ? pester(B, a) : airSteer(S, a);
    let target = null;
    for (const b of B.wballs) {
      if (b.state !== 'free' || stationSide(b.k) !== a.side) continue; const st = station(S, b.k);
      if (st.s < r.s + 2) continue; // the runner is already past it (or about to be)
      if (!target || st.s < target.s) target = platformOf(S, b.k);
    }
    if (!target) return hopDown(B, a);
    if (Math.hypot(target.s - a.s, target.x - a.x) < 0.45 && !a.air) { a.vs = a.vx = a.vs * 0.5; return { act: !a.actHeld }; }
    // next node along the route toward the target
    const nodes = route(S, a.side), dir = Math.sign(target.s - a.s) || 1;
    let wp = target; for (const n of dir > 0 ? nodes : [...nodes].reverse()) if ((n.s - a.s) * dir > 0.3) { wp = (n.s - target.s) * dir > 0 ? target : n; break; }
    if (Math.abs(wp.s - a.s) > 2.2) wp = { s: a.s + dir * 2.2, x: target.x }; // a long straight ramp: look a little way ahead, so a wobble is corrected
    const ds = wp.s - a.s, dx = wp.x - a.x, d = Math.hypot(ds, dx) || 1;
    const brake = Math.min(1, Math.sqrt(2 * S.A_DEC * (0.45 + 0.4 * sk) * d) / S.A_RUN + 0.25); // slow down into a bend
    a.wob += 1 / 120; const wob = (1 - sk) * 0.48 * Math.sin(a.wob * 2.3 + a.id); // easy bots wobble
    return { ms: (ds / d) * brake - wob * (dx / d), mx: (dx / d) * brake + wob * (ds / d) };
  }
  if (a.state !== 'hold' || B.phase !== 'play' || r.fall > 0 || r.done) return { act: false, aim: a.aim };
  const st = station(S, a.k);
  if (a.think > 0) { a.think -= 1 / 120; return { act: false, aim: a.aim }; }
  // which push meets the runner? predict where they will be when the ball arrives
  const commit = 0.1 + 0.3 * sk, tol = 0.45 + 0.9 * (1 - sk), v = r.vs;
  let best = null;
  if (a.pickK !== a.k) { a.pickK = a.k; a.pick = B.rng() < 0.5 ? 0 : B.cross.length - 1; } // v1.84.0: each ball gets a strong curve one way or the other (only strongly curved balls can meet); once the runner is close, any curve that hits
  for (const [i, c] of B.cross.entries()) { if (i !== a.pick && r.s < st.s + B.cross[0].ds - 0.5) continue; const pred = r.s + v * c.t * (0.6 + 0.4 * sk), miss = Math.abs(st.s + c.ds - pred); if (!best || miss < best.miss) best = { c, miss, pred }; }
  const steady = r.fwdT >= commit && v > 1.0, parked = Math.abs(v) < 0.3 && Math.abs(r.s - (st.s + best.c.ds)) < 0.6 + 0.4 * sk && r.stillT > 0.25;
  if (best.miss < tol && (steady || parked)) {
    a.think = 0; const aim = clamp(best.c.aim + (B.rng() - 0.5) * 2 * (1 - sk), -1, 1);
    return { act: !a.actHeld, aim };
  }
  if (r.s > st.s + 3) return { act: !a.actHeld, aim: 1 }; // the runner got past: throw it anyway, it might catch them on the way
  // the runner is waiting at the edge of my zone: now and then guess that they are about to dash (the bluff works both ways)
  const edge = st.s + B.cross[0].ds - 1.1 - r.s;
  if (r.stillT > 0.4 && edge > 0 && edge < 2.2 && B.rng() < 0.012 * (0.5 + sk)) return { act: !a.actHeld, aim: 1 };
  a.think = 0.04 + 0.1 * (1 - sk); return { act: false, aim: a.aim };
}

// ---------- runner bot ----------
// Approach a held ball's danger zone, stop at its edge and fake (a quick step in and back) to bait the throw,
// wait out any swinging ball, then dash. It reacts to balls only after a human-like delay.
function zoneOf(B, k) { const st = station(B.cfg, k); let lo = Infinity, hi = -Infinity; for (const c of B.cross) { lo = Math.min(lo, st.s + c.ds); hi = Math.max(hi, st.s + c.ds); } return [lo - 1.1, hi + 1.1]; }
function plannedHit(B, r, fwd, run, secs, react, margin = 0.25) {
  const S = B.cfg, dt = 1 / 30, live = B.wballs.filter((b) => b.state === 'swing' && b.t > react).map((b) => ({ k: b.k, p: [...b.p], v: [...b.v] }));
  if (!live.length) return false;
  let s = r.s, vs = r.vs; const off = r.x - midAt(S, r.s);
  for (let t = 0; t < secs; t += dt) {
    const want = (fwd > 0 ? (run ? S.RUN_V : S.WALK_V) : fwd < 0 ? -S.WALK_V : 0) / S.ZIG_K, x = midAt(S, s) + off; // (along the zigzag)
    vs += clamp(want - vs, -(Math.abs(want) > Math.abs(vs) ? S.ACCEL : S.DECEL) * dt, (Math.abs(want) > Math.abs(vs) ? S.ACCEL : S.DECEL) * dt); s += vs * dt;
    for (const b of live) { swing(S, b, dt); if (ballSpeed(b) < S.V_MIN) continue; const p = ballPos(S, b);
      if (Math.hypot(p.s - s, p.x - x, p.y - clamp(p.y, r.y + S.R_LOW, r.y + S.R_HIGH)) < S.BALL_RW + S.R_RAD + margin) return true; }
  }
  return false;
}
// v1.84.0: a bot's plan (forward, back or stand) as a way to run: toward a point a little further along the path
function botRun(S, r, p) {
  if (!p.fwd) { const d = midAt(S, r.s) - r.x; return { ...p, free: true, run: false, ms: 0, mx: clamp(d * 2, -0.6, 0.6) }; }
  const dir = Math.sign(p.fwd), ahead = 0.45, a = Math.atan2(midAt(S, r.s + dir * ahead) - r.x, dir * ahead) + (p.wob || 0) * 0.5; return { ...p, free: true, ms: Math.cos(a), mx: Math.sin(a) };
}
function botRunner(B, r) {
  const S = B.cfg, sk = 0.55 + 0.45 * S.BOT_SKILL * B.players[r.id].skill, react = 0.46 + 0.36 * (1 - sk), margin = -0.1 + 0.35 * sk; // slower and sloppier on easy
  if (r.fall > 0) return {};
  if (r.think > 0 && r.plan) { r.think -= 1 / 120; if (r.plan.on) r.plan.steer = clamp((midAt(S, r.s + (r.plan.fwd > 0 ? 0.45 : r.plan.fwd < 0 ? -0.25 : 0)) - r.x) * 3, -1, 1) + (r.plan.wob || 0); return r.plan; } // (it keeps following the zigzag between two thoughts)
  r.think = 0.08 + 0.1 * (1 - sk);
  const to = (ds) => clamp((midAt(S, r.s + ds) - r.x) * 3, -1, 1), steer = to(0), go = { fwd: 1, run: true, steer: to(0.45) }, stop = { fwd: 0, run: false, steer }, back = { fwd: -1, run: false, steer: to(-0.25) };
  // the next held ball whose zone is not behind me
  let zone = null;
  for (const b of B.wballs) { if (b.state !== 'held') continue; const z = zoneOf(B, b.k); if (z[1] > r.s && (!zone || z[0] < zone[0])) zone = z; }
  let want = go;
  if (zone && r.s < zone[0]) {
    if (r.s < zone[0] - 1.6 || B.t > S.TIME - 12) { want = go; r.mode = 'go'; r.baitT = 0; } // late in the round: just go for it
    else if (r.mode === 'dash') want = go;
    else { // at the edge: bait
      if (r.mode !== 'bait') { r.mode = 'bait'; r.baitT = 0; r.patience = 1.5 + B.rng() * (2 + 3 * sk); r.fake = 0; }
      r.baitT += r.think;
      if (r.baitT > r.patience) { want = go; if (r.mode === 'bait') { r.mode = 'dash'; r.commitT = B.rng() < 0.75 - 0.45 * sk ? 0.5 + 0.4 * B.rng() : 0; } } // nobody bit: dash (and sometimes don't look back)
      else { r.fake = (r.fake + 1) % 6; want = r.fake < 2 ? go : r.fake < 4 ? back : stop; // in, out, wait
        if (r.fake === 5 && B.rng() < 0.3) want = { ...stop, taunt: true }; }
    }
  } else if (r.mode !== 'dash') r.mode = 'go';
  if (r.mode === 'dash' && (!zone || r.s >= zone[1])) r.mode = 'go';
  if (r.commitT > 0) { r.commitT -= r.think; r.plan = { ...go, on: true }; return r.plan; } // committed to the dash: eyes on the finish
  // never walk into a swinging ball you have seen
  const secs = 1.3;
  const hit = (f, run) => plannedHit(B, r, f, run, secs, react, margin);
  if (hit(want.fwd, want.run)) {
    want = !hit(0, false) ? stop : !hit(-1, false) ? back : !hit(1, true) ? go : stop;
  }
  if (B.rng() > 0.6 + 0.4 * sk) want = { ...want, wob: (B.rng() - 0.5) * 0.8 }; // easy bots wobble
  want = { ...want, on: true }; want.steer = clamp(want.steer + (want.wob || 0), -1, 1); r.plan = want; return want;
}

// ---------- the step ----------
// inputs: Map id -> runner { fwd, run, steer, jump, taunt } or attacker { move -1..1 along the walkway, act (press: grab / let go / jump), aim -1..1 push, tease 1..4 }
export function stepWrecking(B, dt, inputs = new Map()) {
  const S = B.cfg, ev = []; B.tick++;
  if (B.phase === 'done') return ev;
  B.t += dt;
  if (B.phase === 'intro' && B.t >= -S.COUNTDOWN) { B.phase = 'count'; ev.push({ type: 'count' }); }
  if (B.phase === 'count' && B.t >= 0) { B.phase = 'play'; ev.push({ type: 'go' }); }
  const r = B.runner;
  stepBalls(B, dt, ev);
  if (B.phase === 'end') {
    if (r.fall > 0) { flyRunner(B, r, dt); moveRunner(B, r, {}, dt, ev); }
    for (const a of B.attackers) if (a.state === 'swim' || a.air) moveAttacker(B, a, {}, dt, ev);
    if (B.t >= B.endAt) {
      if (B.round >= B.rounds) { B.phase = 'done'; const top = Math.max(...B.players.map((p) => p.score)); B.champion = B.players.find((p) => p.score === top).id; ev.push({ type: 'done', champion: B.champion }); }
      else { startRound(B); ev.push({ type: 'round', round: B.round, runner: B.runner.id }); }
    }
    return ev;
  }
  for (const a of B.attackers) { const inp = B.players[a.id].isBot ? botAttacker(B, a) : inputs.get(a.id) || {}; moveAttacker(B, a, inp, dt, ev); }
  if (B.phase === 'play') {
    const rin = B.players[r.id].isBot ? botRun(S, r, botRunner(B, r)) : inputs.get(r.id) || {};
    if (rin.taunt && r.tauntT <= 0 && r.fall <= 0) { r.tauntT = S.TAUNT_GAP; ev.push({ type: 'taunt', id: r.id }); }
    if (r.tauntT > 0) r.tauntT -= dt;
    if (r.fall > 0) flyRunner(B, r, dt);
    moveRunner(B, r, rin, dt, ev);
    r.fwdT = r.vs > 1.0 ? r.fwdT + dt : 0; r.stillT = Math.abs(r.vs) < 0.3 ? (r.stillT || 0) + dt : 0; // bots watch how steadily the runner moves
    if (r.fall <= 0 && !r.done && r.grace <= 0) hitTest(B, r, ev);
    if (r.done || B.t >= S.TIME) endRound(B, ev);
  }
  return ev;
}
function stepBalls(B, dt, ev) {
  const S = B.cfg;
  for (const b of B.wballs) {
    if (b.state === 'swing') { swing(S, b, dt); b.t += dt; if (b.t >= S.LIVE) { b.state = 'up'; b.t = 0; ev.push({ type: 'winch', k: b.k }); } }
    else if (b.state === 'up') { swing(S, b, dt); b.t = Math.min(S.WINCH, b.t + dt); }
  }
  for (let k = 1; k < B.wballs.length; k++) knockBalls(S, B.wballs[k - 1], B.wballs[k], ev); // only neighbours hang close enough to meet
}
// v1.83.0 (Yash): balls hit each other. Two equal balls, each kept on its own rope: the blow acts along the line between their middles, and each
// ball can only take the part of it that its rope lets it move in. A ball that is still held or tied stays put, and the other bounces off it.
export function knockBalls(S, a, b, ev) {
  const free = (q) => q.state === 'swing'; if ((!free(a) && !free(b)) || a.state === 'up' || b.state === 'up') return false;
  const d = [(b.k - a.k) * S.ST_GAP + b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]], l = Math.hypot(d[0], d[1], d[2]) || 1e-6, over = 2 * S.BALL_RW - l; if (over <= 0) return false;
  const n = d.map((x) => x / l), dot = (u, w) => u[0] * w[0] + u[1] * w[1] + u[2] * w[2];
  const along = (q) => { if (!free(q)) return [0, 0, 0]; const u = q.p.map((x) => x / S.ROPE), c = dot(n, u); return n.map((x, i) => x - c * u[i]); }; // the way this ball can give
  const na = along(a), nb = along(b), m = dot(na, na) + dot(nb, nb); if (m < 1e-6) return false;
  const close = dot(a.v, n) - dot(b.v, n), J = close > 0 ? ((1 + S.BOUNCE) * close) / m : 0;
  for (let i = 0; i < 3; i++) { a.v[i] -= J * na[i]; b.v[i] += J * nb[i]; a.p[i] -= (over / m) * na[i]; b.p[i] += (over / m) * nb[i]; }
  for (const q of [a, b]) if (free(q)) { const f = S.ROPE / Math.hypot(q.p[0], q.p[1], q.p[2]); q.p = q.p.map((x) => x * f); }
  if (close > 0.6) { const st = station(S, a.k); ev.push({ type: 'clack', k: a.k, k2: b.k, s: st.s + a.p[0] + (n[0] * l) / 2, x: a.p[1] + (n[1] * l) / 2, y: st.ay + a.p[2] + (n[2] * l) / 2, v: close }); }
  return true;
}
// knocked flying: the bridge runner code moves you sideways and down; this adds the push along the path
function flyRunner(B, r, dt) { r.s = Math.max(-1, r.s + r.flyVs * dt); r.flyVs *= Math.exp(-(r.y < 0 ? 5 : 0.3) * dt); }
function hitTest(B, r, ev) {
  const S = B.cfg, low = r.dive === 1 || r.dive === 2;
  for (const b of B.wballs) {
    if (b.state !== 'swing') continue; const sp = ballSpeed(b); if (sp < S.V_MIN) continue;
    const p = ballPos(S, b), yy = clamp(p.y, r.y + (low ? 0.15 : S.R_LOW), r.y + (low ? S.DIVE_TOP : S.R_HIGH));
    if (Math.hypot(p.s - r.s, p.x - r.x, p.y - yy) > S.BALL_RW + S.R_RAD) continue;
    // any touch knocks you off, in the direction the ball was moving
    const k = Math.min(S.KNOCK_MAX, sp * 0.9 + 1), d = [b.v[0] / sp, b.v[1] / sp, b.v[2] / sp];
    let kx = d[1] * k; if (Math.abs(kx) < S.KNOCK_MIN_X) kx = (Math.sign(kx) || Math.sign(r.x - p.x) || -stationSide(b.k)) * S.KNOCK_MIN_X;
    r.fall = S.FLY_TIME; r.falls++; r.hits++; r.kx = kx; r.vy = Math.max(2.5, d[2] * k + 3); r.vx = 0; r.vs = 0; r.air = false; r.dive = 0; r.flyVs = d[0] * k; r.wet = false;
    const g = B.players[b.by]; if (g) { g.kos++; g.score += S.PTS_KO; }
    ev.push({ type: 'whack', by: b.by, k: b.k, s: p.s, x: p.x, y: p.y, speed: sp });
    ev.push({ type: 'fall', by: b.by, s: r.s, x: r.x });
    return;
  }
}
function endRound(B, ev) {
  const S = B.cfg, r = B.runner, p = B.players[r.id];
  const pts = runnerPoints(S, r);
  p.score += pts; p.run = { pts, finished: r.done, time: r.done ? r.finishT : S.TIME, best: r.best, falls: r.falls, hits: r.hits };
  B.phase = 'end'; B.endAt = B.t + S.END;
  ev.push({ type: 'roundEnd', runner: r.id, pts, finished: r.done });
}
export function runnerPoints(S, r) { return r.done ? S.PTS_FINISH + Math.max(0, Math.floor((S.TIME - r.finishT) / 2)) : Math.floor((r.best / S.L) * 10); }
// how many free balls are left on each side ahead of the runner (for the HUD)
export const freeAhead = (B) => B.wballs.filter((b) => (b.state === 'free' || b.state === 'held') && station(B.cfg, b.k).s > B.runner.s).length;
