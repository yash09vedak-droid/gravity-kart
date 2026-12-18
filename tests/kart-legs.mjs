// v1.50: the kart model has no legs or boots any more, but keeps its seat, wing and stripe.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { legPieces } from '../client/models.js';

const buf = fs.readFileSync(new URL('../client/public/models/kart.glb', import.meta.url));
const gltf = await new GLTFLoader().parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '');
const meshes = {}; gltf.scene.traverse((o) => { if (o.isMesh) meshes[o.name.replace(/\d+$/, '')] = o; });

// v1.62.1: the new chunky toy kart (art/gk_kart_toy.py) was built without legs, so nothing may be mistaken for a leg and cut away.
test('the toy kart keeps every piece, has the parts the game needs and sits on the road', () => {
  for (const m of Object.values(meshes).filter((m) => /^(Dark|White)/.test(m.name))) { const r = legPieces(m.geometry.attributes.position, m.geometry.index); assert.equal(r.drop(m.name).size, 0, `${m.name} is untouched`); } // the same meshes stripLegs looks at (v1.67.5: wheels are their own parts now)
  for (const n of ['Body', 'WheelFL', 'BarChrome']) assert.ok(gltf.scene.getObjectByName(n), `${n} is in the model`);
  for (const n of ['Bar', 'Lever', 'Body']) assert.ok(gltf.scene.getObjectByName(n), `${n} is in the model`);
  let low = Infinity; gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => { if (!o.isMesh) return; const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const y = o.localToWorld(new o.position.constructor(p.getX(i), p.getY(i), p.getZ(i))).y; if (y < low) low = y; } });
  assert.ok(low > -0.01 && low < 0.02, `the tyres touch the road and nothing goes below it (lowest point ${low.toFixed(3)} m)`);
  assert.ok(buf.byteLength < 250000, `kart.glb stays small (${buf.byteLength} bytes)`);
});
