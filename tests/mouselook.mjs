// v1.59: GTA-style mouse camera (client/mouselook.js): mouse right = look right, mouse up = look up; invert and speed settings;
// the kart-game orbit camera only moves while the mouse is captured and you are driving, and eases back behind you when the mouse rests.
import test from 'node:test';
import assert from 'node:assert/strict';

const listeners = {}; let locked = null;
globalThis.document = { addEventListener: (k, f) => { (listeners[k] ||= []).push(f); }, get pointerLockElement() { return locked; }, exitPointerLock() { locked = null; } };
const { mouseDelta, createOrbit, createSteady, MOUSE_SPEEDS } = await import('../client/mouselook.js');

test('mouse right looks right, mouse up looks up; Invert flips only up/down; speed scales both', () => {
  const r = mouseDelta({ movementX: 10, movementY: 0 }, { mouseInv: 'off', mouseSpd: 'normal' });
  assert.ok(r.yaw > 0 && r.pitch === 0 || Object.is(r.pitch, -0));
  const up = mouseDelta({ movementX: 0, movementY: -10 }, { mouseInv: 'off', mouseSpd: 'normal' }); assert.ok(up.pitch > 0, 'screen up = look up');
  const inv = mouseDelta({ movementX: 10, movementY: -10 }, { mouseInv: 'on', mouseSpd: 'normal' }); assert.ok(inv.pitch < 0 && inv.yaw > 0, 'invert: up/down flips, left/right does not');
  const fast = mouseDelta({ movementX: 10, movementY: 0 }, { mouseSpd: 'fast' }), slow = mouseDelta({ movementX: 10, movementY: 0 }, { mouseSpd: 'slow' });
  assert.ok(Math.abs(fast.yaw / r.yaw - MOUSE_SPEEDS.fast) < 1e-9 && Math.abs(slow.yaw / r.yaw - MOUSE_SPEEDS.slow) < 1e-9);
  assert.ok(mouseDelta({ movementX: 10, movementY: 0 }, undefined).yaw > 0, 'no settings yet: defaults');
});

test('kart orbit: moves only while captured and driving; clamps; eases back behind you after the mouse rests', () => {
  const el = { addEventListener: (k, f) => { (el.h ||= {})[k] = f; }, requestPointerLock() { locked = el; } };
  let driving = true; const S = { mouseInv: 'off', mouseSpd: 'normal' };
  const o = createOrbit(el, () => S, () => driving);
  const move = (x, y) => listeners.mousemove.forEach((f) => f({ movementX: x, movementY: y }));
  move(200, 0); assert.equal(o.yaw, 0, 'not captured yet: nothing moves');
  el.h.pointerdown({ pointerType: 'mouse', button: 0 }); assert.equal(locked, el, 'a click on the game captures the mouse');
  move(200, -100); assert.ok(o.yaw > 0.3 && o.pitch > 0.1, `looked right and up (${o.yaw.toFixed(2)}, ${o.pitch.toFixed(2)})`);
  for (let i = 0; i < 30; i++) move(200, 200); assert.equal(o.yaw, 2.6); assert.equal(o.pitch, -0.5);
  o.tick(0.5); assert.equal(o.yaw, 2.6, 'still holding the look for a moment');
  for (let i = 0; i < 300; i++) o.tick(1 / 60); assert.ok(Math.abs(o.yaw) < 0.05 && Math.abs(o.pitch) < 0.05, 'back behind the kart');
  driving = false; o.tick(1 / 60); assert.equal(locked, null, 'race over: the mouse is given back');
});

test('v1.84.0: a false half-window jump from Chrome is dropped; slow aiming, fast flicks and turning back are not', () => {
  for (const W of [1280, 1536, 1920]) {
    const f = createSteady(() => W); for (let i = 0; i < 20; i++) assert.deepEqual(f(25, 3), [25, 3]);
    assert.deepEqual(f(-W / 2, 0), [0, 0], 'the pointer was put back in the middle'); assert.deepEqual(f(25, 0), [25, 0]); assert.deepEqual(f(W / 2, 4), [0, 0]); assert.deepEqual(f(-20, 0), [-20, 0]);
    const g = createSteady(() => W); let sum = 0; const flick = [20, 60, 120, 190, 260, 260, 180, 80, 20]; for (const d of flick) sum += g(d, 0)[0]; assert.equal(sum, flick.reduce((a, b) => a + b, 0), 'a hard flick passes');
    let back = 0; for (const d of flick) back += g(-d, 0)[0]; assert.equal(back, -sum);
  }
});
