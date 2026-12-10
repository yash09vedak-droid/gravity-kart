// v1.47: drawing between physics steps. The physics runs 120 steps a second; frames come at the screen's own, uneven rate. Drawing
// each kart moved on by the time since its newest step (moveOn) must make the motion from frame to frame even.
import test from 'node:test';
import assert from 'node:assert/strict';
import { trackFor, createRace, stepRace, moveOn, TUNE_DEFAULT as T } from '../shared/core.js';

const H = 1 / 120;
// frame times in seconds: a steady 60 Hz screen, a 30 fps cap with a little jitter, a 144 Hz screen, and an uneven phone
const pattern = { '60 Hz': () => 1 / 60, '30 fps': (i) => 1 / 30 + (i % 3 - 1) * 0.004, '144 Hz': () => 1 / 144, 'uneven phone': (i) => [0.028, 0.041, 0.033, 0.036, 0.030][i % 5] };
function run(frameDt, smooth) {
  const tr = trackFor(3), race = createRace(tr, { ...T, bots: 0 }, 0, { humans: 1, seed: 3 }); race.time = 1; race.started = true;
  const k = race.karts[0]; Object.assign(k, { s: 300, v: 25, d: 0, psi: 0 });
  let acc = 0; const speeds = [], o = {};
  let last = null;
  for (let i = 0; i < 400; i++) {
    const dt = frameDt(i); acc += dt;
    while (acc >= H) { stepRace(race, tr, T, H, new Map([[k.id, { steer: 0, brake: 0, tuck: 1 }]])); acc -= H; }
    const drawn = smooth ? moveOn({ ...k }, tr, acc, o) : k;
    if (last !== null && i > 20) speeds.push((drawn.s - last) / dt);
    last = drawn.s;
  }
  // frame-to-frame unevenness: how far each frame's speed is from the average of the frames either side (real speed changes are slow)
  const mean = speeds.reduce((a, b) => a + b, 0) / speeds.length; let e = 0;
  for (let i = 1; i < speeds.length - 1; i++) e += (speeds[i] - (speeds[i - 1] + speeds[i + 1]) / 2) ** 2;
  return Math.sqrt(e / (speeds.length - 2)) / mean;
}

test('moved-on drawing makes the motion even at every frame rate', (t) => {
  for (const [name, f] of Object.entries(pattern)) {
    const before = run(f, false), after = run(f, true);
    t.diagnostic(`${name.padEnd(13)} unevenness ${(before * 100).toFixed(1)}% -> ${(after * 100).toFixed(2)}%`);
    assert.ok(after < 0.01, `${name}: ${(after * 100).toFixed(2)}% uneven`);
    assert.ok(after < before || before < 0.01, name);
  }
});

test('moveOn never changes the race itself, and leaves a fallen kart where it is', () => {
  const tr = trackFor(0), race = createRace(tr, T, 1, { seed: 1 }), k = race.karts[0];
  Object.assign(k, { s: 200, v: 20 }); const copy = { ...k }; moveOn({ ...k }, tr, 0.005); assert.deepEqual(k, copy);
  const f = { ...k, fallen: 1 }; moveOn(f, tr, 0.005); assert.equal(f.s, 200);
  const m = moveOn({ ...k }, tr, 0.005); assert.ok(Math.abs(m.s - (200 + 20 * 0.005)) < 0.05);
});
