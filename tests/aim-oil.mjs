// Aimed water balloons (straight flight, no homing, a sideways knock) and oil mode (slicks that take the grip away).
import test from 'node:test';
import assert from 'node:assert/strict';
import { startBalloons, stepBalloons, KICK } from '../shared/balloons.js';
import { startOil, stepOil, OIL_TIME } from '../shared/oil.js';
import { createRace, stepKart, packKart, unpackKart, makeKart, trackFor, TUNE_DEFAULT as T } from '../shared/core.js';
import { packInput, unpackInput, AIM_MAX } from '../shared/protocol.js';
import { RaceRun } from '../server/race.js';
import { H, tr } from './lib/rig.js';

const idle = { steer: 0, brake: 0, tuck: 0, assist: true, throw: 0 };
function pair(gap, dd) {
  const race = createRace(tr, T, 0, { humans: 2, seed: 1 }); startBalloons(race); race.time = 5; race.started = true;
  Object.assign(race.karts[0], { s: 20, d: 0, v: 20, psi: 0 }); Object.assign(race.karts[1], { s: 20 + gap, d: dd, v: 20, psi: 0 });
  return race;
}
function shoot(race, aim, seconds = 2) {
  const ev = [];
  for (let n = 0; n < seconds * 120; n++) {
    for (const k of race.karts) k.s += k.v * H;
    ev.push(...stepBalloons(race, tr, H, new Map([[0, n === 2 ? { ...idle, throw: 1, aim } : idle], [1, idle]])));
  }
  return ev;
}

test('aim is sent with the input and clamped', () => {
  assert.equal(unpackInput(packInput(5, { steer: 0, brake: 0, throw: 1, aim: 0.234 })).input.aim, 0.23);
  assert.equal(unpackInput(packInput(5, { steer: 0, brake: 0, aim: 3 })).input.aim, AIM_MAX);
  assert.equal(unpackInput([5, 0, 0, 0, 0, 0]).input.aim, 0, 'old clients: straight ahead');
});

test('no homing: a straight throw misses a kart 2.5 m to the side, a throw aimed at it hits', () => {
  const miss = shoot(pair(15, 2.5), 0);
  assert.ok(!miss.some((e) => e.type === 'hit'), 'straight throw misses');
  // balloon closes 26 m/s; 15 m gap -> ~0.6 s; needs 2.5 m sideways over that: atan(2.5 / 15) ~ 0.165
  const race = pair(15, 2.5), ev = shoot(race, 0.165);
  const hit = ev.find((e) => e.type === 'hit');
  assert.ok(hit, 'aimed throw hits'); assert.equal(hit.side, 1);
});

test('aiming too wide misses on the other side', () => {
  assert.ok(!shoot(pair(15, 0), 0.4).some((e) => e.type === 'hit'));
});

test('a hit knocks the kart off its line in the direction of the throw and slows it', () => {
  const race = pair(15, 2.5); shoot(race, 0.165);
  const k = race.karts[1];
  assert.ok(Math.abs(k.psi - KICK) < 1e-9, `heading ${k.psi}`);
  assert.ok(k.v < 20 && k.daze > 0);
});

test('balloons flying sideways carry their sideways speed in snapshots', () => {
  let snap; const run = new RaceRun({ players: [{ id: 1, name: 'P', color: 0, send: (m) => { snap = JSON.parse(m); } }], bots: 1, tune: T, mode: 'balloon', now: () => 0, seed: 1 });
  run.race.balloons.push({ id: 1, owner: 0, s: 50, d: 1, vs: 30, vd: -4.25, age: 0 });
  run.snapshot();
  assert.deepEqual(snap.b[0], [1, 50, 1, 30, 0, -4.25]);
});

// ---- oil
function oilRace() {
  const tr0 = trackFor(0), race = createRace(tr0, T, 0, { humans: 2, seed: 1 }); startOil(race, 3); race.time = 5; race.started = true;
  return { tr0, race };
}

