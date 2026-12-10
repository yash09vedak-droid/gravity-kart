import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from '../server/app.js';
import { RaceRun } from '../server/race.js';
import { connect, OnlineRace, Predictor, GO_TICK, SNAP_OVER } from '../client/net.js';
import { buildTrack, createRace, stepRace, predictKart, botControl, packKart, TUNE_DEFAULT } from '../shared/core.js';
import { C2S, SNAP_EVERY, clockNow, packInput, unpackInput, tickTime } from '../shared/protocol.js';

const H = 1 / 120, tr = buildTrack();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (cond, ms, what) => { const end = Date.now() + ms; while (!cond()) { assert.ok(Date.now() < end, `timed out: ${what}`); await wait(10); } };

function pilot(kartOf, skill = 0.9) {
  const o = {}, o2 = {};
  return () => {
    const g = { ...kartOf(), skill, noMistake: true, offset: 0.3, hot: 0, panic: 0 };
    botControl(g, tr, TUNE_DEFAULT, o, o2, 0);
    return { steer: Math.max(-0.7, Math.min(0.7, g.steer)), brake: g.brake, tuck: g.tuck, assist: true };
  };
}
const wire = (i) => unpackInput(packInput(1, i), i.assist).input;

test('predicting a lone kart gives exactly what the server computes', () => {
  const server = createRace(tr, TUNE_DEFAULT, 0, { humans: 1, seed: 1 });
  const mine = { ...server.karts[0] }, o = {}, drive = pilot(() => server.karts[0]);
  for (let n = 1; n <= 120 * 40; n++) {
    const input = wire(drive());
    stepRace(server, tr, TUNE_DEFAULT, H, new Map([[0, input]]));
    if (n >= GO_TICK) { if (n === GO_TICK) mine.v = 3.5; predictKart(mine, tr, TUNE_DEFAULT, H, input, o); }
    for (const key of ['s', 'd', 'v', 'psi', 'steer', 'tip']) assert.equal(mine[key], server.karts[0][key], `${key} at tick ${n}`);
  }
  assert.ok(mine.s > 300);
});

test('prediction never starts a fall by itself', () => {
  const k = { ...createRace(tr, TUNE_DEFAULT, 0, { humans: 1, seed: 1 }).karts[0], s: 100, v: 24 }, o = {};
  let top = 0;
  for (let i = 0; i < 360; i++) { k.v = 24; k.d = 0; k.psi = 0; predictKart(k, tr, TUNE_DEFAULT, H, { steer: 1, brake: 1, tuck: 0, assist: false }, o); top = Math.max(top, k.tip); } // a hand-brake drift
  assert.equal(k.falls, 0); assert.equal(k.fallen, 0); assert.ok(top > 0.9);
});

// A server race and one predicting client, joined by a fixed delay counted in ticks
function link(delay, { bots = 0, seconds = 12, poke = () => {} } = {}) {
  let t = 1000;
  const up = [], down = [];
  const client = { id: 1, name: 'P', color: 0, send: (s) => { const m = JSON.parse(s); if (m.t === 'snap') down.push({ at: run.race.tick + delay, m }); } };
  const run = new RaceRun({ players: [client], bots, tune: TUNE_DEFAULT, now: () => t, seed: 1 });
  const own = new Predictor({ ...run.race.karts[bots] }, TUNE_DEFAULT);
  const drive = pilot(() => own.kart), drawn = { ...own.kart }, log = [];
  let sent = 0;
  for (let n = 1; n <= seconds * 120; n++) {
    const input = wire(drive());
    own.push(++sent, input); up.push({ at: n + delay, raw: packInput(sent, input) });
    while (up[0]?.at <= n) run.input(client, { i: [up.shift().raw], a: 1 });
    poke(run, n, own);
    t = tickTime(run.startAt, n) + 0.5; run.advance();
    let got = false;
    while (down[0]?.at <= n) { const { m } = down.shift(); own.reconcile(m.k[bots], m.tick, m.ack); got = true; }
    own.draw(H, drawn); log.push({ n, got, last: own.last, jumps: own.jumps, off: Math.hypot(own.off.s, own.off.d), s: drawn.s, v: drawn.v });
  }
  return { run, own, log, drawn };
}

test('with 150 ms each way and nobody around, corrections stay at rounding size', (t) => {
  const { own, log } = link(18);
  const after = log.filter((e) => e.n > GO_TICK + 120);
  const worst = Math.max(...after.map((e) => e.off));
  t.diagnostic(`worst smoothing offset ${(worst * 100).toFixed(1)} cm`);
  assert.ok(worst < 0.05); assert.equal(own.jumps, 0);
});

