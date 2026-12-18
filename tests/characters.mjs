// v1.68.0: the ten playable characters. Each is a small glb of six groups that hang on the mascot's nodes, plus a picker picture.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { CHARACTERS, CHAR_BASE, isCharacter, cleanChar } from '../shared/protocol.js';

const glbJson = (p) => { const b = readFileSync(p); const len = b.readUInt32LE(12); return JSON.parse(b.subarray(20, 20 + len).toString()); };
const GROUPS = ['CharHead', 'CharBody', 'CharArmL', 'CharArmR', 'CharLegL', 'CharLegR'];

test('ten characters, look values 10-19', () => {
  assert.equal(CHARACTERS.length, 10); assert.equal(new Set(CHARACTERS.map((c) => c[0])).size, 10);
  for (let i = 0; i < 10; i++) { assert.ok(isCharacter(CHAR_BASE + i)); assert.equal(cleanChar(CHAR_BASE + i), CHAR_BASE + i); }
  assert.ok(!isCharacter(8) && !isCharacter(9) && !isCharacter(20));
});
test('every character file has the six groups, at the origin, and stays small', () => {
  for (const [id] of CHARACTERS) {
    const p = `client/public/models/char-${id}.glb`, kb = statSync(p).size / 1024, g = glbJson(p);
    assert.ok(kb < 140, `${id}: ${kb.toFixed(0)} KB`);
    const names = g.nodes.map((n) => n.name);
    for (const n of GROUPS) {
      const node = g.nodes.find((x) => x.name === n); assert.ok(node, `${id}: ${n}`);
      assert.ok(!node.translation || node.translation.every((v) => Math.abs(v) < 1e-4), `${id}: ${n} sits at its host's origin`);
      assert.ok(node.children?.length, `${id}: ${n} has parts`);
    }
    assert.ok(!names.includes('Body') && !names.includes('HatAnchor'), `${id}: no copy of the mascot itself`);
    assert.ok(!g.materials.some((m) => m.name === 'Paint'), `${id}: nothing takes the player colour except the body`);
    assert.ok(statSync(`client/public/chars/${id}.png`).size < 16 * 1024, `${id}: picture`);
  }
});
