// v1.69.0: tyres. Rubbing heats the touching tyres, hot tyres wear, worn tyres burst; a burst kart is slower, steers worse; R gives a fresh kart.
import test from 'node:test';
import assert from 'node:assert/strict';
import { trackFor, createRace, stepRace, stepKart, applyInput, packKart, unpackKart, makeKart, popBits, steerAuth, respawnKart, TUNE_DEFAULT as T } from '../shared/core.js';

const H = 1 / 120, IN = new Map();
function squeeze(secs, { tyre = 1, v = 15, ds = 0, who = 'both', tune = {} } = {}) {
  const tr = trackFor(0), tn = { ...T, tyre, ...tune }, r = createRace(tr, tn, 0, { humans: 2, seed: 1 }), [a, b] = r.karts;
  IN.clear(); for (const k of r.karts) IN.set(k.id, { steer: 0, brake: 0, tuck: 0, assist: false });
  r.time = 5; r.started = true;
  for (const k of [a, b]) Object.assign(k, { s: 100, v, psi: 0, ghost: 0, fallen: 0 });
  let t = 0; for (; t < secs * 120; t++) {
    a.d = -0.62; b.d = 0.62; b.s = a.s + ds; a.h = b.h = 0; a.psi = b.psi = 0; a.ghost = b.ghost = 0; a.v = Math.max(a.v, v * 0.9); b.v = Math.max(b.v, v * 0.9);
    stepRace(r, tr, tn, H, IN); if (a.burst && b.burst) break;
  }
  return { a, b, r, t: t / 120 };
}

test('tyres: a brief touch only warms them, and they cool again', () => {
  const s = squeeze(0.5), hot = Math.max(...s.a.tyT);
  assert.ok(hot > 0.05 && hot < 0.5, `0.5 s of rubbing: heat ${hot.toFixed(2)}`);
  assert.equal(s.a.burst, 0);
  for (let t = 0; t < 600; t++) { s.a.d = -3; s.b.d = 3; stepRace(s.r, trackFor(0), { ...T }, H, IN); }
  assert.ok(Math.max(...s.a.tyT) < 0.01, 'cooled after a few seconds apart');
});

test('tyres: long rubbing bursts the touching tyres, both karts alike, and only on the rubbing side', () => {
  const s = squeeze(20);
  assert.ok(s.a.burst > 0 && s.b.burst > 0, 'both burst');
  assert.ok(s.t > 3.5 && s.t < 12, `bursts after ${s.t.toFixed(1)} s of full rub`);
  assert.equal(s.a.burst & 10, 0); // a's -d tyres (bits 1,3) are not involved
  assert.equal(s.b.burst & 5, 0); // b's +d tyres (bits 0,2) are not involved
});

test('tyres: nose against the other kart tail heats the front tyre of one and the rear of the other', () => {
  const s = squeeze(1.5, { ds: 1.3 }); // b is 1.3 m ahead of a
  const A = s.a.tyT, B = s.b.tyT; // a rubs with +d side, b with -d side
  assert.ok(A[0] > 0.1 && A[2] < 0.01, `a front warm, rear not: ${A.map((x) => x.toFixed(2))}`);
  assert.ok(B[3] > 0.1 && B[1] < 0.01, `b rear warm, front not: ${B.map((x) => x.toFixed(2))}`);
});

test('tyres: the slider at 0 turns it off, and a high setting is faster', () => {
  assert.equal(Math.max(...squeeze(6, { tyre: 0 }).a.tyT), 0);
  assert.ok(squeeze(20, { tyre: 2 }).t < squeeze(20, { tyre: 1 }).t);
});

test('tyres: scraping a wall heats that side only; a quick glance does not hurt', () => {
  const tr = trackFor(0), r = createRace(tr, T, 0, { humans: 1, seed: 2 }), k = r.karts[0];
  IN.clear(); IN.set(k.id, { steer: 0.3, brake: 0, tuck: 0, assist: false });
  r.time = 5; r.started = true; Object.assign(k, { s: 150, d: 3.5, v: 20, psi: 0.06, ghost: 0 });
  let hot = 0;
  for (let t = 0; t < 120 * 12 && !k.burst; t++) { k.psi = Math.max(k.psi, 0.05); stepRace(r, tr, T, H, IN); hot = Math.max(hot, ...k.tyT); }
  assert.ok(hot > 0.3, `riding the wall heats the tyres: ${hot.toFixed(2)}`);
  const side = Math.sign(k.d), wallBits = side > 0 ? 5 : 10;
  assert.equal(k.burst & ~wallBits & 15, 0, 'only the wall side bursts');
  const rg = createRace(tr, T, 0, { humans: 1, seed: 3 }), kg = rg.karts[0]; IN.set(kg.id, { steer: 0, brake: 0, tuck: 0, assist: false });
  rg.time = 5; rg.started = true; Object.assign(kg, { s: 150, d: 3.4, v: 20, psi: 0.12, ghost: 0 });
  for (let t = 0; t < 240; t++) stepRace(rg, tr, T, H, IN);
  assert.equal(kg.burst, 0); assert.ok(Math.max(...kg.tyT) < 0.3, 'a glance is a little warmth only');
});

