// Bridge Basket Blast: one runner crosses a narrow girder bridge over a pool; everyone else fires water balloons from slingshots
// on the pool walkway (hold to pull the band: the harder the pull, the farther it flies; let go to fire).
// Pure simulation (no drawing), deterministic from a seed, so a server can run it later for online rooms.
// Coordinates: s = metres along the bridge from the start (finish at s = L), x = metres sideways (0 = centre line,
// + = the runner's right), y = metres up (the pool water is 0, the bridge deck is at DECK). The client maps s to world -z.
// (Internally the shooters are still called "cannons"; the sim is the same for any launcher.)
import { makeRng } from './core.js';

export const BRIDGE = {
  L: 60, W: 1.4, DECK: 6, TIME: 45, CHECK: 20,   // bridge length and width, deck height, time to cross, checkpoint spacing
  RUN_V: 3.4, WALK_V: 1.6, BACK_V: 1.2, ACCEL: 10, // the runner moves only on input: run, walk or step back; how fast speed changes
  STRAFE: 2.4,                                  // sideways speed at full steer (m/s)
  JUMP_V: 4.4, GRAV: 14,                        // jump take-off speed and gravity (runner and balls)
  R_RAD: 0.32, R_LOW: 0.25, R_HIGH: 1.05,       // the runner is a capsule: radius, bottom and top of its spine above the feet
  EDGE: 0.08,                                   // you fall once your middle is this far past the edge
  FALL_TIME: 1.6, GRACE: 1.0,                   // time in the pool before restarting at the checkpoint; balloons pass through you for a moment after
  BALL_R: 0.24, BALL_GRAV: 20, BALL_LIFE: 4,    // water balloon: 80% of the old basketball (0.3); falls a bit faster than people; it bursts on anything it touches
  PULL_TIME: 1.0, PULL_MIN: 0.08, RELOAD: 0.9,  // slingshot: seconds to pull the band all the way, the least pull that fires, time to load the next balloon
  V_MIN: 12, V_MAX: 28, LAUNCH_ANG: 0.9,        // launch speed at no pull and full pull (m/s), fixed launch angle (rad, ~52 deg): the pull sets the distance
  SHOVE: 3.0, SHOVE_DECAY: 4, STAGGER: 0.35,    // a hit: sideways speed added (dies away at SHOVE_DECAY per second), forward run stalls for STAGGER s
  KO_CREDIT: 3,                                 // a fall within this many seconds of a hit counts as that gunner's knock-off
  PLAT_FIRST: 8, PLAT_GAP: 7, PLAT_X: 13, WALK_Y: 1.0, MUZZLE_Y: 2.5, // slingshot spots on the pool walkway: first one, spacing, distance out to the side, walkway height, pouch height
  POOL_HALF: 11,                                // the pool: water (y = 0) between x = -11 and 11; the walkway (WALK_Y) beyond
  MOVE_TIME: 1.5, RANGE: 25,                    // leapfrog move time; furthest a shooter can aim along the bridge from its spot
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
  B.runner = { id: rid, s: 0, x: 0, y: S.DECK, vs: 0, vy: 0, kx: 0, air: false, stagger: 0, fall: 0, grace: 0, falls: 0, hits: 0, best: 0, cp: 0, lastBy: -1, lastHitT: -99, jumpHeld: false, fwd: 0, run: false, done: false, finishT: 0, steer: 0, think: 0, plan: null };
  B.cannons = B.players.filter((p) => p.id !== rid).map((p, k) => {
    const pl = platform(S, k);
    return { id: p.id, k, s: pl.s, x: pl.x, from: null, move: 0, reload: 0.4 + k * 0.15, aimS: Math.max(0, pl.s - 6), aimX: 0, think: 0, err: [0, 0], pull: 0, pulling: false, want: 0 };
  });
}

