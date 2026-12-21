// v1.70.0: Ski Flying (snow): the track profile, air gravity, landing rule, crash + R, ski steering. Stage 1 = the sim only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { trackFor, createRace, stepRace, stepKart, makeKart, applyInput, packKart, unpackKart, sample, finishS, landingLoss, CRASH_MIS, CRASH_AUTO, BOT_RESET, TUNE_DEFAULT as T } from '../shared/core.js';
import { TRACKS, SKI } from '../shared/tracks.js';

const bal = (k) => (k.att + k.attV * 0.35 + Math.atan(tr.grade[Math.min(tr.len - 1, Math.round(k.s + Math.max(8, k.v * 0.6)))]) > 0 ? 1 : 0);
const H = 1 / 120, ID = TRACKS.findIndex((t) => t.name === 'Ski Flying'), tr = trackFor(ID);

// one human kart rolling down from the start with a posture rule; returns each flight
function solo(inAir, upTo = 2200, tune = T) {
  const r = createRace(tr, tune, 0, { humans: 1, seed: 1 }), k = r.karts[0], IN = new Map(), out = [];
  r.time = 5; r.started = true; k.ghost = 0; let f = null;
  for (let t = 0; t < 120 * 200 && k.s < upTo; t++) {
    IN.set(k.id, { steer: 0, brake: 0, tuck: k.fly ? (typeof inAir === 'function' ? inAir(k) : inAir) : 1, assist: false });
    const was = k.fly; stepRace(r, tr, tune, H, IN);
    if (!was && k.fly) f = { t, s: k.s, v: k.v };
    if (was && !k.fly && f) { out.push({ air: (t - f.t) / 120, dist: k.s - f.s, v: f.v, mis: k.landMis, loss: k.landLoss, crash: k.crash }); f = null; }
    if (k.crash) break;
  }
  return { out, k };
}

test('ski track: 5 km of snow, five jumps on straight stretches, a wide road, never flat or uphill', () => {
  assert.ok(ID > 0, 'Ski Flying is in the list'); assert.equal(tr.snow, true); assert.equal(tr.halfW, 7); assert.equal(tr.jumps.length, 5);
  const L = finishS(tr); assert.ok(L > 4800 && L < 5600, `length ${L.toFixed(0)} m`);
  for (const j of tr.jumps) { let m = 0; for (let s = Math.round(j) - 90; s < j + 280; s++) m = Math.max(m, Math.abs(tr.kap[s])); assert.ok(m < 0.0005, `jump at ${Math.round(j)} m is on a straight (max curvature ${m})`); }
  for (let s = 5; s < L; s++) assert.ok(tr.grade[s] > 0.05, `grade at ${s} is ${tr.grade[s].toFixed(3)}`);
  assert.equal(tr.ramps.length, 0, 'no finish ramp on snow');
});

test('ski track: 11 degree take-off table, landing slope about 36 degrees, link twisty', () => {
  const j = Math.round(tr.jumps[0]), deg = (g) => Math.atan(g) * 57.3;
  assert.ok(Math.abs(deg(tr.grade[j - 3]) - 10.8) < 0.6, `table ${deg(tr.grade[j - 3]).toFixed(1)} deg`);
  let steep = 0; for (let s = j; s < j + 300; s++) steep = Math.max(steep, tr.grade[s]);
  assert.ok(deg(steep) > 34.5 && deg(steep) < 38, `landing slope ${deg(steep).toFixed(1)} deg`);
  const link = Math.round(tr.jumps[0]) + 250; let bends = 0, last = 0;
  for (let s = link; s < tr.jumps[1] - 120; s++) { const k = Math.sign(tr.kap[s]) * (Math.abs(tr.kap[s]) > 0.008); if (k && k !== last) bends++; if (k) last = k; }
  assert.ok(bends >= 3, `${bends} bends between the first two jumps`);
});

test('ski flight: about 5-6 s of air and 130-210 m at the design speed, landing near parallel with almost no loss', () => {
  const up = solo(bal, 600).out[0], tuck = solo(1, 600).out[0];
  assert.ok(up.air > 4.4 && up.air < 6.2, `sitting up: ${up.air.toFixed(1)} s`);
  assert.ok(tuck.air > 4.8 && tuck.air < 6.8, `tucked: ${tuck.air.toFixed(1)} s`);
  assert.ok(up.dist > 120 && up.dist < 200, `sitting up: ${up.dist.toFixed(0)} m`);
  assert.ok(Math.abs(up.mis) < 0.09, `lands within 5 deg of the slope (${(up.mis * 57.3).toFixed(1)} deg)`); assert.ok(up.loss < 0.02);
  assert.ok(tuck.dist > up.dist - 1, 'tucking carries about as far or further');
  assert.ok(Math.abs(SKI.airG - 0.4) < 0.1, `air gravity ${SKI.airG.toFixed(2)}`);
});

