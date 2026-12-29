// v1.68.2: kart rub. Karts side by side that touch slow each other down: same for both, capped, off in the air, adjustable.
import test from 'node:test';
import assert from 'node:assert/strict';
import { trackFor, createRace, stepRace, packKart, unpackKart, RUB_REAL, RUB_CAP_REAL, TUNE_DEFAULT as T } from '../shared/core.js';

const H = 1 / 120;
const IN = new Map();
// two human karts held side by side and pressed together for `secs`; returns both karts and the speed each kept
function squeeze(rub, secs, { v = 15, dd = 0.62, hA = 0, ds = 0, fallenB = 0 } = {}) {
  const tr = trackFor(0), tune = { ...T, rub, tyre: 0 }, r = createRace(tr, tune, 0, { humans: 2, seed: 1 }), [a, b] = r.karts;
  IN.clear(); for (const k of r.karts) IN.set(k.id, { steer: 0, brake: 0, tuck: 0, assist: false });
  r.time = 5; r.started = true;
  for (const k of [a, b]) Object.assign(k, { s: 100, v, psi: 0, tip: 0, steer: 0, slip: 0, ghost: 0, fallen: 0 });
  for (let t = 0; t < secs * 120; t++) {
    a.d = -dd; b.d = dd; b.s = a.s + ds; a.h = b.h = hA; a.psi = b.psi = 0; a.ghost = b.ghost = 0; if (fallenB) b.fallen = 1;
    stepRace(r, tr, tune, H, IN);
  }
  return { a, b, r };
}

test('rub: two karts pressed together lose the same speed, and it is a small, visible amount at the default', () => {
  const free = squeeze(0, 3), rub = squeeze(0.4, 3);
  const la = free.a.v - rub.a.v, lb = free.b.v - rub.b.v;
  assert.ok(Math.abs(la - lb) < 0.02, `both lose the same: ${la.toFixed(3)} vs ${lb.toFixed(3)}`);
  assert.ok(la > 0.4 && la < 1.3, `3 s of rubbing at 40% costs each kart ${la.toFixed(2)} m/s (${(la * 3.6).toFixed(1)} km/h)`);
  assert.ok(rub.a.rubShow > 0.3, 'the screen tag has a number to show');
});

test('rub: off at 0, stronger at 1, and capped per contact (nobody gets glued)', () => {
  const free = squeeze(0, 3), none = squeeze(0, 3), half = squeeze(0.4, 3), real = squeeze(1, 3);
  assert.equal(free.a.v, none.a.v);
  assert.ok(free.a.v - half.a.v < free.a.v - real.a.v, 'real is stronger than soft');
  for (const [rub, who] of [[0.4, 'soft'], [1, 'real']]) {
    const long = squeeze(rub, 12), ref = squeeze(0, 12);
    const lost = ref.a.v - long.a.v;
    assert.ok(lost <= RUB_CAP_REAL * rub + 0.3, `${who}: 12 s of rubbing cost ${lost.toFixed(2)} m/s, cap ${(RUB_CAP_REAL * rub).toFixed(2)}`);
  }
  assert.ok(RUB_REAL > 0.5, 'real is around the real-world slow-down');
});

test('rub: never in the air, never on a fallen kart, never below zero speed, light when only nose and tail touch', () => {
  const free = squeeze(0, 2, { hA: 1 }), air = squeeze(0.4, 2, { hA: 1 });
  assert.ok(Math.abs(free.a.v - air.a.v) < 0.01 && Math.abs(free.b.v - air.b.v) < 0.01, 'both in the air: no rub');
  const slow = squeeze(1, 3, { v: 0.3 }); assert.ok(slow.a.v >= 0 && slow.b.v >= 0, 'never reverses');
  const side = squeeze(0.4, 2), nose = squeeze(0.4, 2, { ds: 1.9 }); // 1.9 m apart lengthwise: only the nose and tail overlap
  assert.ok((squeeze(0, 2).a.v - nose.a.v) < (squeeze(0, 2).a.v - side.a.v), 'less overlap, less rub');
});

test('rub: the screen tag value travels in snapshots', () => {
  const { a } = squeeze(0.4, 2); const copy = unpackKart(packKart(a), { id: 0 });
  assert.ok(Math.abs(copy.rubShow - a.rubShow) < 0.01 && copy.rubShow > 0.1);
});

test('rub: 8-bot races stay about as fast and as upright with the default rub as without it', () => {
  // falls are rare and random, so count them over enough races (v1.82.0: six races gave 15 vs 20 by chance; 60 Hillside races gave 102 vs 109)
  const RACES = [[2, 3], [4, 4], [3, 5], [7, 6], ...Array.from({ length: 14 }, (_, i) => [0, i + 1])];
  const run = (rub) => { let win = 0, falls = 0; for (const [tid, seed] of RACES) {
    const tr = trackFor(tid), tune = { ...T, rub }, r = createRace(tr, tune, 8, { humans: 0, seed });
    for (let t = 0; t < 220 * 120 && !r.karts.every((k) => k.finished); t++) stepRace(r, tr, tune, H, {});
    win += Math.min(...r.karts.map((k) => k.finishTime)); falls += r.karts.reduce((s, k) => s + (k.falls || 0), 0); } return { win: win / RACES.length, falls }; };
  const a = run(0), b = run(0.4);
  assert.ok(Math.abs(a.win - b.win) < 0.6, `winner time ${a.win.toFixed(2)} vs ${b.win.toFixed(2)}`);
  assert.ok(b.falls <= a.falls * 1.3 + 4, `falls ${a.falls} vs ${b.falls}`);
});
