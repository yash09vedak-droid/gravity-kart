// v1.70.2: the ski kart model (art/ski_kart.py -> kart-ski.glb): the nodes the game animates are there, there are no wheels, and it stays small.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const buf = fs.readFileSync(new URL('../client/public/models/kart-ski.glb', import.meta.url));
const json = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString());
const names = new Set(json.nodes.map((n) => n.name)), parent = new Map();
json.nodes.forEach((n, i) => (n.children || []).forEach((c) => parent.set(json.nodes[c].name, json.nodes[i].name)));

test('ski kart: the nodes every kart needs, plus steering skis that tilt and fixed rear runners', () => {
  for (const n of ['Bar', 'Lever', 'Body', 'GripL', 'GripR', 'SteerL', 'SteerR', 'TiltL', 'TiltR', 'RunnerL', 'RunnerR']) assert.ok(names.has(n), `${n} is in the model`);
  assert.equal(parent.get('TiltL'), 'SteerL', 'the roll sits inside the steering turn'); assert.equal(parent.get('TiltR'), 'SteerR');
  assert.ok(![...names].some((n) => n.startsWith('Wheel')), 'no wheels');
  assert.ok(json.materials.some((m) => m.name === 'Paint') && json.materials.some((m) => m.name === 'Ski'), 'the paint is re-colourable and the skis have their own colour');
});
test('ski kart: small enough to load fast on a phone', () => { assert.ok(buf.length < 400000, `${buf.length} bytes`); });
