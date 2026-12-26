// v1.80.0: a new player's first race (shared/first.js): tips in the right places, easy bots, the next kart.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FIRST, TIPS, newTips, tipAt, nextLevel, nextKart, rescue } from '../shared/first.js';
import { trackFor, createRace, stepRace, botControl, standings, levelToSkill, TUNE_DEFAULT as T } from '../shared/core.js';
import { KARTS } from '../shared/garage.js';
const H = 1 / 120, none = { steer: false, tuck: false, brake: false }, tr = trackFor(FIRST.track, {});
const maxBend = (a, b) => { let m = 0; for (let i = a; i < b; i++) m = Math.max(m, Math.abs(tr.kap[i])); return m; };

test('the tips stand where Hillside needs them', () => {
  assert.ok(maxBend(95, 215) < 0.015, 'tuck: nearly straight road');
  assert.ok(maxBend(318, 392) > 0.02, 'brake: a real bend is coming');
  for (const t of TIPS) assert.ok(t.to > Math.max(t.from, 0) + 40);
});
test('a tip shows until the control is used, then ticks off and does not come back', () => {
  const tp = newTips(); assert.deepEqual(tipAt(tp, 32, -2, { ...none, steer: true }, 1), { id: 'steer', ok: false }); // before GO nothing counts
  let r; for (let i = 0; i < 45; i++) r = tipAt(tp, 40, 1, { ...none, steer: true }, 1 / 60);
  assert.deepEqual(r, { id: 'steer', ok: true });
  for (let i = 0; i < 90; i++) r = tipAt(tp, 50, 2, none, 1 / 60);
  assert.equal(r, null);
});
test('a control used early gets no tip; a missed one gets a second chance', () => {
  const tp = newTips(); for (let i = 0; i < 60; i++) tipAt(tp, 40, 1, { ...none, tuck: true }, 1 / 60);
  assert.equal(tipAt(tp, 120, 5, none, 1 / 60), null);
  assert.equal(tipAt(tp, 300, 9, none, 1 / 60).id, 'brake'); assert.equal(tipAt(tp, 500, 15, none, 1 / 60), null); assert.equal(tipAt(tp, 700, 20, none, 1 / 60).id, 'brake');
});
// A beginner: sees the road 0.15 s late, full left or right keys only, never brakes or tucks.
function beginner(level, seed) {
  const race = createRace(tr, { ...T, skill: levelToSkill(level) }, FIRST.bots, { shuffle: true, seed }), me = race.karts.at(-1), q = [], inp = new Map(), o = {}, o2 = {};
  let r = seed * 7919, key = 0, until = 0, t = 0; const rnd = () => (r = r * 48271 % 2147483647) / 2147483647;
  while (!me.finished && t < 180) {
    q.push([me.d, me.psi]); const [d, psi] = q.length > 18 ? q.shift() : q[0];
    if (t > until) { const g = { ...me, d, psi, rng: () => 0.5, hot: 0, noMistake: true }; botControl(g, tr, T, o, o2, 0); const w = g.steer + (rnd() - 0.5) * 0.5; key = Math.abs(w) > 0.3 ? Math.sign(w) : 0; until = t + 0.1 * (0.6 + rnd() * 0.8); }
    inp.set(me.id, { steer: key, brake: 0, tuck: 0, assist: true }); stepRace(race, tr, T, H, inp); t += H;
  }
  return standings(race).indexOf(me) + 1;
}
test('a clumsy beginner has a real chance in the first race, and much less at the usual level', () => {
  const avg = (lv) => { let a = 0; for (let s = 1; s <= 8; s++) a += beginner(lv, s); return a / 8; };
  const easy = avg(FIRST.level), usual = avg(7);
  assert.ok(easy < 4, `first race: place ${easy}`); assert.ok(usual > 5, `usual level: place ${usual}`);
});
test('the level after the first race follows the result', () => { assert.deepEqual([1, 2, 3, 4, 6, 0].map(nextLevel), [4, 3, 3, 2, 2, 2]); });
test('the next kart is the cheapest one not owned', () => {
  assert.deepEqual(nextKart(KARTS, [], 35), { id: 'cruiser', name: 'Classic Cruiser', price: 500, left: 465, share: 0.07 });
  assert.equal(nextKart(KARTS, ['kart:cruiser'], 900).id, 'trailblazer'); assert.equal(nextKart(KARTS, ['kart:cruiser'], 900).left, 0);
  assert.equal(nextKart(KARTS, KARTS.map((k) => 'kart:' + k.id), 0), null);
});
test('a kart stuck sideways gets going again; a normal run is never touched', () => {
  const race = createRace(tr, T, 0, { seed: 1 }), me = race.karts[0], inp = new Map([[me.id, { steer: 0, brake: 0, tuck: 0, assist: true }]]); let n = 0, t = 0;
  while (!me.finished && t < 150) { stepRace(race, tr, T, H, inp); t += H; if (rescue(me, race.time, H)) n++; }
  assert.ok(me.finished); assert.equal(n, 0, 'hands off the bars: no rescue');
  const r2 = createRace(tr, T, 0, { seed: 1 }), k = r2.karts[0]; r2.time = 9; r2.started = true; Object.assign(k, { s: 300, v: 0, psi: 1.6 }); inp.set(k.id, { steer: 0, brake: 0, tuck: 0, assist: true });
  for (let i = 0; i < 120 * 6; i++) { stepRace(r2, tr, T, H, inp); if (rescue(k, r2.time, H)) n++; }
  assert.equal(n, 1); assert.ok(k.v > 6 && k.s > 315, `v ${k.v} s ${k.s}`);
});
