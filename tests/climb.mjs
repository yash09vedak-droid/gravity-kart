// Climb (course 3 of the Hexagon Gauntlet, v1.71.0): the block layout, hold Space to catch an edge, pull up, let go and land on the
// block below, the pool and checkpoints, the rope swing (pump with W/S, let go to fly, double tap to dive), stones and head hits, bots.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createClimb, stepClimb, climbConfig, BLOCKS, PAD, TOP, SPOTS, spot, hand, pitchTo, checkpointSpot } from '../shared/climb.js';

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

test('layout: from the 6 m start to a 22 m top platform, every step climbable, two gaps over the pool, the pad lower than the top', () => {
  const S = climbConfig(), maxRise = S.REACH + S.JUMP_V ** 2 / (2 * S.GRAV) + S.GRAB_UP; // hands at the top of a standing jump
  assert.equal(BLOCKS[0].top, 6); assert.ok(BLOCKS[TOP].top > 22 && BLOCKS[TOP].top < 23); assert.ok(BLOCKS[PAD].top < BLOCKS[TOP].top);
  let gaps = 0;
  for (let i = 1; i < TOP + 1; i++) {
    const a = BLOCKS[i - 1], b = BLOCKS[i], rise = b.top - a.top;
    assert.ok(rise > 0 && rise < maxRise - 0.2, `step ${i} rises ${rise.toFixed(2)} m (most a person can reach: ${maxRise.toFixed(2)})`);
    assert.ok(Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 1, `blocks ${i - 1} and ${i} overlap sideways by more than 1 m`);
    if (b.s0 - a.s1 > 0.5) gaps++;
  }
  assert.equal(gaps, 2);
  assert.ok(BLOCKS[PAD].s0 - BLOCKS[TOP].s1 > 7, 'an 8 m gap for the rope');
  assert.equal(SPOTS.length, 10); for (let k = 1; k < SPOTS.length; k++) assert.ok(spot(S, k).s > spot(S, k - 1).s && spot(S, k).side !== spot(S, k - 1).side);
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
  let B = solo(); put(B, BLOCKS[7].s0 - 0.6, 1.2, BLOCKS[6].top); // in front of the tallest step
  run(B, 0.4, (r) => ({ jump: true, fwd: r.mode === 'hang' ? 0 : 1 })); assert.equal(B.runner.mode, 'hang');
  let ev = run(B, 1.5, () => ({}));
  assert.ok(!ev.some((e) => e.type === 'fall')); assert.equal(B.runner.y, BLOCKS[6].top, 'landed on the block below');
  B = solo(); B.runner.cp = 1; put(B, BLOCKS[2].s1 - 0.3, 0, BLOCKS[2].top); // walk off into the first gap
  ev = run(B, 4, (r, i) => ({ fwd: i < 60 ? 1 : 0 }));
  assert.ok(ev.some((e) => e.type === 'splash') && ev.some((e) => e.type === 'respawn'));
  const cp = checkpointSpot(B.cfg, 1); assert.equal(B.runner.y, cp.y); assert.ok(Math.abs(B.runner.s - cp.s) < 0.01, 'back on rest ledge 1');
});

test('a gap: run, jump and hold Space to catch the far edge (a low edge is a quick climb over); without Space you fall in', () => {
  for (const [hold, sprint] of [[true, true], [true, false], [false, true]]) {
    const B = solo(); put(B, BLOCKS[2].s1 - 2, 0, BLOCKS[2].top); let jumped = false;
    const ev = run(B, 3, (r) => { const j = !jumped && r.s > BLOCKS[2].s1 - 0.2; if (j) jumped = true; return { fwd: 1, run: sprint, jump: j || (hold && r.air) }; });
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

test('stones: aim reaches the runner from the towers; head hit = dizzy, a second soon after knocks you off; a body hit while hanging drops you', () => {
  const S = climbConfig();
  for (let k = 0; k < 8; k++) { const h = hand(S, spot(S, k)), b = BLOCKS[Math.min(TOP, k + 2)]; assert.ok(pitchTo(S, Math.hypot(b.s0 - h.s, h.x), b.top + 1 - h.y) !== null, `tower ${k} reaches block ${b.i}`); }
  const B = createClimb({ players: [{ isBot: false }, { isBot: false }], seed: 3 }); while (B.phase !== 'play') stepClimb(B, H);
  const r = B.runner, by = B.throwers[0].id, reach = (q) => ({ jump: true, fwd: q.mode === 'hang' ? 0 : 1 }); put(B, 0.9, 0, 6); run(B, 0.3, reach); assert.equal(r.mode, 'hang');
  const stone = (y) => { B.stones.push({ n: 99, by, s: r.s - 0.2, x: r.x, y: r.y + y, vs: 3, vx: 0, vy: 0, age: 0, dead: false }); return stepClimb(B, H, new Map([[r.id, { jump: true }]])); };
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

test('v1.71.1: towers 11 m out, one stone in the air per thrower, a short dizzy', () => {
  const S = climbConfig(); assert.equal(S.TOWER_X, 11); assert.equal(S.DIZZY, 1); assert.equal(S.HIT_IMMUNE, 1.2);
  for (let k = 0; k < SPOTS.length; k++) assert.equal(Math.abs(spot(S, k).x), 11);
  const B = createClimb({ players: [{ isBot: false }, { isBot: false }], seed: 5 }); while (B.phase !== 'play') stepClimb(B, H); // both people: the runner stands still
  const c = B.throwers[0], id = c.id; c.reload = 0;
  const step = (pull) => stepClimb(B, H, new Map([[id, { yaw: c.yaw, pitch: 0.9, pull }]]));
  for (let i = 0; i < 60; i++) step(true); let ev = step(false); assert.ok(ev.some((e) => e.type === 'throw'), 'first throw');
  for (let i = 0; i < 120; i++) step(true); ev = step(false);
  assert.ok(B.stones.some((st) => st.by === id) ? !ev.some((e) => e.type === 'throw') : true, 'no second stone while the first is still flying');
  let thrown = 0; for (let i = 0; i < 120 * 8; i++) { const e2 = stepClimb(B, H, new Map([[id, { yaw: c.yaw, pitch: 0.9, pull: i % 80 < 60 }]])); thrown += e2.filter((e) => e.type === 'throw' && e.id === id).length;
    assert.ok(B.stones.filter((st) => st.by === id).length <= 1, 'never two of mine in the air'); }
  assert.ok(thrown >= 2, `kept throwing (${thrown})`);
});
