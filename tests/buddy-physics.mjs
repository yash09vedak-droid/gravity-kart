// v1.36: Blob Buddy body physics (client/buddy-physics.js) and the Blender models' node contract and size.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { createRig, stepRig, kick } from '../client/buddy-physics.js';

const run = (rig, secs, st, dt = 1 / 60) => { let P; for (let t = 0; t < secs; t += dt) P = stepRig(rig, dt, st); return P; };
const idle = { speed: 0, air: false, vy: 0, steer: 0, falling: false };

test('idle: settles near rest, breathes a little, blinks now and then', () => {
  const rig = createRig(1); let blinks = 0, minS = 9, maxS = 0;
  for (let t = 0; t < 10; t += 1 / 60) { const P = stepRig(rig, 1 / 60, idle); if (P.blink < 1) blinks++; minS = Math.min(minS, P.squash); maxS = Math.max(maxS, P.squash); }
  assert.ok(minS > 0.95 && maxS < 1.05, `squash ${minS}..${maxS}`); assert.ok(blinks > 0, 'blinked');
});
test('running: legs and arms swing opposite, body leans forward', () => {
  const rig = createRig(2); let maxLeg = 0, opp = 0, n = 0, lean = 0;
  for (let t = 0; t < 2; t += 1 / 60) { const P = stepRig(rig, 1 / 60, { ...idle, speed: 3.4 }); maxLeg = Math.max(maxLeg, Math.abs(P.legs[0])); if (t > 0.5) { n++; if (Math.sign(P.legs[0]) !== Math.sign(P.legs[1])) opp++; lean = P.leanX; } }
  assert.ok(maxLeg > 0.5, 'legs swing'); assert.ok(opp / n > 0.8, 'legs alternate'); assert.ok(lean < -0.08, 'leans forward');
});
test('jump stretches, landing squashes, then it springs back', () => {
  const rig = createRig(3); run(rig, 1, idle);
  let maxS = 0; for (let t = 0; t < 0.25; t += 1 / 60) maxS = Math.max(maxS, stepRig(rig, 1 / 60, { ...idle, air: true, vy: 4 }).squash);
  let minS = 9; for (let t = 0; t < 0.3; t += 1 / 60) minS = Math.min(minS, stepRig(rig, 1 / 60, idle).squash);
  assert.ok(maxS > 1.08, `stretch ${maxS}`); assert.ok(minS < 0.93, `squash ${minS}`);
  assert.ok(Math.abs(run(rig, 1.5, idle).squash - 1) < 0.05, 'back to rest');
});
test('a hit throws the body sideways and the arms out; it wobbles back', () => {
  const rig = createRig(4); run(rig, 1, idle); kick(rig, 'hit', 1);
  let maxLean = 0, maxArm = 0; for (let t = 0; t < 0.4; t += 1 / 60) { const P = stepRig(rig, 1 / 60, idle); maxLean = Math.max(maxLean, Math.abs(P.leanZ)); maxArm = Math.max(maxArm, Math.abs(P.arms[1][1])); }
  assert.ok(maxLean > 0.15 && maxArm > 0.6); assert.ok(Math.abs(run(rig, 2, idle).leanZ) < 0.02);
});
test('falling: tumbles and flails, a bump on the mat, and pops back to normal on respawn', () => {
  const rig = createRig(5); run(rig, 0.5, idle);
  let P; for (let t = 0; t < 0.6; t += 1 / 60) P = stepRig(rig, 1 / 60, { ...idle, falling: true, vy: -6 });
  assert.ok(Math.hypot(...P.tumble) > 1, 'tumbling');
  P = stepRig(rig, 1 / 60, { ...idle, falling: true, vy: 2 }); // bounced on the mat
  let minS = 9; for (let t = 0; t < 0.3; t += 1 / 60) minS = Math.min(minS, stepRig(rig, 1 / 60, { ...idle, falling: true, vy: 0 }).squash);
  assert.ok(minS < 0.8, 'squashed on the mat');
  kick(rig, 'respawn'); P = stepRig(rig, 1 / 60, idle); assert.deepEqual(P.tumble, [0, 0, 0]); assert.ok(P.scale < 0.5, 'pops in small');
  assert.ok(Math.abs(run(rig, 1.5, idle).scale - 1) < 0.03, 'then full size');
});
test('stays stable with big or uneven frame times (slow phones)', () => {
  const rig = createRig(6);
  for (let i = 0; i < 200; i++) { const P = stepRig(rig, [0.5, 0.004, 0.1, 0.033][i % 4], { speed: (i % 7) - 3, air: i % 9 < 3, vy: (i % 5) - 2, steer: (i % 3) - 1, falling: i % 50 < 10 }); if (i % 13 === 0) kick(rig, ['hit', 'jump', 'land', 'cheer', 'fire', 'respawn'][i % 6], 1);
    for (const v of [P.squash, P.leanX, P.leanZ, P.bob, ...P.legs, ...P.arms.flat(), P.scale]) assert.ok(Number.isFinite(v) && Math.abs(v) < 10); }
});
test('the physics module has no drawing code (it could run anywhere)', () => {
  const src = readFileSync(new URL('../client/buddy-physics.js', import.meta.url), 'utf8').replace(/\/\/.*$/gm, '');
  assert.ok(!/import|three|document|window/.test(src));
});

// ---------- the Blender models ----------
const glb = (f) => { const b = readFileSync(new URL('../client/public/models/' + f, import.meta.url)); assert.equal(b.toString('ascii', 0, 4), 'glTF'); const n = b.readUInt32LE(12); return JSON.parse(b.toString('utf8', 20, 20 + n)); };
test('buddy.glb has every part the game moves, 8 hats, the Paint material, and stays small', () => {
  const j = glb('buddy.glb'), names = new Set(j.nodes.map((n) => n.name));
  for (const n of ['Buddy', 'Body', 'Belly', 'EyeL', 'EyeR', 'PupilL', 'PupilR', 'ArmL', 'ArmR', 'LegL', 'LegR', 'HatAnchor', 'Prop', ...Array.from({ length: 8 }, (_, i) => 'Hat' + i)]) assert.ok(names.has(n), n);
  assert.ok(j.materials.some((m) => m.name === 'Paint'));
  const kb = statSync(new URL('../client/public/models/buddy.glb', import.meta.url)).size / 1024; assert.ok(kb < 500, `${kb.toFixed(0)} KB`); // v1.57: the Chaos Club mascot (shirt print, backpack, wigs) is about 480 KB
});
test('bbb-props.glb has the bridge, the slingshot (band tips and Band colour), pool walkway, gate, towers, rings, tents, trees, and stays small', () => {
  const j = glb('bbb-props.glb'), names = new Set(j.nodes.map((n) => n.name));
  for (const n of ['BridgeSeg', 'Slingshot', 'TipL', 'TipR', 'PoolEdge', 'FinishGate', 'Tower', 'LifeRing', 'Tent', 'BannerTower', 'BannerSpot', 'Tree', 'Pine', 'Flag']) assert.ok(names.has(n), n);
  assert.ok(j.materials.some((m) => m.name === 'Band'));
  const kb = statSync(new URL('../client/public/models/bbb-props.glb', import.meta.url)).size / 1024; assert.ok(kb < 300, `${kb.toFixed(0)} KB`);
});
