// Bridge Basket Blast: one runner crosses a narrow girder bridge; everyone else fires basketballs from cannons beside it.
// Pure simulation (no drawing), deterministic from a seed, so a server can run it later for online rooms.
// Coordinates: s = metres along the bridge from the start (finish at s = L), x = metres sideways (0 = centre line,
// + = the runner's right), y = metres up (the mat top is 0, the bridge deck is at DECK). The client maps s to world -z.
import { makeRng } from './core.js';

export const BRIDGE = {
  L: 60, W: 1.4, DECK: 6, TIME: 45, CHECK: 20,   // bridge length and width, deck height, time to cross, checkpoint spacing
  RUN_V: 3.4, WALK_V: 1.6, BACK_V: 1.2, ACCEL: 10, // the runner moves only on input: run, walk or step back; how fast speed changes
  STRAFE: 2.4,                                  // sideways speed at full steer (m/s)
  JUMP_V: 4.4, GRAV: 14,                        // jump take-off speed and gravity (runner and balls)
  R_RAD: 0.32, R_LOW: 0.25, R_HIGH: 1.05,       // the runner is a capsule: radius, bottom and top of its spine above the feet
  EDGE: 0.08,                                   // you fall once your middle is this far past the edge
  FALL_TIME: 1.5, GRACE: 1.0,                   // time on the mat before restarting at the checkpoint; balls pass through you for a moment after
  BALL_R: 0.3, RELOAD: 1.2, FLIGHT: [0.8, 1.2], BALL_GRAV: 20, // ball radius, reload, flight time (short to long shots), balls fall faster than people (snappier lobs)
  BOUNCE: 0.62, BOUNCE_KEEP: 0.85, SKID: 0.08, BOUNCES: 2, BALL_LIFE: 4,
  SHOVE: 3.0, SHOVE_DECAY: 4, STAGGER: 0.35,    // a hit: sideways speed added (dies away at SHOVE_DECAY per second), forward run stalls for STAGGER s
  KO_CREDIT: 3,                                 // a fall within this many seconds of a hit counts as that gunner's knock-off
  PLAT_FIRST: 8, PLAT_GAP: 7, PLAT_X: 8.5, MUZZLE_Y: 1.5, // cannon spots on the ground: first one, spacing along the bridge, distance out to the side, muzzle height
  MAT_Y: 0.5, MAT_HALF: 6,                      // crash mat: top height and half width (the cannons stand on the ground just outside it)
  MOVE_TIME: 1.5, RANGE: 16,                    // leapfrog hop time; furthest a cannon can aim (along the bridge, from its platform)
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
export const muzzle = (S, c) => ({ s: c.s, x: c.x - Math.sign(c.x) * 0.9, y: S.MUZZLE_Y });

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
    return { id: p.id, k, s: pl.s, x: pl.x, from: null, move: 0, reload: 0.4 + k * 0.15, aimS: Math.max(0, pl.s - 6), aimX: 0, think: 0, err: [0, 0] };
  });
}

