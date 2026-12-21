// Climb (course 3 of the Hexagon Gauntlet; v1.72.0 Lighthouse Siege): the spiral route round the lighthouse, hold Space to catch an edge,
// pull up, let go and land on the block below, the pool and checkpoints, the rope swing, stones from the balconies (the wall is cover,
// carry one stone, shared piles, the stairs), head hits, bots.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createClimb, stepClimb, climbConfig, BLOCKS, PAD, TOP, pitchTo, checkpointSpot, wrap, toCourse, frameAt, balconies, handAt, clearView, U_TOP } from '../shared/climb.js';

const H = 1 / 120;
// one human runner, no throwers, at the start of play
function solo(seed = 1) { const B = createClimb({ players: [{ isBot: false }], seed }); while (B.phase !== 'play') stepClimb(B, H); return B; }
// run the runner with an input function for some seconds; returns the events
function run(B, secs, inp) { const ev = []; for (let i = 0; i < secs * 120 && B.phase === 'play'; i++) ev.push(...stepClimb(B, H, new Map([[B.runner.id, inp(B.runner, i)]]))); return ev; }
const put = (B, s, x, y) => Object.assign(B.runner, { s, x, y, vs: 0, vx: 0, vy: 0, air: false, mode: 'ground' });

test('no drawing code in the simulation', () => {
  const src = readFileSync(new URL('../shared/climb.js', import.meta.url), 'utf8');
  assert.ok(!/three|document|window|canvas/i.test(src.replace(/\/\/.*$/gm, '')));
});

test('layout: from the 6 m start to a 22 m top platform, every step climbable, gaps and stepping pillars, no long flat walk, the pad lower than the top', () => {
  const S = climbConfig(), maxRise = S.REACH + S.JUMP_V ** 2 / (2 * S.GRAV) + S.GRAB_UP; // hands at the top of a standing jump
  assert.equal(BLOCKS[0].top, 6); assert.ok(BLOCKS[TOP].top > 22 && BLOCKS[TOP].top < 23); assert.ok(BLOCKS[PAD].top < BLOCKS[TOP].top);
  let gaps = 0;
  for (let i = 1; i < TOP + 1; i++) {
    const a = BLOCKS[i - 1], b = BLOCKS[i], rise = b.top - a.top;
    assert.ok(rise >= 0 && rise < maxRise - 0.2, `step ${i} rises ${rise.toFixed(2)} m (most a person can reach: ${maxRise.toFixed(2)})`);
    assert.ok(Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) >= 0.7, `blocks ${i - 1} and ${i} overlap sideways`);
    if (b.s0 - a.s1 > 0.5) gaps++;
    if (b.kind !== 'top') assert.ok(b.s1 - b.s0 <= 4 + 1e-9, `block ${i}: no flat stretch longer than 4 m`);
  }
  assert.equal(gaps, 6, 'two gaps and four hops between stepping pillars');
  assert.ok(BLOCKS.some((b) => b.kind === 'beam'), 'narrow beams');
  assert.ok(BLOCKS[PAD].s0 - BLOCKS[TOP].s1 > 7, 'an 8 m gap for the rope');
});

test('v1.72: the route spirals round the lighthouse (course <-> world both ways), 8-10 m from the balconies; the wall blocks the view', () => {
  const S = climbConfig(), turn = S.S_EXIT / (2 * Math.PI * S.R_PATH);
  assert.ok(turn > 0.55 && turn < 0.8, `about two thirds of a turn (${turn.toFixed(2)})`);
  for (const [s, x] of [[0, 0], [12, 1], [30, -1.2], [50, 1.5], [55, 0.5], [62, -2]]) {
    const w = wrap(S, s, x, 5), back = toCourse(S, w[0], w[2]).find(([a, b]) => Math.abs(a - s) < 1e-6 && Math.abs(b - x) < 1e-6);
    assert.ok(back, `(${s}, ${x}) comes back from the world`);
  }
  const inner = S.R_PATH + Math.min(...BLOCKS.filter((b) => b.kind !== 'pad').map((b) => b.x0));
  assert.ok(inner - S.HAND_R >= 6, `at least 6 m across (flat) from a balcony to the route (${(inner - S.HAND_R).toFixed(1)} m)`);
  const B = balconies(S); assert.equal(B.length, 6); assert.ok(B[5].top);
  for (const b of B.slice(0, 5)) { // each balcony sees part of the route at its height (8-10 m away) and not the far side
    const near = BLOCKS.filter((q) => q.kind !== 'pad' && Math.abs(q.top - b.h) < 3), h = handAt(S, b);
    const seen = near.filter((q) => clearView(S, h, wrap(S, (q.s0 + q.s1) / 2, 0, q.top + 1)));
    assert.ok(seen.length > 0, `balcony ${b.k} sees something at its height`);
    const d = Math.min(...seen.map((q) => { const w = wrap(S, (q.s0 + q.s1) / 2, 0, q.top + 1); return Math.hypot(w[0] - h[0], w[1] - h[1], w[2] - h[2]); }));
    assert.ok(d >= 7.5 && d <= 11, `balcony ${b.k}: nearest view of the route ${d.toFixed(1)} m`);
    const far = [-b.phi, b.phi + Math.PI].map((a) => [12.5 * Math.sin(a), b.h, 12.5 * Math.cos(a)]);
    assert.ok(!clearView(S, h, far[1]), `balcony ${b.k} cannot see straight through the lighthouse`);
  }
});

