// Wrecking Run (course 2 of the Hexagon Gauntlet): swing physics, one-use balls, knock-off direction, curved swings, bots, determinism.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createWrecking, stepWrecking, station, swing, crossing, ballPos, ballSpeed, wreckConfig, stationSide, route, floorAt, walkways, onDeck, onPath, knockBalls, platformOf } from '../shared/wrecking.js';
import { midAt, halfAt } from '../shared/bridge.js';

const H = 1 / 120;
const toPlay = (B, inputs) => { while (B.phase !== 'play') stepWrecking(B, H, inputs?.() ?? new Map()); };

test('no drawing code in the simulation', () => {
  const src = readFileSync(new URL('../shared/wrecking.js', import.meta.url), 'utf8');
  assert.ok(!/three|document|window|canvas/i.test(src.replace(/\/\/.*$/gm, '')));
});

test('a straight let-go crosses the middle of the path in about 1.3 s, right under the anchor', () => {
  const S = wreckConfig(), c = crossing(S, 0);
  assert.ok(c.t > 1.1 && c.t < 1.45, `cross time ${c.t}`);
  assert.ok(Math.abs(c.ds) < 0.01);
});

test('a push curves the swing along the path, both ways, and stays on the rope', () => {
  const S = wreckConfig(), f = crossing(S, 1), b = crossing(S, -1);
  assert.ok(f.ds > 1.2 && b.ds < -1.5, `forward ${f.ds}, back ${b.ds}`);
  const ball = { k: 1, p: [0, station(S, 1).hx, station(S, 1).hy - station(S, 1).ay], v: [S.PUSH_MAX, 0, 0] };
  for (let i = 0; i < 600; i++) { swing(S, ball, H); assert.ok(Math.abs(Math.hypot(...ball.p) - S.ROPE) < 1e-9); }
});

test('the swing dies down but stays dangerous until the used ball is winched up', () => {
  const S = wreckConfig(), b = { k: 0, p: [0, station(S, 0).hx, station(S, 0).hy - station(S, 0).ay], v: [0, 0, 0] };
  let peak1 = 0, peak8 = 0;
  for (let t = 0; t < 9; t += H) { swing(S, b, H); const v = ballSpeed(b); if (t < 1.5) peak1 = Math.max(peak1, v); if (t > 7.5) peak8 = Math.max(peak8, v); }
  assert.ok(peak8 > S.V_MIN && peak8 < peak1 * 0.7, `peak ${peak1} then ${peak8}`);
  assert.ok(S.LIVE >= 8 && S.LIVE <= 10);
});

test('every attacker starts holding a ball on their own side; stations alternate sides', () => {
  const B = createWrecking({ players: [{}, { isBot: true }, { isBot: true }, { isBot: true }, { isBot: true }], seed: 4 });
  for (const a of B.attackers) { assert.equal(a.state, 'hold'); assert.equal(stationSide(a.k), a.side); assert.equal(B.wballs[a.k].state, 'held'); }
  assert.deepEqual([0, 1, 2, 3].map(stationSide), [-1, 1, -1, 1]);
});

// a match where seat 0 is a human attacker and the runner is a bot, or seat 0 runs
function soloAttacker(seed = 2) {
  for (let s = seed; s < seed + 40; s++) { const B = createWrecking({ players: [{ isBot: false }, { isBot: true }], seed: s }); if (B.runner.id === 1) return B; }
  throw new Error('no seed');
}