// ---------- water balloons ----------
export const speedFor = (S, power) => S.V_MIN + clamp(power, 0, 1) * (S.V_MAX - S.V_MIN);
// Fire along the aim direction (flat), at the fixed launch angle, with a speed set by how far the band was pulled.
export function launchSling(B, c, power) {
  const S = B.cfg, m = muzzle(S, c), ds = c.aimS - m.s, dx = c.aimX - m.x, l = Math.hypot(ds, dx) || 1;
  const v = speedFor(S, power), vh = v * Math.cos(S.LAUNCH_ANG);
  const ball = { n: B.nextBall++, by: c.id, s: m.s, x: m.x, y: m.y, vs: (ds / l) * vh, vx: (dx / l) * vh, vy: v * Math.sin(S.LAUNCH_ANG), power, age: 0, hit: false, dead: false };
  B.balls.push(ball); return ball;
}
// The pull (0..1) that lands a balloon on the deck at distance d (flat metres from the pouch), or null if out of reach.
export function powerFor(S, d) {
  const dy = S.DECK + S.BALL_R - S.MUZZLE_Y, t = Math.tan(S.LAUNCH_ANG), c = Math.cos(S.LAUNCH_ANG), den = 2 * c * c * (d * t - dy);
  if (den <= 0) return null;
  const v = Math.sqrt(S.BALL_GRAV * d * d / den), p = (v - S.V_MIN) / (S.V_MAX - S.V_MIN);
  return p < 0 || p > 1 ? null : p;
}
export const flightTime = (S, d, power) => d / (speedFor(S, power) * Math.cos(S.LAUNCH_ANG));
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
  if (onDeck && b.vy < 0 && b.y <= S.DECK + S.BALL_R && b.y > S.DECK - 0.4) { b.dead = true; ev.push({ type: 'pop', n: b.n, by: b.by, s: b.s, x: b.x, y: S.DECK, on: 'deck' }); return; }
  const water = Math.abs(b.x) < S.POOL_HALF, floor = (water ? 0 : S.WALK_Y) + S.BALL_R * 0.5;
  if (b.y <= floor && b.vy < 0) { b.dead = true; ev.push({ type: 'pop', n: b.n, by: b.by, s: b.s, x: b.x, y: floor - S.BALL_R * 0.5, on: water ? 'water' : 'ground' }); return; }
  if (b.age > S.BALL_LIFE) b.dead = true;
}
// distance from the ball centre to the runner's spine
function ballGap(S, r, b) {
  const yy = clamp(b.y, r.y + S.R_LOW, r.y + S.R_HIGH);
  return Math.hypot(b.s - r.s, b.x - r.x, b.y - yy);
}

// ---------- runner ----------
function runnerCanBeHit(r) { return r.fall <= 0 && !r.done && r.grace <= 0; }
function moveRunner(B, r, inp, dt, ev) {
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
      r.fall = 0; r.s = r.cp; r.x = 0; r.y = S.DECK; r.vs = 0; r.vy = 0; r.kx = 0; r.air = false; r.stagger = 0; r.grace = S.GRACE; r.wet = false;
      ev.push({ type: 'respawn', s: r.s });
    }
    return;
  }
  if (r.grace > 0) r.grace -= dt;
  const steer = clamp(+inp.steer || 0, -1, 1), fwd = clamp(+inp.fwd || 0, -1, 1);
  r.steer = steer; r.fwd = fwd; r.run = !!inp.run;
  const want = r.stagger > 0 ? 0 : wantSpeed(S, fwd, inp.run);
  if (r.stagger > 0) r.stagger -= dt;
  r.vs += clamp(want - r.vs, -S.ACCEL * dt * 1.5, S.ACCEL * dt);
  if (inp.jump && !r.jumpHeld && !r.air) { r.vy = S.JUMP_V; r.air = true; ev.push({ type: 'jump' }); } // one jump per press: holding the key does not bounce
  r.jumpHeld = !!inp.jump;
  if (r.air) { r.vy -= S.GRAV * dt; r.y += r.vy * dt; if (r.y <= S.DECK) { r.y = S.DECK; r.vy = 0; r.air = false; ev.push({ type: 'land' }); } }
  r.x += (steer * S.STRAFE * (r.air ? 0.6 : 1) + r.kx) * dt;
  r.kx *= Math.exp(-S.SHOVE_DECAY * dt);
  r.s = Math.max(-1, r.s + r.vs * dt);
  r.best = Math.max(r.best, Math.min(r.s, S.L));
  const cp = Math.min(Math.floor(r.s / S.CHECK) * S.CHECK, S.L - S.CHECK / 2);
  if (cp > r.cp) { r.cp = cp; ev.push({ type: 'checkpoint', s: cp }); }
  if (r.s >= S.L) { r.s = S.L; r.done = true; r.finishT = B.t; ev.push({ type: 'finish', t: B.t }); return; }
  if (Math.abs(r.x) > S.W / 2 + S.EDGE && !(r.air && r.y > S.DECK + 0.3 && Math.abs(r.x) < S.W / 2 + 0.4)) { // off the edge (a jump only saves you if you land back on)
    r.fall = S.FALL_TIME; r.falls++; r.vy = r.air ? r.vy : 0; r.air = false; r.kx = Math.sign(r.x) * Math.max(1.5, Math.abs(r.kx));
    let by = -1;
    if (B.t - r.lastHitT <= S.KO_CREDIT && r.lastBy >= 0) { by = r.lastBy; const g = B.players[by]; g.kos++; g.score += S.PTS_KO; }
    ev.push({ type: 'fall', by, s: r.s, x: r.x });
  }
}

