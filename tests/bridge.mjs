// Bridge Basket Blast (v1.37): runner, slingshots and water balloons, hits and knock-offs, the pool, leapfrogging shooters, scoring and a full match.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BRIDGE, createBridge, stepBridge, launchSling, pitchFor, flightTime, aimAtPoint, landing, muzzle, platform, platformCount, bridgeConfig, freeSpot, tubeRoute, tubeCross, alongRoute, routeLength, tubeTime } from '../shared/bridge.js';
// fire a balloon from shooter c so it comes down on (ts, tx): aim there and use the pull that reaches it
const shootAt = (B, c, ts, tx, high = false) => { aimAtPoint(B.cfg, c, ts, tx); const m = muzzle(B.cfg, c), d = Math.hypot(ts - m.s, tx - m.x); c.pitch = pitchFor(B.cfg, d, high) ?? pitchFor(B.cfg, d, !high); return launchSling(B, c); };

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
test('runner: stands still with no input; runs, walks, steps back with momentum; sidesteps with momentum; one jump per press', () => {
  const B = createBridge({ players: humans(2), seed: 1 }); toPlay(B); const r = B.runner, me = new Map([[r.id, {}]]);
  B.cannons.forEach((c) => (c.reload = 99));
  run(B, 1, me); assert.equal(r.s, 0, 'no auto-run');
  me.set(r.id, { fwd: 1, run: true }); run(B, 0.1, me); assert.ok(r.vs > 0.5 && r.vs < 1.2, `speeds up, not instantly (${r.vs.toFixed(2)})`);
  run(B, 2, me); assert.ok(Math.abs(r.vs - BRIDGE.RUN_V) < 0.01 && r.s > 5, `s=${r.s}`);
  me.set(r.id, {}); run(B, 0.1, me); assert.ok(r.vs > 1.5, 'carries on a little'); run(B, 0.5, me); assert.equal(r.vs, 0, 'stops');
  me.set(r.id, { fwd: 1 }); run(B, 1, me); assert.ok(Math.abs(r.vs - BRIDGE.WALK_V) < 0.01);
  me.set(r.id, { fwd: -1 }); run(B, 1, me); assert.ok(Math.abs(r.vs + BRIDGE.BACK_V) < 0.01);
  me.set(r.id, { steer: 1 }); run(B, 0.05, me); const v1 = r.vx; run(B, 0.3, me); assert.ok(v1 < 1 && Math.abs(r.vx - BRIDGE.STRAFE) < 0.01 && r.x > 0.3, 'sidestep builds up');
  me.set(r.id, {}); run(B, 0.3, me); assert.equal(r.vx, 0, 'and stops'); r.x = 0;
  me.set(r.id, { jump: true }); let jumps = 0, top = 0;
  for (let i = 0; i < 360; i++) { jumps += stepBridge(B, H, me).filter((e) => e.type === 'jump').length; top = Math.max(top, r.y - BRIDGE.DECK); }
  assert.equal(jumps, 1, 'holding jump = one jump'); assert.ok(!r.air && top > 0.6 && top < 0.8, `jump height ${top.toFixed(2)}`);
  me.set(r.id, {}); stepBridge(B, H, me); me.set(r.id, { jump: true }); stepBridge(B, H, me); assert.ok(r.air, 'press again = jump again');
});
test('dive: double tap jump = a forward dive, then a belly slide and getting up; a single tap is just a jump', () => {
  const B = createBridge({ players: humans(2), seed: 1 }); toPlay(B); const r = B.runner; B.cannons.forEach((c) => (c.reload = 99));
  const me = new Map([[r.id, { fwd: 1, run: true }]]); run(B, 1.5, me); const s0 = r.s;
  const tap = () => { me.set(r.id, { fwd: 1, run: true, jump: true }); const e = stepBridge(B, H, me); me.set(r.id, { fwd: 1, run: true }); return e.concat(stepBridge(B, H, me)); };
  const ev = [...tap()]; ev.push(...run(B, 0.15, me)); ev.push(...tap());
  assert.ok(ev.some((e) => e.type === 'jump') && ev.some((e) => e.type === 'dive')); assert.equal(r.dive, 1); assert.ok(r.vs > BRIDGE.RUN_V + 1, 'forward push');
  const ev2 = run(B, 3, me); assert.ok(ev2.some((e) => e.type === 'slide') && ev2.some((e) => e.type === 'getup')); assert.equal(r.dive, 0);
  const sDive = r.s - s0;
  const B2 = createBridge({ players: humans(2), seed: 1 }); toPlay(B2); B2.cannons.forEach((c) => (c.reload = 99)); const r2 = B2.runner, me2 = new Map([[r2.id, { fwd: 1, run: true }]]);
  run(B2, 1.5, me2); const s2 = r2.s; me2.set(r2.id, { fwd: 1, run: true, jump: true }); stepBridge(B2, H, me2); me2.set(r2.id, { fwd: 1, run: true }); run(B2, 0.8, me2); me2.set(r2.id, { fwd: 1, run: true, jump: true }); const late = stepBridge(B2, H, me2);
  assert.ok(!late.some((e) => e.type === 'dive'), 'second tap too late (after landing) = a new jump, not a dive');
  assert.ok(sDive > 0, 'moved');
});
test('diving and sliding you lie low: a balloon at chest height flies over you', () => {
  const B = createBridge({ players: humans(2), seed: 1 }); toPlay(B); const r = B.runner; r.s = 20; r.dive = 2; r.diveT = 9;
  const ball = { n: 99, by: B.cannons[0].id, s: 20, x: 0, y: BRIDGE.DECK + 1.15, vs: 0, vx: 0, vy: 0, age: 1, hit: false, dead: false };
  B.balls.push(ball); stepBridge(B, H, new Map([[r.id, {}]])); assert.equal(r.hits, 0, 'missed');
  r.dive = 0; ball.y = BRIDGE.DECK + 1.15; ball.vy = 0; ball.dead = false; B.balls = [ball]; stepBridge(B, H, new Map([[r.id, {}]])); assert.equal(r.hits, 1, 'standing: hit');
});
test('aim by angle: the pitchFor angle lands the balloon on the spot; low arcs are fast, lobs are slow; no flat shots', () => {
  const B = createBridge({ players: humans(2), seed: 1 }); toPlay(B); const c = B.cannons[0], m = muzzle(B.cfg, c);
  for (const ds of [-4, 0, 6, 14]) for (const high of [false, true]) {
    const d = Math.hypot(c.s + ds - m.s, m.x); if (pitchFor(B.cfg, d, high) === null) continue;
    const b = shootAt(B, c, c.s + ds, 0, high), L = landing(B.cfg, b);
    assert.ok(L && Math.abs(L.s - (c.s + ds)) < 1e-6 && Math.abs(L.x) < 1e-6, `lands at ${ds}`); assert.ok(L.t > 0.9 && L.t < 2.6, `flight ${L.t.toFixed(2)} s`);
  }
  const d0 = Math.abs(m.x); assert.equal(pitchFor(B.cfg, d0, false), null, 'straight across: the fast low arc would be too flat'); assert.ok(pitchFor(B.cfg, d0, true) > 1.2, 'so it has to be a lob');
  assert.ok(Math.abs(c.x - m.x) < 1 && Math.abs(c.x) >= 12, 'shooters stand on the walkway, about 13 m out');
  assert.equal(pitchFor(B.cfg, 60), null, 'too far');
  c.pitch = 0.05; launchSling(B, c); assert.ok(B.balls.at(-1).vy >= BRIDGE.V_SHOT * Math.sin(BRIDGE.PITCH_MIN) - 1e-9, 'flat aim is lifted to the minimum angle');
});
test('water balloons burst on whatever they touch: the deck, the pool or the walkway (no bounces)', () => {
  const B = createBridge({ players: humans(2), seed: 1 }); toPlay(B); B.cfg.TIME = 999; B.runner.s = -1; const c = B.cannons[0]; // the runner waits at the start
  const pops = (fn) => { fn(); const out = []; for (let i = 0; i < 600 && B.balls.length; i++) out.push(...stepBridge(B, H).filter((e) => e.type === 'pop')); return out; };
  assert.deepEqual(pops(() => shootAt(B, c, c.s + 2, 0)).map((e) => e.on), ['deck']);
  assert.deepEqual(pops(() => { aimAtPoint(B.cfg, c, c.s, 0); c.pitch = 1.4; launchSling(B, c); }).map((e) => e.on), ['water'], 'a near-vertical lob drops short into the pool');
  assert.deepEqual(pops(() => { aimAtPoint(B.cfg, c, c.s + 5, -50); c.pitch = 0.8; launchSling(B, c); }).map((e) => e.on), ['ground'], 'fired away from the pool lands on the walkway/grass');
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
test('v1.56 range marker + tube slide: once the runner crosses your marker you are told to move; jump = tube to the nearest free spot ahead, full tub', () => {
  const B = createBridge({ players: humans(4), seed: 1 }); toPlay(B); const r = B.runner, first = B.cannons[0], S = B.cfg;
  r.s = first.s + S.MARK - 0.3; let ev = run(B, 0.05, new Map([[r.id, {}]]));
  assert.ok(!first.go && !ev.some((e) => e.type === 'moveUp'), 'not yet past the marker');
  r.s = first.s + S.MARK + 0.3; ev = run(B, 0.05, new Map([[r.id, {}]]));
  assert.ok(first.go && ev.some((e) => e.type === 'moveUp' && e.id === first.id && e.why === 'passed'), 'told to move on');
  ev = run(B, 1, new Map([[r.id, {}]])); assert.equal(first.move, 0, 'humans are not moved for them'); assert.equal(first.k, 0);
  const want = freeSpot(B, first); assert.equal(want, 3, 'spots 1 and 2 are held, so the nearest free one ahead is 3');
  ev = run(B, H, new Map([[r.id, {}], [first.id, { jump: true }]]));
  assert.ok(ev.some((e) => e.type === 'hop' && e.id === first.id && e.k === 3)); assert.ok(first.move > 0); assert.equal(first.k, 3, 'booked at once');
  first.ammo = 2; first.reload = 0; const ev2 = run(B, 0.5, new Map([[r.id, {}], [first.id, { aim: [r.s, 0], pull: true }]]));
  assert.ok(!ev2.some((e) => e.type === 'pull' && e.id === first.id), 'no shooting from inside the tube');
  let low = 9; for (let i = 0; i < 1200 && first.move > 0; i++) { stepBridge(B, H, new Map([[r.id, {}]])); low = Math.min(low, first.y); }
  assert.equal(first.move, 0); assert.equal(first.s, platform(S, 3).s); assert.equal(first.x, platform(S, 3).x); assert.equal(first.ammo, S.TUB, 'a full tub of 6');
  assert.ok(low < 0, 'spot 0 and 3 are on opposite sides: the tube dives under the pool');
  assert.ok(platformCount(S) * S.PLAT_GAP + S.PLAT_FIRST > S.L, 'spots reach past the finish');
});
test('v1.56 tub: 6 balloons per spot; an empty tub stops the shooting and says move on', () => {
  const B = createBridge({ players: humans(2), seed: 1 }); toPlay(B); B.cfg.TIME = 999; const r = B.runner, c = B.cannons[0]; r.s = -1;
  let fired = 0, ev = [];
  for (let n = 0; n < 8; n++) { c.reload = 0; ev.push(...run(B, 0.7, new Map([[r.id, {}], [c.id, { pull: true }]]))); ev.push(...stepBridge(B, H, new Map([[r.id, {}], [c.id, {}]]))); }
  fired = ev.filter((e) => e.type === 'fire').length;
  assert.equal(fired, 6); assert.equal(c.ammo, 0); assert.ok(ev.some((e) => e.type === 'moveUp' && e.why === 'empty'));
});
test('v1.56 tubes are first come, first served; with no free spot in front of the runner you stay put', () => {
  const B = createBridge({ players: humans(4), seed: 1 }); toPlay(B); const r = B.runner, [a, b] = B.cannons, S = B.cfg;
  r.s = b.s + S.MARK + 0.5; run(B, 0.05, new Map([[r.id, {}]])); assert.ok(a.go && b.go);
  run(B, H, new Map([[r.id, {}], [b.id, { jump: true }], [a.id, { jump: true }]])); // same tick: the earlier seat in the list wins the nearer tube
  assert.ok(a.move > 0 && b.move > 0 && a.k > 2 && b.k > 2 && a.k !== b.k, `two different free spots ahead (${a.k}, ${b.k})`); // each books the nearest one it can reach before the runner
  const B2 = createBridge({ players: humans(4), seed: 1 }); toPlay(B2); const r2 = B2.runner, c2 = B2.cannons[0]; r2.s = platform(S, platformCount(S) - 1).s - 1;
  const ev = run(B2, H, new Map([[r2.id, {}], [c2.id, { jump: true }]]));
  assert.ok(ev.some((e) => e.type === 'tubeFull') && c2.move === 0, 'nowhere in front of the runner to go');
});
test('v1.56.1 tube route: through the pool, across to the next slingshot, under the bridge clear of the piers', () => {
  const S = BRIDGE, n = platformCount(S);
  for (let k = 0; k + 1 < n; k++) { const c = tubeCross(S, k), d = Math.abs(c - 10 * Math.round(c / 10)); assert.ok(d >= 1.9, `crossing ${k}: ${c.toFixed(1)} m is ${d.toFixed(1)} m from a pier`); }
  const r = tubeRoute(S, 0, 1), a = platform(S, 0), b = platform(S, 1);
  assert.ok(Math.sign(a.x) !== Math.sign(b.x), 'next slingshot is on the other side');
  assert.ok(r.some((p) => p[2] < 0 && p[1] === 0), 'under the water, under the bridge');
  assert.ok(r.every((p) => Math.abs(p[1]) <= S.POOL_HALF + 2), 'never behind the walkway');
  assert.deepEqual(alongRoute(r, 1e9), [b.s, b.x, S.WALK_Y]);
  const r2 = tubeRoute(S, 0, 2); assert.equal(r2.filter((p) => p[1] === 0).length, 0, 'v1.67.7: two spots on, same side: straight there, no zig-zag under the bridge');
  const r3 = tubeRoute(S, 0, 3); assert.equal(r3.filter((p) => p[1] === 0).length, 1, 'three spots on, other side: crosses once');
  for (let j = 1; j < n; j++) assert.ok(tubeTime(S, tubeRoute(S, 0, j)) <= S.TUBE_IN + S.TUBE_MAX + 1e-9, `spot ${j}: under a second, however far`);
  assert.ok(tubeTime(S, r) < 1, `next spot in ${tubeTime(S, r).toFixed(2)} s`);
});
test('slingshot: hold to draw (full in 0.6 s), let go to fire at full power; letting go early cancels; holding longer changes nothing', () => {
  const B = createBridge({ players: humans(2), seed: 1 }); toPlay(B); const r = B.runner, c = B.cannons[0]; c.reload = 0; B.runner.s = -1; B.cfg.TIME = 999;
  const hold = (secs) => { const ev = run(B, secs, new Map([[r.id, {}], [c.id, { pull: true }]])); ev.push(...stepBridge(B, H, new Map([[r.id, {}], [c.id, {}]]))); return ev; };
  let ev = hold(0.3); assert.ok(ev.some((e) => e.type === 'unpull') && !ev.some((e) => e.type === 'fire'), 'half drawn: cancelled');
  const speed = (ev) => { const b = B.balls.find((q) => q.n === ev.find((e) => e.type === 'fire').n); return Math.hypot(b.vs, b.vx, b.vy + BRIDGE.BALL_GRAV * b.age); }; // launch speed
  ev = hold(0.65); assert.ok(ev.some((e) => e.type === 'fire')); const v1 = speed(ev);
  run(B, BRIDGE.RELOAD + 0.01, new Map([[r.id, {}]]));
  ev = hold(2.5); assert.ok(ev.some((e) => e.type === 'fire')); const v2 = speed(ev);
  assert.ok(Math.abs(v1 - BRIDGE.V_SHOT) < 1e-6 && Math.abs(v2 - v1) < 1e-6, `always full power (${v1}, ${v2})`);
  ev = run(B, 0.5, new Map([[r.id, {}], [c.id, { pull: true }]])); assert.ok(!ev.some((e) => e.type === 'pull'), 'reloading: no draw yet');
});
test('aim controls: yaw turns the shot left/right, pitch up/down changes how far it goes', () => {
  const B = createBridge({ players: humans(3), seed: 1 }); toPlay(B); const c = B.cannons[1]; B.cfg.TIME = 999; B.runner.s = -1;
  const shot = (yaw, pitch) => { stepBridge(B, H, new Map([[c.id, { yaw, pitch }]])); return launchSling(B, c); };
  const a = shot(0.3, 0.8), b = shot(-0.3, 0.8); assert.ok(Math.sign(a.vx) !== Math.sign(b.vx), 'left/right');
  const far = landing(B.cfg, shot(-Math.PI / 2, 0.75)), near = landing(B.cfg, shot(-Math.PI / 2, 1.3));
  assert.equal(c.pitch, 1.3);
  const rng = (p) => { const v = BRIDGE.V_SHOT, vh = v * Math.cos(p), vy = v * Math.sin(p), y = BRIDGE.DECK + BRIDGE.BALL_R - BRIDGE.MUZZLE_Y, t = (vy + Math.sqrt(vy * vy - 2 * BRIDGE.BALL_GRAV * y)) / BRIDGE.BALL_GRAV; return vh * t; };
  assert.ok(rng(0.75) > rng(1.3), 'aiming higher than ~45 degrees lobs shorter');
  stepBridge(B, H, new Map([[c.id, { pitch: 0.1 }]])); assert.equal(c.pitch, BRIDGE.PITCH_MIN); stepBridge(B, H, new Map([[c.id, { pitch: 3 }]])); assert.equal(c.pitch, BRIDGE.PITCH_MAX);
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
test('balloon tub: each shot carries the colour that was loaded, then a random one is picked for the next shot (seeded)', () => {
  const B = createBridge({ players: humans(3), seed: 5 }); toPlay(B); B.runner.s = -1; B.cfg.TIME = 999; const c = B.cannons[0], cols = new Set();
  for (let k = 0; k < 24; k++) {
    c.reload = 0; c.ammo = 6; const loaded = c.load; assert.ok(Number.isInteger(loaded) && loaded >= 0 && loaded < BRIDGE.BALLOON_COLORS);
    run(B, 0.7, new Map([[c.id, { aim: [c.s, 0], pull: true }]])); const ev = stepBridge(B, H, new Map([[c.id, { aim: [c.s, 0] }]]));
    const f = ev.find((e) => e.type === 'fire'); assert.equal(B.balls.find((b) => b.n === f.n).col, loaded, 'flies in the loaded colour'); assert.equal(f.next, c.load); cols.add(c.load);
  }
  assert.ok(cols.size >= 4, `random colours (${cols.size} seen)`);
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
  assert.ok(e.fin >= 0.6, `easy finish rate ${e.fin}`); assert.ok(nm.hits >= 2, `normal bots hit sometimes (${nm.hits} per run)`); // ~5 per run
});
test('same seed and inputs = the same match', () => {
  const go = () => { const B = createBridge({ players: [{ isBot: false }, ...Array(4).fill({ isBot: true })], seed: 9 }); let t = 0; while (B.phase !== 'done' && t < 400) { stepBridge(B, H, new Map([[0, { fwd: 1, run: true, steer: Math.sin(t), yaw: Math.sin(t) * 2, pitch: 0.6 + (t % 0.8), pull: (t * 2 | 0) % 3 !== 0, jump: (t * 5 | 0) % 7 === 0 }]])); t += H; } return JSON.stringify(B.players); };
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
test('v1.83.0: one hit in the middle knocks you off if you do nothing, but steering back at once saves you', () => {
  const B = createBridge({ players: humans(2), seed: 1 }); toPlay(B); B.cannons.forEach((c) => (c.reload = 99));
  B.runner.kx = BRIDGE.SHOVE; assert.ok(!run(B, 0.12, new Map([[B.runner.id, {}]])).concat(run(B, 0.35, new Map([[B.runner.id, { steer: -1 }]])), run(B, 1, new Map([[B.runner.id, {}]]))).some((e) => e.type === 'fall'), 'steered back after 0.12 s');
  B.runner.x = B.runner.vx = 0; B.runner.kx = BRIDGE.SHOVE; assert.ok(run(B, 1.5, new Map([[B.runner.id, {}]])).some((e) => e.type === 'fall'), 'did nothing');
});
