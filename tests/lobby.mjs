import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { startServer } from '../server/app.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function withServer(fn, opts) {
  const srv = await startServer({ port: 0, ...opts });
  try { await fn(srv); } finally { await srv.close(); }
}

// A test client that remembers the last message of each type
async function client(srv, name, { color = 0, device = 'pc' } = {}) {
  const ws = new WebSocket(`ws://localhost:${srv.port}/ws`);
  const log = [];
  ws.on('message', (d) => log.push(JSON.parse(d)));
  await new Promise((res, rej) => { ws.once('open', res); ws.once('error', rej); });
  const c = {
    ws,
    async send(t, data = {}) { ws.send(JSON.stringify({ ...data, t })); await wait(40); },
    last: (t) => log.filter((m) => m.t === t).at(-1),
    err: () => c.last('err')?.msg,
    get lobby() { return c.last('lobby'); },
    get id() { return c.last('welcome').you; },
    async close() { ws.close(); await wait(60); },
  };
  await c.send('hello', { name, color, device, token: '' });
  return c;
}
const names = (c) => c.lobby.players.map((p) => p.name);

test('two clients see each other; a wrong code gets an error', () => withServer(async (srv) => {
  const a = await client(srv, 'Yash'), b = await client(srv, 'Viraj'), c = await client(srv, 'Puru');
  await a.send('create');
  const code = a.lobby.code;
  assert.match(code, /^[A-HJ-NP-Z]{4}$/);
  await b.send('join', { code: code.toLowerCase() });
  assert.deepEqual(names(a), ['Yash', 'Viraj']);
  assert.deepEqual(b.lobby, a.lobby);
  await c.send('join', { code: code === 'ZZZZ' ? 'YYYY' : 'ZZZZ' });
  assert.match(c.err(), /has closed, or the code is wrong/);
  assert.equal(c.lobby, undefined);
}));

test('room holds 8; colours stay unique; bots fill only empty seats', () => withServer(async (srv) => {
  const host = await client(srv, 'P1', { color: 3 });
  await host.send('create');
  const { code } = host.lobby;
  assert.equal(host.lobby.settings.bots, 5);
  await host.send('settings', { bots: 7 });
  const all = [host];
  for (let i = 2; i <= 8; i++) { const p = await client(srv, `P${i}`, { color: 3 }); await p.send('join', { code }); all.push(p); }
  assert.equal(host.lobby.players.length, 8);
  assert.equal(new Set(host.lobby.players.map((p) => p.color)).size, 8);
  assert.equal(host.lobby.settings.bots, 0);
  const ninth = await client(srv, 'P9');
  await ninth.send('join', { code });
  assert.match(ninth.err(), /full/);
  await all[1].close();
  assert.equal(host.lobby.settings.bots, 1);
}));

test('name and colour can change in the lobby, but not to a taken colour', () => withServer(async (srv) => {
  const a = await client(srv, 'A', { color: 1 }), b = await client(srv, 'B', { color: 2 });
  await a.send('create'); await b.send('join', { code: a.lobby.code });
  await b.send('hello', { name: '  A very long nickname  ', color: 5 });
  assert.equal(a.lobby.players[1].name, 'A very long nickname');
  assert.equal(a.lobby.players[1].color, 5);
  await b.send('hello', { name: 'B', color: 1 });
  assert.match(b.err(), /colour/);
  assert.equal(a.lobby.players[1].color, 5);
}));

test('only the host sets up and starts, and start waits for ready', () => withServer(async (srv) => {
  const a = await client(srv, 'A'), b = await client(srv, 'B');
  await a.send('create'); await b.send('join', { code: a.lobby.code });
  await b.send('settings', { bots: 1 });
  assert.match(b.err(), /Only the host/);
  await b.send('start');
  assert.match(b.err(), /Only the host/);
  await a.send('start');
  assert.match(a.err(), /Waiting for: B/);
  await b.send('ready', { on: true });
  await a.send('settings', { bots: 99, tune: { slope: 50, grip: 'x' } });
  assert.equal(b.lobby.settings.bots, 6);
  assert.equal(b.lobby.settings.tune.slope, 2.2);
  assert.equal(b.lobby.settings.tune.grip, 1);
  await a.send('start');
  for (let i = 0; i < 20 && !b.last('start'); i++) await new Promise((r) => setTimeout(r, 25)); // the first race builds its track (about 50 ms): wait for it instead of guessing
  assert.equal(b.last('start').karts.length, 8);
}));