// ---------- bots ----------
// Bot shooter: pick where the runner will be when the balloon arrives, work out the pull for that distance,
// pull the band to that point (with an error that shrinks with skill), then let go.
function botGunner(B, c) {
  const S = B.cfg, r = B.runner, p = B.players[c.id], sk = S.BOT_SKILL * p.skill;
  if (c.move > 0 || r.fall > 0 || r.done || B.phase !== 'play') return { aim: [c.aimS, c.aimX] };
  if (c.reload > 0 && !c.pulling) { c.think = 0; return { aim: [c.aimS, c.aimX] }; }
  if (!c.pulling) {
    if (c.think === 0) { c.think = 0.2 + B.rng() * (1.2 - 0.8 * sk); c.err = [(B.rng() - 0.5) * 2, (B.rng() - 0.5) * 2]; }
    c.think -= 1 / 120; if (c.think > 0) return { aim: [c.aimS, c.aimX] };
  }
  const m = muzzle(S, c); let ts = r.s + 1, tx = r.x, pw = 0.5;
  for (let i = 0; i < 3; i++) { // lead: where will the runner be after the flight?
    const d = Math.hypot(ts - m.s, tx - m.x); pw = powerFor(S, d) ?? 1;
    const T = flightTime(S, d, pw), restPull = c.pulling ? Math.max(0, pw - c.pull) * S.PULL_TIME : pw * S.PULL_TIME;
    ts = r.s + r.vs * (T + restPull) * (0.55 + 0.45 * sk); tx = r.x + r.steer * S.STRAFE * T * 0.4 * sk;
  }
  if (Math.abs(ts - c.s) > S.RANGE) { c.think = 0.3; return { aim: [clamp(ts, c.s - S.RANGE, c.s + S.RANGE), 0] }; } // out of reach: wait
  const want = clamp(pw + c.err[0] * (0.025 + 0.11 * (1 - sk)), S.PULL_MIN, 1), aimX = tx + c.err[1] * (0.1 + 0.6 * (1 - sk));
  const pull = !c.pulling || c.pull < want;
  if (!pull) c.think = 0;
  return { aim: [ts, aimX], pull };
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
    let s = r.s, x = r.x, y = r.y, vy = p.jump ? S.JUMP_V : r.vy, vs = r.vs, kx = r.kx, air = r.air || p.jump, cost = 0;
    const bs = balls.map((b) => ({ ...b }));
    for (let i = 0; i < steps; i++) {
      const hold = i < 12; // the plan holds for 0.4 s, then we go straight on
      const want = r.stagger > i * dt ? 0 : hold ? wantSpeed(S, p.fwd, p.run) : S.RUN_V;
      vs += clamp(want - vs, -S.ACCEL * dt * 1.5, S.ACCEL * dt); s += vs * dt;
      const st = hold ? p.steer : clamp(-x * 2, -1, 1);
      x += (st * S.STRAFE * (air ? 0.6 : 1) + kx) * dt; kx *= Math.exp(-S.SHOVE_DECAY * dt);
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
// inputs: Map id -> runner { fwd -1..1 (back..forward), run (else walk), steer -1..1, jump } or gunner { aim: [s, x], fire }. Returns events.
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
  // cannons: hop forward once the runner has gone past (leapfrog), reload, aim, fire
  const n = platformCount(S);
  for (const c of B.cannons) {
    if (c.move > 0) {
      c.move -= dt; const k = 1 - Math.max(0, c.move) / S.MOVE_TIME, e = k * k * (3 - 2 * k);
      const to = platform(S, c.k); c.s = c.from.s + (to.s - c.from.s) * e; c.x = c.from.x + (to.x - c.from.x) * e;
      if (c.move <= 0) { c.move = 0; c.s = to.s; c.x = to.x; c.from = null; }
      continue;
    }
    if (B.phase === 'play' && r.fall <= 0 && r.s > c.s + 1.5) {
      const ahead = Math.max(...B.cannons.map((o) => o.k)) + 1;
      if (ahead < n) { c.from = { s: c.s, x: c.x }; c.k = ahead; c.move = S.MOVE_TIME; c.pulling = false; c.pull = 0; ev.push({ type: 'hop', id: c.id, k: ahead }); continue; }
    }
    if (c.reload > 0) c.reload -= dt;
    let inp = inputs.get(c.id);
    if (B.players[c.id].isBot) inp = botGunner(B, c);
    if (!inp) inp = {};
    if (inp.aim) { c.aimS = clamp(+inp.aim[0] || 0, c.s - S.RANGE, c.s + S.RANGE); c.aimX = clamp(+inp.aim[1] || 0, -S.W / 2 - 3, S.W / 2 + 3); }
    // the slingshot: hold to pull the band back, let go to fire
    if (inp.pull && B.phase === 'play' && (c.pulling || c.reload <= 0)) {
      if (!c.pulling) { c.pulling = true; c.pull = 0; ev.push({ type: 'pull', id: c.id }); }
      c.pull = Math.min(1, c.pull + dt / S.PULL_TIME);
    } else if (c.pulling) {
      c.pulling = false;
      if (c.pull >= S.PULL_MIN && B.phase === 'play') { const b = launchSling(B, c, c.pull); c.reload = S.RELOAD; ev.push({ type: 'fire', id: c.id, n: b.n, power: c.pull }); }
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
      ev.push({ type: 'hit', by: b.by, n: b.n, s: b.s, x: b.x, y: b.y });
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