test('ski flight: sitting up all flight tips the kart back and crashes; tucking all flight pitches the nose down hard', () => {
  const up = solo(0, 600), dn = solo(1, 600);
  assert.equal(up.out[0].crash, 1, 'tail-first landing is a crash'); assert.ok(up.out[0].mis > 0.44);
  assert.ok(dn.out[0].mis < -0.15 && dn.out[0].loss > 0.1, `nose-down landing loses speed (${dn.out[0].loss.toFixed(2)})`);
});

test('ski flight: more speed flies further; the real-g maps are untouched', () => {
  const slow = (() => { const r = createRace(tr, T, 0, { humans: 1, seed: 1 }), k = r.karts[0], IN = new Map(); r.time = 5; r.started = true; k.ghost = 0; let f = null, res = null;
    for (let t = 0; t < 120 * 100 && !res; t++) { IN.set(k.id, { steer: 0, brake: k.s > 120 && k.s < 220 ? 0.2 : 0, tuck: k.fly ? bal(k) : 1, assist: false }); const was = k.fly; stepRace(r, tr, T, H, IN); if (!was && k.fly) f = { s: k.s, v: k.v, t }; if (was && !k.fly && f) res = { dist: k.s - f.s, v: f.v }; }
    return res; })();
  const fast = solo(bal, 600).out[0];
  assert.ok(slow.v < fast.v - 2, `slow lip ${slow.v.toFixed(1)} vs ${fast.v.toFixed(1)} m/s`); assert.ok(slow.dist < fast.dist - 15, `${slow.dist.toFixed(0)} m < ${fast.dist.toFixed(0)} m`);
  assert.equal(trackFor(0).airG, 1); assert.equal(trackFor(0).snow, false);
});

test('landing rule: parallel costs little, off parallel costs by the angle, more than 25 degrees is a crash', () => {
  assert.ok(landingLoss(0.05) === 0 && landingLoss(0.2) > 0.03 && landingLoss(0.4) > landingLoss(0.2));
  const land = (att) => { const k = makeKart(0, tr.jumps[0] + 150, 0, false, 1); k.v = 28; sample(tr, k.s, {}); k.h = 0.02; k.vy = -32; k.fly = 1; k.att = att; k.attV = 0; k.psi = 0;
    const o = {}; sample(tr, k.s, o); k.att = -Math.atan(o.grade) + att; stepKart(k, tr, T, H, o); return k; };
  const ok = land(0.03), mid = land(0.30), bad = land(0.60);
  assert.equal(ok.crash, 0); assert.ok(ok.landLoss < 0.01);
  assert.equal(mid.crash, 0); assert.ok(mid.landLoss > 0.05, `loss at 17 deg ${mid.landLoss.toFixed(2)}`);
  assert.equal(bad.crash, 1, '34 degrees off is a crash'); assert.ok(bad.fallen > 0);
  assert.ok(CRASH_MIS > 0.4 && CRASH_MIS < 0.5);
});

