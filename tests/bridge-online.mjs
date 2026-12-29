// Online Bridge Basket Blast (v1.43.2): protocol, room rules, the server's BridgeRun, and the client's mirror of the match.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BridgeRun } from '../server/bridge.js';
import { Room } from '../server/room.js';
import { OnlineBridge } from '../client/bridge-net.js';
import { unpackBridgeIn, cleanBridge, BRIDGE_MAX, TICK_HZ, S2C, C2S } from '../shared/protocol.js';

const H = 1 / TICK_HZ;
const client = (id, color = id, page = 'bridge') => { const log = []; return { id, name: `P${id}`, color, char: id, device: 'pc', page, log, send: (s) => log.push(JSON.parse(s)) }; };
function manual({ humans = 2, bots = 1, options = { length: 'short', difficulty: 'normal' } } = {}) {
  let t = 1000, done = 0;
  const clients = Array.from({ length: humans }, (_, i) => client(i + 1, i));
  const run = new BridgeRun({ players: clients, bots, options, now: () => t, onDone: () => done++, seed: 5 });
  run.begin();
  return { run, clients, done: () => done, tickTo(n) { t = run.startAt + (n * 1000) / TICK_HZ + 0.5; while (!run.done && run.tick < n) run.advance(); }, stop: () => run.stop() };
}
// a person who runs when it is their turn and aims at the bridge when it is not
const drive = (run, c) => { const id = run.seats.find((s) => s.client === c).id; return run.B.runner.id === id ? { f: 1, r: 1, s: 0 } : { y: 0.3, p: 1, u: 1 }; };

test('protocol: Bridge inputs are cleaned, options are cleaned', () => {
  assert.deepEqual(unpackBridgeIn({ f: 5, r: 1, s: -9, j: 3 }), { fwd: 1, run: true, steer: -1, jc: 3, yaw: null, pitch: null, pull: false, q: null, taunt: false, ms: 0, mx: 0, aim: 0 });
  assert.deepEqual(unpackBridgeIn({ f: 'x', j: -1, y: 0.5, p: 1.1, u: 1 }), { fwd: 0, run: false, steer: 0, jc: null, yaw: 0.5, pitch: 1.1, pull: true, q: null, taunt: false, ms: 0, mx: 0, aim: 0 });
  const w = unpackBridgeIn({ m: [3, -0.5], a: -4, j: 2, t: 1 }); assert.deepEqual([w.ms, w.mx, w.aim, w.jc, w.taunt], [1, -0.5, -1, 2, true], 'v1.67.7: Wrecking Run attacker input');
  assert.deepEqual(cleanBridge(), { length: 'short', difficulty: 'normal', course: 'bridge' });
  assert.deepEqual(cleanBridge({ length: 'long', difficulty: 'nope', course: 'wreck' }, { difficulty: 'hard' }), { length: 'long', difficulty: 'hard', course: 'wreck' });
});

test('room: Bridge rooms and kart rooms are separate, six players at most, host sets options', () => {
  const room = new Room('ABCD', { now: () => 0 }); room.settings.game = 'bridge';
  const a = client(1, 0), kartPage = client(99, 7, 'main');
  assert.equal(room.add(a), null);
  assert.match(room.add(kartPage), /Bridge/);
  for (let i = 2; i <= BRIDGE_MAX; i++) assert.equal(room.add(client(i, i - 1)), null);
  assert.match(room.add(client(77, 7)), /full/);
  assert.equal(room.botCount, 0);
  assert.equal(room.setSettings(a, { game: 'kart' }), 'That game is played from its own page.');
  assert.equal(room.setSettings(a, { bridge: { length: 'long', difficulty: 'hard' } }), null);
  assert.deepEqual(room.settings.bridge, { length: 'long', difficulty: 'hard', course: 'bridge' });
  const kartRoom = new Room('WXYZ', { now: () => 0 }); const k = client(5, 0, 'main'); kartRoom.add(k);
  assert.match(kartRoom.add(client(6, 1, 'bridge')), /kart games/);
  assert.match(kartRoom.setSettings(k, { game: 'bridge' }), /own page/);
});