test('one use per ball: let go, then a used ball cannot be grabbed again; run along the ramps to the next free one on your side', () => {
  const B = soloAttacker(), a = B.attackers[0], S = B.cfg;
  toPlay(B);
  const k0 = a.k; stepWrecking(B, H, new Map([[0, { act: true }]])); stepWrecking(B, H, new Map([[0, { act: false }]]));
  assert.equal(B.wballs[k0].state, 'swing'); assert.equal(a.state, 'walk');
  // try to grab the used one again: you just jump
  const ev = [...stepWrecking(B, H, new Map([[0, { act: true }]]))]; stepWrecking(B, H, new Map([[0, { act: false }]]));
  assert.ok(ev.some((e) => e.type === 'ajump')); assert.equal(a.state, 'walk');
  for (let i = 0; i < 120; i++) stepWrecking(B, H, new Map([[0, {}]]));
  // follow the route (platform, bend, next platform) to the next station on my side and grab it
  const nodes = route(S, a.side), i0 = nodes.findIndex((n) => n.k === k0), i1 = nodes.findIndex((n, i) => i > i0 && n.kind === 'plat'), goal = nodes[i1];
  for (const wp of nodes.slice(i0 + 1, i1 + 1)) for (let i = 0; i < 600 && Math.hypot(wp.s - a.s, wp.x - a.x) > 0.25; i++) {
    const ds = wp.s - a.s, dx = wp.x - a.x, d = Math.hypot(ds, dx), sp = Math.min(1, d / 1.5); stepWrecking(B, H, new Map([[0, { ms: (ds / d) * sp, mx: (dx / d) * sp }]]));
  }
  assert.equal(a.state, 'walk', 'still on the ramps'); assert.equal(a.falls, 0);
  stepWrecking(B, H, new Map([[0, { act: true }]]));
  assert.equal(a.state, 'grab'); assert.equal(a.k, goal.k);
  for (let i = 0; i < 80; i++) stepWrecking(B, H, new Map([[0, {}]]));
  assert.equal(a.state, 'hold');
});

test('run off the edge of a ramp: fall into the pool, swim, and come back on your last platform', () => {
  const B = soloAttacker(), a = B.attackers[0], S = B.cfg;
  toPlay(B); stepWrecking(B, H, new Map([[0, { act: true }]])); stepWrecking(B, H, new Map([[0, {}]])); // let go, now free to run
  const home = { s: a.s, x: a.x }, ev = [];
  for (let i = 0; i < 240 && a.state !== 'swim'; i++) ev.push(...stepWrecking(B, H, new Map([[0, { ms: 0, mx: a.side }]]))); // run straight out over the pool
  assert.equal(a.state, 'swim'); assert.ok(ev.some((e) => e.type === 'afall')); assert.equal(a.falls, 1);
  let wet = false; for (let i = 0; i < 120 * (S.A_SWIM + 0.2); i++) { ev.push(...stepWrecking(B, H, new Map([[0, {}]]))); if (a.y < 0) wet = true; }
  assert.ok(wet && ev.some((e) => e.type === 'asplash'));
  assert.equal(a.state, 'walk'); assert.equal(a.y, S.PLAT_Y); assert.ok(Math.hypot(a.s - home.s, a.x - home.x) < 0.01);
});

test('the ramps join up: walking every route from start to end never leaves the floor, and the pool is big', () => {
  const S = wreckConfig();
  for (const side of [-1, 1]) { const nodes = route(S, side); for (let i = 1; i < nodes.length; i++) for (let u = 0; u <= 1; u += 0.02) assert.ok(floorAt(S, nodes[i - 1].s + (nodes[i].s - nodes[i - 1].s) * u, nodes[i - 1].x + (nodes[i].x - nodes[i - 1].x) * u)); }
  assert.ok(!floorAt(S, 10, 0), 'the runner path is not attacker floor');
  for (const p of walkways(S).pads) assert.ok(Math.abs(p.x) + p.h + 3 < S.POOL_HALF, 'water all round the platforms');
});

test('attackers run faster than the runner', () => { const S = wreckConfig(); assert.ok(S.A_RUN > S.RUN_V); });

