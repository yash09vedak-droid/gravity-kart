// Other karts drawn at your kart's moment (chunk 4b). The harness joins a real RaceRun to a predicting client
// by a fixed delay counted in ticks, and records where the server really had every kart at every tick.
// "Error" is: where a kart is drawn at your moment, minus where the server has it at that same tick.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from '../server/app.js';
import { connect, OnlineRace, Interpolator, GO_TICK, EXTRAP_MAX } from '../client/net.js';
import { createRace, botControl, predictKart, TUNE_DEFAULT as T } from '../shared/core.js';
import { H, tr, pct, cm, wire, STRAIGHT, pilot, botBrain, rig, errors, sideways } from './lib/rig.js';
import { C2S, clockNow, packInput, unpackInput, tickTime } from '../shared/protocol.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (cond, ms, what) => { const end = Date.now() + ms; while (!cond()) { assert.ok(Date.now() < end, `timed out: ${what}`); await wait(10); } };

// Put the human karts at speed on the 100 m straight at the start of the track
const launch = (ids, at = GO_TICK + 2, speed = 20) => (run, n) => { if (n === at) for (const id of ids) Object.assign(run.race.karts[id], { s: 3, v: speed, psi: 0 }); };

// ---------- unit ----------
test('input null: the kart keeps its controls, even steer past 1; a real input gives what it always did', () => {
  const o = {}, k = { ...createRace(tr, T, 0, { seed: 1 }).karts[0], s: 100, v: 20, steer: 1.4, brake: 0.3, tuck: 1, assist: true };
  for (let i = 0; i < 120; i++) { k.d = 0; k.psi = 0; k.tip = 0; predictKart(k, tr, T, H, null, o); assert.equal(k.steer, 1.4); assert.equal(k.brake, 0.3); assert.equal(k.tuck, 1); }
  const a = { ...k, steer: 0, brake: 0, tuck: 0 }, b = { ...a };
  predictKart(a, tr, T, H, { steer: 1, brake: 0, tuck: 0, assist: false }, o); predictKart(b, tr, T, H, { steer: 1, brake: 0, tuck: 0, assist: false }, {});
  assert.deepEqual(a, b); assert.ok(a.steer > 0);
});

// ---------- accuracy ----------
test('others at your moment: error against the server, three delays, interpolation vs held controls vs bot brain', (t) => {
  let pass = null;
  for (const down of [9, 18, 30]) {
    const held = rig({ down, bots: 5, seconds: 58 }), brain = rig({ down, bots: 5, seconds: 58, brain: botBrain }); // the whole race, hairpins included
    const isBot = (id) => id < 5, human = (id) => id >= 5;
    const row = (label, r, mode, only) => { const e = errors(r, { mode, only }); return `${label} median ${cm(pct(e, 0.5))} p95 ${cm(pct(e, 0.95))}`; };
    t.diagnostic(`${down * 2 * 1000 / 120 | 0} ms round trip, horizon ${(held.log[GO_TICK + 300].own - held.log[GO_TICK + 300].snap) * 1000 / 120 | 0} ms: ` +
      `old view ${row('all', held, 'base')} | held ${row('all', held, 'ex')} | held bots ${row('', held, 'ex', isBot)} | brain bots ${row('', brain, 'ex', isBot)} | humans ${row('', held, 'ex', human)} (old ${row('', held, 'base', human)})`);
    if (down === 18) pass = { base: pct(errors(held, { mode: 'base' }), 0.95), ex: pct(errors(held), 0.95) };
  }
  assert.ok(pass.ex < 0.5, `held-control error p95 ${cm(pass.ex)}`);
  assert.ok(pass.ex * 5 <= pass.base, `only ${(pass.base / pass.ex).toFixed(1)}x better than the old view`);
});

