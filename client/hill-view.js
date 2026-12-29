// The Climb gym on screen (v1.73.0): the rocky hill (one mesh from the height map, coloured by how steep it is, so you can see
// where to walk, where to climb and where nothing holds), the flag on top, the free runner that turns to face where it goes,
// and an orbit camera. The rules live in shared/hill.js; client/bridge.js runs the page, the keys, the pool and the HUD.
import * as THREE from 'three';
import { heightAt, slopeAt, pathAt, HILL } from '../shared/hill.js';
import { landingOf } from '../shared/mount.js';
import { buildTier } from './tier-view.js';

const V3 = THREE.Vector3, UP = new V3(0, 1, 0), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const C = { sand: '#ffe6a3', grass: '#7ee05a', path: '#f3d58c', slow: '#c8b56a', rock: '#d58a5c', rockHi: '#eda878', smooth: '#6f7fa8' };

// ctx: { scene, makePerson, animPerson, kick, low }
export function createHillView(ctx) {
  let v = null; const cam = { yaw: 0, pitch: 0.38, quiet: 9, far: 5.6, pos: new V3(), look: new V3(), init: false };
  let CZ = HILL.CZ; const at = (x, y, z) => new V3(x, y, z + CZ); // v1.75.0: the Short climb sits further along the pool (its own CZ)
  function clear() { if (!v) return; ctx.scene.remove(v.group); v.own.forEach((o) => { o.geometry?.dispose(); o.material?.dispose(); }); v = null; }
  function hillMesh(M, gym) { // the same two triangles per cell as heightAt(), flat shaded
    const n = M.n, w = n + 1, o = (n * M.cell) / 2, pos = [], col = [], c = new THREE.Color(), a = new V3(), b = new V3(), d = new V3(), nn = new V3();
    const P = (i, j) => [i * M.cell - o, M.h[j * w + i], j * M.cell - o];
    const onPath = (x, z) => { if (!gym) return false; const r = Math.hypot(x, z), t = Math.atan2(z, x); for (let k = 0; k < 2; k++) { const u = ((((t - HILL.A0) / (Math.PI * 2)) % 1 + 1) % 1 + k) / HILL.TURNS; if (u <= 1.02 && Math.abs(pathAt(u).r - r) < HILL.PATH_W) return true; } return false; };
    const tri = (p, q, s) => {
      if (p[1] <= -1.9 && q[1] <= -1.9 && s[1] <= -1.9) return; // flat sea floor: not drawn
      a.set(...p); b.set(...q); d.set(...s); nn.crossVectors(b.sub(a), d.sub(a)).normalize();
      const deg = (Math.acos(Math.min(1, Math.abs(nn.y))) * 180) / Math.PI, mx = (p[0] + q[0] + s[0]) / 3, my = (p[1] + q[1] + s[1]) / 3, mz = (p[2] + q[2] + s[2]) / 3;
      c.set(deg > HILL.SMOOTH ? C.smooth : deg > HILL.STEEP ? C.rock : deg > HILL.SLOW ? C.slow : my < 0.45 ? C.sand : onPath(mx, mz) ? C.path : C.grass);
      if (deg > HILL.STEEP && deg <= HILL.SMOOTH) c.lerp(new THREE.Color(C.rockHi), clamp(my / 10, 0, 1) * 0.8); // rock gets lighter toward the top
      c.multiplyScalar(0.94 + 0.12 * Math.abs(Math.sin(mx * 12.9 + mz * 78.2)));
      for (const t of [p, q, s]) { pos.push(...t); col.push(c.r, c.g, c.b); }
    };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const A = P(i, j), B = P(i + 1, j), D = P(i, j + 1), E = P(i + 1, j + 1); tri(A, D, B); tri(B, D, E); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    return new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  }
  function build(B) {
    clear(); CZ = B.cfg.CZ ?? HILL.CZ; const g = new THREE.Group(), sh = !ctx.low(), tier = B.blocks ? buildTier(B, at, sh) : null, hill = tier ? tier.group : hillMesh(B.map, !B.mount), F = B.flag || { x: 0, z: 0 }; if (!tier) { hill.position.z = CZ; hill.castShadow = hill.receiveShadow = sh; } g.add(hill);
    const y = heightAt(B.map, F.x, F.z), pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 3, 6), new THREE.MeshLambertMaterial({ color: '#f4f6ff' })), flag = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.8, 6, 1), new THREE.MeshLambertMaterial({ color: '#ff4fa3', side: THREE.DoubleSide }));
    pole.position.copy(at(F.x, y + 1.5, F.z)); flag.position.copy(at(F.x + 0.68, y + 2.55, F.z)); g.add(pole, flag);
    const spot = new THREE.Mesh(new THREE.CircleGeometry(0.42, 18).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); g.add(spot); // where you will land
    const stack = new THREE.MeshLambertMaterial({ color: '#c98a62', flatShading: true }), deck = new THREE.MeshLambertMaterial({ color: '#7ee05a' }), extra = [];
    for (const c of B.mount && !B.ring ? B.cannons : []) { // rock stacks in the pool for the slingshots (v1.76.0 ring: they stand on the lift)
      const a = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 2.2, c.y + 2, 9), stack), b = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, 0.16, 9), deck); a.position.copy(at(c.x, c.y / 2 - 1.1, c.z)); b.position.copy(at(c.x, c.y - 0.08, c.z)); a.castShadow = b.receiveShadow = sh; g.add(a, b); extra.push(a, b);
    }
    ctx.scene.add(g); v = { group: g, flag, spot, own: tier ? [...tier.own, pole, flag, spot] : [hill, pole, flag, spot], tier, bounced: false, wets: new Map(), shadows: [], at: null, tiltX: 0, off: 0, ph: 0 };
    v.own.push(...extra, { geometry: null, material: stack }, { geometry: null, material: deck });
    Object.assign(cam, { yaw: B.start.face, pitch: 0.38, quiet: 9, init: false });
  }
  // dyaw + = look right, dpitch + = look up
  function look(dyaw, dpitch) { cam.yaw -= dyaw * 1.6; cam.pitch = clamp(cam.pitch - dpitch * 1.6, -0.35, 1.25); cam.quiet = 0; }
  function draw(B, rv, dt, touch) {
    if (!v) return; const M = B.map, r = B.runner, climbing = r.mode === 'climb' || r.mode === 'mantle', g = slopeAt(M, r.x, r.z), sp = Math.hypot(r.vx, r.vz);
    // the buddy: eased a little, so catching the rock and small bumps look smooth
    const p = at(r.x, r.y, r.z); v.at = v.at && v.at.distanceTo(p) < 1.5 ? v.at.lerp(p, 1 - Math.exp(-dt * (r.mode === 'air' ? 60 : 28))) : p.clone();
    const G = rv.group; G.rotation.order = 'YXZ'; G.position.copy(v.at); G.rotation.y = r.face;
    const deg = Math.atan(g.g), sliding = r.mode === 'slide', k = 1 - Math.exp(-dt * 12);
    v.tiltX += ((r.mode === 'climb' ? -(Math.PI / 2 - deg) : sliding ? 0.55 : 0) - v.tiltX) * k; v.off += ((r.mode === 'climb' ? 0.24 : 0) - v.off) * k; // body along the face, clear of the rock; sliding: leaning back
    G.rotation.x = v.tiltX; G.position.addScaledVector(new V3(Math.sin(r.face), 0, Math.cos(r.face)), v.off);
    ctx.animPerson(rv, dt, { speed: r.mode === 'ground' && r.dive < 2 ? (r.soap && r.push ? Math.max(sp, r.push) : sp) : 0, /* v1.84.0: on soap the legs run at full speed while you slowly get going */ air: r.mode === 'air', vy: r.vy, steer: 0, falling: false, dive: r.dive, accel: 0 });
    const m = rv.m;
    if (r.mode === 'climb') { // hand over hand; arms and legs swing with how fast you move on the face
      v.ph += dt * Math.hypot(r.up, r.side) * 6.5; const s = Math.sin(v.ph), slip = r.slip > 0.2;
      m.arms.forEach((a, i) => { a.rotation.x = -2.55 - (i ? -1 : 1) * s * 0.5; a.rotation.z = (i ? -1 : 1) * (slip ? 0.6 : 0.35); }); m.legs.forEach((l, i) => (l.rotation.x = -0.35 + (i ? -1 : 1) * s * 0.55)); m.body.rotation.z += s * 0.08;
    } else if (r.mode === 'mantle') { m.body.rotation.x = -0.5; m.arms.forEach((a) => (a.rotation.x = -1.2)); }
    else if (sliding && !r.dive) { m.arms.forEach((a, i) => { a.rotation.x = -0.4; a.rotation.z = (i ? 1 : -1) * 1.7; }); m.legs.forEach((l) => (l.rotation.x = -1.1)); } // on the bottom, arms out
    if (r.mode === 'rope') { // hanging under the rope, arms up, legs swinging with it
      const R = B.cfg.ROPE, A = B.ra, d = new V3(A.x - B.rope.x, A.y - B.rope.y, A.z - B.rope.z).normalize(); G.quaternion.setFromUnitVectors(UP, d).multiply(new THREE.Quaternion().setFromAxisAngle(UP, r.face));
      G.position.copy(at(B.rope.x, B.rope.y, B.rope.z)).addScaledVector(d, -R.HANG); v.at.copy(G.position); v.tiltX = 0; v.off = 0;
      m.arms.forEach((a, i) => { a.rotation.x = -3.0; a.rotation.z = (i ? -1 : 1) * 0.15; }); m.legs.forEach((l, i) => (l.rotation.x = -0.3 - (B.rope.vx > 0 ? 0.5 : -0.2) * (r.swing ? 1 : 0.4) + (i ? 0.1 : -0.1)));
    }
    v.tier?.tick(dt);
    rv.blob.visible = false; G.visible = r.mode !== 'swim' && !(r.grace > 0 && Math.floor(r.grace * 10) % 4 === 3);
    const gy = Math.max(0.02, heightAt(M, r.x, r.z)), up = new V3(-g.ux * g.g, 1, -g.uz * g.g).normalize(); v.spot.visible = r.mode !== 'swim' && r.mode !== 'climb'; v.spot.position.copy(at(r.x, gy + 0.03, r.z)); v.spot.quaternion.setFromUnitVectors(UP, gy > 0.03 ? up : UP); v.spot.scale.setScalar(clamp(1 - (r.y - gy) * 0.12, 0.4, 1));
    v.flag.rotation.y = Math.sin(performance.now() / 700) * 0.35;
    // orbit camera. While climbing (and on phones while running) it eases round behind you unless you are turning it yourself.
    cam.quiet += dt; let behind = r.face - cam.yaw; behind = Math.atan2(Math.sin(behind), Math.cos(behind));
    if (cam.quiet > 0.8 && climbing) { cam.yaw += behind * (1 - Math.exp(-dt * 2.2)); cam.pitch += (0.12 - cam.pitch) * (1 - Math.exp(-dt * 1.2)); }
    else if (cam.quiet > 1.2 && (touch || B.ring) && r.mode === 'ground' && sp > 0.5 && Math.abs(behind) < 2.4) cam.yaw += behind * (1 - Math.exp(-dt * 0.9));
    const eye = at(r.x, r.y + 1.15, r.z), tall = innerHeight > innerWidth, dist = tall ? 6.6 : 5.6, dir = new V3(Math.sin(cam.yaw) * Math.cos(cam.pitch), Math.sin(cam.pitch), Math.cos(cam.yaw) * Math.cos(cam.pitch));
    if (climbing || sliding) eye.addScaledVector(new V3(-g.ux, 0, -g.uz), 0.5); // start outside the rock
    let clear = dist; for (let d = 0.4; d <= dist; d += 0.2) if (eye.y + dir.y * d < heightAt(M, eye.x + dir.x * d, eye.z + dir.z * d - CZ) + 0.3) { clear = Math.max(1.2, d - 0.2); break; } // the hill is in the way: come closer
    cam.far += (clear - cam.far) * (1 - Math.exp(-dt * (clear < cam.far ? 25 : 3)));
    if (!cam.init) { cam.look.copy(eye); cam.far = clear; cam.init = true; } else cam.look.lerp(eye, 1 - Math.exp(-dt * 14));
    cam.pos.copy(cam.look).addScaledVector(dir, cam.far); const floor = Math.max(0.3, heightAt(M, cam.pos.x, cam.pos.z - CZ) + 0.25); if (cam.pos.y < floor) cam.pos.y = floor;
    return cam;
  }
  // v1.74.0 Short climb: wet patches on the rock, and a shadow on the rock where a balloon coming near me will burst
  const wetGeo = new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), wetMat = new THREE.MeshBasicMaterial({ color: '#2f8fe0', transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const ringGeo = new THREE.RingGeometry(0.62, 0.8, 24).rotateX(-Math.PI / 2), shGeo = new THREE.CircleGeometry(0.62, 20).rotateX(-Math.PI / 2), shMat = new THREE.MeshBasicMaterial({ color: '#10162b', transparent: true, opacity: 0.45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), ringMat = new THREE.MeshBasicMaterial({ color: '#ffe14a', transparent: true, opacity: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 });
  function lay(m, M, x, y, z, size, off) { const g = slopeAt(M, x, z), n = new V3(-g.ux * g.g, 1, -g.uz * g.g).normalize(); m.position.copy(at(x, y, z)).addScaledVector(n, off); m.quaternion.setFromUnitVectors(UP, n); m.scale.setScalar(size); }
  function drawFire(B) { // returns the soonest balloon that will burst near me: { n, t } or null
    if (!v || !B.mount) return null; const live = new Set(), r = B.runner; let soon = null, k = 0;
    for (const w of B.wets) { live.add(w.n); let m = v.wets.get(w.n); if (!m) { m = new THREE.Mesh(wetGeo, wetMat.clone()); lay(m, B.map, w.x, Math.min(w.y, heightAt(B.map, w.x, w.z)), w.z, w.r, 0.07); v.group.add(m); v.wets.set(w.n, m); } m.material.opacity = 0.5 * Math.min(1, w.t / 1.2); }
    for (const [n, m] of v.wets) if (!live.has(n)) { v.group.remove(m); m.material.dispose(); v.wets.delete(n); }
    for (const b of B.balls) { const q = landingOf(B, b, 1.6); if (!q || q.y <= 0 || Math.hypot(q.x - r.x, q.y - r.y - 0.6, q.z - r.z) > 2.6) continue;
      if (!B.ring) { if (!v.shadows[k]) { const g = new THREE.Group(); g.add(new THREE.Mesh(shGeo, shMat), new THREE.Mesh(ringGeo, ringMat)); g.renderOrder = 5; v.shadows[k] = g; v.group.add(g); } const m = v.shadows[k++]; m.visible = true; lay(m, B.map, q.x, q.y, q.z, 0.55 + Math.max(0, q.t) * 0.7, 0.12); } // the ring closes in as it comes (v1.76.0: not on the ring course, Yash: don't show where balloons land)
      if (!soon || q.t < soon.t) soon = { n: b.n, t: q.t }; }
    for (; k < v.shadows.length; k++) v.shadows[k].visible = false; return soon;
  }
  // is there rock to climb right in front of you? (for the hint and the phone button)
  const nearRock = (B) => { const r = B.runner, x = r.x - Math.sin(r.face) * 0.6, z = r.z - Math.cos(r.face) * 0.6; return r.mode === 'climb' || (r.mode !== 'swim' && heightAt(B.map, x, z) - heightAt(B.map, r.x, r.z) > 0.7); };
  return { build, clear, draw, drawFire, look, nearRock, cam, at, bounce: (k) => v?.tier?.bounce(k), block: (k) => v?.tier?.block(k) };
}
