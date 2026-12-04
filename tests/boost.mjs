// Boost: one press uses one boost for BOOST_TIME, speeds the kart up, and the client predicts it exactly like the server.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RaceRun } from '../server/race.js';
import { Room } from '../server/room.js';
import { GO_TICK } from '../client/net.js';
import { applyInput, stepKart, makeKart, packKart, unpackKart, BOOST_TIME, TUNE_DEFAULT as T } from '../shared/core.js';
import { packInput, unpackInput, tickTime, parse, S2C } from '../shared/protocol.js';
import { H, tr, rig, STRAIGHT } from './lib/rig.js';

const press = { steer: 0, brake: 0, tuck: 0, assist: true, boost: 1 }, free = { steer: 0, brake: 0, tuck: 0, assist: true, boost: 0 };
const tick = (k, input, o = {}) => { applyInput(k, input, H); if (k.boostT > 0) { /* timer runs in tickStatus in the real loop */ } return stepKart(k, tr, T, H, o); };
const runKart = (k, seconds, inputOf) => {
  for (let n = 0; n < seconds * 120; n++) { k.d = 0; k.psi = 0; tick(k, inputOf(n)); if (k.boostT > 0) k.boostT = Math.max(0, k.boostT - H); }
};

test('a press uses one boost; holding the button does not use another; none left means nothing happens', () => {
  const k = makeKart(0, 100, 0, false, 1); k.v = 15; k.boosts = 2;
  runKart(k, 0.5, () => press);
  assert.equal(k.boosts, 1); assert.ok(k.boostT > 0, 'boost running');
  runKart(k, BOOST_TIME + 0.5, () => press);
  assert.equal(k.boosts, 1, 'holding does not re-trigger');
  runKart(k, 0.1, () => free); runKart(k, 0.05, () => press);
  assert.equal(k.boosts, 0); assert.ok(k.boostT > 0);
  runKart(k, BOOST_TIME + 0.2, () => free); runKart(k, 0.1, () => press);
  assert.equal(k.boosts, 0); assert.equal(k.boostT, 0, 'no boosts left: nothing');
});

test('no second boost while one is running; a boost lasts BOOST_TIME and makes the kart faster than one without', () => {
  const a = makeKart(0, 100, 0, false, 1), b = makeKart(1, 100, 0, false, 1); a.v = b.v = 15; a.boosts = 3;
  let n = 0;
  const seen = [];
  for (n = 0; n < 3 * 120; n++) {
    const second = n === 30 || n === 31; // released and pressed again while the first boost runs
    const input = n < 10 ? press : n === 20 ? free : second ? press : free;
    a.d = b.d = a.psi = b.psi = 0;
    tick(a, n === 25 ? press : input); tick(b, free);
    if (a.boostT > 0) a.boostT = Math.max(0, a.boostT - H);
    seen.push(a.boostT);
  }
  assert.ok(a.boosts >= 1 && a.boosts <= 2, `boosts left ${a.boosts}`);
  assert.equal(a.boosts, 2, 'only the first press counted while the boost was running');
  assert.ok(a.v > b.v + 2, `boosted ${a.v.toFixed(1)} vs ${b.v.toFixed(1)} m/s`);
  assert.equal(seen.filter((x) => x > 0).length, Math.round(BOOST_TIME * 120) - 0, 'boost ran for BOOST_TIME');
});

test('packKart carries boosts, boost time and the held button', () => {
  const k = makeKart(2, 50, 0, false, 1); k.boosts = 7; k.boostT = 0.91; k.boostHeld = 1;
  const out = unpackKart(JSON.parse(JSON.stringify(packKart(k))), makeKart(0, 0, 0, false, 1));
  assert.equal(out.boosts, 7); assert.ok(Math.abs(out.boostT - 0.91) < 0.006); assert.equal(out.boostHeld, 1);
  assert.equal(unpackInput(packInput(3, { steer: 0, brake: 0, tuck: 0, boost: 1 }), true).input.boost, 1);
  assert.equal(unpackInput([3, 0, 0, 0, 0], true).input.boost, 0, 'older clients send no boost');
});