test('crash: slides on and stays down until R; R gives a fresh kart with no speed; auto reset after 15 s; bots after 2 s', () => {
  const mk = (bot) => { const r = createRace(tr, T, 0, { humans: 1, seed: 3 }), k = r.karts[0]; k.isBot = bot; r.time = 5; r.started = true; k.ghost = 0; k.s = 800; k.d = 0; k.v = 25; k.psi = 0; return { r, k, IN: new Map([[k.id, { steer: 0, brake: 0, tuck: 0, assist: false }]]) }; };
  const a = mk(false); a.k.crash = 1; a.k.fallen = 1.6;
  const v0 = a.k.v; for (let i = 0; i < 120 * 3; i++) stepRace(a.r, tr, T, H, a.IN);
  assert.equal(a.k.crash, 1); assert.ok(a.k.fallen > 0); assert.ok(a.k.s > 800 + 20, 'it slid on');
  a.IN.set(a.k.id, { steer: 0, brake: 0, tuck: 0, assist: false, respawn: 1 }); stepRace(a.r, tr, T, H, a.IN);
  assert.equal(a.k.crash, 0); assert.equal(a.k.fallen, 0); assert.ok(a.k.v < 0.2, `speed ${a.k.v}`); assert.ok(a.k.ghost > 3);
  const b = mk(false); b.k.crash = 1; b.k.fallen = 1.6; for (let i = 0; i < 120 * (CRASH_AUTO - 1); i++) stepRace(b.r, tr, T, H, b.IN); assert.equal(b.k.crash, 1);
  for (let i = 0; i < 120 * 2; i++) stepRace(b.r, tr, T, H, b.IN); assert.equal(b.k.crash, 0, 'auto reset');
  const c = mk(true); c.k.crash = 1; c.k.fallen = 1.6; for (let i = 0; i < 120 * (BOT_RESET + 0.3); i++) stepRace(c.r, tr, T, H, c.IN); assert.equal(c.k.crash, 0, 'a bot resets itself');
  const d = makeKart(1, 800, 0, false, 1); d.v = 20; applyInput(d, { steer: 0, brake: 0, tuck: 0, respawn: 1 }, H); assert.equal(d.v, 20, 'R without a crash or a burst does nothing');
});

test('crash: a reset kart on the snow rolls on by itself (it is never flat)', () => {
  const r = createRace(tr, T, 0, { humans: 1, seed: 3 }), k = r.karts[0], IN = new Map([[k.id, { steer: 0, brake: 0, tuck: 0, assist: false }]]);
  r.time = 5; r.started = true; k.ghost = 0; k.s = 1050; k.v = 0; for (let i = 0; i < 120 * 10; i++) stepRace(r, tr, T, H, IN);
  assert.ok(k.v > 1.5, `speed after 10 s: ${k.v.toFixed(1)}`);
});

test('crash: snapshot carries it', () => {
  const k = makeKart(2, 100, 0, false, 1); k.crash = 1; const c = unpackKart(JSON.parse(JSON.stringify(packKart(k))), makeKart(2, 0, 0, false, 1)); assert.equal(c.crash, 1);
  assert.equal(unpackKart(packKart(makeKart(2, 0, 0, false, 1)), makeKart(2, 0, 0, false, 1)).crash, 0);
});

test('skis: flat skis go straight, more edge turns tighter, too much at speed skids; snow is slower than tar to roll; no tyre heat', () => {
  const turn = (steer, v, track = tr) => { const k = makeKart(0, 300, 0, false, 1); k.v = v; k.steer = steer; const o = {}; for (let i = 0; i < 60; i++) { k.steer = steer; stepKart(k, track, T, H, o); } return k; };
  assert.ok(Math.abs(turn(0, 12).psi) < 0.001); assert.ok(Math.abs(turn(0.1, 8).psi) < Math.abs(turn(0.4, 8).psi) && Math.abs(turn(0.4, 8).psi) < Math.abs(turn(0.9, 8).psi));
  assert.ok(turn(1, 30).sliding > 0.2, 'full edge at 108 km/h skids');
  const coast = (track) => { const k = makeKart(0, 300, 0, false, 1); k.v = 10; const o = {}; for (let i = 0; i < 120; i++) stepKart(k, track, { ...T, slope: 0 }, H, o); return k.v; };
  assert.ok(coast(tr) < coast(trackFor(0)) - 0.2, 'snow friction is bigger than rolling resistance');
  const r = createRace(tr, T, 0, { humans: 2, seed: 1 }), [a, b] = r.karts, IN = new Map([[a.id, { steer: 0, brake: 0, tuck: 0, assist: false }], [b.id, { steer: 0, brake: 0, tuck: 0, assist: false }]]);
  r.time = 5; r.started = true; for (let i = 0; i < 120 * 6; i++) { a.d = -0.62; b.d = 0.62; a.psi = b.psi = 0; a.ghost = b.ghost = 0; a.v = b.v = Math.max(a.v, 15); stepRace(r, tr, T, H, IN); }
  assert.equal(Math.max(...a.tyT), 0, 'no tyres on skis');
});