test('any touch knocks the runner off, in the direction the ball was moving, and scores 3 for the thrower', () => {
  for (const side of [-1, 1]) {
    // runner (human, seat 0) stands still where a straight swing crosses; the bot attacker's ball is let go by hand here
    let B; for (let s = 1; s < 80; s++) { B = createWrecking({ players: [{}, {}, {}], seed: s }); if (B.runner.id === 0) break; }
    const S = B.cfg, a = B.attackers.find((q) => q.side === side), st = station(S, a.k), idle = () => new Map(B.attackers.map((q) => [q.id, {}]));
    toPlay(B, idle);
    B.runner.s = st.s + 0.6; B.runner.x = 0.3 * side; // an edge hit: off-centre along the path and on the thrower's side
    const ev = [...stepWrecking(B, H, new Map([[a.id, { act: true, aim: 0 }]]))];
    for (let i = 0; i < 240 && !ev.some((e) => e.type === 'whack'); i++) ev.push(...stepWrecking(B, H, idle()));
    const w = ev.find((e) => e.type === 'whack'); assert.ok(w, 'hit'); assert.equal(w.by, a.id);
    assert.ok(B.runner.fall > 0);
    assert.equal(Math.sign(B.runner.kx), -side, 'flies the way the ball was going (away from the thrower)');
    assert.equal(B.players[a.id].kos, 1); assert.equal(B.players[a.id].score, S.PTS_KO);
    let wet = false; for (let i = 0; i < 400; i++) { stepWrecking(B, H, idle()); if (B.runner.y < 0) wet = true; }
    assert.ok(wet, 'lands in the pool'); assert.ok(B.runner.s < 0.5, 'back at the start');
  }
});

test('a pushed ball can catch a runner standing off to the side of its station', () => {
  let B; for (let s = 1; s < 80; s++) { B = createWrecking({ players: [{ isBot: false }, { isBot: false }], seed: s }); if (B.runner.id === 0) break; }
  const S = B.cfg, a = B.attackers[0], st = station(S, a.k), c = crossing(S, 1, a.k);
  toPlay(B, () => new Map([[0, {}], [1, {}]]));
  B.runner.s = st.s + c.ds; B.runner.x = c.x;
  const ev = [...stepWrecking(B, H, new Map([[0, {}], [1, { act: true, aim: 1 }]]))];
  for (let i = 0; i < 240; i++) ev.push(...stepWrecking(B, H, new Map([[0, {}], [1, { aim: 1 }]])));
  assert.ok(ev.some((e) => e.type === 'whack'));
  // a straight swing would have missed: it stays near the station
  assert.ok(c.ds > 1.2);
});

test('a used ball is winched up after LIVE seconds and cannot hit any more', () => {
  let B; for (let s = 1; s < 80; s++) { B = createWrecking({ players: [{ isBot: false }, { isBot: false }], seed: s }); if (B.runner.id === 0) break; }
  const S = B.cfg, a = B.attackers[0], st = station(S, a.k);
  const k = a.k; toPlay(B, () => new Map([[0, {}], [1, {}]]));
  stepWrecking(B, H, new Map([[0, {}], [1, { act: true }]]));
  for (let i = 0; i < 120 * (S.LIVE + 0.5); i++) { B.runner.s = st.s + 7; stepWrecking(B, H, new Map([[0, {}], [1, {}]])); } // out of the way while it swings
  assert.equal(B.wballs[k].state, 'up');
  B.runner.s = st.s; B.runner.x = 0; B.runner.grace = 0; let hit = false;
  for (let i = 0; i < 240; i++) { B.runner.s = st.s; if (stepWrecking(B, H, new Map([[0, {}], [1, {}]])).some((e) => e.type === 'whack')) hit = true; }
  assert.ok(!hit);
});

test('used balls are not reset when the runner falls and restarts', () => {
  let B; for (let s = 1; s < 80; s++) { B = createWrecking({ players: [{ isBot: false }, { isBot: false }], seed: s }); if (B.runner.id === 0) break; }
  const S = B.cfg, a = B.attackers[0], st = station(S, a.k), k = a.k;
  toPlay(B, () => new Map([[0, {}], [1, {}]]));
  B.runner.s = st.s; B.runner.x = 0;
  stepWrecking(B, H, new Map([[0, {}], [1, { act: true }]]));
  for (let i = 0; i < 600; i++) stepWrecking(B, H, new Map([[0, {}], [1, {}]]));
  assert.ok(B.runner.falls >= 1);
  assert.notEqual(B.wballs[k].state, 'free'); assert.notEqual(B.wballs[k].state, 'held');
});

