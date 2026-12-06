import test from 'node:test';
import assert from 'node:assert/strict';
import { trackFor, createRace, stepRace, stepKart, dragCoef, dragForce, draftTarget, draftSlip, DRAFT, KART_MASS, TUCK_CUT, TUNE_DEFAULT } from '../shared/core.js';

test('drag force grows with the square of speed, and tucking cuts it by the tuck share', () => {
  const f = (v, tuck = 0, slip = 0) => dragForce(v, TUNE_DEFAULT, tuck, slip);
  assert.equal(f(0), 0);
  assert.ok(Math.abs(f(20) / f(10) - 4) < 1e-9, 'double the speed, four times the drag');
  assert.ok(Math.abs(f(25, 1) / f(25) - (1 - TUCK_CUT)) < 1e-9);
  assert.ok(Math.abs(f(25, 0, 0.45) / f(25) - 0.55) < 1e-9);
  assert.ok(Math.abs(f(25, 1, 0.45) / f(25) - 0.65 * 0.55) < 1e-9, 'tuck and draft multiply');
  assert.ok(f(27.8) > 70 && f(27.8) < 100, `about 80 N at 100 km/h, got ${f(27.8)}`);
});

test('the HUD force is exactly what the sim decelerates with (mass x deceleration)', () => {
  const tr = trackFor(0), race = createRace(tr, TUNE_DEFAULT, 0, { shuffle: false }), k = race.karts[0];
  for (const [tuck, slip, v] of [[0, 0, 22], [1, 0, 22], [1, 0.3, 15]]) {
    Object.assign(k, { s: 300, d: 0, psi: 0, v, tuck, slip, brake: 0, steer: 0, h: 0, vy: 0, boostT: 0 });
    // with gravity and rolling removed by comparing against a zero-drag twin, the difference is the drag deceleration
    const a = { ...k }, b = { ...k }, o = {};
    stepKart(a, tr, TUNE_DEFAULT, 1 / 120, {});
    stepKart(b, tr, { ...TUNE_DEFAULT, drag: 0 }, 1 / 120, {});
    const decel = (b.v - a.v) * 120;
    assert.ok(Math.abs(decel * KART_MASS - dragForce(v, TUNE_DEFAULT, tuck, slip)) < 1e-6, `${tuck} ${slip} ${v}`);
  }
  assert.equal(dragCoef(TUNE_DEFAULT, 0, 0), 0.0011);
});

const mk = (list) => ({ lanes: false, karts: list.map(([s, d, extra], i) => ({ id: i, s, d, ghost: 0, fallen: 0, ...extra })) });
test('draft target: in the zone gives the sim\'s slip; the guidance finds a kart before the zone', () => {
  const me = { id: 9, s: 100, d: 0, ghost: 0, fallen: 0 };
  let t = draftTarget(mk([[106, 0.5]]), me);
  assert.ok(t.inZone && Math.abs(t.slip - 0.45 * (1 - 6 / 14)) < 1e-12 && Math.abs(t.gap - 6) < 1e-9);
  assert.equal(draftTarget(mk([[103, 0]]), me).slip > draftTarget(mk([[110, 0]]), me).slip, true, 'closer is stronger');
  t = draftTarget(mk([[120, 0]]), me); assert.ok(!t.inZone && t.slip === 0 && t.gap === 20, 'too far: guidance only');
  t = draftTarget(mk([[106, 2.5]]), me); assert.ok(!t.inZone && t.dd === 2.5, 'wrong side: guidance says which way');
  t = draftTarget(mk([[100.5, 0]]), me); assert.ok(!t.inZone, 'on our bumper: no draft');
  assert.equal(draftTarget(mk([[50, 0], [140, 0]]), me), null, 'behind us or out of range: nothing');
  assert.equal(draftTarget(mk([[106, 0, { ghost: 2 }]]), me), null, 'ghosts give no draft');
  assert.equal(draftTarget(mk([[106, 0, { fallen: 1 }]]), me), null);
  assert.equal(draftTarget({ ...mk([[106, 0]]), lanes: true }, me), null, 'lane mode has no slipstream');
  // a kart on our bumper must not hide the one that is actually giving the draft
  t = draftTarget(mk([[100.4, 0], [108, 0.2]]), me); assert.ok(t.inZone && Math.abs(t.gap - 8) < 1e-9);
});

test('the HUD target agrees with the slip the race gives a kart', () => {
  const tr = trackFor(0), race = createRace(tr, TUNE_DEFAULT, 3, { shuffle: false });
  const [a, b] = race.karts; a.s = 200; a.d = 0; b.s = 193; b.d = 0.4; for (const k of race.karts.slice(2)) { k.s = 40; }
  const inputs = new Map();
  race.time = 0.1; race.started = true; stepRace(race, tr, TUNE_DEFAULT, 1 / 120, inputs);
  const t = draftTarget(race, b); assert.ok(t.inZone);
  assert.ok(Math.abs(b.slip - draftSlip(t.gap)) < 1e-3, `sim ${b.slip} vs HUD ${draftSlip(t.gap)}`);
  assert.ok(DRAFT.MAXSLIP === 0.45);
});