test('dropping oil: one press, one pouch, slick behind the kart; empty pouches drop nothing', () => {
  const { tr0, race } = oilRace(); const k = race.karts[0]; Object.assign(k, { s: 100, d: 1 });
  const press = (n) => new Map([[0, { ...idle, throw: n }], [1, idle]]);
  let ev = []; for (let n = 0; n < 30; n++) ev.push(...stepOil(race, tr0, H, press(1)));
  assert.equal(ev.filter((e) => e.type === 'drop').length, 1); assert.equal(k.oils, 2);
  assert.ok(Math.abs(race.slicks[0].s - 97.8) < 1e-9 && race.slicks[0].d === 1);
  for (let i = 0; i < 4; i++) { stepOil(race, tr0, H, press(0)); stepOil(race, tr0, H, press(1)); }
  assert.equal(k.oils, 0); assert.equal(race.slicks.length, 3);
});

test('a kart rolling over a slick gets oiled; the dropper is safe at first; a flying kart is safe', () => {
  const { tr0, race } = oilRace(); const [a, b] = race.karts;
  race.slicks.push({ id: 1, owner: 0, s: 200, d: 0, age: 0 });
  Object.assign(a, { s: 200, d: 0 }); Object.assign(b, { s: 150, d: 0 });
  stepOil(race, tr0, H, new Map()); assert.equal(a.oil, 0, 'dropper just dropped it');
  Object.assign(b, { s: 200.5, d: 0.5, h: 1 }); stepOil(race, tr0, H, new Map()); assert.equal(b.oil, 0, 'flying over it');
  b.h = 0; const ev = stepOil(race, tr0, H, new Map()); assert.equal(b.oil, OIL_TIME); assert.equal(ev[0].type, 'oiled');
});

test('slicks dry up after OIL_LIFE', () => {
  const { tr0, race } = oilRace(); race.slicks.push({ id: 1, owner: 0, s: 200, d: 0, age: 29.99 });
  stepOil(race, tr0, 0.02, new Map()); assert.equal(race.slicks.length, 0);
});

test('on oil a kart cannot hold a bend: it slides out much wider than on clean road', () => {
  const tr0 = trackFor(0), O = {};
  // find the tightest bend and arrive at it fast, steering into it
  let iMax = 0; for (let i = 0; i < tr0.n; i++) if (Math.abs(tr0.kap[i]) > Math.abs(tr0.kap[iMax])) iMax = i;
  const sgn = Math.sign(tr0.kap[iMax]);
  const drift = (oiled) => {
    const k = makeKart(0, iMax - 15, 0, false, 1); k.v = 16; let maxD = 0;
    for (let n = 0; n < 120; n++) { k.steer = sgn * 0.9; if (oiled) k.oil = 0.5; stepKart(k, tr0, T, H, O); maxD = Math.max(maxD, Math.abs(k.d)); }
    return maxD;
  };
  const clean = drift(false), oily = drift(true);
  assert.ok(oily > clean * 1.4, `oil ${oily.toFixed(2)} m vs clean ${clean.toFixed(2)} m`);
});

test('oil state travels in snapshots', () => {
  const k = makeKart(1, 10, 0, false, 1); k.oil = 0.45; k.oils = 7;
  const u = unpackKart(JSON.parse(JSON.stringify(packKart(k))), makeKart(0, 0, 0, false, 1));
  assert.equal(u.oil, 0.45); assert.equal(u.oils, 7);
});

test('an oil race runs to the end with bots dropping oil and nothing breaking', () => {
  let drops = 0, oiled = 0;
  const run = new RaceRun({ players: [{ id: 1, name: 'P', color: 0, send: (m) => { const e = JSON.parse(m); if (e.type === 'drop') drops++; if (e.type === 'oiled') oiled++; } }], bots: 7, tune: T, mode: 'oil', oils: 5, now: () => 0, seed: 3 });
  for (let n = 0; n < 120 * 150 && !run.done; n++) run.step();
  assert.ok(drops > 3, `${drops} drops`); assert.ok(oiled >= 1, `${oiled} karts oiled`);
});