test('a whole match: every player runs once, scores add up, results arrive, a bot fills the empty seat', () => {
  const m = manual(); const [a, b] = m.clients;
  for (let n = 1; n <= 120 * 400 && !m.run.done; n++) { m.run.input(a, drive(m.run, a)); m.run.input(b, drive(m.run, b)); m.tickTo(n); }
  assert.ok(m.run.done, 'the match ended');
  assert.equal(m.done(), 1);
  const res = a.log.find((x) => x.t === S2C.RESULTS); assert.ok(res, 'results sent');
  assert.equal(res.rows.length, 3); assert.ok(res.champion >= 0);
  assert.equal(a.log.filter((x) => x.t === S2C.EV && x.type === 'round').length, 2, 'three rounds = two round changes');
  assert.ok(res.rows.every((r) => r.run), 'every player had a run');
  const snaps = a.log.filter((x) => x.t === S2C.SNAP); assert.ok(snaps.length > 100);
  assert.ok(m.run.roster.filter((r) => r.bot).length === 1);
});

test('a snapshot goes out before a round-change event, so the client finds the new state', () => {
  const m = manual({ humans: 1, bots: 2 }); const a = m.clients[0];
  for (let n = 1; n <= 120 * 400 && !m.run.done; n++) { m.run.input(a, drive(m.run, a)); m.tickTo(n); if (a.log.some((x) => x.type === 'round')) break; }
  const i = a.log.findIndex((x) => x.t === S2C.EV && x.type === 'round');
  assert.ok(i > 0); assert.equal(a.log[i - 1].t, S2C.SNAP); assert.equal(a.log[i - 1].rd, 2); assert.equal(a.log[i].tick, a.log[i - 1].tick);
  m.stop();
});

test('two quick jump presses make a jump and a dive; a tap between two ticks is never lost', () => {
  const m = manual({ humans: 2, bots: 0 }); const [a, b] = m.clients; const ev = [];
  const runner = m.run.B.runner.id, who = runner === 0 ? a : b;
  m.tickTo(120 * 5 + 30); // past the intro and the countdown
  who.log.length = 0;
  m.run.input(who, { f: 1, r: 1, s: 0, j: 1 }); m.run.input(who, { f: 1, r: 1, s: 0, j: 2 }); // both arrive before the next tick
  m.tickTo(m.run.tick + 6 * 6);
  const types = who.log.filter((x) => x.t === S2C.EV).map((x) => x.type);
  assert.ok(types.includes('jump'), 'jump'); assert.ok(types.includes('dive'), 'dive');
  m.stop();
});

test('the client mirror follows the server: position, round changes, events in order, results', () => {
  const m = manual({ humans: 1, bots: 2 }); const a = m.clients[0];
  const start = a.log.find((x) => x.t === S2C.START); assert.ok(start); assert.equal(start.roster.length, 3); assert.equal(start.rounds, 3);
  const sent = []; const online = new OnlineBridge(start, 1, { send: (t, d) => sent.push([t, d]) });
  assert.equal(online.seat, 0);
  let fed = 0, seen = [], worst = 0, frames = 0, last = null;
  for (let n = 1; n <= 120 * 400 && !m.run.done; n++) {
    const inp = drive(m.run, a); m.run.input(a, inp); m.tickTo(n);
    if (n % 2) continue; // 60 fps
    while (fed < a.log.length) online.onMessage(a.log[fed++]);
    online.step(1 / 60, (evs) => seen.push(...evs.map((e) => e.type)));
    frames++;
    if (m.run.B.phase === 'play' && online.B.phase === 'play' && online.B.round === m.run.B.round && online.B.runner.fall <= 0 && m.run.B.runner.fall <= 0) { // (a fall restarts the runner at the checkpoint: skip those frames) // about 100 ms behind: within what a runner covers in that time
      const lag = Math.abs(online.B.runner.s - m.run.B.runner.s); worst = Math.max(worst, lag);
      assert.ok(Math.abs(online.B.t - m.run.B.t) < 0.5, 'the clock follows within half a second');
    }
  }
  while (fed < a.log.length) online.onMessage(a.log[fed++]);
  for (let i = 0; i < 60; i++) online.step(1 / 60, (evs) => seen.push(...evs.map((e) => e.type))); // the stream has stopped: the last events still arrive
  assert.ok(seen.includes('done'), 'the done event reaches the screen');
  assert.ok(frames > 1000);
  assert.ok(worst < 1.2, `the mirror stays close to the server (worst ${worst.toFixed(2)} m)`);
  assert.ok(Number.isFinite(online.B.t), 'the mirrored clock is a number');
  assert.equal(online.B.round, 3); assert.ok(online.results, 'results arrived'); assert.ok(online.B.champion >= 0);
  assert.equal(seen.filter((t) => t === 'round').length, 2); assert.ok(seen.includes('go')); assert.ok(seen.includes('fire'));
  assert.ok(seen.indexOf('go') < seen.indexOf('roundEnd'));
});

