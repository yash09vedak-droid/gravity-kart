import { botKart } from '../shared/garage.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from '../server/app.js';
import { RaceRun, QUEUE_MAX, RESULTS_AFTER } from '../server/race.js';
import { delayLine } from '../server/lag.js';
import { connect, OnlineRace, Interpolator } from '../client/net.js';
import { buildTrack, botControl, TUNE_DEFAULT } from '../shared/core.js';
import { C2S, clockNow, packInput, tickTime } from '../shared/protocol.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (cond, ms, what) => { const end = Date.now() + ms; while (!cond()) { assert.ok(Date.now() < end, `timed out: ${what}`); await wait(10); } };

// A RaceRun driven by hand: no timer, a clock we move ourselves
function manual(humans = 1, bots = 0) {
  let t = 1000;
  const clients = Array.from({ length: humans }, (_, i) => { const log = []; return { id: i + 1, name: `P${i + 1}`, color: i, log, send: (s) => log.push(JSON.parse(s)) }; });
  let done = 0;
  const run = new RaceRun({ players: clients, bots, tune: TUNE_DEFAULT, now: () => t, onDone: () => done++, seed: 1 });
  return { run, clients, done: () => done, tickTo(n) { t = tickTime(run.startAt, n) + 0.5; while (!run.done && run.race.tick < n) run.advance(); } };
}
const full = (tick, steer = 0) => packInput(tick, { steer, brake: 0, tuck: 0 });

test('input queue: resends ignored, one per tick, empty repeats, long queue drops the oldest', () => {
  const m = manual();
  const [a] = m.clients, seat = m.run.seats[0];
  m.run.input(a, { i: [full(1, 0.1), full(2, 0.2)] });
  m.run.input(a, { i: [full(1, 0.1), full(2, 0.2), full(3, 0.3)] });
  assert.equal(seat.queue.length, 3);
  m.tickTo(1); assert.equal(seat.ack, 1);
  m.tickTo(3); assert.equal(seat.ack, 3); assert.equal(seat.input.steer, 0.3);
  m.tickTo(10); assert.equal(seat.input.steer, 0.3); assert.equal(seat.ack, 3);
  for (let t = 4; t <= 31; t += 3) m.run.input(a, { i: [full(t), full(t + 1), full(t + 2)] });
  assert.equal(seat.queue.length, QUEUE_MAX);
  assert.equal(seat.queue.at(-1).tick, 33);
  assert.equal(seat.queue[0].tick, 33 - QUEUE_MAX + 1);
  for (const junk of [{}, { i: 'x' }, { i: [null, [40], [41, 'a', 0, 0], [-1, 0, 0, 0]] }]) m.run.input(a, junk);
  assert.equal(seat.queue.at(-1).tick, 33);
  m.run.input(a, { i: [[50, 99, -5, 7]] });
  assert.deepEqual(seat.queue.at(-1).input, { steer: 1, brake: 0, tuck: 1, assist: false, throw: 0, boost: 0, respawn: 0, aim: 0, analog: false });
});

test('countdown holds the grid; snapshots go out at 20 Hz with the player ack', () => {
  const m = manual(2, 3);
  const [a] = m.clients;
  m.run.input(a, { i: [full(7)] });
  const grid = m.run.race.karts.map((k) => k.s);
  m.tickTo(360); assert.deepEqual(m.run.race.karts.map((k) => k.s), grid);
  m.tickTo(600); assert.ok(m.run.race.karts.every((k, i) => k.s > grid[i]));
  const snaps = a.log.filter((x) => x.t === 'snap');
  assert.equal(snaps.length, 100); // 5 s at 20 Hz
  assert.equal(snaps.at(-1).ack, 7);
  assert.equal(m.clients[1].log.filter((x) => x.t === 'snap').at(-1).ack, -1);
});

test('results come 10 s after the first human finishes; leavers do not hold the race up', () => {
  const m = manual(2);
  const [a, b] = m.clients;
  m.tickTo(480);
  m.run.race.karts[0].s = 2000; // past the finish line
  m.tickTo(481);
  const first = m.run.race.time;
  m.run.race.karts[1].v = 0;
  for (let n = 482; !m.run.done; n++) { m.run.race.karts[1].s = 100; m.tickTo(n); }
  assert.ok(Math.abs(m.run.race.time - first - RESULTS_AFTER) < 0.02);
  const rows = a.log.find((x) => x.t === 'results').rows;
  assert.deepEqual(rows.map((r) => [r.id, r.time === null]), [[0, false], [1, true]]);
  assert.equal(m.done(), 1);
  const solo = manual(2);
  solo.tickTo(400); solo.run.drop(solo.clients[1]);
  solo.run.race.karts[0].s = 2000; solo.tickTo(401);
  assert.ok(solo.run.done);
  assert.equal(solo.clients[1].log.some((x) => x.t === 'results'), false);
  const empty = manual(2);
  empty.run.drop(empty.clients[0]); empty.run.drop(empty.clients[1]);
  assert.ok(empty.run.done); assert.equal(empty.done(), 1);
});

