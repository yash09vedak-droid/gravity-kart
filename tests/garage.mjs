// v1.67.0: the Garage. Karts bought with coins (looks only), the buy/equip rules, bots' karts, and the five new models.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KARTS, KART_IDS, cleanKart, botKart, shopItem } from '../shared/garage.js';
import { newProgress, applyOp, kartOf, cleanProgress } from '../shared/progress.js';

test('catalogue: toy kart free, five karts for coins, cheapest first', () => {
  assert.deepEqual(KART_IDS, ['toy', 'cruiser', 'trailblazer', 'striker', 'rhino', 'comet']);
  assert.deepEqual(KARTS.map((k) => k.price), [0, 500, 800, 1200, 1500, 2000]);
  assert.equal(cleanKart('nope'), 'toy'); assert.equal(cleanKart(3), 'toy'); assert.equal(cleanKart('comet'), 'comet');
  assert.equal(shopItem('kart:rhino').price, 1500); assert.equal(shopItem('kart:x'), null); assert.equal(shopItem('hat:rhino'), null);
});

test('buy: needs the coins, charges the catalogue price, never twice; equip needs ownership', () => {
  let d = { ...newProgress(), coins: 1300 };
  let r = applyOp(d, { id: 'a', t: 'buy', item: 'kart:rhino' }); assert.equal(r.why, 'coins');
  r = applyOp(d, { id: 'b', t: 'buy', item: 'kart:striker', price: 1, equip: true }); assert.ok(r.ok); d = r.data;
  assert.equal(d.coins, 100, 'the price in the op is ignored'); assert.equal(kartOf(d), 'striker');
  assert.equal(applyOp(d, { id: 'c', t: 'buy', item: 'kart:striker' }).why, 'owned');
  assert.equal(applyOp(d, { id: 'd', t: 'buy', item: 'kart:toy' }).why, 'owned', 'the free kart is not for sale');
  assert.equal(applyOp(d, { id: 'e', t: 'equip', item: 'kart:comet' }).why, 'not owned');
  r = applyOp(d, { id: 'f', t: 'equip', item: 'kart:toy' }); assert.ok(r.ok); assert.equal(kartOf(r.data), 'toy');
  assert.equal(applyOp(r.data, { id: 'f', t: 'equip', item: 'kart:striker' }).ok, false, 'op ids are applied once');
  assert.equal(kartOf(cleanProgress({ ...d, look: { kart: 'comet' } })), 'toy', 'a saved kart you do not own falls back to the toy kart');
});

test('bots pick their kart from their name, and use the whole catalogue', () => {
  const names = Array.from({ length: 60 }, (_, i) => `Bot ${i}`);
  assert.deepEqual(names.map(botKart), names.map(botKart), 'same name, same kart (every player in the room agrees)');
  assert.equal(new Set(names.map(botKart)).size, KART_IDS.length);
});

const load = async (f) => { const b = fs.readFileSync(new URL(`../client/public/models/${f}`, import.meta.url)); return { size: b.byteLength, g: await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '') }; };
const box = (o) => new THREE.Box3().setFromObject(o);
test('the five karts: own shapes round the same seated rider, steering wheel with hand markers, light files', async () => {
  const toy = (await load('kart.glb')).g.scene; toy.updateMatrixWorld(true); const tb = box(toy); const sizes = [];
  for (const id of KART_IDS.slice(1)) {
    const { size, g } = await load(`kart-${id}.glb`), s = g.scene; s.updateMatrixWorld(true);
    assert.ok(size < 300000, `${id}: ${size} bytes`);
    for (const n of ['Bar', 'Lever', 'Body', 'GripL', 'GripR']) assert.ok(s.getObjectByName(n), `${id}: ${n}`);
    let paint = false, tris = 0; s.traverse((o) => { if (o.isMesh) { tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; if (o.material.name === 'Paint') paint = true; } });
    assert.ok(paint, `${id}: has a Paint material (takes the racer colour)`); assert.ok(tris < 10000, `${id}: ${tris} triangles`);
    const b = box(s); sizes.push(b.getSize(new THREE.Vector3()));
    assert.ok(Math.abs(b.min.y - tb.min.y) < 0.03, `${id}: stands on the road (${b.min.y.toFixed(3)})`);
    assert.ok(b.max.x - b.min.x < 1.75 && b.max.z - b.min.z < 2.7, `${id}: about kart-sized`);
    // the hands must be in reach of the rider's shoulders (game.js: up group at (0, 0.46, 0.44), shoulders (±0.21, 0.4, -0.05))
    const bar = s.getObjectByName('Bar'); bar.updateMatrix();
    for (const [n, sx] of [['GripL', -1], ['GripR', 1]]) {
      const hand = s.getObjectByName(n).position.clone().applyMatrix4(bar.matrix), sh = new THREE.Vector3(sx * 0.21, 0.86, 0.39);
      const d = hand.distanceTo(sh); assert.ok(d > 0.25 && d < 0.6, `${id}: ${n} ${d.toFixed(2)} m from the shoulder`);
    }
  }
  const spread = (f) => Math.max(...sizes.map(f)) - Math.min(...sizes.map(f));
  assert.ok(spread((v) => v.y) > 0.15, 'the karts are not all the same height');
})

// v1.67.5: wheels spin and the front ones steer: every kart has four wheel parts pivoting at their own centre, the front two inside steering nodes
test('every kart: four wheels with the pivot at the axle, front wheels in SteerL / SteerR', async () => {
  for (const f of ['kart.glb', ...KART_IDS.slice(1).map((id) => `kart-${id}.glb`)]) {
    const s = (await load(f)).g.scene; s.updateMatrixWorld(true);
    for (const n of ['WheelFL', 'WheelFR', 'WheelRL', 'WheelRR']) {
      const w = s.getObjectByName(n); assert.ok(w, `${f}: ${n}`);
      const c = new THREE.Box3().setFromObject(w).getCenter(new THREE.Vector3()), p = w.getWorldPosition(new THREE.Vector3());
      assert.ok(c.distanceTo(p) < 0.03, `${f}: ${n} turns about its centre (${c.distanceTo(p).toFixed(3)} m off)`);
      assert.equal(w.parent.name, n[5] === 'F' ? (n[6] === 'L' ? 'SteerL' : 'SteerR') : 'KartRoot', `${f}: ${n} parent`);
    }
  }
});