// ---------- racing situations ----------
test('side by side on the straight: the kart beside you is drawn beside you', (t) => {
  for (const down of [9, 18, 30]) {
    const r = rig({ down, humans: 2, plan: [STRAIGHT, STRAIGHT], poke: launch([0, 1]) });
    const from = GO_TICK + 2 + 150, to = GO_TICK + 2 + 450, rows = r.log.filter((e) => e.n >= from && e.n <= to && e.own <= r.N);
    const level = Math.max(...rows.map((e) => Math.abs(r.truth[e.own][1].s - r.truth[e.own][0].s)));
    const gap = (pick) => Math.max(...rows.map((e) => Math.abs(pick(e) - e.mine.s)));
    const exGap = gap((e) => e.oth.find((k) => k.id === 1).s), baseGap = gap((e) => e.base.find((k) => k.id === 1).s);
    t.diagnostic(`${down * 2 * 1000 / 120 | 0} ms round trip: karts level on the server to ${cm(level)}; drawn gap in s: carried ${cm(exGap)}, old view ${cm(baseGap)}`);
    assert.ok(level < 0.2, 'the two karts really are level');
    if (down === 18) { assert.ok(exGap < 0.3, `gap ${cm(exGap)}`); assert.ok(baseGap > 2, 'the old view really is metres behind'); }
  }
});

test('sudden swerve of another kart: no jump, no wobble, settles within 250 ms', (t) => {
  const swerve = (n) => (n >= GO_TICK + 200 && n < GO_TICK + 248 ? { steer: 1, brake: 0, tuck: 0, assist: true } : STRAIGHT());
  const r = rig({ down: 18, humans: 2, plan: [STRAIGHT, swerve], poke: launch([0, 1]), seconds: 9 });
  const a = GO_TICK + 150, b = GO_TICK + 420, rows = r.log.filter((e) => e.n >= a && e.n <= b);
  const err = rows.map((e) => Math.hypot(e.oth.find((k) => k.id === 1).s - r.truth[e.own][1].s, e.oth.find((k) => k.id === 1).d - r.truth[e.own][1].d));
  const off = rows.map((e) => e.work.find((w) => w.id === 1).off), peak = Math.max(...off), at = off.indexOf(peak);
  const settled = off[Math.min(off.length - 1, at + 30)], step = sideways(r.log, 1, a, b);
  t.diagnostic(`peak error ${cm(Math.max(...err))}, peak smoothing offset ${cm(peak)}, ${cm(settled)} 250 ms later, worst sideways step per 1/60 s ${cm(step)}`);
  const seen = (e) => e.jumps + e.flips, moved = seen(r.log[b - 1]) - seen(r.log[a - 1]);
  assert.ok(peak > 0.02, 'the swerve was seen at all'); assert.equal(moved, 0, 'jumped during the swerve');
  assert.ok(settled < 0.1 * peak, 'still correcting 250 ms later'); assert.ok(step < 0.15, `sideways step ${cm(step)}`);
});

test('a bump pushes two other karts apart: both are corrected smoothly, one way, with no jump', (t) => {
  // two others run side by side, 1.1 m apart; the server pushes each 0.4 m outward (a bump the client could not know about)
  const hit = GO_TICK + 200;
  const poke = (run, n) => {
    if (n === GO_TICK + 2) { Object.assign(run.race.karts[0], { s: 25, v: 20, psi: 0 }); Object.assign(run.race.karts[1], { s: 3, d: 0.55, v: 20, psi: 0 }); Object.assign(run.race.karts[2], { s: 3, d: -0.55, v: 20, psi: 0 }); }
    if (n === hit) { run.race.karts[1].d += 0.4; run.race.karts[2].d -= 0.4; }
  };
  const r = rig({ down: 18, humans: 3, plan: [STRAIGHT, STRAIGHT, STRAIGHT], poke, seconds: 7 });
  const sep = (row) => Math.abs(row[1].d - row[2].d), drawnSep = (e) => Math.abs(e.oth.find((k) => k.id === 1).d - e.oth.find((k) => k.id === 2).d);
  const arrive = r.log.find((e) => e.got && e.snap >= hit), i = r.log.indexOf(arrive), win = r.log.slice(i, i + 90);
  const off = win.map((e) => Math.max(...e.work.filter((w) => w.id === 1 || w.id === 2).map((w) => w.off))), peak = Math.max(...off), at = off.indexOf(peak);
  const gaps = win.map(drawnSep), want = sep(r.truth[win.at(-1).own]), start = drawnSep(r.log[i - 1]);
  let back = 0; for (let j = 1; j < gaps.length; j++) back = Math.max(back, gaps[j - 1] - gaps[j]);
  const jumped = r.log[i + 89].jumps + r.log[i + 89].flips - (r.log[i - 1].jumps + r.log[i - 1].flips);
  t.diagnostic(`push at server tick ${hit}, seen at tick ${arrive.n}; drawn separation ${start.toFixed(2)} m -> ${gaps[6].toFixed(2)} m one snapshot later -> ${gaps.at(-1).toFixed(2)} m (server ${want.toFixed(2)} m); peak smoothing offset ${cm(peak)}, ${cm(off[Math.min(off.length - 1, at + 30)])} 250 ms later; worst step back ${back.toFixed(3)} m; jumps ${jumped}`);
  assert.equal(jumped, 0); assert.ok(peak > 0.3, 'the push was seen at all');
  assert.ok(gaps[6] - start > 0.2, 'not moving apart within one snapshot'); assert.ok(back < 0.01, 'moved back together on the way');
  assert.ok(off[Math.min(off.length - 1, at + 30)] < 0.1 * peak, 'still correcting 250 ms later'); assert.ok(Math.abs(gaps.at(-1) - want) < 0.05);
});