test('interpolation blends position, follows arrival lag and never runs backwards', () => {
  const it = new Interpolator(), kart = (s) => [[0, s, 0, 0, 10, 0, 0, 0, 0, 0, 0, 0, 0]];
  let prev = -1;
  for (let now = 0; now <= 3000; now += 10) {
    if (now >= 200 && now % 50 === 0) it.push(now - 200, kart((now - 200) / 100), now); // 200 ms of lag
    const v = it.sample(now);
    if (!v) continue;
    assert.ok(v.k[0][1] >= prev); prev = v.k[0][1];
    if (now > 1000) { assert.equal(it.starved, false); assert.ok(Math.abs(v.k[0][1] - (now - 300) / 100) < 1e-6); }
  }
});

test('lag simulator delays and keeps order', async () => {
  const got = [], t0 = performance.now();
  const line = delayLine((x) => got.push([x, performance.now() - t0]), 60, 40);
  for (let i = 0; i < 50; i++) line(i);
  await wait(200);
  assert.deepEqual(got.map((g) => g[0]), [...Array(50).keys()]);
  assert.ok(got[0][1] >= 59 && got.at(-1)[1] < 150);
});

// ---------- two players over a real WebSocket ----------
async function player(srv, name, color, now) {
  const p = { log: [], online: null };
  p.link = await connect((m) => {
    p.log.push(m);
    if (m.t === 'welcome') p.id = m.you;
    else if (m.t === 'lobby') p.lobby = m;
    else if (m.t === 'start') p.online = new OnlineRace(m, p.id, p.link);
    else p.online?.onMessage(m);
  }, () => {}, { url: `ws://localhost:${srv.port}/ws`, now });
  p.link.send(C2S.HELLO, { name, color, device: 'pc', token: '' });
  await until(() => p.id !== undefined, 2000, 'welcome');
  return p;
}
async function room(srv, now) {
  const a = await player(srv, 'Yash', 0, now), b = await player(srv, 'Viraj', 1, now);
  a.link.send(C2S.CREATE); await until(() => a.lobby, 2000, 'create');
  b.link.send(C2S.JOIN, { code: a.lobby.code }); await until(() => b.lobby, 2000, 'join');
  b.link.send(C2S.READY, { on: true }); await until(() => a.lobby.players[1]?.ready, 2000, 'ready');
  return [a, b];
}
// Drives its own kart from what it sees on screen, with the bot's brain
function pilot(tr, p, skill) {
  const o = {}, o2 = {};
  return () => {
    const ghost = { ...p.online.race.karts[p.online.myId], skill, noMistake: true, offset: skill > 0.9 ? 0.5 : -0.5, hot: 0, panic: 0 };
    botControl(ghost, tr, TUNE_DEFAULT, o, o2, 0);
    return { steer: Math.max(-0.7, Math.min(0.7, ghost.steer)), brake: ghost.brake, tuck: ghost.tuck, assist: true };
  };
}
async function drive(players, now, cond, ms, each = () => {}) {
  const tr = buildTrack(), pilots = players.map((p, i) => pilot(tr, p, i ? 0.8 : 0.95));
  const end = Date.now() + ms; let last = now();
  while (!cond()) {
    assert.ok(Date.now() < end, 'race timed out');
    await wait(8);
    const t = now(), dt = Math.min(0.1, (t - last) / 1000); last = t;
    players.forEach((p, i) => p.online.update(dt, pilots[i]()));
    each();
  }
}