test('hold Space at a wall: you catch the edge and hang; W pulls you up; letting go of Space drops you', () => {
  const reach = (r) => ({ jump: true, fwd: r.mode === 'hang' ? 0 : 1 }); // walk in, jump and keep holding Space
  let B = solo(); put(B, 0.9, 0, 6);
  let ev = run(B, 0.4, reach);
  assert.ok(ev.some((e) => e.type === 'grab' && !e.mantle), 'caught the edge'); assert.equal(B.runner.mode, 'hang');
  run(B, 1, () => ({ jump: true })); assert.equal(B.runner.mode, 'hang', 'holding Space keeps you hanging (no stamina)');
  const x0 = B.runner.x; run(B, 0.5, () => ({ jump: true, steer: 1 })); assert.ok(B.runner.x > x0 + 0.4 && B.runner.x <= BLOCKS[1].x1 - 0.2 + 1e-9, 'A/D move along the edge');
  ev = run(B, 1, () => ({ jump: true, fwd: 1 }));
  assert.ok(ev.some((e) => e.type === 'up')); assert.equal(B.runner.y, BLOCKS[1].top); assert.equal(B.runner.mode, 'ground');
  B = solo(); put(B, 0.9, 0, 6); run(B, 0.4, reach);
  ev = run(B, 0.5, () => ({ jump: false })); assert.ok(ev.some((e) => e.type === 'drop')); assert.equal(B.runner.mode, 'ground'); assert.equal(B.runner.y, 6, 'back on the start pad');
});

test('the same jump without holding Space does not catch anything', () => {
  const B = solo(); put(B, 0.9, 0, 6); let tap = 0;
  const ev = run(B, 1, () => ({ jump: tap++ < 1, fwd: 1 })); // one quick tap
  assert.ok(!ev.some((e) => e.type === 'grab')); assert.ok(B.runner.y < 6.1, 'still on the start pad');
});

test('letting go up high drops you onto the block below, not into the pool; a fall into the pool restarts at the last rest ledge', () => {
  const t = BLOCKS.findIndex((b, i) => i > 0 && b.s0 === BLOCKS[i - 1].s1 && b.top - BLOCKS[i - 1].top >= 1.79); // the tallest step
  let B = solo(); put(B, BLOCKS[t].s0 - 0.6, 0, BLOCKS[t - 1].top);
  run(B, 0.4, (r) => ({ jump: true, fwd: r.mode === 'hang' ? 0 : 1 })); assert.equal(B.runner.mode, 'hang');
  let ev = run(B, 1.5, () => ({}));
  assert.ok(!ev.some((e) => e.type === 'fall')); assert.equal(B.runner.y, BLOCKS[t - 1].top, 'landed on the block below');
  B = solo(); B.runner.cp = 1; put(B, BLOCKS[2].s1 - 0.3, 0, BLOCKS[2].top); // walk off into the first gap
  ev = run(B, 4, (r, i) => ({ fwd: i < 60 ? 1 : 0 }));
  assert.ok(ev.some((e) => e.type === 'splash') && ev.some((e) => e.type === 'respawn'));
  const cp = checkpointSpot(B.cfg, 1); assert.equal(B.runner.y, cp.y); assert.ok(Math.abs(B.runner.s - cp.s) < 0.01, 'back on rest ledge 1');
});