test('bot matches: runners finish on every skill, attackers land knock-offs, and nothing goes wrong', () => {
  for (const difficulty of ['easy', 'normal', 'hard']) {
    let runs = 0, fin = 0, kos = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const B = createWrecking({ players: Array.from({ length: 5 }, () => ({ isBot: true })), seed, options: { difficulty } });
      for (let n = 0; B.phase !== 'done' && n < 120 * 60 * 8; n++) for (const e of stepWrecking(B, H)) if (e.type === 'roundEnd') { runs++; if (e.finished) fin++; }
      assert.equal(B.phase, 'done'); kos += B.players.reduce((t, p) => t + p.kos, 0);
      for (const b of B.wballs) for (const v of [...b.p, ...b.v]) assert.ok(Number.isFinite(v));
    }
    assert.ok(fin / runs >= 0.8, `${difficulty}: finished ${fin}/${runs}`);
    if (difficulty !== 'hard') assert.ok(kos > 0, `${difficulty}: no knock-offs at all`);
  }
});

test('same seed, same match', () => {
  const run = () => { const B = createWrecking({ players: Array.from({ length: 4 }, () => ({ isBot: true })), seed: 77 }); let log = ''; for (let n = 0; B.phase !== 'done' && n < 120 * 60 * 6; n++) for (const e of stepWrecking(B, H)) log += e.type + (e.k ?? '') + ';'; return log + B.players.map((p) => p.score).join(','); };
  assert.equal(run(), run());
});

test('v1.83.0: attackers\' ramps are straight; the runner\'s path zigzags, joins up, and can be run at full speed by steering', () => {
  const S = wreckConfig(); for (const side of [-1, 1]) { const xs = route(S, side).map((n) => n.x); assert.ok(xs.every((x) => Math.abs(x - xs[0]) < 1e-9)); }
  const mids = Array.from({ length: 401 }, (_, i) => midAt(S, i / 10)); assert.ok(Math.max(...mids) > 2.3 && Math.min(...mids) < -2.3, 'v1.84.0: 50 % zigzag'); assert.equal(midAt(S, 0) + midAt(S, 40), 0);
  let turns = 0; for (let i = 2; i < mids.length; i++) { assert.ok(Math.abs(mids[i] - mids[i - 1]) < 0.12, 'no jumps'); if ((mids[i] - mids[i - 1]) * (mids[i - 1] - mids[i - 2]) < -1e-9) turns++; } assert.ok(turns >= 6, `${turns} turns`);
  for (const p of walkways(S).pads) assert.ok(Math.abs(p.x) - p.h > S.ZIG_X + halfAt(S) + 0.4, 'the corners stay clear of the platforms'); assert.ok(Math.abs((halfAt(S) * 2) / S.ZIG_K - S.W) < 1e-9, 'as wide as before');
  let B; for (let s = 1; s < 80; s++) { B = createWrecking({ players: [{}, {}], seed: s }); if (B.runner.id === 0) break; } const go = (steer, n) => { for (let i = 0; i < n; i++) stepWrecking(B, H, new Map([[0, { free: true, run: true, ...steer() }], [1, {}]])); };
  toPlay(B, () => new Map([[0, {}], [1, {}]])); go(() => { const a = Math.atan2(midAt(S, B.runner.s + 0.4) - B.runner.x, 0.4); return { ms: Math.cos(a), mx: Math.sin(a) }; }, 120 * 18); assert.ok(B.runner.done && B.runner.falls === 0);
});