test('own kart prediction stays on the server through three boosts, with 300 ms of lag', (t) => {
  const at = [GO_TICK + 300, GO_TICK + 700, GO_TICK + 1000];
  const plan = (n) => ({ ...STRAIGHT(), boost: at.some((a) => n >= a && n < a + 4) ? 1 : 0 });
  const r = rig({ down: 18, humans: 1, seconds: 14, plan: [plan], poke: (run, n) => { if (n === 1) run.race.karts[run.race.karts.length - 1].boosts = 3; } });
  const clean = rig({ down: 18, humans: 1, seconds: 14, plan: [() => STRAIGHT()] });
  const rows = r.log.filter((e) => e.n >= GO_TICK + 200 && e.own <= r.N);
  const err = Math.max(...rows.map((e) => { const k = r.truth[e.own][r.me]; return Math.hypot(e.mine.s - k.s, e.mine.d - k.d); }));
  const gain = r.truth[r.N][r.me].s - clean.truth[r.N][clean.me].s;
  t.diagnostic(`worst own-kart error through three boosts ${(err * 100).toFixed(0)} cm; the boosts gained ${gain.toFixed(1)} m over 14 s`);
  assert.ok(gain > 5, `boosts gained ${gain.toFixed(1)} m`); assert.ok(err < 0.5, `error ${err.toFixed(2)} m`);
  assert.equal(r.truth[r.N][r.me].s > 0, true);
});

test('the host sets 0 to 10 boosts; other values are clamped; bots get none; it reaches the clients', () => {
  const mk = (id, name) => ({ id, name, color: id, device: 'pc', ready: false, send() {} });
  const room = new Room('ABCD'), host = mk(1, 'Host'), guest = mk(2, 'Guest'); room.add(host); room.add(guest);
  assert.equal(room.settings.boosts, 0);
  assert.ok(room.setSettings(guest, { boosts: 5 })); assert.equal(room.settings.boosts, 0);
  room.setSettings(host, { boosts: 4 }); assert.equal(room.settings.boosts, 4);
  room.setSettings(host, { boosts: 99 }); assert.equal(room.settings.boosts, 10);
  room.setSettings(host, { boosts: -3 }); assert.equal(room.settings.boosts, 0);
  room.setSettings(host, { boosts: 2.5 }); assert.equal(room.settings.boosts, 0, 'only whole numbers');
  room.setSettings(host, { boosts: 3 }); assert.equal(parse(room.lobby()).settings.boosts, 3);
  guest.ready = true; const got = []; host.send = (s) => got.push(parse(s));
  room.start(host, {});
  assert.equal(got.find((m) => m.t === S2C.START).boosts, 3);
  const karts = room.race.race.karts;
  assert.ok(karts.filter((k) => !k.isBot).every((k) => k.boosts === 3)); assert.ok(karts.filter((k) => k.isBot).every((k) => k.boosts === 0));
  room.stop();
});

test('over the wire: a boost press on the server gives the kart speed and the clients see the timer', () => {
  let t = 1000; const out = [];
  const clients = [{ id: 1, name: 'P', color: 0, send: (s) => out.push(parse(s)) }];
  const rr = new RaceRun({ players: clients, bots: 0, tune: T, now: () => t, seed: 1, boosts: 2 });
  rr.begin();
  for (let n = 1; n <= GO_TICK + 300; n++) {
    const inp = n >= GO_TICK + 100 && n < GO_TICK + 106 ? { ...STRAIGHT(), boost: 1 } : STRAIGHT();
    rr.input(clients[0], { i: [packInput(n, inp)], a: 1 });
    t = tickTime(rr.startAt, n) + 0.5; rr.advance();
  }
  const snaps = out.filter((m) => m.t === S2C.SNAP);
  assert.ok(snaps.some((m) => m.k[0][14] === 2) && snaps.some((m) => m.k[0][14] === 1 && m.k[0][15] > 0), 'boost count dropped and the timer was sent');
  rr.stop();
});