test('a gap: run, jump and hold Space to catch the far edge (a low edge is a quick climb over); without Space you fall in', () => {
  for (const [hold, sprint] of [[true, true], [true, false], [false, true]]) {
    const B = solo(); put(B, BLOCKS[2].s1 - 2, 0, BLOCKS[2].top); let jumped = false;
    const ev = run(B, 3, (r) => { const j = !jumped && r.s > BLOCKS[2].s1 - 0.2; if (j) jumped = true; return { fwd: 1, run: sprint, jump: j || (hold && (r.air || r.mode === 'hang')) }; });
    if (hold) { assert.ok(ev.some((e) => e.type === 'grab'), `caught it (sprint ${sprint})`); assert.ok(B.runner.y >= BLOCKS[3].top - 1e-9 || B.runner.mode === 'hang'); }
    else assert.ok(ev.some((e) => e.type === 'splash'), 'fell in without holding on');
  }
});

// from the top platform: run at the rope and jump, holding Space
function toRope(B, sprint = true, dive = false) {
  put(B, BLOCKS[TOP].s1 - 4, 0, BLOCKS[TOP].top); let jumpAt = -1;
  return run(B, 4, (r, i) => {
    if (r.mode === 'rope') return { jump: true }; // on the rope: just hold on
    if (jumpAt < 0 && r.s > BLOCKS[TOP].s1 - 0.2) jumpAt = i;
    const t = jumpAt < 0 ? -1 : i - jumpAt, tap = dive && (t === 14 || t >= 18); // jump, let go, tap again (dive), then press and hold
    return { fwd: 1, run: sprint, jump: jumpAt >= 0 && (t < 6 || tap || (!dive && t >= 0)) };
  });
}
test('rope: sprint and jump holding Space catches the rope; walking and jumping does not, unless you dive', () => {
  let B = solo(); let ev = toRope(B, true); assert.ok(ev.some((e) => e.type === 'rope'), 'sprint + jump'); assert.equal(B.runner.mode, 'rope');
  B = solo(); ev = toRope(B, false); assert.ok(!ev.some((e) => e.type === 'rope'), 'walk + jump falls short');
  B = solo(); ev = toRope(B, false, true); assert.ok(ev.some((e) => e.type === 'dive') && ev.some((e) => e.type === 'rope'), 'walk + jump + dive');
});

test('rope: W/S in time with the swing builds it up; letting go at the right moment lands you on the pad (the finish)', () => {
  const B = solo(); toRope(B, true); const r = B.runner;
  let peak = 0, swings = 0;
  run(B, 6, (rr) => { peak = Math.max(peak, rr.th); return { jump: true, fwd: rr.om >= 0 ? 1 : -1 }; });
  assert.ok(peak > 0.8, `pumping reaches ${peak.toFixed(2)} rad`);
  const pad = BLOCKS[PAD], S = B.cfg, lands = () => { // where would the feet come down if I let go now?
    const v = r.l * r.om, vs = v * Math.cos(r.th), vy = v * Math.sin(r.th);
    for (let t = 0; t < 3; t += 0.01) { const s = r.s + vs * t, y = r.y + vy * t - 0.5 * S.GRAV * t * t; if (y < pad.top) return s > pad.s0 + 0.5 && s < pad.s1 - 1.5; }
    return false; };
  let ev = []; // keep swinging (gently) until a let-go would land on the pad, then let go
  for (let i = 0; i < 2400 && r.mode === 'rope'; i++) { const go = r.om > 0 && lands(); ev.push(...stepClimb(B, H, new Map([[r.id, { jump: !go, fwd: 0 }]]))); swings++; }
  ev.push(...run(B, 3, () => ({ fwd: 0 })));
  assert.ok(ev.some((e) => e.type === 'finish'), `landed on the pad (s ${r.s.toFixed(1)})`); assert.ok(r.done);
  // just hanging on (no pumping) and letting go: short, into the pool
  const B2 = solo(); toRope(B2, true); const ev2 = [...run(B2, 1.2, () => ({ jump: true })), ...run(B2, 3, () => ({}))];
  assert.ok(ev2.some((e) => e.type === 'splash'), 'no pumping: short');
});