test('client sends input when it changes, counts jump presses, and repeats a heartbeat', () => {
  const sent = []; const o = new OnlineBridge({ roster: [{ id: 0, pid: 1, bot: false }, { id: 1, bot: true }], seed: 1, options: {}, rounds: 2 }, 1, { send: (t, d) => sent.push([t, d]) });
  o.sendInput({ fwd: 1, run: true, steer: 0, jump: false }, 0); assert.equal(sent.length, 1); assert.equal(sent[0][0], C2S.INPUT);
  o.sendInput({ fwd: 1, run: true, steer: 0, jump: false }, 20); assert.equal(sent.length, 1, 'unchanged: nothing sent');
  o.sendInput({ fwd: 1, run: true, steer: 1, jump: false }, 40); assert.equal(sent.length, 2, 'changed: sent');
  o.sendInput({ fwd: 1, run: true, steer: 1, jump: true }, 41); assert.equal(sent[2][1].j, 1, 'a jump press goes out at once');
  o.sendInput({ fwd: 1, run: true, steer: 1, jump: false }, 42); o.sendInput({ fwd: 1, run: true, steer: 1, jump: true }, 43); assert.equal(sent.at(-1)[1].j, 2);
  const n = sent.length; o.sendInput({ fwd: 1, run: true, steer: 1, jump: true }, 300); assert.equal(sent.length, n + 1, 'heartbeat');
  o.sendInput({ yaw: 0.25, pitch: 1.05, pull: true }, 600); assert.deepEqual({ y: sent.at(-1)[1].y, p: sent.at(-1)[1].p, u: sent.at(-1)[1].u }, { y: 0.25, p: 1.05, u: 1 });
});

test('a player who leaves mid-match is replaced by a bot and the match still finishes', () => {
  const m = manual({ humans: 2, bots: 1 }); const [a, b] = m.clients;
  m.tickTo(120 * 8); m.run.drop(b);
  assert.equal(m.run.B.players[1].isBot, true);
  for (let n = m.run.tick + 1; n <= 120 * 400 && !m.run.done; n++) { m.run.input(a, drive(m.run, a)); m.tickTo(n); }
  assert.ok(m.run.done); assert.equal(m.done(), 1);
  assert.ok(a.log.some((x) => x.t === S2C.RESULTS));
});

test('the round event never reaches the screen before the mirror has switched to the new round (v1.49.3: shooter left without a spot)', () => {
  let early = 0, total = 0;
  for (const fps of [30, 45, 60, 75, 144]) {
    const m = manual({ humans: 1, bots: 2 }); const a = m.clients[0];
    const start = a.log.find((x) => x.t === S2C.START);
    const online = new OnlineBridge(start, 1, { send: () => {} }); let fed = 0;
    const every = Math.max(1, Math.round(TICK_HZ / fps)); let seed = 12345; const jit = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return 0.2 + (seed / 0x7fffffff) * 1.6; }; // real frames are never exactly even
    const onEv = (evs) => { for (const e of evs) if (e.type === 'round') { total++; if (online.B.round !== e.round || online.B.runner.id !== e.runner) early++; } };
    for (let n = 1; n <= 120 * 400 && !m.run.done; n++) {
      m.run.input(a, drive(m.run, a)); m.tickTo(n);
      if (n % every) continue;
      while (fed < a.log.length) online.onMessage(a.log[fed++]);
      online.step((1 / fps) * jit(), onEv);
    }
    while (fed < a.log.length) online.onMessage(a.log[fed++]);
    for (let i = 0; i < 60; i++) online.step((1 / fps) * jit(), onEv);
  }
  assert.ok(total >= 10, `round events seen (${total})`);
  assert.equal(early, 0, `${early} of ${total} round events fired while the mirror still showed the old round`);
});

