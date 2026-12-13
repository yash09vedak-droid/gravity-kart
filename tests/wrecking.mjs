// Wrecking Run (course 2 of the Hexagon Gauntlet): swing physics, one-use balls, knock-off direction, curved swings, bots, determinism.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createWrecking, stepWrecking, station, swing, crossing, ballPos, ballSpeed, wreckConfig, stationSide, route, floorAt, walkways } from '../shared/wrecking.js';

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
  assert.ok(f.ds > 1.5 && b.ds < -1.5, `forward ${f.ds}, back ${b.ds}`);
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
  for (let i = 0; i < 120 && a.state !== 'swim'; i++) ev.push(...stepWrecking(B, H, new Map([[0, { ms: 0, mx: a.side }]]))); // run straight out over the pool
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
  B.runner.s = st.s + c.ds; B.runner.x = 0;
  const ev = [...stepWrecking(B, H, new Map([[0, {}], [1, { act: true, aim: 1 }]]))];
  for (let i = 0; i < 240; i++) ev.push(...stepWrecking(B, H, new Map([[0, {}], [1, { aim: 1 }]])));
  assert.ok(ev.some((e) => e.type === 'whack'));
  // a straight swing would have missed: it stays near the station
  assert.ok(c.ds > 1.5);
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