test('stones: every balcony reaches the route it sees; head hit = dizzy, a second soon after knocks you off; a body hit while hanging drops you', () => {
  const S = climbConfig();
  for (const b of balconies(S)) { const h = handAt(S, b), seen = BLOCKS.filter((q) => clearView(S, h, wrap(S, (q.s0 + q.s1) / 2, 0, q.top + 1)) && Math.abs(q.top - b.h) < 3);
    for (const q of seen) { const w = wrap(S, (q.s0 + q.s1) / 2, 0, q.top + 1); assert.ok(pitchTo(S, Math.hypot(w[0] - h[0], w[2] - h[2]), w[1] - h[1]) !== null, `balcony ${b.k} reaches block ${q.i}`); } }
  const B = createClimb({ players: [{ isBot: false }, { isBot: false }], seed: 3 }); while (B.phase !== 'play') stepClimb(B, H);
  const r = B.runner, by = B.throwers[0].id, reach = (q) => ({ jump: true, fwd: q.mode === 'hang' ? 0 : 1 }); put(B, 0.9, 0, 6); run(B, 0.3, reach); assert.equal(r.mode, 'hang');
  const stone = (y) => { const f = frameAt(B.cfg, r.s).f; B.stones.push({ n: 99, by, p: wrap(B.cfg, r.s - 0.2, r.x, r.y + y), v: [f[0] * 3, 0, f[1] * 3], age: 0, dead: false }); return stepClimb(B, H, new Map([[r.id, { jump: true }]])); };
  let ev = stone(1.2); assert.ok(ev.some((e) => e.type === 'hit' && e.head)); assert.ok(r.dizzy > 0); assert.equal(r.mode, 'hang', 'one head hit: dizzy, still hanging');
  const pull = run(B, 0.3, () => ({ jump: true, fwd: 1 })); assert.ok(!pull.some((e) => e.type === 'pullup'), 'too dizzy to pull up');
  ev = stone(1.2); assert.ok(!ev.some((e) => e.type === 'hit'), 'v1.71.1: no second hit straight after the first (1.2 s)');
  B.stones = []; r.immune = 0; r.dizzy = 0.2; // past the no-hit time, inside the 4 s head-hit gap
  ev = stone(1.2); assert.ok(ev.some((e) => e.type === 'hit' && e.knock) && ev.some((e) => e.type === 'drop'), 'second head hit: off you go');
  assert.equal(B.players[by].hits, 2);
  run(B, 1, () => ({})); r.grace = 0; r.dizzy = 0; r.immune = 0; put(B, 0.9, 0, 6); run(B, 0.3, reach); assert.equal(r.mode, 'hang');
  ev = stone(0.5); assert.ok(ev.some((e) => e.type === 'hit' && !e.head) && ev.some((e) => e.type === 'drop'), 'body hit while hanging: you lose your grip');
});

test('bots: the runner bot climbs, swings and finishes on every difficulty with bot throwers; same seed = same match', () => {
  for (const difficulty of ['easy', 'normal', 'hard']) {
    let done = 0, time = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const B = createClimb({ players: Array.from({ length: 5 }, () => ({ isBot: true })), seed, options: { difficulty } });
      for (let i = 0; i < 120 * 95 && B.round === 1 && B.phase !== 'end'; i++) stepClimb(B, H);
      if (B.runner.done) { done++; time += B.runner.finishT; }
    }
    assert.ok(done >= 3, `${difficulty}: ${done}/4 finished`); assert.ok(time / done < 70, `${difficulty}: mean ${(time / done).toFixed(1)} s`);
  }
  const sig = () => { const B = createClimb({ players: [{ isBot: true }, { isBot: true }, { isBot: true }], seed: 7 }); for (let i = 0; i < 120 * 30; i++) stepClimb(B, H); return JSON.stringify([B.runner.s, B.runner.y, B.stones.length, B.players.map((p) => p.score)]); };
  assert.equal(sig(), sig());
});

test('a full match: everyone runs once, points add up, a champion', () => {
  const B = createClimb({ players: [{ isBot: true }, { isBot: true }, { isBot: true }], seed: 2 });
  for (let i = 0; i < 120 * 400 && B.phase !== 'done'; i++) stepClimb(B, H);
  assert.equal(B.phase, 'done'); assert.ok(B.players.every((p) => p.run)); assert.ok(B.champion >= 0);
});