// ---------- edge cases ----------
test('GO: everybody starts on the same tick as you and nobody drifts off the grid', () => {
  const r = rig({ down: 18, humans: 2, bots: 2, plan: [STRAIGHT, STRAIGHT], seconds: 8 });
  const me = r.me, beside = me + 1, first = (pick) => r.log.find((e) => pick(e) > 0)?.own; // the tick of your kart's moment
  const mineGo = first((e) => e.mine.v);
  assert.ok(Math.abs(mineGo - GO_TICK) <= 1, `own kart starts at its tick ${mineGo}`);
  for (const id of [0, 1, beside]) assert.equal(first((e) => e.oth.find((k) => k.id === id).v), mineGo, `kart ${id} starts with yours`);
  const rows = r.log.filter((x) => x.own >= GO_TICK && x.own <= GO_TICK + 120);
  assert.ok(rows.length > 100);
  const g0 = r.run.roster[beside].s - r.run.roster[me].s; // the grid is random, so the two may start on different rows
  for (const e of rows) {
    const gap = e.oth.find((k) => k.id === beside).s - e.mine.s - g0;
    assert.ok(Math.abs(gap) < 0.2, `gap ${gap.toFixed(2)} m at your tick ${e.own}`);
  }
});

test('falls: the client never starts one; the server\'s arrives as one jump; ghost follows', (t) => {
  // the other kart forces its steering (a hand-brake drift, v1.47) at 24 m/s from the left side of the road: the balance meter climbs for about a second
  const hard = () => ({ steer: 1, brake: 1, tuck: 0, assist: false });
  const poke = (run, n) => { if (n === GO_TICK + 2) { Object.assign(run.race.karts[0], { s: 20, v: 24, psi: 0 }); Object.assign(run.race.karts[1], { s: 3, d: -3.2, v: 24, psi: 0, steer: 1.8, tip: 0.5 }); } };
  const r = rig({ down: 18, humans: 2, plan: [STRAIGHT, hard], poke, seconds: 10 });
  const fallTick = r.truth.findIndex((row) => row && row[1].fallen > 0);
  assert.ok(fallTick > 0, 'the server tipped the kart over');
  const arrive = r.log.find((e) => e.got && e.snap >= fallTick), i = r.log.indexOf(arrive);
  assert.ok(r.log.slice(0, i).every((e) => e.oth.find((k) => k.id === 1).fallen === 0), 'the client started a fall by itself');
  assert.ok(arrive.oth.find((k) => k.id === 1).fallen > 0, 'the fall did not show up with its snapshot');
  const ghostAt = r.truth.findIndex((row) => row && row[1].ghost > 0), seen = r.log.slice(ghostAt + 1, ghostAt + 60).find((e) => e.oth.find((k) => k.id === 1).ghost > 0);
  t.diagnostic(`server fall at tick ${fallTick}, drawn at tick ${arrive.n}; server ghost at ${ghostAt}, drawn at ${seen?.n}; falls seen ${r.ex.flips}`);
  assert.ok(seen && seen.n - ghostAt <= r.log[i].own - fallTick + 12 + 60, 'ghost never appeared');
  assert.equal(r.log.at(-1).jumps - r.log[GO_TICK + 60].jumps, 0, 'a fall is not a position jump'); // after the launch teleport has been seen
  assert.ok(r.ex.flips >= 1 && r.ex.flips <= 2, `${r.ex.flips} falls seen`);
});