test('v1.83.0: an attacker can jump from the ramp onto the runner\'s path, passes through the runner, teases, and springs back up', () => {
  const B = soloAttacker(), a = B.attackers[0], S = B.cfg, r = B.runner; B.players[1].isBot = false; const st = (inp, n = 1) => { const ev = []; for (let i = 0; i < n; i++) ev.push(...stepWrecking(B, H, new Map([[0, typeof inp === 'function' ? inp() : inp], [1, {}]]))); return ev; };
  toPlay(B, () => new Map()); st({ act: true }); st({}); const corner = S.ZIG.find(([s, x]) => Math.sign(x) === a.side && s > 8), lane = a.x; Object.assign(a, { s: corner[0], x: lane, vs: 0, vx: 0 });
  let ev = []; a.x = lane - a.side * 0.4; for (let i = 0; i < 300 && (a.air || a.y > 8); i++) ev.push(...st({ mx: -a.side, act: i === 1 })); assert.ok(ev.some((e) => e.type === 'deck') && onDeck(S, a) && a.y === S.DECK, 'landed on the path');
  st({}, 60); r.s = a.s; r.x = a.x; const at = [r.s, r.x, a.s, a.x]; st({}, 60); assert.deepEqual([r.s, r.x, a.s, a.x].map((v) => +v.toFixed(3)), at.map((v) => +v.toFixed(3)), 'nobody is pushed'); assert.equal(r.falls, 0);
  ev = st({ tease: 2 }, 200); assert.ok(ev.some((e) => e.type === 'tease' && e.n === 2 && e.id === 0)); assert.ok(ev.filter((e) => e.type === 'tease').length <= 2, 'not non-stop'); assert.equal(st({ tease: 7 }, 5).some((e) => e.type === 'tease'), false);
  Object.assign(a, { s: S.ZIG[a.side > 0 ? 2 : 3][0], x: 0 }); a.x = midAt(S, a.s); assert.ok(a.x * a.side < 0, 'at the far corner'); st({ mx: a.side, act: true }); for (let i = 0; i < 200 && a.air; i++) st({ mx: a.side }); assert.ok(!a.air && a.y === S.PLAT_Y && a.state === 'walk', `back on the ramp: ${a.y.toFixed(1)} ${a.x.toFixed(1)}`);
  assert.ok(!onPath(S, 11.5, 0) && onPath(S, 11.5, -2.4));
});

test('v1.83.0: two swinging balls knock each other off course: swapped speeds, no energy gained, both stay on their ropes', () => {
  const S = { ...wreckConfig(), BOUNCE: 1 }, e = (b) => 0.5 * ballSpeed(b) ** 2, on = (ds) => [ds, 0, -Math.sqrt(S.ROPE ** 2 - ds ** 2)], tan = (p, v) => [v * -p[2] / S.ROPE, 0, v * p[0] / S.ROPE];
  const pa = on(1.85), pb = on(-1.85), mk = () => [{ k: 2, state: 'swing', p: [...pa], v: tan(pa, 3) }, { k: 3, state: 'swing', p: [...pb], v: tan(pb, -1) }];
  let [a, b] = mk(), ev = []; const before = e(a) + e(b); assert.ok(knockBalls(S, a, b, ev)); assert.equal(ev[0].type, 'clack');
  assert.ok(Math.abs(e(a) + e(b) - before) < 1e-9, 'perfect bounce keeps the energy'); assert.ok(a.v[0] < 0 && b.v[0] > 0, 'each flies back the way it came'); assert.ok(Math.abs(ballSpeed(a) - 1) < 0.01 && Math.abs(ballSpeed(b) - 3) < 0.01, 'equal balls swap speeds');
  for (const q of [a, b]) { assert.ok(Math.abs(Math.hypot(...q.p) - S.ROPE) < 1e-9); assert.ok(Math.abs(q.v[0] * pa[0] * 0 + q.v.reduce((t, v, i) => t + v * (q === a ? pa : pb)[i], 0)) < 1e-6, 'moves along its rope circle'); }
  [a, b] = mk(); const real = wreckConfig(); knockBalls(real, a, b, []); assert.ok(e(a) + e(b) < before, 'foam loses some');
  [a, b] = mk(); b.state = 'held'; b.v = [0, 0, 0]; const p0 = [...b.p]; knockBalls(real, a, b, []); assert.deepEqual([b.p, b.v], [p0, [0, 0, 0]], 'a held ball stays'); assert.ok(a.v[0] < 0, 'and the other bounces off');
  a = { k: 2, state: 'swing', p: on(0), v: [1, 0, 0] }; b = { k: 3, state: 'swing', p: on(0), v: [-1, 0, 0] }; assert.equal(knockBalls(real, a, b, []), false, 'too far apart');
  // a glancing blow turns the ball: a ball crossing the path is sent along it
  a = { k: 2, state: 'swing', p: [1.9, 0.5, -4.6], v: [0, -5, 0] }; { const f = S.ROPE / Math.hypot(...a.p); a.p = a.p.map((x) => x * f); const c = a.v[1] * a.p[1] / S.ROPE ** 2; a.v = a.v.map((x, i) => x - c * S.ROPE ** 2 / S.ROPE * a.p[i] / S.ROPE); } b = { k: 3, state: 'swing', p: on(-1.9), v: [0, 0, 0] }; const s0 = a.v[0]; assert.ok(knockBalls(real, a, b, [])); assert.ok(a.v[0] < s0 - 0.5 && ballSpeed(b) > 0.5);
});

