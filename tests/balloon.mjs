// Water balloon mode: throw and hit rules, the steering penalty, prediction while splashed, room and server wiring.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RaceRun } from '../server/race.js';
import { Room } from '../server/room.js';
import { GO_TICK } from '../client/net.js';
import { startBalloons, stepBalloons, RELOAD } from '../shared/balloons.js';
import { buildTrack, createRace, applyInput, makeKart, packKart, unpackKart, DAZE_TIME, TUNE_DEFAULT as T } from '../shared/core.js';
import { packInput, unpackInput, tickTime, parse, S2C } from '../shared/protocol.js';
import { H, tr, rig, STRAIGHT } from './lib/rig.js';

const throwIn = { steer: 0, brake: 0, tuck: 0, assist: true, throw: 1 }, idle = { steer: 0, brake: 0, tuck: 0, assist: true, throw: 0 };
// Two humans on the track: kart 0 behind (s 20), kart 1 ahead of it by `gap` metres, both at 20 m/s
function pair(gap = 12, dd = 0) {
  const race = createRace(tr, T, 0, { humans: 2, seed: 1 }); startBalloons(race); race.time = 5; race.started = true;
  Object.assign(race.karts[0], { s: 20, d: 0, v: 20 }); Object.assign(race.karts[1], { s: 20 + gap, d: dd, v: 20 });
  return race;
}
const run = (race, seconds, inputOf = () => idle) => {
  const events = [];
  for (let n = 0; n < seconds * 120; n++) {
    for (const k of race.karts) { k.s += k.v * H; if (k.daze > 0) k.daze = Math.max(0, k.daze - H); } // karts just coast; only the balloon rules are under test
    const inputs = new Map(race.karts.map((k) => [k.id, inputOf(n, k.id)]));
    events.push(...stepBalloons(race, tr, H, inputs));
  }
  return events;
};

test('a throw at the kart ahead hits it, splashes it for DAZE_TIME, and uses up the balloon', () => {
  const race = pair(12);
  const ev = run(race, 1.5, (n, id) => (id === 0 && n === 3 ? throwIn : idle));
  assert.deepEqual(ev.map((e) => e.type), ['throw', 'hit']);
  assert.equal(ev[1].id, 1); assert.equal(ev[1].by, 0);
  assert.ok(race.karts[1].daze > 0 && race.karts[1].daze <= DAZE_TIME);
  assert.equal(race.karts[0].balloon, 0); assert.equal(race.karts[1].balloon, 1);
  assert.equal(race.balloons.length, 0, 'the balloon is gone after the hit');
});

test('one press is one throw; the next balloon comes after RELOAD seconds', () => {
  const race = pair(60);
  const held = () => throwIn; // button never released
  const ev = run(race, 2, (n, id) => (id === 0 ? held() : idle));
  assert.equal(ev.filter((e) => e.type === 'throw').length, 1, 'holding the button throws once');
  const k = race.karts[0];
  run(race, RELOAD - 2 - 0.2, () => idle); assert.equal(k.balloon, 0, 'still reloading');
  run(race, 0.5, () => idle); assert.equal(k.balloon, 1, 'reloaded');
  const again = run(race, 0.1, (n, id) => (id === 0 ? throwIn : idle)); // the press is new: it was released in between
  assert.equal(again.filter((e) => e.type === 'throw').length, 1);
});

test('no hit on a kart that is too far, wide, behind, fallen, ghost or finished; the thrower never hits itself', () => {
  for (const [label, setup] of [
    ['too far ahead', (r) => { r.karts[1].s = r.karts[0].s + 70; }],
    ['wide of the shot', (r) => { r.karts[1].d = 3.9; r.karts[0].d = -3.9; }],
    ['fallen', (r) => { r.karts[1].fallen = 1; }],
    ['ghost', (r) => { r.karts[1].ghost = 3; }],
    ['finished', (r) => { r.karts[1].finished = true; }],
  ]) {
    const race = pair(12); setup(race);
    const ev = run(race, 2, (n, id) => (id === 0 && n === 3 ? throwIn : idle));
    assert.ok(!ev.some((e) => e.type === 'hit'), label);
  }
  const race = pair(12); race.karts[0].s = 60; race.karts[1].s = 40; // the other kart is behind
  const ev = run(race, 2, (n, id) => (id === 0 && n === 3 ? throwIn : idle));
  assert.ok(!ev.some((e) => e.type === 'hit'), 'behind');
  assert.ok(race.karts[0].daze === 0);
});