test('ski race: eight bots finish; crashes are rare; every flight is 4-9 s', () => {
  const tune = { ...T, skill: 0.92 }, r = createRace(tr, tune, 8, { humans: 0, seed: 7 }), IN = new Map(), n = r.karts.length, crashes = new Array(n).fill(0), was = new Array(n).fill(0), airs = [], t0 = new Array(n).fill(null);
  r.time = -3;
  for (let t = 0; t < 120 * 400 && !r.karts.every((k) => k.finished); t++) {
    stepRace(r, tr, tune, H, IN);
    r.karts.forEach((k, i) => { if (k.crash && !was[i]) crashes[i]++; was[i] = k.crash; if (k.fly && t0[i] === null) t0[i] = r.time; if (!k.fly && t0[i] !== null) { if (k.s > 100) airs.push(r.time - t0[i]); t0[i] = null; } });
  }
  assert.ok(r.karts.every((k) => k.finished), 'all bots finish'); assert.ok(Math.max(...crashes) <= 1, `crashes ${crashes}`);
  const jumpsOnly = airs.filter((a) => a > 1.5); assert.ok(jumpsOnly.length >= 35, `${jumpsOnly.length} real flights`);
  assert.ok(jumpsOnly.every((a) => a > 4 && a < 9), `flight times ${jumpsOnly.map((a) => a.toFixed(1))}`);
  const fin = Math.max(...r.karts.map((k) => k.finishTime)); assert.ok(fin > 150 && fin < 320, `last bot ${fin.toFixed(0)} s`);
});

test('jump distance: each landing remembers how far it flew, the longest becomes an award, the ski-steer tune scales the carve', async () => {
  const { computeAwards } = await import('../shared/awards.js');
  const r = solo(bal, 600), k = r.k;
  assert.ok(r.out[0].dist > 120 && r.out[0].dist < 210); assert.ok(k.landDist > 120 && k.landDist < 210, `landDist ${k.landDist.toFixed(0)} m`); assert.equal(k.maxJump, k.landDist);
  const rows = [{ id: 0, time: 100, falls: 0, overtakes: 0, maxAir: 0, maxJump: 148, airTime: 0, scrapeT: 0, human: true }, { id: 1, time: 101, falls: 0, overtakes: 0, maxAir: 0, maxJump: 162, airTime: 0, scrapeT: 0, human: false }];
  assert.deepEqual(computeAwards(rows).find((a) => a.key === 'jump'), { key: 'jump', id: 1, v: 162 });
  assert.equal(computeAwards(rows.map((x) => ({ ...x, maxJump: 10 }))).some((a) => a.key === 'jump'), false, 'a short hop is no award');
  const turn = (tune) => { const q = makeKart(0, 300, 0, false, 1); q.v = 8; const o = {}; for (let i = 0; i < 60; i++) { q.steer = 0.2; stepKart(q, tr, tune, H, o); } return Math.abs(q.psi); };
  assert.ok(turn({ ...T, skiSteer: 1.5 }) > turn({ ...T, skiSteer: 1 }) * 1.2 && turn({ ...T, skiSteer: 0.6 }) < turn({ ...T, skiSteer: 1 }) * 0.85, 'ski steer makes the skis carve more or less');
});

test('walls: low brick wall everywhere (no tall jump walls); a hard side hit tips the kart over towards the wall, a glance only scrapes', async () => {
  const { wallTopAt, WALL_TOP, WALL_TIP } = await import('../shared/core.js');
  for (const j of tr.jumps) for (const dz of [-20, 0, 60, 140]) assert.equal(wallTopAt(tr, j + dz), WALL_TOP, 'brick height next to the jumps too');
  const hit = (psi, v = 28) => { const k = makeKart(0, 800, 0, false, 1); k.v = v; k.psi = psi; k.d = tr.halfW - 0.6; const o = {}; for (let i = 0; i < 12; i++) stepKart(k, tr, T, H, o); return k; };
  const hard = hit(0.4), glance = hit(0.06);
  assert.equal(hard.crash, 1, 'a hard hit crashes'); assert.equal(hard.fallSide, 1, 'it goes over towards the wall it hit');
  assert.equal(glance.crash, 0, 'a glance does not'); assert.ok(glance.wallHit > 0 || glance.v < 28, 'but it scrapes and slows');
  const left = (() => { const k = makeKart(0, 800, 0, false, 1); k.v = 28; k.psi = -0.4; k.d = -(tr.halfW - 0.6); const o = {}; for (let i = 0; i < 12; i++) stepKart(k, tr, T, H, o); return k; })();
  assert.equal(left.crash, 1); assert.equal(left.fallSide, -1);
  assert.ok(Math.sin(0.4) * 28 > WALL_TIP && Math.sin(0.06) * 28 < WALL_TIP);
  assert.equal(trackFor(0).jumps.length > 0 && wallTopAt(trackFor(0), trackFor(0).jumps[0] + 40) > WALL_TOP, true, 'the other maps keep their tall jump walls');
});