test('tyres: a burst kart is slower, with less steering; one front tyre left steers at 60%, none at 35%', () => {
  assert.equal(steerAuth(0), 1); assert.equal(steerAuth(1), 0.6); assert.equal(steerAuth(2), 0.6); assert.equal(steerAuth(3), 0.35); assert.equal(steerAuth(12), 1);
  const tr = trackFor(0), o = {};
  const run = (burst, steer) => { const k = makeKart(0, 150, 0, false, 1); k.v = 20; k.burst = burst; k.steer = steer; for (let i = 0; i < 120; i++) { k.steer = steer; stepKart(k, tr, { ...T }, H, o); } return k; };
  assert.ok(run(0, 0).v > run(4, 0).v && run(4, 0).v > run(13, 0).v, 'each burst tyre costs speed');
  assert.ok(run(0, 0.5).v - run(0, 0.5).v === 0);
  const turn = (b, st) => Math.abs(run(b, st).psi);
  assert.ok(turn(1, -0.6) < turn(0, -0.6) * 0.8, `one front tyre gone, steering away from its side: ${turn(0, -0.6).toFixed(3)} vs ${turn(1, -0.6).toFixed(3)}`);
  assert.ok(turn(3, 0.6) < turn(0, 0.6) * 0.5, `both front tyres gone barely turn: ${turn(0, 0.6).toFixed(3)} vs ${turn(3, 0.6).toFixed(3)}`);
  assert.ok(run(1, 0).psi > 0.01 && run(2, 0).psi < -0.01, 'the burst side pulls the kart round');
});

test('tyres: R gives a fresh kart with no speed, only after a burst; speed is never reversed by it', () => {
  const k = makeKart(0, 150, 0, false, 1); k.v = 25; k.burst = 5; k.tyW[0] = 1; k.tyT[0] = 0.5;
  applyInput(k, { steer: 0, brake: 0, tuck: 0, respawn: 1 }, H);
  assert.equal(k.burst, 0); assert.equal(k.v, 0); assert.equal(k.tyW[0], 0); assert.equal(k.tyT[0], 0); assert.ok(k.ghost > 0);
  const f = makeKart(1, 150, 0, false, 1); f.v = 25; applyInput(f, { steer: 0, brake: 0, tuck: 0, respawn: 1 }, H);
  assert.equal(f.v, 25, 'R with whole tyres does nothing');
  k.burst = 1; k.v = 9; applyInput(k, { steer: 0, brake: 0, tuck: 0, respawn: 1 }, H); assert.equal(k.v, 9, 'held key does not repeat');
});

test('tyres: bursts and heat survive the snapshot', () => {
  const k = makeKart(3, 150, 0, false, 1); k.burst = 6; k.tyT = [0.2, 0.9, 0, 0.5]; k.tyW = [0, 1, 0.4, 0.2];
  const c = unpackKart(JSON.parse(JSON.stringify(packKart(k))), makeKart(3, 0, 0, false, 1));
  assert.equal(c.burst, 6); assert.ok(Math.abs(c.tyT[1] - 0.9) < 0.04 && Math.abs(c.tyW[2] - 0.4) < 0.04);
  assert.equal(popBits(c.burst), 2);
});

test('tyres: 8-bot races are not changed much (no kart bursts in a normal race, same pace)', () => {
  let bursts = 0, tot = 0;
  for (const seed of [1, 2, 3]) {
    const tr = trackFor(0), r = createRace(tr, { ...T, bots: 8 }, 8, { humans: 0, seed }); r.time = -3;
    for (let t = 0; t < 120 * 100; t++) { stepRace(r, tr, { ...T, bots: 8 }, H, IN); }
    for (const k of r.karts) { bursts += k.bursts || 0; tot++; }
  }
  assert.ok(bursts <= 1, `${bursts} bursts among ${tot} bots in 3 races`);
});
