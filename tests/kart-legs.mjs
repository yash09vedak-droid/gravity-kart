// v1.50: the kart model has no legs or boots any more, but keeps its seat, wing and stripe.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { legPieces } from '../client/models.js';

const buf = fs.readFileSync(new URL('../client/public/models/kart.glb', import.meta.url));
const gltf = await new GLTFLoader().parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '');
const meshes = {}; gltf.scene.traverse((o) => { if (o.isMesh) meshes[o.name.replace(/\d+$/, '')] = o; });

test('legs and boots are found, and only those', () => {
  const dark = meshes.Dark, d = legPieces(dark.geometry.attributes.position, dark.geometry.index);
  assert.equal(d.drop('Dark').size, 6, 'two knees and four leg tubes in the dark mesh');
  const white = meshes.White, w = legPieces(white.geometry.attributes.position, white.geometry.index);
  assert.equal(w.drop('White').size, 2, 'two boots');
  for (const n of ['Body', 'Rubber', 'Chrome']) { const m = meshes[n], r = legPieces(m.geometry.attributes.position, m.geometry.index); assert.equal(r.drop(n).size, 0, `${n} is untouched`); }
});