test('a bump is smoothed away within 150 ms; a big error and a fall jump at once', () => {
  const at = 900;
  const bump = link(14, { poke: (run, n) => { if (n === at) run.race.karts[0].d += 0.6; } });
  const hit = bump.log.find((e) => e.n > at && e.got && e.last > 0.3);
  assert.ok(hit, 'the bump reached the client');
  assert.equal(bump.own.jumps, 0);
  assert.ok(hit.off > 0.3, 'not applied as a jump');
  assert.ok(bump.log[hit.n - 1 + 18].off < 0.08 * hit.off, 'gone after 150 ms');
  const big = link(14, { poke: (run, n) => { if (n === at) run.race.karts[0].s += SNAP_OVER + 1; } });
  assert.equal(big.own.jumps, 1);
  const fall = link(14, { seconds: (at + 60) / 120, poke: (run, n) => { if (n === at) run.race.karts[0].fallen = 1.6; } });
  assert.ok(fall.drawn.fallen > 0); assert.equal(fall.own.jumps, 1);
});

// ---------- over a real WebSocket with a bad network ----------
async function player(srv, name, color) {
  const p = { online: null };
  p.link = await connect((m) => {
    if (m.t === 'welcome') p.id = m.you;
    else if (m.t === 'lobby') p.lobby = m;
    else if (m.t === 'start') p.online = new OnlineRace(m, p.id, p.link);
    else p.online?.onMessage(m);
  }, () => {}, { url: `ws://localhost:${srv.port}/ws` });
  p.link.send(C2S.HELLO, { name, color, device: 'pc', token: '' });
  await until(() => p.id !== undefined, 2000, 'welcome');
  return p;
}

for (const fps of [60, 30]) {
  test(`LAG_MS=120 JITTER_MS=40 at ${fps} fps: steering answers at once, the straight is smooth`, async (t) => {
    const srv = await startServer({ port: 0, lagMs: 120, jitterMs: 40 });
    try {
      const a = await player(srv, 'Yash', 0);
      a.link.send(C2S.CREATE); await until(() => a.lobby, 2000, 'create');
      a.link.send(C2S.SETTINGS, { bots: 0 });
      await wait(1200);
      a.link.send(C2S.START);
      await until(() => a.online, 3000, 'start');
      const o = a.online, kart = o.race.karts[o.myId];
      const drive = pilot(() => kart);
      let last = clockNow(), prev = null, probe = null, answer = null, worstStep = 0, worstOff = 0, goFrame = null;
      const t0 = last;
      while (clockNow() - t0 < 13000) {
        await wait(1000 / fps);
        const now = clockNow(), dt = (now - last) / 1000; last = now;
        const input = drive();
        const since = now - t0;
        if (since > 9000 && probe === null) probe = { steer: kart.steer, at: now };
        if (probe && now - probe.at < 400) input.steer = probe.steer > 0 ? -0.7 : 0.7; // a sudden steering change
        o.update(dt, input);
        if (probe && answer === null && Math.abs(kart.steer - probe.steer) > 0.05) answer = now - probe.at;
        if (!goFrame && kart.v > 0) goFrame = o.race.time;
        if (since > 5000 && since < 9000) { // on the way down, before the probe
          if (prev) worstStep = Math.max(worstStep, Math.abs(kart.s - prev.s - kart.v * dt));
          worstOff = Math.max(worstOff, Math.hypot(o.own.off.s, o.own.off.d));
          prev = { s: kart.s };
        }
      }
      const n = o.stats();
      t.diagnostic(`ping ${n.ping.toFixed(0)} ms, own kart ${n.ahead.toFixed(0)} ms ahead, steering answered in ${answer?.toFixed(0)} ms, GO at ${goFrame?.toFixed(3)} s, worst offset ${(worstOff * 100).toFixed(0)} cm, worst frame step error ${(worstStep * 100).toFixed(0)} cm, jumps ${n.jumps}`);
      assert.ok(answer < 100, 'steering waited for the server');
      assert.ok(Math.abs(goFrame) < 0.15, 'countdown and own kart disagree');
      assert.ok(worstOff < 0.5); assert.ok(worstStep < 0.25); assert.equal(n.jumps, 0);
      a.link.close();
    } finally { await srv.close(); }
  });
}
