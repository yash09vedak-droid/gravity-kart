// Online Bumpy Karts (v1.30): protocol, the room's game switch, the server's SumoRun, and the client's prediction under lag.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SumoRun } from '../server/sumo.js';
import { Room } from '../server/room.js';
import { OnlineSumo, bumpOwn } from '../client/sumo-net.js';
import { createArena, stepArena, driveCar, packCar, unpackCar, SUMO } from '../shared/arena.js';
import { packSumoIn, unpackSumoIn, cleanBumpy, TICK_HZ, SNAP_EVERY } from '../shared/protocol.js';

const H = 1 / TICK_HZ;
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : NaN; };
const client = (id, color = id) => { const log = []; return { id, name: `P${id}`, color, char: 0, device: 'pc', log, send: (s) => log.push(JSON.parse(s)) }; };
function manual({ humans = 1, bots = 0, options = {} } = {}) {
  let t = 1000, done = 0;
  const clients = Array.from({ length: humans }, (_, i) => client(i + 1, i));
  const run = new SumoRun({ players: clients, bots, options, now: () => t, onDone: () => done++, seed: 3 });
  return { run, clients, done: () => done, tickTo(n) { t = run.startAt + (n * 1000) / TICK_HZ + 0.5; while (!run.done && run.tick < n) run.advance(); } };
}

test('protocol: Bumpy inputs survive the wire, junk is refused; options are cleaned', () => {
  assert.deepEqual(unpackSumoIn(packSumoIn(5, { throttle: 0.5, steer: -1, dash: true })), { tick: 5, input: { throttle: 0.5, steer: -1, dash: true } });
  assert.deepEqual(unpackSumoIn([9, 7, -3, 1]).input, { throttle: 1, steer: -1, dash: true });
  for (const junk of [null, [], [-1, 0, 0, 0], [1.5, 0, 0, 0], [1, 'a', 0, 0]]) assert.equal(unpackSumoIn(junk), null);
  assert.deepEqual(cleanBumpy(), { size: 'medium', shrink: true, rounds: 2, floor: 'normal', difficulty: 'normal' });
  assert.deepEqual(cleanBumpy({ size: 'large', shrink: 'yes', rounds: 9, floor: 'icy' }, { shrink: false }), { size: 'large', shrink: false, rounds: 2, floor: 'icy', difficulty: 'normal' });
});

test('packCar / unpackCar keep a car to the millimetre', () => {
  const A = createArena({ humans: 1, bots: 3, seed: 2 }); for (let i = 0; i < 600; i++) stepArena(A, H, new Map([[3, { throttle: 1, steer: 0.4 }]]));
  for (const c of A.cars) { const b = unpackCar(packCar(c), {}); for (const k of ['x', 'z', 'h', 'vx', 'vz', 'v']) assert.ok(Math.abs(b[k] - c[k]) < 6e-4, k); assert.equal(b.out, c.out); }
});

test('room: the host switches the room to Bumpy Karts; Start runs a Bumpy match; nobody joins mid-match', () => {
  const room = new Room('ABCD', { now: () => 0 }), a = client(1, 0), b = client(2, 1);
  room.add(a); room.add(b);
  assert.equal(room.setSettings(b, { game: 'bumpy' }), 'Only the host can change settings.');
  room.setSettings(a, { game: 'bumpy', bumpy: { size: 'small', floor: 'icy', rounds: 1, shrink: false, difficulty: 'hard' }, bots: 2 });
  assert.equal(room.settings.game, 'bumpy'); assert.deepEqual(room.settings.bumpy, { size: 'small', shrink: false, rounds: 1, floor: 'icy', difficulty: 'hard' });
  room.setSettings(a, { game: 'golf', bumpy: { size: 'huge' } }); assert.equal(room.settings.game, 'bumpy'); assert.equal(room.settings.bumpy.size, 'small');
  room.setReady(b, true); assert.equal(room.start(a), null);
  const start = a.log.find((m) => m.t === 'start');
  assert.equal(start.game, 'bumpy'); assert.equal(start.cars.length, 4); assert.deepEqual(start.cars.map((r) => r.bot), [true, true, false, false]);
  assert.deepEqual(start.options, { size: 'small', shrink: false, rounds: 1, floor: 'icy', difficulty: 'hard' });
  assert.match(room.add(client(3, 2)), /mid-match/);
  room.stop();
});

