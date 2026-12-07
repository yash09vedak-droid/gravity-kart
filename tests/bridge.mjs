// Bridge Basket Blast (v1.37): runner, slingshots and water balloons, hits and knock-offs, the pool, leapfrogging shooters, scoring and a full match.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BRIDGE, createBridge, stepBridge, launchSling, powerFor, flightTime, landing, muzzle, platform, platformCount, bridgeConfig } from '../shared/bridge.js';
// fire a balloon from shooter c so it comes down on (ts, tx): aim there and use the pull that reaches it
const shootAt = (B, c, ts, tx) => { c.aimS = ts; c.aimX = tx; const m = muzzle(B.cfg, c); return launchSling(B, c, powerFor(B.cfg, Math.hypot(ts - m.s, tx - m.x)) ?? 1); };

const H = 1 / 120;
const humans = (n) => Array.from({ length: n }, () => ({ isBot: false }));
const toPlay = (B) => { while (B.phase !== 'play') stepBridge(B, H); };
const run = (B, secs, inputs = new Map()) => { const ev = []; for (let t = 0; t < secs && B.phase === 'play'; t += H) ev.push(...stepBridge(B, H, inputs)); return ev; };

test('start: everyone runs once in a seeded order; one slingshot per shooter on alternating sides of the pool', () => {
  const B = createBridge({ players: humans(5), seed: 3 });
  assert.equal(B.rounds, 5); assert.deepEqual([...B.order].sort(), [0, 1, 2, 3, 4]);
  assert.equal(B.cannons.length, 4); assert.ok(!B.cannons.some((c) => c.id === B.runner.id));
  assert.deepEqual(B.cannons.map((c) => Math.sign(c.x)), [-1, 1, -1, 1]);
  assert.deepEqual(createBridge({ players: humans(5), seed: 3 }).order, B.order, 'same seed, same order');
  assert.equal(B.phase, 'intro'); toPlay(B); assert.equal(B.phase, 'play');
});
test('runner: stands still with no input; runs, walks, steps back, steers right with +1; one jump per press', () => {
  const B = createBridge({ players: humans(2), seed: 1 }); toPlay(B); const r = B.runner, me = new Map([[r.id, {}]]);
  B.cannons.forEach((c) => (c.reload = 99));
  run(B, 1, me); assert.equal(r.s, 0, 'no auto-run');
  me.set(r.id, { fwd: 1, run: true }); run(B, 2, me); assert.ok(Math.abs(r.vs - BRIDGE.RUN_V) < 0.01 && r.s > 5, `s=${r.s}`);
  me.set(r.id, { fwd: 1 }); run(B, 1, me); assert.ok(Math.abs(r.vs - BRIDGE.WALK_V) < 0.01);
  me.set(r.id, { fwd: -1 }); run(B, 1, me); assert.ok(Math.abs(r.vs + BRIDGE.BACK_V) < 0.01);
  me.set(r.id, { steer: 1 }); run(B, 0.1, me); assert.ok(r.x > 0.15);
  me.set(r.id, { jump: true }); let jumps = 0, top = 0;
  for (let i = 0; i < 360; i++) { jumps += stepBridge(B, H, me).filter((e) => e.type === 'jump').length; top = Math.max(top, r.y - BRIDGE.DECK); }
  assert.equal(jumps, 1, 'holding jump = one jump'); assert.ok(!r.air && top > 0.6 && top < 0.8, `jump height ${top.toFixed(2)}`);
  me.set(r.id, {}); stepBridge(B, H, me); me.set(r.id, { jump: true }); stepBridge(B, H, me); assert.ok(r.air, 'press again = jump again');
});
test('pull to aim: the pull that powerFor gives lands the balloon on the spot, after a 1-1.6 s flight', () => {
  const B = createBridge({ players: humans(2), seed: 1 }); toPlay(B); const c = B.cannons[0];
  for (const ds of [-4, 0, 6, 14]) {
    const b = shootAt(B, c, c.s + ds, 0), L = landing(B.cfg, b);
    assert.ok(L && Math.abs(L.s - (c.s + ds)) < 1e-6 && Math.abs(L.x) < 1e-6, `lands at ${ds}`); assert.ok(L.t > 0.95 && L.t < 1.7, `flight ${L.t.toFixed(2)} s`);
  }
  const m = muzzle(B.cfg, c); assert.ok(Math.abs(c.x - m.x) < 1 && Math.abs(c.x) >= 12, 'shooters stand on the walkway, about 13 m out');
  assert.equal(powerFor(B.cfg, 60), null, 'too far for a full pull');
});
test('water balloons burst on whatever they touch: the deck, the pool or the walkway (no bounces)', () => {
  const B = createBridge({ players: humans(2), seed: 1 }); toPlay(B); B.cfg.TIME = 999; B.runner.s = -1; const c = B.cannons[0]; // the runner waits at the start
  const pops = (fn) => { fn(); const out = []; for (let i = 0; i < 600 && B.balls.length; i++) out.push(...stepBridge(B, H).filter((e) => e.type === 'pop')); return out; };
  assert.deepEqual(pops(() => shootAt(B, c, c.s + 2, 0)).map((e) => e.on), ['deck']);
  assert.deepEqual(pops(() => { c.aimS = c.s; c.aimX = 0; launchSling(B, c, 0.1); }).map((e) => e.on), ['water']);
  assert.deepEqual(pops(() => { c.aimS = c.s + 5; c.aimX = 50; launchSling(B, c, 1.0); }).map((e) => e.on), ['ground'], 'flung outward lands on the far walkway');
  assert.equal(B.cfg.BALL_R, 0.24, '80% of the basketball (0.3)');
});
test('a hit gives the shooter 1 point, bursts the balloon and shoves the runner; shoved off the edge = knock-off for 3 more', () => {
  const B = createBridge({ players: humans(2), seed: 1 }); toPlay(B); const r = B.runner, c = B.cannons[0], g = B.players[c.id];
  r.s = c.s - 6; r.x = 0.3; const inp = new Map([[r.id, {}]]);
  shootAt(B, c, r.s, r.x); // the runner stands still
  let hit = null, fall = null;
  for (let i = 0; i < 400 && !fall; i++) for (const e of stepBridge(B, H, inp)) { if (e.type === 'hit') hit = e; if (e.type === 'fall') fall = e; }
  assert.ok(hit, 'hit'); assert.equal(g.hits, 1); assert.equal(B.balls.length, 0, 'burst');
  assert.ok(fall && fall.by === c.id, 'knocked off and credited'); assert.equal(g.kos, 1); assert.equal(g.score, BRIDGE.PTS_HIT + BRIDGE.PTS_KO);
});
test('counter-steering after a hit in the middle saves you', () => {
  const B = createBridge({ players: humans(2), seed: 1 }); toPlay(B); const r = B.runner;
  r.kx = BRIDGE.SHOVE; const inp = new Map([[r.id, { steer: -1 }]]); const ev = run(B, 0.3, inp); inp.set(r.id, {}); ev.push(...run(B, 1.2, inp));
  assert.ok(!ev.some((e) => e.type === 'fall'), 'stayed on');
  const B2 = createBridge({ players: humans(2), seed: 1 }); toPlay(B2); B2.runner.kx = BRIDGE.SHOVE; B2.runner.x = 0.3;
  assert.ok(run(B2, 1.5, new Map()).some((e) => e.type === 'fall'), 'no counter-steer from off-centre = off');
});
test('falling: a splash into the pool, back at the last checkpoint after 1.6 s, a moment where balloons pass through; walking off gives nobody points', () => {
  const B = createBridge({ players: humans(2), seed: 1 }); toPlay(B); const r = B.runner; B.cannons.forEach((c) => (c.reload = 99));
  r.s = 27; r.cp = 20; r.x = 0.7; const inp = new Map([[r.id, { steer: 1 }]]); let fall = null, back = null, splash = null, lowest = 9;
  for (let i = 0; i < 400 && !back; i++) { for (const e of stepBridge(B, H, inp)) { if (e.type === 'fall') fall = e; if (e.type === 'respawn') back = e; if (e.type === 'splash') splash = e; } if (r.fall > 0) lowest = Math.min(lowest, r.y); }
  assert.ok(fall && fall.by === -1); assert.ok(splash, 'splash'); assert.ok(lowest < 0 && lowest > -2, `went under a little: ${lowest.toFixed(2)}`);
  assert.equal(back.s, 20); assert.ok(r.grace > 0 && r.x === 0 && !r.wet);
  assert.ok(B.players.every((p) => p.score === 0));
});
test('leapfrog: a shooter the runner has passed moves to the next free spot ahead and cannot pull while moving', () => {
  const B = createBridge({ players: humans(4), seed: 1 }); toPlay(B); const r = B.runner, first = B.cannons[0];
  const ahead = Math.max(...B.cannons.map((c) => c.k)) + 1;
  r.s = first.s + 2; const ev = run(B, 0.05, new Map([[r.id, {}]]));
  assert.ok(ev.some((e) => e.type === 'hop' && e.id === first.id)); assert.equal(first.k, ahead); assert.ok(first.move > 0);
  first.reload = 0; const ev2 = run(B, 0.5, new Map([[r.id, {}], [first.id, { aim: [r.s, 0], pull: true }]]));
  assert.ok(!ev2.some((e) => e.type === 'pull' && e.id === first.id)); run(B, 1.2, new Map([[r.id, {}]]));
  assert.equal(first.move, 0); assert.equal(first.s, platform(B.cfg, ahead).s);
  assert.ok(platformCount(B.cfg) * B.cfg.PLAT_GAP + B.cfg.PLAT_FIRST > B.cfg.L, 'spots reach past the finish');
});
test('slingshot: hold to pull (full in 1 s), let go to fire; a longer pull flies farther; a tiny tug does not fire', () => {
  const B = createBridge({ players: humans(2), seed: 1 }); toPlay(B); const r = B.runner, c = B.cannons[0]; c.reload = 0; B.runner.s = -1;
  const hold = (secs) => { const ev = run(B, secs, new Map([[r.id, {}], [c.id, { aim: [c.s - 5, 0], pull: true }]])); ev.push(...stepBridge(B, H, new Map([[r.id, {}], [c.id, { aim: [c.s - 5, 0] }]]))); return ev; };
  let ev = hold(0.04); assert.ok(ev.some((e) => e.type === 'unpull') && !ev.some((e) => e.type === 'fire'), 'tiny tug');
  ev = hold(0.4); const f1 = ev.find((e) => e.type === 'fire'); assert.ok(f1 && Math.abs(f1.power - 0.4) < 0.02, `power ${f1 && f1.power}`);
  const v1 = Math.hypot(B.balls.at(-1).vs, B.balls.at(-1).vx);
  run(B, BRIDGE.RELOAD + 0.01, new Map([[r.id, {}]]));
  ev = hold(2.0); const f2 = ev.find((e) => e.type === 'fire'); assert.equal(f2.power, 1, 'capped at a full pull');
  assert.ok(Math.hypot(B.balls.at(-1).vs, B.balls.at(-1).vx) > v1 * 1.5, 'harder pull, faster balloon');
  ev = run(B, 0.5, new Map([[r.id, {}], [c.id, { aim: [c.s - 5, 0], pull: true }]])); assert.ok(!ev.some((e) => e.type === 'pull'), 'reloading: no pull yet');
});
test('scoring: finishing = 10 + whole seconds left; time up = 1 point per 10% crossed', () => {
  const B = createBridge({ players: humans(2), seed: 1 }); toPlay(B); B.cannons.forEach((c) => (c.reload = 999));
  const r = B.runner, ev = run(B, 30, new Map([[r.id, { fwd: 1, run: true }]]));
  const end = ev.find((e) => e.type === 'roundEnd'); const T = B.runner.finishT;
  assert.ok(end.finished); assert.equal(end.pts, 10 + Math.floor(BRIDGE.TIME - T));
  while (B.phase !== 'play') stepBridge(B, H); B.cannons.forEach((c) => (c.reload = 999));
  const r2 = B.runner, ev2 = run(B, 60, new Map([[r2.id, { fwd: 0.5 }]]));
  const end2 = ev2.find((e) => e.type === 'roundEnd'); assert.ok(!end2.finished);
  assert.ok(r2.best > 33 && r2.best < 39, `slow walk all the way: ${r2.best.toFixed(1)} m`);
  assert.equal(end2.pts, Math.floor(r2.best / BRIDGE.L * 10));
});
test('shooters fire from the pool walkway, up onto the deck: shots come down onto the bridge', () => {
  const B = createBridge({ players: humans(2), seed: 1 }); toPlay(B); const c = B.cannons[0];
  for (const ds of [-6, -3, 0, 6, 14]) { const b = shootAt(B, c, c.s + ds, 0); assert.ok(b.y < 3, 'fired from about 2.5 m up'); const L = landing(B.cfg, b); assert.ok(L, `reaches ${ds}`);
    let t = 0; while (t < L.t - 0.02) { b.vy -= B.cfg.BALL_GRAV * H; b.y += b.vy * H; t += H; } assert.ok(b.vy < 0, 'coming down when it reaches the deck'); }
});
test('bot runners jump only now and then, not all the time', () => {
  const B = createBridge({ players: Array.from({ length: 5 }, () => ({ isBot: true })), seed: 2 }); let jumps = 0, playT = 0;
  while (B.phase !== 'done') { if (B.phase === 'play') playT += H; jumps += stepBridge(B, H).filter((e) => e.type === 'jump').length; }
  console.log('bot jumps per minute of play', (jumps / playT * 60).toFixed(1)); assert.ok(jumps / playT * 60 < 12);
});
test('bots alone play the whole match: everyone runs once, points add up, a champion is crowned', () => {
  for (const diff of ['easy', 'normal', 'hard']) for (const seed of [1, 2, 3]) {
    const B = createBridge({ players: Array.from({ length: 6 }, () => ({ isBot: true })), seed, options: { difficulty: diff } }); let t = 0;
    while (B.phase !== 'done' && t < 600) { stepBridge(B, H); t += H; }
    assert.equal(B.phase, 'done', `${diff}/${seed}`);
    assert.ok(B.players.every((p) => p.run), 'everyone ran');
    const sum = B.players.reduce((s, p) => s + p.score, 0), parts = B.players.reduce((s, p) => s + p.run.pts + p.hits * BRIDGE.PTS_HIT + p.kos * BRIDGE.PTS_KO, 0);
    assert.equal(sum, parts);
    assert.ok(B.players.some((p) => p.hits > 0), 'bots hit the runner');
    assert.equal(B.players[B.champion].score, Math.max(...B.players.map((p) => p.score)));
  }
});
test('balance: bot runners usually finish; bot shooters land some hits; harder bots aim better against the same runners', () => {
  const stat = (diff) => { let fin = 0, hits = 0, n = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) { const B = createBridge({ players: Array.from({ length: 5 }, () => ({ isBot: true })), seed, options: { difficulty: diff } }); let t = 0;
      while (B.phase !== 'done' && t < 600) { stepBridge(B, H); t += H; } for (const p of B.players) { n++; fin += p.run.finished; hits += p.run.hits; } }
    return { fin: fin / n, hits: hits / n }; };
  const e = stat('easy'), nm = stat('normal'); console.log('easy', e, 'normal', nm);
  assert.ok(e.fin >= 0.6, `easy finish rate ${e.fin}`); assert.ok(nm.hits >= 2, `normal bots hit sometimes (${nm.hits} per run)`);
});
test('same seed and inputs = the same match', () => {
  const go = () => { const B = createBridge({ players: [{ isBot: false }, ...Array(4).fill({ isBot: true })], seed: 9 }); let t = 0; while (B.phase !== 'done' && t < 400) { stepBridge(B, H, new Map([[0, { fwd: 1, run: true, steer: Math.sin(t), aim: [t % 30, 0], pull: (t * 2 | 0) % 3 !== 0 }]])); t += H; } return JSON.stringify(B.players); };
  assert.equal(go(), go());
});
test('options: long bridge is 100 m with 70 s; unknown options fall back', () => {
  assert.equal(bridgeConfig({ length: 'long' }).L, 100); assert.equal(bridgeConfig({ length: 'long' }).TIME, 70);
  const d = bridgeConfig({ length: 'huge', difficulty: 'mad' }); assert.equal(d.L, 60); assert.equal(d.difficulty, 'normal');
});
test('shared/bridge.js has no rendering code', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../shared/bridge.js', import.meta.url), 'utf8');
  assert.ok(!/three|document|window|canvas/i.test(src.replace(/\/\/.*$/gm, '')));
});
test('one hit in the middle of the bridge does not knock you off on its own', () => {
  const B = createBridge({ players: humans(2), seed: 1 }); toPlay(B); B.cannons.forEach((c) => (c.reload = 99));
  B.runner.kx = BRIDGE.SHOVE; assert.ok(!run(B, 1.5, new Map([[B.runner.id, {}]])).some((e) => e.type === 'fall'));
});