test('no news for a second: others wait at the limit, then catch up in one go', (t) => {
  const A = GO_TICK + 300;
  const r = rig({ down: 18, humans: 2, plan: [STRAIGHT, STRAIGHT], poke: launch([0, 1]), seconds: 9, stall: (n) => n >= A && n < A + 120 });
  const reach = Math.max(...r.log.map((e) => e.ex - e.snap));
  const held = r.log.filter((e) => e.n >= A + 90 && e.n < A + 118), sMax = Math.max(...held.map((e) => e.oth.find((k) => k.id === 1).s)), sMin = Math.min(...held.map((e) => e.oth.find((k) => k.id === 1).s));
  const after = r.log.filter((e) => e.n >= A + 120 + 60 && e.own <= r.N), late = Math.max(...after.map((e) => Math.hypot(e.oth.find((k) => k.id === 1).s - r.truth[e.own][1].s, e.oth.find((k) => k.id === 1).d - r.truth[e.own][1].d)));
  const wait = r.log.find((e) => e.n === A + 119);
  t.diagnostic(`most ticks past the newest snapshot ${reach} (limit ${EXTRAP_MAX}); moved ${cm(sMax - sMin)} while waiting; own kart ${wait.own - wait.ex} ticks ahead of them at the end; ${r.log.at(-1).jumps - r.log[A - 61].jumps} jump(s); error ${cm(late)} one second after`);
  assert.ok(reach <= EXTRAP_MAX); assert.ok(sMax - sMin < 0.5, 'others kept running away'); assert.ok(wait.own - wait.ex > 20);
  assert.equal(r.log.at(-1).jumps - r.log[A - 61].jumps, 1, 'one jump to catch up, however many snapshots arrived at once'); assert.ok(late < 0.3);
});

test('finish: others never leave the track or declare a finish; they coast to a stop', () => {
  const near = (run, n) => { if (n === GO_TICK + 2) Object.assign(run.race.karts[1], { s: tr.len - 70, v: 20, psi: 0, d: 0 }); };
  const r = rig({ down: 18, humans: 2, plan: [STRAIGHT, STRAIGHT], poke: near, seconds: 8 });
  const done = r.truth.findIndex((row) => row && row[1].finished);
  assert.ok(done > 0, 'the server saw the kart finish');
  for (const e of r.log) {
    const k = e.oth.find((x) => x.id === 1), w = e.work.find((x) => x.id === 1);
    assert.ok(k.s <= tr.len - 1 + 1e-6, `drawn past the end at tick ${e.n}`);
    assert.equal(w.finished, w.flag, `finished flag differs from the last snapshot at tick ${e.n}`);
  }
  const last = r.log.at(-1).oth.find((x) => x.id === 1);
  assert.ok(last.v < 0.05 && last.s > tr.len - 45, 'came to a stop after the line');
  assert.equal(r.run.race.order[0].id, 1);
});

// ---------- the switch ----------
test('"behind" mode is the v1.6 view exactly', () => {
  let now = 5000;
  const link = { clock: { now: () => now, serverNow: () => now, offset: 0, rtt: 0 }, send() {} };
  const start = { startAt: 5000 + 3000, tune: T, karts: [{ id: 0, name: 'A', color: 0, bot: true, pid: null }, { id: 1, name: 'B', color: 1, bot: false, pid: 7 }] };
  const o = new OnlineRace(start, 7, link), ref = new Interpolator();
  o.others = 'behind';
  const pack = (id, s) => [id, s, 1, 0, 20, 0, 0, 0, 0, 0, 0, 0, 0];
  let tick = 0;
  for (let f = 0; f < 240; f++) {
    now += 1000 / 60;
    while (tickTime(start.startAt, tick + 6) <= now - 80) { tick += 6; const k = [pack(0, 40 + tick * 0.2), pack(1, 30 + tick * 0.2)]; o.onMessage({ t: 'snap', tick, ack: -1, k }); ref.push(tickTime(start.startAt, tick), k, now); }
    o.update(1 / 60, STRAIGHT());
    const v = ref.sample(now);
    if (v && f > 30) assert.equal(o.race.karts[0].s, v.k[0][1]);
  }
  assert.ok(o.race.karts[0].s > 40);
});

