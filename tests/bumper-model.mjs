// v1.64.0: the Blender bumper car keeps the nodes sumo.js / models.js use, and stays light.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

test('bumper.glb keeps BumpRoot, Cap, Seat and Paint, and stays light', async () => {
  const b = fs.readFileSync(new URL('../client/public/models/bumper.glb', import.meta.url));
  assert.ok(b.byteLength < 200000, `bumper.glb is ${b.byteLength} bytes`);
  const g = await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '');
  const root = g.scene.getObjectByName('BumpRoot'); assert.ok(root, 'BumpRoot');
  let cap = null, seat = null, paint = false, tris = 0;
  root.traverse((o) => {
    if (o.isMesh && !cap && o.name.startsWith('Cap')) cap = o;
    if (!o.isMesh && o !== root && o.name.startsWith('Seat')) seat = o;
    if (o.isMesh) { tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; if (o.material.name === 'Paint') paint = true; }
  });
  assert.ok(cap && seat && paint, 'Cap mesh, Seat empty and Paint material');
  assert.ok(tris <= 9000, `${tris} triangles`);
  // sumo.js scales the cap up during a dash: its origin must be the ball itself, up on the pole, or the ball jumps away
  assert.ok(cap.position.y > 2, `Cap origin is on top of the pole (y ${cap.position.y.toFixed(2)})`);
  cap.geometry.computeBoundingSphere(); assert.ok(cap.geometry.boundingSphere.center.length() < 0.01, 'Cap geometry is centred on its origin');
  // the rider's seat sits inside the tub, and the car stands on the floor
  assert.ok(seat.position.y > 0.6 && seat.position.y < 1.0, `Seat height ${seat.position.y.toFixed(2)}`);
  const box = new THREE.Box3().setFromObject(g.scene);
  assert.ok(Math.abs(box.min.y) < 0.03, `bottom at ${box.min.y.toFixed(3)}`);
});