// ---------- balls ----------
// Launch from the muzzle so the ball lands on (ts, tx) on the deck after a flight time that grows with distance.
export function launch(B, c, ts, tx) {
  const S = B.cfg, m = muzzle(S, c);
  ts = clamp(ts, c.s - S.RANGE, c.s + S.RANGE); tx = clamp(tx, -S.W / 2 - 1, S.W / 2 + 1);
  const d = Math.hypot(ts - m.s, tx - m.x), T = clamp(S.FLIGHT[0] + (d - 4) * 0.03, S.FLIGHT[0], S.FLIGHT[1]);
  const dy = S.DECK + S.BALL_R - m.y;
  const ball = { n: B.nextBall++, by: c.id, s: m.s, x: m.x, y: m.y, vs: (ts - m.s) / T, vx: (tx - m.x) / T, vy: (dy + 0.5 * S.BALL_GRAV * T * T) / T, ls: ts, lx: tx, lt: T, bounces: 0, age: 0, hit: false, dead: false };
  B.balls.push(ball); return ball;
}
// Where a ball will next touch the deck (for the warning ring), or null if it will miss the bridge.
export function landing(S, b) {
  if (b.bounces >= S.BOUNCES) return null;
  const y0 = b.y - (S.DECK + S.BALL_R), disc = b.vy * b.vy + 2 * S.BALL_GRAV * y0; if (disc < 0) return null;
  const t = (b.vy + Math.sqrt(disc)) / S.BALL_GRAV, s = b.s + b.vs * t, x = b.x + b.vx * t;
  if (Math.abs(x) > S.W / 2 + 0.05 || s < -1 || s > S.L + 2) return null;
  return { s, x, t };
}
function stepBall(B, b, dt, ev) {
  const S = B.cfg; b.age += dt;
  b.vy -= S.BALL_GRAV * dt; b.s += b.vs * dt; b.x += b.vx * dt; b.y += b.vy * dt;
  const onDeck = Math.abs(b.x) <= S.W / 2 + 0.05 && b.s >= -1 && b.s <= S.L + 2;
  if (onDeck && b.bounces < S.BOUNCES && b.vy < 0 && b.y <= S.DECK + S.BALL_R && b.y > S.DECK - 0.4) {
    b.y = S.DECK + S.BALL_R; b.vy = -b.vy * S.BOUNCE; b.vs *= S.BOUNCE_KEEP; b.vx *= S.SKID; b.bounces++; // most sideways speed is lost on the deck, so a ball bounces on down the bridge
    ev.push({ type: 'bounce', n: b.n, s: b.s, x: b.x, y: b.y, on: 'deck' });
  }
  const floor = (Math.abs(b.x) < S.MAT_HALF ? S.MAT_Y : 0) + S.BALL_R;
  if (b.y <= floor && b.vy < 0) { // the crash mat or the ground: one soft bounce, then it is gone
    b.y = floor; b.vy = -b.vy * 0.35; if (Math.abs(b.vy) < 1.5) b.dead = true; else ev.push({ type: 'bounce', n: b.n, s: b.s, x: b.x, y: b.y, on: 'mat' });
  }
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
  if (r.fall > 0) { // tumbling onto the mat, then back at the checkpoint
    r.vy -= S.GRAV * dt; r.y += r.vy * dt; r.x += r.kx * dt; r.s += r.vs * 0.3 * dt;
    if (r.y < S.MAT_Y) { r.y = S.MAT_Y; r.vy = Math.abs(r.vy) > 2 ? -r.vy * 0.45 : 0; r.kx *= 0.5; }
    r.fall -= dt;
    if (r.fall <= 0) {
      r.fall = 0; r.s = r.cp; r.x = 0; r.y = S.DECK; r.vs = 0; r.vy = 0; r.kx = 0; r.air = false; r.stagger = 0; r.grace = S.GRACE;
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
// Bot gunner: lead the runner (where will it be when the ball lands?), with aim error that shrinks with skill.
function botGunner(B, c) {
  const S = B.cfg, r = B.runner, p = B.players[c.id], sk = S.BOT_SKILL * p.skill;
  if (c.move > 0 || r.fall > 0 || r.done || B.phase !== 'play') return null;
  if (c.reload > 0) { c.think = 0; return { aim: [c.aimS, c.aimX] }; }
  if (c.think === 0) { c.think = 0.15 + B.rng() * (1.1 - 0.8 * sk); c.err = [(B.rng() - 0.5) * 2, (B.rng() - 0.5) * 2]; return { aim: [c.aimS, c.aimX] }; }
  c.think -= 1 / 120;
  const m = muzzle(S, c), guessT = clamp(S.FLIGHT[0] + (Math.hypot(r.s + 2 - m.s, r.x - m.x) - 4) * 0.03, S.FLIGHT[0], S.FLIGHT[1]);
  const lead = r.vs * (0.6 + 0.4 * sk);
  const ts = r.s + lead * guessT + c.err[0] * (0.4 + 2.6 * (1 - sk)), tx = r.x + r.steer * S.STRAFE * guessT * 0.5 * sk + c.err[1] * (0.15 + 0.7 * (1 - sk));
  if (Math.abs(ts - c.s) > S.RANGE) return { aim: [clamp(ts, c.s - S.RANGE, c.s + S.RANGE), tx] };
  if (c.think > 0) return { aim: [ts, tx] };
  c.think = 0; return { aim: [ts, tx], fire: true };
}
// Bot runner: try a handful of moves for the next second against where every ball will go; pick the safest that still makes progress.
const PLANS = [];
for (const steer of [-1, -0.5, 0, 0.5, 1]) for (const [fwd, run] of [[1, true], [1, false], [0, false]]) for (const jump of [false, true]) PLANS.push({ steer, fwd, run, jump });
function botRunner(B, r) {
  const S = B.cfg, sk = S.BOT_SKILL * B.players[r.id].skill;
  if (r.think > 0 && r.plan) { r.think -= 1 / 120; const p = r.plan; return { steer: p.steer, fwd: p.fwd, run: p.run, jump: p.jump }; }
  r.think = 0.12 + 0.18 * (1 - sk); // how often the bot re-thinks: about a human reaction time
  const balls = B.balls.filter((b) => !b.dead && !b.hit).map((b) => ({ ...b }));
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
      if (ahead < n) { c.from = { s: c.s, x: c.x }; c.k = ahead; c.move = S.MOVE_TIME; ev.push({ type: 'hop', id: c.id, k: ahead }); continue; }
    }
    if (c.reload > 0) c.reload -= dt;
    let inp = inputs.get(c.id);
    if (B.players[c.id].isBot) inp = botGunner(B, c);
    if (!inp) continue;
    if (inp.aim) { c.aimS = clamp(+inp.aim[0] || 0, c.s - S.RANGE, c.s + S.RANGE); c.aimX = clamp(+inp.aim[1] || 0, -S.W / 2 - 1, S.W / 2 + 1); }
    if (inp.fire && c.reload <= 0 && B.phase === 'play') { const b = launch(B, c, c.aimS, c.aimX); c.reload = S.RELOAD; ev.push({ type: 'fire', id: c.id, n: b.n }); }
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
      // the ball bounces back off the runner
      const ns = b.s - r.s, nx = b.x - r.x, nl = Math.hypot(ns, nx) || 1; b.vs = (ns / nl) * 3; b.vx = (nx / nl) * 3; b.vy = Math.abs(b.vy) * 0.4 + 2;
      ev.push({ type: 'hit', by: b.by, n: b.n, s: r.s, x: r.x, y: r.y });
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