test('air lean: S / Brake leans the rider back (nose up), Shift forward (nose down), nothing is in between', () => {
  const att = (tuck, brake) => {
    const r = createRace(tr, T, 0, { humans: 1, seed: 1 }), k = r.karts[0], IN = new Map(); r.time = 5; r.started = true; k.ghost = 0; let t0 = -1;
    for (let t = 0; t < 120 * 200 && k.s < 2200; t++) {
      IN.set(k.id, { steer: 0, brake: k.fly ? brake : 0, tuck: k.fly ? tuck : 1, assist: false });
      stepRace(r, tr, T, H, IN);
      if (k.fly && t0 < 0) t0 = t;
      if (t0 >= 0 && (t - t0 === 150 || !k.fly)) return k.att;
    }
  };
  const fwd = att(1, 0), mid = att(0, 0), back = att(0, 1);
  assert.ok(fwd < mid && mid < back, `forward ${fwd.toFixed(2)} < neutral ${mid.toFixed(2)} < back ${back.toFixed(2)}`);
});

test('no side nets: a kart that takes off at an angle flies over the low wall and lands off the track (respawn)', () => {
  const r = createRace(tr, T, 0, { humans: 1, seed: 1 }), k = r.karts[0], IN = new Map(); r.time = 5; r.started = true; k.ghost = 0; let outs = 0, kicked = false;
  for (let t = 0; t < 120 * 200 && k.s < 2200 && !k.crash && !outs; t++) {
    if (k.fly && !kicked) { k.psi = 0.08; kicked = true; }
    IN.set(k.id, { steer: 0, brake: 0, tuck: k.fly ? bal(k) : 1, assist: false });
    stepRace(r, tr, T, H, IN); if (k.out) outs++;
  }
  assert.ok(kicked, 'it flew'); assert.ok(outs > 0, 'it left the track');
});

test('online: the drawn kart carries the air pitch, the flight flag and the crash flag (tilt, level meter, crash show in friends rooms)', async () => {
  const { Predictor } = await import('../client/net.js');
  const k = makeKart(0, 300, 0, false, 1); Object.assign(k, { fly: 1, att: 0.31, attV: -0.2, crash: 1 });
  const own = new Predictor(k, T, tr), out = {};
  own.draw(H, out);
  assert.equal(out.fly, 1); assert.equal(out.att, 0.31); assert.equal(out.attV, -0.2); assert.equal(out.crash, 1);
});

test('online (v1.70.6): each landing is counted once on your own kart, though every snapshot replays it', async () => {
  const { Predictor, GO_TICK } = await import('../client/net.js');
  const { predictKart } = await import('../shared/core.js');
  const start = Math.round(tr.jumps[0]) - 150, k = makeKart(0, start, 0, false, 1); k.ghost = 0; k.v = 24;
  const server = { ...k, tyT: [0, 0, 0, 0], tyW: [0, 0, 0, 0] }, own = new Predictor({ ...server, tyT: [0, 0, 0, 0], tyW: [0, 0, 0, 0] }, T, tr), so = {};
  own.tick = GO_TICK + 10; own.ready = true; let st = own.tick;
  const LAG = 14, inputs = new Map(), out = {}; let shown = 0, last = 0;
  for (let t = own.tick + 1; server.s < tr.jumps[2] + 50 && t < own.tick + 120 * 60; t++) {
    const input = { steer: 0, brake: 0, tuck: server.fly ? bal(server) : 1, assist: false }; // the same posture rule for both, from the server's kart
    inputs.set(t, input); own.push(t, input);
    if (t - LAG > st) { st = t - LAG; predictKart(server, tr, T, H, inputs.get(st), so); }
    if (t % 6 === 0) own.reconcile(packKart(server), st, st);
    own.draw(H, out); if (out.landN !== last) { shown++; last = out.landN; }
  }
  assert.ok(server.landN >= 2, `the server kart landed ${server.landN} times`);
  assert.equal(shown, server.landN, `landings shown ${shown}, real landings ${server.landN}`);
  assert.ok(out.landDist > 100, `the pop-up distance comes with it (${out.landDist?.toFixed(1)} m)`);
});