test('v1.72 throwers: the stairs, a balcony when you stop at its door, pick up one stone at a time from a shared pile, one stone in the air', () => {
  const B = createClimb({ players: [{ isBot: false }, { isBot: false }, { isBot: false }], seed: 5 }); while (B.phase !== 'play') stepClimb(B, H); // all people: nobody moves unless told
  const S = B.cfg, [a, b] = B.throwers, step = (ia, ib = {}) => stepClimb(B, H, new Map([[a.id, ia], [b.id, ib]]));
  assert.ok(a.out && a.carry && a.at === 0 && b.at === 1, 'everyone starts on a low balcony with a stone in hand');
  let ev = []; for (let i = 0; i < 60; i++) ev.push(...step({ yaw: a.yaw, pitch: 0.3, pull: true })); ev.push(...step({ yaw: a.yaw, pitch: 0.3, pull: false }));
  assert.ok(ev.some((e) => e.type === 'throw' && e.id === a.id) && !a.carry, 'thrown: hands empty');
  const pile = B.balc[0].pile; ev = []; for (let i = 0; i < 120 * (S.PICK_T + 0.05); i++) ev.push(...step({ pull: false }));
  assert.ok(a.carry && B.balc[0].pile === pile - 1 && ev.some((e) => e.type === 'pick'), `picked one up (pile ${pile} -> ${B.balc[0].pile})`);
  // up the stairs: off the balcony, then out on the next one when you stop at its door
  ev = []; const u0 = a.u; for (let i = 0; i < 120; i++) ev.push(...step({ move: 1 }));
  assert.ok(!a.out && ev.some((e) => e.type === 'inside'), 'inside on the stairs'); assert.ok(Math.abs(a.u - u0 - S.STAIR_V) < 0.05, 'stairs at STAIR_V');
  for (let i = 0; i < 600 && Math.abs(a.u - B.balc[1].u) > 0.3; i++) step({ move: 1 });
  ev = step({ move: 0 }); assert.ok(a.out && a.at === 1 && ev.some((e) => e.type === 'balcony'), 'out on balcony 1');
  ev = []; for (let i = 0; i < 12; i++) ev.push(...step({ move: 1 })); for (let i = 0; i < 600 && !a.out; i++) ev.push(...step({ move: 0 })); // one tap of W
  assert.ok(a.out && a.at === 2 && ev.some((e) => e.type === 'balcony' && e.k === 2), 'a tap of W walks on up to the next balcony');
  for (let i = 0; i < 2000 && a.u < U_TOP(S) - 1e-9; i++) step({ move: 1 }); assert.ok(a.u <= U_TOP(S) + 1e-9, 'the stairs end at the top gallery');
  // a shared pile: two throwers on the same balcony empty it together
  for (let i = 0; i < 2000 && Math.abs(a.u - B.balc[1].u) > 0.3; i++) step({ move: -1 }); step({});
  B.balc[1].pile = 2; a.carry = false; b.carry = false; ev = []; for (let i = 0; i < 120 * 2; i++) ev.push(...step({}, {}));
  assert.equal(B.balc[1].pile, 0); assert.ok(a.carry && b.carry, 'both picked one'); assert.ok(ev.some((e) => e.type === 'pick' && e.id === a.id) && ev.some((e) => e.type === 'pick' && e.id === b.id));
  // one stone in the air: no wind-up until mine has landed
  B.stones = []; a.reload = 0; for (let i = 0; i < 60; i++) step({ yaw: a.yaw, pitch: 1.2, pull: true }); step({ yaw: a.yaw, pitch: 1.2, pull: false }); a.carry = true; a.reload = 0;
  ev = []; for (let i = 0; i < 30; i++) ev.push(...step({ yaw: a.yaw, pitch: 1.2, pull: true }));
  assert.ok(B.stones.some((st) => st.by === a.id) && !ev.some((e) => e.type === 'wind' && e.id === a.id), 'waits for the first stone to land');
  // the runner falls in: every pile is full again
  B.balc.forEach((q) => (q.pile = 0)); Object.assign(B.runner, { s: BLOCKS[2].s1 + 0.6, y: 3, air: true, vy: -5, mode: 'ground' }); for (let i = 0; i < 120; i++) step({});
  assert.ok(B.balc.every((q) => q.pile === (q.top ? S.PILE_TOP : S.PILE)), 'piles refilled');
});

test('v1.72: a stone thrown into the lighthouse wall stops there (the wall is cover)', () => {
  const B = createClimb({ players: [{ isBot: false }, { isBot: false }], seed: 2 }); while (B.phase !== 'play') stepClimb(B, H);
  const S = B.cfg; B.stones.push({ n: 7, by: B.throwers[0].id, p: [0, 10, 8], v: [0, 0, -15], age: 0, dead: false });
  const ev = []; for (let i = 0; i < 120 && B.stones.length; i++) ev.push(...stepClimb(B, H, new Map()));
  const t = ev.find((e) => e.n === 7); assert.ok(t && t.type === 'thunk' && Math.abs(Math.hypot(t.X, t.Z) - S.LH_R) < 0.4, 'stopped at the wall');
});