// an attacker on a ramp at s, x metres from its middle toward the path; plan(a, i) gives the input; returns the attacker 3 s later
function leapFrom(s, x, v, plan) {
  const B = soloAttacker(), a = B.attackers[0], S = B.cfg; B.players[1].isBot = false; toPlay(B, () => new Map()); const go = (inp) => stepWrecking(B, H, new Map([[0, inp], [1, {}]])); go({ act: true }); go({}); B.wballs.forEach((b) => (b.state = 'up'));
  const lane = platformOf(S, a.side > 0 ? 1 : 0).x; Object.assign(a, { s: typeof s === 'function' ? s(S, a.side) : s, x: lane - a.side * x, vs: 0, vx: -a.side * v }); for (let i = 0; i < 260 && a.state === 'walk' && !onDeck(S, a); i++) go(plan(a, i, S)); return { a, S, deck: onDeck(S, a), B, go };
}
const corner = (S, side) => S.ZIG.find(([s, x]) => Math.sign(x) === side && s > 10)[0], station9 = (S, side) => station(S, side > 0 ? 1 : 2).s;
test('v1.85.0: reaching the bridge takes a real jump: a hop at a corner or a run-up from a platform; stepping off or jumping badly ends in the pool', () => {
  const inward = (a) => ({ mx: -a.side });
  assert.ok(leapFrom(corner, 0.4, 0, (a, i) => ({ ...inward(a), act: i === 1 })).deck, 'a standing hop at a corner on my side');
  assert.ok(leapFrom(station9, -1, 0, (a, i, S) => ({ ...inward(a), act: Math.abs(a.x) < 4.3 && !a.air })).deck, 'a run-up and a jump at the edge of a platform');
  for (const [s, x, v] of [[corner, 0.4, 0], [corner, 0, 3], [station9, 1.2, 0], [station9, 0, 4]]) { const q = leapFrom(s, x, v, inward); assert.ok(!q.deck && q.a.state === 'swim', 'stepping off without a jump'); }
  assert.ok(!leapFrom(station9, 0, 0, (a, i) => ({ ...inward(a), act: i === 1 })).deck, 'no run-up at a platform: too short');
  assert.ok(leapFrom((S, side) => corner(S, side) + 1.5, -0.1, 0, (a) => ({ ...inward(a), act: a.air && a.coy > 0.03 && a.coy < 0.06 })).deck, 'pressed just after the edge still counts');
  const { a, S, go } = leapFrom(corner, 0.4, 0, (q, i) => ({ mx: -q.side, act: i === 1 })); for (let i = 0; i < 500; i++) go({ mx: -a.side, act: i % 60 < 5 }); for (let i = 0; i < 90; i++) go({}); assert.ok(onDeck(S, a) && a.falls === 0, 'once on the bridge you do not slip off');
});