test('SumoRun: a lone player gets a bot; the countdown holds; 20 Hz snapshots with the ack; a full match ends in results', () => {
  const m = manual({ humans: 1, bots: 0, options: { size: 'small', rounds: 1 } });
  const [a] = m.clients;
  assert.equal(m.run.A.cars.length, 2); assert.equal(m.run.seats[0].car, 1);
  const pos = m.run.A.cars.map((c) => [c.x, c.z]);
  m.run.input(a, { i: [packSumoIn(1, { throttle: 1 }), packSumoIn(2, { throttle: 1 })] });
  m.tickTo(300); // 2.5 s: still counting down
  assert.deepEqual(m.run.A.cars.map((c) => [c.x, c.z]), pos);
  const snaps = a.log.filter((x) => x.t === 'snap');
  assert.equal(snaps.length, 300 / SNAP_EVERY); assert.equal(snaps.at(-1).ack, 2); assert.equal(snaps.at(-1).c.length, 2);
  m.tickTo(120 * 200); // a parked human against a bot on a small ring: the bot wins quickly
  assert.equal(m.done(), 1);
  const res = a.log.find((x) => x.t === 'results');
  assert.equal(res.game, 'bumpy'); assert.equal(res.champion, 0); assert.equal(res.rows[0].id, 0);
  assert.ok(a.log.some((x) => x.t === 'ev' && x.type === 'out' && x.id === 1));
});

test('SumoRun: a player who leaves sits still; when everyone has left the match stops', () => {
  const m = manual({ humans: 2, bots: 1 });
  const [a, b] = m.clients;
  m.tickTo(400); m.run.drop(a); assert.equal(m.done(), 0);
  const n = a.log.length; m.tickTo(420); assert.equal(a.log.length, n, 'no more messages to a leaver');
  m.run.drop(b); assert.equal(m.done(), 1); assert.ok(m.run.done);
});

test('bumpOwn: your car bounces off a parked car the way the server does it, the other car is left alone', () => {
  const A = createArena({ humans: 2, bots: 0, seed: 1 }); A.phase = 'play'; A.t = 1;
  const [a, b] = A.cars;
  Object.assign(a, { x: -0.9, z: 0, h: Math.PI / 2, v: 6, vx: 6, vz: 0 }); Object.assign(b, { x: 0.9, z: 0, h: 0, v: 0, vx: 0, vz: 0 });
  const mine = { ...a }, other = { ...b };
  const power = bumpOwn(mine, other, A.cfg); stepArena(A, 0, new Map()); // dt 0: collisions only
  assert.ok(power > 5);
  assert.ok(Math.abs(mine.vx - a.vx) < 1e-9, `own vx ${mine.vx} vs server ${a.vx}`);
  assert.equal(other.vx, 0); assert.ok(b.vx > 5);
});