test('two players race to the finish and see the same order', async (t) => {
  const SPEED = 4, t0 = clockNow(), now = () => t0 + (clockNow() - t0) * SPEED; // one shared fast clock
  const srv = await startServer({ port: 0, now });
  try {
    const [a, b] = await room(srv, now);
    a.link.send(C2S.START, { tune: { slope: 1.4 } });
    await until(() => a.online && b.online, 2000, 'start');
    assert.equal(a.online.tune.slope, 1.4); // the host's tune travels with start
    assert.deepEqual([a.online.myId, b.online.myId], [5, 6]);
    const late = await player(srv, 'Late', 3, now);
    late.link.send(C2S.JOIN, { code: a.lobby.code });
    a.link.send(C2S.START);
    a.link.send(C2S.SETTINGS, { bots: 1 });
    await until(() => late.log.some((m) => m.t === 'err') && a.log.filter((m) => m.t === 'err').length === 2, 3000, 'mid-race refusals');
    assert.match(late.log.find((m) => m.t === 'err').msg, /mid-race/);
    await drive([a, b], now, () => a.online.results && b.online.results, 90000);
    assert.deepEqual(a.online.results, b.online.results);
    const order = a.online.results.map((r) => r.id);
    for (const p of [a, b]) {
      const finishes = p.log.filter((m) => m.t === 'ev' && m.type === 'finish').map((m) => m.id);
      assert.deepEqual(finishes, order.slice(0, finishes.length));
    }
    assert.ok(a.online.results.filter((r) => [5, 6].includes(r.id)).every((r) => r.time !== null), 'both humans finished');
    t.diagnostic(`order ${order.map((id) => a.online.race.karts[id].name).join(', ')}; winner ${a.online.results[0].time.toFixed(2)} s`);
    await until(() => a.lobby.players.every((p) => !p.ready), 2000, 'back in the lobby');
    for (const p of [a, b, late]) p.link.close();
  } finally { await srv.close(); }
});

for (const [lagMs, jitterMs] of [[100, 0], [120, 40]]) {
  test(`real time with LAG_MS=${lagMs} JITTER_MS=${jitterMs}: synced countdown, steady snapshots`, async (t) => {
    const srv = await startServer({ port: 0, lagMs, jitterMs });
    try {
      const [a, b] = await room(srv, clockNow);
      await wait(1200); // let the pings settle
      a.link.send(C2S.START);
      await until(() => a.online && b.online, 3000, 'start');
      const t0 = clockNow(), go = [], seen = [];
      let frames = 0, starved = 0, behind = 0, back = 0, lastS = -1;
      await drive([a, b], clockNow, () => clockNow() - t0 > 8000, 12000, () => {
        [a, b].forEach((p, i) => { if (!go[i] && p.online.race.time >= 0) go[i] = clockNow(); });
        if (clockNow() - t0 < 2000) return;
        frames++; if (a.online.interp.starved) starved++;
        behind += a.link.clock.serverNow() - a.online.interp.time;
        const s = a.online.race.karts[0].s; if (s < lastS - 0.01) back++; lastS = s;
        seen.push(a.online.tick - a.online.ack);
      });
      const rtt = a.link.clock.rtt, err = Math.abs(a.link.clock.offset);
      t.diagnostic(`ping ${rtt.toFixed(0)} ms, clock error ${err.toFixed(1)} ms, GO apart ${Math.abs(go[0] - go[1]).toFixed(0)} ms, karts drawn ${(behind / frames).toFixed(0)} ms in the past, starved ${starved}/${frames} frames, input to ack ${(seen.reduce((x, y) => x + y) / seen.length / 120 * 1000).toFixed(0)} ms`);
      assert.ok(rtt >= 2 * lagMs - 2);
      assert.ok(err < 5 + jitterMs / 2);
      assert.ok(Math.abs(go[0] - go[1]) < 20 + jitterMs);
      assert.ok(starved / frames < 0.02, 'ran out of snapshots');
      assert.equal(back, 0);
      for (const p of [a, b]) p.link.close();
    } finally { await srv.close(); }
  });
}

test('v1.67: a bought kart travels from HELLO to the lobby and the race roster; bots bring theirs', async () => {
  const srv = await startServer({ port: 0 });
  try {
    const [a, b] = await room(srv, clockNow);
    a.link.send(C2S.HELLO, { name: 'Yash', color: 0, kart: 'comet', device: 'pc' });
    b.link.send(C2S.HELLO, { name: 'Viraj', color: 1, kart: 'not-a-kart', device: 'pc' });
    await until(() => a.lobby.players[0].kart === 'comet' && b.lobby.players[1].kart === 'toy', 2000, 'karts in the lobby');
    a.link.send(C2S.START); await until(() => a.online && b.online, 2000, 'start');
    const K = b.online.race.karts;
    assert.equal(K[a.online.myId].kart, 'comet'); assert.equal(K[b.online.myId].kart, 'toy', 'an unknown kart becomes the toy kart');
    for (const k of K.slice(0, 5)) assert.equal(k.kart, botKart(k.name), 'bots: from their name');
    for (const p of [a, b]) p.link.close();
  } finally { await srv.close(); }
});