test('v1.85.0: the runner can jump across a corner of the zigzag; landing off the path is a fall, and only then', () => {
  let B; for (let s = 1; s < 80; s++) { B = createWrecking({ players: [{}, {}], seed: s }); if (B.runner.id === 0) break; } toPlay(B, () => new Map([[0, {}], [1, {}]])); const S = B.cfg, r = B.runner;
  const jump = (from, to, along) => { const x0 = along ?? midAt(S, from), x1 = along ?? midAt(S, to), l = Math.hypot(to - from, x1 - x0), d = { ms: (to - from) / l, mx: (x1 - x0) / l }; Object.assign(r, { s: from, x: x0, y: S.DECK, vs: d.ms * S.RUN_V, vx: d.mx * S.RUN_V, vy: 0, kx: 0, air: false, dive: 0, fall: 0, jumpHeld: false }); const f0 = r.falls; let over = 0, y = 9, down = null;
    for (let i = 0; i < 130; i++) { stepWrecking(B, H, new Map([[0, { free: true, run: true, ...d, jump: i === 0 }], [1, {}]])); if (r.air && Math.abs(r.x - midAt(S, r.s)) > halfAt(S) + S.EDGE) over++; if (r.fall > 0 && down === null) down = r.y; if (!r.air && i > 5) break; } return { fell: r.falls > f0, over, down, s: r.s }; };
  const c = S.ZIG[3][0], cut = jump(c - 1, c + 1, Math.sign(midAt(S, c)) * 0.75); assert.ok(!cut.fell && cut.over > 25, `over the gap for ${cut.over} steps, landed`); assert.ok(cut.s > c + 0.7);
  const wide = jump(c - 2.2, c + 2.2); assert.ok(wide.fell && wide.over > 20 && wide.down <= S.DECK && wide.down > S.DECK - 0.2, `too far: falls only on coming down (${wide.down})`);
});

test('v1.84.0: the runner runs any way at the same speed, turns with momentum, dives the way they run; bots and old inputs still work', () => {
  const start = () => { for (let s = 1; s < 80; s++) { const B = createWrecking({ players: [{}, {}], seed: s }); if (B.runner.id === 0) { toPlay(B, () => new Map([[0, {}], [1, {}]])); return B; } } };
  const go = (B, inp, n) => { const ev = []; for (let i = 0; i < n; i++) ev.push(...stepWrecking(B, H, new Map([[0, { free: true, run: true, ...(typeof inp === 'function' ? inp(i) : inp) }], [1, {}]]))); return ev; };
  for (const [ms, mx] of [[1, 0], [-1, 0], [0.8, 0.6], [0.5, -0.866]]) { const B = start(), r = B.runner; r.s = 20; r.x = midAt(B.cfg, 20); go(B, { ms, mx }, 26); const v = Math.hypot(r.vs, r.vx); assert.ok(Math.abs(v - B.cfg.RUN_V) < 0.05 && r.vs * ms + r.vx * mx > v * 0.99, `${ms} ${mx}: ${v.toFixed(2)}`); }
  let B = start(), r = B.runner; for (let i = 0; i < 120 * 20 && !r.done; i++) { const S = B.cfg, a = Math.atan2(midAt(S, r.s + 0.5) - r.x, 0.5); go(B, { ms: Math.cos(a), mx: Math.sin(a) }, 1); } assert.ok(r.done && r.falls === 0, 'ran the whole zigzag by turning');
  B = start(); r = B.runner; r.s = 11; r.x = midAt(B.cfg, 11); const ev = go(B, (i) => ({ ms: 0.9, mx: 0.436, jump: i === 30 || i === 45 }), 60); assert.ok(ev.some((e) => e.type === 'dive')); assert.ok(r.vx / r.vs > 0.35 && Math.hypot(r.vs, r.vx) > 5, 'dives along the way it runs');
});

test('v1.84.0: the aim meets the zigzag path where it really is, for every ball in the middle of the course', () => {
  const S = wreckConfig(); for (let k = 1; k < S.STATIONS - 1; k++) for (const aim of [-1, -0.5, 0, 0.5, 1]) { const c = crossing(S, aim, k), s = station(S, k).s + c.ds; assert.ok(Math.abs(c.x - midAt(S, s)) < 0.12, `ball ${k} aim ${aim}: ${c.x.toFixed(2)} vs ${midAt(S, s).toFixed(2)}`); }
});