// A real SumoRun joined to an OnlineSumo by a one-way delay counted in ticks. me: plan(n) gives your input at tick n.
function rig({ down = 12, up = down, bots = 3, seconds = 20, plan, options = {}, poke = () => {} } = {}) {
  let t = 1000;
  const me = client(1, 0), wireDown = [], wireUp = [];
  const run = new SumoRun({ players: [me], bots, options, now: () => t, seed: 11 });
  me.send = (s) => wireDown.push({ at: run.tick + down, m: JSON.parse(s) });
  run.begin(); clearInterval(run.timer); // we drive the clock
  const start = wireDown.shift().m;
  const link = { send: (type, data) => wireUp.push({ at: run.tick + up, data }) };
  const o = new OnlineSumo(start, me.id, link);
  const truth = [], ackAt = new Map(), predicted = new Map(), drawn = [];
  for (let n = 1; n <= seconds * TICK_HZ; n++) {
    while (wireDown[0] && wireDown[0].at <= n) o.onMessage(wireDown.shift().m);
    o.update(H, plan(n, o));
    if (o.base && !o.results) predicted.set(o.seq, { x: o.own.x, z: o.own.z, out: o.own.out });
    while (wireUp[0]?.at <= n) run.input(me, wireUp.shift().data);
    poke(run, o.myId); t = run.startAt + (n * 1000) / TICK_HZ + 0.5; run.advance();
    const c = run.A.cars[o.myId]; truth[run.tick] = { x: c.x, z: c.z, out: c.out, phase: run.A.phase };
    ackAt.set(run.seats[0].ack, run.tick);
    const d = o.A.cars[o.myId]; drawn.push({ n, x: d.x, z: d.z });
  }
  // prediction error: your car as predicted right after input s, against the server's car right after it used input s
  const err = []; for (const [s, p] of predicted) { const k = ackAt.get(s), q = truth[k]; if (q && !q.out && !p.out && q.phase === 'play') err.push(Math.hypot(p.x - q.x, p.z - q.z)); }
  return { run, o, err, truth, drawn };
}
const circle = (n) => ({ throttle: 1, steer: 0.35 + 0.3 * Math.sin(n / 200), dash: n % 400 === 0 });

test('prediction with 200 ms round trip, nobody near you: your car is where the server will put it', () => {
  // a lone player gets one bot: here it is switched off and kept on the far side of the ring
  const away = (run, me) => { const b = run.A.cars[0], c = run.A.cars[me], d = Math.hypot(c.x, c.z) || 1; b.isBot = false; Object.assign(b, { x: -c.x / d * (run.A.R - 2), z: -c.z / d * (run.A.R - 2), vx: 0, vz: 0, v: 0 }); };
  const r = rig({ bots: 0, seconds: 12, poke: away, plan: (n) => ({ throttle: n % 600 < 300 ? 1 : 0.4, steer: 0.55 + 0.25 * Math.sin(n / 90), dash: n % 500 === 0 }), options: { size: 'large', shrink: false } });
  assert.ok(r.err.length > 500, `samples ${r.err.length}, out ${r.o.own.out}`);
  assert.ok(pct(r.err, 0.5) < 0.01, `median ${pct(r.err, 0.5)}`);
  assert.ok(pct(r.err, 0.99) < 0.05, `99th ${pct(r.err, 0.99)}`);
});

test('prediction with 200 ms round trip among 3 hard bots: mostly exact, contact errors stay small and are smoothed', () => {
  const r = rig({ bots: 3, seconds: 30, plan: circle, options: { difficulty: 'hard' } });
  const med = pct(r.err, 0.5), p90 = pct(r.err, 0.9);
  console.log(`  prediction error: median ${(med * 100).toFixed(1)} cm, 90th ${(p90 * 100).toFixed(1)} cm, 99th ${(pct(r.err, 0.99) * 100).toFixed(1)} cm, n=${r.err.length}; jumps ${r.o.jumps}`);
  assert.ok(med < 0.05, `median ${med}`);
  assert.ok(p90 < 0.6, `90th ${p90}`);
  // the drawn car never teleports by more than a snap-over between frames unless the server reset it (a new round)
  let hops = 0; for (let i = 1; i < r.drawn.length; i++) if (Math.hypot(r.drawn[i].x - r.drawn[i - 1].x, r.drawn[i].z - r.drawn[i - 1].z) > 0.5) hops++;
  assert.ok(hops <= r.run.A.round + 2, `hops ${hops}`);
});

test('a full online match from the client side: snapshots end in "done" and the results arrive', () => {
  const r = rig({ bots: 2, seconds: 400, plan: () => ({ throttle: 0, steer: 0 }), options: { size: 'small', rounds: 1 } });
  assert.ok(r.o.results, 'results'); assert.equal(r.o.A.phase, 'done'); assert.notEqual(r.o.A.champion, null);
  assert.equal(r.o.results.rows.length, 3);
});