test('a balloon is endless: it keeps flying until it hits someone or the track ends', () => {
  const race = pair(60); race.karts[1].s = 0; // nobody to hit
  run(race, 0.05, (n, id) => (id === 0 ? throwIn : idle));
  assert.equal(race.balloons.length, 1);
  run(race, 6); assert.equal(race.balloons.length, 1, 'still flying after 6 s (the old limit was 2.4 s)');
  race.balloons[0].s = tr.len + 1; run(race, 0.05); assert.equal(race.balloons.length, 0, 'gone past the end of the track');
});

test('bots throw in balloon mode, and only there', () => {
  let thrown = 0;
  for (let seed = 1; seed <= 3; seed++) {
    const race = createRace(tr, T, 5, { humans: 1, seed }); startBalloons(race); race.time = 5; race.started = true;
    race.karts.forEach((k, i) => { k.s = 20 + i * 8; k.v = 20; k.d = 0; });
    thrown += run(race, 6).filter((e) => e.type === 'throw').length;
  }
  assert.ok(thrown >= 3, `bots threw ${thrown} times`);
});

test('splashed steering: wobbles and answers slowly for DAZE_TIME, normal again after, identical when not splashed', () => {
  const a = makeKart(0, 100, 0, false, 1), b = makeKart(1, 100, 0, false, 1);
  b.daze = DAZE_TIME;
  let wobble = 0, slow = 0;
  for (let i = 0; i < DAZE_TIME * 120 + 60; i++) {
    applyInput(a, { steer: 0, brake: 0, tuck: 0, assist: true }, H); applyInput(b, { steer: 0, brake: 0, tuck: 0, assist: true }, H);
    if (b.daze > 0) wobble = Math.max(wobble, Math.abs(b.steer));
    if (b.daze > 0) b.daze = Math.max(0, b.daze - H);
  }
  assert.equal(a.steer, 0); assert.ok(wobble > 0.12, `wobble ${wobble.toFixed(2)}`); assert.equal(b.steer, 0, 'back to straight when the splash is over');
  const c = makeKart(2, 100, 0, false, 1), d = makeKart(3, 100, 0, false, 1); d.daze = DAZE_TIME;
  for (let i = 0; i < 30; i++) { applyInput(c, { steer: 1, brake: 0, tuck: 0, assist: true }, H); applyInput(d, { steer: 1, brake: 0, tuck: 0, assist: true }, H); }
  assert.ok(d.steer < c.steer, 'a splashed kart turns in more slowly');
  for (const f of ['balloon', 'daze']) assert.ok(f in c, f);
});

test('packKart carries the balloon flag and the splash timer; old 13-field snapshots still read', () => {
  const k = makeKart(3, 50, 1, false, 1); k.balloon = 1; k.daze = 1.234;
  const out = unpackKart(JSON.parse(JSON.stringify(packKart(k))), makeKart(0, 0, 0, false, 1));
  assert.equal(out.balloon, 1); assert.ok(Math.abs(out.daze - 1.23) < 0.006);
  const old = packKart(makeKart(1, 5, 0, false, 1)).slice(0, 13);
  assert.equal(unpackKart(old, makeKart(0, 0, 0, false, 1)).daze, 0);
  const inp = unpackInput(packInput(7, { steer: 0.5, brake: 0, tuck: 0, throw: 1 }), true).input;
  assert.equal(inp.throw, 1); assert.equal(unpackInput([7, 0, 0, 0], true).input.throw, 0);
});