// ---------- over a real WebSocket ----------
async function player(srv, others) {
  const p = { online: null };
  p.link = await connect((m) => {
    if (m.t === 'welcome') p.id = m.you;
    else if (m.t === 'lobby') p.lobby = m;
    else if (m.t === 'start') { p.online = new OnlineRace(m, p.id, p.link); p.online.others = others; }
    else p.online?.onMessage(m);
  }, () => {}, { url: `ws://localhost:${srv.port}/ws` });
  p.link.send(C2S.HELLO, { name: 'Yash', color: 0, device: 'pc', token: '' });
  await until(() => p.id !== undefined, 2000, 'welcome');
  return p;
}
// One person alone against bots for `ms`, steering like a bot, at 60 fps. Returns what the overlay would show.
async function race(srv, others, bots, ms) {
  const a = await player(srv, others);
  a.link.send(C2S.CREATE); await until(() => a.lobby, 2000, 'create');
  a.link.send(C2S.SETTINGS, { bots });
  await wait(1200);
  a.link.send(C2S.START); await until(() => a.online, 3000, 'start');
  const o = a.online, kart = o.race.karts[o.myId], drive = pilot(() => kart);
  const gaps = [], steps = [], prev = new Map(); let last = clockNow(), flights = 0;
  const t0 = last;
  while (clockNow() - t0 < ms) {
    await wait(1000 / 60);
    const now = clockNow(), dt = (now - last) / 1000; last = now;
    o.update(dt, drive());
    if (now - t0 < 6000) continue; // 3 s countdown and a few seconds of racing first
    gaps.push(o.stats().gap); flights++;
    for (const k of o.race.karts) {
      if (k.id === o.myId) continue;
      const p = prev.get(k.id); if (p) steps.push(Math.abs(k.s - p - k.v * dt));
      prev.set(k.id, k.s);
    }
  }
  const stats = o.stats();
  a.link.close();
  return { gaps, steps, stats, flights };
}

test('LAG_MS=120 JITTER_MS=40, three bots: the gap is gone, no wobble, no jumps', async (t) => {
  const srv = await startServer({ port: 0, lagMs: 120, jitterMs: 40 });
  try {
    const r = await race(srv, 'ahead', 3, 16000);
    const gap = pct(r.gaps.map(Math.abs), 0.95), step = pct(r.steps, 0.999), worst = Math.max(...r.steps);
    t.diagnostic(`ping ${r.stats.ping.toFixed(0)} ms; others older than you: p95 ${gap.toFixed(0)} ms (was about 375); others run ${r.stats.horizon.toFixed(0)} ms past the newest snapshot; frame step error p99.9 ${cm(step)}, worst ${cm(worst)}; others jumps ${r.stats.oJumps}, falls ${r.stats.oFlips}; ${r.flights} frames`);
    assert.ok(gap < 30); assert.ok(worst < 0.25, `worst frame step ${cm(worst)}`); assert.ok(r.stats.oJumps <= 1);
  } finally { await srv.close(); }
});

test('without lag, "behind" shows the v1.6 gap and "ahead" shows none', async (t) => {
  const srv = await startServer({ port: 0 });
  try {
    const behind = await race(srv, 'behind', 3, 10000), ahead = await race(srv, 'ahead', 3, 10000);
    const med = (r) => pct(r.gaps, 0.5);
    t.diagnostic(`gap behind ${med(behind).toFixed(0)} ms (v1.6 table: 114 ms), ahead ${med(ahead).toFixed(0)} ms`);
    assert.ok(med(behind) > 85 && med(behind) < 150); assert.ok(Math.abs(med(ahead)) < 10);
  } finally { await srv.close(); }
});