test('v1.67.7 Wrecking Run online: a whole match runs on the server, attackers move and grab, the client mirror follows it', () => {
  const m = manual({ humans: 2, bots: 1, options: { difficulty: 'normal', course: 'wreck' } }); const [a, b] = m.clients;
  assert.equal(m.run.B.kind, 'wreck');
  const online = new OnlineBridge(a.log.find((x) => x.t === S2C.START), a.id, { send() {} }); assert.equal(online.B.kind, 'wreck');
  let n = 1, moved = 0, sent = 0;
  const play = (c) => { const id = m.run.seats.find((s) => s.client === c).id; const r = m.run.B.runner.id === id;
    return r ? { f: 1, r: 1, s: 0, j: 0 } : { m: [1, 0], a: 0.3, j: Math.floor(n / 240) }; }; // attackers: run toward the finish, press every 2 s
  for (; n <= 120 * 600 && !m.run.done; n++) {
    m.run.input(a, play(a)); m.run.input(b, play(b)); m.tickTo(n);
    if (n === 120 * 8) { const me = m.run.B.attackers.find((x) => x.id !== m.run.B.runner.id && !m.run.B.players[x.id].isBot); if (me) moved = Math.abs(me.vs) + Math.abs(me.vx) + (me.state !== 'hold' ? 1 : 0); }
    while (sent < a.log.length) { online.onMessage(a.log[sent++]); } online.step(H, () => {});
  }
  assert.ok(m.run.done, 'the match ended'); assert.ok(moved > 0, 'a human attacker did something');
  const res = a.log.find((x) => x.t === S2C.RESULTS); assert.equal(res.course, 'wreck'); assert.equal(res.rows.length, 3);
  assert.ok(res.rows.every((r) => r.run), 'every player had a run');
  const snap = a.log.filter((x) => x.t === S2C.SNAP).at(-1); assert.ok(snap.w && snap.a.length === 2 && snap.wb.length === m.run.B.wballs.length);
  assert.equal(online.B.round, m.run.B.round, 'the mirror reached the last round'); assert.equal(online.B.attackers.length, 2);
  for (const x of online.B.wballs) assert.ok(Array.isArray(x.p) && x.p.length === 3 && ['free', 'held', 'swing', 'up'].includes(x.state));
});