test('own kart prediction stays on the server while splashed, and the splash really moves the kart', (t) => {
  const hit = GO_TICK + 300, at = (run, n, daze) => { if (daze && n === hit) run.race.karts[run.race.karts.length - 1].daze = DAZE_TIME; };
  const clean = rig({ down: 18, humans: 1, seconds: 12 }), splashed = rig({ down: 18, humans: 1, seconds: 12, poke: (run, n) => at(run, n, true) });
  const rows = splashed.log.filter((e) => e.n >= hit && e.n <= hit + 360 && e.own <= splashed.N);
  const err = Math.max(...rows.map((e) => { const k = splashed.truth[e.own][splashed.me]; return Math.hypot(e.mine.s - k.s, e.mine.d - k.d); }));
  const moved = Math.max(...rows.map((e) => { const a = splashed.truth[e.own][splashed.me], b = clean.truth[e.own][clean.me]; return Math.hypot(a.s - b.s, a.d - b.d); }));
  t.diagnostic(`worst own-kart error during the splash ${(err * 100).toFixed(0)} cm; the splash moved the kart by up to ${(moved * 100).toFixed(0)} cm`);
  assert.ok(moved > 0.05, `the splash changed nothing (${moved.toFixed(3)} m)`);
  assert.ok(err < 0.5, `error ${err.toFixed(2)} m`);
});

// ---------- room and server ----------
function fakeRoom() {
  const mk = (id, name) => ({ id, name, color: id, device: 'pc', ready: false, send() {} });
  const room = new Room('ABCD'); const host = mk(1, 'Host'); room.add(host);
  return { room, host, guest: mk(2, 'Guest') };
}

test('only the host picks the mode, only known modes are accepted, and it reaches the lobby and the start message', () => {
  const { room, host, guest } = fakeRoom(); room.add(guest);
  assert.equal(room.settings.mode, 'basic');
  assert.ok(room.setSettings(guest, { mode: 'balloon' })); assert.equal(room.settings.mode, 'basic');
  room.setSettings(host, { mode: 'nonsense' }); assert.equal(room.settings.mode, 'basic');
  assert.equal(room.setSettings(host, { mode: 'balloon' }), null); assert.equal(parse(room.lobby()).settings.mode, 'balloon');
  guest.ready = true; const got = []; host.send = (s) => got.push(parse(s));
  assert.equal(room.start(host, {}), null);
  assert.equal(got.find((m) => m.t === S2C.START).mode, 'balloon');
  room.stop();
});

test('server round: a balloon thrown over the wire shows up in snapshots and splashes the target, basic mode ignores the button', () => {
  for (const mode of ['balloon', 'basic']) {
    let t = 1000; const out = [[], []];
    const clients = [0, 1].map((i) => ({ id: i + 1, name: `P${i}`, color: i, send: (s) => out[i].push(parse(s)) }));
    const rr = new RaceRun({ players: clients, bots: 0, tune: T, now: () => t, seed: 1, mode });
    rr.begin();
    for (let n = 1; n <= GO_TICK + 400; n++) {
      if (n === GO_TICK + 2) { Object.assign(rr.race.karts[0], { s: 20, d: 0, v: 20, psi: 0 }); Object.assign(rr.race.karts[1], { s: 32, d: 0.4, v: 20, psi: 0 }); }
      const inp = n >= GO_TICK + 10 && n < GO_TICK + 30 ? { ...STRAIGHT(), throw: 1 } : STRAIGHT();
      rr.input(clients[0], { i: [packInput(n, inp)], a: 1 }); rr.input(clients[1], { i: [packInput(n, STRAIGHT())], a: 1 });
      t = tickTime(rr.startAt, n) + 0.5; rr.advance();
    }
    const evs = out[0].filter((m) => m.t === S2C.EV).map((m) => m.type), snaps = out[1].filter((m) => m.t === S2C.SNAP);
    if (mode === 'balloon') {
      assert.ok(evs.includes('throw') && evs.includes('hit'), `events ${evs}`);
      assert.ok(snaps.some((m) => m.b && m.b.length === 1), 'a balloon was in a snapshot');
      assert.ok(snaps.some((m) => m.k[1][13] > 0), 'the target\'s splash timer reached the clients');
      assert.ok(snaps.some((m) => m.k[0][12] & 16), 'the thrower\'s balloon flag is in the snapshot');
    } else {
      assert.ok(!evs.includes('throw') && !evs.includes('hit')); assert.ok(snaps.every((m) => m.b === undefined));
    }
    rr.stop();
  }
});
