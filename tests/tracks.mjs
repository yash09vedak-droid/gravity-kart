// The six tracks: shape, safety (they never overlap themselves), bots can race them, and the lobby choice reaches the race.
import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { startServer } from '../server/app.js';
import { trackFor, createRace, stepRace, TUNE_DEFAULT as T } from '../shared/core.js';
import { TRACKS, TRACK_COUNT } from '../shared/tracks.js';

const H = 1 / 120;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('seventeen tracks with sensible size, sharpness and no self-overlap', () => {
  assert.equal(TRACK_COUNT, 17);
  const want = [[1100, 1400], [3000, 3600], [1100, 1400], [1600, 2000], [1400, 1900], [1950, 2300], [1950, 2300], [4050, 4200], [7050, 7200], [5050, 5200], [8050, 8200], [12050, 12200], [2000, 2100], [10050, 10200], [10050, 10200], [8050, 8200], [5600, 5750]]; // length ranges, m
  const minR = [20, 45, 14, Infinity, 25, 18, 15, 16, 16, Infinity, Infinity, Infinity, 30, Infinity, Infinity, Infinity, 20];
  TRACKS.forEach((t, id) => {
    const tr = trackFor(id);
    assert.equal(tr, trackFor(id), 'built once and shared');
    assert.ok(tr.len > want[id][0] && tr.len < want[id][1], `${t.name} length ${tr.len | 0}`);
    let mk = 0; for (let i = 0; i < tr.n; i++) mk = Math.max(mk, Math.abs(tr.kap[i]));
    assert.ok(1 / mk >= minR[id], `${t.name} tightest radius ${(1 / mk).toFixed(1)}`);
    if (id) { // track 0 is the original and keeps its own layout
      let md = 1e9; for (let i = 0; i < tr.n; i += 3) for (let j = i + 80; j < tr.n; j += 3) md = Math.min(md, Math.hypot(tr.px[i] - tr.px[j], tr.pz[i] - tr.pz[j]));
      assert.ok(md > 20, `${t.name} comes within ${md.toFixed(0)} m of itself`);
    }
    const onRamp = (i) => tr.jumps.some((j) => i >= j - 8 && i < j); // a jump's take-off ramp rises
    for (let i = 0; i < tr.n; i++) assert.ok(tr.grade[i] > 0 || onRamp(i), `${t.name} always runs downhill, apart from jump ramps`);
    assert.ok(t.snow ? tr.jumps.length === 5 : t.launch || t.jumps === 0 ? tr.jumps.length === 0 : tr.jumps.length >= 1 && tr.jumps.length <= Math.max(3, Math.ceil(tr.len / 400)), `${t.name}: ${tr.jumps.length} jumps`);
  });
  assert.equal(trackFor(99), trackFor(0), 'an unknown id falls back to the first track');
});

test('Straight Drop is straight, with sudden changes of slope', () => {
  const tr = trackFor(3);
  for (let i = 0; i < tr.n; i++) assert.ok(Math.abs(tr.kap[i]) < 1e-6 && Math.abs(tr.bank[i]) < 1e-6);
  let jump = 0; for (let i = 1; i < tr.n; i++) jump = Math.max(jump, Math.abs(tr.grade[i] - tr.grade[i - 1]));
  assert.ok(jump > 0.005, `steepest change of grade per metre ${jump.toFixed(4)}`);
});

test('bots finish every track, in a race-sized time, without piling up falls', () => {
  TRACKS.forEach((t, id) => {
    const tr = trackFor(id), race = createRace(tr, T, 7, { humans: 1, seed: 7 }), inputs = new Map();
    let time = 0;
    while (time < Math.max(240, tr.len / 9) && !race.karts.filter((k) => k.isBot).every((k) => k.finished)) { inputs.set(7, { steer: 0, brake: 0, tuck: 1, assist: true }); stepRace(race, tr, T, H, inputs); time += H; }
    const bots = race.karts.filter((k) => k.isBot);
    assert.ok(bots.every((k) => k.finished), `${t.name}: all bots finish`);
    const falls = bots.reduce((a, k) => a + k.falls, 0);
    assert.ok(falls <= (id === 5 ? 24 : Math.max(12, Math.round(tr.fin / 300))), `${t.name}: ${falls} falls`);
    const first = Math.min(...bots.map((k) => k.finishTime));
    assert.ok(first > 55 && first < Math.max(id === 5 ? 220 : 170, tr.fin / 13 + 40), `${t.name}: winner in ${first.toFixed(0)} s`);
  });
});

async function client(srv, name) {
  const ws = new WebSocket(`ws://localhost:${srv.port}/ws`), log = [];
  ws.on('message', (d) => log.push(JSON.parse(d)));
  await new Promise((res, rej) => { ws.once('open', res); ws.once('error', rej); });
  const c = { ws, send: async (t, data = {}) => { ws.send(JSON.stringify({ ...data, t })); await wait(40); }, last: (t) => log.filter((m) => m.t === t).at(-1) };
  await c.send('hello', { name, color: 0, device: 'pc', token: '' });
  return c;
}

test('the host picks the track; others cannot; bad ids are ignored; the start message carries it', async () => {
  const srv = await startServer({ port: 0 });
  try {
    const a = await client(srv, 'Yash'), b = await client(srv, 'Viraj');
    await a.send('create'); await b.send('join', { code: a.last('lobby').code });
    assert.equal(a.last('lobby').settings.track, 0);
    await b.send('settings', { track: 3 });
    assert.equal(a.last('lobby').settings.track, 0, 'only the host');
    await a.send('settings', { track: 99 }); assert.equal(a.last('lobby').settings.track, 0, 'out of range');
    await a.send('settings', { track: 'x' }); assert.equal(a.last('lobby').settings.track, 0);
    await a.send('settings', { track: 2 }); assert.equal(b.last('lobby').settings.track, 2);
    await b.send('ready', { on: true });
    await a.send('start', {});
    assert.equal(a.last('start').track, 2); assert.equal(b.last('start').track, 2);
  } finally { await srv.close(); }
});