test('device rule is enforced on join and cannot lock out someone already in', () => withServer(async (srv) => {
  const a = await client(srv, 'A', { device: 'phone' }), b = await client(srv, 'B', { device: 'pc' });
  await a.send('create'); const { code } = a.lobby;
  await a.send('settings', { deviceRule: 'phones' });
  await b.send('join', { code });
  assert.match(b.err(), /phones only/);
  await a.send('settings', { deviceRule: 'mixed' });
  await b.send('join', { code });
  await a.send('settings', { deviceRule: 'phones' });
  assert.match(a.err(), /B is on a PC/);
  assert.equal(a.lobby.settings.deviceRule, 'mixed');
}));

test('host passes to the next player, on leave or disconnect', () => withServer(async (srv) => {
  const a = await client(srv, 'A'), b = await client(srv, 'B'), c = await client(srv, 'C');
  await a.send('create'); const { code } = a.lobby;
  await b.send('join', { code }); await c.send('join', { code });
  await a.send('leave');
  assert.equal(c.lobby.host, b.id);
  await b.close();
  assert.equal(c.lobby.host, c.id);
  assert.deepEqual(names(c), ['C']);
}));

test('an empty room survives briefly, then goes', () => withServer(async (srv) => {
  const a = await client(srv, 'A');
  await a.send('create'); const { code } = a.lobby;
  await a.close();
  const back = await client(srv, 'A');
  await back.send('join', { code });
  assert.equal(back.lobby.host, back.id);
  await back.close(); await wait(300);
  assert.equal(srv.rooms.size, 0);
}, { emptyRoomMs: 200 }));

test('junk messages are ignored, ping answers', () => withServer(async (srv) => {
  const a = await client(srv, 'A');
  for (const junk of ['nonsense', 'null', '[1]', '{"t":5}']) a.ws.send(junk);
  await a.send('ready', { on: true });
  assert.match(a.err(), /not in a room/);
  await a.send('ping', { ping: 123 });
  assert.equal(a.last('pong').ping, 123);
}));

test('the host can remove a player; others cannot; the removed player cannot rejoin that room', () => withServer(async (srv) => {
  const a = await client(srv, 'Host'), b = await client(srv, 'Guest', { color: 1 }), c = await client(srv, 'Third', { color: 2 });
  await a.send('create'); const code = a.lobby.code;
  await b.send('join', { code }); await c.send('join', { code });
  assert.equal(a.lobby.players.length, 3);
  await b.send('kick', { id: c.id }); assert.match(b.err(), /Only the host/);
  await a.send('kick', { id: a.id }); assert.match(a.err(), /cannot remove yourself/);
  await a.send('kick', { id: 999 }); assert.match(a.err(), /not in the room/);
  await a.send('kick', { id: b.id });
  assert.ok(b.last('kicked'), 'the removed player is told');
  assert.deepEqual(a.lobby.players.map((p) => p.name), ['Host', 'Third']);
  assert.deepEqual(c.lobby.players.map((p) => p.name), ['Host', 'Third']);
  await b.send('ready', { on: true }); assert.match(b.err(), /not in a room/);
  await b.send('join', { code }); assert.match(b.err(), /removed you/);
  assert.equal(a.lobby.players.length, 2);
  await a.send('ready', { on: true }); // nothing breaks for the rest
}));

test('nobody can be removed during a race', () => withServer(async (srv) => {
  const a = await client(srv, 'Host'), b = await client(srv, 'Guest', { color: 1 });
  await a.send('create'); await b.send('join', { code: a.lobby.code }); await b.send('ready', { on: true });
  await a.send('start', {}); await wait(100);
  assert.ok(a.last('start'), 'race is on');
  await a.send('kick', { id: b.id }); assert.match(a.err(), /race is over/);
  assert.ok(!b.last('kicked'));
}));