// v1.67.8: my own runner / attacker is predicted. A slow line (150 ms each way): it moves on my screen at once, and ends where the server says.
function laggy(course) {
  const m = manual({ humans: 1, bots: 2, options: { length: 'short', difficulty: 'easy', course } }), a = m.clients[0], LAG = 150;
  clearInterval(m.run.timer); // ticks are driven by hand here, on the test's clock
  let now = 0, seen = 0; const up = [], down = [];
  const online = new OnlineBridge(a.log.find((x) => x.t === S2C.START), a.id, { send: (t, data) => up.push({ at: now + LAG, data }) });
  return { m, online, frame(inp, dt = 1 / 60) {
    now += dt * 1000;
    while (up.length && up[0].at <= now) m.run.input(a, up.shift().data);
    m.tickTo(Math.floor(now / (1000 / TICK_HZ)));
    while (seen < a.log.length) down.push({ at: now + LAG, m: a.log[seen++] });
    while (down.length && down[0].at <= now) online.onMessage(down.shift().m);
    online.step(dt, () => {}, inp); online.sendInput(inp, now);
  } };
}
test('v1.67.8 prediction: my runner reacts at once on a 300 ms round trip and settles where the server has it', () => {
  const L = laggy('bridge'), { m, online } = L; let i = 0;
  while (!(m.run.B.phase === 'play' && online.B.phase === 'play') && i++ < 120 * 20) L.frame(null);
  // the runner is a bot unless I am it: make me the runner for this test by waiting for my round
  let guard = 0; while (m.run.B.runner.id !== online.seat && guard++ < 60 * 200) L.frame({ fwd: 0, run: false, steer: 0, jump: false });
  while (!(online.B.phase === 'play' && online.B.runner.id === online.seat && m.run.B.phase === 'play') && guard++ < 60 * 200) L.frame({ fwd: 0, run: false, steer: 0, jump: false });
  assert.equal(online.B.runner.id, online.seat, 'my turn to run');
  for (let f = 0; f < 30; f++) L.frame({ fwd: 0, run: false, steer: 0, jump: false });
  const s0 = online.B.runner.s; L.frame({ fwd: 1, run: true, steer: 0, jump: false }); L.frame({ fwd: 1, run: true, steer: 0, jump: false }); L.frame({ fwd: 1, run: true, steer: 0, jump: false });
  assert.ok(online.B.runner.vs > 0.3, `moving after 3 frames (50 ms): vs ${online.B.runner.vs.toFixed(2)}`); assert.ok(m.run.B.runner.vs < 0.01, 'while the server has not heard yet');
  for (let f = 0; f < 60; f++) L.frame({ fwd: 1, run: true, steer: f < 10 ? 0.4 : 0, jump: f === 20 }); // a little sideways and a hop, staying on the deck
  for (let f = 0; f < 120; f++) L.frame({ fwd: 0, run: false, steer: 0, jump: false });
  const R = m.run.B.runner, me = online.B.runner;
  assert.ok(me.s > s0 + 3, `it ran: ${s0.toFixed(1)} -> ${me.s.toFixed(1)} server ${R.s.toFixed(1)} fall ${R.fall} ph ${m.run.B.phase}`);
  assert.ok(Math.hypot(me.s - R.s, me.x - R.x) < 0.25, `settled on the server's spot: ${(me.s - R.s).toFixed(2)}, ${(me.x - R.x).toFixed(2)}`);
});
test('v1.67.8 prediction: my Wrecking Run attacker moves at once and settles where the server has it', () => {
  const L = laggy('wreck'), { m, online } = L; let g = 0;
  const stand = { ms: 0, mx: 0, act: false, aim: 0 };
  while (!(online.B.phase === 'play' && online.B.attackers.some((x) => x.id === online.seat) && m.run.B.attackers.some((x) => x.id === online.seat)) && g++ < 60 * 200) L.frame(online.B.runner?.id === online.seat ? { fwd: 1, run: true, steer: 0, jump: false } : stand);
  const meA = () => online.B.attackers.find((x) => x.id === online.seat), srv = () => m.run.B.attackers.find((x) => x.id === online.seat);
  assert.ok(meA(), 'I am an attacker');
  L.frame({ ...stand, act: true }); for (let f = 0; f < 60; f++) L.frame(stand); // I start holding a ball: let it go first
  assert.equal(meA().state, 'walk');
  const p0 = { s: meA().s, x: meA().x }, dir = meA().side > 0 ? -1 : 1; // step toward the path (along x), short, so I stay on the platform
  L.frame({ ms: 0.5, mx: 0, act: false, aim: 0 }); L.frame({ ms: 0.5, mx: 0, act: false, aim: 0 }); L.frame({ ms: 0.5, mx: 0, act: false, aim: 0 });
  assert.ok(Math.abs(meA().vs) > 0.3, `moving after 3 frames: vs ${meA().vs.toFixed(2)} state ${meA().state} pred ${!!online.pred} ph ${online.B.phase} snaps ${online.snaps.length}`);
  for (let f = 0; f < 6; f++) L.frame({ ms: 0.5, mx: 0, act: false, aim: 0 });
  for (let f = 0; f < 120; f++) L.frame(stand);
  if (srv().state === 'walk' && meA().state === 'walk') assert.ok(Math.hypot(meA().s - srv().s, meA().x - srv().x) < 0.25, `settled: ${(meA().s - srv().s).toFixed(2)}, ${(meA().x - srv().x).toFixed(2)}`);
  assert.ok(Math.hypot(meA().s - p0.s, meA().x - p0.x) > 0.1 || meA().state !== 'walk', 'it moved'); void dir;
});
test('v1.85.0 online on a slow line (300 ms round trip): pressing jump at the platform\'s edge really lands on the bridge, on the server too', () => {
  for (const press of [4.75, 4.45, 4.2]) {
    const L = laggy('wreck'), { m, online } = L, stand = { ms: 0, mx: 0, act: false, aim: 0 }; let g = 0;
    while (!(online.B.phase === 'play' && online.B.attackers.some((x) => x.id === online.seat) && m.run.B.attackers.some((x) => x.id === online.seat)) && g++ < 60 * 200) L.frame(online.B.runner?.id === online.seat ? { fwd: 1, run: true, steer: 0, jump: false } : stand);
    const meA = () => online.B.attackers.find((x) => x.id === online.seat), srv = () => m.run.B.attackers.find((x) => x.id === online.seat), S = m.run.B.cfg;
    L.frame({ ...stand, act: true }); for (let f = 0; f < 70; f++) L.frame(stand); assert.equal(meA().state, 'walk'); const side = meA().side; let held = 0;
    for (let f = 0; f < 110; f++) { const near = Math.abs(meA().x) < press; if (near) held++; L.frame({ ms: 0, mx: -side, act: near && held < 12, aim: 0 }); }
    for (let f = 0; f < 40; f++) L.frame(stand); for (const q of [srv(), meA()]) assert.ok(q.state === 'walk' && Math.abs(q.y - S.DECK) < 0.05, `pressed at ${press}: ${q.state} x ${q.x.toFixed(2)} y ${q.y.toFixed(2)}`);
    for (let f = 0; f < 10; f++) L.frame({ ...stand, tease: 5 }); assert.ok(m.clients[0].log.length); for (let f = 0; f < 30; f++) L.frame(stand); assert.ok(m.clients[0].log.some((e) => e.t === S2C.EV && e.type === 'tease' && e.n === 5), 'the tease goes out to everyone');
  }
});
